import crypto from "node:crypto";

const DEFAULT_BASE_URL = "https://medicalbillingmb.com";

export function normalizeEmail(email = "") {
  return String(email || "").trim().toLowerCase();
}

export function getOptOutSecret(env = process.env) {
  return String(env.UNSUBSCRIBE_SECRET || env.CRON_SECRET || "").trim();
}

export function verifyBearerSecret(authHeader, expectedSecret) {
  const secret = String(expectedSecret || "").trim();
  if (!secret) return false;
  const raw = String(authHeader || "");
  if (!raw.startsWith("Bearer ")) return false;
  const provided = raw.slice("Bearer ".length).trim();
  if (!provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createOptOutToken(email, secret = getOptOutSecret()) {
  const cleanEmail = normalizeEmail(email);
  const key = String(secret || "").trim();
  if (!cleanEmail || !cleanEmail.includes("@") || !key) return null;
  const payload = Buffer.from(
    JSON.stringify({ e: cleanEmail, v: 1 }),
    "utf8",
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", key)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyOptOutToken(token, secret = getOptOutSecret()) {
  const raw = String(token || "").trim();
  const key = String(secret || "").trim();
  if (!raw || !key || !raw.includes(".")) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", key)
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    const email = normalizeEmail(parsed?.e || "");
    if (!email || !email.includes("@")) return null;
    return { email, version: parsed?.v || 1 };
  } catch {
    return null;
  }
}

export function buildHttpsOptOutUrl(
  email,
  { baseUrl = DEFAULT_BASE_URL, secret = getOptOutSecret() } = {},
) {
  const token = createOptOutToken(email, secret);
  if (!token) return null;
  const cleanBase = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return `${cleanBase}/api/unsubscribe?token=${encodeURIComponent(token)}`;
}
