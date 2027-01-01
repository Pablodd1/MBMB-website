import crypto from "node:crypto";

const DEFAULT_BASE_URL = "https://medicalbillingmb.com";
const V2_PREFIX = "v2";
const V2_AAD = Buffer.from("mbmb-optout-v2", "utf8");
const V2_KEY_INFO = Buffer.from("mbmb-optout-aes-256-gcm-v2", "utf8");

export function normalizeEmail(email = "") {
  return String(email || "").trim().toLowerCase();
}

export function extractDomain(email = "") {
  const clean = normalizeEmail(email);
  const at = clean.lastIndexOf("@");
  return at !== -1 ? clean.slice(at + 1) : "";
}

export function getOptOutSecret(env = process.env) {
  return String(env.UNSUBSCRIBE_SECRET || env.CRON_SECRET || "").trim();
}

function deriveV2Key(secret) {
  return Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(String(secret), "utf8"),
      Buffer.from("mbmb-optout-salt-v2", "utf8"),
      V2_KEY_INFO,
      32,
    ),
  );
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

/**
 * Generates an authenticated-encrypted (AES-256-GCM) v2 opt-out token.
 * No plaintext or base64-decodable recipient PII is present in the token.
 */
export function createOptOutToken(email, secret = getOptOutSecret()) {
  const cleanEmail = normalizeEmail(email);
  const key = String(secret || "").trim();
  if (!cleanEmail || !cleanEmail.includes("@") || !key) return null;

  const encKey = deriveV2Key(key);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey, iv);
  cipher.setAAD(V2_AAD);
  const plaintext = Buffer.from(JSON.stringify({ e: cleanEmail, v: 2 }), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    V2_PREFIX,
    iv.toString("base64url"),
    ciphertext.toString("base64url"),
    authTag.toString("base64url"),
  ].join(".");
}

/**
 * Verifies a v2 AES-256-GCM token, OR a legacy already-issued v1 HMAC token
 * for backward compatibility (v1 tokens are never emitted for new messages).
 */
export function verifyOptOutToken(token, secret = getOptOutSecret()) {
  const raw = String(token || "").trim();
  const key = String(secret || "").trim();
  if (!raw || !key || !raw.includes(".")) return null;

  const parts = raw.split(".");

  // v2 authenticated-encrypted format: v2.<iv>.<ciphertext>.<authTag>
  if (parts.length === 4 && parts[0] === V2_PREFIX) {
    try {
      const iv = Buffer.from(parts[1], "base64url");
      const ciphertext = Buffer.from(parts[2], "base64url");
      const authTag = Buffer.from(parts[3], "base64url");
      if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
        return null;
      }
      const encKey = deriveV2Key(key);
      const decipher = crypto.createDecipheriv("aes-256-gcm", encKey, iv);
      decipher.setAAD(V2_AAD);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString("utf8");
      const parsed = JSON.parse(decrypted);
      const email = normalizeEmail(parsed?.e || "");
      if (!email || !email.includes("@")) return null;
      return { email, version: 2 };
    } catch {
      return null;
    }
  }

  // Legacy v1 compatibility only: <base64urlPayload>.<hmacSha256>
  if (parts.length === 2) {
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

  return null;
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

/**
 * RFC 8058 safeguard: only emit List-Unsubscribe-Post: List-Unsubscribe=One-Click
 * when List-Unsubscribe contains an HTTPS URI. Never advertise One-Click on mailto-only headers.
 */
export function buildListUnsubscribeHeaders({
  httpsOptOutUrl = "",
  fallbackMailto = "mailto:jasmel@medicalbillingmb.com?subject=Unsubscribe",
} = {}) {
  const url = String(httpsOptOutUrl || "").trim();
  if (/^https:\/\//i.test(url)) {
    return {
      "List-Unsubscribe": `<${url}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    };
  }
  return {
    "List-Unsubscribe": `<${fallbackMailto}>`,
  };
}

/**
 * Strict sanitizer for caller-provided headers: strips List-Unsubscribe-Post if
 * List-Unsubscribe does not contain an HTTPS URI.
 */
export function sanitizeOneClickHeaders(headers = {}) {
  const out = {};
  if (!headers || typeof headers !== "object") return out;
  for (const [k, v] of Object.entries(headers)) {
    out[k] = v;
  }
  const unsubKey = Object.keys(out).find(
    (k) => k.toLowerCase() === "list-unsubscribe",
  );
  const postKey = Object.keys(out).find(
    (k) => k.toLowerCase() === "list-unsubscribe-post",
  );
  const unsubVal = unsubKey ? String(out[unsubKey] || "") : "";
  if (postKey && !/<\s*https:\/\//i.test(unsubVal)) {
    delete out[postKey];
  }
  return out;
}

/**
 * Validates RFC 8058 one-click POST body ("List-Unsubscribe=One-Click")
 * or explicit confirmation form POST ("confirm=1").
 */
export function isValidUnsubscribePostBody(rawBody = "", contentType = "") {
  const body = String(rawBody || "").trim();
  if (!body) return false;

  const ct = String(contentType || "").toLowerCase();
  if (ct.includes("application/json")) {
    try {
      const parsed = JSON.parse(body);
      return (
        parsed?.["List-Unsubscribe"] === "One-Click" ||
        parsed?.confirm === true ||
        parsed?.confirm === "1"
      );
    } catch {
      return false;
    }
  }

  // RFC 8058 form-urlencoded or plain-text body
  try {
    const params = new URLSearchParams(body);
    if (params.get("List-Unsubscribe") === "One-Click") return true;
    if (params.get("confirm") === "1") return true;
  } catch {
    // fall through
  }
  return /^List-Unsubscribe=One-Click$/i.test(body);
}
