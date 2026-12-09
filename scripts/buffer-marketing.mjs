import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DISTINCT_5_STYLES } from "./mbmb-social-styles.mjs";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), ".env.local"));
loadEnvFile(path.resolve(process.cwd(), ".env"));
loadEnvFile(path.join(os.homedir(), ".env"));

const BUFFER_API_KEY = process.env.BUFFER_API_KEY;
if (!BUFFER_API_KEY) {
  console.error("ERROR: BUFFER_API_KEY is not set in .env.local");
  process.exit(1);
}

const FALLBACK_ORG_ID = process.env.BUFFER_ORG_ID || "69e206bc90f427a8de07a907";
const CHANNELS = {
  instagram: "69e40fcc031bfa423c1bba9b", // @medicalbillingmiami (Instagram Business)
  linkedin: "69e40c02031bfa423c1ba626", // Medical Billing Miami Beach (LinkedIn Page)
};

const CAMPAIGN_POSTS = [
  {
    title:
      "Post 1: Human AAPC Coders + AI Pre-Submission Double-Check (Providers)",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/providers-hero-team.jpg",
    text: `🩺 Why do South Florida clinics lose 12%–18% of collectable revenue before a claim ever reaches the payer?\n\nBecause blind automation misses clinical context, and manual-only billing misses subtle NCCI edits.\n\nAt Medical Billing Miami Beach (MBMB), every encounter goes through a 2-layer verification inside your existing EHR:\n✅ 01. U.S. AAPC-Certified Coding Review (ICD-10-CM, CPT, HCPCS verified against your clinical chart)\n✅ 02. AI Pre-Submission Double-Check (catches missing Modifiers 25, 59, XE, 95 & Florida LCD/NCD rules)\n✅ 03. 48-Hour Denial Appeals & Daily ERA Posting\n\n💰 Transparent performance tiers: 5.6%–10% of collections ($0 setup fee).\n\n👉 Request your free 48-hour billing benchmark:\n🔗 https://medicalbillingmb.com/for-providers?utm_source=buffer&utm_medium=social&utm_campaign=provider_aapc_ai\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalBilling #MiamiHealthcare #RevenueCycleManagement #MedicalCoding #AAPCCertified #SouthFloridaDoctors #PracticeManagement`,
  },
  {
    title:
      "Post 2: Source-Linked Medical Billing Chronologies for Attorneys (Legal Pilot)",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/attorneys-legal-chronology.jpg",
    text: `⚖️ Preparing a Personal Injury Demand Package or Mediation Brief in Florida?\n\nUntangling fragmented CMS-1500/UB-04 statements, hospital facility ledgers, and EOB adjustments takes hours away from core legal strategy—and unflagged duplicate charges can undermine your special damages summary at mediation.\n\nMBMB’s U.S. AAPC-certified coders + AI verification deliver litigation-ready administrative billing packages in 3–5 business days:\n✅ Source-Linked Medical Billing Chronologies (cited to the exact PDF & page number)\n✅ Plain-English CPT, ICD-10 & Modifier Explanations (-25, -59, -26/TC)\n✅ Charge-to-Balance Reconciliation (separating Total Billed, Adjustments, Paid, Flagged Duplicates & Net Open Balance in Excel + PDF)\n\n👉 Test us on 1 active case file (Request a Sample Deliverable or 1-Case Pilot):\n🔗 https://medicalbillingmb.com/for-attorneys?utm_source=buffer&utm_medium=social&utm_campaign=attorney_pilot\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#PersonalInjuryLaw #FloridaTrialLawyers #MedicalMalpractice #LegalOperations #ParalegalLife #MiamiLawFirms #MedicalChronology`,
  },
  {
    title:
      "Post 3: Illustrative 90-Day Practice Scenario (18% to 2.4% Denial Target)",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/providers-rcm-analytics.jpg",
    text: `📈 Illustrative South Florida Scenario: Closing an 18% Denial Gap (98% Clean-Claim Target)\n\nTypical multi-provider leak patterns we audit:\n❌ 18% claim denial rate from modifier & bundling rejections\n❌ Denied CO/OA claims aging past 60 days without clinical appeals\n❌ Preventable annual revenue leakage\n\nWith MBMB inside your existing EHR ($0 setup fee):\n✅ Targeting a 98% first-pass clean-claim rate (2.4% residual denial benchmark)\n✅ Target: up to 30% revenue recovery based on illustrative scenarios\n✅ U.S. AAPC-certified fulfillment team + AI double-check\n\nSee how much collectable revenue your clinic could recover:\n🔗 https://medicalbillingmb.com/consultation?utm_source=buffer&utm_medium=social&utm_campaign=case_study_90d\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#HealthcareFinance #MedicalPractice #MiamiDoctors #DenialManagement #CleanClaims #MedicalBillingMiami #RCM`,
  },
  {
    title:
      "Post 4: Florida Provider Credentialing, CAQH ProView & Medicaid MMA Enrollment",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/service-credentialing-hero.jpg",
    text: `🏥 Adding a New Physician, NP, or PA in Florida? Don’t Let Credentialing Delays Hold Up Your Claims.\n\nA single lapsed CAQH ProView attestation or mismatched NPI Type 1 / Type 2 record can freeze reimbursements for 60–120 days.\n\nOur Florida Credentialing & Enrollment specialists manage the entire lifecycle:\n✅ Medicare PECOS (First Coast Service Options — FCSO)\n✅ Florida Medicaid (AHCA) & Managed Medical Assistance (Sunshine Health, Simply, Molina)\n✅ Commercial Payers (Florida Blue, UnitedHealthcare, Aetna, Cigna, AvMed, Humana)\n✅ Quarterly CAQH Re-Attestations + EDI/835 ERA/EFT Setup\n\n🔗 https://medicalbillingmb.com/services/credentialing?utm_source=buffer&utm_medium=social&utm_campaign=fl_credentialing\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#ProviderCredentialing #CAQH #FloridaMedicaid #MedicareEnrollment #ClinicOwners #MiamiMedicine #HealthcareAdmin`,
  },
  {
    title:
      "Post 5: Transparent Percentage-of-Collections Pricing ($0 Setup Fee)",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/providers-audit-consultation.jpg",
    text: `💡 Aligned Incentives: We Only Succeed When Your Practice Collects.\n\nNo setup fees. No software migration. We plug directly into eClinicalWorks, Athenahealth, Tebra/Kareo, Epic, AdvancedMD, DrChrono, NextGen, and 25+ EHRs.\n\nOur Transparent Monthly Collection Tiers:\n• High-Volume ($50,000+/mo) → 5.6%–6.5%\n• Growth & Specialty ($20,000–$50,000/mo) → 6.5%–8%\n• Starter & Launching (<$20,000/mo) → 8%–10%\n\n🇪🇸 Hablamos Español — Atención directa en Miami Beach con respaldo de codificadores certificados por la AAPC en EE. UU.\n\n👉 Book your 15-minute practice consultation:\n🔗 https://medicalbillingmb.com/consultation?utm_source=buffer&utm_medium=social&utm_campaign=transparent_pricing\n📞 (786) 643-2099\n\n#MedicalBillingServices #TransparentPricing #SouthFloridaHealthcare #PrivatePractice #DoctorLife #MiamiBeach`,
  },
];

const WAVE2_POSTS = [
  {
    title:
      "Post 6: Modifier 25, 59 & XE/XS — Stopping Surgical & E/M Unbundling Rejections",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/providers-coding-specialist.jpg",
    text: `🔍 Are Modifier 25, 59, or XE/XS Rejections Quietly Draining Your Specialty Practice?\n\nIn Cardiology, Orthopedics, Pain Management, and Dermatology, NCCI bundling edits and missing modifiers are the #1 trigger for preventable First Coast Medicare (FCSO) and commercial claim denials.\n\nAt Medical Billing Miami Beach (MBMB):\n✅ U.S. AAPC-certified coders verify your operative & clinical chart notes first\n✅ Our AI secondary check flags NCCI unbundling conflicts and LCD/NCD medical-necessity gaps before transmission\n✅ 98% clean-claim target inside your existing EHR\n\n👉 Request a complimentary 20-claim coding & modifier benchmark:\n🔗 https://medicalbillingmb.com/services/medical-coding?utm_source=buffer&utm_medium=social&utm_campaign=coding_modifiers\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalCoding #CPT #ICD10 #AAPCCertified #Orthopedics #Cardiology #MiamiPhysicians #RevenueCycle`,
  },
  {
    title:
      "Post 7: 48-Hour Denial Management & Clinical Appeals (Zero Unchecked Write-Offs)",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/providers-workflow-denials.jpg",
    text: `⏱️ Industry Secret: Up to 65% of Denied Medical Claims Are Never Re-Worked by Traditional Billing Services.\n\nWriting off CO, PR, or OA denials as "uncollectable" without clinical investigation costs South Florida clinics $50,000–$150,000+ every year.\n\nOur 48-Hour Denial Recovery Protocol:\n✅ Every denied line item is logged and categorized within 24 hours\n✅ Root-cause analysis & clinical chart appeal letters submitted within 48 business hours\n✅ Aging 30 / 60 / 90 / 120+ day A/R recovery sweep\n\n🔗 https://medicalbillingmb.com/blog/denial-management-guide?utm_source=buffer&utm_medium=social&utm_campaign=denial_appeals_48h\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#DenialManagement #AccountsReceivable #MedicalBillingMiami #HealthcareRevenue #PracticeOwners #SouthFlorida`,
  },
  {
    title:
      "Post 8: Florida Medicaid (AHCA & MMA Plans) Billing for Miami-Dade & Broward Clinics",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/blog-medicaid-miami.jpg",
    text: `🌴 Billing Florida Medicaid (AHCA Region 11) & MMA Plans Without the Rejections.\n\nMiami-Dade and Broward have the highest Medicaid Managed Medical Assistance enrollment in Florida—including Sunshine Health, Simply Healthcare, Molina, Humana Medical Plan, and Community Care Plan.\n\nWe help Pediatric, OB/GYN, Behavioral Health, and Primary Care clinics:\n✅ Verify straight Medicaid vs. MCO assignment prior to every visit\n✅ Navigate Florida Medicaid fee schedules, prior authorizations & timely filing rules\n✅ Eliminate bilingual front-desk intake errors (English & Español)\n\n🔗 https://medicalbillingmb.com/blog/miami-medicaid-billing?utm_source=buffer&utm_medium=social&utm_campaign=fl_medicaid_mma\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#FloridaMedicaid #MiamiPediatrics #OBGYN #BehavioralHealth #MiamiDadeHealthcare #MedicalBilling`,
  },
  {
    title:
      "Post 9: For PI & Med-Mal Paralegals — Catching Duplicate Billing Lines Before Mediation",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/blog-ai-coding-double-check.jpg",
    text: `⚖️ How Many Hours Does Your Legal Team Spend Reconciling Medical Bills & EOBs Before a Demand Goes Out?\n\nWhen hospital UB-04s, physician CMS-1500s, imaging centers, and anesthesia ledgers overlap, duplicate CPT charges and unreconciled contractual adjustments can slip into your special damages calculation.\n\nMBMB’s AAPC-certified coders + AI double-check deliver a clean, source-linked package in 3–5 business days:\n📊 Editable Excel/CSV + Formatted PDF\n📄 Every line linked to the exact source PDF and page number\n🔍 Duplicate charges & missing date ranges clearly flagged\n\n👉 Try our 1-Case Pilot on your next demand or mediation file:\n🔗 https://medicalbillingmb.com/for-attorneys#pilot-form?utm_source=buffer&utm_medium=social&utm_campaign=legal_paralegal_pilot\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#PersonalInjuryAttorney #Paralegal #LitigationSupport #FloridaLawyers #DemandPackage #MedMal #MiamiLaw`,
  },
  {
    title:
      "Post 10: Bilingual Miami Beach Coordination + 24/7 AI Receptionist Front Desk",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/consultation-audit-desk.jpg",
    text: `🤝 Local Miami Beach Coordination + U.S. AAPC-Certified Fulfillment.\n\nWhether you are a multi-provider medical group looking to cut denials below 2.5%, a launching clinic needing fast CAQH & payer credentialing, or a Florida law firm needing source-linked medical billing chronologies—our team is ready to help.\n\n✅ $0 Setup Fee | 5.6%–10% Collection Tiers\n✅ Works inside your existing EHR\n✅ Bilingual Support (English & Español)\n\nBook your confidential 15-minute consultation today:\n🔗 https://medicalbillingmb.com/consultation?utm_source=buffer&utm_medium=social&utm_campaign=miami_coord_hub\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalBillingMiamiBeach #MBMB #MiamiDoctors #FloridaHealthcare #HealthcareConsulting #MiamiBusiness`,
  },
];

const WAVE3_POSTS = [
  {
    title:
      "Post 11: 5 Most Costly Medical Billing Mistakes in Miami Practices (Blog Guide)",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/blog-top5-mistakes.jpg",
    text: `⚠️ Are These 5 Common Billing Mistakes Quietly Costing Your Miami Practice $50,000+ a Year?\n\nEven busy clinics with steady patient volume lose 12%–18% of collectable revenue to preventable workflow gaps:\n1️⃣ Front-desk eligibility & copay verification misses (especially HMO/MMA plans)\n2️⃣ Undocumented Modifier 25 & 59 usage triggering NCCI edits\n3️⃣ Delayed ERA/835 reconciliation letting CO/OA denials age past timely filing\n4️⃣ Under-coding E/M levels out of audit fear instead of coding to clinical documentation\n5️⃣ Lapsed CAQH ProView re-attestations freezing commercial reimbursements\n\nRead our complete South Florida guide & checklist:\n🔗 https://medicalbillingmb.com/blog/top-5-medical-billing-mistakes?utm_source=buffer&utm_medium=social&utm_campaign=top5_mistakes_w3\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalBilling #PracticeManagement #MiamiPhysicians #RevenueCycle #HealthcareFinance #AAPCCertified #SouthFloridaDoctors`,
  },
  {
    title:
      "Post 12: Medical Billing 101 — Complete Executive Guide for Florida Physicians",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/blog-medical-billing-101.jpg",
    text: `📘 Medical Billing 101: The 60-Second Executive Benchmark for Miami Doctors & Clinic Owners.\n\nHow does your practice compare against healthy South Florida revenue cycle benchmarks?\n✅ First-Pass Clean Claim Rate: 98%+ (Industry avg: 75%–85%)\n✅ Days in Accounts Receivable (A/R): Under 28 days\n✅ Denial Resolution Turnaround: 24–48 business hours\n✅ Transparent Collection Tiers: 5.6%–10% ($0 setup fee, zero EHR migration)\n\nExplore our full guide on how U.S. AAPC-certified coders + AI pre-submission scrubbing protect your bottom line:\n🔗 https://medicalbillingmb.com/blog/medical-billing-101?utm_source=buffer&utm_medium=social&utm_campaign=billing_101_w3\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalBilling101 #MiamiDoctors #ClinicOwners #PrivatePractice #HealthcareRCM #MedicalCoding #MiamiBeach`,
  },
  {
    title:
      "Post 13: Forensic Charge-to-Balance EOB Reconciliation for Florida Trial Attorneys",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/attorneys-legal-chronology.jpg",
    text: `⚖️ Going Into Mediation or Preparing a Personal Injury Demand Package in Florida?\n\nDefense adjusters scrutinize every CPT line item, contractual adjustment, and overlapping hospital/physician bill. Handing over raw, unreconciled ledgers weakens your special damages presentation.\n\nMBMB’s U.S. AAPC-certified coders + AI verification build litigation-ready billing packages in 3–5 business days:\n✅ Source-Linked Chronology (every charge cited to the exact PDF & page)\n✅ Duplicate & Unbundled Charge Detection\n✅ Clear Table Separating Total Billed, Adjustments, Paid & Net Open Balance (Excel + PDF)\n\n👉 Request a Sample Deliverable or 1-Case Pilot:\n🔗 https://medicalbillingmb.com/for-attorneys?utm_source=buffer&utm_medium=social&utm_campaign=attorney_forensic_w3\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#FloridaTrialLawyers #PersonalInjuryLaw #MedMal #LitigationSupport #Paralegal #MiamiLawFirms #SpecialDamages`,
  },
  {
    title:
      "Post 14: End-to-End Revenue Cycle Management (RCM) Inside Your Existing EHR",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/service-rcm-hero.jpg",
    text: `🔄 Full-Lifecycle Revenue Cycle Management — Without Switching Your EHR.\n\nSwitching billing teams shouldn't disrupt your front desk or clinical charting. MBMB plugs directly into eClinicalWorks, Athenahealth, Tebra/Kareo, Epic, AdvancedMD, NextGen, DrChrono, and 25+ EHR platforms:\n\n🔹 Real-Time Eligibility & Prior Auth Verification\n🔹 Daily AAPC Coding + AI Pre-Submission Scrubbing\n🔹 Electronic 837 Claim Submission & Daily 835 ERA Posting\n🔹 48-Hour Clinical Denial Appeals & Patient Statement Support\n\nSee how our 6-step RCM workflow increases net collections:\n🔗 https://medicalbillingmb.com/services/revenue-cycle-management?utm_source=buffer&utm_medium=social&utm_campaign=rcm_lifecycle_w3\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#RevenueCycleManagement #RCM #EHR #MedicalBillingMiami #HealthcareOperations #PracticeGrowth #SouthFloridaHealthcare`,
  },
  {
    title:
      "Post 15: Launching a New Clinic in South Florida? Fast-Track Payer Credentialing",
    imageUrl:
      "https://medicalbillingmb.com/raster/authentic/home-credentialing-doctor.jpg",
    text: `🏥 Opening a New Medical Practice or Adding a Provider in Miami-Dade, Broward, or Palm Beach?\n\nCredentialing bottlenecks are the #1 reason new clinics face 90–120 day cash-flow gaps. Our dedicated Florida enrollment specialists handle every detail from day one:\n\n✅ NPI Type 1 & Type 2 + CAQH ProView Setup & Quarterly Attestations\n✅ First Coast Medicare (FCSO) PECOS Enrollment\n✅ Florida Medicaid (AHCA) & MMA Plans (Sunshine, Simply, Molina)\n✅ Major Commercial Payers + ERA/EFT Direct Deposit Linkage\n\nStart billing cleanly from your very first patient:\n🔗 https://medicalbillingmb.com/blog/florida-provider-credentialing-guide?utm_source=buffer&utm_medium=social&utm_campaign=credentialing_guide_w3\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#ProviderCredentialing #NewMedicalPractice #FloridaMedicaid #MedicarePECOS #CAQH #MiamiHealthcare #DoctorLife`,
  },
  {
    title:
      "Post 16: Bilingual Atención en Español & English — Free 20-Claim Audit",
    imageUrl:
      "https://medicalbillingmb.com/raster/social/style-4-split-collage.jpg",
    text: `🌎 Atención Directa en Miami Beach (English & Español) + U.S. AAPC-Certified Coders.\n\nWant to see exactly where your practice is losing collectable revenue before committing to anything?\n\nRequest our complimentary 20-Claim Revenue & Coding Benchmark:\n📊 We review 20 recent encounters/denials from your EHR\n🔍 We flag missed modifiers (-25, -59, -95), under-coded E/M visits, and payer underpayments\n💰 You receive a clear, actionable recovery report within 48 hours\n\nBook your 15-minute discovery call today:\n🔗 https://medicalbillingmb.com/consultation?utm_source=buffer&utm_medium=social&utm_campaign=audit_20claim_w3\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalBillingMiamiBeach #MBMB #MedicosEnMiami #SouthFloridaClinics #MedicalCodingAudit #HealthcareMiami`,
  },
];

const WEEKLY_STYLE2_POSTS = [
  {
    title:
      "Week 1 (Nov 2): 90-Day Miami Practice Benchmark Scorecard (18.0% to 2.4% Denial Rate)",
    dueAt: "2026-11-02T15:00:00-05:00",
    imageUrl:
      "https://medicalbillingmb.com/raster/social/style2-week1-90day-benchmark.jpg",
    text: `90-DAY MIAMI PRACTICE BENCHMARK (4-Provider Clinic):\n\n• Before MBMB: 18.0% Denial Rate | -$127,000/yr Preventable Revenue Leakage\n• With MBMB: 2.4% Denial Rate (98.4% Clean Claims) | +$142,000 Net Annualized Recovery\n• Zero EHR Migration ($0 Setup Fee)\n\nEvery encounter is verified by U.S. AAPC-certified coders first and an AI pre-submission double-check second—directly inside your existing EHR.\n\nFind out how much earned revenue is sitting in your 60+ day A/R with a complimentary 20-claim benchmark:\n🔗 https://medicalbillingmb.com/for-providers?utm_source=buffer&utm_medium=social&utm_campaign=weekly_style2_w1\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalBillingMiami #HealthcareROI #PracticeManagement #MiamiDoctors #AAPCCertified #RCM`,
  },
  {
    title:
      "Week 2 (Nov 9): 48-Hour Denial Recovery Scorecard (Zero Unchecked Write-Offs)",
    dueAt: "2026-11-09T10:00:00-05:00",
    imageUrl:
      "https://medicalbillingmb.com/raster/social/style2-week2-denial-recovery.jpg",
    text: `48-HOUR DENIAL RECOVERY SCORECARD:\n\n• Industry Average: Up to 65% of denied claims go unworked | 30–60 day appeal lag | Silent write-offs\n• With MBMB: 100% of CO, PR & OA denials investigated | <48-hour clinical appeals | 98.4% clean claims\n\nWriting off denied procedural and E/M line items as "uncollectable" without clinical chart investigation costs South Florida practices $50,000–$150,000+ every year.\n\nRequest your free 48-hour denial & A/R recovery audit:\n🔗 https://medicalbillingmb.com/blog/denial-management-guide?utm_source=buffer&utm_medium=social&utm_campaign=weekly_style2_w2\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#DenialManagement #AccountsReceivable #MiamiHealthcare #PrivatePractice #MedicalCoding #SouthFloridaDoctors`,
  },
  {
    title:
      "Week 3 (Nov 16): Florida Trial Attorney Billing & Chronology Scorecard (1-Case Pilot)",
    dueAt: "2026-11-16T10:00:00-05:00",
    imageUrl:
      "https://medicalbillingmb.com/raster/social/style2-week3-attorney-chronology.jpg",
    text: `FLORIDA TRIAL ATTORNEY BILLING SCORECARD:\n\n• Raw Medical Bills: Unflagged duplicate CPT charges | Unreconciled EOBs | 15+ paralegal hours per demand\n• MBMB 1-Case Pilot: Exact PDF & page citations | Full Charge-to-Balance table (Excel + PDF) | 3–5 business day turnaround\n\nOur U.S. AAPC-certified coders + AI verification reconcile hospital UB-04s, physician CMS-1500s, and EOB adjustments into a clean, litigation-ready package before mediation or demand submission.\n\nTest our team on 1 active file:\n🔗 https://medicalbillingmb.com/for-attorneys?utm_source=buffer&utm_medium=social&utm_campaign=weekly_style2_w3\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#FloridaTrialLawyers #PersonalInjuryLaw #MedMal #LitigationSupport #Paralegal #MiamiLawFirms`,
  },
  {
    title:
      "Week 4 (Nov 23): Florida Payer Credentialing Scorecard (Medicare PECOS, AHCA & Commercial)",
    dueAt: "2026-11-23T10:00:00-05:00",
    imageUrl:
      "https://medicalbillingmb.com/raster/social/style2-week4-credentialing-scorecard.jpg",
    text: `FLORIDA PAYER CREDENTIALING SCORECARD:\n\n• DIY Enrollment: 90–120 day cash-flow freeze | Lapsed CAQH ProView holds | Missing ERA/EFT linkage\n• MBMB Enrollment: Fast-track Medicare PECOS (FCSO), Florida Medicaid (AHCA/MMA) & Commercial setup | Quarterly CAQH re-attestations managed\n\nAdding a physician, NP, or PA—or launching a new South Florida clinic? Start billing cleanly from your very first patient.\n\n🔗 https://medicalbillingmb.com/services/credentialing?utm_source=buffer&utm_medium=social&utm_campaign=weekly_style2_w4\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#ProviderCredentialing #CAQH #FloridaMedicaid #MedicarePECOS #ClinicOwners #MiamiMedicine`,
  },
  {
    title:
      "Week 5 (Nov 30): Transparent Collection Tiers Scorecard (5.6%–10% | $0 Setup Fee)",
    dueAt: "2026-11-30T10:00:00-05:00",
    imageUrl:
      "https://medicalbillingmb.com/raster/social/style2-week5-transparent-pricing.jpg",
    text: `TRANSPARENT COLLECTION TIERS ($0 SETUP FEE):\n\n• $50,000+ / mo Volume → 5.6% Rate\n• $40,000–$50,000 / mo → 6.5% Rate\n• $20,000–$40,000 / mo → 7.5% Rate\n• New & Launching Clinics (<$20k/mo) → 10.0% Rate\n\nWe plug directly into eClinicalWorks, Athenahealth, Tebra/Kareo, Epic, AdvancedMD, NextGen, DrChrono, and 25+ EHRs with zero migration cost. Bilingual coordination in Miami Beach (English & Español).\n\nBook your complimentary 20-Claim Audit:\n🔗 https://medicalbillingmb.com/consultation?utm_source=buffer&utm_medium=social&utm_campaign=weekly_style2_w5\n📞 (786) 643-2099 | ✉️ Jasmel@medicalbillingmb.com\n\n#MedicalBillingMiamiBeach #MBMB #TransparentPricing #SouthFloridaHealthcare #DoctorLife #MiamiBeach`,
  },
];

async function bufferMCP(method, params = {}) {
  const res = await fetch("https://mcp.buffer.com/mcp", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${BUFFER_API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return res.json();
}

async function bufferGraphQL(query, variables = {}) {
  const res = await fetch("https://api.buffer.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${BUFFER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });
  return res.json();
}

async function createBufferPost({
  channelId,
  service,
  text,
  imageUrl,
  saveToDraft = false,
  mode = "addToQueue",
  dueAt = null,
  ctaUrl = null,
}) {
  const normalizedService = String(service || "").toLowerCase();
  const input = {
    channelId,
    text,
    assets: [{ image: { url: imageUrl } }],
    mode,
    schedulingType: "automatic",
    needsApproval: false,
    saveToDraft,
    ...(dueAt && mode === "customScheduled" ? { dueAt } : {}),
    ...(normalizedService === "instagram"
      ? {
          metadata: {
            instagram: {
              type: "post",
              shouldShareToFeed: true,
            },
          },
        }
      : (normalizedService === "google" ||
            normalizedService === "googlebusiness") &&
          ctaUrl
        ? {
            metadata: {
              google: {
                type: "whats_new",
                detailsWhatsNew: {
                  button: "learn_more",
                  link: ctaUrl,
                },
              },
            },
          }
        : {}),
  };

  const mutation = `
    mutation CreatePost($input: CreatePostInput!) {
      createPost(input: $input) {
        __typename
        ... on PostActionSuccess {
          post {
            id
            status
            dueAt
            channelId
          }
        }
        ... on InvalidInputError { message }
        ... on LimitReachedError { message }
        ... on RestProxyError { message }
        ... on UnauthorizedError { message }
        ... on UnexpectedError { message }
        ... on NotFoundError { message }
      }
    }
  `;

  return bufferGraphQL(mutation, { input });
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args.includes("--distinct-5")
    ? "distinct-5"
    : args.includes("--weekly-style2")
      ? "weekly-style2"
      : args.includes("--queue")
        ? "queue"
        : args.includes("--wave2")
          ? "wave2"
          : args.includes("--wave3")
            ? "wave3"
            : args.includes("--retry-failed")
              ? "retry-failed"
              : args.includes("--draft")
                ? "draft"
                : "status";

  const accData = await bufferGraphQL(
    "query { account { email organizations { id name } } }",
  );
  const orgId =
    accData?.data?.account?.organizations?.[0]?.id || FALLBACK_ORG_ID;

  const statusData = await bufferGraphQL(
    `query($orgId: OrganizationId!) {
      channels(input: { organizationId: $orgId }) {
        id
        name
        displayName
        service
        type
        isQueuePaused
        isDisconnected
      }
      posts(input: { organizationId: $orgId }, first: 40) {
        edges {
          node {
            id
            status
            dueAt
            sentAt
            channelId
            text
          }
        }
      }
    }`,
    { orgId },
  );

  const channels = statusData?.data?.channels || [];
  console.log(
    `\n=== Connected Buffer Channels (Org: ${orgId} | ${accData?.data?.account?.email || "unknown"}) ===`,
  );
  for (const ch of channels) {
    console.log(
      `- [${ch.service.toUpperCase()}] ${ch.displayName} (ID: ${ch.id}, Disconnected: ${ch.isDisconnected}, Queue Paused: ${ch.isQueuePaused})`,
    );
  }

  const posts = statusData?.data?.posts?.edges?.map((e) => e.node) || [];
  console.log(
    `\n=== All Recent & Scheduled Buffer Posts (${posts.length}) ===`,
  );
  for (const p of posts) {
    const firstLine = (p.text || "").split("\n")[0];
    const chLabel =
      p.channelId === CHANNELS.instagram
        ? "IG (@medicalbillingmiami)"
        : "LI (Medical Billing MB)";
    console.log(
      `- [${p.status.toUpperCase()}] ${chLabel} | ID: ${p.id} | Due/Sent: ${p.sentAt || p.dueAt || "Draft"} | "${firstLine}"`,
    );
  }

  if (mode === "status") return;

  if (mode === "distinct-5") {
    const linkedinOnly = args.includes("--linkedin-only");
    const activeChannels = channels.filter((c) => {
      if (c.isDisconnected) return false;
      if (linkedinOnly) return c.service.toLowerCase().includes("linkedin");
      return true;
    });
    console.log(
      `\n=== Queueing 5 Platform-Native MBMB Styles Across ${activeChannels.length} Active Buffer Channels (linkedinOnly=${linkedinOnly}) ===`,
    );
    if (activeChannels.length === 0) {
      console.log(
        "No matching active Buffer channels found. If using --linkedin-only, connect LinkedIn in Buffer first.",
      );
      return;
    }
    for (const item of DISTINCT_5_STYLES) {
      for (const ch of activeChannels) {
        const rawSvc = ch.service.toLowerCase();
        const key = rawSvc.includes("google")
          ? "gbp"
          : rawSvc.includes("linkedin")
            ? "linkedin"
            : rawSvc.includes("facebook")
              ? "facebook"
              : "instagram";
        const text = item.textByPlatform[key];
        const ctaUrl = item.ctaUrls[key];
        if (!text) continue;
        const isPastOrNow =
          item.schedule === "now" ||
          new Date(item.dueAt).getTime() <= Date.now();
        const res = await createBufferPost({
          channelId: ch.id,
          service: rawSvc,
          text,
          imageUrl: item.imageUrl,
          saveToDraft: args.includes("--draft"),
          mode: isPastOrNow ? "shareNow" : "customScheduled",
          dueAt: isPastOrNow ? null : item.dueAt,
          ctaUrl,
        });
        const payload = res?.data?.createPost;
        if (payload?.__typename === "PostActionSuccess") {
          console.log(
            `  SUCCESS [${key.toUpperCase()}] ${item.title} -> Post ID: ${payload.post.id} (${payload.post.status}, dueAt: ${payload.post.dueAt || "now"})`,
          );
        } else {
          console.log(
            `  WARN [${key.toUpperCase()}] ${item.title} ->`,
            JSON.stringify(res),
          );
        }
      }
    }
    return;
  }

  if (mode === "weekly-style2") {
    const scheduledPosts = posts.filter((p) => p.status === "scheduled");
    console.log(
      `\n=== Clearing ${scheduledPosts.length} Previously Scheduled Daily Posts via Buffer MCP (delete_post) ===`,
    );
    for (const oldPost of scheduledPosts) {
      const delRes = await bufferMCP("tools/call", {
        name: "delete_post",
        arguments: { postId: oldPost.id },
      });
      const delText = delRes?.result?.content?.[0]?.text || "";
      console.log(
        `  DELETED Old Scheduled Post ${oldPost.id} (${oldPost.dueAt}) -> ${delText.slice(0, 80)}`,
      );
    }

    console.log(
      `\n=== Scheduling 5 Weekly "Style 2" Executive Scorecard Posts (Once a Week: IG, LinkedIn & Google Business) ===`,
    );
    const activeChannels = channels.filter((c) => !c.isDisconnected);
    for (const item of WEEKLY_STYLE2_POSTS) {
      for (const ch of activeChannels) {
        const service = ch.service.toLowerCase();
        const channelId = ch.id;
        // Skip Week 1 if dueAt is already in the past
        if (new Date(item.dueAt).getTime() <= Date.now()) {
          // For newly added Google Business channel, publish Week 1 immediately (shareNow)
          if (service === "google" || service === "googlebusiness") {
            const nowRes = await bufferMCP("tools/call", {
              name: "create_post",
              arguments: {
                channelId,
                schedulingType: "automatic",
                mode: "shareNow",
                text: item.text,
                assets: [
                  {
                    image: { url: item.imageUrl, thumbnailUrl: item.imageUrl },
                  },
                ],
                metadata: {
                  google: {
                    type: "whats_new",
                    detailsWhatsNew: {
                      button: "learn_more",
                      link: "https://medicalbillingmb.com/for-providers?utm_source=buffer&utm_medium=google_business&utm_campaign=weekly_style2_w1",
                    },
                  },
                },
              },
            });
            console.log(
              `  PUBLISHED NOW [GOOGLE BUSINESS] ${item.title} ->`,
              JSON.stringify(nowRes?.result?.content?.[0]?.text || nowRes),
            );
          }
          continue;
        }

        const linkMatch = item.text.match(
          /https:\/\/medicalbillingmb\.com[^\s]+/,
        );
        const ctaLink = linkMatch
          ? linkMatch[0]
          : "https://medicalbillingmb.com/consultation";

        const createRes = await bufferMCP("tools/call", {
          name: "create_post",
          arguments: {
            channelId,
            schedulingType: "automatic",
            mode: "customScheduled",
            dueAt: item.dueAt,
            text: item.text,
            assets: [
              { image: { url: item.imageUrl, thumbnailUrl: item.imageUrl } },
            ],
            ...(service === "instagram"
              ? {
                  metadata: {
                    instagram: {
                      type: "post",
                      shouldShareToFeed: true,
                    },
                  },
                }
              : service === "google" || service === "googlebusiness"
                ? {
                    metadata: {
                      google: {
                        type: "whats_new",
                        detailsWhatsNew: {
                          button: "learn_more",
                          link: ctaLink,
                        },
                      },
                    },
                  }
                : {}),
          },
        });
        const contentText = createRes?.result?.content?.[0]?.text || "";
        if (!createRes?.result?.isError && contentText.startsWith("{")) {
          const created = JSON.parse(contentText);
          console.log(
            `  SCHEDULED [${service.toUpperCase()}] ${item.title} -> Post ID: ${created.id} | Due: ${created.dueAt} | Image: ${item.imageUrl}`,
          );
        } else {
          console.log(
            `  WARN [${service.toUpperCase()}] ${item.title} ->`,
            JSON.stringify(createRes),
          );
        }
      }
    }
    return;
  }

  if (mode === "retry-failed") {
    const allDefinedPosts = [
      ...CAMPAIGN_POSTS,
      ...WAVE2_POSTS,
      ...WAVE3_POSTS,
      ...WAVE4_STYLED_POSTS,
    ];
    const erroredPosts = posts.filter(
      (p) => p.status === "error" || p.status === "failed",
    );
    if (erroredPosts.length === 0) {
      console.log("\nNo failed/error posts found in Buffer.");
      return;
    }
    console.log(
      `\n=== Retrying ${erroredPosts.length} Failed Posts in Place via Buffer MCP (edit_post) ===`,
    );
    for (const errPost of erroredPosts) {
      const firstLine = (errPost.text || "").split("\n")[0];
      const matched = allDefinedPosts.find(
        (item) => item.text.split("\n")[0] === firstLine,
      );
      const service =
        errPost.channelId === CHANNELS.instagram ? "instagram" : "linkedin";
      const imageUrl =
        matched?.imageUrl ||
        "https://medicalbillingmb.com/raster/social/style-1-editorial-overlay.jpg";

      const editRes = await bufferMCP("tools/call", {
        name: "edit_post",
        arguments: {
          postId: errPost.id,
          text: errPost.text,
          mode: "addToQueue",
          assets: [{ image: { url: imageUrl, thumbnailUrl: imageUrl } }],
          ...(service === "instagram"
            ? {
                metadata: {
                  instagram: {
                    type: "post",
                    shouldShareToFeed: true,
                  },
                },
              }
            : {}),
        },
      });

      const contentText = editRes?.result?.content?.[0]?.text || "";
      if (!editRes?.result?.isError && contentText.startsWith("{")) {
        const updated = JSON.parse(contentText);
        console.log(
          `  RE-SCHEDULED IN PLACE [${service.toUpperCase()}] "${firstLine}" -> Post ID: ${updated.id} (status: ${updated.status}, dueAt: ${updated.dueAt})`,
        );
      } else {
        console.log(
          `  WARN [${service.toUpperCase()}] "${firstLine}" ->`,
          JSON.stringify(editRes),
        );
      }
    }
    return;
  }

  const saveToDraft = mode === "draft";
  const postsToCreate =
    mode === "wave3"
      ? WAVE3_POSTS
      : mode === "wave2"
        ? WAVE2_POSTS
        : CAMPAIGN_POSTS;
  console.log(
    `\n=== Creating ${postsToCreate.length} Posts Across Instagram & LinkedIn (mode=${mode}) ===`,
  );

  for (const item of postsToCreate) {
    for (const [service, channelId] of Object.entries(CHANNELS)) {
      const res = await createBufferPost({
        channelId,
        service,
        text: item.text,
        imageUrl: item.imageUrl,
        saveToDraft,
      });
      const payload = res?.data?.createPost;
      if (payload?.__typename === "PostActionSuccess") {
        console.log(
          `  SUCCESS [${service.toUpperCase()}] ${item.title} -> Post ID: ${payload.post.id} (status: ${payload.post.status}, dueAt: ${payload.post.dueAt || "draft"})`,
        );
      } else {
        console.log(
          `  WARN [${service.toUpperCase()}] ${item.title} ->`,
          JSON.stringify(res),
        );
      }
    }
  }
}

main().catch(console.error);
