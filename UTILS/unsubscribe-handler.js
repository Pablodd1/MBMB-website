import { NextResponse } from "next/server";
import connect from "./connect";
import { cancelResendScheduledEmail } from "./email";
import {
  extractDomain,
  getOptOutSecret,
  isValidUnsubscribePostBody,
  verifyOptOutToken,
} from "./optout";

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function renderHtml(title, bodyHtml, status = 200) {
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${title}</title></head><body style="font-family:Arial,sans-serif;max-width:520px;margin:48px auto;padding:24px;color:#0f172a;line-height:1.55;">${bodyHtml}</body></html>`,
    {
      status,
      headers: {
        ...SECURITY_HEADERS,
        "Content-Type": "text/html; charset=utf-8",
      },
    },
  );
}

export function collectLeadCancelIds(lead = {}) {
  const alreadyCanceled = new Set(
    Array.isArray(lead?.canceledMessageIds)
      ? lead.canceledMessageIds.filter(Boolean).map(String)
      : [],
  );
  const allIds = new Set();
  if (lead?.d3MessageId) allIds.add(String(lead.d3MessageId));
  if (Array.isArray(lead?.scheduledMessageIds)) {
    for (const id of lead.scheduledMessageIds) {
      if (id) allIds.add(String(id));
    }
  }
  if (Array.isArray(lead?.pendingCancelMessageIds)) {
    for (const id of lead.pendingCancelMessageIds) {
      if (id) allIds.add(String(id));
    }
  }
  const pendingIds = [...allIds].filter((id) => !alreadyCanceled.has(id));
  return {
    alreadyCanceled: [...alreadyCanceled],
    pendingIds,
  };
}

/**
 * Safe two-step opt-out handler:
 * - GET is strictly READ-ONLY (renders a confirmation POST form so link scanners cannot mutate state).
 * - POST validates RFC 8058 body ("List-Unsubscribe=One-Click") or explicit form confirmation ("confirm=1"),
 *   atomically & idempotently records suppression, durably marks pending cancellations BEFORE calling
 *   the provider cancel API, and preserves every succeeded/failed ID independently for retry.
 *   Never echoes or logs recipient PII.
 */
export async function handleUnsubscribeRequest(
  req,
  {
    connectFn = connect,
    cancelFn = cancelResendScheduledEmail,
    env = process.env,
    isOneClickPost = false,
  } = {},
) {
  const secret = getOptOutSecret(env);
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "Unsubscribe service is not configured." },
      { status: 503, headers: SECURITY_HEADERS },
    );
  }

  let token = "";
  try {
    token = new URL(req.url).searchParams.get("token") || "";
  } catch {
    token = "";
  }

  const verified = verifyOptOutToken(token, secret);
  if (!verified?.email) {
    if (!isOneClickPost) {
      return renderHtml(
        "Invalid Opt-Out Link — MBMB",
        `<h1>Invalid or Expired Link</h1><p>This unsubscribe link could not be verified. You may reply STOP to any message from Medical Billing Miami Beach to opt out.</p>`,
        400,
      );
    }
    return NextResponse.json(
      { ok: false, error: "Invalid or missing opt-out token." },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  // GET MUST be read-only to prevent security link scanners from mutating suppressions.
  if (!isOneClickPost) {
    const safeAction = `/api/unsubscribe?token=${encodeURIComponent(token)}`;
    return renderHtml(
      "Confirm Unsubscribe — Medical Billing Miami Beach",
      `<h1>Unsubscribe Confirmation</h1>
      <p>Click the button below to stop automated follow-up emails from Medical Billing Miami Beach.</p>
      <form method="POST" action="${safeAction}" style="margin:24px 0;">
        <input type="hidden" name="List-Unsubscribe" value="One-Click" />
        <input type="hidden" name="confirm" value="1" />
        <button type="submit" style="background:#0f172a;color:#ffffff;border:0;border-radius:8px;padding:12px 20px;font-size:15px;font-weight:700;cursor:pointer;">Confirm Unsubscribe</button>
      </form>
      <p style="font-size:13px;color:#475569;">No email address is displayed on this page for your privacy.</p>`,
      200,
    );
  }

  // Validate RFC 8058 One-Click or explicit confirmation body before mutating DB.
  let rawBody = "";
  try {
    rawBody = await req.text();
  } catch {
    rawBody = "";
  }
  const contentType = req.headers.get("content-type") || "";
  if (!isValidUnsubscribePostBody(rawBody, contentType)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid unsubscribe confirmation body.",
      },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  if (!env.MONGODB_URI || !env.SEK) {
    return NextResponse.json(
      { ok: false, error: "Suppression store is not configured." },
      { status: 503, headers: SECURITY_HEADERS },
    );
  }

  try {
    const client = await connectFn();
    const db = client.db(env.MBMB || "mbmb");
    const nowIso = new Date().toISOString();
    const email = verified.email;
    const domain = extractDomain(email);

    await db.collection("mbmb_suppressions").updateOne(
      { email },
      {
        $set: {
          email,
          domain,
          reason:
            verified.version === 1
              ? "https_one_click_opt_out_legacy_v1"
              : "https_one_click_opt_out",
          updatedAt: nowIso,
        },
        $setOnInsert: { createdAt: nowIso },
      },
      { upsert: true },
    );

    const leadsCol = db.collection("mbmb_leads");
    const matchedLeads = await leadsCol.find({ email }).toArray();

    // Step 1: Durably persist unsubscribed=true AND scheduledCancelPending=true + pendingCancelMessageIds
    // BEFORE invoking any external provider cancel call (survives 5xx, timeouts, or mid-process crashes).
    const leadPlans = [];
    for (const lead of matchedLeads) {
      const { alreadyCanceled, pendingIds } = collectLeadCancelIds(lead);
      await leadsCol.updateOne(
        { _id: lead._id },
        {
          $set: {
            unsubscribed: true,
            unsubscribedAt: nowIso,
            d3Pending: false,
            scheduledCancelPending: pendingIds.length > 0,
            pendingCancelMessageIds: pendingIds,
            canceledMessageIds: alreadyCanceled,
          },
        },
      );
      if (pendingIds.length > 0) {
        leadPlans.push({
          leadId: lead._id,
          alreadyCanceled,
          pendingIds,
          prevAttempts: Number(lead.scheduledCancelAttempts || 0),
        });
      }
    }

    // Fallback: ensure any lead row matching email added concurrently is still marked unsubscribed
    if (matchedLeads.length === 0) {
      await leadsCol.updateMany(
        { email },
        {
          $set: {
            unsubscribed: true,
            unsubscribedAt: nowIso,
            d3Pending: false,
          },
        },
      );
    }

    // Step 2: Best-effort provider cancellation per lead, persisting progress after EACH message ID
    // so successful cancellations are never lost if a later call fails or throws.
    let canceledScheduledCount = 0;
    let pendingCancelCount = 0;

    for (const plan of leadPlans) {
      const canceledSet = new Set(plan.alreadyCanceled);
      const remainingSet = new Set(plan.pendingIds);
      let hadFailure = false;
      let attempts = plan.prevAttempts;

      for (const msgId of plan.pendingIds) {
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
          canceledScheduledCount += 1;
        } else {
          hadFailure = true;
        }

        // Persist incrementally after each call (durable against mid-loop interruption).
        await leadsCol.updateOne(
          { _id: plan.leadId },
          {
            $set: {
              canceledMessageIds: [...canceledSet],
              pendingCancelMessageIds: [...remainingSet],
              scheduledCancelPending: remainingSet.size > 0,
              scheduledCancelCheckedAt: new Date().toISOString(),
              scheduledCancelAttempts: attempts,
              ...(hadFailure
                ? { scheduledCancelLastErrorAt: new Date().toISOString() }
                : {}),
            },
          },
        );
      }

      pendingCancelCount += remainingSet.size;
    }

    const wantsHtml = (req.headers.get("accept") || "")
      .toLowerCase()
      .includes("text/html");
    if (wantsHtml) {
      return renderHtml(
        "Unsubscribed — Medical Billing Miami Beach",
        `<h1>You Are Unsubscribed</h1><p>Your address has been added to our permanent suppression list and will not receive automated follow-up emails from Medical Billing Miami Beach.</p>`,
        200,
      );
    }

    return NextResponse.json(
      {
        ok: true,
        unsubscribed: true,
        canceledScheduledCount,
        pendingCancelCount,
      },
      { status: 200, headers: SECURITY_HEADERS },
    );
  } catch {
    console.error("Unsubscribe API persistence error");
    return NextResponse.json(
      { ok: false, error: "Unable to record opt-out request." },
      { status: 500, headers: SECURITY_HEADERS },
    );
  }
}
