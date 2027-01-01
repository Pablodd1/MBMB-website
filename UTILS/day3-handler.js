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
import { collectLeadCancelIds } from "./unsubscribe-handler";

export const STALE_CLAIM_MS = 15 * 60 * 1000;

/**
 * Classifies a mailer response/error so the runner NEVER blindly resends
 * when provider acceptance may have occurred before a timeout/5xx/response loss.
 */
export function classifySendOutcome(sendRes, thrownError = null) {
  if (thrownError) {
    return { kind: "ambiguous", reason: "send_exception_response_loss" };
  }
  if (!sendRes || typeof sendRes !== "object") {
    return { kind: "ambiguous", reason: "missing_send_response" };
  }
  if (sendRes.sent === true) {
    return { kind: "accepted", messageId: String(sendRes.messageId || "") };
  }
  if (
    sendRes.providerAccepted === true ||
    sendRes.outcome === "unknown"
  ) {
    return { kind: "ambiguous", reason: "provider_outcome_unknown" };
  }
  if (typeof sendRes.status === "number" && sendRes.status >= 500) {
    return { kind: "ambiguous", reason: "provider_5xx_ambiguous" };
  }
  if (
    sendRes.sent === false &&
    sendRes.providerAccepted !== true &&
    (sendRes.retryable === true || sendRes.reason === "missing_api_key")
  ) {
    return {
      kind: "definite_failure",
      reason: String(sendRes.reason || "retryable_pre_accept_failure"),
    };
  }
  // Fail safe: unknown/unclassified failure stays claimed for human reconciliation (no blind resend).
  return { kind: "ambiguous", reason: "unclassified_send_failure" };
}

/**
 * Quarantines stale claim locks to human review instead of auto-releasing for blind resend.
 */
export async function quarantineStaleClaims(
  leadsCol,
  {
    claimField,
    sentField,
    statusField,
    ambiguousField,
    nowMs = Date.now(),
    staleMs = STALE_CLAIM_MS,
  },
) {
  const claimedDocs = await leadsCol
    .find({
      [claimField]: { $exists: true },
      [sentField]: { $exists: false },
    })
    .limit(100)
    .toArray();

  let staleCount = 0;
  const nowIso = new Date(nowMs).toISOString();
  for (const doc of claimedDocs) {
    if (doc.needsHumanReview === true) continue;
    const claimedMs = new Date(doc[claimField]).getTime();
    if (!Number.isFinite(claimedMs) || nowMs - claimedMs < staleMs) continue;
    const res = await leadsCol.updateOne(
      {
        _id: doc._id,
        [claimField]: { $exists: true },
        [sentField]: { $exists: false },
        needsHumanReview: { $ne: true },
      },
      {
        $set: {
          needsHumanReview: true,
          reviewReason: "stale_claim_needs_reconciliation",
          reviewQueuedAt: nowIso,
          [statusField]: "needs_reconciliation",
          [ambiguousField]: nowIso,
        },
      },
    );
    if ((res?.modifiedCount ?? 0) > 0) {
      staleCount += 1;
    }
  }
  return staleCount;
}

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
 * Reconciles and cancels ALL pending legacy provider-scheduled sends for suppressed emails/domains
 * or unsubscribed leads — does NOT require scheduledCancelPending to be pre-seeded!
 * Preserves every already-canceled ID and persists progress per message ID.
 */
export async function cancelLegacyScheduledSendsForSuppressed(
  db,
  { cancelFn = cancelResendScheduledEmail, env = process.env, nowMs = Date.now() } = {},
) {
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

  // Gather candidate leads from durable markers AND legacy unflagged rows with stored message IDs.
  const querySets = [
    leadsCol.find({ scheduledCancelPending: true }).limit(100).toArray(),
    leadsCol.find({ unsubscribed: true }).limit(100).toArray(),
    leadsCol.find({ d3MessageId: { $exists: true } }).limit(100).toArray(),
    leadsCol.find({ scheduledMessageIds: { $exists: true } }).limit(100).toArray(),
  ];
  const candidateMap = new Map();
  for (const list of await Promise.all(querySets)) {
    for (const lead of list || []) {
      const idKey = lead?._id !== undefined ? String(lead._id) : normalizeEmail(lead?.email || "");
      if (idKey && !candidateMap.has(idKey)) candidateMap.set(idKey, lead);
    }
  }

  let canceledCount = 0;
  let failedCount = 0;
  let reconciledLeadsCount = 0;
  const nowIso = new Date(nowMs).toISOString();

  for (const lead of candidateMap.values()) {
    const email = normalizeEmail(lead.email || "");
    const domain = extractDomain(email);
    const isSuppressed =
      lead.unsubscribed === true ||
      suppressedEmails.has(email) ||
      (domain && suppressedDomains.has(domain));
    if (!isSuppressed) continue;

    const { alreadyCanceled, pendingIds } = collectLeadCancelIds(lead);
    if (pendingIds.length === 0) {
      if (lead.scheduledCancelPending === true) {
        await leadsCol.updateOne(
          { _id: lead._id },
          {
            $set: {
              scheduledCancelPending: false,
              pendingCancelMessageIds: [],
              scheduledCancelCheckedAt: nowIso,
            },
          },
        );
      }
      continue;
    }

    reconciledLeadsCount += 1;

    // Persist durable pending marker BEFORE calling provider cancel API
    await leadsCol.updateOne(
      { _id: lead._id },
      {
        $set: {
          scheduledCancelPending: true,
          pendingCancelMessageIds: pendingIds,
          canceledMessageIds: alreadyCanceled,
          d3Pending: false,
        },
      },
    );

    const canceledSet = new Set(alreadyCanceled);
    const remainingSet = new Set(pendingIds);
    let attempts = Number(lead.scheduledCancelAttempts || 0);
    let hadFailure = false;

    for (const msgId of pendingIds) {
      attempts += 1;
      let canceled = false;
      try {
        const res = await cancelFn(msgId, env);
        canceled = res?.canceled === true;
      } catch {
        canceled = false;
      }

      if (canceled) {
        canceledSet.add(msgId);
        remainingSet.delete(msgId);
        canceledCount += 1;
      } else {
        hadFailure = true;
        failedCount += 1;
      }

      // Persist incrementally after each call so succeeded IDs are never lost.
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $set: {
            canceledMessageIds: [...canceledSet],
            pendingCancelMessageIds: [...remainingSet],
            scheduledCancelPending: remainingSet.size > 0,
            scheduledCancelCheckedAt: new Date(nowMs).toISOString(),
            scheduledCancelAttempts: attempts,
            ...(hadFailure
              ? { scheduledCancelLastErrorAt: new Date(nowMs).toISOString() }
              : {}),
          },
        },
      );
    }
  }

  return { canceledCount, failedCount, reconciledLeadsCount };
}

/**
 * Execution-time Day-3 runner.
 * Enforces pause flag, stale-claim quarantine, atomic claim lock, pre-claim & post-claim
 * email+domain suppression checks, no blind resend on ambiguous outcomes,
 * AES-256-GCM HTTPS opt-out link, and strict RFC 8058 One-Click headers.
 */
export async function runDueDay3FollowUps({
  connectFn = connect,
  sendFn = sendBrevoTransactional,
  env = process.env,
  nowMs = Date.now(),
} = {}) {
  if (env.EMAIL_CAMPAIGNS_PAUSED !== "false") {
    return {
      ok: true,
      paused: true,
      sentCount: 0,
      suppressedCount: 0,
      reviewCount: 0,
      ambiguousCount: 0,
      staleClaimsCount: 0,
    };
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

  // Quarantine stale in-flight claims instead of auto-releasing for blind resend.
  const staleClaimsCount = await quarantineStaleClaims(leadsCol, {
    claimField: "d3ClaimedAt",
    sentField: "d3SentAt",
    statusField: "d3Status",
    ambiguousField: "d3AmbiguousAt",
    nowMs,
  });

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
      needsHumanReview: { $ne: true },
    })
    .limit(100)
    .toArray();

  let sentCount = 0;
  let suppressedCount = 0;
  let reviewCount = 0;
  let ambiguousCount = 0;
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

    let sendRes = null;
    let thrownErr = null;
    try {
      sendRes = await sendFn({
        to: [{ email, ...(lead.fullName ? { name: lead.fullName } : {}) }],
        subject: msg.subject,
        htmlContent: msg.htmlContent,
        textContent: msg.textContent,
        tags: ["mbmb-day3-followup"],
        headers: buildListUnsubscribeHeaders({ httpsOptOutUrl: optOutUrl }),
        replyTo: { email: "Jasmel@medicalbillingmb.com", name: "Jasmel Acosta" },
      });
    } catch (err) {
      thrownErr = err;
    }

    const outcome = classifySendOutcome(sendRes, thrownErr);
    if (outcome.kind === "accepted") {
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $set: {
            d3Pending: false,
            d3Status: "sent",
            d3SentAt: new Date(nowMs).toISOString(),
            ...(outcome.messageId ? { d3MessageId: outcome.messageId } : {}),
          },
        },
      );
      sentCount += 1;
    } else if (outcome.kind === "definite_failure") {
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $unset: { d3ClaimedAt: "" },
          $set: {
            d3Status: "retryable_failed",
            d3LastFailedAt: new Date(nowMs).toISOString(),
            d3LastFailureReason: outcome.reason,
          },
        },
      );
    } else {
      // Ambiguous / timeout / 5xx / response-loss: keep claim locked (NO blind resend!)
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $set: {
            d3Pending: false,
            d3Status: "needs_reconciliation",
            d3AmbiguousAt: new Date(nowMs).toISOString(),
            d3LastFailureReason: outcome.reason,
            needsHumanReview: true,
            reviewReason: "ambiguous_send_outcome_check_provider",
          },
        },
      );
      ambiguousCount += 1;
    }
  }

  return {
    ok: true,
    sentCount,
    suppressedCount,
    reviewCount,
    ambiguousCount,
    staleClaimsCount,
  };
}
