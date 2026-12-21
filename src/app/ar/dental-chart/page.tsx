import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "مخطط الأسنان التفاعلي — أنظمة FDI و Universal و Palmer | دريم دينتال",
  description:
    "مخطط أسنان تفاعلي للبالغين والأطفال يدعم أنظمة FDI (11–48 / 51–85) و Universal (1–32 / A–T) و Palmer (1–8 / A–E) مع 5 أسطح تشريحية و12 حالة سريرية افتراضية.",
  alternates: {
    canonical: "/ar/dental-chart",
    languages: {
      en: "/dental-chart",
      ar: "/ar/dental-chart",
      "x-default": "/dental-chart",
    },
  },
};

const conditions = [
  "سليم (Healthy)",
  "تسوس (Caries / Cavity) — يدعم الأسطح",
  "حشو / ترميم (Filled / Restoration) — يدعم الأسطح",
  "تاج (Crown)",
  "علاج جذور (Root Canal)",
  "مفقود (Missing)",
  "خطة خلع (Extraction Planned)",
  "زراعة (Implant)",
  "جسر (Bridge)",
  "كسر (Fracture) — يدعم الأسطح",
  "متابعة ومراقبة (Watch / Monitor) — يدعم الأسطح",
  "سن لبني (Deciduous / Primary)",
];

export default function ArabicDentalChartPage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col">
      <SiteChrome locale="ar" />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-12">
      <header className="space-y-4">
        <div className="flex items-center gap-2 text-xs text-[#5F696B]">
          <Link href="/ar" className="hover:text-[#18252B]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="text-[#2F6F6A] font-semibold">مخطط الأسنان</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.2] text-[#18252B]">
          مخطط الأسنان التفاعلي بأنظمة FDI و Universal و Palmer.
        </h1>
        <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
          يتيح دريم دينتال التبديل الفوري بين أنظمة ترقيم الأسنان العالمية الثلاثة للأسنان الدائمة واللبنية، مع تسجيل الأسطح التشريحية الخمسة (M, D, O, B, L) و12 حالة سريرية افتراضية، مع الحفاظ على الاتجاه التشريحي الصحيح حتى في وضع اللغة العربية (RTL).
        </p>
      </header>

      <section className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
        <table className="w-full text-right border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-semibold text-[#2F6F6A]">
              <th className="py-3.5 px-5">النظام</th>
              <th className="py-3.5 px-5">الأسنان الدائمة (البالغين)</th>
              <th className="py-3.5 px-5">الأسنان اللبنية (الأطفال)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
            <tr>
              <td className="py-4 px-5 font-semibold text-[#18252B]">FDI (ISO 3950)</td>
              <td className="py-4 px-5 font-mono text-xs text-[#18252B]" dir="ltr">
                11–18 · 21–28 · 31–38 · 41–48
              </td>
              <td className="py-4 px-5 font-mono text-xs text-[#2F6F6A]" dir="ltr">
                51–55 · 61–65 · 71–75 · 81–85
              </td>
            </tr>
            <tr>
              <td className="py-4 px-5 font-semibold text-[#18252B]">Universal (ADA)</td>
              <td className="py-4 px-5 font-mono text-xs text-[#18252B]" dir="ltr">
                1–16 (علوي) · 17–32 (سفلي)
              </td>
              <td className="py-4 px-5 font-mono text-xs text-[#2F6F6A]" dir="ltr">
                A–J (علوي) · K–T (سفلي)
              </td>
            </tr>
            <tr>
              <td className="py-4 px-5 font-semibold text-[#18252B]">Palmer / Quadrant</td>
              <td className="py-4 px-5 font-mono text-xs text-[#18252B]" dir="ltr">
                TR · TL · BL · BR (1–8)
              </td>
              <td className="py-4 px-5 font-mono text-xs text-[#2F6F6A]" dir="ltr">
                TR · TL · BL · BR (A–E)
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-4">
        <h2 className="text-2xl font-bold text-[#18252B]">الحالات السريرية الافتراضية (12 حالة)</h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm text-[#5F696B]">
          {conditions.map((c) => (
            <li
              key={c}
              className="px-4 py-2.5 rounded-lg bg-[#F6F4EF] border border-[#18252B]/8 text-[#18252B]"
            >
              {c}
            </li>
          ))}
        </ul>
        <p className="text-sm text-[#5F696B] pt-2">
          لمراجعة جدول التحويل الكامل لكل الأسنان (32 دائماً و20 لبنياً)، راجع{" "}
          <Link
            href="/guides/tooth-numbering-systems"
            className="text-[#2F6F6A] font-semibold underline underline-offset-4"
          >
            دليل مقارنة أنظمة ترقيم الأسنان (EN)
          </Link>
          .
        </p>
      </section>
      </main>
      <SiteFooter locale="ar" />
    </div>
  );
}
