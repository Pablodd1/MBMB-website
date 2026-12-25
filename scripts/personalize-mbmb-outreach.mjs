#!/usr/bin/env node
/**
 * MBMB — Free ($0) Local Ollama (qwen2.5:3b) Outbound Personalizer
 * Reads MARKETING/leads/mbmb-leads-enriched.json and writes calm, YC-compliant
 * plain-text + HTML outreach drafts for MX-verified providers & FL PI attorneys.
 *
 * Output: gitignored MARKETING/leads/mbmb-outreach-ready.{json,csv}
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const IN_JSON = path.join(
  ROOT,
  "MARKETING",
  "leads",
  "mbmb-leads-enriched.json",
);
const OUT_JSON = path.join(
  ROOT,
  "MARKETING",
  "leads",
  "mbmb-outreach-ready.json",
);
const OUT_CSV = path.join(
  ROOT,
  "MARKETING",
  "leads",
  "mbmb-outreach-ready.csv",
);

const OLLAMA_URL =
  process.env.OLLAMA_URL || "http://127.0.0.1:11434/api/generate";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "qwen2.5:3b";

function csvEscape(v) {
  const s = String(v ?? "")
    .replace(/\r?\n/g, " ")
    .trim();
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function firstNameOf(dm) {
  if (!dm) return "";
  const clean = String(dm)
    .replace(/^(dr\.?|mr\.?|ms\.?|mrs\.?|esq\.?)\s+/i, "")
    .trim();
  const first = clean.split(/\s+/)[0] || "";
  return first.length >= 2
    ? first[0].toUpperCase() + first.slice(1).toLowerCase()
    : "";
}

function shortOrgName(org, maxLen = 30) {
  const clean = String(org || "")
    .replace(
      /,?\s*\b(p\.?a\.?|p\.?l\.?l\.?c\.?|l\.?l\.?c\.?|inc\.?|md\s*,?\s*pa|md|facs)\b\.?/gi,
      "",
    )
    .replace(/,\s*a\s+law\s+firm/gi, "")
    .replace(/\s*-\s*(se hialeah office|north miami)/i, "")
    .replace(/\s+by\s+dr\.?\s+.+$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= maxLen) return clean;
  const words = clean.split(" ");
  let out = "";
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (next.length > maxLen) break;
    out = next;
  }
  return (out || words[0] || clean).replace(/[,:;-\s]+$/, "");
}

async function generateWithOllama(lead) {
  const isAttorney = lead.audience === "attorney";
  const first =
    firstNameOf(lead.decision_maker) || (isAttorney ? "Team" : "Doctor");
  const org = lead.organization_name;
  const shortOrg = shortOrgName(org, 28);
  const exampleSubj = isAttorney
    ? `${shortOrg.toLowerCase()} billing chronology`
    : `20 denied claims check for ${shortOrg.toLowerCase()}`;
  const prompt = `You are Jasmel Acosta, Founder of Medical Billing Miami Beach (MBMB) at 401 69th St, Miami Beach, FL.
Write a calm peer note to ${first} at "${shortOrg}" (${lead.specialty} in ${lead.city || "Miami"}, FL).
Offer: ${
    isAttorney
      ? "72-hour 1-case source-linked medical billing chronology & EOB Charge-to-Balance reconciliation pilot (Excel + PDF)"
      : "Free 48-hour 20-claim denial & Modifier 25/59 scrutiny benchmark directly inside their existing EHR ($0 setup)"
  }.
Rules:
- Lowercase, natural subject line with complete words (example: "${exampleSubj}"), NEVER use "re:" or "fwd:" on a first cold email, NEVER cut a word in half, NEVER use "medical billing support", no exclamation marks, no em-dashes, no AI cliches.
- One concise 16-22 word opening sentence addressed TO ${first} at ${shortOrg} explaining why MBMB in Miami Beach is reaching out (NOT saying "we are exploring a pilot project").
- Return strictly valid JSON: {"subject":"...","opener":"..."}`;

  try {
    const res = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
        format: "json",
        options: { temperature: 0.25, num_predict: 120 },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      const data = await res.json();
      const parsed = JSON.parse(String(data.response || "{}"));
      if (parsed.subject && parsed.opener) {
        let subj = String(parsed.subject)
          .trim()
          .toLowerCase()
          .replace(/!/g, "")
          .replace(/,\s*(chronology|billing)/g, " $1")
          .replace(/\s+/g, " ");
        if (
          (subj.includes("(") && !subj.includes(")")) ||
          /medical billing support/i.test(subj) ||
          subj.length < 8
        ) {
          subj = exampleSubj;
        }
        return {
          subject: subj,
          opener: String(parsed.opener).trim(),
          generated_by: `ollama:${OLLAMA_MODEL}`,
        };
      }
    }
  } catch {
    // fallback below
  }

  return {
    subject: exampleSubj,
    opener: isAttorney
      ? `Reached out because our U.S. AAPC-certified coders help Miami litigation teams reconcile hospital and physician ledgers before mediation.`
      : `Reached out because ${shortOrg} handles high-volume ${lead.specialty} claims in ${lead.city || "Miami"} where CO-16 and Modifier 25/59 denials often go unworked.`,
    generated_by: "deterministic_fallback",
  };
}

function buildTextBody(lead, opener) {
  const isAttorney = lead.audience === "attorney";
  const first = firstNameOf(lead.decision_maker);
  const greeting = first ? `Hi ${first},` : "Hi there,";
  const connectUrl = `https://medicalbillingmb.com/call-me?audience=${isAttorney ? "attorney" : "provider"}&email=${encodeURIComponent(lead.email)}`;

  if (isAttorney) {
    return `${greeting}

${opener}

We sign your NDA/BAA first and turn overlapping UB-04s, CMS-1500s, and EOBs into an editable Excel + Bates/PDF-page-linked chronology (duplicate CPT charges flagged) in 72 hours—starting with a 1-case pilot.

Want me to send over a 1-page redacted sample deliverable first?

– Jasmel
Jasmel Acosta · Medical Billing Miami Beach
401 69th St, Miami Beach, FL 33141 · (786) 643-2099
${connectUrl}
Reply STOP to opt out.`;
  }

  return `${greeting}

${opener}

Instead of a pitch or changing your EHR, send us 20 recently denied or aging claims—our U.S. AAPC-certified coders + pre-submission check will audit them in 48 hours and send back the exact recoverable dollar report free ($0 setup, 5.6%–10% only on net collections).

Open to seeing the 1-page checklist or grabbing 10 minutes this week?

– Jasmel
Jasmel Acosta · Medical Billing Miami Beach
401 69th St, Miami Beach, FL 33141 · (786) 643-2099 (EN & Español)
${connectUrl}
Reply STOP to opt out.`;
}

async function main() {
  if (!fs.existsSync(IN_JSON)) {
    throw new Error(
      `Missing ${IN_JSON}. Run scripts/enrich-mbmb-leads.mjs first.`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(IN_JSON, "utf8"));
  const ready = (raw.leads || []).filter((l) => l.email && l.mx_verified);

  const outreach = [];
  for (const lead of ready) {
    const ai = await generateWithOllama(lead);
    const bodyText = buildTextBody(lead, ai.opener);
    outreach.push({
      ...lead,
      subject: ai.subject,
      opener: ai.opener,
      body_text: bodyText,
      generated_by: ai.generated_by,
    });
  }

  const headers = [
    "audience",
    "organization_name",
    "specialty",
    "city",
    "email",
    "decision_maker",
    "phone",
    "generated_by",
    "subject",
    "opener",
  ];
  const csvLines = [
    headers.join(","),
    ...outreach.map((r) => headers.map((h) => csvEscape(r[h])).join(",")),
  ];
  fs.writeFileSync(OUT_CSV, csvLines.join("\n"), "utf8");
  fs.writeFileSync(
    OUT_JSON,
    JSON.stringify(
      {
        generated_at: new Date().toISOString(),
        ready_count: outreach.length,
        outreach,
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(
    JSON.stringify(
      {
        ready_count: outreach.length,
        attorneys: outreach.filter((x) => x.audience === "attorney").length,
        providers: outreach.filter((x) => x.audience === "provider").length,
        ollama_generated: outreach.filter((x) =>
          x.generated_by.startsWith("ollama:"),
        ).length,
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
