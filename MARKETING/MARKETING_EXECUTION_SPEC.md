# MBMB — Independent Marketing & Client Acquisition Execution Spec

> **Handoff Context:** Created so a dedicated agent chat inside `C:\Users\jasme\MBMB-website` can execute independently with zero lost context from the cross-portfolio marketing strategy session.

---

## 1. Verified Baseline (Already Built & Deployed Live on `https://medicalbillingmb.com`)

* **Production Site & SEO/AEO:** Next.js `16.1.6` (77 static pages), `app/robots.js`, dynamic `app/sitemap.js`, `public/llms.txt`, `/for-providers`, `/for-attorneys`, `/consultation`, `/services/pre-submission-scrutiny`, `/locations/[slug]`, `/specialties/[slug]`, `/ehr/[slug]`.
* **3-Way Ecosystem Links (Live):**
  * [app/page.js](file:///C:/Users/jasme/MBMB-website/app/page.js) `partners` array links to **AI Dynamic Pro** (`https://www.aidynamic.pro/`) and **HotelRateIntel** (`https://hotelrateintel.com/`).
  * [app/layout.js](file:///C:/Users/jasme/MBMB-website/app/layout.js) footer + JSON-LD (`parentOrganization: AI Dynamic Pro`, `sameAs` across all 3 sites) + `"★ Share a 30-Second Google Review →"` (`https://g.page/r/CZqLBwVDebFbEBM/review`).
  * [UTILS/linkToAIDynamic.jsx](file:///C:/Users/jasme/MBMB-website/UTILS/linkToAIDynamic.jsx) links cleanly to `https://www.aidynamic.pro/`.
* **Email & Lead Store Architecture:**
  * Primary transactional email: **Resend** (`UTILS/email.js`) with RFC 8058 one-click unsubscribe + CAN-SPAM address `401 69th St, Miami Beach, FL 33141`.
  * Automated Day-7 nurture cron: `app/api/cron/nurture/route.js` (currently gated by `EMAIL_CAMPAIGNS_PAUSED !== "false"` and `MONGODB_URI`).
* **Vercel Production Env Vars Verified Present:** `RESEND_API_KEY`, `EMAIL_CAMPAIGNS_PAUSED`, `BREVO_API_KEY`, `ADMIN_EMAIL`, `XAI_API_KEY`, `KIMI_API_KEY`, `OPENAI_API_KEY`.
* **Vercel Env Vars Missing (Need User):** `MONGODB_URI`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `BUFFER_API_TOKEN`, `CONTENT360_API_KEY` (and **Vercel Production Branch** in `mbmb-website-repo` -> Settings -> Git is still not set to `master`; last prod deploy had to be pushed manually via `vercel --prod`).
* **Free Open-Source Lead Harvester (`$0`):**
  * [scripts/harvest-mbmb-leads.mjs](file:///C:/Users/jasme/MBMB-website/scripts/harvest-mbmb-leads.mjs) already pulled **371 South Florida specialty clinics** (CMS NPI v2.1) + **10 Miami law firms** (Nominatim) into gitignored `MARKETING/leads/`.
* **Social Integrations Already Coded:**
  * **Content360:** [scripts/content360-marketing.mjs](file:///C:/Users/jasme/MBMB-website/scripts/content360-marketing.mjs) — Workspace `a53f2350-fe13-4582-b4d6-a7031ca92838`, accounts `219359` (IG `@medicalbillingmiami`), `143488` (FB `@MiamiBeachmb`), `143486` (GBP). Needs `CONTENT360_API_KEY`.
  * **Buffer:** [scripts/buffer-marketing.mjs](file:///C:/Users/jasme/MBMB-website/scripts/buffer-marketing.mjs) — Org `69e206bc90f427a8de07a907`, channels `69e40fcc031bfa423c1bba9b` (IG) & `69e40c02031bfa423c1ba626` (LI). Needs `BUFFER_API_TOKEN`.

---

## 2. Target Populations, Psychology & Core Offers

1. **Persona A — South Florida Clinic Owners & Practice Managers** (Cardiology, Ortho, Pain Mgmt, Behavioral Health, Pediatrics, MedSpa, Urgent Care):
   * **Psychology:** Loss Aversion + Zero-Risk Sample ("You're silently losing 12–18% to CO-45/CO-16/Modifier 25/59 denials").
   * **Hook:** **Free 48-Hour 20-Claim Audit** (show recoverable dollars first; `$0` setup; `5.6%–10%` of collections only).
2. **Persona B — Florida Personal Injury / Med-Mal Trial Attorneys & Paralegals:**
   * **Psychology:** Time Compression + Mediation Credibility (defense adjusters exploit unreconciled UB-04s/EOBs & duplicate CPTs).
   * **Hook:** **72-Hour 1-Case Medical Bill Chronology & EOB Reconciliation Pilot** (Excel + Bates-linked PDF).

---

## 3. Brainstormed Features & Next Execution Specs (Build in This Repo)

### Spec 1: Frictionless Non-PHI Fast-Track Conversion Funnels (`/for-providers` & `/for-attorneys`)
* Add a 2-step **"Start My Free 48-Hr 20-Claim Audit (Non-PHI)"** micro-card at the top of `/for-providers` and **"Submit 1-Case PI Chronology Pilot"** on `/for-attorneys` + `/consultation`:
  * Captures Name, Practice/Firm, EHR or Case Count, Email, and Phone -> immediately triggers Resend confirmation + Google Calendar link (`/api/book`) + Telegram founder alert (`TELEGRAM_BOT_TOKEN`).
  * Add an **Instant Post-Audit Google Review Loop** snippet/confirmation link (`https://g.page/r/CZqLBwVDebFbEBM/review`) shown after booking/audit delivery.

### Spec 2: Email Enrichment + Local Ollama `$0` Personalization + Secondary Namecheap Domain Outbound
* Extend [scripts/harvest-mbmb-leads.mjs](file:///C:/Users/jasme/MBMB-website/scripts/harvest-mbmb-leads.mjs) to:
  1. Expand law firm discovery beyond Nominatim (e.g., Florida Bar / public firm websites) from `10` to `100+` South Florida PI/Med-Mal firms.
  2. Discover clinic/firm domains & verify DNS MX records before any outreach (`cold-email-deliverability` rule: `<2%` bounce, no primary domain cold blasts).
  3. Add a local **Ollama (`http://localhost:11434`, `qwen2.5:3b` or `qwen2.5:7b`)** personalizer script (`scripts/personalize-mbmb-outreach.mjs`) that writes custom 3-sentence peer emails referencing each clinic's specialty/city or law firm's PI focus, then dispatches via **Resend** from a **Namecheap secondary domain** (e.g., `mbmbpartners.com`) with 90–180s jitter, RFC 8058 unsubscribe, and CAN-SPAM `401 69th St, Miami Beach, FL 33141`.

### Spec 3: Activate Content360 & Buffer Weekly Social Engines
* Once Jasmel provides `CONTENT360_API_KEY` and/or `BUFFER_API_TOKEN` in `.env.local`:
  1. Update post dates in [scripts/content360-marketing.mjs](file:///C:/Users/jasme/MBMB-website/scripts/content360-marketing.mjs) and [scripts/buffer-marketing.mjs](file:///C:/Users/jasme/MBMB-website/scripts/buffer-marketing.mjs) to current December 2026+ Monday cadence (notice existing timestamps in `content360-marketing.mjs` reference `2026-11-16` / `2026-11-23`!).
  2. Verify image URLs return `HTTP 200` and schedule the Style 2 scorecards across IG (`@medicalbillingmiami`), FB (`@MiamiBeachmb`), GBP, and LinkedIn.

### Spec 4: Wire Telegram Alerts & Unpause Day-7 Nurture Cron
* Add `sendTelegramAlert()` helper to `UTILS/email.js` (non-blocking, fires whenever `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` exist) so every `/my-api/consultations`, `/my-api/contact`, `/api/book`, and chatbot lead pings Jasmel's phone instantly.
* Confirm `MONGODB_URI` + `EMAIL_CAMPAIGNS_PAUSED=false` + `master` as Production Branch in Vercel.

---

## 4. Exact Prompt for Jasmel to Use Inside This Repo's Independent Chat

> *"Read `AGENTS.md`, `MARKETING/UNIFIED_MARKETING_STACK.md`, and `MARKETING/MARKETING_EXECUTION_SPEC.md`. I am ready to give you the missing keys/domains (`CONTENT360_API_KEY`, `BUFFER_API_TOKEN`, `MONGODB_URI`, secondary Namecheap domain, Telegram keys). Help me plug them in safely, update the Content360/Buffer dates to live December 2026+ Mondays, wire Telegram alerts + the fast-track Provider/Attorney intake + Google Review loop, expand our free NPI/legal lead harvester, build & verify, and launch our first compliant outbound & social wave."*
