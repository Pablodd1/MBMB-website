import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT_DIR = path.join(ROOT, "MARKETING", "leads");

function csvEscape(v) {
  const s = String(v ?? "")
    .replace(/\r?\n/g, " ")
    .trim();
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return String(raw || "").trim();
}

async function harvestProvidersFromNpi() {
  const queries = [
    {
      city: "MIAMI",
      taxonomy_description: "Cardiovascular Disease",
      segment: "Cardiology",
    },
    {
      city: "MIAMI",
      taxonomy_description: "Orthopaedic Surgery",
      segment: "Orthopedics",
    },
    {
      city: "MIAMI",
      taxonomy_description: "Pain Medicine",
      segment: "Pain Management",
    },
    {
      city: "MIAMI",
      taxonomy_description: "Pediatrics",
      segment: "Pediatrics",
    },
    {
      city: "MIAMI",
      taxonomy_description: "Psychiatry",
      segment: "Behavioral Health",
    },
    {
      city: "MIAMI BEACH",
      taxonomy_description: "Internal Medicine",
      segment: "Internal Medicine",
    },
    {
      city: "CORAL GABLES",
      taxonomy_description: "Dermatology",
      segment: "Dermatology / MedSpa",
    },
    {
      city: "HIALEAH",
      taxonomy_description: "Family Medicine",
      segment: "Primary Care / Medicaid MMA",
    },
    {
      city: "DORAL",
      taxonomy_description: "Physical Therapist",
      segment: "Physical Therapy",
    },
    {
      city: "FORT LAUDERDALE",
      taxonomy_description: "Clinic",
      segment: "Multi-Specialty Clinic",
    },
  ];

  const map = new Map();
  for (const q of queries) {
    const url = new URL("https://npiregistry.cms.hhs.gov/api/");
    url.searchParams.set("version", "2.1");
    url.searchParams.set("enumeration_type", "NPI-2");
    url.searchParams.set("state", "FL");
    url.searchParams.set("city", q.city);
    url.searchParams.set("taxonomy_description", q.taxonomy_description);
    url.searchParams.set("limit", "40");

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) continue;
      const data = await res.json();
      for (const item of data.results || []) {
        const npi = String(item.number || "");
        const org = String(item.basic?.organization_name || "").trim();
        if (!npi || !org) continue;
        const loc =
          (item.addresses || []).find(
            (a) => a.address_purpose === "LOCATION",
          ) ||
          (item.addresses || [])[0] ||
          {};
        const phone = normalizePhone(loc.telephone_number || "");
        if (!phone) continue;
        if (!map.has(npi)) {
          map.set(npi, {
            npi,
            organization_name: org,
            specialty: q.segment,
            city: loc.city || q.city,
            state: loc.state || "FL",
            zip: String(loc.postal_code || "").slice(0, 5),
            address: [loc.address_1, loc.address_2].filter(Boolean).join(" "),
            phone,
            fax: normalizePhone(loc.fax_number || ""),
            offer_hook:
              "Free 48-Hr 20-Claim Denial & Modifier 25/59 Audit ($0 Setup)",
          });
        }
      }
    } catch (err) {
      console.warn(`NPI query warning (${q.city} ${q.segment}):`, err.message);
    }
  }
  return Array.from(map.values());
}

async function harvestFloridaLawFirmsFromOsm() {
  const queries = [
    "law firm miami fl",
    "personal injury attorney miami fl",
    "law office coral gables fl",
    "law firm fort lauderdale fl",
  ];
  const seen = new Map();
  for (const q of queries) {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", q);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("extratags", "1");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "40");
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "MBMB-LeadHarvester/1.0 (https://medicalbillingmb.com)",
        },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      const items = await res.json();
      for (const el of items || []) {
        const name = String(
          el.name || el.display_name?.split(",")[0] || "",
        ).trim();
        if (
          !name ||
          (/florida|county|miami-dade/i.test(name) && name.length < 15)
        )
          continue;
        const extra = el.extratags || {};
        const addrObj = el.address || {};
        const phone = normalizePhone(
          extra.phone || extra["contact:phone"] || "",
        );
        const email = String(extra.email || extra["contact:email"] || "")
          .trim()
          .toLowerCase();
        const website = String(
          extra.website || extra["contact:website"] || "",
        ).trim();
        const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!seen.has(key)) {
          seen.set(key, {
            firm_name: name,
            city: addrObj.city || addrObj.town || "Miami",
            address: [addrObj.house_number, addrObj.road]
              .filter(Boolean)
              .join(" "),
            phone,
            email,
            website,
            offer_hook:
              "72-Hour 1-Case PI Medical Bill Chronology & Duplicate-CPT Audit Pilot",
          });
        }
      }
      await new Promise((r) => setTimeout(r, 1100));
    } catch (err) {
      console.warn(`Nominatim legal query warning (${q}):`, err.message);
    }
  }
  return Array.from(seen.values());
}

function writeCsv(filePath, headers, rows) {
  const lines = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(",")),
  ];
  fs.writeFileSync(filePath, lines.join("\n"), "utf8");
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const [providers, firms] = await Promise.all([
    harvestProvidersFromNpi(),
    harvestFloridaLawFirmsFromOsm(),
  ]);

  const providerHeaders = [
    "npi",
    "organization_name",
    "specialty",
    "city",
    "state",
    "zip",
    "address",
    "phone",
    "fax",
    "offer_hook",
  ];
  const firmHeaders = [
    "firm_name",
    "city",
    "address",
    "phone",
    "email",
    "website",
    "offer_hook",
  ];

  const providersCsv = path.join(OUT_DIR, "mbmb-npi-providers.csv");
  const firmsCsv = path.join(OUT_DIR, "mbmb-legal-firms.csv");
  writeCsv(providersCsv, providerHeaders, providers);
  writeCsv(firmsCsv, firmHeaders, firms);
  fs.writeFileSync(
    path.join(OUT_DIR, "mbmb-leads-summary.json"),
    JSON.stringify(
      {
        generated_at: new Date().toISOString(),
        providers_count: providers.length,
        legal_firms_count: firms.length,
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(
    JSON.stringify(
      {
        providers_count: providers.length,
        legal_firms_count: firms.length,
        providersCsv,
        firmsCsv,
      },
      null,
      2,
    ),
  );
}

main();
