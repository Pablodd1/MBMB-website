# Unified Portfolio Marketing Stack, Namecheap DNS & Links

**Applies To:**
1. **Medical Billing Miami Beach** (`https://medicalbillingmb.com`) — Providers (20-Claim Free Audit) & PI Attorneys (72h 1-Case Pilot)
2. **AI Dynamic Pro** (`https://www.aidynamic.pro`) — CEOs/Founders ($99 Audit + Free 48h Prototype, $497 Bootcamp, $997/$297mo JAss, $4,900+ Enterprise)
3. **HotelRateIntel** (`https://hotelrateintel.com`) — Independent Boutique Hotels ($0 Free / $99 Core / $199 Pro / $399 Portfolio)

---

## 1. Free vs. Paid Stack (Verified on Local PC + Cloud)

### 100% Free (`$0/mo`) — Ready Using Antigravity, Local Apps & Free Tiers
| Tool / Layer | Where It Runs | Role Across the 3 Companies | Link |
| :--- | :--- | :--- | :--- |
| **Antigravity + Browser & Research Subagents** | Local IDE / Agent | Campaigns, SEO/GEO audits, lead harvesting, repo deploys, social copy, live browser QA | Built-in |
| **Ollama Local LLM (`qwen2.5:3b` / `qwen2.5:7b`)** | Local PC (`localhost:11434`, 31.8 GB RAM / RTX 3050 4GB) | $0/mo unlimited email personalization, Spanish/English rewriting, and HRI pitch polish (`ollama pull qwen2.5:3b` or `qwen2.5:7b`) | https://ollama.com/library/qwen2.5 |
| **Node.js + Python `.venv` + `ffmpeg 8.1.2`** | Local PC | Free CMS NPI v2.1 + Nominatim + Xotelo lead harvesters & automated Reels/video rendering | Built-in |
| **CMS NPI Registry API v2.1 + OpenStreetMap + Xotelo** | Public APIs | $0 B2B lead discovery (371 MBMB clinics, 209 AIDP B2B leads, 49 HRI Miami hotels) | https://npiregistry.cms.hhs.gov/api/ |
| **Resend (Free Tier)** | Cloud API | 3,000 transactional/follow-up emails/month (`$0/mo`), verified via Namecheap DNS | https://resend.com/signup |
| **Telegram Bot (`@BotFather`)** | Mobile / API | `$0/mo` instant founder alerts on every hot lead, form submit, or 6 AM hotel brief | https://t.me/BotFather |
| **Google Business Profile & Search Console** | Google | Free local Miami SEO, Google Maps calls, and Google Review QR/links | https://business.google.com/ & https://search.google.com/search-console |
| **Native 1-Click `wa.me` / `sms:` / `mailto:` / `tel:`** | Browser / Phone | $0 manual outreach from HRI Mission Control, MBMB Hot Leads, and AIDP `/connect` | Built-in |
| **Vercel Free / Hobby Hosting** | Cloud | Hosts all 3 production websites + serverless APIs | https://vercel.com/dashboard |

### Optional Paid Upgrades (Scale & Full Automation)
| Tool / Layer | Cost | What It Unlocks | Link |
| :--- | :--- | :--- | :--- |
| **Secondary Cold-Outreach Domains (Namecheap)** | `~$10–$14/yr` per domain (`.com`/`.pro`) | Protects primary domains from cold-email spam risk (e.g. `mbmbpartners.com`, `getaidynamic.pro`, `tryhotelrateintel.com`) | https://www.namecheap.com/domains/registration/ |
| **Warm Outreach Inbox (Google Workspace / Zoho / Namecheap Private Email)** | `$0–$7/mo` per inbox (Zoho Mail Lite ~$1/mo; Google Workspace ~$7/mo) | Real reply-receiving inbox on secondary domain (`jasmel@tryhotelrateintel.com`) | https://www.zoho.com/mail/zohomail-pricing.html & https://workspace.google.com/ |
| **Twilio (305/786 SMS + Voice + WhatsApp API)** | `$1.15/mo` number + `~$0.0083/SMS` + `$15–$25` one-time A2P 10DLC reg | Automated SMS/WhatsApp follow-ups & instant undercut alerts (no Meta Business App bloat via Twilio or WhatsApp gateway) | https://console.twilio.com/ |
| **Vapi.ai or Bland.ai (Outbound AI Voice)** | `~$10–$30` starter credit (`~$0.07–$0.12/min`) | Automated HRI night-audit / GM discovery calls & AIDP outbound AI voice demos | https://dashboard.vapi.ai/ & https://app.bland.ai/ |
| **Buffer Paid / Postiz Self-Hosted** | Buffer Free (3 channels) / `$6/ch/mo`; Postiz `$0` if Docker Desktop installed | Automated multi-brand LinkedIn + Instagram + GBP scheduling (AI Dynamic Pro has `/api/social-publish` wired to Buffer GraphQL) | https://publish.buffer.com/ & https://github.com/gitroomhq/postiz-app |
| **Instantly.ai (Optional Scale Cold Email)** | `$37/mo` (or `$0` using local Resend + secondary domain throttled scripts) | Multi-inbox warmup + high-volume sequencing (`ai-dynamics-v2` `/api/email-campaign` already supports Instantly v2) | https://app.instantly.ai/ |
| **Stripe Billing** | `2.9% + $0.30` per paid charge (`$0/mo` fixed) | Automated checkout for $99 Audits, $497 Bootcamps, $99/$199/$399 HRI plans | https://dashboard.stripe.com/ |
| **Meta / Google Local Ads (Only AFTER outbound closes)** | `$10–$25/day` optional | Retargeting website visitors & high-intent Miami keywords | https://ads.google.com/ |

---

## 2. Namecheap DNS Setup for Resend (Required for Every Sending Domain)
In **Namecheap -> Domain List -> Manage -> Advanced DNS** (ensure **Namecheap BasicDNS** is active; omit the root domain when typing `Host`):
1. **MX Record** (`Host`: `send`, `Value`: exact Amazon SES value from Resend, `Priority`: `10`)
2. **SPF TXT Record** (`Host`: `send`, `Value`: `v=spf1 include:amazonses.com ~all`)
3. **DKIM TXT/CNAME Record** (`Host`: exact `<selector>._domainkey` from Resend, `Value`: exact key/target from Resend)
4. **DMARC TXT Record** (`Host`: `_dmarc`, `Value`: `v=DMARC1; p=none; rua=mailto:jasmel@<yourdomain>;`)
*Docs:* https://resend.com/docs/dashboard/domains/namecheap

---

## 3. Direct Action Checklist Needed From Founder (Jasmel)
1. **Vercel Production Branch (`MBMB-website`):** In Vercel -> `mbmb-website-repo` -> Settings -> Git, set Production Branch to `master`, and verify `EMAIL_CAMPAIGNS_PAUSED=false`, `MONGODB_URI`, and `RESEND_API_KEY`.
2. **Namecheap Secondary Domains + DNS:** Pick/register 1–3 secondary domains in Namecheap and verify them in Resend (`https://resend.com/domains`).
3. **Google Business Profile Links:** Share verified Google Review URLs for **AI Dynamic Pro** and **HotelRateIntel** (MBMB is already live at `https://g.page/r/CZqLBwVDebFbEBM/review`).
4. **Optional Live Messaging Keys:** Send `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (`$0`), and `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM_PHONE` if activating automated SMS/WhatsApp.
5. **Local Ollama Pull (1-time command on this PC):** Run `ollama pull qwen2.5:7b` (or `ollama pull qwen2.5:3b` for faster 4GB VRAM execution) so offline $0 AI rewriting runs locally.
