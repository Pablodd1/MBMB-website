import connect from "@UTILS/connect";
import {
  buildDay7CaseStudyEmail,
  isBotOrSpamSubmission,
  sendBrevoTransactional,
} from "@UTILS/email";
import { NextResponse } from "next/server";

const FREE_WEBMAIL_RE = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|gmx|mail|proton|protonmail|comcast|att|bellsouth)\./i;

export const dynamic = "force-dynamic";
const EMAIL_CAMPAIGNS_PAUSED = process.env.EMAIL_CAMPAIGNS_PAUSED !== "false";

/**
 * Daily Automated Day-7 Nurture Follow-Up Cron (runs at 9:30 AM EST via vercel.json)
 * Currently paused per admin request until EMAIL_CAMPAIGNS_PAUSED is set to "false".
 */
export async function GET(req) {
  if (EMAIL_CAMPAIGNS_PAUSED) {
    return NextResponse.json({
      ok: true,
      paused: true,
      provider: "resend",
      message: "Email nurture campaigns are paused until further notice.",
    });
  }

  // Optional CRON_SECRET check if configured in Vercel env
  const authHeader = req.headers.get("authorization");
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  if (!process.env.MONGODB_URI || !process.env.SEK) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "MongoDB lead store not configured for nurture cron.",
      checked: 0,
      day7SentCount: 0,
    });
  }

  try {
    const client = await connect();
    const col = client.db(process.env.MBMB || "mbmb").collection("mbmb_leads");
    const leads = await col
      .find({ d7SentAt: { $exists: false }, unsubscribed: { $ne: true } })
      .limit(100)
      .toArray();
    const nowMs = Date.now();
    const sentTo = [];

    for (const c of leads) {
      const email = String(c.email || "")
        .trim()
        .toLowerCase();
      if (
        !email ||
        email.includes("medicalbillingmb.com") ||
        email.includes("jasmel")
      )
        continue;

      const spamCheck = isBotOrSpamSubmission({
        fullName: c.fullName || "",
        email,
        phone: c.phone || "",
        orgName: c.orgName || "",
        message: c.message || "",
      });
      if (spamCheck.isSpam) continue;
      if (FREE_WEBMAIL_RE.test(email) && !String(c.orgName || "").trim()) continue;

      const createdAt = c.createdAt ? new Date(c.createdAt).getTime() : 0;
      if (!createdAt) continue;
      const ageDays = (nowMs - createdAt) / (1000 * 60 * 60 * 24);

      if (ageDays >= 6.5 && ageDays <= 10.5) {
        const isAttorney = /attorney|chronology|legal/i.test(
          String(c.inquiryType || ""),
        );
        const note = buildDay7CaseStudyEmail({
          fullName: c.fullName || "",
          orgName: c.orgName || "",
          email,
          isAttorney,
        });
        const sendRes = await sendBrevoTransactional({
          to: [{ email, ...(c.fullName ? { name: c.fullName } : {}) }],
          subject: note.subject,
          htmlContent: note.htmlContent,
          textContent: note.textContent,
          tags: ["mbmb-day7-casestudy"],
          replyTo: {
            email: "jasmel@medicalbillingmb.com",
            name: "Jasmel Acosta",
          },
        });

        if (sendRes.sent) {
          await col.updateOne(
            { _id: c._id },
            { $set: { d7SentAt: new Date().toISOString() } },
          );
          sentTo.push(email);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      provider: "resend",
      checked: leads.length,
      day7SentCount: sentTo.length,
      sentTo,
    });
  } catch (error) {
    console.error("Day-7 nurture cron error:", error);
    return NextResponse.json(
      { ok: false, error: error.message },
      { status: 500 },
    );
  }
}
