import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title: "Security, RBAC & Encrypted Google Drive Backups | Dream Dental",
  description:
    "How Dream Dental protects dental clinic records with database-per-clinic isolation, 5 roles and 23 server-enforced permissions, immutable audit logs, local X-ray controls, and client-side AES-256-GCM Google Drive backups.",
  alternates: {
    canonical: "/security",
    languages: {
      en: "/security",
      ar: "/ar/security",
      "x-default": "/security",
    },
  },
  openGraph: {
    title: "Security, RBAC & Encrypted Google Drive Backups | Dream Dental",
    description:
      "5 roles, 23 server-enforced permissions, database-per-clinic isolation, immutable audit logs, and optional AES-256-GCM Google Drive backups.",
    url: `${SITE_URL}/security`,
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
          name: "Security",
          item: `${SITE_URL}/security`,
        },
      ],
    },
    {
      "@type": "TechArticle",
      headline:
        "Dream Dental Security, RBAC Matrix, and AES-256-GCM Google Drive Backups",
      description:
        "Verified security controls, 5-role / 23-permission access matrix, encrypted backup architecture, and honest clinic hardening recommendations.",
      url: `${SITE_URL}/security`,
      dateModified: "2026-12-21",
      inLanguage: "en",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

const rbacRows = [
  { perm: "View / Edit Patients", admin: "✓", dentist: "✓", assistant: "✓", reception: "✓", manager: "✓" },
  { perm: "Delete Patients", admin: "✓", dentist: "—", assistant: "—", reception: "—", manager: "—" },
  { perm: "View / Edit Appointments", admin: "✓", dentist: "✓", assistant: "✓", reception: "✓", manager: "✓" },
  { perm: "Delete Appointments", admin: "✓", dentist: "—", assistant: "—", reception: "—", manager: "—" },
  { perm: "Dental Charting", admin: "✓", dentist: "✓", assistant: "✓", reception: "—", manager: "—" },
  { perm: "View Treatment Plans & Procedures", admin: "✓", dentist: "✓", assistant: "✓", reception: "—", manager: "—" },
  { perm: "Edit Treatment Plans & Procedures", admin: "✓", dentist: "✓", assistant: "—", reception: "—", manager: "—" },
  { perm: "View X-Rays", admin: "✓", dentist: "✓", assistant: "✓", reception: "—", manager: "✓" },
  { perm: "Upload & Manage X-Rays", admin: "✓", dentist: "✓", assistant: "✓", reception: "—", manager: "—" },
  { perm: "View Lab Orders", admin: "✓", dentist: "✓", assistant: "✓", reception: "✓", manager: "✓" },
  { perm: "Manage Lab Orders", admin: "✓", dentist: "✓", assistant: "✓", reception: "—", manager: "✓" },
  { perm: "View Inventory", admin: "✓", dentist: "✓", assistant: "✓", reception: "✓", manager: "✓" },
  { perm: "Edit Inventory", admin: "✓", dentist: "—", assistant: "—", reception: "—", manager: "✓" },
  { perm: "View / Edit Financial & Billing", admin: "✓", dentist: "—", assistant: "—", reception: "✓", manager: "✓" },
  { perm: "View Reports", admin: "✓", dentist: "✓", assistant: "—", reception: "—", manager: "✓" },
  { perm: "Clinic Settings", admin: "✓", dentist: "—", assistant: "—", reception: "—", manager: "✓" },
  { perm: "View Audit Logs & Manage Users", admin: "✓", dentist: "—", assistant: "—", reception: "—", manager: "—" },
];

export default function SecurityPage() {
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
            <span className="text-[#2F6F6A] font-semibold">Security</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif tracking-tight leading-[1.08] text-[#18252B]">
            Security, permissions, and encrypted backups.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            Dream Dental isolates every clinic into its own cloud database, enforces 5 built-in roles and 23 server-side permissions, records immutable audit logs, keeps radiographs on your clinic&apos;s local disk, and supports optional client-side AES-256-GCM backups to your clinic&apos;s own Google Drive.
          </p>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-7 space-y-2.5">
            <span className="text-xs font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
              Authentication &amp; Sessions
            </span>
            <h2 className="text-xl font-semibold text-[#18252B]">
              Protected clinic accounts
            </h2>
            <p className="text-sm text-[#5F696B] leading-relaxed">
              Passwords are hashed with Argon2 / Bcrypt with unique salts. Inactive staff accounts are immediately invalidated, session cookies are marked HttpOnly, and parameterized SQL queries prevent injection attacks.
            </p>
          </div>
          <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-7 space-y-2.5">
            <span className="text-xs font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
              Encrypted Google Drive Backups
            </span>
            <h2 className="text-xl font-semibold text-[#18252B]">
              Least-privilege &amp; client-side encryption
            </h2>
            <p className="text-sm text-[#5F696B] leading-relaxed">
              Optional backups use OAuth 2.0 + PKCE with the restricted <span className="font-mono text-xs text-[#18252B]">drive.file</span> scope, encrypting archives client-side with AES-256-GCM before upload. Includes a tamper-evident HKDF-SHA256 deletion ledger and optional Argon2id passphrase key escrow.
            </p>
          </div>
          <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-7 space-y-2.5">
            <span className="text-xs font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
              Local Radiograph Controls
            </span>
            <h2 className="text-xl font-semibold text-[#18252B]">
              Sandboxed X-ray delivery
            </h2>
            <p className="text-sm text-[#5F696B] leading-relaxed">
              Radiographs stay inside <span className="font-mono text-xs text-[#18252B]">DreamDentalData/</span> with extension whitelisting (<span className="font-mono text-xs">.jpg, .jpeg, .png, .webp, .dcm, .pdf</span>), 50 MB upload cap, path-traversal checks, and authenticated API streaming.
            </p>
          </div>
          <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-7 space-y-2.5">
            <span className="text-xs font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
              Immutable Audit Logs
            </span>
            <h2 className="text-xl font-semibold text-[#18252B]">
              Accountable clinical history
            </h2>
            <p className="text-sm text-[#5F696B] leading-relaxed">
              Clinical charting edits, patient deletions, appointment updates, X-ray actions, and financial transactions write timestamped audit events with actor attribution, entity IDs, before/after payloads, and client IP.
            </p>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            Role-based access matrix (5 roles, 23 permissions)
          </h2>
          <div className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-mono uppercase tracking-wider text-[#2F6F6A]">
                  <th className="py-3 px-4">Capability Group</th>
                  <th className="py-3 px-3 text-center">Admin</th>
                  <th className="py-3 px-3 text-center">Dentist</th>
                  <th className="py-3 px-3 text-center">Assistant</th>
                  <th className="py-3 px-3 text-center">Reception</th>
                  <th className="py-3 px-3 text-center">Manager</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
                {rbacRows.map((row) => (
                  <tr key={row.perm}>
                    <td className="py-2.5 px-4 font-medium text-[#18252B]">
                      {row.perm}
                    </td>
                    <td className="py-2.5 px-3 text-center text-[#2F6F6A] font-semibold">{row.admin}</td>
                    <td className="py-2.5 px-3 text-center text-[#2F6F6A] font-semibold">{row.dentist}</td>
                    <td className="py-2.5 px-3 text-center text-[#2F6F6A] font-semibold">{row.assistant}</td>
                    <td className="py-2.5 px-3 text-center text-[#2F6F6A] font-semibold">{row.reception}</td>
                    <td className="py-2.5 px-3 text-center text-[#2F6F6A] font-semibold">{row.manager}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#5F696B]">
            Permissions are enforced server-side on API routes (returning HTTP 401/403 on unauthorized requests), not only hidden in the UI.
          </p>
        </section>

        <section className="bg-white border border-[#18252B]/12 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="text-2xl font-serif text-[#18252B]">
            Honest deployment recommendations
          </h2>
          <p className="text-sm text-[#5F696B] leading-relaxed">
            Dream Dental includes bundled automatic LAN HTTPS via Caddy (unique per-clinic local Root CA, HTTP→HTTPS redirect on port 80→443, and a one-time <span className="font-mono text-xs text-[#18252B]">/cert</span> QR setup page for clinic tablets and phones). Dream Dental does not claim HIPAA or SOC 2 certification. For best clinic security, we recommend:
          </p>
          <ul className="list-disc pl-5 text-sm text-[#5F696B] space-y-2 leading-relaxed">
            <li>
              Enable <strong className="text-[#18252B]">Windows BitLocker</strong> full-disk encryption on the main host PC to protect local X-ray files against physical theft.
            </li>
            <li>
              Run clinic computers and tablets on a <strong className="text-[#18252B]">dedicated WPA3 clinic Wi-Fi / VLAN</strong> separate from patient guest Wi-Fi.
            </li>
            <li>
              Complete the one-time <strong className="text-[#18252B]">/cert trust step</strong> on each clinic tablet, phone, or secondary PC, and verify encrypted Google Drive backups regularly.
            </li>
          </ul>
          <p className="text-xs text-[#5F696B]">
            Full legal &amp; Google Drive OAuth Limited Use disclosures are published in our{" "}
            <Link href="/privacy" className="text-[#2F6F6A] underline underline-offset-4">
              Privacy Policy
            </Link>
            .
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
