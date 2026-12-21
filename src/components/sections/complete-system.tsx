const COPY = {
  en: {
    eyebrow: "ARCHITECTURAL SYSTEM OVERVIEW",
    titleTop: "One system.",
    titleAccent: "Every department.",
    lead: "Designed as a hybrid local-server and cloud-database clinical operating system for dental practices across Egypt and MENA. Clinical charting, front-desk bookings, lab logistics, and executive bookkeeping share one cohesive data architecture across 55 relational tables and 100 API endpoints.",
    departments: [
      {
        category: "CLINICAL",
        description:
          "Chairside patient care, anatomical charting, and diagnostic evaluation.",
        modules: [
          { name: "Patients", detail: "Centralized EHR with clinical alerts and personal history" },
          { name: "Appointments", detail: "Multi-operatory chair scheduling and live queue tracking" },
          { name: "Procedures", detail: "Standardized dental procedure codes and chair duration" },
          { name: "Treatment Plans", detail: "Phased restorative plans with itemized patient estimates" },
          {
            name: "Dental Chart",
            detail:
              "FDI (11–48 / 51–85), Palmer (1–8 / A–E) & Universal (1–32 / A–T) odontogram with 5-surface mapping & 12 condition states",
          },
          { name: "X-Ray Viewer", detail: "Local high-resolution radiographic & DICOM diagnostic inspection" },
        ],
      },
      {
        category: "OPERATIONS",
        description:
          "Practice inventory replenishment, fabrication tracking, and chairside supplies.",
        modules: [
          { name: "Lab Orders", detail: "Tracking prosthetic cases from impression to seat with cost separation" },
          { name: "Inventory", detail: "Stock levels, replenishment thresholds, and material checks" },
        ],
      },
      {
        category: "BUSINESS",
        description:
          "Practice financial health, automated billing, and clinician performance.",
        modules: [
          { name: "Financial", detail: "Itemized invoices, split payments, and revenue ledgers" },
          { name: "Payroll", detail: "Clinician production tracking and commission accounting" },
          { name: "Reports", detail: "Executive practice analytics and operational throughput" },
        ],
      },
      {
        category: "SYSTEM",
        description:
          "Security governance, staff permissions, compliance auditing, and practice settings.",
        modules: [
          { name: "Users", detail: "5 built-in roles & 23 server-enforced permissions" },
          { name: "Attendance", detail: "Staff shift schedules and practice attendance logging" },
          { name: "Audit Logs", detail: "Immutable records of patient record and billing updates" },
          { name: "Settings", detail: "Operatory setup, bilingual EN/AR RTL, and clinic defaults" },
        ],
      },
    ],
  },
  ar: {
    eyebrow: "نظرة معمارية شاملة",
    titleTop: "نظام واحد.",
    titleAccent: "لكل قسم في العيادة.",
    lead: "مصمم كنظام تشغيل سريري هجين (سيرفر محلي + قاعدة بيانات سحابية معزولة) لعيادات الأسنان في مصر والشرق الأوسط. يجمع مخطط الأسنان والحجوزات والمعمل والمحاسبة في بنية موحّدة عبر 55 جدولاً و100 نقطة نهاية برمجية.",
    departments: [
      {
        category: "السريري",
        description: "رعاية المريض، التخطيط التشريحي، والتقييم التشخيصي.",
        modules: [
          { name: "المرضى", detail: "سجل طبي مركزي مع تنبيهات الحساسية والأمراض المزمنة" },
          { name: "المواعيد", detail: "جدولة متعددة الكراسي وتتبع لحظي للانتظار" },
          { name: "الإجراءات", detail: "أكواد إجراءات قياسية ومدد زمنية وباقات علاجية" },
          { name: "خطط العلاج", detail: "خطط علاج مرحلية مع تقديرات مالية مفصّلة" },
          {
            name: "مخطط الأسنان",
            detail:
              "أنظمة FDI و Palmer و Universal للبالغين والأطفال مع 5 أسطح و12 حالة سريرية",
          },
          { name: "عارض الأشعة", detail: "فحص محلي عالي الدقة لصور الأشعة وملفات DICOM" },
        ],
      },
      {
        category: "التشغيل",
        description: "مراقبة المخزون، وتتبع التركيبات، والمستلزمات.",
        modules: [
          { name: "طلبات المعمل", detail: "متابعة الحالات من الطبعة حتى التسليم وفصل التكلفة" },
          { name: "المخزون", detail: "مستويات المخزون وتنبيهات النقص وفحص الخامات" },
        ],
      },
      {
        category: "الأعمال",
        description: "الصحة المالية للعيادة، الفوترة، وأداء الأطباء.",
        modules: [
          { name: "الماليات", detail: "فواتير مفصّلة ودفع مجزأ ودفاتر إيرادات" },
          { name: "الرواتب والعمولات", detail: "تتبع إنتاجية الأطباء وحساب العمولات" },
          { name: "التقارير", detail: "تحليلات تنفيذية ومؤشرات أداء العيادة" },
        ],
      },
      {
        category: "النظام",
        description: "الحوكمة الأمنية، صلاحيات الفريق، التدقيق، والإعدادات.",
        modules: [
          { name: "المستخدمون", detail: "5 أدوار قياسية و23 صلاحية مُطبَّقة على السيرفر" },
          { name: "الحضور والانصراف", detail: "مناوبات الموظفين وسجلات الحضور اليومية" },
          { name: "سجل التدقيق", detail: "سجلات غير قابلة للتعديل لكل تعديل طبي أو مالي" },
          { name: "الإعدادات", detail: "تهيئة الغرف، اللغة العربية RTL/الإنجليزية، وتفضيلات العيادة" },
        ],
      },
    ],
  },
} as const;

export function CompleteSystem({ locale = "en" }: { locale?: "en" | "ar" }) {
  const c = COPY[locale];
  return (
    <section
      id="system"
      className="relative py-28 sm:py-36 lg:py-44 px-4 sm:px-8 lg:px-12 max-w-7xl mx-auto border-t border-[#18252B]/10"
    >
      <div className="max-w-3xl mb-16 sm:mb-24">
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
          {c.titleTop}
          <br />
          <span className="italic text-[#2F6F6A]">{c.titleAccent}</span>
        </h2>
        <p
          data-r=""
          className="text-lg sm:text-xl text-[#5F696B] leading-relaxed max-w-2xl text-balance"
        >
          {c.lead}
        </p>
      </div>

      <div
        data-r=""
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12"
      >
        {c.departments.map((dept, idx) => (
          <div
            key={idx}
            className="flex flex-col border-t border-[#18252B]/15 pt-8"
          >
            <div className="mb-8">
              <span className="text-xs font-mono font-bold tracking-[0.2em] text-[#2F6F6A] uppercase block mb-3">
                {dept.category}
              </span>
              <p className="text-xs text-[#5F696B] leading-relaxed">
                {dept.description}
              </p>
            </div>

            <div className="space-y-6">
              {dept.modules.map((mod, mIdx) => (
                <div
                  key={mIdx}
                  className="pb-4 border-b border-[#18252B]/6 last:border-0 last:pb-0"
                >
                  <h3 className="text-sm font-semibold text-[#18252B] mb-1">
                    {mod.name}
                  </h3>
                  <p className="text-xs text-[#899193] leading-normal">
                    {mod.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
