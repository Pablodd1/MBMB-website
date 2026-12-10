#!/usr/bin/env node
/**
 * MBMB — Free ($0) Healthcare Clinic & Florida Law Firm Lead Enrichment Pipeline
 * 1) Reads MARKETING/leads/mbmb-npi-providers.csv (371 clinics) & mbmb-legal-firms.csv (10 law firms)
 * 2) Enriches NPI-2 decision-makers (Authorized Official name/title) via CMS NPI Registry v2.1
 * 3) Discovers clinic websites (DuckDuckGo HTML) and scrapes public emails from /, /contact, /about
 * 4) Verifies DNS MX records (dns.resolveMx) on all discovered email addresses
 *
 * Output: gitignored MARKETING/leads/mbmb-leads-enriched.{json,csv}
 */
import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const LEADS_DIR = path.join(ROOT, "MARKETING", "leads");
const PROVIDERS_CSV = path.join(LEADS_DIR, "mbmb-npi-providers.csv");
const LEGAL_CSV = path.join(LEADS_DIR, "mbmb-legal-firms.csv");
const OUT_JSON = path.join(LEADS_DIR, "mbmb-leads-enriched.json");
const OUT_CSV = path.join(LEADS_DIR, "mbmb-leads-enriched.csv");

const MAX_PROVIDER_ENRICH = Number(process.env.MBMB_ENRICH_PROVIDERS || 60);

const AGGREGATOR_HOSTS = new Set([
  "yelp.com",
  "npidb.org",
  "npiprofile.com",
  "nppes.cms.hhs.gov",
  "healthgrades.com",
  "zocdoc.com",
  "yellowpages.com",
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "mapquest.com",
  "webmd.com",
  "doximity.com",
  "vitals.com",
  "sharecare.com",
  "hipaaspace.com",
  "opencorporates.com",
  "bizapedia.com",
  "sunbiz.org",
  "manta.com",
  "bbb.org",
  "whitepages.com",
  "chamberofcommerce.com",
  "wellness.com",
  "doctor.com",
  "carecredit.com",
  "usnews.com",
  "medicare.gov",
  "duckduckgo.com",
  "google.com",
  "bing.com",
  "yahoo.com",
  "youtube.com",
  "x.com",
  "twitter.com",
  "tiktok.com",
  "wikipedia.org",
  "foursquare.com",
  "findlaw.com",
  "avvo.com",
  "justia.com",
  "martindale.com",
  "lawyers.com",
  "superlawyers.com",
  "drmedhealth.com",
  "patientfusion.com",
  "healow.com",
  "solutionreach.com",
  "klara.com",
  "phreesia.com",
  "eclinicalworks.com",
  "athenahealth.com",
  "tebra.com",
  "kareo.com",
  "simplepractice.com",
  "psychologytoday.com",
  "solvhealth.com",
  "ratemds.com",
  "castleconnolly.com",
  "md.com",
  "npino.com",
  "opennpi.com",
  "miamiherald.com",
  "local10.com",
  "nbcmiami.com",
  "cbsnews.com",
  "sun-sentinel.com",
]);

const BAD_EMAIL_PARTS = [
  "example.com",
  "domain.com",
  "wixpress.com",
  "sentry.io",
  "sentry-next.",
  "schema.org",
  "w3.org",
  "wordpress.org",
  "squarespace.com",
  "weebly.com",
  "godaddy.com",
  "cloudflare",
  "drmedhealth.com",
  "patientfusion.com",
  "healow.com",
  "eclinicalworks.com",
  "athenahealth.com",
  "zocdoc.com",
  "noreply@",
  "no-reply@",
  "donotreply@",
  "epleadings@",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".svg",
  ".gif",
  ".css",
  ".js",
  "filler@",
  "you@",
  "name@",
  "email@",
  "test@",
  "user@",
  "privacy@",
  "abuse@",
  "webmaster@",
  "medicalrecords@",
  "mychart@",
];

function parseCsv(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const lines = fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean);
  if (lines.length < 2) return [];
  const splitLine = (line) => {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        out.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  const headers = splitLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (vals[i] ?? "").trim();
    });
    return obj;
  });
}

function csvEscape(v) {
  const s = String(v ?? "")
    .replace(/\r?\n/g, " ")
    .trim();
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const mxCache = new Map();
async function hasMxRecord(domainOrEmail) {
  const dom = String(domainOrEmail || "").includes("@")
    ? String(domainOrEmail).split("@")[1].toLowerCase().trim()
    : String(domainOrEmail).toLowerCase().trim();
  if (!dom || !dom.includes(".")) return false;
  if (mxCache.has(dom)) return mxCache.get(dom);
  try {
    const recs = await dns.resolveMx(dom);
    const ok = Array.isArray(recs) && recs.length > 0;
    mxCache.set(dom, ok);
    return ok;
  } catch {
    mxCache.set(dom, false);
    return false;
  }
}

function cleanEmailsFromHtml(html) {
  if (!html) return [];
  const decoded = html
    .replace(/&#64;|\[at\]|\(at\)/gi, "@")
    .replace(/&amp;/gi, "&");
  const matches =
    decoded.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}/g) || [];
  const valid = [];
  for (const raw of matches) {
    const e = raw.toLowerCase().trim();
    if (e.length > 80 || e.length < 6) continue;
    if (BAD_EMAIL_PARTS.some((bad) => e.includes(bad))) continue;
    if (!valid.includes(e)) valid.push(e);
  }
  const priority = (em) => {
    const local = em.split("@")[0];
    if (
      /^(billing|intake|info|contact|office|admin|hello|frontdesk)$/.test(local)
    )
      return 1;
    if (/legal|dmca|compliance/.test(local)) return 3;
    return 0;
  };
  return valid.sort((a, b) => priority(a) - priority(b));
}

async function fetchTextSafe(url, timeoutMs = 5500) {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return "";
    const ct = res.headers.get("content-type") || "";
    if (!ct.includes("text") && !ct.includes("html") && !ct.includes("json"))
      return "";
    return await res.text();
  } catch {
    return "";
  }
}

function extractDuckDuckGoCandidateUrls(html) {
  const urls = [];
  for (const m of html.matchAll(/uddg=([^"&]+)/g)) {
    try {
      const target = decodeURIComponent(m[1]);
      if (!target.startsWith("http")) continue;
      const u = new URL(target);
      const host = u.hostname.replace(/^www\./, "").toLowerCase();
      if (
        [...AGGREGATOR_HOSTS].some(
          (bad) => host === bad || host.endsWith(`.${bad}`),
        )
      ) {
        continue;
      }
      if (!urls.includes(u.origin)) urls.push(u.origin);
    } catch {
      // ignore invalid URL
    }
  }
  return urls.slice(0, 2);
}

async function enrichNpiOfficial(lead) {
  if (!lead.npi) return;
  try {
    const raw = await fetchTextSafe(
      `https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${encodeURIComponent(lead.npi)}`,
      5500,
    );
    if (!raw) return;
    const data = JSON.parse(raw);
    const match = (data.results || [])[0];
    if (!match) return;
    const b = match.basic || {};
    const fullName = [
      b.authorized_official_first_name,
      b.authorized_official_last_name,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (fullName) {
      lead.decision_maker = fullName;
      lead.decision_maker_title = String(
        b.authorized_official_title_or_position || "",
      ).trim();
    }
    for (const ep of match.endpoints || []) {
      const val = String(ep.endpoint || "").trim();
      if (val.includes("@") && !val.includes("direct") && !lead.email) {
        lead.email = val.toLowerCase();
      }
    }
  } catch {
    // ignore NPI blip
  }
}

async function scrapeWebsiteEmails(websiteUrl) {
  let base;
  try {
    const u = new URL(
      websiteUrl.startsWith("http") ? websiteUrl : `https://${websiteUrl}`,
    );
    base = u.origin;
  } catch {
    return { emails: [], pageTitle: "" };
  }
  const paths = ["", "/contact", "/contact-us", "/about"];
  const found = [];
  let pageTitle = "";
  for (const p of paths) {
    const html = await fetchTextSafe(`${base}${p}`, 5500);
    if (!html) continue;
    if (!pageTitle) {
      const tm = html.match(/<title[^>]*>([^<]{3,120})<\/title>/i);
      if (tm) pageTitle = tm[1].replace(/\s+/g, " ").trim();
    }
    const emails = cleanEmailsFromHtml(html);
    for (const e of emails) {
      if (!found.includes(e)) found.push(e);
    }
    if (found.length > 0) break;
  }
  return { emails: found, pageTitle };
}

async function runWithConcurrency(items, limit, fn) {
  let idx = 0;
  const workers = Array.from({ length: limit }, async () => {
    while (idx < items.length) {
      const cur = idx++;
      await fn(items[cur], cur);
    }
  });
  await Promise.all(workers);
}

async function fetchOverpassClinics() {
  const query = `[out:json][timeout:25];
(
  node["amenity"~"clinic|doctors"](25.60,-80.45,26.35,-80.08);
  way["amenity"~"clinic|doctors"](25.60,-80.45,26.35,-80.08);
);
out center tags 150;`;
  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const out = [];
    for (const el of data.elements || []) {
      const t = el.tags || {};
      const name = String(t.name || "").trim();
      const site = String(t.website || t["contact:website"] || "").trim();
      const email = String(t.email || t["contact:email"] || "")
        .trim()
        .toLowerCase();
      if (!name || (!site && !email)) continue;
      if (
        /(baptist|mount sinai|jackson memorial|cleveland clinic|university of miami|umiami|nicklaus|hca |memorial regional|adventhealth|va medical|minuteclinic|cvs|walgreens|planned parenthood)/i.test(
          name,
        )
      ) {
        continue;
      }
      out.push({
        audience: "provider",
        npi: "",
        organization_name: name,
        specialty: String(
          t["healthcare:speciality"] ||
            t.healthcare ||
            "Independent Medical Clinic",
        ),
        city: String(t["addr:city"] || "Miami"),
        state: "FL",
        phone: String(t.phone || t["contact:phone"] || ""),
        email: BAD_EMAIL_PARTS.some((b) => email.includes(b)) ? "" : email,
        website: site,
        decision_maker: "",
        decision_maker_title: "",
        offer_hook:
          "Free 48-Hr 20-Claim Denial & Modifier 25/59 Audit ($0 Setup)",
        mx_verified: false,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function main() {
  const legalRows = parseCsv(LEGAL_CSV).map((r) => ({
    audience: "attorney",
    npi: "",
    organization_name: r.firm_name,
    specialty: "Personal Injury / Med-Mal Law Firm",
    city: r.city || "Miami",
    state: "FL",
    phone: r.phone || "",
    email: (r.email || "").toLowerCase(),
    website: r.website || "",
    decision_maker: "",
    decision_maker_title: "",
    offer_hook:
      r.offer_hook ||
      "72-Hour 1-Case PI Medical Bill Chronology & Duplicate-CPT Audit Pilot",
    mx_verified: false,
  }));

  const providerRows = parseCsv(PROVIDERS_CSV)
    .slice(0, MAX_PROVIDER_ENRICH)
    .map((r) => ({
      audience: "provider",
      npi: r.npi || "",
      organization_name: r.organization_name,
      specialty: r.specialty || "Medical Practice",
      city: r.city || "Miami",
      state: r.state || "FL",
      phone: r.phone || "",
      email: "",
      website: "",
      decision_maker: "",
      decision_maker_title: "",
      offer_hook:
        r.offer_hook ||
        "Free 48-Hr 20-Claim Denial & Modifier 25/59 Audit ($0 Setup)",
      mx_verified: false,
    }));

  const osmClinics = await fetchOverpassClinics();
  const seenNames = new Set(
    [...legalRows, ...providerRows].map((x) =>
      x.organization_name.toLowerCase(),
    ),
  );
  const uniqueOsm = osmClinics.filter(
    (c) => !seenNames.has(c.organization_name.toLowerCase()),
  );
  for (const c of uniqueOsm) {
    seenNames.add(c.organization_name.toLowerCase());
  }

  // Merge verified South Florida insurance medical clinics from local portfolio dataset (deduped by domain & name)
  const localHealthLeads = [];
  const aidpEnriched = path.resolve(
    ROOT,
    "..",
    "ai-dynamics-v2-gitrepo",
    "data",
    "leads",
    "miami-b2b-leads-enriched.json",
  );
  if (fs.existsSync(aidpEnriched)) {
    try {
      const rawAidp = JSON.parse(fs.readFileSync(aidpEnriched, "utf8"));
      const seenDomains = new Set(
        legalRows
          .map((x) =>
            String(x.email || "")
              .split("@")[1]
              ?.toLowerCase(),
          )
          .filter(Boolean),
      );
      for (const c of rawAidp.leads || []) {
        const em = String(c.email || "")
          .trim()
          .toLowerCase();
        if (!em || !c.mx_verified) continue;
        if (!/medical clinic/i.test(String(c.category || ""))) continue;
        if (
          /(cosmetic surgery|plastic surgeon|medspa|aesthetics|best hgh)/i.test(
            `${c.business_name} ${c.category}`,
          )
        ) {
          continue;
        }
        const dom = em.split("@")[1] || "";
        if (!dom || BAD_EMAIL_PARTS.some((b) => em.includes(b))) continue;
        if (
          !["gmail.com", "yahoo.com", "hotmail.com", "outlook.com"].includes(
            dom,
          )
        ) {
          if (seenDomains.has(dom)) continue;
          seenDomains.add(dom);
        }
        const lname = String(c.business_name || "").toLowerCase();
        if (seenNames.has(lname)) continue;
        seenNames.add(lname);
        localHealthLeads.push({
          audience: "provider",
          npi: "",
          organization_name: c.business_name,
          specialty: c.category || "Medical Clinic",
          city: c.neighborhood || "Miami",
          state: "FL",
          phone: c.phone || "",
          email: em,
          website: c.website || "",
          decision_maker: c.decision_maker || "",
          decision_maker_title: c.decision_maker_title || "",
          offer_hook:
            "Free 48-Hr 20-Claim Denial & Modifier 25/59 Audit ($0 Setup)",
          mx_verified: true,
        });
      }
    } catch {
      // ignore optional local file read
    }
  }

  const leads = [
    ...legalRows,
    ...localHealthLeads,
    ...uniqueOsm,
    ...providerRows,
  ];
  console.log(
    `Loaded ${legalRows.length} law firms + ${localHealthLeads.length} verified Miami clinics + ${uniqueOsm.length} OSM clinics + ${providerRows.length} NPI clinics. Enriching decision-makers, websites & MX records...`,
  );

  await runWithConcurrency(
    leads.filter((l) => l.audience === "provider" && l.npi),
    6,
    enrichNpiOfficial,
  );

  await runWithConcurrency(
    leads.filter((l) => l.audience === "provider" && !l.website).slice(0, 20),
    2,
    async (lead) => {
      await new Promise((r) => setTimeout(r, 450));
      const q = `"${lead.organization_name}" ${lead.city} FL`;
      const ddg = await fetchTextSafe(
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`,
        6500,
      );
      const cands = extractDuckDuckGoCandidateUrls(ddg);
      if (cands[0]) lead.website = cands[0];
    },
  );

  await runWithConcurrency(
    leads.filter((l) => l.website && !l.email),
    6,
    async (lead) => {
      const { emails } = await scrapeWebsiteEmails(lead.website);
      if (emails[0]) lead.email = emails[0];
    },
  );

  for (const lead of leads) {
    if (lead.email) {
      lead.mx_verified = await hasMxRecord(lead.email);
    }
  }

  const headers = [
    "audience",
    "npi",
    "organization_name",
    "specialty",
    "city",
    "state",
    "phone",
    "email",
    "website",
    "decision_maker",
    "decision_maker_title",
    "mx_verified",
    "offer_hook",
  ];
  const csvLines = [
    headers.join(","),
    ...leads.map((l) => headers.map((h) => csvEscape(l[h])).join(",")),
  ];
  fs.writeFileSync(OUT_CSV, csvLines.join("\n"), "utf8");
  fs.writeFileSync(
    OUT_JSON,
    JSON.stringify(
      {
        generated_at: new Date().toISOString(),
        total: leads.length,
        mx_verified_emails: leads.filter((l) => l.email && l.mx_verified)
          .length,
        leads,
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(
    JSON.stringify(
      {
        total_processed: leads.length,
        attorneys: leads.filter((l) => l.audience === "attorney").length,
        providers: leads.filter((l) => l.audience === "provider").length,
        with_decision_maker: leads.filter((l) => l.decision_maker).length,
        with_website: leads.filter((l) => l.website).length,
        with_email: leads.filter((l) => l.email).length,
        mx_verified_emails: leads.filter((l) => l.email && l.mx_verified)
          .length,
        outCsv: OUT_CSV,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
