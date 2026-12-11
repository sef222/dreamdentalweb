import type { Metadata } from "next";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "Privacy Policy — Dream Dental",
  description:
    "Privacy Policy for Dream Dental and Dream Dental Backup, including Google Drive OAuth Limited Use disclosures, AES-256-GCM encryption, X-ray locality, and patient erasure.",
  alternates: {
    canonical: "/privacy",
  },
  openGraph: {
    title: "Privacy Policy — Dream Dental",
    description:
      "Privacy Policy for Dream Dental and Dream Dental Backup.",
    url: "https://dreamdental.app/privacy",
    siteName: "Dream Dental",
    type: "website",
  },
};

const EFFECTIVE_DATE = "December 11, 2026";
const LAST_UPDATED_DATE = "December 11, 2026";

export default function PrivacyPolicyPage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col font-sans">
      <SiteChrome />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20">
        <article className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-10 shadow-sm space-y-7 leading-relaxed">
          <header className="border-b border-[#18252B]/10 pb-6">
            <span className="text-xs font-semibold tracking-wider text-[#2F6F6A] uppercase font-mono block mb-2">
              Legal &amp; Data Protection
            </span>
            <h1 className="text-3xl sm:text-4xl font-serif text-[#18252B] tracking-tight mb-2">
              Dream Dental — Privacy Policy
            </h1>
            <p className="text-xs sm:text-sm text-[#5F696B]">
              Effective Date: {EFFECTIVE_DATE} · Last Updated: {LAST_UPDATED_DATE} · Canonical URL:{" "}
              <span className="font-mono text-[#18252B]">https://dreamdental.app/privacy</span>
            </p>
          </header>

          <p className="text-sm sm:text-base text-[#18252B]/90">
            This Privacy Policy explains how <strong>Dream Dental</strong> and{" "}
            <strong>Dream Dental Backup</strong> (&ldquo;Service&rdquo;), developed and operated by{" "}
            <strong>Seif Reda Safin Abdel Aaty</strong> (an independent individual software developer operating in the{" "}
            <strong>Arab Republic of Egypt</strong>), collect, access, encrypt, store, and delete data when dental clinics use the Dream Dental application, the Dream Dental Backup Portal, and optional Google Drive backup synchronization.
          </p>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              1. Architecture Overview &amp; Data Responsibility
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              Each dental clinic runs its own primary DreamDental server on the clinic&apos;s main laptop. The clinic acts as the data controller for its patient records, clinical charts, financial records, and radiographs. The Dream Dental Backup Portal operates solely as a lightweight, zero-PHI control plane for clinic registration, administrator access, backup schedule configuration, and sanitized status reporting.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              2. Information Collected from Clinic Administrators
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-[#5F696B]">
              <li>
                <strong className="text-[#18252B]">Portal Account Credentials:</strong> Email address, password (managed by Firebase Authentication), email verification status, and optional display name.
              </li>
              <li>
                <strong className="text-[#18252B]">Clinic &amp; Membership Metadata:</strong> Clinic name, system-assigned unique clinic identifier (<code>cln_...</code>), administrator role (<code>owner</code> or <code>admin</code>), and administrator handover target email addresses.
              </li>
              <li>
                <strong className="text-[#18252B]">Main Server Link Metadata:</strong> A server identifier, hashed Windows machine identifier, link timestamp, and dedicated per-server authentication identifier allowing the clinic&apos;s main laptop to read backup configuration and report status.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              3. Information Stored Locally on the Clinic&apos;s Main Laptop
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-[#5F696B]">
              <li>
                <strong className="text-[#18252B]">Local Encrypted Backup Generations:</strong> Stored under <code>DreamDentalBackup/generations/</code>, containing an encrypted PostgreSQL database snapshot (<code>db.archive.enc</code>), a strictly local-only encrypted imaging archive (<code>local-imaging.archive.enc</code>), and encrypted manifests.
              </li>
              <li>
                <strong className="text-[#18252B]">Encryption Keys &amp; Cloud Tokens:</strong> The 256-bit Clinic Backup Master Key (<code>BMK</code>), Google OAuth refresh token, and Portal server-link credentials are stored exclusively on the clinic&apos;s main laptop under <code>%APPDATA%\DreamDental\backup-secrets\</code>, encrypted at rest using <strong>Windows DPAPI</strong> (<code>CurrentUser</code> scope).
              </li>
              <li>
                <strong className="text-[#18252B]">Independent Deletion Ledger:</strong> Stored outside backup archives under <code>%APPDATA%\DreamDental\backup-ledger\</code>, encrypted with a derived key (<code>HKDF-SHA256</code> + AES-256-GCM). It records keyed <code>HMAC-SHA256</code> patient and file-number tokens (no plaintext patient names or IDs), erasure scope, legal basis code, purged generation IDs, and a tamper-evident hash chain.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              4. Information Stored in Firebase (Authentication &amp; Cloud Firestore)
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              Firebase Authentication and Cloud Firestore (region <code>me-central1</code>) store <strong>only</strong>:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-[#5F696B]">
              <li>Administrator account identities and clinic membership roles.</li>
              <li>Clinic identity, backup schedule configuration, and main-server link metadata.</li>
              <li>Sanitized backup status (generation counts, byte sizes, timestamps, and machine error codes).</li>
              <li>A zero-PII Deletion Ledger anti-rollback anchor (entry count, latest chain hash, and latest erasure timestamp).</li>
              <li>Display-only Google connection hints (connected Google account email and Drive folder ID — never OAuth tokens).</li>
              <li>Optional zero-knowledge passphrase key escrow (<code>wrappedBmk</code> encrypted locally with Argon2id + AES-256-GCM if the administrator opts to set a recovery passphrase).</li>
            </ul>
            <p className="text-sm sm:text-base text-[#18252B]">
              <strong>Firebase never stores</strong> patient records, clinical charts, X-ray files, imaging thumbnails, database backup archives, plaintext encryption keys, or Google OAuth refresh tokens.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              5. Google OAuth 2.0 &amp; Google Drive API Usage
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              Connecting Google Drive is optional. When enabled by a clinic administrator on the main clinic laptop, DreamDental initiates an OAuth 2.0 Authorization Code + PKCE flow directly from the main laptop using a clinic-owned Google account.
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-[#5F696B]">
              <li>
                <strong className="text-[#18252B]">Requested Scopes:</strong>
                <ul className="list-disc pl-5 mt-1 space-y-1">
                  <li>
                    <code>https://www.googleapis.com/auth/drive.file</code>: Grants DreamDental access <strong>only</strong> to the <code>DreamDental_Backups_&lt;clinicId&gt;</code> folder and encrypted files created by DreamDental. DreamDental cannot read, list, modify, or delete any other files in the clinic&apos;s Google Drive.
                  </li>
                  <li>
                    <code>openid</code> and <code>email</code>: Used solely to display which clinic Google account email is connected.
                  </li>
                </ul>
              </li>
              <li>
                <strong className="text-[#18252B]">Uploaded Backup Payloads:</strong> Only AES-256-GCM encrypted database backup archives (<code>db.archive.enc</code>), encrypted cloud manifests (<code>cloud-manifest.json.enc</code>), and the encrypted zero-PII Deletion Ledger (<code>deletion-ledger.enc</code>) are uploaded to the clinic&apos;s Google Drive.
              </li>
              <li>
                <strong className="text-[#18252B]">Patient Records in Encrypted Database Archives:</strong> Encrypted database archives (<code>db.archive.enc</code>) contain a snapshot of the clinic&apos;s PostgreSQL <code>dental_*</code> tables (excluding session tokens), which <strong>may include patient demographic, clinical, financial, and database imaging metadata records</strong>, all encrypted locally with AES-256-GCM prior to upload.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              6. Critical X-Ray &amp; Imaging File Restriction
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              <strong className="text-[#18252B]">Original X-ray files, thumbnails, and image derivatives never leave the clinic&apos;s main laptop.</strong> DreamDental enforces a structural allowlist and pre-upload guardrail that blocks any DICOM (<code>.dcm</code>), JPEG, PNG, TIFF, WebP, or PDF file, as well as <code>DreamDentalData/</code> imaging thumbnails, local annotations, and <code>local-imaging.archive.enc</code>, from ever being uploaded to Google Drive or Firebase.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              7. Google API Services User Data Policy (Limited Use)
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              DreamDental&apos;s use and transfer of information received from Google APIs adheres to the{" "}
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
            <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-[#5F696B]">
              <li>Google user data (OAuth tokens, connected email address, and Drive backup folder access) is used solely to provide and maintain the backup, verification, erasure-purge, and restoration features explicitly requested by the clinic administrator.</li>
              <li>We never sell Google user data, never use it for advertising, and never use it to train generalized AI/ML models.</li>
              <li>We do not transfer or disclose Google user data to third parties, except as required to upload and manage the clinic&apos;s encrypted backup archives within the clinic&apos;s own Google Drive account or as required by applicable law.</li>
              <li>Human access to clinic Google Drive contents does not occur, as OAuth refresh tokens remain stored locally on the clinic&apos;s main laptop and backup archives are encrypted client-side before upload.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              8. Encryption &amp; Key Management
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              All backup artifacts are encrypted locally using <strong>AES-256-GCM</strong> with a unique random 256-bit Data Encryption Key (DEK), random 96-bit IV, and Authenticated Additional Data (AAD) binding each artifact to the clinic and generation ID. DEKs are wrapped with the clinic&apos;s 256-bit Master Key (<code>BMK</code>). Encryption keys are kept separate from Google Drive backup archives (stored locally via Windows DPAPI, exportable as an offline <code>DDRK-...</code> Recovery Kit, and optionally wrapped with Argon2id if the administrator configures a recovery passphrase).
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              9. Retention Policy &amp; Patient Erasure
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-[#5F696B]">
              <li>
                <strong className="text-[#18252B]">Five-Generation Retention:</strong> By default, DreamDental retains up to <strong>5</strong> backup generations locally and up to <strong>5</strong> encrypted database generations in Google Drive. After a new generation is created and verified, the oldest generation beyond 5 is permanently deleted (bypassing Google Drive Trash).
              </li>
              <li>
                <strong className="text-[#18252B]">Permanent Patient Erasure &amp; Restore Protection:</strong> When an authorized clinic administrator executes a permanent patient erasure (subject to applicable medical-record and tax retention obligations), DreamDental deletes eligible production records and local files, scrubs audit-log PII, records an opaque <code>HMAC-SHA256</code> tombstone in the Deletion Ledger, permanently purges all affected local and Drive backup generations (temporarily allowing fewer than 5 generations), and immediately generates a clean verified replacement backup. Whenever an older backup is restored, DreamDental applies the Deletion Ledger before cutover so erased patients cannot reappear.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-1.5">
              10. Applicable Law &amp; Privacy Contact
            </h2>
            <p className="text-sm sm:text-base text-[#5F696B]">
              This Service is operated from the Arab Republic of Egypt. Clinics operating in Egypt may be subject to the{" "}
              <strong>Egyptian Personal Data Protection Law No. 151 of 2020</strong> and applicable medical-record retention obligations, as well as data-protection laws in their respective jurisdictions.
            </p>
            <p className="text-sm sm:text-base text-[#18252B]">
              <strong>Operator:</strong> Seif Reda Safin Abdel Aaty
              <br />
              <strong>Privacy &amp; Support Contacts:</strong>{" "}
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
