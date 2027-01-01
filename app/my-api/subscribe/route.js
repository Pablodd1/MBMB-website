import { NextResponse } from "next/server";
import {
  sendBrevoTransactional,
  syncBrevoContact,
  scheduleDay3FollowUpEmail,
  buildFiveOptionConnectHubHtml,
  getAdminRecipients,
  isBotOrSpamSubmission,
} from "@UTILS/email";

export async function POST(req) {
  try {
    const body = await req.json();
    const email = (typeof body === "string" ? body : body.email || "").trim();
    const offerType = typeof body === "object" ? body.offerType || "provider-20-claim" : "provider-20-claim";
    const sourcePage = typeof body === "object" ? body.sourcePage || "/" : "/";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ message: "Invalid email address" }, { status: 400 });
    }

    const origin = (req.headers.get("origin") || "").toLowerCase();
    const referer = (req.headers.get("referer") || "").toLowerCase();
    const hasValidSiteOrigin =
      origin.includes("medicalbillingmb.com") ||
      referer.includes("medicalbillingmb.com") ||
      origin.includes("localhost") ||
      referer.includes("localhost");

    const hasTimingToken = typeof body === "object" && Number(body.formLoadedAt) > 0;
    if (!hasTimingToken && !hasValidSiteOrigin) {
      console.warn("Blocked direct-POST subscribe bot (missing formLoadedAt/origin)");
      return NextResponse.json({ message: "Success", filtered: true }, { status: 200 });
    }

    const spamCheck = isBotOrSpamSubmission({
      email,
      honeypot: typeof body === "object" ? (body.website || body._hp || "") : "",
      formLoadedAt: typeof body === "object" ? (body.formLoadedAt || 0) : 0,
    });
    if (spamCheck.isSpam) {
      console.warn("Blocked bot/spam subscribe submission:", spamCheck.reason);
      return NextResponse.json({ message: "Success", filtered: true }, { status: 200 });
    }

    const isAttorney = offerType.includes("attorney");
    const isChecklist = offerType.includes("checklist");

    // 1. Sync into Brevo CRM
    await syncBrevoContact({
      email,
      fullName: "",
      organization: "",
      phone: "",
      inquiryType: isAttorney
        ? "Attorney Sample Chronology Request"
        : isChecklist
        ? "2026 Florida Compliance Checklist"
        : "20-Claim Free Audit Request",
    });

    // 2. Send immediate, factual confirmation email with the requested resource
    const subject = isAttorney
      ? "Medical Billing Chronology Format Overview — Jasmel (MBMB)"
      : isChecklist
      ? "Your 2026 Florida Billing & Telehealth Checklist — Jasmel (MBMB)"
      : "Your 20-Claim Billing Review & Rate Overview — Jasmel (MBMB)";

    const checklistHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 580px; margin: 0 auto; color: #0f172a; line-height: 1.6; font-size: 14px;">
          <p>Hi there,</p>
          <p>Here is direct access to your <strong>2026 Florida Medical Billing &amp; Telehealth Checklist</strong>:</p>
          <div style="margin: 18px 0; text-align: center;">
            <a href="https://medicalbillingmb.com/resources/florida-compliance-checklist" style="display: inline-block; background: #0066CC; color: #ffffff; font-weight: bold; text-decoration: none; padding: 12px 24px; border-radius: 10px;">
              Open Checklist Resource &rarr;
            </a>
          </div>
          <p><strong>Topics covered in the checklist:</strong></p>
          <ul style="padding-left: 20px; color: #1e293b;">
            <li style="margin-bottom: 6px;"><strong>Telehealth Coding:</strong> POS 10 vs. POS 02 and payer modifier guidelines</li>
            <li style="margin-bottom: 6px;"><strong>Clinical Note Review:</strong> Documentation alignment and common modifier checks</li>
            <li style="margin-bottom: 6px;"><strong>Florida Payer Rules:</strong> Medicare, Medicare Advantage, and Medicaid routing basics</li>
            <li style="margin-bottom: 6px;"><strong>Operational Hygiene:</strong> CAQH re-attestation reminders and denial follow-up checklists</li>
          </ul>
          ${buildFiveOptionConnectHubHtml({ audience: "provider" })}
          <p style="margin-top: 22px;">
            Best,<br/>
            <strong>Jasmel Acosta</strong><br/>
            Medical Billing Miami Beach (MBMB) · 401 69th St, Miami Beach, FL 33141<br/>
            Direct: <a href="tel:+17866432099" style="color: #0066CC;">(786) 643-2099</a> · <a href="https://medicalbillingmb.com/for-providers" style="color: #0066CC;">medicalbillingmb.com/for-providers</a>
          </p>
        </div>
      `;

    const htmlContent = isChecklist
      ? checklistHtml
      : isAttorney
      ? `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a; line-height: 1.6; font-size: 14px;">
          <p>Hi there,</p>
          <p>Thanks for requesting our <strong>Medical Billing Chronology &amp; EOB Reconciliation</strong> format overview.</p>
          <p>Our administrative summaries organize UB-04s, CMS-1500s, and EOBs into an editable spreadsheet and source-referenced PDF covering dates of service, provider, procedure descriptions, billed amounts, payer adjustments, and remaining balances.</p>
          ${buildFiveOptionConnectHubHtml({ audience: "attorney" })}
          <p><strong>Have a billing packet you would like to discuss?</strong><br/>
          Use any contact option above or reply with general scope details. Please do not attach patient names or protected health information (PHI) to email.</p>
          <p style="margin-top: 22px;">
            Best,<br/>
            <strong>Jasmel Acosta</strong><br/>
            Medical Billing Miami Beach (MBMB) · 401 69th St, Miami Beach, FL 33141<br/>
            Direct: <a href="tel:+17866432099" style="color: #0066CC;">(786) 643-2099</a> · <a href="https://medicalbillingmb.com/for-attorneys" style="color: #0066CC;">medicalbillingmb.com/for-attorneys</a>
          </p>
        </div>
      `
      : `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 580px; margin: 0 auto; color: #0f172a; line-height: 1.6; font-size: 14px;">
          <p>Hi there,</p>
          <p>Thanks for requesting information about our <strong>20-Claim Billing Review</strong> and rate overview:</p>
          <ol style="padding-left: 20px; color: #1e293b;">
            <li style="margin-bottom: 8px;"><strong>Select a small sample of recent denied or underpaid claims</strong> to review coding, modifiers, and payer responses.</li>
            <li style="margin-bottom: 8px;"><strong>We discuss scope and onboarding requirements first</strong> — please do not send patient names or PHI by email.</li>
            <li style="margin-bottom: 8px;"><strong>We share a plain-English summary</strong> of common rejection patterns and workflow recommendations.</li>
          </ol>
          ${buildFiveOptionConnectHubHtml({ audience: "provider" })}
          <p><strong>Want to discuss your practice setup?</strong><br/>
          Use any option above or reply with your specialty and EHR.</p>
          <p style="margin-top: 22px;">
            Best,<br/>
            <strong>Jasmel Acosta</strong><br/>
            Medical Billing Miami Beach (MBMB) · 401 69th St, Miami Beach, FL 33141<br/>
            Direct: <a href="tel:+17866432099" style="color: #0066CC;">(786) 643-2099</a> · <a href="https://medicalbillingmb.com/for-providers" style="color: #0066CC;">medicalbillingmb.com/for-providers</a>
          </p>
        </div>
      `;

    await sendBrevoTransactional({
      to: [{ email }],
      subject,
      htmlContent,
      tags: ["mbmb-day0-instant-offer"],
      replyTo: { email: "Jasmel@medicalbillingmb.com", name: "Jasmel Acosta — MBMB" },
    });

    // 2b. Queue Day-3 personal plain-text check-in inside Brevo SMTP (+70 hours)
    await scheduleDay3FollowUpEmail({
      email,
      isAttorney,
    });

    // 3. Alert Jasmel
    await sendBrevoTransactional({
      to: getAdminRecipients(),
      subject: `🔥 Instant Offer Lead (${isAttorney ? "Attorney Chronology" : isChecklist ? "2026 Compliance Checklist" : "20-Claim Audit"}): ${email}`,
      htmlContent: `
        <div style="font-family: Arial, sans-serif; padding: 16px;">
          <h3 style="margin-top: 0;">New Instant Offer Lead Captured</h3>
          <p><strong>Email:</strong> <a href="mailto:${email}">${email}</a></p>
          <p><strong>Offer Requested:</strong> ${isAttorney ? "Attorney Redacted Sample Chronology" : isChecklist ? "2026 Florida Compliance Checklist" : "Provider 20-Claim Free Audit"}</p>
          <p><strong>Page:</strong> ${sourcePage}</p>
        </div>
      `,
      replyTo: { email },
    });

    return NextResponse.json({ message: "Success" }, { status: 200 });
  } catch (error) {
    console.error("Subscribe API error:", error);
    return NextResponse.json({ message: "Server error" }, { status: 500 });
  }
}
