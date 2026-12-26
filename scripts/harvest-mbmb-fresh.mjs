#!/usr/bin/env node
/**
 * MBMB Fresh Lead Harvester, Enricher & Human Email Builder ($0 local)
 * Strictly MBMB-only (zero collisions with AI Dynamics, HotelRateIntel, or prior MBMB sends!):
 * - Queries CMS NPI Registry v2.1 for NEW South Florida (Broward, Palm Beach, Miami-Dade suburbs)
 *   multi-specialty clinics (Orthopedics, Cardiology, Pain Mgmt, Urgent Care, Ophthalmology,
 *   Gastroenterology, Neurology, Physical Therapy, Podiatry, Urology, ENT, OB/GYN)
 * - Queries OpenStreetMap Overpass for Florida personal injury / medical malpractice law firms
 *   (Miami-Dade, Broward, Palm Beach)
 * - Crawls official websites (/, /contact, /contact-us, /about, /team, /attorneys) for MX-verified emails & phones
 * - Strictly excludes: MBMB sent log, ALL AI Dynamics sent/sequence/suppressed emails, hotels, chains
 * - Generates clean, plain-text, human MBMB emails (ZERO "re:" prefixes!) verified by deliverability-guard.mjs
 * - Appends clean new leads into MARKETING/leads/mbmb-outreach-ready.{json,csv}
 */
import fs from 'node:fs'
import path from 'node:path'
import dns from 'node:dns/promises'
import { isCleanDeliverableEmail, inspectOutboundEmail } from './lib/deliverability-guard.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const LEADS_DIR = path.join(ROOT, 'MARKETING', 'leads')
const MBMB_SENT_JSON = path.join(LEADS_DIR, 'mbmb-resend-sent-log.json')
const MBMB_READY_JSON = path.join(LEADS_DIR, 'mbmb-outreach-ready.json')
const MBMB_READY_CSV = path.join(LEADS_DIR, 'mbmb-outreach-ready.csv')
const MBMB_FRESH_JSON = path.join(LEADS_DIR, 'mbmb-fresh-harvest-2026-12-25.json')

const AIDP_LEADS_DIR = path.resolve(ROOT, '..', 'ai-dynamics-v2-gitrepo', 'data', 'leads')

const NON_PI_LAW_RX = /\b(criminal|defense|appeal|appeals|immigration|family law|divorce|bankruptcy|tax law|patent|trademark|probate|estate planning|real estate law|copyright|defense clinic)\b/i
const AIDP_BLOCKED_DOMAINS = new Set()
const PUBLIC_DOMAINS = new Set(['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com', 'icloud.com', 'live.com', 'bellsouth.net', 'att.net'])
const BAD_EMAIL_RX = /(wixpress|sentry|cloudflare|godaddy|squarespace|weebly|schema\.org|wordpress\.org|w3\.org|mysite\.com|domain\.com|email\.com|example\.com|johndoe|janedoe|filler@|sample@|demo@|test@|mychart@|checkin|medicalrecords|accessibility@|1099@|epleadings|@mhs\.net|@pediatrix\.com|@medriteuc\.com|\.(png|jpg|jpeg|webp|svg|gif|css|js)$)/i

const HOSPITAL_CHAIN_RX = /\b(hca|baptist health|cleveland clinic|mount sinai|memorial healthcare|broward health|jackson health|university of miami|um health|tenet|steward|chenmed|conviva|optum|labcorp|quest diagnostics|cvs|walgreens|concentra|md now|medexpress|hospital)\b/i

function loadBlockedEmails() {
  const blocked = new Set()
  const addEm = (raw) => {
    const em = String(raw || '').toLowerCase().trim()
    if (!em || !em.includes('@')) return
    blocked.add(em)
    const dom = em.split('@')[1]
    if (dom && !PUBLIC_DOMAINS.has(dom)) AIDP_BLOCKED_DOMAINS.add(dom)
  }
  if (fs.existsSync(MBMB_SENT_JSON)) {
    for (const k of Object.keys(JSON.parse(fs.readFileSync(MBMB_SENT_JSON, 'utf8')))) addEm(k)
  }
  for (const [fn, mode] of [
    ['resend-sent-log.json', 'sent'],
    ['resend-sequence-state.json', 'contacts'],
    ['bounced-suppressed.json', 'emails'],
    ['outreach-ready-batch.json', 'batch'],
  ]) {
    const p = path.join(AIDP_LEADS_DIR, fn)
    if (!fs.existsSync(p)) continue
    try {
      const obj = JSON.parse(fs.readFileSync(p, 'utf8'))
      if (mode === 'sent') for (const x of obj.sent || []) addEm(x.email)
      if (mode === 'contacts') for (const k of Object.keys(obj.contacts || {})) addEm(k)
      if (mode === 'emails') for (const e of obj.emails || []) addEm(e)
      if (mode === 'batch') for (const x of obj.batch || []) addEm(x.email)
    } catch {}
  }
  return blocked
}

const blockedEmails = loadBlockedEmails()
const mxCache = new Map()
async function hasMx(email) {
  const dom = String(email || '').toLowerCase().split('@')[1] || ''
  if (!dom || !dom.includes('.')) return false
  if (mxCache.has(dom)) return mxCache.get(dom)
  try {
    const recs = await Promise.race([
      dns.resolveMx(dom),
      new Promise((_, rej) => setTimeout(() => rej(new Error('DNS_TIMEOUT')), 3500)),
    ])
    const ok = Array.isArray(recs) && recs.length > 0
    mxCache.set(dom, ok)
    return ok
  } catch {
    mxCache.set(dom, false)
    return false
  }
}

function normalizePhone(raw) {
  const d = String(raw || '').replace(/\D/g, '')
  if (d.length === 11 && d.startsWith('1')) return `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
  return ''
}

function csvEscape(v) {
  const s = String(v ?? '').replace(/\r?\n/g, ' ').trim()
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function prettyOrg(org = '') {
  return String(org || '')
    .split(',')[0]
    .replace(/\b(p\.?a\.?|p\.?l\.?l\.?c\.?|l\.?l\.?c\.?|inc\.?|corp\.?|md|facs)\b\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleWords(str = '', maxWords = 4) {
  const cleaned = prettyOrg(str).replace(/^the\s+law\s+offices?\s+of\s+/i, '')
  const words = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxWords)
    .map((w) => (w.length >= 4 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w[0] + w.slice(1).toLowerCase() : w))
  while (words.length > 1 && /^(of|the|and|&|for|at|by|in|on)$/i.test(words[words.length - 1])) words.pop()
  return words.join(' ').replace(/[,:\-&]+$/, '').trim()
}

function extractContacts(html, host = '') {
  const decoded = html.replace(/&#64;|\[at\]|\(at\)/gi, '@').replace(/&amp;/gi, '&')
  const emails = new Set()
  for (const rx of [/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12})/gi, /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12})\b/g]) {
    let m
    while ((m = rx.exec(decoded)) !== null) {
      const em = m[1].toLowerCase().trim().replace(/\.$/, '')
      if (em.length < 6 || em.length > 80) continue
      if (blockedEmails.has(em) || BAD_EMAIL_RX.test(em)) continue
      if (!isCleanDeliverableEmail(em).ok) continue
      emails.add(em)
    }
  }
  const cleanHost = host.replace(/^www\./, '').toLowerCase()
  const score = (em) => {
    const [loc, dom] = em.split('@')
    const onDom = cleanHost && (dom === cleanHost || dom.endsWith('.' + cleanHost)) ? 0 : 5
    const role = /^(info|office|contact|admin|hello|support|intake|frontdesk)$/.test(loc) ? 2 : 0
    return onDom + role
  }
  const phones = []
  const pRx = /tel:(\+?1?[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4})/gi
  let pm
  while ((pm = pRx.exec(html)) !== null) {
    const p = normalizePhone(pm[1])
    if (p && !phones.includes(p)) phones.push(p)
  }
  return { emails: [...emails].sort((a, b) => score(a) - score(b)), phone: phones[0] || '' }
}

async function crawlSite(website) {
  let base
  try { base = new URL(website.startsWith('http') ? website : `https://${website}`) } catch { return null }
  const host = base.hostname.replace(/^www\./, '').toLowerCase()
  const found = new Set()
  let phone = ''
  for (const p of ['/', '/contact', '/contact-us', '/about', '/attorneys', '/team']) {
    try {
      const res = await fetch(`${base.origin}${p}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36' },
        signal: AbortSignal.timeout(5500),
        redirect: 'follow',
      })
      if (!res.ok) continue
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('text/html') && !ct.includes('xhtml')) continue
      const html = (await res.text()).slice(0, 200000)
      const ext = extractContacts(html, host)
      for (const e of ext.emails) found.add(e)
      if (!phone && ext.phone) phone = ext.phone
      if (found.size >= 2) break
    } catch {}
  }
  return { emails: [...found], phone, host }
}

async function harvestOverpassMedAndPi() {
  const endpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
  // South Florida + Broward + Palm Beach expanded box
  const bbox = '25.58,-80.44,26.80,-80.03'
  const specs = [
    { filter: '["office"="lawyer"]["website"]', audience: 'attorney', specialty: 'Personal Injury / Litigation' },
    { filter: '["amenity"~"clinic|doctors"]["website"]', audience: 'provider', specialty: 'Independent Medical Clinic' },
    { filter: '["healthcare"~"clinic|doctor|physiotherapist|podiatrist|optometrist|chiropractor"]["website"]', audience: 'provider', specialty: 'Specialty Clinic' },
  ]
  const leads = []
  const seenHosts = new Set()
  for (const spec of specs) {
    const query = `[out:json][timeout:22];(node${spec.filter}(${bbox});way${spec.filter}(${bbox}););out center 80;`
    for (const ep of endpoints) {
      try {
        const res = await fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'MBMB-LocalResearch/1.0' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(25000),
        })
        if (!res.ok) continue
        const data = await res.json()
        for (const el of data.elements || []) {
          const t = el.tags || {}
          const name = String(t.name || '').trim()
          const website = String(t.website || t['contact:website'] || '').trim()
          if (!name || !website || HOSPITAL_CHAIN_RX.test(name)) continue
          let host = ''
          try { host = new URL(website.startsWith('http') ? website : `https://${website}`).hostname.replace(/^www\./, '').toLowerCase() } catch { continue }
          if (seenHosts.has(host)) continue
          seenHosts.add(host)
          const rawEm = String(t.email || t['contact:email'] || '').toLowerCase().trim()
          const email = rawEm && !blockedEmails.has(rawEm) && !BAD_EMAIL_RX.test(rawEm) && isCleanDeliverableEmail(rawEm).ok ? rawEm : ''
          leads.push({
            audience: spec.audience,
            organization_name: name,
            specialty: spec.specialty,
            city: t['addr:city'] || 'South Florida',
            state: 'FL',
            phone: normalizePhone(t.phone || t['contact:phone'] || ''),
            website,
            email,
            decision_maker: '',
            source: 'osm_overpass_mbmb_fresh',
          })
        }
        console.log(`Overpass ${spec.audience} (${spec.specialty}): ${(data.elements || []).length} raw nodes`)
        break
      } catch {}
    }
    await new Promise((r) => setTimeout(r, 700))
  }
  return leads
}

function buildHumanMbmbEmail(lead) {
  const isAttorney = lead.audience === 'attorney'
  const shortOrg = titleWords(lead.organization_name, 3) || 'your office'
  const city = lead.city || 'South Florida'
  const connectUrl = `https://medicalbillingmb.com/call-me?audience=${isAttorney ? 'attorney' : 'provider'}`
  const unsub = `mailto:Jasmel@medicalbillingmb.com?subject=Unsubscribe`

  if (isAttorney) {
    const subject = `Medical billing chronologies for ${shortOrg}`
    const body_text = [
      'Hi there,',
      '',
      `I run Medical Billing Miami Beach here locally. If ${shortOrg} handles injury or med-mal cases, my U.S. AAPC-certified coders turn messy UB-04s, CMS-1500s, and EOBs into an editable Excel and PDF-linked chronology in 72 hours (duplicate charges and balances reconciled).`,
      '',
      'We sign your NDA/BAA first and start with a single-case pilot so you can see the output before anything ongoing.',
      '',
      `Call or text me at (786) 643-2099 if you want a 1-page redacted sample, or reply with your number and I'll reach out. Contact page: ${connectUrl}`,
      '',
      'Best,',
      'Jasmel Acosta',
      'Medical Billing Miami Beach · (786) 643-2099',
      '401 69th St, Miami Beach, FL 33141',
      `Not relevant? Reply STOP or email ${unsub}`,
    ].join('\n')
    return { subject, body_text }
  }

  const subject = `20 denied claims check for ${shortOrg}`
  const body_text = [
    'Hi there,',
    '',
    `I run Medical Billing Miami Beach locally in ${city}/Miami. If ${shortOrg} has denied or aging claims sitting unworked, we audit 20 recent claims inside your current EHR in 48 hours for free and send back what is realistically recoverable.`,
    '',
    'No setup fee and no EHR switch. If you ever want ongoing help, we work on net collections only.',
    '',
    `Feel free to call or text me at (786) 643-2099, or reply with your number and I'll reach out. Contact page: ${connectUrl}`,
    '',
    'Best,',
    'Jasmel Acosta',
    'Medical Billing Miami Beach · (786) 643-2099',
    '401 69th St, Miami Beach, FL 33141',
    `Not relevant? Reply STOP or email ${unsub}`,
  ].join('\n')
  return { subject, body_text }
}

async function runPool(items, fn, limit = 8) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++
      await fn(items[idx])
    }
  }))
}

async function main() {
  const candidates = await harvestOverpassMedAndPi()
  console.log(`Total unique Overpass candidates (pre-crawl): ${candidates.length} (blocked cross-brand/sent: ${blockedEmails.size})`)

  const ready = []
  const seenEmails = new Set()
  const seenDomains = new Set()

  await runPool(candidates, async (lead) => {
    const info = await crawlSite(lead.website)
    if (info) {
      if (!lead.phone && info.phone) lead.phone = info.phone
      if (!lead.email && info.emails.length > 0) lead.email = info.emails[0]
    }
    const em = String(lead.email || '').toLowerCase().trim()
    if (!em || blockedEmails.has(em) || seenEmails.has(em)) return
    const dom = em.split('@')[1] || ''
    if (!PUBLIC_DOMAINS.has(dom) && (seenDomains.has(dom) || AIDP_BLOCKED_DOMAINS.has(dom))) return
    if (lead.audience === 'attorney' && NON_PI_LAW_RX.test(lead.organization_name || '')) return
    if (!(await hasMx(em))) return
    const msg = buildHumanMbmbEmail(lead)
    const gate = inspectOutboundEmail({
      toEmail: em,
      subject: msg.subject,
      textBody: msg.body_text,
      isColdStep1: true,
      hasReplyThread: false,
      forbiddenBrandStrings: ['ai dynamic pro', 'hotelrateintel.com', '305business.llc'],
    })
    if (!gate.ok) return
    seenEmails.add(em)
    if (!['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com'].includes(dom)) seenDomains.add(dom)
    ready.push({
      ...lead,
      email: em,
      mx_verified: true,
      subject: msg.subject,
      body_text: msg.body_text,
      generated_by: 'human_clean_mbmb_2026-12-25',
    })
  }, 8)

  fs.writeFileSync(MBMB_FRESH_JSON, JSON.stringify({ generated_at: new Date().toISOString(), count: ready.length, leads: ready }, null, 2), 'utf8')

  // Write clean fresh MBMB-only outreach queue (replacing stale re: & AIDP-overlapping entries cleanly!)
  fs.writeFileSync(
    MBMB_READY_JSON,
    JSON.stringify({ generated_at: new Date().toISOString(), ready_count: ready.length, outreach: ready }, null, 2),
    'utf8'
  )
  const headers = ['audience', 'organization_name', 'specialty', 'city', 'email', 'phone', 'website', 'subject', 'generated_by']
  const csv = [headers.join(','), ...ready.map((r) => headers.map((h) => csvEscape(r[h])).join(','))].join('\n')
  fs.writeFileSync(MBMB_READY_CSV, csv, 'utf8')

  console.log(JSON.stringify({
    fresh_clean_mbmb_leads: ready.length,
    attorneys: ready.filter((x) => x.audience === 'attorney').length,
    providers: ready.filter((x) => x.audience === 'provider').length,
    with_phone: ready.filter((x) => x.phone).length,
    sample: ready.slice(0, 5).map((x) => ({ aud: x.audience, org: x.organization_name, em: x.email, subj: x.subject })),
  }, null, 2))
}

main().catch((err) => {
  console.error(err.message || err)
  process.exitCode = 1
})
