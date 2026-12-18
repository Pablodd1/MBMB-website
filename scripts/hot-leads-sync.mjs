#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const eqIdx = trimmed.indexOf('=');
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key] && val && val !== '[SENSITIVE]') process.env[key] = val;
  }
}

const ROOT = path.resolve(import.meta.dirname, '..');
loadEnvFile(path.join(ROOT, '.env.local'));
loadEnvFile(path.join(ROOT, '.env'));
loadEnvFile(path.join(os.homedir(), '.env'));

const RESEND_API_KEY = (process.env.RESEND_API_KEY || '').trim();
if (!RESEND_API_KEY) {
  console.error('Missing RESEND_API_KEY in .env.local or environment.');
  process.exit(1);
}

const ENRICHED_JSON = path.join(ROOT, 'MARKETING', 'leads', 'mbmb-leads-enriched.json');
const SENT_LOG_JSON = path.join(ROOT, 'MARKETING', 'leads', 'mbmb-resend-sent-log.json');

export function buildPersonalPlainTextNote({ firstName, orgName, isAttorney = false }) {
  const greeting = firstName ? `Hi ${firstName},` : 'Hi there,';
  if (isAttorney) {
    return {
      subject: orgName ? `Quick question re: ${orgName} medical bill chronologies` : 'Quick question re: injury billing chronologies',
      textContent: `${greeting}

Saw our earlier note went through cleanly this week. If your team has a messy Personal Injury file sitting on a desk right now, send us 1 case—our U.S. AAPC coders will turn around a Bates-linked chronology (Excel + PDF) with duplicate CPT charges flagged and EOBs reconciled in 72 hours.

Want me to send over a 1-page redacted sample table first so you can see the exact layout?

Best,
Jasmel Acosta
Medical Billing Miami Beach
(786) 643-2099
https://medicalbillingmb.com/for-attorneys`,
    };
  }

  return {
    subject: orgName ? `20 denied claims test for ${orgName}` : 'Quick question — 20 denied claims test',
    textContent: `${greeting}

Following up briefly from Medical Billing Miami Beach. Instead of a sales pitch, if you have 20 denied or underpaid claims sitting in your EHR right now, our U.S. AAPC-certified fulfillment team will audit them in 48 hours and estimate the recoverable dollars—free.

Are you open to a quick 10-minute call this week, or should I send over the 1-page instructions?

Best,
Jasmel Acosta
Medical Billing Miami Beach
(786) 643-2099
https://medicalbillingmb.com/for-providers`,
  };
}

async function fetchResendEmails(limit = 100) {
  const res = await fetch(`https://api.resend.com/emails?limit=${limit}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${RESEND_API_KEY}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Resend API error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data.data || [];
}

async function run() {
  console.log('=== MBMB RESEND TELEMETRY & PERSONAL FOLLOW-UP SYNC ===\n');

  const [emails, enrichedRaw, sentLog] = await Promise.all([
    fetchResendEmails(100),
    fs.existsSync(ENRICHED_JSON) ? JSON.parse(fs.readFileSync(ENRICHED_JSON, 'utf8')) : { leads: [] },
    fs.existsSync(SENT_LOG_JSON) ? JSON.parse(fs.readFileSync(SENT_LOG_JSON, 'utf8')) : {},
  ]);

  const leadIndex = new Map();
  for (const row of enrichedRaw.leads || []) {
    if (row.email) leadIndex.set(String(row.email).toLowerCase().trim(), row);
  }

  const mbmbEvents = emails.filter((e) => String(e.from || '').toLowerCase().includes('medicalbillingmb.com'));
  const suppressed = new Set();
  const byEmail = new Map();

  for (const ev of mbmbEvents) {
    const to = String((ev.to && ev.to[0]) || '').toLowerCase().trim();
    if (!to || to.includes('medicalbillingmb.com') || to.includes('jasmel')) continue;

    if (ev.last_event === 'bounced' || ev.last_event === 'complained') {
      suppressed.add(to);
    }

    const meta = leadIndex.get(to) || {};
    const cur = byEmail.get(to) || {
      email: to,
      orgName: meta.organization_name || sentLog[to]?.org || '',
      audience: meta.audience || sentLog[to]?.audience || '',
      phone: meta.phone || '',
      events: [],
      clicks: 0,
      opens: 0,
      delivered: 0,
      lastEvent: ev.last_event,
      lastDate: ev.created_at,
    };

    cur.events.push(ev.last_event);
    if (ev.last_event === 'clicked') cur.clicks += 1;
    if (ev.last_event === 'opened') cur.opens += 1;
    if (ev.last_event === 'delivered') cur.delivered += 1;
    if (String(ev.created_at) > String(cur.lastDate)) {
      cur.lastDate = ev.created_at;
      cur.lastEvent = ev.last_event;
    }
    byEmail.set(to, cur);
  }

  const clean = [...byEmail.values()]
    .filter((x) => !suppressed.has(x.email))
    .sort((a, b) => (b.clicks - a.clicks) || (b.opens - a.opens) || String(b.lastDate).localeCompare(String(a.lastDate)));

  console.log(`MBMB Resend Emails Scanned (last 100 global): ${mbmbEvents.length}`);
  console.log(`Active Clean Contacts Tracked: ${clean.length} | Suppressed/Bounced: ${suppressed.size}\n`);

  console.log('--- TOP TRACKED CONTACTS ---');
  clean.slice(0, 20).forEach((l, idx) => {
    console.log(
      `${idx + 1}. ${l.email} | Org: ${l.orgName || '-'} | Status: ${l.lastEvent} | Clicks: ${l.clicks} | Opens: ${l.opens} | Last: ${l.lastDate}`
    );
  });

  const sendIdx = process.argv.indexOf('--send-personal-note');
  if (sendIdx !== -1 && process.argv[sendIdx + 1]) {
    const targetEmail = process.argv[sendIdx + 1].trim().toLowerCase();
    if (suppressed.has(targetEmail)) {
      console.error(`Blocked: ${targetEmail} previously bounced or complained.`);
      process.exit(1);
    }
    const matched = byEmail.get(targetEmail) || leadIndex.get(targetEmail) || {};
    const isAttorney = /attorney|legal/i.test(String(matched.audience || ''));
    const note = buildPersonalPlainTextNote({
      firstName: matched.first_name || '',
      orgName: matched.orgName || matched.organization_name || '',
      isAttorney,
    });
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'Jasmel Acosta <jasmel@medicalbillingmb.com>',
        to: [targetEmail],
        reply_to: 'jasmel@medicalbillingmb.com',
        subject: note.subject,
        text: note.textContent,
      }),
    });
    const out = await res.json().catch(() => ({}));
    console.log(`\nSent personal plain-text Resend note to ${targetEmail}: HTTP ${res.status}`, JSON.stringify(out));
  } else {
    console.log('\n--- READY-TO-SEND PLAIN-TEXT PERSONAL NOTE PREVIEW ---');
    const sample = buildPersonalPlainTextNote({ firstName: 'Dr.', orgName: 'Your Practice', isAttorney: false });
    console.log(`Subject: ${sample.subject}\n\n${sample.textContent}`);
    console.log('\n(Run `node scripts/hot-leads-sync.mjs --send-personal-note <email>` to dispatch via Resend.)');
  }
}

run().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
