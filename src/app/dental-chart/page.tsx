import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title: "Dental Chart (Odontogram) — FDI, Universal & Palmer | Dream Dental",
  description:
    "Interactive adult and pediatric odontogram supporting FDI (11–48 / 51–85), Universal (1–32 / A–T), and Palmer Quadrant (TR/TL/BL/BR 1–8 / A–E) notations, 5 tooth surfaces, and 12 clinical condition states.",
  alternates: {
    canonical: "/dental-chart",
    languages: {
      en: "/dental-chart",
      ar: "/ar/dental-chart",
      "x-default": "/dental-chart",
    },
  },
  openGraph: {
    title: "Dental Chart (Odontogram) — FDI, Universal & Palmer | Dream Dental",
    description:
      "Switch between FDI, Universal, and Palmer charting chairside with full primary dentition counterparts, 5-surface precision, and 12 default condition states.",
    url: `${SITE_URL}/dental-chart`,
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
          name: "Dental Chart",
          item: `${SITE_URL}/dental-chart`,
        },
      ],
    },
    {
      "@type": "TechArticle",
      headline:
        "Dream Dental Multi-System Odontogram: FDI, Universal, and Palmer Charting",
      description:
        "Detailed specification of Dream Dental's chairside dental chart supporting all three global tooth numbering standards across adult and pediatric dentition.",
      url: `${SITE_URL}/dental-chart`,
      dateModified: "2026-12-21",
      inLanguage: "en",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

const notations = [
  {
    system: "FDI World Dental (ISO 3950)",
    region: "Egypt, MENA, Europe & International",
    permanent: "Q1: 11–18 · Q2: 21–28 · Q3: 31–38 · Q4: 41–48",
    primary: "Q5: 51–55 · Q6: 61–65 · Q7: 71–75 · Q8: 81–85",
  },
  {
    system: "Universal Numbering (ADA / UNS)",
    region: "North America & US-trained teams",
    permanent: "Upper: 1–16 · Lower: 17–32",
    primary: "Upper: A–J · Lower: K–T",
  },
  {
    system: "Palmer / Quadrant Notation",
    region: "UK, Middle East clinics & Orthodontics",
    permanent: "TR 1–8 · TL 1–8 · BL 1–8 · BR 1–8",
    primary: "TR A–E · TL A–E · BL A–E · BR A–E",
  },
];

const conditions = [
  { key: "healthy", label: "Healthy", color: "#10B981", surfaces: "Whole tooth" },
  { key: "caries", label: "Caries / Cavity", color: "#EF4444", surfaces: "M / D / O / B / L" },
  { key: "filled", label: "Filled / Restoration", color: "#2F6F6A", surfaces: "M / D / O / B / L" },
  { key: "crown", label: "Crown", color: "#8B5CF6", surfaces: "Whole tooth" },
  { key: "root_canal", label: "Root Canal", color: "#F59E0B", surfaces: "Whole tooth" },
  { key: "missing", label: "Missing", color: "#6B7280", surfaces: "Whole tooth" },
  { key: "extraction_planned", label: "Extraction Planned", color: "#F97316", surfaces: "Whole tooth" },
  { key: "implant", label: "Implant", color: "#14B8A6", surfaces: "Whole tooth" },
  { key: "bridge", label: "Bridge", color: "#EC4899", surfaces: "Whole tooth" },
  { key: "fracture", label: "Fracture", color: "#DC2626", surfaces: "M / D / O / B / L" },
  { key: "watch", label: "Watch / Monitor", color: "#EAB308", surfaces: "M / D / O / B / L" },
  { key: "deciduous", label: "Deciduous / Primary", color: "#06B6D4", surfaces: "Whole tooth" },
];

export default function DentalChartPage() {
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
            <span className="text-[#2F6F6A] font-semibold">Dental Chart</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif tracking-tight leading-[1.08] text-[#18252B]">
            Multi-system odontogram built for chairside speed.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            Dream Dental&apos;s interactive dental chart supports all three global numbering systems — FDI (ISO 3950), Universal (ADA), and Palmer Quadrant — for both permanent and primary dentition, with 5-surface anatomical precision, 12 default clinical condition states, and an immutable audit trail.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            Supported tooth numbering systems
          </h2>
          <div className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-mono uppercase tracking-wider text-[#2F6F6A]">
                  <th className="py-3.5 px-5">System</th>
                  <th className="py-3.5 px-5">Common Region / Use</th>
                  <th className="py-3.5 px-5">Permanent (Adult)</th>
                  <th className="py-3.5 px-5">Primary (Pediatric)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
                {notations.map((row) => (
                  <tr key={row.system}>
                    <td className="py-4 px-5 font-semibold text-[#18252B]">
                      {row.system}
                    </td>
                    <td className="py-4 px-5">{row.region}</td>
                    <td className="py-4 px-5 font-mono text-xs text-[#18252B]">
                      {row.permanent}
                    </td>
                    <td className="py-4 px-5 font-mono text-xs text-[#2F6F6A]">
                      {row.primary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-[#5F696B]">
            Need a quick reference? Open our complete{" "}
            <Link
              href="/guides/tooth-numbering-systems"
              className="text-[#2F6F6A] font-semibold underline underline-offset-4 hover:text-[#214F4B]"
            >
              FDI vs. Universal vs. Palmer conversion table (32 adult + 20 primary teeth)
            </Link>
            .
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            5 anatomical tooth surfaces
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { code: "M", name: "Mesial", desc: "Toward the dental midline" },
              { code: "D", name: "Distal", desc: "Away from the dental midline" },
              { code: "O", name: "Occlusal / Incisal", desc: "Biting or chewing surface" },
              { code: "B", name: "Buccal / Labial", desc: "Facing cheeks or lips" },
              { code: "L", name: "Lingual / Palatal", desc: "Facing tongue or palate" },
            ].map((s) => (
              <div
                key={s.code}
                className="bg-white border border-[#18252B]/10 rounded-xl p-5 space-y-1.5"
              >
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#2F6F6A]/10 text-[#2F6F6A] font-mono font-bold text-sm">
                  {s.code}
                </span>
                <h3 className="text-sm font-semibold text-[#18252B]">{s.name}</h3>
                <p className="text-xs text-[#5F696B]">{s.desc}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-[#5F696B]">
            Compound surface codes such as <span className="font-mono text-[#18252B]">MOD</span>,{" "}
            <span className="font-mono text-[#18252B]">MO</span>,{" "}
            <span className="font-mono text-[#18252B]">DO</span>, and{" "}
            <span className="font-mono text-[#18252B]">OB</span> are supported directly in the tooth state editor.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            12 default clinical condition states
          </h2>
          <div className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-mono uppercase tracking-wider text-[#2F6F6A]">
                  <th className="py-3 px-5">Condition</th>
                  <th className="py-3 px-5">Key</th>
                  <th className="py-3 px-5">Color</th>
                  <th className="py-3 px-5">Granularity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
                {conditions.map((c) => (
                  <tr key={c.key}>
                    <td className="py-3 px-5 font-semibold text-[#18252B]">
                      {c.label}
                    </td>
                    <td className="py-3 px-5 font-mono text-xs">{c.key}</td>
                    <td className="py-3 px-5">
                      <span className="inline-flex items-center gap-2 font-mono text-xs">
                        <span
                          className="w-3 h-3 rounded-full border border-[#18252B]/15"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.color}
                      </span>
                    </td>
                    <td className="py-3 px-5">{c.surfaces}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-[#5F696B]">
            Anatomical quadrant orientation stays medically accurate (Q1 patient right, Q2 patient left) even when the interface is switched to Arabic (RTL).
          </p>
        </section>

        <section className="bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-serif">
              Try the chairside odontogram in a live demo
            </h2>
            <p className="text-sm text-[#C2CBCD] leading-relaxed">
              See how charting links directly to treatment plans, lab orders, X-rays, and invoicing. Contact us for custom clinic licensing and pricing.
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Request a Demo →
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
