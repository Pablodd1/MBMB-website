#!/usr/bin/env node
/**
 * MBMB — Throttled Resend Cold Outreach Sender (medicalbillingmb.com VERIFIED)
 * Reads MARKETING/leads/mbmb-outreach-ready.json and supports:
 *   --dry-run   (default; prints recipients & subjects without sending)
 *   --send --limit 10   (sends live via Resend with 2s spacing & sent-log dedupe)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  PUBLIC_WEBMAIL_DOMAINS,
  checkHoldLock,
  humanDelayMs,
  inspectOutboundEmail,
} from "./lib/deliverability-guard.mjs";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.includes("=")) continue;
    const eq = t.indexOf("=");
    const k = t.slice(0, eq).trim();
    const v = t
      .slice(eq + 1)
      .trim()
      .replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

const ROOT = path.resolve(import.meta.dirname, "..");
loadEnvFile(path.join(ROOT, ".env.local"));
loadEnvFile(path.join(ROOT, ".env"));
loadEnvFile(path.join(os.homedir(), ".env"));

const IN_JSON = path.join(
  ROOT,
  "MARKETING",
  "leads",
  "mbmb-outreach-ready.json",
);
const SENT_LOG = path.join(
  ROOT,
  "MARKETING",
  "leads",
  "mbmb-resend-sent-log.json",
);

const args = process.argv.slice(2);
const doSend = args.includes("--send");
const limitIdx = args.indexOf("--limit");
const limit =
  limitIdx !== -1 && args[limitIdx + 1] ? Number(args[limitIdx + 1]) : 10;

async function main() {
  if (!fs.existsSync(IN_JSON)) {
    throw new Error(
      `Missing ${IN_JSON}. Run personalize-mbmb-outreach.mjs first.`,
    );
  }
  const data = JSON.parse(fs.readFileSync(IN_JSON, "utf8"));
  const sentMap = fs.existsSync(SENT_LOG)
    ? JSON.parse(fs.readFileSync(SENT_LOG, "utf8"))
    : {};

  const queue = (data.outreach || [])
    .filter((item) => item.email && !sentMap[item.email.toLowerCase()])
    .slice(0, limit);

  console.log(
    `Mode: ${doSend ? "LIVE SEND (Resend)" : "DRY-RUN"} | Candidates queued: ${queue.length} (Already sent: ${Object.keys(sentMap).length})`,
  );

  if (!doSend) {
    for (const q of queue) {
      console.log(
        `  [DRY-RUN] [${q.audience}] ${q.organization_name} -> ${q.email} | Subject: "${q.subject}"`,
      );
    }
    return;
  }

  const hold = checkHoldLock(ROOT);
  if (hold.held) {
    throw new Error(`OUTREACH_HOLD active (${hold.file}): refusing MBMB send until owner approves.`);
  }
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is required in .env.local for --send");
  }

  // Deliverability circuit breaker: inspect recent account bounces/complaints before sending (tight 3% cap)
  const recentRes = await fetch("https://api.resend.com/emails?limit=100", {
    headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
  });
  const suppressed = new Set();
  if (recentRes.ok) {
    const recentJson = await recentRes.json();
    const rows = recentJson.data || [];
    let bounces = 0;
    let complaints = 0;
    for (const r of rows) {
      if (r.last_event === "bounced") {
        bounces += 1;
        for (const e of r.to || []) suppressed.add(String(e).toLowerCase());
      } else if (r.last_event === "complained") {
        complaints += 1;
        for (const e of r.to || []) suppressed.add(String(e).toLowerCase());
      }
    }
    const bounceRate = rows.length ? (bounces / rows.length) * 100 : 0;
    if (complaints > 0 || bounceRate >= 3.0) {
      throw new Error(
        `CIRCUIT BREAKER TRIGGERED: Account bounce rate ${bounceRate.toFixed(1)}% or complaints=${complaints}. Refusing outbound send to protect Resend reputation.`,
      );
    }
  }

  const sentDomains = new Set();
  for (const q of queue) {
    const emLow = String(q.email || "").toLowerCase().trim();
    if (suppressed.has(emLow)) {
      console.log(`  SKIP (suppressed bounce) -> ${emLow}`);
      continue;
    }
    const dom = emLow.split("@")[1] || "";
    if (dom && !PUBLIC_WEBMAIL_DOMAINS.has(dom) && sentDomains.has(dom)) {
      console.log(`  SKIP (same-wave domain cooldown) -> ${emLow}`);
      continue;
    }
    const gate = inspectOutboundEmail({
      toEmail: emLow,
      subject: q.subject,
      textBody: q.body_text,
      isColdStep1: true,
      hasReplyThread: false,
      forbiddenBrandStrings: ["ai dynamic pro", "hotelrateintel.com", "305business.llc"],
    });
    if (!gate.ok) {
      console.log(`  SKIP (deliverability_guard: ${gate.issues.join("; ")}) -> ${emLow}`);
      continue;
    }
    const unsubMail = "mailto:Jasmel@medicalbillingmb.com?subject=Unsubscribe";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Jasmel Acosta <Jasmel@medicalbillingmb.com>",
        to: [emLow],
        reply_to: "Jasmel@medicalbillingmb.com",
        subject: q.subject,
        text: q.body_text,
        headers: {
          "List-Unsubscribe": `<${unsubMail}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (res.ok) {
      sentMap[emLow] = {
        id: out.id,
        sentAt: new Date().toISOString(),
        subject: q.subject,
      };
      if (dom && !PUBLIC_WEBMAIL_DOMAINS.has(dom)) sentDomains.add(dom);
      fs.writeFileSync(SENT_LOG, JSON.stringify(sentMap, null, 2), "utf8");
      console.log(`  SENT -> ${emLow} (${out.id})`);
    } else {
      console.warn(`  FAIL -> ${emLow}:`, JSON.stringify(out));
    }
    await new Promise((r) => setTimeout(r, humanDelayMs(28, 62)));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
