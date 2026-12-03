import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env.local');
const env = fs.readFileSync(envPath, 'utf8');
const BREVO_KEY = (env.match(/^BREVO_API_KEY=(.*)$/m) || [])[1]?.replace(/^['"]|['"]$/g, '').trim();

if (!BREVO_KEY) {
  console.error('Missing BREVO_API_KEY in .env.local');
  process.exit(1);
}

const headers = {
  'api-key': BREVO_KEY,
  Accept: 'application/json',
  'Content-Type': 'application/json',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function brevo(method, reqPath, body = null) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://api.brevo.com${reqPath}`, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.status === 429) {
      await sleep(1200);
      continue;
    }
    const txt = await res.text();
    let data = null;
    try {
      data = txt ? JSON.parse(txt) : null;
    } catch {
      data = txt;
    }
    return { status: res.status, data };
  }
  return { status: 429, data: 'Rate limited' };
}

/**
 * Detect spammy / weird / bot-generated emails:
 * - Gmail dot-trick spam (4+ dots in local part, e.g. x.e.w.ufiyis.u.k.o.9.1@gmail.com)
 * - Disposable / placeholder / system addresses
 */
export function isWeirdOrSpamEmail(email) {
  const lower = String(email || '').trim().toLowerCase();
  if (!lower || !lower.includes('@')) return true;
  const [local, domain] = lower.split('@');
  if (!local || !domain) return true;

  if ((domain === 'gmail.com' || domain === 'googlemail.com') && (local.match(/\./g) || []).length >= 4) {
    return true;
  }
  if (/^(noreply|no-reply|donotreply|mailer-daemon|postmaster|test|asdf|qwerty|example)@/i.test(lower)) {
    return true;
  }
  if (/(mailinator\.com|guerrillamail\.com|tempmail\.|10minutemail\.|yopmail\.com|trashmail\.|hedgestoneadvisors\.com|panelready\.co)/i.test(domain)) {
    return true;
  }
  return false;
}

// Off-target / non-healthcare / HOA / contractor / competitor-billing patterns for Provider List #40
const NON_PROVIDER_REGEX =
  /(firesprinkler|scaffolds?|paint(ing|astic)|centurytile|hospitality|hoas?management|fsresidential|apsmanagement|ocmanagement|ark-management|mainstreetmanagement|elitemanagement|choicemanagement|monumentcompanies|cswhoa|president\d*@|sargentcreek|precisionmedicalbilling|fraserhealth\.ca|namisacramento|namiventura|healthcarechoicesny|houstonhealthfoundation|hopeclinicmckinney)/i;

// Non-law-firm counseling patterns mistakenly added to Attorney List #41
const NON_ATTORNEY_REGEX = /(counseling|rasaspa\.com)/i;

async function fetchAllContacts() {
  const all = [];
  let offset = 0;
  while (true) {
    const res = await brevo('GET', `/v3/contacts?limit=1000&offset=${offset}`);
    const batch = res.data?.contacts || [];
    all.push(...batch);
    if (batch.length < 1000) break;
    offset += batch.length;
  }
  return all;
}

async function fetchPostCampaignBadEmails() {
  const bad = new Set();
  for (const eventType of ['hardBounces', 'blocked', 'spam', 'unsubscribed']) {
    const res = await brevo('GET', `/v3/smtp/statistics/events?limit=100&event=${eventType}&days=30`);
    for (const ev of res.data?.events || []) {
      if (ev.email) bad.add(ev.email.toLowerCase());
    }
  }
  const softRes = await brevo('GET', '/v3/smtp/statistics/events?limit=100&event=softBounces&days=30');
  for (const ev of softRes.data?.events || []) {
    if (ev.email && /Unable to find MX|does not exist|no such user|unknown user/i.test(ev.reason || '')) {
      bad.add(ev.email.toLowerCase());
    }
  }
  return bad;
}

async function run() {
  console.log('=== MBMB BREVO POST-CAMPAIGN SPAM, BOUNCE & LIST HYGIENE CLEANER ===\n');

  const [allContacts, eventBadEmails] = await Promise.all([
    fetchAllContacts(),
    fetchPostCampaignBadEmails(),
  ]);

  const toDelete = new Map();
  const removeFromList40 = [];
  const removeFromList41 = [];

  for (const c of allContacts) {
    const email = (c.email || '').toLowerCase();
    if (!email || email === 'telemetry-store@medicalbillingmb.com') continue;

    if (c.emailBlacklisted || eventBadEmails.has(email) || isWeirdOrSpamEmail(email)) {
      toDelete.set(c.id, {
        id: c.id,
        email,
        reason: isWeirdOrSpamEmail(email)
          ? 'weird/spam'
          : eventBadEmails.has(email)
            ? 'hardBounce/blocked/spam/unsub'
            : 'blacklisted',
      });
      continue;
    }

    const lists = c.listIds || [];
    if (lists.includes(40) && NON_PROVIDER_REGEX.test(email)) {
      removeFromList40.push(email);
    }
    if (lists.includes(41) && NON_ATTORNEY_REGEX.test(email)) {
      removeFromList41.push(email);
    }
  }

  console.log(`Total Brevo contacts scanned: ${allContacts.length}`);
  console.log(`Weird/Spam/Blocked/Bounced contacts to DELETE permanently: ${toDelete.size}`);
  for (const item of toDelete.values()) {
    console.log(`  - DELETE ${item.email} (${item.reason})`);
  }

  let deleted = 0;
  for (const item of toDelete.values()) {
    const res = await brevo('DELETE', `/v3/contacts/${encodeURIComponent(String(item.id))}`);
    if (res.status === 204 || res.status === 200 || res.status === 404) {
      deleted++;
    } else {
      console.warn(`  WARN deleting ${item.email}: HTTP ${res.status}`, res.data);
    }
    await sleep(150);
  }
  console.log(`Deleted ${deleted} spam/blocked/bounced contacts from Brevo.\n`);

  if (removeFromList40.length > 0) {
    console.log(`Removing ${removeFromList40.length} off-target contacts (HOAs, contractors, out-of-state, competitor) from List #40:`);
    removeFromList40.forEach((e) => console.log(`  - ${e}`));
    const r40 = await brevo('POST', '/v3/contacts/lists/40/contacts/remove', { emails: removeFromList40 });
    console.log(`List #40 cleanup response: HTTP ${r40.status}`);
  } else {
    console.log('List #40 already clean of off-target domains.');
  }

  if (removeFromList41.length > 0) {
    console.log(`\nRemoving ${removeFromList41.length} non-law-firm counseling contacts from List #41:`);
    removeFromList41.forEach((e) => console.log(`  - ${e}`));
    const r41 = await brevo('POST', '/v3/contacts/lists/41/contacts/remove', { emails: removeFromList41 });
    console.log(`List #41 cleanup response: HTTP ${r41.status}`);
  } else {
    console.log('List #41 already clean of non-law-firm domains.');
  }

  const listsAfter = await brevo('GET', '/v3/contacts/lists?limit=50');
  console.log('\n=== CLEANED TARGET LISTS ===');
  for (const l of listsAfter.data?.lists || []) {
    if (l.id === 40 || l.id === 41 || l.id === 29) {
      console.log(`- List #${l.id} "${l.name}": ${l.uniqueSubscribers} clean contacts`);
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
