import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "Privacy Policy — Dream Dental",
  description:
    "How Dream Dental and Dream Dental Backup handle clinic data across the hybrid local clinic server, isolated per-clinic cloud database, local X-ray storage, and optional AES-256-GCM Google Drive backups.",
  alternates: {
    canonical: "/privacy",
    languages: {
      en: "/privacy",
      ar: "/ar/privacy",
      "x-default": "/privacy",
    },
  },
  openGraph: {
    title: "Privacy Policy — Dream Dental",
    description:
      "Privacy Policy for Dream Dental and Dream Dental Backup, including hybrid architecture data boundaries, Google Drive OAuth Limited Use disclosures, AES-256-GCM encryption, and patient erasure.",
    url: "https://dreamdental.app/privacy",
    siteName: "Dream Dental",
    type: "website",
  },
};

const EFFECTIVE_DATE = "December 22, 2026";
const LAST_UPDATED_DATE = "December 22, 2026";

const SECTIONS = [
  { id: "roles", title: "1. Hybrid Architecture & Data Roles" },
  { id: "data-map", title: "2. Where Clinic Data Lives" },
  { id: "admin-data", title: "3. Clinic Administrator & Licensing Data" },
  { id: "local-storage", title: "4. Local Server Storage & Secrets" },
  { id: "portal-firebase", title: "5. Backup Portal (Firebase)" },
  { id: "google-drive", title: "6. Google OAuth 2.0 & Drive API" },
  { id: "xray-locality", title: "7. X-Ray & Imaging Locality Guardrail" },
  { id: "limited-use", title: "8. Google API Limited Use Policy" },
  { id: "encryption", title: "9. Encryption, Keys & Access Controls" },
  { id: "retention", title: "10. Retention & Permanent Patient Erasure" },
  { id: "compliance", title: "11. Applicable Law & Compliance Note" },
  { id: "changes-contact", title: "12. Changes & Privacy Contact" },
] as const;

export default function PrivacyPolicyPage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col font-sans">
      <SiteChrome />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-10">
        {/* Page Header */}
        <header className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-[#5F696B]">
            <Link href="/" className="hover:text-[#18252B]">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">Privacy Policy</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-serif text-[#18252B] tracking-tight leading-[1.12]">
            Privacy Policy
          </h1>
          <p className="text-base sm:text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            How <strong>Dream Dental</strong> and <strong>Dream Dental Backup</strong> (&ldquo;Service&rdquo;), operated by <strong>Seif Reda Safin Abdel Aaty</strong> in the Arab Republic of Egypt, handle data across your local clinic server, isolated cloud database, Backup Portal, and optional Google Drive backups.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5F696B] pt-1">
            <span>
              <strong className="text-[#18252B]">Effective:</strong> {EFFECTIVE_DATE}
            </span>
            <span>·</span>
            <span>
              <strong className="text-[#18252B]">Last updated:</strong> {LAST_UPDATED_DATE}
            </span>
            <span>·</span>
            <Link href="/ar/privacy" hrefLang="ar" className="text-[#2F6F6A] font-semibold hover:underline">
              النسخة العربية
            </Link>
          </div>
        </header>

        {/* Key Guarantees Summary */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "Data Controller",
              value: "Your Clinic",
              detail: "Each practice owns and controls its patient, clinical, and financial records.",
            },
            {
              label: "X-Rays & DICOM",
              value: "Local Only",
              detail: "Radiographs, thumbnails, and PDFs never leave your clinic host PC.",
            },
            {
              label: "Cloud Database",
              value: "Isolated / Clinic",
              detail: "Dedicated per-clinic PostgreSQL database over TLS — no shared patient tables.",
            },
            {
              label: "Drive Backups",
              value: "AES-256-GCM",
              detail: "Optional, client-side encrypted, restricted to the drive.file app folder.",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-white border border-[#18252B]/10 rounded-2xl p-5 shadow-sm space-y-1.5"
            >
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#2F6F6A] block">
                {item.label}
              </span>
              <div className="text-lg font-semibold text-[#18252B]">{item.value}</div>
              <p className="text-xs text-[#5F696B] leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </section>

        {/* Quick Navigation */}
        <nav
          aria-label="Table of contents"
          className="bg-white border border-[#18252B]/10 rounded-2xl p-5 sm:p-6 shadow-sm"
        >
          <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#2F6F6A] block mb-3">
            Contents
          </span>
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-sm text-[#5F696B]">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="hover:text-[#2F6F6A] transition-colors">
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* Policy Body */}
        <article className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-10 shadow-sm space-y-10 leading-relaxed text-sm sm:text-base text-[#5F696B]">
          <section id="roles" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              1. Hybrid Architecture &amp; Data Roles
            </h2>
            <p>
              Dream Dental uses a hybrid architecture designed for speed, reliability, and clear data ownership. Each dental clinic runs the Dream Dental application server locally on its main Windows host PC over the clinic LAN (<code className="text-[#18252B]">dreamdental.local</code>) with built-in local HTTPS via Caddy (a unique per-clinic Root CA installed once on LAN browsers via <code className="text-[#18252B]">/cert</code>).
            </p>
            <p>
              The <strong className="text-[#18252B]">clinic acts as the data controller</strong> for all patient records, odontograms, treatment plans, prescriptions, lab orders, invoices, staff payroll records, and radiographs. Dream Dental acts solely as a software provider and, where applicable, a limited technical processor for account licensing and the lightweight Backup Portal control plane.
            </p>
          </section>

          <section id="data-map" className="space-y-4 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              2. Where Clinic Data Lives
            </h2>
            <div className="overflow-x-auto border border-[#18252B]/10 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#ECE9E2]/60 border-b border-[#18252B]/10 text-xs font-mono uppercase tracking-wider text-[#2F6F6A]">
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">What Is Stored</th>
                    <th className="py-3 px-4">Never Stored Here</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#18252B]/8">
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      Clinic Host PC (Local)
                    </td>
                    <td className="py-3.5 px-4">
                      Original X-rays, DICOM, PDFs, thumbnails (<code className="text-xs text-[#18252B]">DreamDentalData/</code>), local encrypted backups, DPAPI-protected keys &amp; OAuth refresh token, Deletion Ledger.
                    </td>
                    <td className="py-3.5 px-4">Other clinics&apos; data.</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      Isolated Cloud Database (TLS)
                    </td>
                    <td className="py-3.5 px-4">
                      Clinic-dedicated PostgreSQL database (55 tables): patients, appointments, dental charts, treatments, lab orders, inventory, billing, commissions, payroll, audit logs, imaging metadata.
                    </td>
                    <td className="py-3.5 px-4">Raw X-ray/DICOM files, thumbnails, or other clinics&apos; records.</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      Backup Portal (Firebase)
                    </td>
                    <td className="py-3.5 px-4">
                      Admin emails &amp; roles, clinic ID, server link metadata, backup schedules, sanitized status metrics, anti-rollback ledger hash, optional Argon2id-wrapped key escrow.
                    </td>
                    <td className="py-3.5 px-4">Patient records, charts, X-rays, backup archives, plaintext keys, OAuth tokens.</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      Clinic Google Drive (Optional)
                    </td>
                    <td className="py-3.5 px-4">
                      AES-256-GCM encrypted DB snapshots (<code className="text-xs text-[#18252B]">db.archive.enc</code>), encrypted manifests, and encrypted zero-PII Deletion Ledger inside <code className="text-xs text-[#18252B]">DreamDental_Backups_&lt;clinicId&gt;</code>.
                    </td>
                    <td className="py-3.5 px-4">X-rays, DICOM, images, PDFs, plaintext DB records, decryption keys.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="admin-data" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              3. Clinic Administrator &amp; Licensing Data
            </h2>
            <p>When a clinic registers or links its server, we collect only the administrative data needed to operate the account and backup control plane:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li><strong className="text-[#18252B]">Portal Credentials:</strong> Email address, password (managed by Firebase Authentication), email verification status, and optional display name.</li>
              <li><strong className="text-[#18252B]">Clinic &amp; Membership Metadata:</strong> Clinic name, unique system identifier (<code>cln_...</code>), role (<code>owner</code> or <code>admin</code>), and handover target email addresses.</li>
              <li><strong className="text-[#18252B]">Server Link &amp; License Metadata:</strong> Server identifier, hashed Windows machine identifier, link timestamp, per-server authentication identifier, and a signed offline license grace cache valid for up to 7 days during internet outages.</li>
            </ul>
          </section>

          <section id="local-storage" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              4. Local Server Storage &amp; Secrets
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li><strong className="text-[#18252B]">Local Backup Generations:</strong> Saved under <code>DreamDentalBackup/generations/</code>, including an encrypted PostgreSQL snapshot (<code>db.archive.enc</code>), a strictly local-only encrypted imaging archive (<code>local-imaging.archive.enc</code>), and encrypted manifests.</li>
              <li><strong className="text-[#18252B]">Keys &amp; Tokens at Rest:</strong> The 256-bit Clinic Backup Master Key (<code>BMK</code>), Google OAuth refresh token, and Portal server-link credentials stay exclusively on the clinic host PC under <code>%APPDATA%\DreamDental\backup-secrets\</code>, protected by <strong>Windows DPAPI</strong> (<code>CurrentUser</code> scope).</li>
              <li><strong className="text-[#18252B]">Independent Deletion Ledger:</strong> Stored separately under <code>%APPDATA%\DreamDental\backup-ledger\</code> and encrypted using <code>HKDF-SHA256</code> + AES-256-GCM. It logs keyed <code>HMAC-SHA256</code> tokens (never plaintext patient names or IDs), erasure scope, legal basis code, purged generation IDs, and a tamper-evident hash chain.</li>
              <li><strong className="text-[#18252B]">Offline Queue:</strong> Browser clients maintain a temporary offline mutation queue so clinics can keep working through brief internet drops and sync automatically on reconnection.</li>
            </ul>
          </section>

          <section id="portal-firebase" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              5. Backup Portal (Firebase Authentication &amp; Firestore)
            </h2>
            <p>
              The Dream Dental Backup Portal uses Firebase Authentication and Cloud Firestore (region <code>me-central1</code>) strictly as a zero-PHI control plane. It stores only administrator identities, clinic membership roles, clinic/server link metadata, backup schedules, sanitized status metrics (generation counts, byte sizes, timestamps, machine error codes), an anti-rollback ledger anchor (entry count, latest chain hash, latest erasure timestamp), display-only Google account hints (email and folder ID — never tokens), and optional zero-knowledge key escrow (<code>wrappedBmk</code> encrypted client-side with Argon2id + AES-256-GCM).
            </p>
            <p className="text-[#18252B] font-medium">
              Firebase never receives or stores patient records, clinical notes, dental charts, X-ray files, imaging thumbnails, database backup archives, plaintext encryption keys, or Google OAuth refresh tokens.
            </p>
          </section>

          <section id="google-drive" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              6. Google OAuth 2.0 &amp; Google Drive API Usage
            </h2>
            <p>
              Google Drive backup sync is completely optional. When enabled on the clinic&apos;s Windows host PC, Dream Dental runs an OAuth 2.0 Authorization Code + PKCE flow directly against a clinic-owned Google account.
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong className="text-[#18252B]"><code>https://www.googleapis.com/auth/drive.file</code>:</strong> Least-privilege scope granting access <em>only</em> to the <code>DreamDental_Backups_&lt;clinicId&gt;</code> folder and encrypted files created by Dream Dental. We cannot read, list, modify, or delete any other file in the clinic&apos;s Google Drive.
              </li>
              <li>
                <strong className="text-[#18252B]"><code>openid</code> and <code>email</code>:</strong> Used solely to display which Google account email is connected.
              </li>
              <li>
                <strong className="text-[#18252B]">Uploaded Payloads:</strong> Only <code>db.archive.enc</code>, <code>cloud-manifest.json.enc</code>, and <code>deletion-ledger.enc</code> are uploaded. Because <code>db.archive.enc</code> snapshots the clinic&apos;s PostgreSQL <code>dental_*</code> tables (excluding session tokens), it may contain encrypted patient demographic, clinical, financial, and imaging metadata records — encrypted locally with AES-256-GCM before leaving the clinic PC.
              </li>
            </ul>
          </section>

          <section id="xray-locality" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              7. X-Ray &amp; Imaging Locality Guardrail
            </h2>
            <p>
              <strong className="text-[#18252B]">Original X-ray files, thumbnails, annotations, and image derivatives never leave the clinic&apos;s host PC.</strong> A structural allowlist and pre-upload guardrail block DICOM (<code>.dcm</code>), JPEG, PNG, TIFF, WebP, and PDF files, as well as <code>DreamDentalData/</code> and <code>local-imaging.archive.enc</code>, from ever being uploaded to Google Drive or Firebase.
            </p>
          </section>

          <section id="limited-use" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              8. Google API Services User Data Policy (Limited Use)
            </h2>
            <p>
              Dream Dental&apos;s use and transfer of information received from Google APIs adheres strictly to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#2F6F6A] underline hover:text-[#214F4B]"
              >
                Google API Services User Data Policy
              </a>
              , including the <strong>Limited Use</strong> requirements:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Google user data is used exclusively to provide and maintain backup, verification, erasure-purge, and restoration features explicitly requested by the clinic administrator.</li>
              <li>We never sell Google user data, never use it for advertising, and never use it to train generalized AI or machine-learning models.</li>
              <li>We do not transfer or disclose Google user data to third parties except to store/manage encrypted backups within the clinic&apos;s own Google Drive or as required by applicable law.</li>
              <li>No human reviews clinic Drive contents: refresh tokens remain on the clinic host PC and backups are encrypted client-side before upload.</li>
            </ul>
          </section>

          <section id="encryption" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              9. Encryption, Keys &amp; Access Controls
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li><strong className="text-[#18252B]">Backup Encryption:</strong> Each backup artifact is encrypted locally with <strong>AES-256-GCM</strong> using a unique random 256-bit Data Encryption Key (DEK), random 96-bit IV, and Authenticated Additional Data (AAD) binding the artifact to the clinic and generation ID. DEKs are wrapped with the clinic&apos;s 256-bit Master Key (<code>BMK</code>).</li>
              <li><strong className="text-[#18252B]">Key Separation:</strong> Keys are never uploaded with Drive backup archives. They are stored locally via Windows DPAPI, exportable as an offline Recovery Kit (<code>DDRK-...</code>), and optionally wrapped with Argon2id if the administrator configures a recovery passphrase.</li>
              <li><strong className="text-[#18252B]">Application Security:</strong> Within the clinic app, passwords are hashed with Argon2/Bcrypt, sessions use <code>HttpOnly</code> cookies, SQL queries are parameterized, access is enforced server-side via 5 default roles and 23 permissions, and sensitive actions are written to an immutable, timestamped audit log.</li>
            </ul>
          </section>

          <section id="retention" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              10. Retention Policy &amp; Permanent Patient Erasure
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li><strong className="text-[#18252B]">Five-Generation Retention:</strong> By default, Dream Dental keeps up to <strong>5</strong> backup generations locally and up to <strong>5</strong> encrypted database generations in Google Drive. After a new generation is verified, the oldest generation beyond 5 is permanently deleted (bypassing Google Drive Trash).</li>
              <li><strong className="text-[#18252B]">Permanent Patient Erasure:</strong> When an authorized clinic administrator executes a permanent erasure (after verifying eligibility under medical-record and tax retention rules), Dream Dental deletes eligible records and local files, scrubs audit-log PII, records an opaque <code>HMAC-SHA256</code> tombstone in the Deletion Ledger, permanently purges affected local and Drive backup generations, and creates a clean verified replacement backup. During any future restore, the Deletion Ledger is applied before cutover so erased patients cannot reappear.</li>
            </ul>
          </section>

          <section id="compliance" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              11. Applicable Law &amp; Compliance Note
            </h2>
            <p>
              Dream Dental is operated from the <strong className="text-[#18252B]">Arab Republic of Egypt</strong>. Clinics operating in Egypt may be subject to the <strong>Egyptian Personal Data Protection Law No. 151 of 2020</strong> and applicable medical-record retention laws, while clinics in other MENA jurisdictions remain responsible for their local regulatory obligations.
            </p>
            <p>
              To be transparent: Dream Dental does <strong>not</strong> claim formal HIPAA or SOC 2 certification. We recommend enabling Windows BitLocker disk encryption on the clinic host PC, separating clinic Wi-Fi from guest networks, and periodically verifying backup status and offline Recovery Kits.
            </p>
          </section>

          <section id="changes-contact" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              12. Changes to This Policy &amp; Privacy Contact
            </h2>
            <p>
              We may update this Privacy Policy from time to time to reflect technical, legal, or operational changes. Material updates will be posted at{" "}
              <span className="font-mono text-xs text-[#18252B]">https://dreamdental.app/privacy</span>{" "}
              with an updated &ldquo;Last updated&rdquo; date.
            </p>
            <div className="bg-[#F6F4EF] border border-[#18252B]/10 rounded-xl p-5 text-sm text-[#18252B] space-y-1">
              <p><strong>Operator:</strong> Seif Reda Safin Abdel Aaty (Cairo, Egypt)</p>
              <p>
                <strong>Privacy &amp; Support:</strong>{" "}
                <a href="mailto:hello@dreamdental.app" className="text-[#2F6F6A] underline hover:text-[#214F4B]">
                  hello@dreamdental.app
                </a>{" "}
                ·{" "}
                <a href="mailto:seif.safina27@gmail.com" className="text-[#2F6F6A] underline hover:text-[#214F4B]">
                  seif.safina27@gmail.com
                </a>
              </p>
              <p className="text-xs text-[#5F696B] pt-1">
                See also our{" "}
                <Link href="/terms" className="text-[#2F6F6A] underline">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link href="/security" className="text-[#2F6F6A] underline">
                  Security Overview
                </Link>
                .
              </p>
            </div>
          </section>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
