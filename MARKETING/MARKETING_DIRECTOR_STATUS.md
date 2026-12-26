# Medical Billing Miami Beach (MBMB) — Marketing Director Launch & Ad Readiness Status

**Last Audited:** December 9, 2026 (`https://medicalbillingmb.com`)

## 1. Target Populations, Mission & Monetization Funnel
- **Mission:** Stop South Florida clinics from silently losing 12%–18% of earned revenue to CO-16, CO-45, CO-50, CO-197, and Modifier 25/59 rejections—and give Florida trial attorneys clean, Bates-linked medical billing chronologies in 72 hours.
- **Target Population 1 — Healthcare Providers & Clinic Owners:** Cardiology, Orthopedics, Pain Management, Behavioral Health, Pediatrics, Urgent Care, MedSpa, Physical Therapy across Miami-Dade, Broward, and Palm Beach.
  - **Conversion Hook:** **Free 48-Hour 20-Claim Audit** (`/for-providers`, `/consultation`) -> `5.6%–10%` of net collections (`$0` setup fee, inside existing EHR).
- **Target Population 2 — Florida PI & Med-Mal Attorneys / Paralegals:**
  - **Conversion Hook:** **72-Hour 1-Case Chronology & EOB Reconciliation Pilot** (`/for-attorneys`) -> per-case fee / ongoing legal packet retainer.

## 2. Verified Live Readiness
- **Website & SEO/AEO:** 77 Next.js static/SSG pages live (`robots.txt`, `sitemap.xml`, `llms.txt`, 18+ specialties, 10 cities, 8+ EHR pages, 3-way links to `aidynamic.pro` & `hotelrateintel.com`).
- **Ad & Conversion Pixels Live:** GA4 (`G-K6JSWT8YWN`), GTM (`GTM-TC3963TB`), and Meta Pixel (`1126039681428794`) active in `app/components/MarketingAndAnalyticsScripts.jsx` firing `Lead` and `Contact` events.
- **Google Reviews Loop Live:** `https://g.page/r/CZqLBwVDebFbEBM/review` (`4.9 ★ · 10 Reviews`) wired in footer & JSON-LD.
- **DNS for Resend (Verified Dec 9):** `send.medicalbillingmb.com` MX/SPF (`amazonses.com`), `resend._domainkey` DKIM, and `_dmarc.medicalbillingmb.com` (`mailto:jasmel@medicalbillingmb.com`) are live.
- **Telegram Alerts & Campaign Flag Live:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `EMAIL_CAMPAIGNS_PAUSED=false` active in Vercel Production (`UTILS/email.js` fires Telegram on all admin lead notifications).
- **MongoDB Connector Updated:** `UTILS/connect.js` now accepts standard plaintext `mongodb+srv://` Atlas URIs directly alongside legacy AES-encrypted URIs.
- **Lead Database & Local AI:** **371 South Florida clinics** + **10 law firms** harvested in `MARKETING/leads/` (`scripts/harvest-mbmb-leads.mjs`); `ollama` (`qwen2.5:3b`) installed locally.
- **5 Platform-Native Social Styles Ready (`scripts/mbmb-social-styles.mjs`):** Distinct IG, LinkedIn, Google Business Profile, and Facebook copy wired under `--distinct-5` in `scripts/buffer-marketing.mjs` and `scripts/content360-marketing.mjs`.

## 3. Remaining User-Only Blockers Before Automated Nurture & Social Scheduling
1. **MongoDB Atlas Env Vars in Vercel (`https://vercel.com/pablos-projects-0f79dff2/mbmb-website-repo/settings/environment-variables`):**
   - Set **MongoDB Atlas Network Access** to `0.0.0.0/0` (for dynamic Vercel serverless IPs).
   - Add `MONGODB_URI` (`mongodb+srv://...`), `SEK` (exact 32-char encryption key for `agreement`/`billing` forms), `MBMB=mbmb`, `AGREEMENTS=agreements`, and `BILLING=billing_forms`, then redeploy so `/api/cron/nurture`, `/my-api/telemetry`, `/my-api/agreement`, and `/my-api/billing` persist cleanly.
2. **Confirm Resend Domain Verification (`https://resend.com/domains`):** Verify `medicalbillingmb.com` shows green **Verified** status.
3. **Vercel Git Production Branch (`https://vercel.com/pablos-projects-0f79dff2/mbmb-website-repo/settings/git`):** Ensure Production Branch is set to `master`.
4. **Social Automation Keys (`.env.local`):** Add `BUFFER_API_KEY` (and/or `CONTENT360_API_KEY`) locally to run `node scripts/buffer-marketing.mjs --distinct-5` or `node scripts/content360-marketing.mjs --distinct-5`.


---

## 4. Coordinated Portfolio Sync (`2026-12-26T20:59Z`) — Do Not Duplicate Work

> **Single Source of Truth for Agents / Chats / Codex / MUSE:** Read this before running any harvest or outbound wave.

- **Resend Health (Live Dec 26, Account 1):** `medicalbillingmb.com` = **`0.0%` bounce** (`27/30` delivered, `0` bounced, `3` canceled, `0` complaints). Site `https://medicalbillingmb.com/` `200 OK`; SPF/DKIM/DMARC verified.
- **Scripts Added / Updated (Committed, `MARKETING/leads/` stays gitignored):**
  - `scripts/send-mbmb-outreach.mjs` — updated with **per-domain `3.0%` bounce breaker + account-wide complaint halt**, **cross-brand AIDP overlap protection** (skips emails in AIDP's sent/sequence/suppressed lists), and `deliverability-guard.mjs`.
  - `scripts/harvest-mbmb-fresh.mjs` — fresh South Florida medical + PI/med-mal harvester with **domain-level cross-brand dedupe against AIDP**, chain/hospital exclusion, non-PI law filter (`criminal`, `appeals`, etc.), live MX check, and clean human plain-text emails (**zero `re:` prefixes**).
- **Current Clean Queue (Local, Zero Live Sends Yet):**
  - **`24` spotless MBMB-only leads** (`5` PI/injury attorneys + `19` medical providers; `22/24` with phone; `0` AIDP domain collisions; `0` `re:` subjects).
  - Caught and dropped `5` collisions/non-PI firms (`municipalclaims.us`, `cdmgastro.com`, `stems-health.com`, `Criminal Defense Clinics`, `Solomon Appeals`).
- **Scheduled Tasks:** `\MBMB_Brevo_Daily_Drip_300` remains **`Disabled`** (Brevo is permanently closed/banned). Daily monitoring covered by `\Portfolio_4Brand_Monitor` (`8:00 AM ET`).
- **Cross-Brand Lanes:** Do **not** email local cars/computers/trades/real estate/SMB owners (**AI Dynamics**, Wave 1 Mon Dec 28) or hotels (**HotelRateIntel**, Wave `Ready` Dec 27 `8:30 AM`).
- **Pending for MBMB:**
  1. Owner approval to send the `24` clean MBMB-only leads (manual `node scripts/send-mbmb-outreach.mjs --send --limit 10` on Mon/Tue morning ET).
  2. MongoDB Atlas env vars (`MONGODB_URI`, `SEK`, `0.0.0.0/0`) in Vercel (if not yet added) + Buffer/Content360 keys locally for `--distinct-5`.
