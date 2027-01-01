import { NextResponse } from "next/server";
import connect from "./connect";
import {
  cancelLegacyScheduledSendsForSuppressed,
  classifySendOutcome,
  isEmailOrDomainSuppressed,
  quarantineStaleClaims,
  runDueDay3FollowUps,
} from "./day3-handler";
import {
  buildDay7CaseStudyEmail,
  cancelResendScheduledEmail,
  sendBrevoTransactional,
} from "./email";
import { classifyLeadForNurture } from "./nurture-policy";
import {
  buildHttpsOptOutUrl,
  buildListUnsubscribeHeaders,
  getOptOutSecret,
  normalizeEmail,
  verifyBearerSecret,
} from "./optout";

/**
 * Daily Automated Day-7 Nurture Follow-Up Handler.
 * Security & Compliance Invariants:
 * 1. Fail-closed authorization: CRON_SECRET MUST be configured and matched via timing-safe Bearer check.
 * 2. Default paused unless EMAIL_CAMPAIGNS_PAUSED === "false".
 * 3. Idempotent suppressions (mbmb_suppressions + lead.unsubscribed) and atomic claim lock before send.
 * 4. Signed HTTPS opt-out link (RFC 8058 One-Click) with zero recipient PII in responses, logs, or CTA URLs.
 * 5. Ambiguous leads are routed to human review rather than auto-emailed.
 */
export async function runNurtureCron(
  req,
  {
    connectFn = connect,
    sendFn = sendBrevoTransactional,
    cancelFn = cancelResendScheduledEmail,
    env = process.env,
    nowMs = Date.now(),
  } = {},
) {
  const cronSecret = String(env.CRON_SECRET || "").trim();
  if (!cronSecret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured (fail-closed)." },
      { status: 503 },
    );
  }

  const authHeader = req.headers.get("authorization");
  if (!verifyBearerSecret(authHeader, cronSecret)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  let cancelOnlyMode = false;
  try {
    cancelOnlyMode =
      new URL(req.url).searchParams.get("mode") === "cancel-only";
  } catch {
    cancelOnlyMode = false;
  }

  const isPaused = env.EMAIL_CAMPAIGNS_PAUSED !== "false";
  if (isPaused || cancelOnlyMode) {
    // Allow safe cancellation-only reconciliation while marketing sends remain completely paused.
    if (env.MONGODB_URI && env.SEK) {
      try {
        const client = await connectFn();
        const db = client.db(env.MBMB || "mbmb");
        const cancelSummary = await cancelLegacyScheduledSendsForSuppressed(db, {
          cancelFn,
          env,
          nowMs,
        });
        return NextResponse.json({
          ok: true,
          paused: isPaused,
          mode: "cancel_only",
          provider: "resend",
          day3SentCount: 0,
          day7SentCount: 0,
          canceledScheduledCount: cancelSummary.canceledCount,
          failedCancelCount: cancelSummary.failedCount,
          reconciledLeadsCount: cancelSummary.reconciledLeadsCount,
          message: isPaused
            ? "Email nurture campaigns are paused (cancellation-only reconciliation ran)."
            : "Cancellation-only reconciliation complete.",
        });
      } catch {
        console.error("Cancel-only reconciliation error");
        return NextResponse.json(
          { ok: false, error: "Internal cancel-only reconciliation error." },
          { status: 500 },
        );
      }
    }
    return NextResponse.json({
      ok: true,
      paused: isPaused,
      ...(cancelOnlyMode ? { mode: "cancel_only" } : {}),
      provider: "resend",
      message: "Email nurture campaigns are paused.",
    });
  }

  const optOutSecret = getOptOutSecret(env);
  if (!optOutSecret) {
    return NextResponse.json(
      { ok: false, error: "Opt-out signing secret is not configured." },
      { status: 503 },
    );
  }

  if (!env.MONGODB_URI || !env.SEK) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "MongoDB lead store not configured for nurture cron.",
      checked: 0,
      day7SentCount: 0,
      routedForReviewCount: 0,
      skippedSuppressedCount: 0,
      skippedSpamCount: 0,
    });
  }

  try {
    const client = await connectFn();
    const db = client.db(env.MBMB || "mbmb");
    const leadsCol = db.collection("mbmb_leads");
    const suppressCol = db.collection("mbmb_suppressions");

    // Cancel any legacy provider-scheduled sends for suppressed emails/domains first.
    const cancelSummary = await cancelLegacyScheduledSendsForSuppressed(db, {
      cancelFn,
      env,
      nowMs,
    });

    // Execute due DB-queued Day-3 follow-ups with execution-time suppression checks.
    const day3Summary = await runDueDay3FollowUps({
      connectFn: async () => client,
      sendFn,
      env,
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

    // Quarantine stale Day-7 claims before scanning eligible leads (no blind resend).
    const staleDay7ClaimsCount = await quarantineStaleClaims(leadsCol, {
      claimField: "d7ClaimedAt",
      sentField: "d7SentAt",
      statusField: "d7Status",
      ambiguousField: "d7AmbiguousAt",
      nowMs,
    });

    const leads = await leadsCol
      .find({
        d7SentAt: { $exists: false },
        d7ClaimedAt: { $exists: false },
        unsubscribed: { $ne: true },
        needsHumanReview: { $ne: true },
        spamFilteredAt: { $exists: false },
      })
      .limit(100)
      .toArray();

    let day7SentCount = 0;
    let routedForReviewCount = 0;
    let skippedSuppressedCount = 0;
    let skippedSpamCount = 0;
    let ambiguousCount = 0;
    const nowIso = new Date(nowMs).toISOString();

    for (const c of leads) {
      const createdAt = c.createdAt ? new Date(c.createdAt).getTime() : 0;
      if (!createdAt) continue;
      const ageDays = (nowMs - createdAt) / (1000 * 60 * 60 * 24);
      if (ageDays < 6.5 || ageDays > 10.5) continue;

      const triage = classifyLeadForNurture(c, {
        suppressedEmails,
        suppressedDomains,
      });

      if (triage.decision === "skip_suppressed") {
        skippedSuppressedCount += 1;
        continue;
      }

      if (triage.decision === "skip_spam") {
        await leadsCol.updateOne(
          { _id: c._id, spamFilteredAt: { $exists: false } },
          {
            $set: {
              spamFilteredAt: nowIso,
              spamReason: triage.reason,
            },
          },
        );
        skippedSpamCount += 1;
        continue;
      }

      if (triage.decision === "human_review") {
        const reviewRes = await leadsCol.updateOne(
          { _id: c._id, needsHumanReview: { $ne: true } },
          {
            $set: {
              needsHumanReview: true,
              reviewReason: triage.reason,
              reviewQueuedAt: nowIso,
            },
          },
        );
        if ((reviewRes?.modifiedCount ?? 1) > 0) {
          routedForReviewCount += 1;
        }
        continue;
      }

      const email = normalizeEmail(c.email);
      const optOutUrl = buildHttpsOptOutUrl(email, { secret: optOutSecret });
      if (!optOutUrl) {
        skippedSuppressedCount += 1;
        continue;
      }

      // Atomic idempotent claim BEFORE calling external mailer
      const claimRes = await leadsCol.updateOne(
        {
          _id: c._id,
          d7SentAt: { $exists: false },
          d7ClaimedAt: { $exists: false },
          unsubscribed: { $ne: true },
        },
        { $set: { d7ClaimedAt: nowIso } },
      );
      if (!claimRes || claimRes.modifiedCount === 0) {
        continue;
      }

      // Re-check BOTH email and domain suppression (and unsubscribed flag) after claim
      if (await isEmailOrDomainSuppressed(db, email)) {
        skippedSuppressedCount += 1;
        continue;
      }

      const isAttorney = /attorney|chronology|legal/i.test(
        String(c.inquiryType || ""),
      );
      const note = buildDay7CaseStudyEmail({
        fullName: c.fullName || "",
        orgName: c.orgName || "",
        isAttorney,
        optOutUrl,
      });

      let sendRes = null;
      let thrownErr = null;
      try {
        sendRes = await sendFn({
          to: [{ email, ...(c.fullName ? { name: c.fullName } : {}) }],
          subject: note.subject,
          htmlContent: note.htmlContent,
          textContent: note.textContent,
          tags: ["mbmb-day7-followup"],
          headers: buildListUnsubscribeHeaders({ httpsOptOutUrl: optOutUrl }),
          replyTo: {
            email: "jasmel@medicalbillingmb.com",
            name: "Jasmel Acosta",
          },
        });
      } catch (err) {
        thrownErr = err;
      }

      const outcome = classifySendOutcome(sendRes, thrownErr);
      if (outcome.kind === "accepted") {
        await leadsCol.updateOne(
          { _id: c._id },
          {
            $set: {
              d7Status: "sent",
              d7SentAt: new Date(nowMs).toISOString(),
              ...(outcome.messageId ? { d7MessageId: outcome.messageId } : {}),
            },
          },
        );
        day7SentCount += 1;
      } else if (outcome.kind === "definite_failure") {
        await leadsCol.updateOne(
          { _id: c._id },
          {
            $unset: { d7ClaimedAt: "" },
            $set: {
              d7Status: "retryable_failed",
              d7LastFailedAt: new Date(nowMs).toISOString(),
              d7LastFailureReason: outcome.reason,
            },
          },
        );
      } else {
        // Ambiguous / timeout / 5xx / response-loss: keep claim locked (NO blind resend!)
        await leadsCol.updateOne(
          { _id: c._id },
          {
            $set: {
              d7Status: "needs_reconciliation",
              d7AmbiguousAt: new Date(nowMs).toISOString(),
              d7LastFailureReason: outcome.reason,
              needsHumanReview: true,
              reviewReason: "ambiguous_send_outcome_check_provider",
            },
          },
        );
        ambiguousCount += 1;
      }
    }

    return NextResponse.json({
      ok: true,
      provider: "resend",
      checked: leads.length,
      day3SentCount: day3Summary.sentCount || 0,
      day7SentCount,
      routedForReviewCount,
      skippedSuppressedCount,
      skippedSpamCount,
      ambiguousCount: (day3Summary.ambiguousCount || 0) + ambiguousCount,
      staleClaimsForReviewCount:
        (day3Summary.staleClaimsCount || 0) + staleDay7ClaimsCount,
      canceledScheduledCount: cancelSummary.canceledCount || 0,
      failedCancelCount: cancelSummary.failedCount || 0,
    });
  } catch {
    console.error("Day-7 nurture cron execution error");
    return NextResponse.json(
      { ok: false, error: "Internal nurture cron error." },
      { status: 500 },
    );
  }
}
