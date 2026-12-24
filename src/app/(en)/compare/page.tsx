import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";
import { WhyDreamDentalSection } from "@/components/sections/why-dream-dental";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title:
    "Why Dream Dental — Hybrid vs. Cloud-Only & Desktop Dental Software",
  description:
    "Compare Dream Dental against cloud-only multi-tenant dental SaaS and legacy desktop-only clinic software. See why Egypt & MENA clinics choose a hybrid local server + isolated cloud DB + local X-rays + AES-256-GCM Google Drive backups.",
  alternates: {
    canonical: "/compare",
    languages: {
      en: "/compare",
      ar: "/ar/compare",
      "x-default": "/compare",
    },
  },
  openGraph: {
    title:
      "Why Dream Dental — Hybrid vs. Cloud-Only & Desktop Dental Software",
    description:
      "Side-by-side comparison of Dream Dental's hybrid architecture, 3-system odontogram, clinic-owned encrypted Drive backups, and bilingual EN/AR RTL interface.",
    url: `${SITE_URL}/compare`,
    siteName: "Dream Dental",
    type: "article",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        {
          "@type": "ListItem",
          position: 2,
          name: "Compare",
          item: `${SITE_URL}/compare`,
        },
      ],
    },
    {
      "@type": "Article",
      headline:
        "Dream Dental vs. Cloud-Only SaaS vs. Legacy Desktop Dental Software",
      description:
        "Factual comparison of architectural isolation, X-ray locality, odontogram standards, encrypted clinic-owned backups, Arabic RTL support, and clinic operations.",
      url: `${SITE_URL}/compare`,
      dateModified: "2026-12-21",
      inLanguage: "en",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default function ComparePage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteChrome />

      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 pt-14 sm:pt-20 pb-4 space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono text-[#5F696B]">
            <Link href="/" className="hover:text-[#18252B]">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">Compare</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif tracking-tight leading-[1.08] text-[#18252B] max-w-4xl">
            What makes Dream Dental different from other dental clinic software.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            Dream Dental is built specifically for Egypt and MENA practices that want fast local clinic performance without sacrificing isolated cloud persistence, data ownership, bilingual Arabic RTL workflows, or full clinical-to-payroll integration.
          </p>
        </div>

        <WhyDreamDentalSection locale="en" />

        <section className="max-w-5xl mx-auto px-4 sm:px-8 py-16 sm:py-20 space-y-6">
          <h2 className="text-2xl sm:text-4xl font-serif text-[#18252B]">
            When clinics typically switch to Dream Dental
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-2.5">
              <h3 className="text-lg font-semibold text-[#18252B]">
                Outgrowing cloud-only SaaS
              </h3>
              <p className="text-sm text-[#5F696B] leading-relaxed">
                Cloud-only tools put heavy X-rays and every chairside click behind internet latency, mix clinics into shared database tables, and rarely give clinics independent client-side encrypted Google Drive backups or full Arabic RTL support.
              </p>
            </div>
            <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-2.5">
              <h3 className="text-lg font-semibold text-[#18252B]">
                Outgrowing legacy desktop-only apps
              </h3>
              <p className="text-sm text-[#5F696B] leading-relaxed">
                Older desktop apps trap records on one reception PC, lack clean browser access for tablets and phones across operatories, skip multi-system tooth charting, and leave backups to unencrypted manual USB copies.
              </p>
            </div>
          </div>

          <div className="mt-8 bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl font-serif">
                Want a side-by-side demo for your clinic?
              </h2>
              <p className="text-sm text-[#C2CBCD] leading-relaxed">
                We offer custom hybrid clinic licensing. Contact our Cairo team for a walkthrough and tailored pricing.
              </p>
            </div>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Contact for Pricing &amp; Demo →
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
