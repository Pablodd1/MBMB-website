# Medical Billing Miami Beach (MBMB) — Agent Rules & Growth Stack

## 1. Brand, Email & Social Media Automation
- **Primary Transactional Email:** **Resend** (`UTILS/email.js`) with RFC 8058 one-click unsubscribe headers and CAN-SPAM physical address `401 69th St, Miami Beach, FL 33141`. MongoDB (`mbmb_leads`) + `/api/cron/nurture` handle lead telemetry & automated Day-7 follow-ups (set `EMAIL_CAMPAIGNS_PAUSED=false` in Vercel Production env when ready to auto-send).
- **Cold Outbound Hygiene:** Never blast cold outreach from primary `medicalbillingmb.com`. Use dedicated **Namecheap** secondary domains (e.g., `mbmbpartners.com`) with Resend SPF/DKIM/DMARC records configured in Namecheap Advanced DNS.
- **Visual Style (`scripts/buffer-marketing.mjs`):** Always use **Style 2 — Executive FinTech Data & ROI Scorecard Infographic** (Dark Navy `#0A1628`, Emerald `#10B981`, Gold `#F59E0B`, footer `medicalbillingmb.com | (786) 643-2099`).
- **Social Cadence:** Schedule **once a week** (Mondays) on Instagram (`69e40fcc031bfa423c1bba9b`) and LinkedIn (`69e40c02031bfa423c1ba626`).

## 2. Lead Harvesters & Installed Skills
- **Free Open-Source Harvester (`scripts/harvest-mbmb-leads.mjs`):** Pulls South Florida specialty clinics from **CMS NPI Registry API v2.1** (`371` clinics harvested) and South Florida law firms from **OpenStreetMap Nominatim** into gitignored `MARKETING/leads/`.
- **Workspace & Global Skills:** LinkedIn Growth Suite (`linkedin-post-writer`, `linkedin-humanizer`, etc.), OpenSEO Suite (`local-seo`, `seo-audit`, `ai-visibility-audit`), `cold-email-deliverability`, `cold-email-subject-line-tester`, `crm-data-governance`, `mbmb-growth-engine`, and `agency-specialists`.

## 3. Domain, Local Stack & Cross-Ecosystem Memory
- **Domain Registrar / DNS:** **Namecheap** (`medicalbillingmb.com`).
- **Local PC & Antigravity Stack (`$0/mo`):** Antigravity + `node` + `ffmpeg` + `ollama` (`ollama pull qwen2.5:7b` or `qwen2.5:3b` for 4GB RTX 3050 GPU) for $0 local email/copy personalization and outreach prep. *(Docker is not currently installed on this PC).*
- **3-Way Venture Ecosystem:** Subtly cross-linked in [app/page.js](app/page.js), [app/layout.js](app/layout.js), and [public/llms.txt](public/llms.txt) with parent AI studio **AI Dynamic Pro** (`https://www.aidynamic.pro`) and sister hospitality AI **HotelRateIntel** (`https://hotelrateintel.com`).
- **Google Review Loop:** Direct review link `https://g.page/r/CZqLBwVDebFbEBM/review` (4.9 ★ · 10 verified reviews).
- **Unified Free vs. Paid Stack & Links:** See [MARKETING/UNIFIED_MARKETING_STACK.md](MARKETING/UNIFIED_MARKETING_STACK.md).
- **Independent Execution Spec & Backlog:** See [MARKETING/MARKETING_EXECUTION_SPEC.md](MARKETING/MARKETING_EXECUTION_SPEC.md) (read this first in any standalone MBMB chat).

## 4. Form Security & PHI Rule
- Maintain the 4-layer anti-bot spam shield in `UTILS/email.js` (`isBotOrSpamSubmission`) on `/my-api/consultations` and `/my-api/contact`.
- Never invite or accept PHI inside public website forms or chat.
