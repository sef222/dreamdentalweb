import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title: "Hybrid Architecture — Local Clinic Server + Cloud DB | Dream Dental",
  description:
    "How Dream Dental combines a local Windows clinic host server (dreamdental.local) with an isolated per-clinic cloud database over TLS, local X-ray storage, and encrypted Google Drive backups.",
  alternates: {
    canonical: "/architecture",
    languages: {
      en: "/architecture",
      ar: "/ar/architecture",
      "x-default": "/architecture",
    },
  },
  openGraph: {
    title: "Hybrid Architecture — Local Clinic Server + Cloud DB | Dream Dental",
    description:
      "Local clinic server over LAN paired with an isolated cloud database, local X-ray files, and optional AES-256-GCM Google Drive backups.",
    url: `${SITE_URL}/architecture`,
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
          name: "Architecture",
          item: `${SITE_URL}/architecture`,
        },
      ],
    },
    {
      "@type": "TechArticle",
      headline:
        "Dream Dental Hybrid Architecture: Local Clinic Server + Isolated Cloud Database",
      description:
        "Technical overview of how Dream Dental runs locally on a clinic Windows host PC over LAN while storing structured records in an isolated per-clinic cloud database and keeping X-rays local.",
      url: `${SITE_URL}/architecture`,
      dateModified: "2026-12-21",
      inLanguage: "en",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

const layerRows = [
  {
    component: "Local Clinic Host Server",
    location: "Clinic's main Windows PC",
    details:
      "Runs a lightweight local web server supervised by a Windows desktop launcher with Win32 Job Objects (clean start/stop and port management). Listens on port 4000 with an internal port 80 proxy.",
  },
  {
    component: "LAN Client Devices",
    location: "Clinic Wi-Fi / LAN (desktop, tablet, phone)",
    details:
      "Any modern browser connects via dreamdental.local (mDNS on UDP 5353), the host's LAN IP, or QR code pairing — no separate mobile app installation required.",
  },
  {
    component: "Structured Clinic Database",
    location: "Isolated per-clinic cloud database (TLS)",
    details:
      "Stores patient demographics, medical histories, dental charts, appointments, treatment plans, lab orders, inventory, invoices, payments, commissions, payroll, and audit logs across 55 relational tables with database-per-clinic isolation.",
  },
  {
    component: "Radiographs & X-Ray Files",
    location: "Local clinic disk (DreamDentalData/)",
    details:
      "Stores .jpg, .jpeg, .png, .webp, .dcm (DICOM), and .pdf files up to 50 MB per upload directly on the clinic host PC behind authenticated API routes with path-traversal protection.",
  },
  {
    component: "Encrypted Backups",
    location: "Clinic's own Google Drive (optional)",
    details:
      "Uses Google OAuth 2.0 + PKCE with least-privilege drive.file scope. Archives are encrypted client-side with AES-256-GCM before upload, paired with a tamper-evident deletion ledger.",
  },
  {
    component: "Offline Resilience",
    location: "Browser queue + Windows host cache",
    details:
      "Client mutations queue locally in the browser and replay upon reconnection. Node-locked hardware licensing includes a 7-day signed offline grace cache.",
  },
];

export default function ArchitecturePage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteChrome />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-14">
        <header className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono text-[#5F696B]">
            <Link href="/" className="hover:text-[#18252B]">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">Architecture</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif tracking-tight leading-[1.08] text-[#18252B]">
            Hybrid architecture: local clinic server, isolated cloud database.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            Dream Dental runs its application server locally on your clinic&apos;s main Windows PC for fast chairside access over clinic Wi-Fi, while storing structured clinical and financial data in an isolated per-clinic cloud database over TLS. Patient X-rays remain locally on your clinic&apos;s storage.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            Where every component runs and lives
          </h2>
          <div className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-mono uppercase tracking-wider text-[#2F6F6A]">
                  <th className="py-3.5 px-5">Component</th>
                  <th className="py-3.5 px-5">Where It Runs / Lives</th>
                  <th className="py-3.5 px-5">Clinic Benefit &amp; Technical Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18252B]/8">
                {layerRows.map((row) => (
                  <tr key={row.component}>
                    <td className="py-4 px-5 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      {row.component}
                    </td>
                    <td className="py-4 px-5 text-[#2F6F6A] font-medium align-top">
                      {row.location}
                    </td>
                    <td className="py-4 px-5 text-[#5F696B] leading-relaxed">
                      {row.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-3">
            <span className="text-xs font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
              Database-per-Clinic Isolation
            </span>
            <h2 className="text-xl font-semibold text-[#18252B]">
              No shared patient tables
            </h2>
            <p className="text-sm text-[#5F696B] leading-relaxed">
              Unlike shared multi-tenant SaaS apps that mix clinics inside one database table, each Dream Dental clinic connects to its own isolated cloud database with 55 structured relational tables and 100 REST API endpoints.
            </p>
          </div>

          <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-3">
            <span className="text-xs font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
              Built for Egypt &amp; MENA Clinics
            </span>
            <h2 className="text-xl font-semibold text-[#18252B]">
              Practical LAN &amp; bandwidth footprint
            </h2>
            <p className="text-sm text-[#5F696B] leading-relaxed">
              Heavy radiographs stay on your clinic&apos;s local disk instead of saturating clinic internet bandwidth. Receptionists, dentists, and assistants open the system instantly from laptops or tablets on clinic Wi-Fi — in English or Arabic (RTL).
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            Network ports &amp; device requirements
          </h2>
          <div className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-mono uppercase tracking-wider text-[#2F6F6A]">
                  <th className="py-3 px-5">Port / Protocol</th>
                  <th className="py-3 px-5">Service</th>
                  <th className="py-3 px-5">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
                <tr>
                  <td className="py-3.5 px-5 font-mono text-[#18252B]">4000 / TCP</td>
                  <td className="py-3.5 px-5 font-medium text-[#18252B]">Application Server</td>
                  <td className="py-3.5 px-5">Primary local web UI and REST API server</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-mono text-[#18252B]">80 / TCP</td>
                  <td className="py-3.5 px-5 font-medium text-[#18252B]">Internal Proxy</td>
                  <td className="py-3.5 px-5">Clean port forwarding for LAN devices (no port number needed)</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-mono text-[#18252B]">5353 / UDP</td>
                  <td className="py-3.5 px-5 font-medium text-[#18252B]">mDNS Responder</td>
                  <td className="py-3.5 px-5">Broadcasts dreamdental.local across the clinic network</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-5 font-mono text-[#18252B]">5432 / 443 TLS</td>
                  <td className="py-3.5 px-5 font-medium text-[#18252B]">Cloud Database</td>
                  <td className="py-3.5 px-5">Encrypted outbound connection to the clinic&apos;s isolated cloud database</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-serif">
              See the hybrid setup in action
            </h2>
            <p className="text-sm text-[#C2CBCD] leading-relaxed">
              Dream Dental uses a custom hybrid clinic license. Contact our Cairo team for a live walkthrough and pricing tailored to your clinic.
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Contact for Pricing &amp; Demo →
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
