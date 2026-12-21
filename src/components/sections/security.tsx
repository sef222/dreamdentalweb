const COPY = {
  en: {
    eyebrow: "DATA INTEGRITY & SECURITY",
    titleTop: "Your clinic's information,",
    titleAccent: "organised and protected.",
    lead: "A medical clinic demands absolute dependability. Dream Dental keeps clinical charts, diagnostics, and financial records disciplined, secure, and auditable.",
    pillars: [
      {
        label: "HYBRID ARCHITECTURE",
        title: "Local Clinic Server + Cloud DB",
        description:
          "Dream Dental runs locally on your clinic's main Windows PC (accessible across clinic Wi-Fi at dreamdental.local) while structured clinical and financial records live in an isolated per-clinic cloud database over TLS. Radiographs remain locally on clinic storage behind authenticated routes.",
      },
      {
        label: "ACCESS MANAGEMENT",
        title: "Role-Based Access Controls",
        description:
          "Enforce server-side access tiers across 5 built-in roles (Administrator, Dentist, Dental Assistant, Receptionist, and Office Manager) and 23 granular permissions to protect sensitive patient and financial records.",
      },
      {
        label: "ACTIVITY TRACKING",
        title: "Immutable Audit Logs",
        description:
          "Every addition to a dental chart, alteration to an appointment status, payment collected, or administrative action logs an immutable, timestamped, user-attributed audit record.",
      },
      {
        label: "ENCRYPTED BACKUPS",
        title: "Google Drive AES-256-GCM Backups",
        description:
          "Optional backups sync directly to your clinic's own Google Drive (drive.file scope only) with client-side AES-256-GCM encryption, a tamper-evident deletion ledger, and optional passphrase key escrow.",
      },
    ],
  },
  ar: {
    eyebrow: "سلامة وأمان البيانات",
    titleTop: "معلومات عيادتك،",
    titleAccent: "منظمة ومحمية.",
    lead: "تتطلب العيادة الطبية موثوقية عالية. يحافظ دريم دينتال على مخططات الأسنان والأشعة والسجلات المالية منضبطة وآمنة وقابلة للتدقيق.",
    pillars: [
      {
        label: "بنية هجينة",
        title: "سيرفر محلي للعيادة + قاعدة سحابية معزولة",
        description:
          "يعمل السيرفر محلياً على جهاز Windows الرئيسي بالعيادة (عبر dreamdental.local) بينما تُحفظ البيانات المنظمة في قاعدة بيانات سحابية معزولة لكل عيادة عبر TLS، وتبقى الأشعة محلياً خلف مسارات محمية.",
      },
      {
        label: "إدارة الصلاحيات",
        title: "التحكم في الوصول حسب الدور",
        description:
          "تطبيق صلاحيات على مستوى السيرفر عبر 5 أدوار قياسية (المدير، الطبيب، المساعد، الاستقبال، مدير العيادة) و23 صلاحية دقيقة لحماية البيانات الحساسة.",
      },
      {
        label: "تتبع النشاط",
        title: "سجلات تدقيق غير قابلة للتعديل",
        description:
          "كل تعديل في مخطط الأسنان أو حالة المواعيد أو تحصيل المدفوعات يُسجّل تلقائياً بالوقت واسم المستخدم.",
      },
      {
        label: "نسخ احتياطي مشفر",
        title: "تشفير AES-256-GCM على Google Drive",
        description:
          "مزامنة اختيارية مباشرة إلى حساب Google Drive الخاص بالعيادة (صلاحية drive.file فقط) بتشفير من جهة العميل وسجل حذف محمي ضد التلاعب.",
      },
    ],
  },
} as const;

export function Security({ locale = "en" }: { locale?: "en" | "ar" }) {
  const c = COPY[locale];
  return (
    <section
      id="security"
      className="relative py-28 sm:py-36 lg:py-44 px-4 sm:px-8 lg:px-12 max-w-7xl mx-auto border-t border-[#18252B]/10"
    >
      <div className="max-w-3xl mb-16 sm:mb-24">
        <span
          data-r=""
          className="text-xs font-mono font-semibold tracking-[0.2em] text-[#5F696B] uppercase block mb-4"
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
        className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12"
      >
        {c.pillars.map((pillar, index) => (
          <div
            key={index}
            className="p-8 sm:p-10 rounded-2xl bg-white border border-[#18252B]/12 shadow-[0_24px_60px_rgba(24,37,43,0.04)] flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[11px] font-mono font-bold tracking-widest text-[#2F6F6A] uppercase">
                  {pillar.label}
                </span>
                <span className="text-xs font-mono text-[#899193]" dir="ltr">
                  0{index + 1}
                </span>
              </div>
              <h3 className="text-xl font-semibold text-[#18252B] mb-3">
                {pillar.title}
              </h3>
              <p className="text-sm text-[#5F696B] leading-relaxed">
                {pillar.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
