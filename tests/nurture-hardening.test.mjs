import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Register lightweight @UTILS/* alias resolver so tests import the actual runtime handlers directly.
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
  buildListUnsubscribeHeaders,
  createOptOutToken,
  sanitizeOneClickHeaders,
  verifyBearerSecret,
  verifyOptOutToken,
} = await import("../UTILS/optout.js");
const { classifyLeadForNurture } = await import("../UTILS/nurture-policy.js");
const {
  buildDay3FollowUpEmail,
  buildDay7CaseStudyEmail,
  buildFiveOptionConnectHubHtml,
  buildProspectConfirmationEmail,
  scheduleDay3FollowUpEmail,
} = await import("../UTILS/email.js");
const {
  cancelLegacyScheduledSendsForSuppressed,
  runDueDay3FollowUps,
} = await import("../UTILS/day3-handler.js");
const { runNurtureCron } = await import("../UTILS/nurture-handler.js");
const { handleUnsubscribeRequest } = await import(
  "../UTILS/unsubscribe-handler.js"
);

// Strictly offline, in-memory mock MongoDB client (fictional test data only, zero network calls)
function createMockMongo({ leads = [], suppressions = [] } = {}) {
  const leadDocs = leads.map((d) => ({ ...d }));
  const supDocs = suppressions.map((d) => ({ ...d }));
  let writeCount = 0;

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
      writeCount += 1;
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
      writeCount += 1;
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
    getWriteCount: () => writeCount,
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

function mintLegacyV1Token(email, secret) {
  const payload = Buffer.from(
    JSON.stringify({ e: email.trim().toLowerCase(), v: 1 }),
    "utf8",
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

const TEST_SECRET = "test-cron-secret-fictional-only-0123456789";
const NOW_MS = Date.now();
const EIGHT_DAYS_AGO = new Date(NOW_MS - 8 * 24 * 60 * 60 * 1000).toISOString();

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
    headers: { authorization: "Bearer ${TEST_SECRET}".replace("${TEST_SECRET}", TEST_SECRET) },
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

test("3. v2 opt-out tokens are AES-256-GCM encrypted (no base64-decodable PII) and reject tampering", () => {
  const email = "secret.physician@example-clinic.invalid";
  const token = createOptOutToken(email, TEST_SECRET);
  assert.ok(token && token.startsWith("v2."));
  const parts = token.split(".");
  assert.equal(parts.length, 4);

  // Every segment decoded as UTF-8/latin1 must NOT contain email, local-part, or domain
  for (const seg of parts) {
    assert.ok(!seg.toLowerCase().includes("secret.physician"));
    assert.ok(!seg.toLowerCase().includes("example-clinic"));
    const decoded = Buffer.from(seg, "base64url").toString("utf8").toLowerCase();
    assert.ok(!decoded.includes(email));
    assert.ok(!decoded.includes("secret.physician"));
    assert.ok(!decoded.includes("example-clinic"));
  }

  assert.deepEqual(verifyOptOutToken(token, TEST_SECRET), { email, version: 2 });

  // Flip an actual decoded byte in ciphertext -> must fail GCM authentication
  const cipherBuf = Buffer.from(parts[2], "base64url");
  cipherBuf[0] ^= 0xff;
  const badCipher = cipherBuf.toString("base64url");
  assert.equal(verifyOptOutToken([parts[0], parts[1], badCipher, parts[3]].join("."), TEST_SECRET), null);

  // Flip an actual decoded byte in authTag -> must fail GCM authentication
  const tagBuf = Buffer.from(parts[3], "base64url");
  tagBuf[0] ^= 0xff;
  assert.equal(verifyOptOutToken([parts[0], parts[1], parts[2], tagBuf.toString("base64url")].join("."), TEST_SECRET), null);

  // Wrong secret -> must fail
  assert.equal(verifyOptOutToken(token, "wrong-secret-value-000000"), null);

  // Two tokens for same email must differ (random 12-byte IV)
  assert.notEqual(createOptOutToken(email, TEST_SECRET), token);
});

test("4. GET /api/unsubscribe is read-only (link-scanner safe); POST requires RFC 8058 body, is idempotent, supports legacy v1, and cancels queued sends", async () => {
  const email = "fictional.doctor@example-clinic.invalid";
  const v2Url = buildHttpsOptOutUrl(email, { secret: TEST_SECRET });
  assert.ok(v2Url.startsWith("https://medicalbillingmb.com/api/unsubscribe?token=v2."));
  assert.ok(!v2Url.includes(email));

  const mock = createMockMongo({
    leads: [
      {
        _id: "L1",
        email,
        fullName: "Dr. Fictional",
        orgName: "Example Clinic",
        d3Pending: true,
        d3MessageId: "sched-msg-1",
        scheduledMessageIds: ["sched-msg-2"],
      },
    ],
  });
  const canceledIds = [];
  const cancelFn = async (id) => {
    canceledIds.push(id);
    return { canceled: true, status: 200 };
  };
  const env = { CRON_SECRET: TEST_SECRET, MONGODB_URI: "mock", SEK: "mock" };

  // GET MUST NOT mutate DB (link scanner protection!)
  const getRes = await handleUnsubscribeRequest(new Request(v2Url, { method: "GET" }), {
    connectFn: mock.connectFn,
    cancelFn,
    env,
    isOneClickPost: false,
  });
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get("referrer-policy"), "no-referrer");
  assert.equal(getRes.headers.get("cache-control"), "no-store");
  assert.equal(mock.getWriteCount(), 0, "GET must perform ZERO DB writes");
  assert.equal(mock.supDocs.length, 0);
  assert.equal(canceledIds.length, 0);
  const confirmHtml = await getRes.text();
  assert.ok(confirmHtml.includes('method="POST"'));
  assert.ok(confirmHtml.includes("Confirm Unsubscribe"));
  assert.ok(!confirmHtml.includes(email));

  // Empty POST body MUST be rejected (400) with zero DB writes
  const emptyPost = await handleUnsubscribeRequest(
    new Request(v2Url, { method: "POST", body: "" }),
    { connectFn: mock.connectFn, cancelFn, env, isOneClickPost: true },
  );
  assert.equal(emptyPost.status, 400);
  assert.equal(mock.getWriteCount(), 0);

  // Unexpected POST body MUST be rejected (400)
  const badBodyPost = await handleUnsubscribeRequest(
    new Request(v2Url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "foo=bar",
    }),
    { connectFn: mock.connectFn, cancelFn, env, isOneClickPost: true },
  );
  assert.equal(badBodyPost.status, 400);
  assert.equal(mock.getWriteCount(), 0);

  // Valid RFC 8058 POST -> atomically suppresses, clears d3Pending, cancels queued provider sends, leaks zero PII
  const postRes1 = await handleUnsubscribeRequest(
    new Request(v2Url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    { connectFn: mock.connectFn, cancelFn, env, isOneClickPost: true },
  );
  assert.equal(postRes1.status, 200);
  const postBody = await postRes1.json();
  assert.equal(postBody.unsubscribed, true);
  assert.equal(postBody.canceledScheduledCount, 2);
  assert.ok(!JSON.stringify(postBody).includes(email));
  assert.equal(mock.supDocs.length, 1);
  assert.equal(mock.leadDocs[0].unsubscribed, true);
  assert.equal(mock.leadDocs[0].d3Pending, false);
  assert.deepEqual(canceledIds.sort(), ["sched-msg-1", "sched-msg-2"]);

  // Legacy already-issued v1 HMAC token still works idempotently with zero PII leaked
  const v1Token = mintLegacyV1Token(email, TEST_SECRET);
  const v1Url = `https://medicalbillingmb.com/api/unsubscribe?token=${encodeURIComponent(v1Token)}`;
  const postResV1 = await handleUnsubscribeRequest(
    new Request(v1Url, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "text/html",
      },
      body: "List-Unsubscribe=One-Click&confirm=1",
    }),
    { connectFn: mock.connectFn, cancelFn, env, isOneClickPost: true },
  );
  assert.equal(postResV1.status, 200);
  const v1Html = await postResV1.text();
  assert.ok(v1Html.includes("You Are Unsubscribed"));
  assert.ok(!v1Html.includes(email));
  assert.equal(mock.supDocs.length, 1, "Idempotent upsert must not duplicate suppression rows");
});

test("5. RFC 8058 safeguard: mailto-only fallback NEVER emits List-Unsubscribe-Post: One-Click", () => {
  const mailtoOnly = buildListUnsubscribeHeaders({ httpsOptOutUrl: "" });
  assert.ok(mailtoOnly["List-Unsubscribe"].startsWith("<mailto:"));
  assert.equal("List-Unsubscribe-Post" in mailtoOnly, false);

  const httpsHdr = buildListUnsubscribeHeaders({
    httpsOptOutUrl: "https://medicalbillingmb.com/api/unsubscribe?token=v2.abc.def.ghi",
  });
  assert.ok(httpsHdr["List-Unsubscribe"].startsWith("<https://"));
  assert.equal(httpsHdr["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");

  const stripped = sanitizeOneClickHeaders({
    "List-Unsubscribe": "<mailto:test@example.invalid>",
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  });
  assert.equal("List-Unsubscribe-Post" in stripped, false);
});

test("6. Day-3 queues in DB without calling provider, is idempotent, and enforces post-schedule email & domain suppression + retry safety", async () => {
  const env = {
    CRON_SECRET: TEST_SECRET,
    EMAIL_CAMPAIGNS_PAUSED: "false",
    MONGODB_URI: "mock",
    SEK: "mock",
  };
  const mock = createMockMongo({
    leads: [
      {
        _id: "D3-1",
        email: "dr.alpha@alpha-clinic.invalid",
        fullName: "Dr. Alpha",
        orgName: "Alpha Family Clinic",
        inquiryType: "Provider Consultation",
      },
      {
        _id: "D3-2",
        email: "dr.beta@blocked-domain.invalid",
        fullName: "Dr. Beta",
        orgName: "Beta Medical Group",
        inquiryType: "Provider Consultation",
      },
    ],
  });

  // Day 0 queue (zero provider sends)
  const q1 = await scheduleDay3FollowUpEmail({
    email: "dr.alpha@alpha-clinic.invalid",
    fullName: "Dr. Alpha",
    orgName: "Alpha Family Clinic",
    connectFn: mock.connectFn,
    env,
    nowMs: NOW_MS,
  });
  assert.equal(q1.queued, true);
  assert.equal(q1.sent, false);

  // Duplicate retry at Day 0 is idempotent (must not overwrite/re-queue)
  const q1Dup = await scheduleDay3FollowUpEmail({
    email: "dr.alpha@alpha-clinic.invalid",
    fullName: "Dr. Alpha",
    orgName: "Alpha Family Clinic",
    connectFn: mock.connectFn,
    env,
    nowMs: NOW_MS + 1000,
  });
  assert.equal(q1Dup.queued, false);
  assert.equal(q1Dup.skipped, "already_queued_or_unsubscribed");

  // Queue beta too
  const q2 = await scheduleDay3FollowUpEmail({
    email: "dr.beta@blocked-domain.invalid",
    fullName: "Dr. Beta",
    orgName: "Beta Medical Group",
    connectFn: mock.connectFn,
    env,
    nowMs: NOW_MS,
  });
  assert.equal(q2.queued, true);

  // Suppose blocked-domain.invalid is domain-suppressed AFTER Day-0 queuing!
  mock.supDocs.push({
    domain: "blocked-domain.invalid",
    suppressDomain: true,
    reason: "domain_opt_out",
  });

  const dueNow = NOW_MS + 72 * 60 * 60 * 1000;
  let attempts = 0;
  const sent = [];

  // First execution fails with definite pre-accept 429 for alpha -> claim MUST release for retry; beta MUST be blocked by domain suppression
  const runFail = await runDueDay3FollowUps({
    connectFn: mock.connectFn,
    env,
    nowMs: dueNow,
    sendFn: async (p) => {
      attempts += 1;
      sent.push(p.to[0].email);
      return { sent: false, status: 429, retryable: true, providerAccepted: false };
    },
  });
  assert.equal(runFail.sentCount, 0);
  assert.equal(runFail.suppressedCount, 1);
  assert.deepEqual(sent, ["dr.alpha@alpha-clinic.invalid"]);
  assert.equal(mock.leadDocs.find((d) => d._id === "D3-1").d3ClaimedAt, undefined);

  // Retry succeeds once
  const runOk = await runDueDay3FollowUps({
    connectFn: mock.connectFn,
    env,
    nowMs: dueNow + 1000,
    sendFn: async (p) => {
      attempts += 1;
      assert.ok(p.headers["List-Unsubscribe"].includes("token=v2."));
      assert.equal(p.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
      return { sent: true, messageId: "d3-ok-1" };
    },
  });
  assert.equal(runOk.sentCount, 1);

  // Duplicate retry MUST NOT send a second time
  const runDup = await runDueDay3FollowUps({
    connectFn: mock.connectFn,
    env,
    nowMs: dueNow + 2000,
    sendFn: async () => {
      attempts += 1;
      return { sent: true };
    },
  });
  assert.equal(runDup.sentCount, 0);
  assert.equal(attempts, 2);
});

test("7. Nurture cron enforces suppressions, legacy cancel cleanup, human review, and zero PII in response/templates", async () => {
  const mock = createMockMongo({
    suppressions: [
      { email: "suppressed@example-clinic.invalid" },
      { domain: "suppressed-org.invalid", suppressDomain: true },
    ],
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
        scheduledCancelPending: true,
        scheduledMessageIds: ["legacy-sched-99"],
      },
      {
        _id: "suppressed-dom",
        email: "office@suppressed-org.invalid",
        fullName: "Dana Domain",
        orgName: "Suppressed Medical Clinic",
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
  const canceled = [];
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
    cancelFn: async (id) => {
      canceled.push(id);
      return { canceled: true, status: 200 };
    },
    sendFn: async (payload) => {
      sentPayloads.push(payload);
      return { sent: true, messageId: "mock-id-1" };
    },
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.day7SentCount, 1);
  assert.equal(body.routedForReviewCount, 2);
  assert.equal(body.skippedSuppressedCount, 2);
  assert.equal(body.skippedSpamCount, 1);
  assert.equal(body.canceledScheduledCount, 1);
  assert.deepEqual(canceled, ["legacy-sched-99"]);
  assert.equal("sentTo" in body, false);
  assert.ok(!JSON.stringify(body).includes("dr.patel@example-clinic.invalid"));

  assert.equal(sentPayloads.length, 1);
  assert.ok(sentPayloads[0].headers["List-Unsubscribe"].includes("token=v2."));
  assert.equal(sentPayloads[0].headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.ok(!sentPayloads[0].htmlContent.includes("dr.patel@example-clinic.invalid"));

  // Legacy cancel cleanup retry is idempotent
  const repeatCancel = await cancelLegacyScheduledSendsForSuppressed(
    (await mock.connectFn()).db(),
    {
      cancelFn: async (id) => {
        canceled.push(id);
        return { canceled: true };
      },
      env,
    },
  );
  assert.equal(repeatCancel.canceledCount, 0);
  assert.equal(canceled.length, 1);
});

test("8. Runtime templates contain zero unsupported claims or raw recipient email-in-URL", () => {
  const optOutUrl = buildHttpsOptOutUrl("fictional@example-clinic.invalid", {
    secret: TEST_SECRET,
  });
  const outputs = [
    buildFiveOptionConnectHubHtml({ audience: "provider" }),
    buildFiveOptionConnectHubHtml({ audience: "attorney" }),
    JSON.stringify(buildDay3FollowUpEmail({ fullName: "Dr. Test", orgName: "Test Clinic", isAttorney: false, optOutUrl })),
    JSON.stringify(buildDay3FollowUpEmail({ fullName: "Alex Esq", orgName: "Test Law", isAttorney: true, optOutUrl })),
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
  assert.ok(outputs.includes("https://medicalbillingmb.com/api/unsubscribe?token=v2."));
});

test("9. Direct classifyLeadForNurture checks domain suppression", () => {
  const r = classifyLeadForNurture(
    { email: "any@blocked-clinic.invalid", fullName: "Dr. Blocked", orgName: "Blocked Clinic" },
    { suppressedDomains: new Set(["blocked-clinic.invalid"]) },
  );
  assert.equal(r.decision, "skip_suppressed");
});

test("10. REGRESSION: POST unsubscribe 503 failure durably persists scheduledCancelPending and retries cleanly", async () => {
  const email = "repro.doctor@example-clinic.invalid";
  const url = buildHttpsOptOutUrl(email, { secret: TEST_SECRET });
  const mock = createMockMongo({
    leads: [
      {
        _id: "REPRO-1",
        email,
        fullName: "Dr. Repro",
        orgName: "Repro Clinic",
        d3MessageId: "legacy-503-id",
      },
    ],
  });
  const env = { CRON_SECRET: TEST_SECRET, MONGODB_URI: "mock", SEK: "mock" };

  // First cancel fails with 503
  let postCalls = 0;
  const postRes = await handleUnsubscribeRequest(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    {
      connectFn: mock.connectFn,
      env,
      isOneClickPost: true,
      cancelFn: async () => {
        postCalls += 1;
        return { canceled: false, status: 503 };
      },
    },
  );
  assert.equal(postRes.status, 200);
  const body = await postRes.json();
  assert.equal(body.unsubscribed, true);
  assert.equal(body.canceledScheduledCount, 0);
  assert.equal(body.pendingCancelCount, 1);
  assert.equal(postCalls, 1);

  // Durable marker MUST already be persisted
  assert.equal(mock.supDocs.length, 1);
  assert.equal(mock.leadDocs[0].scheduledCancelPending, true);
  assert.deepEqual(mock.leadDocs[0].pendingCancelMessageIds, ["legacy-503-id"]);

  // Subsequent cleanup MUST call cancelFn exactly 1 time and clear pending marker
  const retryCalls = [];
  const cleanup = await cancelLegacyScheduledSendsForSuppressed(
    (await mock.connectFn()).db(),
    {
      env,
      cancelFn: async (id) => {
        retryCalls.push(id);
        return { canceled: true, status: 200 };
      },
    },
  );
  assert.deepEqual(retryCalls, ["legacy-503-id"]);
  assert.equal(cleanup.canceledCount, 1);
  assert.equal(cleanup.failedCount, 0);
  assert.equal(mock.leadDocs[0].scheduledCancelPending, false);
  assert.deepEqual(mock.leadDocs[0].pendingCancelMessageIds, []);
  assert.deepEqual(mock.leadDocs[0].canceledMessageIds, ["legacy-503-id"]);
});

test("11. Partial cancel failure preserves succeeded IDs and retries only remaining IDs", async () => {
  const email = "partial@example-clinic.invalid";
  const url = buildHttpsOptOutUrl(email, { secret: TEST_SECRET });
  const mock = createMockMongo({
    leads: [
      {
        _id: "PART-1",
        email,
        scheduledMessageIds: ["id-ok-1", "id-fail-2"],
      },
    ],
  });
  const env = { CRON_SECRET: TEST_SECRET, MONGODB_URI: "mock", SEK: "mock" };

  await handleUnsubscribeRequest(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    {
      connectFn: mock.connectFn,
      env,
      isOneClickPost: true,
      cancelFn: async (id) =>
        id === "id-ok-1"
          ? { canceled: true, status: 200 }
          : { canceled: false, status: 503 },
    },
  );

  assert.equal(mock.leadDocs[0].scheduledCancelPending, true);
  assert.deepEqual(mock.leadDocs[0].canceledMessageIds, ["id-ok-1"]);
  assert.deepEqual(mock.leadDocs[0].pendingCancelMessageIds, ["id-fail-2"]);

  const retried = [];
  await cancelLegacyScheduledSendsForSuppressed(
    (await mock.connectFn()).db(),
    {
      env,
      cancelFn: async (id) => {
        retried.push(id);
        return { canceled: true, status: 200 };
      },
    },
  );
  assert.deepEqual(retried, ["id-fail-2"]);
  assert.equal(mock.leadDocs[0].scheduledCancelPending, false);
  assert.deepEqual(mock.leadDocs[0].canceledMessageIds.sort(), ["id-fail-2", "id-ok-1"]);
});

test("12. Interrupted process (thrown error mid-cancel) preserves durable pending marker for recovery", async () => {
  const email = "crash@example-clinic.invalid";
  const url = buildHttpsOptOutUrl(email, { secret: TEST_SECRET });
  const mock = createMockMongo({
    leads: [{ _id: "CRASH-1", email, d3MessageId: "msg-crash-1" }],
  });
  const env = { CRON_SECRET: TEST_SECRET, MONGODB_URI: "mock", SEK: "mock" };

  await handleUnsubscribeRequest(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    {
      connectFn: mock.connectFn,
      env,
      isOneClickPost: true,
      cancelFn: async () => {
        // Assert durable marker was persisted BEFORE provider call even started
        assert.equal(mock.leadDocs[0].scheduledCancelPending, true);
        assert.deepEqual(mock.leadDocs[0].pendingCancelMessageIds, ["msg-crash-1"]);
        throw new Error("Simulated socket hangup");
      },
    },
  );
  assert.equal(mock.leadDocs[0].scheduledCancelPending, true);

  const recovered = [];
  await cancelLegacyScheduledSendsForSuppressed(
    (await mock.connectFn()).db(),
    {
      env,
      cancelFn: async (id) => {
        recovered.push(id);
        return { canceled: true, status: 200 };
      },
    },
  );
  assert.deepEqual(recovered, ["msg-crash-1"]);
  assert.equal(mock.leadDocs[0].scheduledCancelPending, false);
});

test("13. Reconciles unflagged legacy suppressed leads including domain suppressions", async () => {
  const mock = createMockMongo({
    suppressions: [{ domain: "blocked-org.invalid", suppressDomain: true }],
    leads: [
      {
        _id: "DOM-1",
        email: "office@blocked-org.invalid",
        scheduledMessageIds: ["dom-sched-1"],
      },
      {
        _id: "UNSUB-1",
        email: "past@other-clinic.invalid",
        unsubscribed: true,
        d3MessageId: "unsub-sched-2",
      },
      {
        _id: "OK-1",
        email: "active@active-clinic.invalid",
        d3MessageId: "keep-active-3",
      },
    ],
  });
  const canceled = [];
  const res = await cancelLegacyScheduledSendsForSuppressed(
    (await mock.connectFn()).db(),
    {
      env: { RESEND_API_KEY: "mock" },
      cancelFn: async (id) => {
        canceled.push(id);
        return { canceled: true, status: 200 };
      },
    },
  );
  assert.equal(res.canceledCount, 2);
  assert.deepEqual(canceled.sort(), ["dom-sched-1", "unsub-sched-2"]);
  assert.equal(mock.leadDocs.find((d) => d._id === "OK-1").canceledMessageIds, undefined);
});

test("14. Cancellation-only mode runs while campaigns remain paused with zero marketing sends", async () => {
  const mock = createMockMongo({
    suppressions: [{ domain: "paused-dom.invalid", suppressDomain: true }],
    leads: [
      {
        _id: "P1",
        email: "dr@paused-dom.invalid",
        scheduledMessageIds: ["paused-cancel-1"],
      },
      {
        _id: "P2",
        email: "eligible@good-clinic.invalid",
        fullName: "Good Doctor",
        orgName: "Good Clinic",
        inquiryType: "Provider Consultation",
        createdAt: EIGHT_DAYS_AGO,
        d3Pending: true,
        d3DueAt: new Date(NOW_MS - 1000).toISOString(),
      },
    ],
  });
  let sendCalls = 0;
  const canceled = [];
  const req = new Request("https://medicalbillingmb.com/api/cron/nurture?mode=cancel-only", {
    headers: { authorization: `Bearer ${TEST_SECRET}` },
  });
  const res = await runNurtureCron(req, {
    connectFn: mock.connectFn,
    env: { CRON_SECRET: TEST_SECRET, MONGODB_URI: "mock", SEK: "mock" }, // EMAIL_CAMPAIGNS_PAUSED omitted => paused
    sendFn: async () => {
      sendCalls += 1;
      return { sent: true };
    },
    cancelFn: async (id) => {
      canceled.push(id);
      return { canceled: true, status: 200 };
    },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.paused, true);
  assert.equal(body.mode, "cancel_only");
  assert.equal(body.day3SentCount, 0);
  assert.equal(body.day7SentCount, 0);
  assert.equal(body.canceledScheduledCount, 1);
  assert.equal(sendCalls, 0);
  assert.deepEqual(canceled, ["paused-cancel-1"]);
});

test("15. Ambiguous/response-loss outcomes and stale claims do NOT blindly resend (Day-3 & Day-7)", async () => {
  const staleIso = new Date(NOW_MS - 20 * 60 * 1000).toISOString();
  const mock = createMockMongo({
    leads: [
      {
        _id: "AMB-D3",
        email: "d3.timeout@example-clinic.invalid",
        fullName: "Dr. Timeout",
        orgName: "Timeout Clinic",
        inquiryType: "Provider Consultation",
        d3Pending: true,
        d3DueAt: new Date(NOW_MS - 1000).toISOString(),
      },
      {
        _id: "STALE-D3",
        email: "d3.stale@example-clinic.invalid",
        fullName: "Dr. Stale",
        orgName: "Stale Clinic",
        inquiryType: "Provider Consultation",
        d3Pending: true,
        d3DueAt: new Date(NOW_MS - 1000).toISOString(),
        d3ClaimedAt: staleIso,
      },
      {
        _id: "AMB-D7",
        email: "d7.504@example-clinic.invalid",
        fullName: "Dr. FiveOhFour",
        orgName: "Gateway Clinic",
        inquiryType: "Provider Consultation",
        createdAt: EIGHT_DAYS_AGO,
      },
      {
        _id: "STALE-D7",
        email: "d7.stale@example-clinic.invalid",
        fullName: "Dr. StaleSeven",
        orgName: "StaleSeven Clinic",
        inquiryType: "Provider Consultation",
        createdAt: EIGHT_DAYS_AGO,
        d7ClaimedAt: staleIso,
      },
    ],
  });
  const env = {
    CRON_SECRET: TEST_SECRET,
    EMAIL_CAMPAIGNS_PAUSED: "false",
    MONGODB_URI: "mock",
    SEK: "mock",
  };
  let sendCalls = 0;
  const req = new Request("https://medicalbillingmb.com/api/cron/nurture", {
    headers: { authorization: `Bearer ${TEST_SECRET}` },
  });

  // First run: Day-3 throws timeout, Day-7 returns 504; both stale claims quarantined
  const r1 = await runNurtureCron(req, {
    connectFn: mock.connectFn,
    env,
    nowMs: NOW_MS,
    sendFn: async (p) => {
      sendCalls += 1;
      if (p.to[0].email === "d3.timeout@example-clinic.invalid") {
        throw new Error("ETIMEDOUT after request left host");
      }
      return { sent: false, status: 504 };
    },
  });
  const b1 = await r1.json();
  assert.equal(b1.ambiguousCount, 2);
  assert.equal(b1.staleClaimsForReviewCount, 2);
  assert.equal(sendCalls, 2);
  assert.equal(mock.leadDocs.find((d) => d._id === "AMB-D3").d3Status, "needs_reconciliation");
  assert.ok(mock.leadDocs.find((d) => d._id === "AMB-D3").d3ClaimedAt);
  assert.equal(mock.leadDocs.find((d) => d._id === "AMB-D7").d7Status, "needs_reconciliation");
  assert.ok(mock.leadDocs.find((d) => d._id === "AMB-D7").d7ClaimedAt);
  assert.equal(mock.leadDocs.find((d) => d._id === "STALE-D3").reviewReason, "stale_claim_needs_reconciliation");
  assert.equal(mock.leadDocs.find((d) => d._id === "STALE-D7").reviewReason, "stale_claim_needs_reconciliation");

  // Second run MUST send ZERO emails (no blind resend of ambiguous or stale claims!)
  const r2 = await runNurtureCron(req, {
    connectFn: mock.connectFn,
    env,
    nowMs: NOW_MS + 60_000,
    sendFn: async () => {
      sendCalls += 1;
      return { sent: true };
    },
  });
  const b2 = await r2.json();
  assert.equal(b2.day3SentCount, 0);
  assert.equal(b2.day7SentCount, 0);
  assert.equal(sendCalls, 2);
});
