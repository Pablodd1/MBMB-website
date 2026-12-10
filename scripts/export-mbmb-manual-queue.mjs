#!/usr/bin/env node
/**
 * MBMB — $0 Zero-Ban Manual Inbox (mailto:) & Click-to-Call (tel:) Action Queue
 * Reads MARKETING/leads/mbmb-outreach-ready.json, mbmb-resend-sent-log.json,
 * and mbmb-leads-enriched.json to build a clickable HTML workspace at:
 *   MARKETING/leads/mbmb-manual-action-queue.html (gitignored)
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const LEADS_DIR = path.join(ROOT, "MARKETING", "leads");
const READY_JSON = path.join(LEADS_DIR, "mbmb-outreach-ready.json");
const ENRICHED_JSON = path.join(LEADS_DIR, "mbmb-leads-enriched.json");
const SENT_LOG = path.join(LEADS_DIR, "mbmb-resend-sent-log.json");
const OUT_HTML = path.join(LEADS_DIR, "mbmb-manual-action-queue.html");

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toTelHref(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  return digits ? `tel:+${digits}` : "";
}

function main() {
  const ready = fs.existsSync(READY_JSON)
    ? JSON.parse(fs.readFileSync(READY_JSON, "utf8")).outreach || []
    : [];
  const enriched = fs.existsSync(ENRICHED_JSON)
    ? JSON.parse(fs.readFileSync(ENRICHED_JSON, "utf8")).leads || []
    : [];
  const sentMap = fs.existsSync(SENT_LOG)
    ? JSON.parse(fs.readFileSync(SENT_LOG, "utf8"))
    : {};

  const unsentEmailLeads = ready.filter(
    (x) => x.email && !sentMap[x.email.toLowerCase()],
  );
  const callLeads = enriched
    .filter((x) => x.phone && (x.decision_maker || x.audience === "attorney"))
    .slice(0, 60);

  const emailCards = unsentEmailLeads
    .map((item, idx) => {
      const mailto = `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(item.subject)}&body=${encodeURIComponent(item.body_text)}`;
      const tel = toTelHref(item.phone);
      return `<div class="card">
        <div class="meta">${idx + 1}. <strong>${esc(item.organization_name)}</strong> · ${esc(item.specialty)} · ${esc(item.city)}</div>
        <div class="sub">To: <code>${esc(item.email)}</code>${item.decision_maker ? ` · Decision-Maker: <strong>${esc(item.decision_maker)}</strong>` : ""}${tel ? ` · <a href="${tel}">${esc(item.phone)}</a>` : ""}</div>
        <div class="subj">Subject: ${esc(item.subject)}</div>
        <pre id="body-${idx}">${esc(item.body_text)}</pre>
        <div class="actions">
          <a class="btn primary" href="${mailto}">Open in Gmail / Mail App →</a>
          <button class="btn" onclick="navigator.clipboard.writeText(document.getElementById('body-${idx}').textContent)">Copy Body</button>
        </div>
      </div>`;
    })
    .join("\n");

  const callRows = callLeads
    .map((c, idx) => {
      const tel = toTelHref(c.phone);
      return `<tr>
        <td>${idx + 1}</td>
        <td><strong>${esc(c.organization_name)}</strong><br><small>${esc(c.specialty)} (${esc(c.city)})</small></td>
        <td>${esc(c.decision_maker || "Managing Partner")}<br><small>${esc(c.decision_maker_title || "")}</small></td>
        <td>${tel ? `<a class="btn" href="${tel}">📞 ${esc(c.phone)}</a>` : esc(c.phone)}</td>
        <td><small>${esc(c.offer_hook)}</small></td>
      </tr>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>MBMB Zero-Ban Daily Outreach Queue (${unsentEmailLeads.length} Emails + ${callLeads.length} Calls)</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 1100px; margin: 24px auto; padding: 0 16px; background: #0b1220; color: #e2e8f0; }
  h1, h2 { color: #38bdf8; }
  .note { background: #1e293b; border-left: 4px solid #10b981; padding: 12px 16px; border-radius: 6px; margin-bottom: 20px; }
  .card { background: #111c33; border: 1px solid #263554; border-radius: 10px; padding: 16px; margin-bottom: 14px; }
  .meta { font-size: 16px; margin-bottom: 4px; }
  .sub { font-size: 13px; color: #94a3b8; margin-bottom: 8px; }
  .subj { font-size: 13px; color: #38bdf8; margin-bottom: 8px; }
  pre { white-space: pre-wrap; background: #09101f; padding: 10px; border-radius: 6px; font-size: 12.5px; color: #cbd5e1; border: 1px solid #1e293b; }
  .actions { display: flex; gap: 10px; margin-top: 8px; }
  .btn { display: inline-block; padding: 7px 12px; border-radius: 6px; background: #1e293b; color: #e2e8f0; text-decoration: none; border: 1px solid #334155; cursor: pointer; font-size: 13px; }
  .btn.primary { background: #0284c7; border-color: #0284c7; color: #fff; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border-bottom: 1px solid #1e293b; padding: 10px 8px; text-align: left; font-size: 13px; }
  th { color: #38bdf8; }
  a { color: #38bdf8; }
</style>
</head>
<body>
  <h1>MBMB Zero-Ban Manual Outreach Queue</h1>
  <div class="note">
    <strong>Why this page protects you:</strong> Send 5–10 personal emails/day straight from your real inbox (no shared bulk ESP ban risk) and call decision-makers directly via phone. Already sent via Resend Batch 1: <strong>${Object.keys(sentMap).length}</strong>. Remaining email queue: <strong>${unsentEmailLeads.length}</strong>.
  </div>
  <h2>1. Remaining Verified Email Queue (${unsentEmailLeads.length})</h2>
  ${emailCards || "<p>All staged email targets have been contacted.</p>"}
  <h2>2. Decision-Maker Tap-to-Call Queue (${callLeads.length})</h2>
  <table>
    <thead><tr><th>#</th><th>Organization</th><th>Decision-Maker</th><th>Direct Phone</th><th>Offer Hook</th></tr></thead>
    <tbody>${callRows}</tbody>
  </table>
</body>
</html>`;

  fs.writeFileSync(OUT_HTML, html, "utf8");
  console.log(
    JSON.stringify(
      {
        outHtml: OUT_HTML,
        remaining_emails: unsentEmailLeads.length,
        already_sent: Object.keys(sentMap).length,
        call_targets: callLeads.length,
      },
      null,
      2,
    ),
  );
}

main();
