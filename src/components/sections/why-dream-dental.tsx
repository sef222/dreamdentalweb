import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Minus, X } from "lucide-react";

type WhyDreamDentalProps = {
  locale?: "en" | "ar";
};

type CellState = "yes" | "no" | "partial";

type MatrixRow = {
  feature: string;
  dreamDental: string;
  dreamState: CellState;
  cloudOnly: string;
  cloudState: CellState;
  desktopOnly: string;
  desktopState: CellState;
};

const COPY = {
  en: {
    eyebrow: "WHY DREAM DENTAL",
    titleTop: "Built differently from",
    titleAccent: "cloud-only & legacy tools.",
    lead: "Most dental software forces a compromise: slow shared cloud SaaS that stalls on clinic Wi-Fi, or fragile desktop programs trapped on one computer. Dream Dental pairs a fast local clinic server with an isolated cloud database, local X-rays, and clinic-owned encrypted backups.",
    pillars: [
      {
        num: "01",
        tag: "ARCHITECTURE",
        title: "Hybrid Local-Server + Isolated Cloud DB",
        desc: "Runs locally on your main Windows PC for responsive chairside access while storing structured records in an isolated per-clinic cloud database over TLS — no shared multi-tenant patient tables.",
      },
      {
        num: "02",
        tag: "ODONTOGRAM",
        title: "All 3 Global Charting Systems + Pediatric",
        desc: "Native FDI (11–48 / 51–85), Universal (1–32 / A–T), and Palmer Quadrant (1–8 / A–E) with one-click translation, 5 surfaces, and 12 default condition states.",
      },
      {
        num: "03",
        tag: "DATA OWNERSHIP",
        title: "Clinic-Owned AES-256-GCM Google Drive Backups",
        desc: "Optional encrypted backups sync straight to your own Google Drive (drive.file scope only) with client-side AES-256-GCM encryption and a tamper-evident deletion ledger.",
      },
      {
        num: "04",
        tag: "EGYPT & MENA",
        title: "Native Bilingual English & Arabic RTL",
        desc: "1,064 synchronized translation keys with instant RTL mirroring and medically accurate odontogram orientation regardless of display language.",
      },
      {
        num: "05",
        tag: "LAN ACCESS",
        title: "Zero-Install Multi-Device Access",
        desc: "Open on reception PCs, laptops, tablets, and phones via dreamdental.local or QR code over clinic Wi-Fi — no separate mobile app installs required.",
      },
      {
        num: "06",
        tag: "COMPLETE OS",
        title: "Clinical + Lab + Financial + HR Together",
        desc: "Lab orders separating lab cost vs. patient fee, inventory, bundle discounts, procedure-level doctor commissions, attendance, payroll, and 5 roles / 23 server-enforced permissions.",
      },
    ],
    matrixEyebrow: "HEAD-TO-HEAD COMPARISON",
    matrixTitle: "How Dream Dental compares",
    colFeature: "Capability",
    colDream: "Dream Dental (Hybrid)",
    colCloud: "Cloud-Only Dental SaaS",
    colDesktop: "Legacy Desktop-Only",
    rows: [
      {
        feature: "Database isolation",
        dreamDental: "Dedicated isolated cloud DB per clinic",
        dreamState: "yes",
        cloudOnly: "Usually shared multi-tenant tables",
        cloudState: "partial",
        desktopOnly: "Single local machine file",
        desktopState: "yes",
      },
      {
        feature: "X-ray / DICOM speed & locality",
        dreamDental: "Stored locally (up to 50 MB), instant LAN load",
        dreamState: "yes",
        cloudOnly: "Uploads & streams over clinic internet",
        cloudState: "partial",
        desktopOnly: "Local disk, often bound to one PC",
        desktopState: "partial",
      },
      {
        feature: "Multi-device tablet & phone access",
        dreamDental: "Any browser via dreamdental.local / QR",
        dreamState: "yes",
        cloudOnly: "Browser access (requires constant internet)",
        cloudState: "yes",
        desktopOnly: "Typically Windows PC only / extra licenses",
        desktopState: "no",
      },
      {
        feature: "FDI + Universal + Palmer + Primary",
        dreamDental: "All 3 systems + pediatric, 1-click switch",
        dreamState: "yes",
        cloudOnly: "Usually 1 notation or paid add-on",
        cloudState: "partial",
        desktopOnly: "Usually fixed to 1 notation",
        desktopState: "partial",
      },
      {
        feature: "Clinic-owned encrypted Drive backups",
        dreamDental: "AES-256-GCM to your own Google Drive",
        dreamState: "yes",
        cloudOnly: "Vendor-controlled backups only",
        cloudState: "no",
        desktopOnly: "Manual USB / unencrypted copy",
        desktopState: "no",
      },
      {
        feature: "Native Arabic RTL + English",
        dreamDental: "1,064 EN/AR keys, instant RTL mirroring",
        dreamState: "yes",
        cloudOnly: "Often English-only or partial RTL",
        cloudState: "partial",
        desktopOnly: "Often dated UI or single language",
        desktopState: "partial",
      },
      {
        feature: "Lab cost vs. patient fee & commissions",
        dreamDental: "Built in with procedure-level overrides",
        dreamState: "yes",
        cloudOnly: "Often requires spreadsheet reconciliation",
        cloudState: "partial",
        desktopOnly: "Basic invoicing only in many tools",
        desktopState: "partial",
      },
      {
        feature: "Brief internet drop resilience",
        dreamDental: "Browser queue + 7-day offline license cache",
        dreamState: "yes",
        cloudOnly: "Stops working immediately offline",
        cloudState: "no",
        desktopOnly: "Works locally, no cloud continuity",
        desktopState: "yes",
      },
    ] as MatrixRow[],
    ctaLabel: "Read the full comparison",
    ctaHref: "/compare",
  },
  ar: {
    eyebrow: "لماذا دريم دينتال",
    titleTop: "مختلف جذرياً عن",
    titleAccent: "الأنظمة السحابية والتقليدية.",
    lead: "معظم برامج العيادات تفرض عليك تنازلاً صعباً: إما أنظمة سحابية مشتركة وبطيئة عند ضعف الإنترنت، أو برامج سطح مكتب تقليدية محبوسة على جهاز واحد. يجمع دريم دينتال بين سيرفر محلي سريع داخل العيادة وقاعدة بيانات سحابية معزولة وتخزين محلي للأشعة ونسخ احتياطي مشفر تملكه العيادة.",
    pillars: [
      {
        num: "01",
        tag: "البنية",
        title: "سيرفر محلي + قاعدة بيانات سحابية معزولة",
        desc: "يعمل محلياً على جهاز Windows الرئيسي لسرعة الاستجابة، مع حفظ السجلات المنظمة في قاعدة بيانات سحابية معزولة لكل عيادة عبر TLS — دون جداول مرضى مشتركة.",
      },
      {
        num: "02",
        tag: "مخطط الأسنان",
        title: "الأنظمة العالمية الثلاثة + الأسنان اللبنية",
        desc: "دعم أصيل لأنظمة FDI و Universal و Palmer مع التبديل الفوري، و5 أسطح تشريحية، و12 حالة سريرية افتراضية.",
      },
      {
        num: "03",
        tag: "ملكية البيانات",
        title: "نسخ احتياطي مشفر على Google Drive الخاص بك",
        desc: "مزامنة اختيارية مباشرة إلى حساب Google Drive الخاص بالعيادة (صلاحية drive.file فقط) بتشفير AES-256-GCM من جهة العميل وسجل حذف محمي.",
      },
      {
        num: "04",
        tag: "مصر والشرق الأوسط",
        title: "ثنائية اللغة عربية RTL وإنجليزية أصيلة",
        desc: "1,064 مفتاح ترجمة متزامناً مع عكس فوري لاتجاه RTL والحفاظ على الاتجاه التشريحي الصحيح لمخطط الأسنان.",
      },
      {
        num: "05",
        tag: "الشبكة الداخلية",
        title: "وصول فوري من كل الأجهزة دون تثبيت",
        desc: "افتح النظام من أجهزة الاستقبال واللابتوب والتابلت والموبايل عبر dreamdental.local أو رمز QR دون الحاجة لتطبيق منفصل.",
      },
      {
        num: "06",
        tag: "نظام متكامل",
        title: "سريري + معمل + ماليات + موارد بشرية",
        desc: "فصل تكلفة المعمل عن رسوم المريض، المخزون، خصومات الباقات، عمولات الأطباء لكل إجراء، الحضور والرواتب، و5 أدوار بـ 23 صلاحية على السيرفر.",
      },
    ],
    matrixEyebrow: "مقارنة مباشرة",
    matrixTitle: "كيف يتفوق دريم دينتال",
    colFeature: "الميزة",
    colDream: "دريم دينتال (هجين)",
    colCloud: "أنظمة سحابية فقط",
    colDesktop: "برامج تقليدية على جهاز واحد",
    rows: [
      {
        feature: "عزل قاعدة البيانات",
        dreamDental: "قاعدة بيانات سحابية معزولة لكل عيادة",
        dreamState: "yes",
        cloudOnly: "غالباً جداول مشتركة بين عدة عيادات",
        cloudState: "partial",
        desktopOnly: "ملف محلي على جهاز واحد",
        desktopState: "yes",
      },
      {
        feature: "سرعة ومحلية الأشعة / DICOM",
        dreamDental: "تخزين محلي (حتى 50 ميجابايت) وتحميل فوري",
        dreamState: "yes",
        cloudOnly: "رفع وتحميل يستهلك سرعة الإنترنت",
        cloudState: "partial",
        desktopOnly: "محلية لكن مرتبطة بجهاز واحد غالباً",
        desktopState: "partial",
      },
      {
        feature: "الدخول من التابلت والموبايل",
        dreamDental: "أي متصفح عبر dreamdental.local / QR",
        dreamState: "yes",
        cloudOnly: "عبر المتصفح (يتطلب إنترنت مستمراً)",
        cloudState: "yes",
        desktopOnly: "Windows فقط غالباً / تراخيص إضافية",
        desktopState: "no",
      },
      {
        feature: "FDI + Universal + Palmer + اللبنية",
        dreamDental: "الأنظمة الثلاثة + الأطفال بنقرة واحدة",
        dreamState: "yes",
        cloudOnly: "نظام واحد غالباً أو إضافة مدفوعة",
        cloudState: "partial",
        desktopOnly: "غالباً نظام ترقيم ثابت واحد",
        desktopState: "partial",
      },
      {
        feature: "نسخ مشفر تملكه العيادة على Drive",
        dreamDental: "AES-256-GCM إلى Google Drive الخاص بك",
        dreamState: "yes",
        cloudOnly: "نسخ احتياطي لدى المزود فقط",
        cloudState: "no",
        desktopOnly: "نسخ يدوي على فلاشة دون تشفير",
        desktopState: "no",
      },
      {
        feature: "دعم عربي RTL وإنجليزي كامل",
        dreamDental: "1,064 مفتاح ترجمة وعكس RTL فوري",
        dreamState: "yes",
        cloudOnly: "إنجليزي فقط أو ترجمة RTL جزئية",
        cloudState: "partial",
        desktopOnly: "واجهة قديمة أو لغة واحدة غالباً",
        desktopState: "partial",
      },
      {
        feature: "فصل تكلفة المعمل وعمولات الأطباء",
        dreamDental: "مدمج مع نسب عمولة مخصصة لكل إجراء",
        dreamState: "yes",
        cloudOnly: "يتطلب جداول خارجية غالباً",
        cloudState: "partial",
        desktopOnly: "فوترة أساسية فقط في معظم البرامج",
        desktopState: "partial",
      },
      {
        feature: "المرونة عند انقطاع الإنترنت المؤقت",
        dreamDental: "قائمة انتظار بالمتصفح + سماح 7 أيام للترخيص",
        dreamState: "yes",
        cloudOnly: "يتوقف عن العمل فوراً",
        cloudState: "no",
        desktopOnly: "يعمل محلياً دون استمرارية سحابية",
        desktopState: "yes",
      },
    ] as MatrixRow[],
    ctaLabel: "اقرأ المقارنة الكاملة",
    ctaHref: "/ar/compare",
  },
} as const;

function StatusIcon({ state }: { state: CellState }) {
  if (state === "yes") {
    return (
      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#2F6F6A]/15 text-[#2F6F6A] shrink-0">
        <Check className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (state === "partial") {
    return (
      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#D9795B]/15 text-[#D9795B] shrink-0">
        <Minus className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#18252B]/10 text-[#899193] shrink-0">
      <X className="w-3.5 h-3.5" />
    </span>
  );
}

export function WhyDreamDentalSection({ locale = "en" }: WhyDreamDentalProps) {
  const c = COPY[locale];
  const isAr = locale === "ar";
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <section
      id="compare"
      className="relative py-28 sm:py-36 lg:py-44 px-4 sm:px-8 lg:px-12 bg-[#ECE9E2]/65 border-t border-[#18252B]/10"
    >
      <div className="max-w-7xl mx-auto space-y-16 sm:space-y-20">
        <div className="max-w-3xl">
          <span
            data-r=""
            className="text-xs font-mono font-semibold tracking-[0.2em] text-[#2F6F6A] uppercase block mb-4"
          >
            {c.eyebrow}
          </span>
          <h2
            data-r=""
            className="text-4xl sm:text-6xl lg:text-7xl font-normal font-serif tracking-tight text-[#18252B] leading-[1.08] mb-6 text-balance"
          >
            {c.titleTop}{" "}
            <span className="italic text-[#2F6F6A]">{c.titleAccent}</span>
          </h2>
          <p
            data-r=""
            className="text-lg sm:text-xl text-[#5F696B] leading-relaxed max-w-2xl text-balance"
          >
            {c.lead}
          </p>
        </div>

        {/* 6 Differentiators Grid */}
        <div
          data-r=""
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8"
        >
          {c.pillars.map((item) => (
            <div
              key={item.num}
              className="p-7 sm:p-8 rounded-2xl bg-white border border-[#18252B]/10 shadow-[0_18px_45px_rgba(24,37,43,0.04)] flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
                  {item.tag}
                </span>
                <span className="text-xs font-mono text-[#899193]" dir="ltr">
                  {item.num}
                </span>
              </div>
              <h3 className="text-lg font-semibold text-[#18252B]">
                {item.title}
              </h3>
              <p className="text-sm text-[#5F696B] leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Head-to-Head Comparison Matrix */}
        <div data-r="" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-mono font-semibold tracking-[0.18em] text-[#5F696B] uppercase block mb-2">
                {c.matrixEyebrow}
              </span>
              <h3 className="text-2xl sm:text-4xl font-serif text-[#18252B]">
                {c.matrixTitle}
              </h3>
            </div>
            <Link
              href={c.ctaHref}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#2F6F6A] hover:text-[#214F4B] transition-colors"
            >
              <span>{c.ctaLabel}</span>
              <ArrowIcon className="w-4 h-4" />
            </Link>
          </div>

          <div className="overflow-x-auto bg-white border border-[#18252B]/12 rounded-2xl shadow-[0_24px_60px_rgba(24,37,43,0.05)]">
            <table
              className={`w-full border-collapse text-sm ${
                isAr ? "text-right" : "text-left"
              }`}
            >
              <thead>
                <tr className="border-b border-[#18252B]/10 bg-[#F6F4EF] text-xs font-mono uppercase tracking-wider">
                  <th className="py-4 px-5 text-[#5F696B]">{c.colFeature}</th>
                  <th className="py-4 px-5 bg-[#2F6F6A] text-white font-semibold">
                    {c.colDream}
                  </th>
                  <th className="py-4 px-5 text-[#5F696B]">{c.colCloud}</th>
                  <th className="py-4 px-5 text-[#5F696B]">{c.colDesktop}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18252B]/8">
                {c.rows.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-4 px-5 font-semibold text-[#18252B] whitespace-nowrap">
                      {row.feature}
                    </td>
                    <td className="py-4 px-5 bg-[#DCEBE7]/35 text-[#18252B] font-medium">
                      <span className="flex items-start gap-2.5">
                        <StatusIcon state={row.dreamState} />
                        <span>{row.dreamDental}</span>
                      </span>
                    </td>
                    <td className="py-4 px-5 text-[#5F696B]">
                      <span className="flex items-start gap-2.5">
                        <StatusIcon state={row.cloudState} />
                        <span>{row.cloudOnly}</span>
                      </span>
                    </td>
                    <td className="py-4 px-5 text-[#5F696B]">
                      <span className="flex items-start gap-2.5">
                        <StatusIcon state={row.desktopState} />
                        <span>{row.desktopOnly}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
