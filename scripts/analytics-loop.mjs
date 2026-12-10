/**
 * MBMB Unified Closed-Loop Analytics & Personalization Engine
 * Fetches live telemetry across:
 *   1. Website Behavioral Telemetry (https://medicalbillingmb.com/my-api/telemetry)
 *   2. Email Transactional / Outbound Health (Resend API recent sends & bounce guard)
 *   3. Dynamic Site Personalization Rules
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
for (const envFile of [
  path.resolve(__dirname, "../.env.local"),
  path.resolve(__dirname, "../.env"),
  path.join(os.homedir(), ".env"),
]) {
  if (fs.existsSync(envFile)) {
    const envContent = fs.readFileSync(envFile, "utf8");
    for (const line of envContent.split(/\r?\n/)) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = (match[2] || "").replace(/^['"]|['"]$/g, "");
      }
    }
  }
}

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://medicalbillingmb.com";
const RESEND_API_KEY = process.env.RESEND_API_KEY;

async function fetchWebsiteTelemetry() {
  try {
    const res = await fetch(`${SITE_URL}/my-api/telemetry`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return { ok: false, status: res.status };
    return await res.json();
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function fetchResendEmailStats() {
  if (!RESEND_API_KEY) {
    return { ok: false, error: "Missing RESEND_API_KEY in .env.local" };
  }
  try {
    const [domRes, emailRes] = await Promise.all([
      fetch("https://api.resend.com/domains", {
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          Accept: "application/json",
        },
      }),
      fetch("https://api.resend.com/emails?limit=100", {
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          Accept: "application/json",
        },
      }),
    ]);
    if (!emailRes.ok) {
      return { ok: false, error: `Resend HTTP ${emailRes.status}` };
    }
    const domJson = domRes.ok ? await domRes.json() : { data: [] };
    const emailJson = await emailRes.json();
    const allEmails = emailJson.data || [];
    const mbmbEmails = allEmails.filter((e) =>
      String(e.from || "")
        .toLowerCase()
        .includes("medicalbillingmb.com"),
    );

    const tally = (rows) => {
      const counts = {
        total: rows.length,
        delivered: 0,
        bounced: 0,
        complained: 0,
        delayed: 0,
        other: 0,
      };
      for (const r of rows) {
        const ev = String(r.last_event || "").toLowerCase();
        if (ev === "delivered" || ev === "opened" || ev === "clicked") {
          counts.delivered += 1;
        } else if (ev === "bounced") {
          counts.bounced += 1;
        } else if (ev === "complained") {
          counts.complained += 1;
        } else if (ev === "delivery_delayed") {
          counts.delayed += 1;
        } else {
          counts.other += 1;
        }
      }
      return counts;
    };

    const mbmbDomain = (domJson.data || []).find(
      (d) => d.name === "medicalbillingmb.com",
    );
    return {
      ok: true,
      domainStatus: mbmbDomain?.status || "unknown",
      accountRecent: tally(allEmails),
      mbmbRecent: tally(mbmbEmails),
      bouncedAddresses: allEmails
        .filter(
          (e) => e.last_event === "bounced" || e.last_event === "complained",
        )
        .map((e) => ({
          to: (e.to || []).join(","),
          from: e.from,
          event: e.last_event,
        })),
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function main() {
  console.log(
    "======================================================================",
  );
  console.log("📊 MBMB UNIFIED CLOSED-LOOP ANALYTICS & DELIVERABILITY ENGINE");
  console.log(`🕒 Timestamp: ${new Date().toISOString()}`);
  console.log(
    "======================================================================\n",
  );

  const [web, email] = await Promise.all([
    fetchWebsiteTelemetry(),
    fetchResendEmailStats(),
  ]);

  console.log("1️⃣  WEBSITE REAL-TIME TELEMETRY & DYNAMIC PERSONALIZATION");
  console.log(
    "----------------------------------------------------------------------",
  );
  if (web?.ok && web?.totals) {
    const t = web.totals;
    console.log(`  • Last Event Timestamp:   ${web.updatedAt || "N/A"}`);
    console.log(
      `  • Page Views / Sessions:  ${t.pageViews || 0} page views | ${t.uniqueSessions || 0} unique sessions`,
    );
    console.log(
      `  • High-Intent Actions:    ${t.ctaClicks || 0} CTA clicks | ${t.phoneClicks || 0} phone | ${t.emailClicks || 0} email | ${t.leadSubmissions || 0} leads`,
    );
    console.log(
      `  • Engagement Depth:       ${t.scroll50 || 0} scrolled 50%+ | ${t.engaged25s || 0} 25s+ readers | ${t.calculatorUses || 0} ROI calc uses`,
    );
    console.log(
      `  • Audience Segments:      Providers: ${web.audienceSegments?.provider || 0} | Attorneys: ${web.audienceSegments?.attorney || 0} | General: ${web.audienceSegments?.general || 0}`,
    );
    console.log(
      `  • Language Split:         English (EN): ${web.languages?.en || 0} | Español (ES): ${web.languages?.es || 0}`,
    );

    console.log("  • Top Visited Pages:");
    for (const [pagePath, views] of (web.topPages || []).slice(0, 6)) {
      console.log(`      - ${String(pagePath).padEnd(35)} ${views} views`);
    }
  } else {
    console.log(
      `  ⚠️ Website telemetry endpoint status: ${JSON.stringify(web)}`,
    );
  }

  console.log(
    "\n2️⃣  RESEND EMAIL DELIVERABILITY & BOUNCE GUARD (BREVO RETIRED)",
  );
  console.log(
    "----------------------------------------------------------------------",
  );
  if (email?.ok) {
    const m = email.mbmbRecent;
    const a = email.accountRecent;
    const acctBouncePct = a.total
      ? ((a.bounced / a.total) * 100).toFixed(1)
      : "0.0";
    console.log(
      `  • medicalbillingmb.com:   ${email.domainStatus.toUpperCase()}`,
    );
    console.log(
      `  • MBMB Recent Sends:      ${m.total} total | ${m.delivered} delivered | ${m.bounced} bounced | ${m.complained} complained`,
    );
    console.log(
      `  • Account-Wide (last ${a.total}): ${a.delivered} delivered | ${a.bounced} bounced (${acctBouncePct}%) | ${a.delayed} delayed`,
    );
    if (email.bouncedAddresses.length > 0) {
      console.log("  • Recent Bounces to Suppress:");
      for (const b of email.bouncedAddresses.slice(0, 8)) {
        console.log(`      - ${b.to} (${b.event}) via ${b.from}`);
      }
    }
  } else {
    console.log(
      `  ⚠️ Resend telemetry status: ${email?.error || "Unavailable"}`,
    );
  }

  console.log(
    "\n3️⃣  ACTIVE DYNAMIC PERSONALIZATION RULES ON MEDICALBILLINGMB.COM",
  );
  console.log(
    "----------------------------------------------------------------------",
  );
  console.log("  ✅ Rule 1 (Attorney Traffic Detection):");
  console.log(
    "     Visitors arriving via /for-attorneys, ?audience=attorney, or PI/Legal UTMs",
  );
  console.log(
    '     see the "Trial Attorneys & Law Firms" hero and 72-hr chronology pilot CTA.',
  );
  console.log("  ✅ Rule 2 (Healthcare Provider Default & Switching):");
  console.log(
    '     Physicians see the "Recover 15-30% More Revenue" RCM hero + live toggle.',
  );
  console.log("  ✅ Rule 3 (Bilingual Miami Detection):");
  console.log(
    '     Spanish locales (es-*) see the "Atención en Español" quick-action bar.',
  );
  console.log(
    "======================================================================\n",
  );
}

main();
