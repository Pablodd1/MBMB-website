import connect from "./connect";
import {
  buildDay3FollowUpEmail,
  cancelResendScheduledEmail,
  sendBrevoTransactional,
} from "./email";
import { classifyLeadForNurture } from "./nurture-policy";
import {
  buildHttpsOptOutUrl,
  buildListUnsubscribeHeaders,
  extractDomain,
  getOptOutSecret,
  normalizeEmail,
} from "./optout";

/**
 * Checks email suppression, domain suppression, and lead-level unsubscribed flag live.
 */
export async function isEmailOrDomainSuppressed(db, email) {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return true;
  const domain = extractDomain(cleanEmail);
  const suppressCol = db.collection("mbmb_suppressions");

  const emailSup = await suppressCol.findOne({ email: cleanEmail });
  if (emailSup) return true;

  if (domain) {
    const domSup = await suppressCol.findOne({
      domain,
      suppressDomain: true,
    });
    if (domSup) return true;
  }

  const unsubLead = await db
    .collection("mbmb_leads")
    .findOne({ email: cleanEmail, unsubscribed: true });
  if (unsubLead) return true;

  return false;
}

/**
 * Best-effort cancellation of any legacy provider-scheduled Day-3/nurture sends
 * belonging to suppressed emails/domains or unsubscribed leads.
 */
export async function cancelLegacyScheduledSendsForSuppressed(
  db,
  { cancelFn = cancelResendScheduledEmail, env = process.env, nowMs = Date.now() } = {},
) {
  const leadsCol = db.collection("mbmb_leads");
  const candidates = await leadsCol
    .find({ scheduledCancelPending: true })
    .limit(100)
    .toArray();

  let canceledCount = 0;
  let failedCount = 0;
  const nowIso = new Date(nowMs).toISOString();

  for (const lead of candidates) {
    const email = normalizeEmail(lead.email || "");
    const suppressed =
      lead.unsubscribed === true || (await isEmailOrDomainSuppressed(db, email));
    if (!suppressed) continue;

    const ids = new Set();
    if (lead?.d3MessageId) ids.add(String(lead.d3MessageId));
    if (Array.isArray(lead?.scheduledMessageIds)) {
      for (const id of lead.scheduledMessageIds) {
        if (id) ids.add(String(id));
      }
    }
    const alreadyCanceled = new Set(
      Array.isArray(lead?.canceledMessageIds)
        ? lead.canceledMessageIds.map(String)
        : [],
    );

    const newlyCanceled = [];
    let hadFailure = false;
    for (const id of ids) {
      if (alreadyCanceled.has(id)) continue;
      try {
        const res = await cancelFn(id, env);
        if (res?.canceled) {
          newlyCanceled.push(id);
          canceledCount += 1;
        } else {
          hadFailure = true;
          failedCount += 1;
        }
      } catch {
        hadFailure = true;
        failedCount += 1;
      }
    }

    await leadsCol.updateOne(
      { _id: lead._id },
      {
        $set: {
          scheduledCancelCheckedAt: nowIso,
          scheduledCancelPending: hadFailure,
          canceledMessageIds: [...alreadyCanceled, ...newlyCanceled],
        },
      },
    );
  }

  return { canceledCount, failedCount };
}

/**
 * Execution-time Day-3 runner.
 * Enforces pause flag, atomic claim lock, pre-claim & post-claim email+domain suppression checks,
 * AES-256-GCM HTTPS opt-out link, and strict RFC 8058 One-Click headers.
 */
export async function runDueDay3FollowUps({
  connectFn = connect,
  sendFn = sendBrevoTransactional,
  env = process.env,
  nowMs = Date.now(),
} = {}) {
  if (env.EMAIL_CAMPAIGNS_PAUSED !== "false") {
    return { ok: true, paused: true, sentCount: 0, suppressedCount: 0, reviewCount: 0 };
  }

  const optOutSecret = getOptOutSecret(env);
  if (!optOutSecret) {
    return { ok: false, error: "Opt-out secret missing.", sentCount: 0 };
  }
  if (!env.MONGODB_URI || !env.SEK) {
    return { ok: true, skipped: true, sentCount: 0 };
  }

  const client = await connectFn();
  const db = client.db(env.MBMB || "mbmb");
  const leadsCol = db.collection("mbmb_leads");
  const suppressCol = db.collection("mbmb_suppressions");

  const suppressionDocs = await suppressCol.find({}).toArray();
  const suppressedEmails = new Set();
  const suppressedDomains = new Set();
  for (const s of suppressionDocs) {
    if (s?.email) suppressedEmails.add(normalizeEmail(s.email));
    if (s?.domain && s?.suppressDomain === true) {
      suppressedDomains.add(String(s.domain).trim().toLowerCase());
    }
  }

  const dueLeads = await leadsCol
    .find({
      d3Pending: true,
      d3SentAt: { $exists: false },
      d3ClaimedAt: { $exists: false },
      unsubscribed: { $ne: true },
    })
    .limit(100)
    .toArray();

  let sentCount = 0;
  let suppressedCount = 0;
  let reviewCount = 0;
  const nowIso = new Date(nowMs).toISOString();

  for (const lead of dueLeads) {
    const dueMs = lead.d3DueAt ? new Date(lead.d3DueAt).getTime() : 0;
    if (!dueMs || dueMs > nowMs) continue;

    const email = normalizeEmail(lead.email || "");
    const triage = classifyLeadForNurture(lead, {
      suppressedEmails,
      suppressedDomains,
    });
    if (triage.decision === "skip_suppressed") {
      await leadsCol.updateOne(
        { _id: lead._id },
        { $set: { d3Pending: false, d3SkippedReason: triage.reason } },
      );
      suppressedCount += 1;
      continue;
    }
    if (triage.decision !== "send") {
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $set: {
            d3Pending: false,
            needsHumanReview: true,
            reviewReason: triage.reason,
            reviewQueuedAt: nowIso,
          },
        },
      );
      reviewCount += 1;
      continue;
    }

    // Atomic idempotent claim BEFORE calling external mailer
    const claimRes = await leadsCol.updateOne(
      {
        _id: lead._id,
        d3Pending: true,
        d3SentAt: { $exists: false },
        d3ClaimedAt: { $exists: false },
        unsubscribed: { $ne: true },
      },
      { $set: { d3ClaimedAt: nowIso } },
    );
    if (!claimRes || claimRes.modifiedCount === 0) continue;

    // Post-claim live email + domain suppression recheck (closes race window)
    if (await isEmailOrDomainSuppressed(db, email)) {
      await leadsCol.updateOne(
        { _id: lead._id },
        { $set: { d3Pending: false, d3SkippedReason: "suppressed_post_claim" } },
      );
      suppressedCount += 1;
      continue;
    }

    const optOutUrl = buildHttpsOptOutUrl(email, { secret: optOutSecret });
    if (!optOutUrl) {
      await leadsCol.updateOne(
        { _id: lead._id },
        { $unset: { d3ClaimedAt: "" } },
      );
      continue;
    }

    const msg = buildDay3FollowUpEmail({
      fullName: lead.d3FullName || lead.fullName || "",
      orgName: lead.d3OrgName || lead.orgName || "",
      isAttorney: Boolean(lead.d3IsAttorney),
      optOutUrl,
    });

    const sendRes = await sendFn({
      to: [{ email, ...(lead.fullName ? { name: lead.fullName } : {}) }],
      subject: msg.subject,
      htmlContent: msg.htmlContent,
      textContent: msg.textContent,
      tags: ["mbmb-day3-followup"],
      headers: buildListUnsubscribeHeaders({ httpsOptOutUrl: optOutUrl }),
      replyTo: { email: "Jasmel@medicalbillingmb.com", name: "Jasmel Acosta" },
    });

    if (sendRes?.sent) {
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $set: {
            d3Pending: false,
            d3SentAt: new Date(nowMs).toISOString(),
          },
        },
      );
      sentCount += 1;
    } else {
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $unset: { d3ClaimedAt: "" },
          $set: { d3LastFailedAt: new Date(nowMs).toISOString() },
        },
      );
    }
  }

  return { ok: true, sentCount, suppressedCount, reviewCount };
}
