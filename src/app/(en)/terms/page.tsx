import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "Terms of Service — Dream Dental",
  description:
    "Terms of Service for Dream Dental and Dream Dental Backup, covering licensing, acceptable use, administrator responsibilities, Google Drive authorization, encryption keys, X-ray locality, and liability.",
  alternates: {
    canonical: "/terms",
    languages: {
      en: "/terms",
      ar: "/ar/terms",
      "x-default": "/terms",
    },
  },
  openGraph: {
    title: "Terms of Service — Dream Dental",
    description:
      "Terms of Service for Dream Dental and Dream Dental Backup.",
    url: "https://dreamdental.app/terms",
    siteName: "Dream Dental",
    type: "website",
  },
};

const EFFECTIVE_DATE = "December 22, 2026";
const LAST_UPDATED_DATE = "December 22, 2026";

const SECTIONS = [
  { id: "scope", title: "1. Service Scope & License" },
  { id: "acceptable-use", title: "2. Acceptable Use" },
  { id: "admin-resp", title: "3. Clinic Administrator Responsibilities" },
  { id: "security-creds", title: "4. Account & Host PC Security" },
  { id: "google-drive", title: "5. Google Drive Authorization" },
  { id: "keys", title: "6. Encryption & Recovery Keys" },
  { id: "backups", title: "7. Backup Availability & X-Ray Locality" },
  { id: "restore", title: "8. Restoration Risks & Erasure" },
  { id: "third-party", title: "9. Third-Party Dependencies" },
  { id: "termination", title: "10. Suspension & Termination" },
  { id: "liability", title: "11. Disclaimers & Liability" },
  { id: "governing-law", title: "12. Governing Law & Contact" },
] as const;

export default function TermsOfServicePage() {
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
            <span className="text-[#2F6F6A] font-semibold">Terms of Service</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-serif text-[#18252B] tracking-tight leading-[1.12]">
            Terms of Service
          </h1>
          <p className="text-base sm:text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            These Terms govern your use of <strong>Dream Dental</strong> and <strong>Dream Dental Backup</strong> (&ldquo;Service&rdquo;), provided by <strong>Seif Reda Safin Abdel Aaty</strong> in the Arab Republic of Egypt. By installing the clinic server, creating a portal account, or enabling backups, you accept these Terms on behalf of your practice.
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
            <Link href="/ar/terms" hrefLang="ar" className="text-[#2F6F6A] font-semibold hover:underline">
              النسخة العربية
            </Link>
          </div>
        </header>

        {/* Key Highlights */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "Ownership",
              value: "You Own Your Data",
              detail: "Patient, clinical, financial, and imaging records always belong to your clinic.",
            },
            {
              label: "Recovery Keys",
              value: "Keep Offline Copy",
              detail: "Lost host PC + lost Recovery Kit/passphrase means backups cannot be decrypted.",
            },
            {
              label: "X-Ray Backups",
              value: "Clinic Responsibility",
              detail: "Original X-rays stay local and are never uploaded to Google Drive.",
            },
            {
              label: "Offline Grace",
              value: "Up to 7 Days",
              detail: "Signed local license cache keeps clinic operations running during outages.",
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

        {/* Terms Body */}
        <article className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-10 shadow-sm space-y-10 leading-relaxed text-sm sm:text-base text-[#5F696B]">
          <section id="scope" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              1. Service Scope &amp; License
            </h2>
            <p>
              Subject to these Terms and any applicable custom hybrid license agreement, Dream Dental grants your clinic a non-exclusive, non-transferable license to run the Dream Dental local clinic server on your authorized Windows host PC, access it over your clinic LAN (<code className="text-[#18252B]">dreamdental.local</code>), connect to your isolated per-clinic cloud database, and use the Dream Dental Backup Portal.
            </p>
            <p>
              All software code, branding, and documentation remain the intellectual property of Dream Dental. All patient records, charts, invoices, lab orders, and radiographs entered by your clinic remain exclusively your property.
            </p>
          </section>

          <section id="acceptable-use" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              2. Acceptable Use
            </h2>
            <p>
              You may use the Service solely for legitimate dental clinic operations, backup, verification, disaster recovery, and authorized data-erasure workflows. You must not attempt to access another clinic&apos;s data or database, bypass authentication, licensing, or Firestore security rules, probe or disrupt infrastructure, reverse-engineer license protections, or upload unlawful or non-clinic content.
            </p>
          </section>

          <section id="admin-resp" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              3. Clinic Administrator Responsibilities
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>Grant Portal <code>owner</code>/<code>admin</code> access and local Dream Dental <code>Administrator</code> permissions only to authorized personnel.</li>
              <li>Assign appropriate staff roles across the 5 built-in roles (23 permissions) and review audit logs as part of normal clinic oversight.</li>
              <li>Maintain secondary administrator access or execute timely handover when staff leave or change roles.</li>
              <li>Before executing permanent patient erasure, independently verify legal eligibility under applicable medical-record, tax, and data-protection laws.</li>
            </ul>
          </section>

          <section id="security-creds" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              4. Account &amp; Host PC Security
            </h2>
            <p>
              You are responsible for safeguarding your Portal login credentials, the Windows user account on your clinic&apos;s main host PC (which protects local DPAPI-encrypted secrets and the local Caddy Root CA), your clinic Wi-Fi network, and your clinic Google account credentials. We strongly recommend enabling Windows BitLocker disk encryption on the host PC. Notify{" "}
              <a href="mailto:hello@dreamdental.app" className="text-[#2F6F6A] underline">
                hello@dreamdental.app
              </a>{" "}
              or{" "}
              <a href="mailto:seif.safina27@gmail.com" className="text-[#2F6F6A] underline">
                seif.safina27@gmail.com
              </a>{" "}
              promptly if you suspect unauthorized access.
            </p>
          </section>

          <section id="google-drive" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              5. Google Drive Connection &amp; Authorization
            </h2>
            <p>
              Google Drive integration is optional and must use a <strong className="text-[#18252B]">clinic-owned Google account</strong> rather than an employee&apos;s personal account. Your clinic is responsible for its Google Drive storage quota, account security, and compliance with Google&apos;s terms. Revoking OAuth access or losing access to the clinic Google account halts cloud backup uploads and cloud restorations until reconnected.
            </p>
          </section>

          <section id="keys" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              6. Encryption &amp; Recovery-Key Responsibilities
            </h2>
            <p>
              Dream Dental uses client-side AES-256-GCM encryption and does <strong className="text-[#18252B]">not</strong> possess plaintext copies of your Clinic Backup Master Key (<code>BMK</code>) or optional recovery passphrase.
            </p>
            <div className="bg-[#F6F4EF] border border-[#D9795B]/40 rounded-xl p-4 text-[#18252B] text-sm">
              <strong>Important:</strong> If you lose your clinic host PC and also lose both your offline Recovery Kit (<code>DDRK-...</code>) and your optional Recovery Passphrase, encrypted backups cannot be decrypted by Dream Dental or any third party.
            </div>
          </section>

          <section id="backups" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              7. Backup Availability, Retention &amp; X-Ray Locality
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>Dream Dental does not guarantee uninterrupted backups or that encryption or backups make data loss impossible.</li>
              <li>Local backups depend on available disk space and proper host PC operation; Google Drive backups depend on internet connectivity and Google API availability.</li>
              <li>Original X-ray files, thumbnails, and imaging derivatives are <strong className="text-[#18252B]">never</strong> uploaded to Google Drive or Firebase. Clinics must maintain separate physical/external encrypted backups (for example, an encrypted USB drive or NAS copy of <code>DreamDentalBackup/</code>) to protect radiographs against hardware failure.</li>
              <li>Default retention keeps up to 5 generations locally and 5 encrypted DB generations on Google Drive; permanent patient erasure purges affected backups.</li>
            </ul>
          </section>

          <section id="restore" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              8. Restoration Risks &amp; Erasure Enforcement
            </h2>
            <p>
              Restoring a backup replaces current database records and/or local patient files with the selected generation, after enforcing the Deletion Ledger so previously erased patients cannot reappear. Always verify backup integrity before restoring and note that clinical or financial entries recorded after the selected generation&apos;s timestamp will be overwritten.
            </p>
          </section>

          <section id="third-party" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              9. Third-Party Dependencies &amp; Offline Resilience
            </h2>
            <p>
              Online features rely on third-party infrastructure including your isolated cloud PostgreSQL provider, Google Firebase (Authentication, Cloud Firestore, Hosting), Cloudflare DNS, and Google Drive APIs. During temporary outages, the local clinic server continues serving LAN clients using the browser offline mutation queue and a signed offline license grace cache valid for up to 7 days.
            </p>
          </section>

          <section id="termination" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              10. Suspension &amp; Termination
            </h2>
            <p>
              We may suspend or terminate Portal or cloud access in the event of material breach of these Terms, security abuse, non-payment of an active license agreement, or legal requirement. You may unlink your clinic server, disconnect Google Drive, and stop using the Portal at any time while retaining your local backups.
            </p>
          </section>

          <section id="liability" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              11. Disclaimers &amp; Limitation of Liability
            </h2>
            <p>
              Dream Dental is practice-management software — it does not provide medical advice, clinical diagnosis, or formal HIPAA/SOC 2 certification. To the maximum extent permitted by applicable law, the Service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of uninterrupted availability or zero data loss. Neither Seif Reda Safin Abdel Aaty nor contributors shall be liable for indirect, incidental, consequential, or lost-data damages arising from hardware failure, lost recovery keys, unbacked-up local X-rays, third-party outages, or compromised clinic credentials, except where liability cannot be excluded under applicable law.
            </p>
          </section>

          <section id="governing-law" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              12. Governing Law, Updates &amp; Contact
            </h2>
            <p>
              These Terms are governed by the laws of the <strong className="text-[#18252B]">Arab Republic of Egypt</strong>, without prejudice to mandatory consumer or data-protection rules. We may update these Terms by posting a revised version at{" "}
              <span className="font-mono text-xs text-[#18252B]">https://dreamdental.app/terms</span>{" "}
              with an updated &ldquo;Last updated&rdquo; date.
            </p>
            <div className="bg-[#F6F4EF] border border-[#18252B]/10 rounded-xl p-5 text-sm text-[#18252B] space-y-1">
              <p><strong>Operator:</strong> Seif Reda Safin Abdel Aaty (Cairo, Egypt)</p>
              <p>
                <strong>Contact:</strong>{" "}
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
                <Link href="/privacy" className="text-[#2F6F6A] underline">
                  Privacy Policy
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
