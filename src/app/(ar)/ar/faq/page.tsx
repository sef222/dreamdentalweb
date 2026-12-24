import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title: "الأسئلة الشائعة — دريم دينتال لإدارة عيادات الأسنان",
  description:
    "إجابات مباشرة حول برنامج دريم دينتال في مصر والشرق الأوسط: السيرفر المحلي وقاعدة البيانات السحابية، الأسعار، انقطاع الإنترنت، دعم العربية RTL، مخطط الأسنان، الأشعة، والعمولات.",
  alternates: {
    canonical: "/ar/faq",
    languages: {
      en: "/faq",
      ar: "/ar/faq",
      "x-default": "/faq",
    },
  },
};

const faqs = [
  {
    q: "ما هو دريم دينتال ولمن صُمم؟",
    a: "دريم دينتال نظام متكامل لإدارة عيادات ومراكز طب الأسنان تم تطويره في القاهرة، مصر ليخدم العيادات في مصر ومنطقة الشرق الأوسط وشمال أفريقيا.",
  },
  {
    q: "هل يعمل البرنامج محلياً أم سحابياً؟",
    a: "يعمل ببنية هجينة: السيرفر الرئيسي يعمل محلياً على جهاز Windows داخل العيادة (وتصل إليه باقي الأجهزة عبر dreamdental.local)، بينما تُحفظ البيانات المنظمة في قاعدة بيانات سحابية معزولة لكل عيادة، وتبقى صور الأشعة محلياً داخل جهاز العيادة.",
  },
  {
    q: "كم سعر دريم دينتال؟",
    a: "يعتمد دريم دينتال على ترخيص هجين مخصص حسب حجم واحتياجات العيادة. تواصل معنا عبر hello@dreamdental.app أو صفحة التواصل لمعرفة الأسعار وحجز عرض تجريبي.",
  },
  {
    q: "هل يدعم البرنامج اللغة العربية واتجاه RTL بالكامل؟",
    a: "نعم، يدعم اللغتين العربية والإنجليزية بـ 1,064 مفتاح ترجمة متزامن وتبديل فوري لاتجاه RTL بخط IBM Plex Sans Arabic مع الحفاظ على الاتجاه التشريحي الصحيح لمخطط الأسنان.",
  },
  {
    q: "ماذا يحدث عند انقطاع الإنترنت لفترة قصيرة؟",
    a: "تُحفظ العمليات الجديدة مؤقتاً في المتصفح وتُرسل تلقائياً فور عودة الاتصال، كما يتضمن الترخيص المرتبط بالجهاز فترة سماح تصل إلى 7 أيام دون اتصال. أما قراءة ومزامنة جميع بيانات السجل فتتطلب اتصالاً بقاعدة البيانات السحابية.",
  },
  {
    q: "هل تُرفع صور الأشعة إلى السحابة؟",
    a: "افتراضياً لا؛ تبقى ملفات الأشعة و DICOM و PDF (حتى 50 ميجابايت للملف) محلياً داخل مجلد DreamDentalData/ على جهاز العيادة. وعند تفعيل النسخ الاحتياطي الاختياري على Google Drive تُشفّر الملفات أولاً بخوارزمية AES-256-GCM.",
  },
  {
    q: "ما أنظمة ترقيم الأسنان المدعومة؟",
    a: "يدعم الأنظمة العالمية الثلاثة: FDI (11–48 / 51–85) و Universal (1–32 / A–T) و Palmer (1–8 / A–E) مع التبديل الفوري بينها و5 أسطح تشريحية و12 حالة سريرية افتراضية.",
  },
  {
    q: "هل يشمل طلبات المعمل والمخزون وعمولات الأطباء والرواتب؟",
    a: "نعم، يتتبع طلبات المعمل مع فصل تكلفة المعمل عن سعر المريض، ويدير المخزون وتنبيهات النقص، ويحسب خصومات الباقات وعمولات الأطباء وحضور الموظفين وكشوف الرواتب.",
  },
  {
    q: "هل بيانات عيادتي معزولة عن باقي العيادات؟",
    a: "نعم، تعتمد البنية على قاعدة بيانات منفصلة لكل عيادة ولا توجد جداول مرضى مشتركة بين العيادات.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  inLanguage: "ar",
  url: `${SITE_URL}/ar/faq`,
  mainEntity: faqs.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.a,
    },
  })),
};

export default function ArabicFaqPage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col">
      <SiteChrome locale="ar" />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="space-y-4">
        <div className="flex items-center gap-2 text-xs text-[#5F696B]">
          <Link href="/ar" className="hover:text-[#18252B]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="text-[#2F6F6A] font-semibold">الأسئلة الشائعة</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.2] text-[#18252B]">
          الأسئلة الشائعة.
        </h1>
        <p className="text-lg text-[#5F696B] leading-relaxed">
          إجابات واضحة حول تشغيل دريم دينتال في مصر والشرق الأوسط، الأمان، الأشعة، الترقيم السني، والترخيص.
        </p>
      </header>

      <section className="divide-y divide-[#18252B]/10 bg-white border border-[#18252B]/10 rounded-2xl shadow-sm px-6 sm:px-8">
        {faqs.map((item) => (
          <div key={item.q} className="py-6 space-y-2">
            <h2 className="text-lg font-bold text-[#18252B]">{item.q}</h2>
            <p className="text-sm sm:text-base text-[#5F696B] leading-relaxed">
              {item.a}
            </p>
          </div>
        ))}
      </section>
      </main>
      <SiteFooter locale="ar" />
    </div>
  );
}
