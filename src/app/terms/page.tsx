import type { Metadata } from "next";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "Terms of Service — Dream Dental",
  description:
    "Terms of Service for Dream Dental and Dream Dental Backup, covering acceptable use, administrator responsibilities, Google Drive authorization, encryption keys, and liability.",
  alternates: {
    canonical: "/terms",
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

const EFFECTIVE_DATE = "December 11, 2026";
const LAST_UPDATED_DATE = "December 11, 2026";

export default function TermsOfServicePage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col font-sans">
      <SiteChrome />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20">
        <article className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-10 shadow-sm space-y-7 leading-relaxed">
          <header className="border-b border-[#18252B]/10 pb-6">
            <span className="text-xs font-semibold tracking-wider text-[#2F6F6A] uppercase font-mono block mb-2">
              Legal Agreement
            </span>
            <h1 className="text-3xl sm:text-4xl font-serif text-[#18252B] tracking-tight mb-2">
              Dream Dental — Terms of Service
            </h1>
            <p className="text-xs sm:text-sm text-[#5F696B]">
              Effective Date: {EFFECTIVE_DATE} · Last Updated: {LAST_UPDATED_DATE} · Canonical URL:{" "}
              <span className="font-mono text-[#18252B]">https://dreamdental.app/terms</span>
            </p>
          </header>

          <p className="text-sm sm:text-base text-[#18252B]/90">
            These Terms of Service (&ldquo;Terms&rdquo;) govern your use of <strong>Dream Dental</strong> and the{" "}
            <strong>Dream Dental Backup</strong> services (&ldquo;Service&rdquo;), provided by{" "}
            <strong>Seif Reda Safin Abdel Aaty</strong> (an individual software developer in the{" "}
            <strong>Arab Republic of Egypt</strong>). By creating a portal account, linking a clinic server, or enabling backups, you agree to these Terms on behalf of your dental clinic.
          </p>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              1. Acceptable Use
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              You may use the Service solely for legitimate dental clinic backup, verification, disaster recovery, and authorized data-erasure workflows. You must not attempt to access another clinic&apos;s data, bypass authentication or Firestore security controls, probe or disrupt infrastructure, or upload unlawful or non-clinic content.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              2. Clinic Administrator Responsibilities
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-[#5F696B]">
              <li>You are responsible for ensuring that only authorized clinic administrators hold Portal owner/admin access and local DreamDental <code>Administrator</code> privileges.</li>
              <li>You are responsible for maintaining secondary administrator/owner access or executing timely administrator handover when staff changes occur.</li>
              <li>Before initiating permanent patient erasure, you must independently verify legal eligibility under applicable medical-record, tax, and data-protection laws in your jurisdiction.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              3. Account Security &amp; Credential Protection
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              You must safeguard your Portal login credentials, Windows user account on the main clinic laptop (which protects local DPAPI-encrypted secrets), and clinic Google account credentials. Notify{" "}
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

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              4. Google Drive Connection &amp; Authorization
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              Google Drive integration is optional and must be connected using a <strong>clinic-owned Google account</strong> rather than an employee&apos;s personal account. Your clinic is responsible for its Google Drive storage quota, Google account security, and compliance with Google&apos;s terms. Revoking OAuth access or losing access to the clinic Google account will halt cloud backup uploads and cloud restorations until reconnected.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              5. Encryption &amp; Recovery-Key Responsibilities
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              DreamDental uses client-side AES-256-GCM encryption and does <strong>not</strong> possess plaintext copies of your Clinic Backup Master Key (<code>BMK</code>) or recovery passphrase.{" "}
              <strong className="text-[#18252B]">
                If you lose your main clinic laptop and also lose both your offline Recovery Kit (<code>DDRK-...</code>) and your optional Recovery Passphrase, encrypted backups cannot be decrypted by DreamDental or any third party.
              </strong>
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              6. Backup Availability, Retention &amp; X-Ray Locality
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-[#5F696B]">
              <li>DreamDental does <strong>not</strong> guarantee uninterrupted backups or that encryption or backups make data loss impossible.</li>
              <li>Local backups depend on available disk space and the main clinic laptop running properly; Google Drive backups depend on internet connectivity and third-party Google APIs.</li>
              <li>Original X-ray files, thumbnails, and imaging derivatives are <strong>never</strong> uploaded to Google Drive or Firebase; clinics must maintain separate local/external physical backups (e.g., encrypted USB/NAS copy of <code>DreamDentalBackup/</code>) to protect X-ray files against hardware failure.</li>
              <li>Default retention keeps up to 5 generations; permanent patient erasure permanently purges affected backups.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              7. Restoration Responsibilities &amp; Risks
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              Restoring a backup replaces current database records and/or local patient files with the selected generation, after enforcing the Deletion Ledger. Always verify backup integrity before restoring and understand that any clinical or financial changes recorded after the selected generation&apos;s timestamp will be overwritten.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              8. Third-Party Dependencies &amp; Service Availability
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              The Portal relies on third-party infrastructure including Google Firebase (Authentication, Cloud Firestore, Hosting), Cloudflare DNS, and Google Drive APIs. Local DreamDental operation and local backups continue to function independently if the Portal, Firebase, or internet connectivity is unavailable.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              9. Suspension &amp; Termination
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              We may suspend or terminate Portal access in the event of material breach of these Terms, security abuse, or legal requirement. You may unlink your clinic server, disconnect Google Drive, and cease using the Portal at any time while retaining your local backups.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              10. Limitation of Liability
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              To the maximum extent permitted by applicable law, the Service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of uninterrupted availability or zero data loss. Neither Seif Reda Safin Abdel Aaty nor contributors shall be liable for indirect, incidental, consequential, or lost-data damages arising from hardware failure, lost recovery keys, third-party outages, or unauthorized clinic credentials, except where liability cannot be excluded under applicable law.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              11. Governing Law, Updates &amp; Contact
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              These Terms are governed by the laws of the <strong>Arab Republic of Egypt</strong>, without prejudice to mandatory consumer or data-protection rules. We may update these Terms by posting a revised version with an updated &ldquo;Last Updated&rdquo; date.
            </p>
            <p className="text-sm sm:text-base text-[#18252B]">
              <strong>Operator:</strong> Seif Reda Safin Abdel Aaty
              <br />
              <strong>Contact:</strong>{" "}
              <a href="mailto:hello@dreamdental.app" className="text-[#2F6F6A] underline">
                hello@dreamdental.app
              </a>{" "}
              ·{" "}
              <a href="mailto:seif.safina27@gmail.com" className="text-[#2F6F6A] underline">
                seif.safina27@gmail.com
              </a>
            </p>
          </section>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
