import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title: "FAQ — Dream Dental Clinic Management Software",
  description:
    "Answers to common questions about Dream Dental in Egypt and MENA: hybrid local server + cloud database, offline behavior, pricing, Arabic RTL support, FDI/Universal/Palmer charting, X-rays, lab orders, commissions, and Google Drive backups.",
  alternates: {
    canonical: "/faq",
    languages: {
      en: "/faq",
      ar: "/ar/faq",
      "x-default": "/faq",
    },
  },
  openGraph: {
    title: "FAQ — Dream Dental Clinic Management Software",
    description:
      "Clear answers about deployment, hybrid architecture, dental charting, security, Arabic RTL, and custom clinic pricing.",
    url: `${SITE_URL}/faq`,
    siteName: "Dream Dental",
    type: "website",
  },
};

const faqs = [
  {
    q: "What is Dream Dental and who is it built for?",
    a: "Dream Dental is an all-in-one dental clinic management system and electronic dental record (EDR) built in Cairo, Egypt for private dental practices, polyclinics, and oral surgery centers across Egypt and the MENA region.",
  },
  {
    q: "How does Dream Dental run — local server or cloud?",
    a: "It uses a hybrid model. The application server runs locally on your clinic's main Windows PC (accessible to desktops, tablets, and phones over clinic Wi-Fi at dreamdental.local), while structured clinical and financial data lives in an isolated per-clinic cloud database over TLS. Patient X-rays remain locally on the clinic PC.",
  },
  {
    q: "How much does Dream Dental cost?",
    a: "Dream Dental uses a custom hybrid clinic license based on your practice setup. Contact us at hello@dreamdental.app or visit /contact for pricing and a live demo.",
  },
  {
    q: "Does Dream Dental support Arabic and right-to-left (RTL) layouts?",
    a: "Yes. Dream Dental ships with full bilingual English and Arabic localization (1,064 synchronized translation keys) and instant RTL layout mirroring using IBM Plex Sans Arabic. Anatomical dental chart orientation remains medically accurate in both languages.",
  },
  {
    q: "What happens if the clinic internet disconnects briefly?",
    a: "Mutating actions in the browser queue locally and replay automatically when connectivity returns. In addition, the Windows hardware-bound license includes a 7-day signed offline grace cache. Full database reads and cross-session syncing require an active connection to the cloud database.",
  },
  {
    q: "Which hardware and devices do I need?",
    a: "One main Windows PC acts as the clinic host server. Reception desks, operatories, laptops, tablets, and smartphones on the same clinic Wi-Fi connect through any modern web browser using dreamdental.local or a QR code — no separate mobile app install is required.",
  },
  {
    q: "Which tooth numbering systems does the dental chart support?",
    a: "All three major global standards: FDI World Dental (ISO 3950: 11–48 permanent / 51–85 primary), Universal Numbering (ADA: 1–32 / A–T), and Palmer Quadrant Notation (TR/TL/BL/BR 1–8 / A–E). You can switch systems chairside in one click.",
  },
  {
    q: "How many tooth surfaces and conditions are supported?",
    a: "The odontogram tracks 5 anatomical surfaces (Mesial, Distal, Occlusal/Incisal, Buccal/Labial, and Lingual/Palatal, including compound codes like MOD) and includes 12 default clinical condition states: Healthy, Caries/Cavity, Filled/Restoration, Crown, Root Canal, Missing, Extraction Planned, Implant, Bridge, Fracture, Watch/Monitor, and Deciduous/Primary.",
  },
  {
    q: "Are patient X-rays uploaded to the cloud?",
    a: "By default, no. Radiographs, intraoral photos, DICOM scans (.dcm), and diagnostic PDFs (up to 50 MB per upload) are stored locally on the clinic host PC under DreamDentalData/ and served only through authenticated API routes.",
  },
  {
    q: "How do backups work?",
    a: "Dream Dental supports optional encrypted backups directly to your clinic's own Google Drive account using OAuth 2.0 + PKCE with the least-privilege drive.file scope. Backup archives are encrypted client-side with AES-256-GCM and tracked by a tamper-evident deletion ledger.",
  },
  {
    q: "Does Dream Dental track dental lab orders and consumables inventory?",
    a: "Yes. Lab orders track crowns, bridges, dentures, and aligners across draft, sent, in-progress, received, and delivered stages while separating external lab cost from patient fee. Inventory tracks stock levels, low-stock thresholds, and procedure material checks.",
  },
  {
    q: "How are doctor commissions, bundle discounts, and payroll handled?",
    a: "Dream Dental supports procedure bundles with fixed or percentage discounts, itemized invoices with pending/partial/paid/cancelled states, split payments (cash, card, transfer, insurance, check), procedure-specific doctor commission overrides with default fallback rates, staff clock-in/out attendance, and monthly payroll sheets.",
  },
  {
    q: "How many staff roles and permissions are included?",
    a: "5 built-in roles (Administrator, Dentist, Dental Assistant, Receptionist, and Office Manager) with 23 granular permissions enforced server-side on API routes, plus custom roles and immutable timestamped audit logs.",
  },
  {
    q: "Is each clinic's data separated from other clinics?",
    a: "Yes. Dream Dental uses a database-per-clinic isolation model — there are no shared multi-tenant patient tables mixing data between clinics.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "FAQ", item: `${SITE_URL}/faq` },
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ],
};

export default function FaqPage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteChrome />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-12">
        <header className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono text-[#5F696B]">
            <Link href="/" className="hover:text-[#18252B]">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">FAQ</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif tracking-tight leading-[1.08] text-[#18252B]">
            Frequently asked questions.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-2xl">
            Direct answers on how Dream Dental runs, handles clinic data across Egypt and MENA, charts teeth, manages billing, and licenses practices.
          </p>
        </header>

        <section className="divide-y divide-[#18252B]/10 bg-white border border-[#18252B]/10 rounded-2xl shadow-sm px-6 sm:px-8">
          {faqs.map((item) => (
            <div key={item.q} className="py-6 space-y-2">
              <h2 className="text-lg font-semibold text-[#18252B]">{item.q}</h2>
              <p className="text-sm sm:text-base text-[#5F696B] leading-relaxed">
                {item.a}
              </p>
            </div>
          ))}
        </section>

        <section className="bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl font-serif">Have another question?</h2>
            <p className="text-sm text-[#C2CBCD] leading-relaxed">
              Reach out directly for clinic onboarding, hardware checks, or custom hybrid pricing.
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Contact Us →
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
