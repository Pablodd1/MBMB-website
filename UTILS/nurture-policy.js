import { isBotOrSpamSubmission } from "./email.js";
import { normalizeEmail } from "./optout.js";

export const FREE_WEBMAIL_RE =
  /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|gmx|mail|proton|protonmail|comcast|att|bellsouth)\./i;

const CLEAR_TARGET_RE =
  /\b(clinic|medical|health|healthcare|doctor|dr\.?|md|do|dpm|dds|dmd|practice|physicians?|pediatric|cardio|ortho|dermat|dental|therapy|rehab|chiro|surgery|surgical|wellness|hospital|radiology|imaging|billing|law|legal|attorney|esq|counsel|injury|litigation|firm|pllc|pa|llp)\b/i;

/**
 * Deterministic lead triage for automated Day-7 nurture.
 * - Suppressed email/domain or unsubscribed -> skip_suppressed
 * - Clear bot/spam -> skip_spam
 * - Free webmail, missing name/org, or unclear industry/intent -> human_review
 * - Clear corporate-domain healthcare or legal lead -> send
 */
export function classifyLeadForNurture(
  lead = {},
  { suppressedEmails = new Set(), suppressedDomains = new Set() } = {},
) {
  const email = normalizeEmail(lead.email || "");
  if (!email || !email.includes("@")) {
    return { decision: "skip_spam", reason: "invalid_email" };
  }
  if (email.includes("medicalbillingmb.com") || email.includes("jasmel")) {
    return { decision: "skip_suppressed", reason: "internal_address" };
  }

  const domain = email.split("@")[1] || "";
  if (
    lead.unsubscribed === true ||
    suppressedEmails.has(email) ||
    (domain && suppressedDomains.has(domain))
  ) {
    return { decision: "skip_suppressed", reason: "suppressed_or_unsubscribed" };
  }

  const spamCheck = isBotOrSpamSubmission({
    fullName: lead.fullName || "",
    email,
    phone: lead.phone || "",
    orgName: lead.orgName || "",
    message: lead.message || "",
  });
  if (spamCheck.isSpam) {
    return { decision: "skip_spam", reason: spamCheck.reason || "spam" };
  }

  if (FREE_WEBMAIL_RE.test(email)) {
    return { decision: "human_review", reason: "ambiguous_free_webmail" };
  }

  const fullName = String(lead.fullName || "").trim();
  const orgName = String(lead.orgName || "").trim();
  if (!fullName || !orgName) {
    return { decision: "human_review", reason: "missing_identity_or_org" };
  }

  const combinedContext = `${orgName} ${lead.inquiryType || ""} ${domain}`;
  if (!CLEAR_TARGET_RE.test(combinedContext)) {
    return { decision: "human_review", reason: "ambiguous_industry_or_intent" };
  }

  return { decision: "send", reason: "eligible_verified_lead" };
}
