import "./globals.css";
import Image from "next/image";
import Link from "next/link";
import Subscribe from "@UTILS/subscribe";
import UnifiedReceptionist from "./components/UnifiedReceptionist";
import LeadMagnetPopup from "./components/lead-magnet-popup";
import MarketingAndAnalyticsScripts from "./components/MarketingAndAnalyticsScripts";
import { BUSINESS_FACTS } from "./config/business-facts";

const social = [
  {
    href: BUSINESS_FACTS.socialAndDirectories.whatsapp,
    icon: "whatsapp",
    label: "MBMB on WhatsApp"
  },
  {
    href: BUSINESS_FACTS.socialAndDirectories.instagram,
    icon: "instagram",
    label: "MBMB on Instagram"
  },
  {
    href: BUSINESS_FACTS.socialAndDirectories.linkedInCompany,
    icon: "linkedin",
    label: "MBMB on LinkedIn"
  },
  {
    href: BUSINESS_FACTS.socialAndDirectories.facebookPage,
    icon: "facebook",
    label: "MBMB on Facebook"
  },
  {
    href: BUSINESS_FACTS.socialAndDirectories.youtubeChannel,
    icon: "youtube",
    label: "MBMB on YouTube"
  },
  {
    href: BUSINESS_FACTS.socialAndDirectories.googleBusinessProfile,
    icon: "google",
    label: "MBMB on Google Maps"
  }
];

export const metadata = {
  metadataBase: new URL('https://medicalbillingmb.com'),
  title: {
    default: 'Medical Billing Miami Beach | MBMB - Medical Coding, RCM & Legal Bill Organization',
    template: '%s | Medical Billing Miami Beach - MBMB'
  },
  description: 'Medical billing, AAPC-certified coding, credentialing, and administrative medical bill organization in Miami Beach & South Florida. Human coding expertise paired with AI pre-submission double-check. Call (786) 643-2099.',
  keywords: 'Medical Billing Miami, Medical Billing Miami Beach, Medical Coding Florida, Healthcare Revenue Cycle Management, Credentialing Services Miami, Medical Bill Organization for Attorneys, Medical Billing Chronology Law Firms, MBMB, AAPC Certified Coders, Medical Billing Company Florida, Florida Medicaid Billing, Telehealth Billing Florida',
  generator: 'Next.js',
  applicationName: 'MBMB',
  creator: 'Medical Billing Miami Beach',
  publisher: 'Medical Billing Miami Beach',
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || 'lLGRWorpYURsmgMRVOz-K2CP1IMNhWPu1y-xb_RueEU',
    other: process.env.NEXT_PUBLIC_FB_DOMAIN_VERIFICATION
      ? { 'facebook-domain-verification': [process.env.NEXT_PUBLIC_FB_DOMAIN_VERIFICATION] }
      : undefined,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  alternates: {
    canonical: 'https://medicalbillingmb.com',
  },
  openGraph: {
    title: 'Medical Billing Miami Beach | MBMB - Medical Coding, RCM & Legal Bill Support',
    description: 'Medical billing, coding, credentialing for healthcare providers, plus administrative medical bill organization for legal teams in Miami & South Florida.',
    url: 'https://medicalbillingmb.com',
    siteName: 'Medical Billing Miami Beach (MBMB)',
    images: [
      {
        url: 'https://medicalbillingmb.com/mbmb-white.png',
        width: 1200,
        height: 630,
        alt: 'Medical Billing Miami Beach - MBMB Logo'
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Medical Billing Miami Beach | MBMB',
    description: 'Medical billing, AAPC-certified coding, credentialing, and administrative bill organization in Miami Beach, Florida.',
    images: ['https://medicalbillingmb.com/mbmb-white.png'],
  },
  manifest: '/manifest.json',
  icons: {
    icon: '/mbmb-white.png',
    shortcut: '/mbmb-white.png',
    apple: '/mbmb-white.png'
  },
};

export default function RootLayout({ children }) {
  const sameAsLinks = [
    BUSINESS_FACTS.socialAndDirectories.instagram,
    BUSINESS_FACTS.socialAndDirectories.whatsapp,
    BUSINESS_FACTS.socialAndDirectories.facebookPage,
    BUSINESS_FACTS.socialAndDirectories.linkedInCompany,
    BUSINESS_FACTS.socialAndDirectories.youtubeChannel,
    BUSINESS_FACTS.socialAndDirectories.googleBusinessProfile,
    'https://www.aidynamic.pro',
    'https://hotelrateintel.com',
  ].filter(Boolean);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['MedicalBusiness', 'LocalBusiness', 'Organization'],
        '@id': 'https://medicalbillingmb.com/#organization',
        name: 'Medical Billing Miami Beach (MBMB)',
        alternateName: 'MBMB',
        image: 'https://medicalbillingmb.com/mbmb-white.png',
        description: 'Medical billing, AAPC-certified coding, credentialing, and administrative medical bill organization in Miami Beach and South Florida. Human coding expertise paired with AI pre-submission verification.',
        url: 'https://medicalbillingmb.com',
        telephone: '+1-786-643-2099',
        email: 'Jasmel@medicalbillingmb.com',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Miami Beach',
          addressLocality: 'Miami Beach',
          addressRegion: 'FL',
          postalCode: '33139',
          addressCountry: 'US'
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: '25.7907',
          longitude: '-80.1300'
        },
        openingHoursSpecification: [
          {
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
            opens: '09:00',
            closes: '18:00',
            timeZone: 'America/New_York'
          }
        ],
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: 'Medical Billing & Administrative Support Services',
          itemListElement: [
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Revenue Cycle Management for Healthcare Providers', url: 'https://medicalbillingmb.com/for-providers', description: 'End-to-end medical billing, claim scrubbing, ERA posting, and AR follow-up (5.6%–10% of collections)', areaServed: 'Florida' } },
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'AAPC-Certified Medical Coding + AI Double-Check', url: 'https://medicalbillingmb.com/services/medical-coding', description: 'ICD-10-CM, CPT, and HCPCS coding by certified specialists with AI pre-submission verification', areaServed: 'Florida' } },
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Provider Credentialing & Enrollment', url: 'https://medicalbillingmb.com/services/credentialing', description: 'CAQH ProView, Medicare PECOS, Florida Medicaid, and commercial payer enrollment', areaServed: 'South Florida' } },
            { '@type': 'Offer', itemOffered: { '@type': 'Service', name: 'Administrative Medical Bill Organization for Law Firms', url: 'https://medicalbillingmb.com/for-attorneys', description: 'Source-linked medical billing chronologies, CPT/ICD-10/HCPCS plain-English explanations, and charge-to-balance reconciliation for legal teams', areaServed: 'Florida' } }
          ]
        },
        sameAs: sameAsLinks,
        parentOrganization: {
          '@type': 'Organization',
          name: 'AI Dynamic Pro',
          url: 'https://www.aidynamic.pro',
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: BUSINESS_FACTS.googleReviews.ratingValue,
          reviewCount: String(BUSINESS_FACTS.googleReviews.reviewCount),
          bestRating: '5',
          worstRating: '1',
        },
        priceRange: '5.6% - 10% of collections',
        currenciesAccepted: 'USD',
        paymentAccepted: 'Credit Card, ACH Transfer, Check',
        knowsAbout: [
          'Medical billing services',
          'AAPC-certified medical coding',
          'Healthcare credentialing',
          'Revenue cycle management',
          'Denial management and appeals',
          'Administrative medical bill organization and chronology for law firms',
          'Florida Medicaid and Medicare billing'
        ],
        serviceArea: {
          '@type': 'GeoCircle',
          geoMidpoint: {
            '@type': 'GeoCoordinates',
            latitude: '25.7907',
            longitude: '-80.1300'
          },
          geoRadius: '80000'
        }
      },
      {
        '@type': 'WebSite',
        name: 'Medical Billing Miami Beach (MBMB)',
        url: 'https://medicalbillingmb.com',
        publisher: { '@id': 'https://medicalbillingmb.com/#organization' }
      }
    ]
  };

  return (
    <html lang="en">
      <head>
        <link rel="help" type="text/plain" href="/llms.txt" title="MBMB LLM & AI Search Knowledge Index" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Montserrat:wght@600;700;800;900&family=Open+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased text-slate-900 bg-white overflow-x-hidden">
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${process.env.NEXT_PUBLIC_GTM_ID || 'GTM-TC3963TB'}`}
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
        {/* Global Structured Data JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        {/* Privacy-Safe Analytics & Meta/Google Scripts (Section 8) */}
        <MarketingAndAnalyticsScripts />

        {/* Sticky Clinical Brand Header (Two-Line Layout) */}
        <header
          className="sticky top-0 z-40 bg-[#0a1628]/95 backdrop-blur-md border-b border-white/10 text-white shadow-lg"
          itemScope
          itemType="https://schema.org/WPHeader"
        >
          {/* LINE 1: MBMB Brand Mark + Single-Row Navigation + Direct Phone */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex justify-between items-center gap-4">
            {/* Left: MBMB Only */}
            <Link href="/" className="flex items-center gap-2.5 group shrink-0" itemScope itemType="https://schema.org/Organization">
              <div className="w-9 h-9 border-2 border-r-0 border-[#00A8E8] flex items-center justify-center px-1 transition-transform group-hover:scale-105">
                <span className="font-serif font-bold text-white text-xs tracking-tighter leading-none">MB<br/>MB</span>
              </div>
              <span className="text-white font-extrabold text-lg sm:text-xl tracking-wider whitespace-nowrap" itemProp="alternateName">
                MBMB
              </span>
            </Link>

            {/* Center: Primary Desktop Navigation (Never Wraps) */}
            <nav className="hidden lg:flex items-center gap-4 xl:gap-6 text-sm font-medium text-slate-200 whitespace-nowrap" aria-label="Main Navigation">
              <Link href="/" className="hover:text-[#00A8E8] transition-colors whitespace-nowrap">Home</Link>
              <Link href="/for-providers" className="hover:text-white transition-colors text-[#00A8E8] font-semibold whitespace-nowrap">For Providers</Link>
              <Link href="/for-attorneys" className="hover:text-white transition-colors text-[#00A8E8] font-semibold whitespace-nowrap">For Attorneys</Link>
              <Link href="/services" className="hover:text-[#00A8E8] transition-colors whitespace-nowrap">Services</Link>
              <Link href="/how-we-work" className="hover:text-[#00A8E8] transition-colors whitespace-nowrap">How We Work</Link>
              <Link href="/blog" className="hover:text-[#00A8E8] transition-colors whitespace-nowrap">Insights</Link>
              <Link href="/about" className="hover:text-[#00A8E8] transition-colors whitespace-nowrap">About</Link>
              <Link href="/contact" className="hover:text-[#00A8E8] transition-colors whitespace-nowrap">Contact</Link>
            </nav>

            {/* Right: Direct Phone & Mobile Menu Toggle (Request Consultation moved to Line 2) */}
            <div className="flex items-center gap-3 shrink-0" itemScope itemType="https://schema.org/ContactPoint">
              <a
                href="tel:+17866432099"
                className="text-white hover:text-[#00A8E8] font-bold text-xs sm:text-sm transition flex items-center gap-1.5 whitespace-nowrap"
                itemProp="telephone"
                content="+1-786-643-2099"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span>(786) 643-2099</span>
              </a>

              {/* Accessible Mobile / Tablet Menu */}
              <details className="relative lg:hidden">
                <summary
                  className="list-none cursor-pointer p-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-white"
                  aria-label="Toggle navigation menu"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </summary>
                <nav
                  aria-label="Mobile Navigation"
                  className="absolute right-0 mt-3 w-64 rounded-2xl bg-[#0a1628] border border-white/15 shadow-2xl p-4 flex flex-col gap-2.5 text-sm font-medium text-slate-100 z-50"
                >
                  <Link href="/" className="px-3 py-2 rounded-lg hover:bg-white/10">Home</Link>
                  <Link href="/for-providers" className="px-3 py-2 rounded-lg hover:bg-white/10">For Providers</Link>
                  <Link href="/for-attorneys" className="px-3 py-2 rounded-lg hover:bg-white/10 text-[#00A8E8] font-semibold">For Attorneys</Link>
                  <Link href="/services" className="px-3 py-2 rounded-lg hover:bg-white/10">Services</Link>
                  <Link href="/specialties" className="px-3 py-2 rounded-lg hover:bg-white/10">Specialties</Link>
                  <Link href="/locations" className="px-3 py-2 rounded-lg hover:bg-white/10">South FL Areas</Link>
                  <Link href="/ehr" className="px-3 py-2 rounded-lg hover:bg-white/10">EHR Systems</Link>
                  <Link href="/how-we-work" className="px-3 py-2 rounded-lg hover:bg-white/10">How We Work</Link>
                  <Link href="/about" className="px-3 py-2 rounded-lg hover:bg-white/10">About</Link>
                  <Link href="/blog" className="px-3 py-2 rounded-lg hover:bg-white/10">Insights &amp; Guides</Link>
                  <Link href="/client-portal" className="px-3 py-2 rounded-lg hover:bg-white/10 text-emerald-300 font-semibold">Client Portal</Link>
                  <Link href="/contact" className="px-3 py-2 rounded-lg hover:bg-white/10">Contact</Link>
                  <div className="pt-2 border-t border-white/10">
                    <a href="tel:+17866432099" className="block px-3 py-2 text-[#00A8E8] font-bold">
                      📞 (786) 643-2099
                    </a>
                  </div>
                </nav>
              </details>
            </div>
          </div>

          {/* LINE 2: Full Name "Medical Billing Miami Beach" + "Request Consultation" CTA */}
          <div className="bg-[#060d18]/90 border-t border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex justify-between items-center gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0">
                <Link href="/" className="text-white font-bold text-sm sm:text-base tracking-tight hover:text-[#00A8E8] transition-colors truncate" itemProp="name">
                  Medical Billing Miami Beach
                </Link>
                <span className="hidden md:inline text-white/25">|</span>
                <span className="text-[#00A8E8] text-xs font-medium hidden md:inline truncate">
                  Human Expertise + AI Verification · RCM &amp; Legal Bill Support
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <Link
                  href="/client-portal"
                  className="hidden sm:inline-flex items-center gap-1.5 border border-white/20 bg-white/5 hover:bg-white/10 text-slate-100 font-semibold text-xs px-3 py-1.5 rounded-lg transition-all whitespace-nowrap"
                >
                  <span>🔒</span>
                  <span>Client Portal</span>
                </Link>
                <Link
                  href="/consultation"
                  className="bg-gradient-to-r from-[#0066CC] to-[#00A8E8] hover:opacity-95 text-white font-bold text-xs sm:text-sm px-4 py-1.5 rounded-lg shadow-md shadow-[#0066CC]/30 transition-all whitespace-nowrap shrink-0"
                >
                  Request Consultation
                </Link>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="min-h-screen" itemScope itemType="https://schema.org/MainContentOfPage">
          {children}
        </main>

        {/* Footer */}
        <footer className="bg-[#060d18] text-white w-full pt-16 pb-10 border-t border-white/10" itemScope itemType="https://schema.org/WPFooter">
          {/* Trust Badges Bar */}
          <div className="w-full border-b border-white/10 pb-8 mb-10">
            <div className="max-w-7xl mx-auto px-4 flex flex-wrap justify-center items-center gap-6 md:gap-10">
              <a
                href={BUSINESS_FACTS.googleReviews.shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-white font-semibold bg-white/5 hover:bg-white/10 border border-amber-400/35 px-3.5 py-1.5 rounded-full transition"
              >
                <span className="text-amber-400 tracking-tight" aria-hidden="true">★★★★★</span>
                <span>{BUSINESS_FACTS.googleReviews.ratingValue} on Google ({BUSINESS_FACTS.googleReviews.reviewCount} Reviews)</span>
              </a>
              <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
                <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
                <span>HIPAA-Aligned Workflows</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
                <svg className="w-5 h-5 text-[#00A8E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
                <span>U.S. AAPC-Certified Coding Specialists</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
                <svg className="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"/></svg>
                <span>Human Review + AI Double-Check</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
                <svg className="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                <span>Signed BAA Available for Practices</span>
              </div>
            </div>
          </div>

          <div className="w-11/12 max-w-7xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-12">
              {/* Logo and Description */}
              <div className="flex flex-col items-center md:items-start">
                <Image src="/mbmb-white.png" alt="Medical Billing Miami Beach (MBMB) Logo" width={160} height={115} className="mb-4" />
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#00A8E8]/30 bg-[#00A8E8]/10 mb-4">
                  <span className="text-[#00A8E8] text-xs font-semibold tracking-wide">Human Expertise + AI Verification</span>
                </div>
                <p className="text-slate-300 text-sm text-center md:text-left leading-relaxed">
                  Miami Beach client coordination paired with our experienced U.S. AAPC-certified medical billing fulfillment partner—serving healthcare providers and legal teams across Florida.
                </p>
              </div>

              {/* Pathways & Services */}
              <div>
                <h3 className="text-[#00A8E8] font-bold mb-4 text-base">Solutions &amp; Services</h3>
                <ul className="space-y-2.5 text-sm">
                  <li><Link href="/for-providers" className="text-slate-300 hover:text-[#00A8E8] transition-colors font-semibold">For Healthcare Providers</Link></li>
                  <li><Link href="/for-attorneys" className="text-slate-300 hover:text-[#00A8E8] transition-colors font-semibold">For Attorneys &amp; Legal Teams</Link></li>
                  <li><Link href="/how-we-work" className="text-slate-300 hover:text-[#00A8E8] transition-colors">How We Work</Link></li>
                  <li><Link href="/about" className="text-slate-300 hover:text-[#00A8E8] transition-colors">About MBMB</Link></li>
                  <li><Link href="/services/medical-coding" className="text-slate-300 hover:text-[#00A8E8] transition-colors">ICD-10 &amp; CPT Medical Coding</Link></li>
                  <li><Link href="/services/credentialing" className="text-slate-300 hover:text-[#00A8E8] transition-colors">Provider Credentialing (CAQH)</Link></li>
                  <li><Link href="/services/revenue-cycle-management" className="text-slate-300 hover:text-[#00A8E8] transition-colors">Revenue Cycle Management (RCM)</Link></li>
                  <li><Link href="/specialties" className="text-slate-300 hover:text-[#00A8E8] transition-colors">Medical Specialties (18+)</Link></li>
                  <li><Link href="/locations" className="text-slate-300 hover:text-[#00A8E8] transition-colors">South Florida Service Areas</Link></li>
                  <li><Link href="/ehr" className="text-slate-300 hover:text-[#00A8E8] transition-colors">EHR Billing Compatibility</Link></li>
                  <li><Link href="/client-portal" className="text-slate-300 hover:text-[#00A8E8] transition-colors">Client Portal &amp; Secure Transfer</Link></li>
                  <li><Link href="/blog" className="text-slate-300 hover:text-[#00A8E8] transition-colors">Florida Billing Guides</Link></li>
                </ul>
              </div>

              {/* Local NAP & Contact Info */}
              <div itemScope itemType="https://schema.org/LocalBusiness">
                <meta itemProp="name" content="Medical Billing Miami Beach (MBMB)" />
                <h3 className="text-[#00A8E8] font-bold mb-4 text-base">Miami Beach Office (NAP)</h3>
                <div className="text-slate-300 text-sm space-y-2.5">
                  <div>
                    📞 <a href="tel:+17866432099" className="hover:text-[#00A8E8] font-bold text-white transition-colors" itemProp="telephone" content="+1-786-643-2099">(786) 643-2099</a>
                  </div>
                  <div>
                    📧 <a href="mailto:Jasmel@medicalbillingmb.com" className="hover:text-[#00A8E8] transition-colors" itemProp="email">Jasmel@medicalbillingmb.com</a>
                  </div>
                  <div itemProp="address" itemScope itemType="https://schema.org/PostalAddress">
                    📍 <span itemProp="addressLocality">Miami Beach</span>, <span itemProp="addressRegion">FL</span> <span itemProp="postalCode">33139</span>
                    <span className="block text-xs text-slate-400 mt-1">Serving Miami-Dade, Coral Gables, Brickell, Doral, Hialeah &amp; Broward</span>
                  </div>
                  <div>🕐 <span itemProp="openingHours" content="Mo-Fr 09:00-18:00">Mon–Fri: 9:00 AM – 6:00 PM EST</span></div>
                  <div>
                    ⭐ <a href={BUSINESS_FACTS.googleReviews.reviewUrl} target="_blank" rel="noopener noreferrer" className="text-amber-300 hover:text-white font-semibold transition-colors">Rated {BUSINESS_FACTS.googleReviews.ratingValue} ★ on Google · Leave a Review →</a>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap gap-3 text-xs text-slate-400">
                  <Link href="/privacy-policy" className="hover:text-white">Privacy Policy</Link>
                  <span>·</span>
                  <Link href="/terms-of-use" className="hover:text-white">Terms of Use</Link>
                  <span>·</span>
                  <Link href="/contact" className="hover:text-white">Contact</Link>
                </div>
              </div>

              {/* Newsletter Signup */}
              <div>
                <h3 className="text-[#00A8E8] font-bold mb-4 text-base">Florida Compliance Alerts</h3>
                <Subscribe />
                <div className="mt-6">
                  <div className="flex flex-wrap gap-3">
                    {social.map((x, i) => (
                      <a key={i} href={x.href} target="_blank" rel="noopener noreferrer" aria-label={x.label} className="hover:-translate-y-1 transition-transform">
                        <div className="bg-slate-800 p-2.5 rounded-full hover:bg-[#0066CC] transition-colors flex items-center justify-center w-10 h-10">
                          {x.icon === 'facebook' ? (
                            <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                            </svg>
                          ) : x.icon === 'youtube' ? (
                            <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                            </svg>
                          ) : x.icon === 'google' ? (
                            <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 6.5 12 6.5s2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
                            </svg>
                          ) : (
                            <Image src={`/svg/${x.icon}.svg`} width={20} height={20} alt={x.label} />
                          )}
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Subtle Cross-Brand Venture Network */}
            <div className="border-t border-white/10 pt-6 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="text-slate-300 font-semibold">Ecosystem Network:</span>
                <a href="https://www.aidynamic.pro/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="text-[#00A8E8] hover:text-white transition-colors">AI Dynamics</a>
                <span>·</span>
                <a href="https://hotelrateintel.com/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">HotelRateIntel</a>
                <span>·</span>
                <a href="https://305business.llc/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">305 Business</a>
                <span>·</span>
                <a href="https://www.cedexx.net/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">CEDEXX</a>
                <span>·</span>
                <a href="https://buildingapp.us/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">Building Innovation AI</a>
                <span>·</span>
                <a href="https://www.innovativemedicalwellness.com/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">Innovative Medical Wellness</a>
                <span>·</span>
                <a href="https://jasmiamimethod.fit/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">JAS Miami Method</a>
                <span>·</span>
                <a href="https://pocketscribe.online/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">PocketScribe</a>
                <span>·</span>
                <a href="https://aimedicalscriber.com/?utm_source=mbmb&utm_medium=footer" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">AI Medical Scriber</a>
              </div>
              <a
                href={BUSINESS_FACTS.googleReviews.reviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-300 hover:text-white font-semibold transition-colors whitespace-nowrap"
              >
                ★ Share a 30-Second Google Review →
              </a>
            </div>

            {/* Bottom Bar */}
            <div className="border-t border-white/10 pt-6 text-center text-slate-400 text-sm flex flex-col sm:flex-row justify-between items-center gap-4">
              <p>© 2026 Medical Billing Miami Beach (MBMB). All rights reserved.</p>
              <p className="text-xs text-slate-400">HIPAA-Aligned Workflows · U.S. AAPC-Certified Fulfillment · Please do not send PHI via public web forms</p>
            </div>
          </div>
        </footer>

        {/* Global Floating Multilingual Receptionist ("Jass — MBMB Receptionist") */}
        <UnifiedReceptionist />
        {/* Engaged-Reader Florida Billing & Telehealth Compliance Checklist */}
        <LeadMagnetPopup />
      </body>
    </html>
  );
}
