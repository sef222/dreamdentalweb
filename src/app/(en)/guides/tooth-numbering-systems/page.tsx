import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title:
    "FDI vs. Universal vs. Palmer Tooth Numbering Conversion Chart | Dream Dental",
  description:
    "Complete dental tooth numbering conversion tables comparing FDI (ISO 3950), Universal (ADA), and Palmer Quadrant notations for all 32 permanent (adult) and 20 primary (pediatric) teeth.",
  alternates: {
    canonical: "/guides/tooth-numbering-systems",
    languages: {
      en: "/guides/tooth-numbering-systems",
      ar: "/ar/guides/tooth-numbering-systems",
      "x-default": "/guides/tooth-numbering-systems",
    },
  },
  openGraph: {
    title:
      "FDI vs. Universal vs. Palmer Tooth Numbering Conversion Chart | Dream Dental",
    description:
      "Reference conversion tables for all 32 adult and 20 primary teeth across FDI, Universal, and Palmer notations.",
    url: `${SITE_URL}/guides/tooth-numbering-systems`,
    siteName: "Dream Dental",
    type: "article",
  },
};

type ToothRow = {
  fdi: string;
  universal: string;
  palmer: string;
  name: string;
};

// Verified directly against apps/web/src/utils/toothNumbering.js
const permanentTeeth: ToothRow[] = [
  // Upper Right (Q1)
  { fdi: "18", universal: "1", palmer: "TR 8", name: "Upper Right Third Molar (Wisdom)" },
  { fdi: "17", universal: "2", palmer: "TR 7", name: "Upper Right Second Molar (12-yr molar)" },
  { fdi: "16", universal: "3", palmer: "TR 6", name: "Upper Right First Molar (6-yr molar)" },
  { fdi: "15", universal: "4", palmer: "TR 5", name: "Upper Right Second Premolar (Bicuspid)" },
  { fdi: "14", universal: "5", palmer: "TR 4", name: "Upper Right First Premolar (Bicuspid)" },
  { fdi: "13", universal: "6", palmer: "TR 3", name: "Upper Right Canine (Cuspid)" },
  { fdi: "12", universal: "7", palmer: "TR 2", name: "Upper Right Lateral Incisor" },
  { fdi: "11", universal: "8", palmer: "TR 1", name: "Upper Right Central Incisor" },
  // Upper Left (Q2)
  { fdi: "21", universal: "9", palmer: "TL 1", name: "Upper Left Central Incisor" },
  { fdi: "22", universal: "10", palmer: "TL 2", name: "Upper Left Lateral Incisor" },
  { fdi: "23", universal: "11", palmer: "TL 3", name: "Upper Left Canine (Cuspid)" },
  { fdi: "24", universal: "12", palmer: "TL 4", name: "Upper Left First Premolar (Bicuspid)" },
  { fdi: "25", universal: "13", palmer: "TL 5", name: "Upper Left Second Premolar (Bicuspid)" },
  { fdi: "26", universal: "14", palmer: "TL 6", name: "Upper Left First Molar (6-yr molar)" },
  { fdi: "27", universal: "15", palmer: "TL 7", name: "Upper Left Second Molar (12-yr molar)" },
  { fdi: "28", universal: "16", palmer: "TL 8", name: "Upper Left Third Molar (Wisdom)" },
  // Lower Left (Q3)
  { fdi: "38", universal: "17", palmer: "BL 8", name: "Lower Left Third Molar (Wisdom)" },
  { fdi: "37", universal: "18", palmer: "BL 7", name: "Lower Left Second Molar (12-yr molar)" },
  { fdi: "36", universal: "19", palmer: "BL 6", name: "Lower Left First Molar (6-yr molar)" },
  { fdi: "35", universal: "20", palmer: "BL 5", name: "Lower Left Second Premolar (Bicuspid)" },
  { fdi: "34", universal: "21", palmer: "BL 4", name: "Lower Left First Premolar (Bicuspid)" },
  { fdi: "33", universal: "22", palmer: "BL 3", name: "Lower Left Canine (Cuspid)" },
  { fdi: "32", universal: "23", palmer: "BL 2", name: "Lower Left Lateral Incisor" },
  { fdi: "31", universal: "24", palmer: "BL 1", name: "Lower Left Central Incisor" },
  // Lower Right (Q4)
  { fdi: "41", universal: "25", palmer: "BR 1", name: "Lower Right Central Incisor" },
  { fdi: "42", universal: "26", palmer: "BR 2", name: "Lower Right Lateral Incisor" },
  { fdi: "43", universal: "27", palmer: "BR 3", name: "Lower Right Canine (Cuspid)" },
  { fdi: "44", universal: "28", palmer: "BR 4", name: "Lower Right First Premolar (Bicuspid)" },
  { fdi: "45", universal: "29", palmer: "BR 5", name: "Lower Right Second Premolar (Bicuspid)" },
  { fdi: "46", universal: "30", palmer: "BR 6", name: "Lower Right First Molar (6-yr molar)" },
  { fdi: "47", universal: "31", palmer: "BR 7", name: "Lower Right Second Molar (12-yr molar)" },
  { fdi: "48", universal: "32", palmer: "BR 8", name: "Lower Right Third Molar (Wisdom)" },
];

const primaryTeeth: ToothRow[] = [
  // Primary Upper Right (Q5)
  { fdi: "55", universal: "A", palmer: "TR E", name: "Upper Right Primary Second Molar" },
  { fdi: "54", universal: "B", palmer: "TR D", name: "Upper Right Primary First Molar" },
  { fdi: "53", universal: "C", palmer: "TR C", name: "Upper Right Primary Canine" },
  { fdi: "52", universal: "D", palmer: "TR B", name: "Upper Right Primary Lateral Incisor" },
  { fdi: "51", universal: "E", palmer: "TR A", name: "Upper Right Primary Central Incisor" },
  // Primary Upper Left (Q6)
  { fdi: "61", universal: "F", palmer: "TL A", name: "Upper Left Primary Central Incisor" },
  { fdi: "62", universal: "G", palmer: "TL B", name: "Upper Left Primary Lateral Incisor" },
  { fdi: "63", universal: "H", palmer: "TL C", name: "Upper Left Primary Canine" },
  { fdi: "64", universal: "I", palmer: "TL D", name: "Upper Left Primary First Molar" },
  { fdi: "65", universal: "J", palmer: "TL E", name: "Upper Left Primary Second Molar" },
  // Primary Lower Left (Q7)
  { fdi: "75", universal: "K", palmer: "BL E", name: "Lower Left Primary Second Molar" },
  { fdi: "74", universal: "L", palmer: "BL D", name: "Lower Left Primary First Molar" },
  { fdi: "73", universal: "M", palmer: "BL C", name: "Lower Left Primary Canine" },
  { fdi: "72", universal: "N", palmer: "BL B", name: "Lower Left Primary Lateral Incisor" },
  { fdi: "71", universal: "O", palmer: "BL A", name: "Lower Left Primary Central Incisor" },
  // Primary Lower Right (Q8)
  { fdi: "81", universal: "P", palmer: "BR A", name: "Lower Right Primary Central Incisor" },
  { fdi: "82", universal: "Q", palmer: "BR B", name: "Lower Right Primary Lateral Incisor" },
  { fdi: "83", universal: "R", palmer: "BR C", name: "Lower Right Primary Canine" },
  { fdi: "84", universal: "S", palmer: "BR D", name: "Lower Right Primary First Molar" },
  { fdi: "85", universal: "T", palmer: "BR E", name: "Lower Right Primary Second Molar" },
];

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
          name: "Tooth Numbering Systems Guide",
          item: `${SITE_URL}/guides/tooth-numbering-systems`,
        },
      ],
    },
    {
      "@type": "TechArticle",
      headline:
        "FDI vs. Universal vs. Palmer Tooth Numbering Conversion Chart (Adult & Pediatric)",
      description:
        "Exact conversion tables mapping all 32 permanent teeth and 20 primary teeth across FDI (ISO 3950), Universal (ADA), and Palmer Quadrant systems.",
      url: `${SITE_URL}/guides/tooth-numbering-systems`,
      dateModified: "2026-12-21",
      inLanguage: "en",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

function ConversionTable({ rows }: { rows: ToothRow[] }) {
  return (
    <div className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-mono uppercase tracking-wider text-[#2F6F6A]">
            <th className="py-3 px-4">FDI (ISO 3950)</th>
            <th className="py-3 px-4">Universal (ADA)</th>
            <th className="py-3 px-4">Palmer Quadrant</th>
            <th className="py-3 px-4">Anatomical Tooth Name</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
          {rows.map((r) => (
            <tr key={r.fdi}>
              <td className="py-2.5 px-4 font-mono font-semibold text-[#18252B]">
                {r.fdi}
              </td>
              <td className="py-2.5 px-4 font-mono text-[#18252B]">
                #{r.universal}
              </td>
              <td className="py-2.5 px-4 font-mono text-[#2F6F6A]">
                {r.palmer}
              </td>
              <td className="py-2.5 px-4">{r.name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ToothNumberingGuidePage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteChrome />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-12">
        <header className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono text-[#5F696B]">
            <Link href="/" className="hover:text-[#18252B]">
              Home
            </Link>
            <span>/</span>
            <Link href="/dental-chart" className="hover:text-[#18252B]">
              Dental Chart
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">
              Tooth Numbering Guide
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-serif tracking-tight leading-[1.1] text-[#18252B]">
            FDI vs. Universal vs. Palmer tooth numbering chart.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            Complete conversion tables mapping all 32 permanent (adult) teeth and 20 primary (pediatric) teeth across the three international dental notation systems. In Dream Dental, dentists switch between all three notations chairside with automatic translation.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            Permanent dentition (32 adult teeth)
          </h2>
          <ConversionTable rows={permanentTeeth} />
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-serif text-[#18252B]">
            Primary dentition (20 pediatric teeth)
          </h2>
          <ConversionTable rows={primaryTeeth} />
        </section>

        <section className="bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl font-serif">
              Chart in FDI, Universal, or Palmer — in one click
            </h2>
            <p className="text-sm text-[#C2CBCD] leading-relaxed">
              Dream Dental automatically translates tooth identifiers across your entire clinic team while keeping anatomical orientation consistent.
            </p>
          </div>
          <Link
            href="/dental-chart"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Explore Dental Chart →
          </Link>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
