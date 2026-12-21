import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";

const COPY = {
  en: {
    eyebrow: "THE DISCONNECTED CLINIC",
    titleStart: "A clinic shouldn't need ",
    titleAccent: "five systems",
    titleEnd: " to run.",
    lead: "When patient histories live in one place, appointments in another, and billing in spreadsheets, chairside time is lost to reconciliation. Dream Dental unifies the entire practice under one calm, coherent architecture.",
    fragHeader: "Fragmented Workflows",
    fragBadge: "Manual Friction",
    fragmentedPoints: [
      {
        label: "PATIENT RECORDS",
        reality:
          "Stored in isolated folders, requiring manual paperwork for every visit.",
      },
      {
        label: "APPOINTMENTS",
        reality:
          "Scheduled via messaging apps or paper diaries without clinical context.",
      },
      {
        label: "DENTAL IMAGING",
        reality:
          "Saved in external software, requiring chairside window switching during treatment.",
      },
      {
        label: "FINANCES & BILLING",
        reality:
          "Reconciled manually through spreadsheets and standalone card machines.",
      },
      {
        label: "LAB ORDERS & SUPPLIES",
        reality:
          "Tracked on whiteboards, risking forgotten fabrication deadlines.",
      },
    ],
    fragResult: "Result: Lost clinical hours & fragmented patient care",
    fragCount: "5+ disconnected tools",
    resBadge: "THE RESOLUTION",
    resTitle: "Dream Dental connects them.",
    resLead:
      "From the moment a patient checks in to anatomical dental charting, diagnostic radiograph review, and final invoice settlement — every record is updated continuously in real time.",
    unifiedPoints: [
      "A single source of truth for every patient profile, note, and medical alert",
      "Live chairside dental charting (FDI, Palmer & Universal) directly linked to procedures and fee schedules",
      "High-resolution radiograph viewing inside the clinical charting workflow",
      "Automated invoicing, split payments, and clinician revenue tracking",
    ],
    resFoot: "One Unified Workspace",
    resLink: "See the workflow",
  },
  ar: {
    eyebrow: "العيادة المشتتة",
    titleStart: "العيادة لا ينبغي أن تحتاج إلى ",
    titleAccent: "خمسة أنظمة",
    titleEnd: " لتعمل.",
    lead: "عندما تكون ملفات المرضى في مكان، والمواعيد في مكان آخر، والحسابات في جداول متفرقة، يضيع وقت الطبيب في المطابقة اليدوية. يوحّد دريم دينتال العيادة كاملةً في بنية واحدة هادئة ومترابطة.",
    fragHeader: "سير عمل مشتت",
    fragBadge: "احتكاك يدوي",
    fragmentedPoints: [
      {
        label: "سجلات المرضى",
        reality: "محفوظة في ملفات منفصلة وتتطلب أوراقاً متكررة في كل زيارة.",
      },
      {
        label: "المواعيد",
        reality: "مُجدولة عبر تطبيقات المراسلة أو الدفاتر الورقية بلا سياق سريري.",
      },
      {
        label: "الأشعة والتصوير",
        reality: "محفوظة في برامج خارجية تضطر الطبيب للتنقل بين النوافذ أثناء العلاج.",
      },
      {
        label: "الماليات والفواتير",
        reality: "تتم تسويتها يدوياً عبر جداول إكسل وأجهزة دفع منفصلة.",
      },
      {
        label: "طلبات المعمل والمخزون",
        reality: "تُتابَع على سبورات أو ورق، ما يعرّض مواعيد التسليم للنسيان.",
      },
    ],
    fragResult: "النتيجة: ضياع وقت سريري وتشتت رعاية المرضى",
    fragCount: "5+ أدوات منفصلة",
    resBadge: "الحل المتكامل",
    resTitle: "دريم دينتال يربطها معاً.",
    resLead:
      "من لحظة تسجيل دخول المريض إلى مخطط الأسنان التشريحي ومراجعة الأشعة وإصدار الفاتورة النهائية — يتحدّث كل سجل لحظياً في مكان واحد.",
    unifiedPoints: [
      "مرجع موحّد لكل ملف مريض وملاحظاته وتنبيهاته الطبية",
      "مخطط أسنان فوري (FDI و Palmer و Universal) مرتبط مباشرةً بالإجراءات والأسعار",
      "عرض صور الأشعة عالية الدقة داخل مسار التخطيط السريري مباشرةً",
      "فوترة تلقائية ودفع مجزأ وتتبع إيرادات وعمولات الأطباء",
    ],
    resFoot: "مساحة عمل موحّدة",
    resLink: "استعرض سير العمل",
  },
} as const;

export function ProblemSection({ locale = "en" }: { locale?: "en" | "ar" }) {
  const c = COPY[locale];
  const ArrowIcon = locale === "ar" ? ArrowLeft : ArrowRight;

  return (
    <section
      id="problem"
      className="relative py-28 sm:py-36 lg:py-44 px-4 sm:px-8 lg:px-12 max-w-7xl mx-auto border-t border-[#18252B]/10"
    >
      {/* Editorial Lead */}
      <div className="max-w-3xl mb-16 sm:mb-24">
        <span
          data-r=""
          className="text-xs font-semibold tracking-[0.2em] text-[#D9795B] uppercase block mb-4 font-mono"
        >
          {c.eyebrow}
        </span>
        <h2
          data-r=""
          className="text-4xl sm:text-6xl lg:text-7xl font-normal font-serif tracking-tight text-[#18252B] leading-[1.08] mb-6 sm:mb-8 text-balance"
        >
          {c.titleStart}
          <span className="italic text-[#2F6F6A]">{c.titleAccent}</span>
          {c.titleEnd}
        </h2>
        <p
          data-r=""
          className="text-lg sm:text-xl text-[#5F696B] leading-relaxed max-w-2xl text-balance"
        >
          {c.lead}
        </p>
      </div>

      {/* Typographic Split: Fragmentation vs. Connection */}
      <div
        data-r=""
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-stretch"
      >
        {/* Fragmented */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#18252B]/12 p-6 sm:p-10 lg:p-12 shadow-[0_24px_60px_rgba(24,37,43,0.06)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-6 mb-6 border-b border-[#18252B]/8">
              <span className="text-xs font-mono font-semibold tracking-wider text-[#899193] uppercase">
                {c.fragHeader}
              </span>
              <span className="text-xs text-[#D9795B] font-medium font-mono">
                {c.fragBadge}
              </span>
            </div>

            <div className="space-y-5">
              {c.fragmentedPoints.map((item, idx) => (
                <div
                  key={idx}
                  className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-6 pb-4 border-b border-[#18252B]/6 last:border-0 last:pb-0"
                >
                  <span className="text-xs font-mono font-bold tracking-wider text-[#18252B] uppercase shrink-0 sm:w-44">
                    {item.label}
                  </span>
                  <span className="text-sm text-[#5F696B] leading-relaxed">
                    {item.reality}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-[#18252B]/8 text-xs text-[#899193] flex items-center justify-between">
            <span>{c.fragResult}</span>
            <span className="font-mono">{c.fragCount}</span>
          </div>
        </div>

        {/* Solution */}
        <div className="lg:col-span-5 bg-[#2F6F6A] text-white rounded-2xl p-6 sm:p-10 lg:p-12 flex flex-col justify-between shadow-[0_24px_60px_rgba(33,79,75,0.2)]">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono tracking-widest uppercase mb-8 text-[#DCEBE7]">
              <span>{c.resBadge}</span>
            </div>

            <h3 className="text-3xl sm:text-4xl lg:text-5xl font-normal font-serif leading-[1.1] mb-6 text-balance">
              {c.resTitle}
            </h3>

            <p className="text-sm sm:text-base text-[#DCEBE7]/90 leading-relaxed mb-8">
              {c.resLead}
            </p>

            <ul className="space-y-4">
              {c.unifiedPoints.map((point, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#DCEBE7] shrink-0 mt-0.5" />
                  <span className="text-sm text-white/95 leading-relaxed">
                    {point}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-10 pt-6 border-t border-white/15 flex items-center justify-between">
            <span className="text-xs text-[#DCEBE7]/80 font-mono uppercase tracking-wider">
              {c.resFoot}
            </span>
            <a
              href="#workflow"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white hover:text-[#DCEBE7] transition-colors"
            >
              <span>{c.resLink}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
