import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";
import { WhyDreamDentalSection } from "@/components/sections/why-dream-dental";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title:
    "لماذا دريم دينتال — مقارنة مع البرامج السحابية وبرامج سطح المكتب التقليدية",
  description:
    "قارن بين دريم دينتال (البنية الهجينة) والبرامج السحابية فقط وبرامج سطح المكتب التقليدية: عزل قاعدة البيانات، سرعة الأشعة المحلية، أنظمة الترقيم الثلاثة، والنسخ الاحتياطي المشفر على Google Drive.",
  alternates: {
    canonical: "/ar/compare",
    languages: {
      en: "/compare",
      ar: "/ar/compare",
      "x-default": "/compare",
    },
  },
  openGraph: {
    title:
      "لماذا دريم دينتال — مقارنة مع البرامج السحابية وبرامج سطح المكتب التقليدية",
    description:
      "مقارنة واضحة توضّح ما يميّز دريم دينتال لعيادات ومراكز الأسنان في مصر والشرق الأوسط.",
    url: `${SITE_URL}/ar/compare`,
    siteName: "Dream Dental",
    locale: "ar_EG",
    type: "article",
  },
};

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
          name: "المقارنة",
          item: `${SITE_URL}/ar/compare`,
        },
      ],
    },
    {
      "@type": "Article",
      headline:
        "مقارنة دريم دينتال مع الأنظمة السحابية فقط وبرامج سطح المكتب التقليدية",
      url: `${SITE_URL}/ar/compare`,
      dateModified: "2026-12-21",
      inLanguage: "ar",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default function ArabicComparePage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteChrome locale="ar" />

      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 pt-14 sm:pt-20 pb-4 space-y-4">
          <div className="flex items-center gap-2 text-xs text-[#5F696B]">
            <Link href="/ar" className="hover:text-[#18252B]">
              الرئيسية
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">لماذا دريم دينتال</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif tracking-tight leading-[1.2] text-[#18252B] max-w-4xl">
            ما الذي يميّز دريم دينتال عن غيره من برامج عيادات الأسنان.
          </h1>
          <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            صُمّم دريم دينتال خصيصاً لعيادات مصر والشرق الأوسط التي تريد سرعة التشغيل المحلي داخل العيادة مع عزل سحابي لبياناتها، وملكية كاملة للنسخ الاحتياطية المشفرة، وتجربة عربية (RTL) متكاملة.
          </p>
        </div>

        <WhyDreamDentalSection locale="ar" />

        <section className="max-w-5xl mx-auto px-4 sm:px-8 py-16 sm:py-20 space-y-6">
          <h2 className="text-2xl sm:text-4xl font-serif text-[#18252B]">
            متى تنتقل العيادات إلى دريم دينتال؟
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-2.5">
              <h3 className="text-lg font-semibold text-[#18252B]">
                تجاوز قيود الأنظمة السحابية فقط
              </h3>
              <p className="text-sm text-[#5F696B] leading-relaxed">
                الأنظمة السحابية فقط تجعل الأشعة وكل نقرة داخل العيادة رهينة سرعة الإنترنت، وتجمع العيادات غالباً في جداول مشتركة، ونادراً ما توفر نسخاً احتياطياً مشفراً على Google Drive الخاص بالعيادة أو دعم RTL متكاملاً.
              </p>
            </div>
            <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-2.5">
              <h3 className="text-lg font-semibold text-[#18252B]">
                تجاوز قيود برامج سطح المكتب القديمة
              </h3>
              <p className="text-sm text-[#5F696B] leading-relaxed">
                البرامج القديمة تحبس البيانات داخل جهاز الاستقبال، وتفتقر للوصول عبر المتصفح من التابلت والموبايل، وتدعم نظام ترقيم واحداً فقط غالباً، وتعتمد على النسخ اليدوي غير المشفر.
              </p>
            </div>
          </div>

          <div className="mt-8 bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl font-serif">
                هل تريد عرضاً تجريبياً مقارناً لعيادتك؟
              </h2>
              <p className="text-sm text-[#C2CBCD] leading-relaxed">
                نوفر ترخيصاً هجيناً مخصصاً لكل عيادة. تواصل مع فريقنا في القاهرة لمعرفة الأسعار وجولة مباشرة داخل النظام.
              </p>
            </div>
            <Link
              href="/ar/contact"
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              ← تواصل معنا للأسعار
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter locale="ar" />
    </div>
  );
}
