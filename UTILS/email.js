/**
 * Unified Transactional Email Utility (Resend Primary)
 * Supports:
 * 1. Admin Lead Notification Emails (to jasmel@medicalbillingmb.com & ADMIN_EMAIL)
 * 2. Branded Client Auto-Confirmation Emails (Attorney Pilot & Healthcare Provider RCM)
 * 3. Safe fallback when optional CRM sync is skipped
 */

import connect from "./connect";
import {
  buildHttpsOptOutUrl,
  buildListUnsubscribeHeaders,
  extractDomain,
  normalizeEmail,
  sanitizeOneClickHeaders,
} from "./optout";

const RESEND_API_URL = "https://api.resend.com/emails";
const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

export async function sendTelegramAlert(title, lines = []) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
  if (!token || !chatId) {
    return { sent: false, skipped: true };
  }
  const text = [
    `🩺 MBMB Alert — ${String(title || "New Lead").slice(0, 140)}`,
    ...lines.filter(Boolean).map((l) => String(l).slice(0, 300)),
    "https://medicalbillingmb.com",
  ].join("\n");
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: text.slice(0, 3900),
          disable_web_page_preview: true,
        }),
      },
    );
    return { sent: res.ok, status: res.status };
  } catch (err) {
    console.warn("MBMB Telegram alert warning:", err?.message);
    return { sent: false, error: err?.message };
  }
}

function getAdminRecipients() {
  const primary = process.env.ADMIN_EMAIL || "jasmel@medicalbillingmb.com";
  const backup = "jasmelacosta@gmail.com";
  const emails = Array.from(
    new Set([primary, "jasmel@medicalbillingmb.com", backup]),
  );
  return emails.map((email) => ({ email }));
}

const DISPOSABLE_OR_TEST_DOMAINS = new Set([
  "example.com",
  "test.com",
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "10minutemail.com",
  "yopmail.com",
  "sharklasers.com",
  "trashmail.com",
]);

function looksGibberishToken(str = "") {
  const clean = String(str).replace(/[^a-zA-Z]/g, "");
  if (clean.length < 5) return false;
  const upperTransitions = (clean.slice(1).match(/[A-Z]/g) || []).length;
  if (clean.length >= 8 && upperTransitions >= 3) return true;
  if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(clean)) return true;
  if (clean.length >= 5 && !/[aeiouy]/i.test(clean)) return true;
  return false;
}

const INVALID_NANP_AREA_REGEX = /^(?:[01]\d\d|\d11|555|532|521|522|533|544|566|577|588)/;

function isSuspiciousPhone(phone = "") {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return false;
  const nanp = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (nanp.length === 10) {
    if (/^(\d)\1{9}$/.test(nanp) || nanp === "1234567890" || nanp === "0123456789") {
      return true;
    }
    if (INVALID_NANP_AREA_REGEX.test(nanp)) return true;
  }
  return false;
}

export function isBotOrSpamSubmission({
  fullName = "",
  email = "",
  phone = "",
  orgName = "",
  message = "",
  honeypot = "",
  formLoadedAt = 0,
}) {
  if (honeypot && String(honeypot).trim().length > 0) {
    return { isSpam: true, reason: "honeypot_filled" };
  }

  if (formLoadedAt && Number(formLoadedAt) > 0) {
    const elapsedMs = Date.now() - Number(formLoadedAt);
    if (elapsedMs >= 0 && elapsedMs < 1500) {
      return { isSpam: true, reason: "submitted_too_fast" };
    }
  }

  if (isSuspiciousPhone(phone)) {
    return { isSpam: true, reason: "invalid_phone" };
  }

  const emailLower = String(email).trim().toLowerCase();
  const domain = emailLower.split("@")[1] || "";
  const localPart = emailLower.split("@")[0] || "";

  if (
    DISPOSABLE_OR_TEST_DOMAINS.has(domain) ||
    /(hedgestoneadvisors\.com|panelready\.co|trustedvirtualteam\.com|ldmechanical\.com)/i.test(domain)
  ) {
    return { isSpam: true, reason: "disposable_or_vendor_domain" };
  }
  if (/\.(nl|de|ru|cn|hu|pl|fr|it|br|in|jp|cz|sk|ro|ua|tr|vn|id)$/i.test(domain)) {
    return { isSpam: true, reason: "non_us_foreign_domain" };
  }
  if ((localPart.match(/\./g) || []).length >= 4) {
    return { isSpam: true, reason: "dotted_bot_email" };
  }

  const nameWords = String(fullName).trim().split(/\s+/);
  const orgWords = String(orgName)
    .replace(/\(Law Firm Pilot\)/gi, "")
    .replace(/\b(LLC|Inc|PLLC|PA|MD|DO|Corp)\b/gi, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (nameWords.some((w) => looksGibberishToken(w))) {
    return { isSpam: true, reason: "gibberish_name" };
  }
  if (orgWords.some((w) => looksGibberishToken(w))) {
    return { isSpam: true, reason: "gibberish_org" };
  }

  if (
    /(https?:\/\/|www\.|crypto|bitcoin|casino|viagra|seo\s+service)/i.test(
      String(message),
    )
  ) {
    return { isSpam: true, reason: "spam_keywords_or_links" };
  }

  return { isSpam: false };
}

export async function sendBrevoTransactional({
  to,
  subject,
  htmlContent,
  textContent,
  replyTo,
  scheduledAt,
  tags,
  attachment,
  headers,
  senderName = "Jasmel Acosta",
  senderEmail = process.env.RESEND_FROM_EMAIL || "jasmel@medicalbillingmb.com",
}) {
  const RESEND_API_KEY = (process.env.RESEND_API_KEY || "").trim();
  const toList = (Array.isArray(to) ? to : [{ email: to }])
    .map((item) => (typeof item === "string" ? item : item?.email || ""))
    .map((e) => e.trim())
    .filter(Boolean);

  const adminSet = new Set(
    [
      process.env.ADMIN_EMAIL || "",
      "jasmel@medicalbillingmb.com",
      "jasmelacosta@gmail.com",
    ]
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
  const isAdminAlert = toList.some((e) => adminSet.has(e.toLowerCase()));
  if (isAdminAlert) {
    const plainPreview = String(textContent || htmlContent || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 420);
    await sendTelegramAlert(subject, plainPreview ? [plainPreview] : []);
  }

  if (RESEND_API_KEY && toList.length > 0) {
    try {
      const cleanFrom = (
        process.env.RESEND_FROM_EMAIL ||
        senderEmail ||
        "jasmel@medicalbillingmb.com"
      ).trim();
      const replyEmail =
        typeof replyTo === "string"
          ? replyTo.trim()
          : replyTo?.email
            ? String(replyTo.email).trim()
            : "jasmel@medicalbillingmb.com";

      const isFollowUp =
        Array.isArray(tags) &&
        tags.some((t) => /nurture|followup|casestudy/i.test(String(t)));
      const hasExplicitUnsub =
        headers &&
        typeof headers === "object" &&
        Object.keys(headers).some((k) => k.toLowerCase() === "list-unsubscribe");
      const defaultHttpsUnsub =
        isFollowUp && !hasExplicitUnsub && toList.length === 1
          ? buildHttpsOptOutUrl(toList[0])
          : "";
      const rawMergedHeaders = {
        ...(isFollowUp && !hasExplicitUnsub
          ? buildListUnsubscribeHeaders({ httpsOptOutUrl: defaultHttpsUnsub })
          : {}),
        ...(headers && typeof headers === "object" ? headers : {}),
      };
      // RFC 8058 safeguard: strip List-Unsubscribe-Post if List-Unsubscribe lacks an https:// URI
      const mergedHeaders = sanitizeOneClickHeaders(rawMergedHeaders);

      const resendPayload = {
        from: senderName ? `${senderName} <${cleanFrom}>` : cleanFrom,
        to: toList,
        subject,
        ...(htmlContent ? { html: htmlContent } : {}),
        ...(textContent ? { text: textContent } : {}),
        ...(replyEmail ? { reply_to: replyEmail } : {}),
        ...(scheduledAt ? { scheduled_at: scheduledAt } : {}),
        ...(Object.keys(mergedHeaders).length > 0
          ? { headers: mergedHeaders }
          : {}),
        ...(Array.isArray(attachment) && attachment.length > 0
          ? {
              attachments: attachment.map((a) => ({
                filename: a.name || a.filename || "attachment",
                content: a.content,
              })),
            }
          : {}),
        ...(Array.isArray(tags) && tags.length > 0
          ? {
              tags: tags.slice(0, 5).map((t, idx) => ({
                name: idx === 0 ? "campaign" : `tag_${idx}`,
                value:
                  String(t)
                    .replace(/[^a-zA-Z0-9_-]/g, "_")
                    .slice(0, 256) || "mbmb",
              })),
            }
          : {}),
      };

      let res = await fetch(RESEND_API_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${RESEND_API_KEY}`,
        },
        body: JSON.stringify(resendPayload),
      });

      if (res.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 650));
        res = await fetch(RESEND_API_URL, {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${RESEND_API_KEY}`,
          },
          body: JSON.stringify(resendPayload),
        });
      }

      if (!res.ok) {
        const errorText = await res.text();
        console.warn("Resend SMTP API error:", res.status);
        return {
          sent: false,
          provider: "resend",
          status: res.status,
          retryable: res.status === 429,
          providerAccepted: false,
          error: errorText,
        };
      }

      const data = await res.json();
      return { sent: true, provider: "resend", messageId: data?.id };
    } catch {
      console.error("Resend send exception");
      return {
        sent: false,
        provider: "resend",
        outcome: "unknown",
        retryable: false,
        error: "network_or_response_error",
      };
    }
  }

  const BREVO_API_KEY = process.env.BREVO_API_KEY;
  if (!BREVO_API_KEY) {
    console.warn(
      "RESEND_API_KEY / BREVO_API_KEY is not configured. Skipping email send.",
    );
    return { sent: false, reason: "missing_api_key" };
  }

  try {
    const payload = {
      sender: { name: senderName, email: senderEmail },
      to: Array.isArray(to) ? to : [{ email: to }],
      subject,
      ...(htmlContent ? { htmlContent } : {}),
      ...(textContent ? { textContent } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(scheduledAt ? { scheduledAt } : {}),
      ...(Array.isArray(tags) && tags.length > 0 ? { tags } : {}),
      ...(Array.isArray(attachment) && attachment.length > 0
        ? { attachment }
        : {}),
    };

    const res = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "api-key": BREVO_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.warn("Brevo SMTP API error:", res.status, errorText);
      return { sent: false, status: res.status, error: errorText };
    }

    const data = await res.json();
    return { sent: true, messageId: data?.messageId };
  } catch (error) {
    console.error("Brevo send exception:", error);
    return { sent: false, error: error.message };
  }
}

export async function syncBrevoContact({
  email,
  fullName = "",
  organization = "",
  phone = "",
  inquiryType = "general",
}) {
  if (!email) return { synced: false };

  if (process.env.MONGODB_URI && process.env.SEK) {
    try {
      const client = await connect();
      await client
        .db(process.env.MBMB || "mbmb")
        .collection("mbmb_leads")
        .updateOne(
          { email: email.trim().toLowerCase() },
          {
            $set: {
              email: email.trim().toLowerCase(),
              fullName,
              orgName: organization,
              phone,
              inquiryType,
              updatedAt: new Date().toISOString(),
            },
            $setOnInsert: { createdAt: new Date().toISOString() },
          },
          { upsert: true },
        );
      return { synced: true, provider: "mongodb" };
    } catch (error) {
      console.warn("MBMB MongoDB lead sync warning:", error.message);
    }
  }

  return { synced: false, skipped: true };
}

export function buildFiveOptionConnectHubHtml({
  audience = "provider",
} = {}) {
  const safeAudience = audience === "attorney" ? "attorney" : "provider";
  return `
    <div style="margin:18px 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 14px 18px;text-align:center;">
      <div style="font-size:11px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px;">
        Skip the back-and-forth — pick whichever is easiest for you:
      </div>

      <!-- ROW 1: Phone Call Pair -->
      <div style="font-size:0;line-height:0;">
        <div style="display:inline-block;vertical-align:top;width:220px;max-width:100%;margin:4px;box-sizing:border-box;">
          <a href="https://medicalbillingmb.com/call-me?mode=call&amp;audience=${safeAudience}" style="display:block;background-color:#0066CC;border:1.5px solid #0066CC;border-radius:10px;padding:11px 12px;text-decoration:none;text-align:center;box-sizing:border-box;">
            <span style="display:block;font-size:14px;font-weight:800;color:#ffffff;line-height:1.25;">&#128222; You Call Me &rarr;</span>
            <span style="display:block;font-size:11px;font-weight:500;color:#dbeafe;line-height:1.3;margin-top:3px;">Drop your name &amp; number</span>
          </a>
        </div>
        <div style="display:inline-block;vertical-align:top;width:220px;max-width:100%;margin:4px;box-sizing:border-box;">
          <a href="tel:+17866432099" style="display:block;background-color:#0a1628;border:1.5px solid #0a1628;border-radius:10px;padding:11px 12px;text-decoration:none;text-align:center;box-sizing:border-box;">
            <span style="display:block;font-size:14px;font-weight:800;color:#ffffff;line-height:1.25;">&#128242; I’ll Call You</span>
            <span style="display:block;font-size:11px;font-weight:600;color:#38bdf8;line-height:1.3;margin-top:3px;">Tap to dial (786) 643-2099</span>
          </a>
        </div>
      </div>

      <!-- ROW 2: SMS / Text Pair -->
      <div style="font-size:0;line-height:0;">
        <div style="display:inline-block;vertical-align:top;width:220px;max-width:100%;margin:4px;box-sizing:border-box;">
          <a href="https://medicalbillingmb.com/call-me?mode=text&amp;audience=${safeAudience}" style="display:block;background-color:#ffffff;border:1.5px solid #0066CC;border-radius:10px;padding:10px 12px;text-decoration:none;text-align:center;box-sizing:border-box;">
            <span style="display:block;font-size:14px;font-weight:800;color:#0066CC;line-height:1.25;">&#128172; You Text Me &rarr;</span>
            <span style="display:block;font-size:11px;font-weight:500;color:#475569;line-height:1.3;margin-top:3px;">Leave your cell for a quick text</span>
          </a>
        </div>
        <div style="display:inline-block;vertical-align:top;width:220px;max-width:100%;margin:4px;box-sizing:border-box;">
          <a href="https://medicalbillingmb.com/call-me?mode=open-sms&amp;audience=${safeAudience}" style="display:block;background-color:#ffffff;border:1.5px solid #0f172a;border-radius:10px;padding:10px 12px;text-decoration:none;text-align:center;box-sizing:border-box;">
            <span style="display:block;font-size:14px;font-weight:800;color:#0f172a;line-height:1.25;">&#9993;&#65039; I’ll Text You</span>
            <span style="display:block;font-size:11px;font-weight:500;color:#475569;line-height:1.3;margin-top:3px;">Text (786) 643-2099 right now</span>
          </a>
        </div>
      </div>

      <!-- ROW 3: 5th Option — Slim Full-Span Virtual Consultation Bar -->
      <div style="display:inline-block;width:448px;max-width:100%;margin:6px auto 0;box-sizing:border-box;">
        <a href="https://medicalbillingmb.com/call-me?mode=virtual&amp;audience=${safeAudience}" style="display:block;background-color:#eff6ff;border:1px solid #93c5fd;border-radius:10px;padding:10px 14px;text-decoration:none;text-align:center;box-sizing:border-box;">
          <span style="display:block;font-size:13px;font-weight:800;color:#0369a1;line-height:1.3;">&#128467;&#65039; Make an Appointment — Free 15-Min Virtual Consultation &rarr;</span>
          <span style="display:block;font-size:11px;font-weight:500;color:#475569;line-height:1.3;margin-top:2px;">Pick a day &amp; time on your calendar · Video or Phone</span>
        </a>
      </div>
    </div>
  `;
}

export async function cancelResendScheduledEmail(
  messageId,
  env = process.env,
) {
  const cleanId = String(messageId || "").trim();
  const apiKey = String(env.RESEND_API_KEY || "").trim();
  if (!cleanId || !apiKey) {
    return { canceled: false, reason: "missing_id_or_key" };
  }
  try {
    const res = await fetch(
      `${RESEND_API_URL}/${encodeURIComponent(cleanId)}/cancel`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: "{}",
      },
    );
    return { canceled: res.ok, status: res.status };
  } catch {
    return { canceled: false, reason: "network_error" };
  }
}

export function buildDay3FollowUpEmail({
  fullName = "",
  orgName = "",
  isAttorney = false,
  optOutUrl = "",
} = {}) {
  const firstName =
    String(fullName || "")
      .trim()
      .split(/\s+/)[0] || "";
  const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
  const connectUrl = `https://medicalbillingmb.com/call-me?audience=${
    isAttorney ? "attorney" : "provider"
  }`;
  const htmlOptOut = optOutUrl
    ? `<a href="${optOutUrl}" style="color:#555555;">Unsubscribe</a> or reply STOP`
    : "Reply STOP to opt out";
  const textOptOut = optOutUrl
    ? `Unsubscribe: ${optOutUrl} (or reply STOP)`
    : "Reply STOP to opt out";

  const subject = isAttorney
    ? orgName
      ? `${orgName.toLowerCase()} medical billing review`
      : "following up on your billing inquiry"
    : orgName
      ? `following up on billing review (${orgName.toLowerCase()})`
      : "following up on your billing inquiry";

  const htmlContent = isAttorney
    ? `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.58;color:#222222;max-width:580px;">
        <p style="margin:0 0 14px;">${greeting}</p>
        <p style="margin:0 0 14px;">Following up on your recent inquiry about medical billing chronology and EOB reconciliation support for legal teams.</p>
        <p style="margin:0 0 16px;">If you would like to discuss scope, workflow, or a sample review, feel free to reply here or use the contact link below. Please do not include patient names or protected health information (PHI) in email.</p>
        <p style="margin:0;">– Jasmel<br/><span style="color:#555555;font-size:13px;">Jasmel Acosta · Medical Billing Miami Beach<br/>401 69th St, Miami Beach, FL 33141 · (786) 643-2099 · <a href="${connectUrl}" style="color:#1155cc;">contact options</a> · ${htmlOptOut}</span></p>
      </div>`
    : `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.58;color:#222222;max-width:580px;">
        <p style="margin:0 0 14px;">${greeting}</p>
        <p style="margin:0 0 14px;">Following up on your recent medical billing inquiry. We work with South Florida practices to review claim denials, coding workflows, and payer follow-up inside their existing EHR.</p>
        <p style="margin:0 0 16px;">If you would like to talk through your current billing setup or schedule a brief call, reply here or pick a time below. Please do not include patient names or protected health information (PHI) in email.</p>
        <p style="margin:0;">– Jasmel<br/><span style="color:#555555;font-size:13px;">Jasmel Acosta · Medical Billing Miami Beach<br/>401 69th St, Miami Beach, FL 33141 · (786) 643-2099 · <a href="${connectUrl}" style="color:#1155cc;">contact options</a> · ${htmlOptOut}</span></p>
      </div>`;

  const textContent = isAttorney
    ? `${greeting}\n\nFollowing up on your recent inquiry about medical billing chronology and EOB reconciliation support for legal teams.\n\nIf you would like to discuss scope, workflow, or a sample review, feel free to reply here or use the contact link below. Please do not include patient names or protected health information (PHI) in email.\n\n– Jasmel\nJasmel Acosta · Medical Billing Miami Beach · 401 69th St, Miami Beach, FL 33141\n(786) 643-2099 · ${connectUrl}\n${textOptOut}`
    : `${greeting}\n\nFollowing up on your recent medical billing inquiry. We work with South Florida practices to review claim denials, coding workflows, and payer follow-up inside their existing EHR.\n\nIf you would like to talk through your current billing setup or schedule a brief call, reply here or pick a time below. Please do not include patient names or protected health information (PHI) in email.\n\n– Jasmel\nJasmel Acosta · Medical Billing Miami Beach · 401 69th St, Miami Beach, FL 33141\n(786) 643-2099 · ${connectUrl}\n${textOptOut}`;

  return { subject, htmlContent, textContent };
}

/**
 * Execution-time Day-3 scheduler: NEVER pushes a pre-scheduled email to Resend before send time.
 * Records an idempotent pending job in MongoDB so suppressions/opt-outs (email OR domain) added
 * between Day 0 and Day 3 are always enforced right before sending.
 */
export async function scheduleDay3FollowUpEmail({
  email,
  fullName = "",
  orgName = "",
  isAttorney = false,
  connectFn = connect,
  env = process.env,
  nowMs = Date.now(),
} = {}) {
  if (env.EMAIL_CAMPAIGNS_PAUSED !== "false") {
    return { sent: false, queued: false, paused: true };
  }
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { sent: false, queued: false, skipped: "invalid_email" };
  }
  const dom = extractDomain(cleanEmail);
  const isFreeWebmail =
    /^(gmail|yahoo|hotmail|outlook|aol|icloud|live|msn|gmx|mail|proton)\./i.test(
      dom,
    );
  if (isFreeWebmail && !String(orgName || "").trim()) {
    return {
      sent: false,
      queued: false,
      skipped: "unverified_free_webmail_no_org",
    };
  }
  if (!env.MONGODB_URI || !env.SEK) {
    return { sent: false, queued: false, skipped: "missing_suppression_store" };
  }

  try {
    const client = await connectFn();
    const db = client.db(env.MBMB || "mbmb");
    const suppressCol = db.collection("mbmb_suppressions");
    const leadsCol = db.collection("mbmb_leads");

    const emailSup = await suppressCol.findOne({ email: cleanEmail });
    if (emailSup) {
      return { sent: false, queued: false, skipped: "suppressed_email" };
    }
    if (dom) {
      const domSup = await suppressCol.findOne({
        domain: dom,
        suppressDomain: true,
      });
      if (domSup) {
        return { sent: false, queued: false, skipped: "suppressed_domain" };
      }
    }

    const nowIso = new Date(nowMs).toISOString();
    const dueAtIso = new Date(nowMs + 70 * 60 * 60 * 1000).toISOString();
    const res = await leadsCol.updateOne(
      {
        email: cleanEmail,
        d3QueuedAt: { $exists: false },
        d3SentAt: { $exists: false },
        unsubscribed: { $ne: true },
      },
      {
        $set: {
          d3Pending: true,
          d3DueAt: dueAtIso,
          d3QueuedAt: nowIso,
          d3IsAttorney: Boolean(isAttorney),
          d3FullName: String(fullName || "").trim(),
          d3OrgName: String(orgName || "").trim(),
        },
      },
    );

    if (!res || res.modifiedCount === 0) {
      return { sent: false, queued: false, skipped: "already_queued_or_unsubscribed" };
    }
    return { sent: false, queued: true, dueAt: dueAtIso };
  } catch {
    return { sent: false, queued: false, skipped: "queue_persistence_error" };
  }
}

export function buildDay7CaseStudyEmail({
  fullName = "",
  orgName = "",
  isAttorney = false,
  optOutUrl = "",
} = {}) {
  const firstName =
    String(fullName || "")
      .trim()
      .split(/\s+/)[0] || "";
  const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
  const connectUrl = `https://medicalbillingmb.com/call-me?audience=${
    isAttorney ? "attorney" : "provider"
  }`;
  const htmlOptOut = optOutUrl
    ? `<a href="${optOutUrl}" style="color:#555555;">Unsubscribe</a> or reply STOP`
    : "Reply STOP to opt out";
  const textOptOut = optOutUrl
    ? `Unsubscribe: ${optOutUrl} (or reply STOP)`
    : "Reply STOP to opt out";

  if (isAttorney) {
    return {
      subject: orgName
        ? `checking in on billing chronology support (${orgName.toLowerCase()})`
        : "checking in on medical billing chronology support",
      htmlContent: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.58;color:#222222;max-width:580px;">
        <p style="margin:0 0 14px;">${greeting}</p>
        <p style="margin:0 0 14px;">One final check-in regarding your inquiry with Medical Billing Miami Beach. If your firm needs help organizing UB-04s, CMS-1500s, and EOBs into a clean billing summary, we are happy to discuss how we can support a sample matter.</p>
        <p style="margin:0 0 16px;">Reply anytime if you would like to connect, and please avoid sending patient names or protected health information (PHI) over email.</p>
        <p style="margin:0;">– Jasmel<br/><span style="color:#555555;font-size:13px;">Jasmel Acosta · Medical Billing Miami Beach<br/>401 69th St, Miami Beach, FL 33141 · (786) 643-2099 · <a href="${connectUrl}" style="color:#1155cc;">contact options</a> · ${htmlOptOut}</span></p>
      </div>`,
      textContent: `${greeting}\n\nOne final check-in regarding your inquiry with Medical Billing Miami Beach. If your firm needs help organizing UB-04s, CMS-1500s, and EOBs into a clean billing summary, we are happy to discuss how we can support a sample matter.\n\nReply anytime if you would like to connect, and please avoid sending patient names or protected health information (PHI) over email.\n\n– Jasmel\nJasmel Acosta · Medical Billing Miami Beach · 401 69th St, Miami Beach, FL 33141\n(786) 643-2099 · ${connectUrl}\n${textOptOut}`,
    };
  }

  return {
    subject: orgName
      ? `checking in on your billing review (${orgName.toLowerCase()})`
      : "checking in on your medical billing inquiry",
    htmlContent: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.58;color:#222222;max-width:580px;">
      <p style="margin:0 0 14px;">${greeting}</p>
      <p style="margin:0 0 14px;">One final check-in before closing your inquiry file. Whenever your practice wants a second set of eyes on denied claims, payer follow-up, or coding workflows inside your current EHR, we are glad to talk through options.</p>
      <p style="margin:0 0 16px;">Reply anytime to start a conversation, and please do not include patient names or protected health information (PHI) in email.</p>
      <p style="margin:0;">– Jasmel<br/><span style="color:#555555;font-size:13px;">Jasmel Acosta · Medical Billing Miami Beach<br/>401 69th St, Miami Beach, FL 33141 · (786) 643-2099 · <a href="${connectUrl}" style="color:#1155cc;">contact options</a> · ${htmlOptOut}</span></p>
    </div>`,
    textContent: `${greeting}\n\nOne final check-in before closing your inquiry file. Whenever your practice wants a second set of eyes on denied claims, payer follow-up, or coding workflows inside your current EHR, we are glad to talk through options.\n\nReply anytime to start a conversation, and please do not include patient names or protected health information (PHI) in email.\n\n– Jasmel\nJasmel Acosta · Medical Billing Miami Beach · 401 69th St, Miami Beach, FL 33141\n(786) 643-2099 · ${connectUrl}\n${textOptOut}`,
  };
}

export function buildProspectConfirmationEmail({
  fullName,
  orgName,
  inquiryType = "provider-consultation",
}) {
  const isAttorney = inquiryType === "attorney-pilot";
  const hubHtml = buildFiveOptionConnectHubHtml({
    audience: isAttorney ? "attorney" : "provider",
  });

  if (isAttorney) {
    return {
      subject: "We received your inquiry — Legal Billing Support | Medical Billing Miami Beach",
      htmlContent: `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>MBMB Legal Billing Inquiry</title></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:26px 12px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;border-top:4px solid #0066CC;">
          <tr>
            <td style="padding:24px 28px;font-size:15px;line-height:1.65;color:#1e293b;">
              <p style="margin:0 0 14px;">Hi <strong>${fullName}</strong>,</p>
              <p style="margin:0 0 14px;">We received your inquiry for <strong>${orgName || "your legal team"}</strong> regarding medical billing chronology and EOB reconciliation support. We will review your request and follow up to discuss scope and timing.</p>
              ${hubHtml}
              <p style="margin:0 0 14px;font-size:13px;color:#475569;background-color:#fffbeb;border:1px solid #fde68a;padding:10px 14px;border-radius:8px;">
                <strong>Privacy Reminder:</strong> Please do not attach patient names or protected health information (PHI) to email.
              </p>
              <p style="margin:18px 0 0;font-size:14px;color:#0f172a;">Talk soon,<br/><strong>Jasmel Acosta</strong><br/>Medical Billing Miami Beach · 401 69th St, Miami Beach, FL 33141 · (786) 643-2099</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
    };
  }

  return {
    subject: "We received your inquiry — Medical Billing Miami Beach",
    htmlContent: `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>MBMB Provider Inquiry</title></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:26px 12px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;border-top:4px solid #0066CC;">
          <tr>
            <td style="padding:24px 28px;font-size:15px;line-height:1.65;color:#1e293b;">
              <p style="margin:0 0 14px;">Hi <strong>${fullName}</strong>,</p>
              <p style="margin:0 0 14px;">We received your inquiry for <strong>${orgName || "your practice"}</strong>. Our Miami Beach team works directly inside your existing EHR to support claim submission, denial follow-up, and billing review.</p>
              ${hubHtml}
              <p style="margin:0 0 14px;font-size:13px;color:#475569;background-color:#fffbeb;border:1px solid #fde68a;padding:10px 14px;border-radius:8px;">
                <strong>Privacy Reminder:</strong> Please do not send patient names or protected health information (PHI) via email.
              </p>
              <p style="margin:18px 0 0;font-size:14px;color:#0f172a;">Talk soon,<br/><strong>Jasmel Acosta</strong><br/>Medical Billing Miami Beach · 401 69th St, Miami Beach, FL 33141 · (786) 643-2099</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  };
}

/**
 * Backwards-compatible helper used by /my-api/billing and /my-api/agreement
 */
export async function sendEmailNotification(subject, html) {
  return sendBrevoTransactional({
    to: getAdminRecipients(),
    subject,
    htmlContent: html,
  });
}

export { getAdminRecipients };
