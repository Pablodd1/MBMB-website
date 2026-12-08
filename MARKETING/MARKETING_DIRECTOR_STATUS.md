# Medical Billing Miami Beach (MBMB) — Marketing Director Launch & Ad Readiness Status

**Last Audited:** December 8, 2026 (`https://medicalbillingmb.com`)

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
- **Lead Database & Local AI:** **371 South Florida clinics** + **10 law firms** harvested in `MARKETING/leads/` (`scripts/harvest-mbmb-leads.mjs`); `ollama` (`qwen2.5:3b`) installed locally.
- **Telegram Alerts & Content360 Refreshed:** `sendTelegramAlert` wired into `UTILS/email.js` for all admin lead notifications, and `scripts/content360-marketing.mjs` updated to Dec 14, 2026 – Jan 4, 2027 Monday slots (`IG 219359`, `FB 143488`, `GBP 143486`).

## 3. Remaining User-Only Blockers Before Cold Email & Paid Scaling
1. **Fix Namecheap DNS for `medicalbillingmb.com` (CRITICAL FOR RESEND):**
   - Current live DNS still has **Brevo** TXT (`brevo-code`) and `_dmarc` (`rua@dmarc.brevo.com`), with **NO `send.medicalbillingmb.com` MX/SPF or `resend._domainkey` DKIM**!
   - Add `medicalbillingmb.com` in `https://resend.com/domains` and paste the exact `send` MX/SPF, `resend._domainkey` DKIM, and `_dmarc` (`mailto:jasmel@medicalbillingmb.com`) in `https://ap.www.namecheap.com/domains/domaincontrolpanel/medicalbillingmb.com/advancedns`.
2. **Vercel `mbmb-website-repo` Production Settings (`https://vercel.com/pablos-projects-0f79dff2/mbmb-website-repo/settings`):**
   - Set **Production Branch** -> `master` (currently `git push origin master` creates Previews!).
   - Add `MONGODB_URI` (from `https://cloud.mongodb.com/`), set `EMAIL_CAMPAIGNS_PAUSED=false`, and copy `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `BUFFER_API_TOKEN` from `ai-dynamics-v2`.
3. **Social Automation Keys (`.env.local`):**
   - Add `CONTENT360_API_KEY` (and `BUFFER_API_TOKEN`) locally to run `node scripts/content360-marketing.mjs` / `node scripts/buffer-marketing.mjs`.
4. **Secondary Cold Domain (Optional Before High-Volume Outbound):**
   - Register e.g. `mbmbpartners.com` at `https://www.namecheap.com/domains/registration/` and verify in Resend so bulk cold outreach never risks `medicalbillingmb.com`.
