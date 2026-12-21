import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "الأمان والصلاحيات والنسخ الاحتياطي المشفر على Google Drive | دريم دينتال",
  description:
    "كيف يحمي دريم دينتال بيانات عيادة الأسنان: عزل قاعدة بيانات لكل عيادة، 5 أدوار و23 صلاحية مُطبَّقة على السيرفر، سجل تدقيق، وتشفير AES-256-GCM للنسخ الاحتياطي على Google Drive.",
  alternates: {
    canonical: "/ar/security",
    languages: {
      en: "/security",
      ar: "/ar/security",
      "x-default": "/security",
    },
  },
};

const roles = [
  { role: "المدير العام (Administrator)", access: "جميع الصلاحيات الـ 23، إدارة المستخدمين، وسجل التدقيق، وحذف المرضى والمواعيد." },
  { role: "طبيب الأسنان (Dentist)", access: "المرضى، المواعيد، مخطط الأسنان، خطط العلاج، الإجراءات، الأشعة، طلبات المعمل، عرض المخزون والتقارير." },
  { role: "مساعد طبيب الأسنان (Dental Assistant)", access: "المرضى، المواعيد، مخطط الأسنان، عرض خطط العلاج، الأشعة، طلبات المعمل، وعرض المخزون." },
  { role: "الاستقبال (Receptionist)", access: "المرضى، المواعيد، الفواتير والتحصيل المالي، وعرض طلبات المعمل والمخزون." },
  { role: "مدير العيادة (Office Manager)", access: "المرضى، المواعيد، عرض الأشعة، طلبات المعمل، المخزون، الماليات، التقارير، وإعدادات العيادة." },
];

export default function ArabicSecurityPage() {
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
          <span className="text-[#2F6F6A] font-semibold">الأمان</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.2] text-[#18252B]">
          الأمان، الصلاحيات، والنسخ الاحتياطي المشفر على Google Drive.
        </h1>
        <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
          تحصل كل عيادة على قاعدة بيانات سحابية معزولة تماماً عن غيرها، مع تطبيق 23 صلاحية على مستوى السيرفر عبر 5 أدوار قياسية، وحفظ صور الأشعة محلياً داخل العيادة، وإتاحة نسخ احتياطي اختياري مشفر بتقنية AES-256-GCM إلى حساب Google Drive الخاص بالعيادة.
        </p>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 space-y-2.5">
          <h2 className="text-lg font-bold text-[#18252B]">تشفير Google Drive من جهة العميل</h2>
          <p className="text-sm text-[#5F696B] leading-relaxed">
            يستخدم الربط الاختياري صلاحية <span className="font-mono text-xs text-[#18252B]" dir="ltr">drive.file</span> المحدودة (وصول إلى مجلد النسخ الاحتياطي الخاص بالبرنامج فقط) مع تشفير AES-256-GCM قبل رفع أي ملف، وسجل حذف محمي ضد التلاعب.
          </p>
        </div>
        <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 space-y-2.5">
          <h2 className="text-lg font-bold text-[#18252B]">حماية الحسابات وسجل التدقيق</h2>
          <p className="text-sm text-[#5F696B] leading-relaxed">
            تشفير كلمات المرور بـ Argon2/Bcrypt، كوكيز جلسة HttpOnly، استعلامات SQL محمية من الحقن، وسجل تدقيق غير قابل للتعديل يوثّق المستخدم والوقت والتغيير لكل عملية حساسة.
          </p>
        </div>
      </section>

      <section className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-8 space-y-4 shadow-sm">
        <h2 className="text-2xl font-bold text-[#18252B]">الأدوار القياسية الخمسة</h2>
        <div className="divide-y divide-[#18252B]/8">
          {roles.map((r) => (
            <div key={r.role} className="py-3.5 space-y-1">
              <h3 className="font-semibold text-[#18252B]">{r.role}</h3>
              <p className="text-sm text-[#5F696B]">{r.access}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-[#18252B]/12 rounded-2xl p-6 sm:p-8 space-y-3">
        <h2 className="text-xl font-bold text-[#18252B]">توصيات عملية لتأمين العيادة</h2>
        <p className="text-sm text-[#5F696B] leading-relaxed">
          يدمج دريم دينتال بروتوكول HTTPS محلياً تلقائياً عبر Caddy (بشهادة Root CA فريدة لكل عيادة وتحويل 80←443 وصفحة <span className="font-mono text-xs text-[#18252B]" dir="ltr">/cert</span> لتثبيت الشهادة لمرة واحدة على التابلت والهواتف). ولا يدّعي دريم دينتال الحصول على شهادتي HIPAA أو SOC 2. نوصي العيادات بتفعيل تشفير القرص Windows BitLocker على الجهاز الرئيسي، واستخدام شبكة Wi-Fi مخصصة للعيادة منفصلة عن شبكة الضيوف، ومراجعة النسخ الاحتياطية على Google Drive بانتظام.
        </p>
      </section>
      </main>
      <SiteFooter locale="ar" />
    </div>
  );
}
