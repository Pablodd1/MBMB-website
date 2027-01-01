import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Register lightweight @UTILS/* alias resolver so tests import the actual Next.js route handlers directly.
const rootUrl = pathToFileURL(path.resolve(import.meta.dirname, "..")).href;
const loaderCode = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/server") {
    return nextResolve("next/server.js", context);
  }
  if (specifier.startsWith("@UTILS/")) {
    const sub = specifier.slice("@UTILS/".length);
    const withExt = sub.endsWith(".js") ? sub : sub + ".js";
    return nextResolve("${rootUrl}/UTILS/" + withExt, context);
  }
  if (specifier.startsWith("./") && context.parentURL && context.parentURL.includes("/UTILS/") && !specifier.endsWith(".js")) {
    return nextResolve(specifier + ".js", context);
  }
  return nextResolve(specifier, context);
}
`;
register(`data:text/javascript;base64,${Buffer.from(loaderCode).toString("base64")}`);

const {
  buildHttpsOptOutUrl,
  createOptOutToken,
  verifyBearerSecret,
  verifyOptOutToken,
} = await import("../UTILS/optout.js");
const { classifyLeadForNurture } = await import("../UTILS/nurture-policy.js");
const {
  buildDay7CaseStudyEmail,
  buildFiveOptionConnectHubHtml,
  buildProspectConfirmationEmail,
} = await import("../UTILS/email.js");
const { runNurtureCron } = await import("../UTILS/nurture-handler.js");
const { handleUnsubscribeRequest } = await import(
  "../UTILS/unsubscribe-handler.js"
);

// In-memory mock MongoDB client (fictional test data only, zero network calls)
function createMockMongo({ leads = [], suppressions = [] } = {}) {
  const leadDocs = leads.map((d) => ({ ...d }));
  const supDocs = suppressions.map((d) => ({ ...d }));

  const matchesFilter = (doc, filter = {}) => {
    for (const [k, cond] of Object.entries(filter)) {
      const val = doc[k];
      if (cond && typeof cond === "object" && !Array.isArray(cond)) {
        if ("$exists" in cond) {
          const exists = val !== undefined;
          if (exists !== cond.$exists) return false;
        }
        if ("$ne" in cond) {
          if (val === cond.$ne) return false;
        }
      } else if (val !== cond) {
        return false;
      }
    }
    return true;
  };

  const makeCol = (arr) => ({
    find(filter = {}) {
      const matched = arr.filter((d) => matchesFilter(d, filter));
      return {
        limit(n) {
          return { toArray: async () => matched.slice(0, n) };
        },
        toArray: async () => matched,
      };
    },
    async findOne(filter = {}) {
      return arr.find((d) => matchesFilter(d, filter)) || null;
    },
    async updateOne(filter, update, opts = {}) {
      const idx = arr.findIndex((d) => matchesFilter(d, filter));
      if (idx === -1) {
        if (opts.upsert) {
          const created = {
            ...(update.$setOnInsert || {}),
            ...(update.$set || {}),
          };
          arr.push(created);
          return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
        }
        return { matchedCount: 0, modifiedCount: 0 };
      }
      if (update.$set) Object.assign(arr[idx], update.$set);
      if (update.$unset) {
        for (const k of Object.keys(update.$unset)) delete arr[idx][k];
      }
      return { matchedCount: 1, modifiedCount: 1 };
    },
    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const doc of arr) {
        if (matchesFilter(doc, filter)) {
          if (update.$set) Object.assign(doc, update.$set);
          modifiedCount += 1;
        }
      }
      return { modifiedCount };
    },
  });

  return {
    leadDocs,
    supDocs,
    connectFn: async () => ({
      db: () => ({
        collection: (name) => {
          if (name === "mbmb_leads") return makeCol(leadDocs);
          if (name === "mbmb_suppressions") return makeCol(supDocs);
          throw new Error(`Unexpected collection: ${name}`);
        },
      }),
    }),
  };
}

const TEST_SECRET = "test-cron-secret-fictional-only-0123456789";
const EIGHT_DAYS_AGO = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();

test("1. Fail-closed authorization rejects missing CRON_SECRET (503) and wrong Bearer token (401)", async () => {
  const reqNoAuth = new Request("https://medicalbillingmb.com/api/cron/nurture");
  const res503 = await runNurtureCron(reqNoAuth, {
    env: { EMAIL_CAMPAIGNS_PAUSED: "false" },
  });
  assert.equal(res503.status, 503);

  const reqBadAuth = new Request("https://medicalbillingmb.com/api/cron/nurture", {
    headers: { authorization: "Bearer wrong-token" },
  });
  const res401 = await runNurtureCron(reqBadAuth, {
    env: { CRON_SECRET: TEST_SECRET, EMAIL_CAMPAIGNS_PAUSED: "false" },
  });
  assert.equal(res401.status, 401);

  assert.equal(verifyBearerSecret(`Bearer ${TEST_SECRET}`, TEST_SECRET), true);
  assert.equal(verifyBearerSecret(`Bearer ${TEST_SECRET}`, ""), false);
});

test("2. Pause flag defaults to paused and sends zero emails even with valid CRON_SECRET", async () => {
  let sendCalls = 0;
  const req = new Request("https://medicalbillingmb.com/api/cron/nurture", {
    headers: { authorization: `Bearer ${TEST_SECRET}` },
  });
  const res = await runNurtureCron(req, {
    env: { CRON_SECRET: TEST_SECRET },
    sendFn: async () => {
      sendCalls += 1;
      return { sent: true };
    },
  });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.paused, true);
  assert.equal(sendCalls, 0);
});

test("3. HTTPS opt-out workflow (GET & RFC 8058 POST) is signed, idempotent, and leaks zero recipient PII", async () => {
  const email = "fictional.doctor@example-clinic.invalid";
  const url = buildHttpsOptOutUrl(email, { secret: TEST_SECRET });
  assert.ok(url.startsWith("https://medicalbillingmb.com/api/unsubscribe?token="));
  assert.ok(!url.includes(email), "Opt-out URL must not contain raw recipient email");

  const token = createOptOutToken(email, TEST_SECRET);
  assert.equal(verifyOptOutToken(token, TEST_SECRET)?.email, email);
  assert.equal(verifyOptOutToken(`${token}tampered`, TEST_SECRET), null);

  const mock = createMockMongo({
    leads: [{ _id: "L1", email, fullName: "Dr. Fictional", orgName: "Example Clinic" }],
  });
  const env = { CRON_SECRET: TEST_SECRET, MONGODB_URI: "mock", SEK: "mock" };

  // First POST (RFC 8058 one-click)
  const postRes1 = await handleUnsubscribeRequest(
    new Request(url, { method: "POST" }),
    { connectFn: mock.connectFn, env, isOneClickPost: true },
  );
  assert.equal(postRes1.status, 200);
  const postBody = await postRes1.json();
  assert.equal(postBody.unsubscribed, true);
  assert.ok(!JSON.stringify(postBody).includes(email));
  assert.equal(mock.supDocs.length, 1);
  assert.equal(mock.leadDocs[0].unsubscribed, true);

  // Repeat GET (idempotent)
  const getRes2 = await handleUnsubscribeRequest(
    new Request(url, { method: "GET" }),
    { connectFn: mock.connectFn, env, isOneClickPost: false },
  );
  assert.equal(getRes2.status, 200);
  const htmlBody = await getRes2.text();
  assert.ok(htmlBody.includes("You Are Unsubscribed"));
  assert.ok(!htmlBody.includes(email), "Confirmation HTML must not echo recipient email");
  assert.equal(mock.supDocs.length, 1, "Idempotent upsert must not duplicate suppression rows");

  // Tampered token rejected with 400
  const badRes = await handleUnsubscribeRequest(
    new Request("https://medicalbillingmb.com/api/unsubscribe?token=bad.token", { method: "POST" }),
    { connectFn: mock.connectFn, env, isOneClickPost: true },
  );
  assert.equal(badRes.status, 400);
});

test("4. Nurture cron enforces idempotent suppressions, routes ambiguous leads to human review, and omits PII from response & CTA URLs", async () => {
  const mock = createMockMongo({
    suppressions: [{ email: "suppressed@example-clinic.invalid" }],
    leads: [
      {
        _id: "eligible-1",
        email: "dr.patel@example-clinic.invalid",
        fullName: "Priya Patel",
        orgName: "Bayside Family Clinic",
        inquiryType: "Provider Consultation",
        createdAt: EIGHT_DAYS_AGO,
      },
      {
        _id: "suppressed-1",
        email: "suppressed@example-clinic.invalid",
        fullName: "Sam Suppressed",
        orgName: "Harbor Medical Group",
        inquiryType: "Provider Consultation",
        createdAt: EIGHT_DAYS_AGO,
      },
      {
        _id: "ambiguous-webmail",
        email: "alex.unknown@gmail.com",
        fullName: "Alex Unknown",
        orgName: "General Consulting",
        inquiryType: "Contact Form",
        createdAt: EIGHT_DAYS_AGO,
      },
      {
        _id: "ambiguous-industry",
        email: "owner@example-bakery.invalid",
        fullName: "Jordan Baker",
        orgName: "Sunny Bakery LLC",
        inquiryType: "Contact Form",
        createdAt: EIGHT_DAYS_AGO,
      },
      {
        _id: "spam-foreign",
        email: "bot@example-firm.nl",
        fullName: "Foreign Bot",
        orgName: "Advocatuur NL",
        inquiryType: "20-Claim Free Audit Request",
        createdAt: EIGHT_DAYS_AGO,
      },
    ],
  });

  const sentPayloads = [];
  const env = {
    CRON_SECRET: TEST_SECRET,
    EMAIL_CAMPAIGNS_PAUSED: "false",
    MONGODB_URI: "mock",
    SEK: "mock",
  };
  const req = new Request("https://medicalbillingmb.com/api/cron/nurture", {
    headers: { authorization: `Bearer ${TEST_SECRET}` },
  });

  const res = await runNurtureCron(req, {
    connectFn: mock.connectFn,
    env,
    sendFn: async (payload) => {
      sentPayloads.push(payload);
      return { sent: true, messageId: "mock-id-1" };
    },
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.day7SentCount, 1);
  assert.equal(body.routedForReviewCount, 2);
  assert.equal(body.skippedSuppressedCount, 1);
  assert.equal(body.skippedSpamCount, 1);
  assert.equal("sentTo" in body, false, "Response must NOT include recipient list");
  assert.ok(!JSON.stringify(body).includes("dr.patel@example-clinic.invalid"));

  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].to[0].email, "dr.patel@example-clinic.invalid");
  assert.ok(sentPayloads[0].headers["List-Unsubscribe"].includes("https://medicalbillingmb.com/api/unsubscribe?token="));
  assert.equal(sentPayloads[0].headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.ok(!sentPayloads[0].htmlContent.includes("dr.patel@example-clinic.invalid"));
  assert.ok(!sentPayloads[0].textContent.includes("dr.patel@example-clinic.invalid"));

  // Ambiguous leads were marked needsHumanReview=true
  assert.equal(mock.leadDocs.find((d) => d._id === "ambiguous-webmail").needsHumanReview, true);
  assert.equal(mock.leadDocs.find((d) => d._id === "ambiguous-industry").needsHumanReview, true);

  // Second run is strictly idempotent: zero duplicate sends or re-routes
  const res2 = await runNurtureCron(req, {
    connectFn: mock.connectFn,
    env,
    sendFn: async (payload) => {
      sentPayloads.push(payload);
      return { sent: true };
    },
  });
  const body2 = await res2.json();
  assert.equal(body2.day7SentCount, 0);
  assert.equal(sentPayloads.length, 1);
});

test("5. Runtime templates contain zero unsupported performance, certification, case-study, response/BAA promises, or email-in-URL", () => {
  const optOutUrl = buildHttpsOptOutUrl("fictional@example-clinic.invalid", {
    secret: TEST_SECRET,
  });
  const outputs = [
    buildFiveOptionConnectHubHtml({ audience: "provider" }),
    buildFiveOptionConnectHubHtml({ audience: "attorney" }),
    JSON.stringify(buildDay7CaseStudyEmail({ fullName: "Dr. Test", orgName: "Test Clinic", isAttorney: false, optOutUrl })),
    JSON.stringify(buildDay7CaseStudyEmail({ fullName: "Alex Esq", orgName: "Test Law", isAttorney: true, optOutUrl })),
    JSON.stringify(buildProspectConfirmationEmail({ fullName: "Dr. Test", orgName: "Test Clinic", inquiryType: "provider-consultation" })),
    JSON.stringify(buildProspectConfirmationEmail({ fullName: "Alex Esq", orgName: "Test Law", inquiryType: "attorney-pilot" })),
  ].join("\n");

  const forbidden = [
    /98%/i,
    /\+30%|30%\s+revenue/i,
    /AAPC/i,
    /SOC\s*2/i,
    /HIPAA\s+Certified/i,
    /48[\s-]?h(?:ou)?r/i,
    /72[\s-]?h(?:ou)?r/i,
    /72148|\$1,850/i,
    /4-provider/i,
    /we\s+sign\s+your.*BAA|1-page\s+BAA|after\s+our\s+BAA\s+is\s+signed|establish\s+an\s+NDA\/BAA/i,
    /[?&]email=/i,
  ];
  for (const rx of forbidden) {
    assert.equal(rx.test(outputs), false, `Forbidden pattern matched in runtime template: ${rx}`);
  }
  assert.ok(outputs.includes("401 69th St, Miami Beach, FL 33141"));
  assert.ok(outputs.includes("https://medicalbillingmb.com/api/unsubscribe?token="));
});

test("6. Direct classifyLeadForNurture checks domain suppression", () => {
  const r = classifyLeadForNurture(
    { email: "any@blocked-clinic.invalid", fullName: "Dr. Blocked", orgName: "Blocked Clinic" },
    { suppressedDomains: new Set(["blocked-clinic.invalid"]) },
  );
  assert.equal(r.decision, "skip_suppressed");
});
