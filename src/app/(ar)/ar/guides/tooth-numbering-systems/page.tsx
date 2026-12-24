import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title:
    "جدول تحويل أنظمة ترقيم الأسنان: FDI و Universal و Palmer | دريم دينتال",
  description:
    "جداول تحويل كاملة لمقارنة أنظمة ترقيم الأسنان FDI (ISO 3950) و Universal (ADA) و Palmer Quadrant لجميع الأسنان الدائمة (32 سناً) واللبنية (20 سناً).",
  alternates: {
    canonical: "/ar/guides/tooth-numbering-systems",
    languages: {
      en: "/guides/tooth-numbering-systems",
      ar: "/ar/guides/tooth-numbering-systems",
      "x-default": "/guides/tooth-numbering-systems",
    },
  },
  openGraph: {
    title:
      "جدول تحويل أنظمة ترقيم الأسنان: FDI و Universal و Palmer | دريم دينتال",
    description:
      "جداول مرجعية لتحويل أرقام جميع الأسنان الدائمة (32) واللبنية (20) بين أنظمة FDI و Universal و Palmer.",
    url: `${SITE_URL}/ar/guides/tooth-numbering-systems`,
    siteName: "Dream Dental",
    locale: "ar_EG",
    type: "article",
  },
};

type ToothRow = {
  fdi: string;
  universal: string;
  palmer: string;
  name: string;
};

const permanentTeeth: ToothRow[] = [
  // الفك العلوي الأيمن (Q1)
  { fdi: "18", universal: "1", palmer: "TR 8", name: "ضرس العقل العلوي الأيمن (الرحى الثالثة)" },
  { fdi: "17", universal: "2", palmer: "TR 7", name: "الرحى الثانية العلوية اليمنى" },
  { fdi: "16", universal: "3", palmer: "TR 6", name: "الرحى الأولى العلوية اليمنى" },
  { fdi: "15", universal: "4", palmer: "TR 5", name: "الضاحك الثاني العلوي الأيمن" },
  { fdi: "14", universal: "5", palmer: "TR 4", name: "الضاحك الأول العلوي الأيمن" },
  { fdi: "13", universal: "6", palmer: "TR 3", name: "الناب العلوي الأيمن" },
  { fdi: "12", universal: "7", palmer: "TR 2", name: "القاطع الجانبي العلوي الأيمن" },
  { fdi: "11", universal: "8", palmer: "TR 1", name: "القاطع المركزي العلوي الأيمن" },
  // الفك العلوي الأيسر (Q2)
  { fdi: "21", universal: "9", palmer: "TL 1", name: "القاطع المركزي العلوي الأيسر" },
  { fdi: "22", universal: "10", palmer: "TL 2", name: "القاطع الجانبي العلوي الأيسر" },
  { fdi: "23", universal: "11", palmer: "TL 3", name: "الناب العلوي الأيسر" },
  { fdi: "24", universal: "12", palmer: "TL 4", name: "الضاحك الأول العلوي الأيسر" },
  { fdi: "25", universal: "13", palmer: "TL 5", name: "الضاحك الثاني العلوي الأيسر" },
  { fdi: "26", universal: "14", palmer: "TL 6", name: "الرحى الأولى العلوية اليسرى" },
  { fdi: "27", universal: "15", palmer: "TL 7", name: "الرحى الثانية العلوية اليسرى" },
  { fdi: "28", universal: "16", palmer: "TL 8", name: "ضرس العقل العلوي الأيسر (الرحى الثالثة)" },
  // الفك السفلي الأيسر (Q3)
  { fdi: "38", universal: "17", palmer: "BL 8", name: "ضرس العقل السفلي الأيسر (الرحى الثالثة)" },
  { fdi: "37", universal: "18", palmer: "BL 7", name: "الرحى الثانية السفلية اليسرى" },
  { fdi: "36", universal: "19", palmer: "BL 6", name: "الرحى الأولى السفلية اليسرى" },
  { fdi: "35", universal: "20", palmer: "BL 5", name: "الضاحك الثاني السفلي الأيسر" },
  { fdi: "34", universal: "21", palmer: "BL 4", name: "الضاحك الأول السفلي الأيسر" },
  { fdi: "33", universal: "22", palmer: "BL 3", name: "الناب السفلي الأيسر" },
  { fdi: "32", universal: "23", palmer: "BL 2", name: "القاطع الجانبي السفلي الأيسر" },
  { fdi: "31", universal: "24", palmer: "BL 1", name: "القاطع المركزي السفلي الأيسر" },
  // الفك السفلي الأيمن (Q4)
  { fdi: "41", universal: "25", palmer: "BR 1", name: "القاطع المركزي السفلي الأيمن" },
  { fdi: "42", universal: "26", palmer: "BR 2", name: "القاطع الجانبي السفلي الأيمن" },
  { fdi: "43", universal: "27", palmer: "BR 3", name: "الناب السفلي الأيمن" },
  { fdi: "44", universal: "28", palmer: "BR 4", name: "الضاحك الأول السفلي الأيمن" },
  { fdi: "45", universal: "29", palmer: "BR 5", name: "الضاحك الثاني السفلي الأيمن" },
  { fdi: "46", universal: "30", palmer: "BR 6", name: "الرحى الأولى السفلية اليمنى" },
  { fdi: "47", universal: "31", palmer: "BR 7", name: "الرحى الثانية السفلية اليمنى" },
  { fdi: "48", universal: "32", palmer: "BR 8", name: "ضرس العقل السفلي الأيمن (الرحى الثالثة)" },
];

const primaryTeeth: ToothRow[] = [
  // الأسنان اللبنية العلوية اليمنى (Q5)
  { fdi: "55", universal: "A", palmer: "TR E", name: "الرحى اللبنية الثانية العلوية اليمنى" },
  { fdi: "54", universal: "B", palmer: "TR D", name: "الرحى اللبنية الأولى العلوية اليمنى" },
  { fdi: "53", universal: "C", palmer: "TR C", name: "الناب اللبني العلوي الأيمن" },
  { fdi: "52", universal: "D", palmer: "TR B", name: "القاطع الجانبي اللبني العلوي الأيمن" },
  { fdi: "51", universal: "E", palmer: "TR A", name: "القاطع المركزي اللبني العلوي الأيمن" },
  // الأسنان اللبنية العلوية اليسرى (Q6)
  { fdi: "61", universal: "F", palmer: "TL A", name: "القاطع المركزي اللبني العلوي الأيسر" },
  { fdi: "62", universal: "G", palmer: "TL B", name: "القاطع الجانبي اللبني العلوي الأيسر" },
  { fdi: "63", universal: "H", palmer: "TL C", name: "الناب اللبني العلوي الأيسر" },
  { fdi: "64", universal: "I", palmer: "TL D", name: "الرحى اللبنية الأولى العلوية اليسرى" },
  { fdi: "65", universal: "J", palmer: "TL E", name: "الرحى اللبنية الثانية العلوية اليسرى" },
  // الأسنان اللبنية السفلية اليسرى (Q7)
  { fdi: "75", universal: "K", palmer: "BL E", name: "الرحى اللبنية الثانية السفلية اليسرى" },
  { fdi: "74", universal: "L", palmer: "BL D", name: "الرحى اللبنية الأولى السفلية اليسرى" },
  { fdi: "73", universal: "M", palmer: "BL C", name: "الناب اللبني السفلي الأيسر" },
  { fdi: "72", universal: "N", palmer: "BL B", name: "القاطع الجانبي اللبني السفلي الأيسر" },
  { fdi: "71", universal: "O", palmer: "BL A", name: "القاطع المركزي اللبني السفلي الأيسر" },
  // الأسنان اللبنية السفلية اليمنى (Q8)
  { fdi: "81", universal: "P", palmer: "BR A", name: "القاطع المركزي اللبني السفلي الأيمن" },
  { fdi: "82", universal: "Q", palmer: "BR B", name: "القاطع الجانبي اللبني السفلي الأيمن" },
  { fdi: "83", universal: "R", palmer: "BR C", name: "الناب اللبني السفلي الأيمن" },
  { fdi: "84", universal: "S", palmer: "BR D", name: "الرحى اللبنية الأولى السفلية اليمنى" },
  { fdi: "85", universal: "T", palmer: "BR E", name: "الرحى اللبنية الثانية السفلية اليمنى" },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "الرئيسية", item: `${SITE_URL}/ar` },
        {
          "@type": "ListItem",
          position: 2,
          name: "دليل أنظمة ترقيم الأسنان",
          item: `${SITE_URL}/ar/guides/tooth-numbering-systems`,
        },
      ],
    },
    {
      "@type": "TechArticle",
      headline:
        "جدول تحويل أنظمة ترقيم الأسنان: FDI و Universal و Palmer (البالغين والأطفال)",
      description:
        "جداول تحويل دقيقة لجميع الأسنان الدائمة (32) واللبنية (20) بين أنظمة FDI (ISO 3950) و Universal (ADA) و Palmer Quadrant.",
      url: `${SITE_URL}/ar/guides/tooth-numbering-systems`,
      dateModified: "2026-12-24",
      inLanguage: "ar",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

function ConversionTable({ rows }: { rows: ToothRow[] }) {
  return (
    <div className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
      <table className="w-full text-right border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-semibold text-[#2F6F6A]">
            <th className="py-3 px-4" dir="ltr">
              FDI (ISO 3950)
            </th>
            <th className="py-3 px-4" dir="ltr">
              Universal (ADA)
            </th>
            <th className="py-3 px-4" dir="ltr">
              Palmer Quadrant
            </th>
            <th className="py-3 px-4">الاسم التشريحي للسن</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
          {rows.map((r) => (
            <tr key={r.fdi}>
              <td
                className="py-2.5 px-4 font-mono font-semibold text-[#18252B] text-right"
                dir="ltr"
              >
                {r.fdi}
              </td>
              <td
                className="py-2.5 px-4 font-mono text-[#18252B] text-right"
                dir="ltr"
              >
                #{r.universal}
              </td>
              <td
                className="py-2.5 px-4 font-mono text-[#2F6F6A] text-right"
                dir="ltr"
              >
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

export default function ArabicToothNumberingGuidePage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteChrome locale="ar" />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-12">
        <header className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-[#5F696B]">
            <Link href="/ar" className="hover:text-[#18252B]">
              الرئيسية
            </Link>
            <span>/</span>
            <Link href="/ar/dental-chart" className="hover:text-[#18252B]">
              مخطط الأسنان
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">
              دليل ترقيم الأسنان
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.2] text-[#18252B]">
            جدول مقارنة أنظمة ترقيم الأسنان: FDI و Universal و Palmer.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            جداول تحويل كاملة تربط جميع الأسنان الدائمة (32 سناً للبالغين) والأسنان اللبنية (20 سناً للأطفال) بين أنظمة الترقيم العالمية الثلاثة. يتيح دريم دينتال للأطباء التبديل بين الأنظمة الثلاثة بنقرة واحدة مع تحويل تلقائي ودقيق.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#18252B]">
            الأسنان الدائمة (32 سناً للبالغين)
          </h2>
          <ConversionTable rows={permanentTeeth} />
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#18252B]">
            الأسنان اللبنية (20 سناً للأطفال)
          </h2>
          <ConversionTable rows={primaryTeeth} />
        </section>

        <section className="bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl font-bold">
              دوّن في مخطط الأسنان بنظام FDI أو Universal أو Palmer بنقرة واحدة
            </h2>
            <p className="text-sm text-[#C2CBCD] leading-relaxed">
              يقوم دريم دينتال بترجمة أرقام الأسنان تلقائياً لجميع أفراد فريق العيادة مع الحفاظ على الاتجاه التشريحي الصحيح حتى في وضع RTL.
            </p>
          </div>
          <Link
            href="/ar/dental-chart"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            ← استكشف مخطط الأسنان
          </Link>
        </section>
      </main>

      <SiteFooter locale="ar" />
    </div>
  );
}
