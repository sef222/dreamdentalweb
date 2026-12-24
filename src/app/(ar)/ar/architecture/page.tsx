import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "البنية الهجينة: سيرفر محلي وقاعدة بيانات سحابية | دريم دينتال",
  description:
    "كيف يجمع دريم دينتال بين سيرفر محلي على جهاز Windows الرئيسي داخل العيادة (dreamdental.local) وقاعدة بيانات سحابية معزولة لكل عيادة وتخزين محلي للأشعة ونسخ احتياطي مشفر على Google Drive.",
  alternates: {
    canonical: "/ar/architecture",
    languages: {
      en: "/architecture",
      ar: "/ar/architecture",
      "x-default": "/architecture",
    },
  },
};

const rows = [
  {
    name: "السيرفر المحلي للعيادة",
    where: "جهاز Windows الرئيسي داخل العيادة",
    benefit:
      "يدير تشغيل النظام محلياً داخل العيادة ويوفر سرعة استجابة عالية عبر الشبكة الداخلية (المنافذ 80 و 4000).",
  },
  {
    name: "أجهزة الفريق (كمبيوتر، تابلت، موبايل)",
    where: "شبكة Wi-Fi الداخلية للعيادة",
    benefit:
      "الدخول عبر أي متصفح باستخدام عنوان dreamdental.local أو رمز QR بدون الحاجة لتثبيت تطبيق منفصل.",
  },
  {
    name: "قاعدة البيانات المنظمة",
    where: "قاعدة بيانات سحابية معزولة لكل عيادة (TLS)",
    benefit:
      "تحفظ بيانات المرضى، المواعيد، مخطط الأسنان، طلبات المعمل، المخزون، الفواتير، العمولات، وسجل التدقيق في 55 جدولاً معزولاً.",
  },
  {
    name: "الأشعة والملفات الطبية",
    where: "التخزين المحلي للعيادة (DreamDentalData/)",
    benefit:
      "ملفات الصور و DICOM و PDF (حتى 50 ميجابايت) تبقى محلياً ولا تستهلك باقة الإنترنت، وتُعرض عبر مسارات محمية بالصلاحيات.",
  },
  {
    name: "النسخ الاحتياطي المشفر",
    where: "حساب Google Drive الخاص بالعيادة (اختياري)",
    benefit:
      "تشفير من جهة العميل بخوارزمية AES-256-GCM قبل الرفع باستخدام صلاحية drive.file المحدودة فقط.",
  },
  {
    name: "المرونة عند انقطاع الإنترنت",
    where: "قائمة انتظار في المتصفح + ذاكرة ترخيص محلية",
    benefit:
      "تُحفظ العمليات مؤقتاً في المتصفح وتُعاد مزامنتها عند عودة الاتصال، مع فترة سماح للترخيص تصل إلى 7 أيام دون إنترنت.",
  },
];

export default function ArabicArchitecturePage() {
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
          <span className="text-[#2F6F6A] font-semibold">البنية الهجينة</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.2] text-[#18252B]">
          البنية الهجينة: سيرفر محلي داخل العيادة وقاعدة بيانات سحابية معزولة.
        </h1>
        <p className="text-lg text-[#5F696B] leading-relaxed max-w-3xl">
          يجمع دريم دينتال بين سرعة التشغيل المحلي على جهاز Windows الرئيسي داخل عيادتك وأمان العزل السحابي لبياناتك المنظمة، مع بقاء صور الأشعة داخل جهاز العيادة وإمكانية النسخ الاحتياطي المشفر إلى Google Drive.
        </p>
      </header>

      <section className="overflow-x-auto bg-white border border-[#18252B]/10 rounded-2xl shadow-sm">
        <table className="w-full text-right border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#18252B]/10 bg-[#ECE9E2]/60 text-xs font-semibold text-[#2F6F6A]">
              <th className="py-3.5 px-5">المكوّن</th>
              <th className="py-3.5 px-5">أين يعمل / يُحفظ</th>
              <th className="py-3.5 px-5">الفائدة للعيادة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#18252B]/8 text-[#5F696B]">
            {rows.map((r) => (
              <tr key={r.name}>
                <td className="py-4 px-5 font-semibold text-[#18252B] align-top whitespace-nowrap">
                  {r.name}
                </td>
                <td className="py-4 px-5 font-medium text-[#2F6F6A] align-top">
                  {r.where}
                </td>
                <td className="py-4 px-5 leading-relaxed">{r.benefit}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="bg-[#18252B] text-[#F6F4EF] rounded-2xl p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <h2 className="text-2xl font-bold">هل ترغب في تجربة النظام داخل عيادتك؟</h2>
          <p className="text-sm text-[#C2CBCD] leading-relaxed">
            تواصل مع فريقنا في القاهرة للحصول على عرض تجريبي وتسعير ترخيص هجين مخصص لعيادتك.
          </p>
        </div>
        <Link
          href="/ar/contact"
          className="inline-flex items-center px-6 py-3 rounded-lg bg-[#2F6F6A] hover:bg-[#3D8C86] text-white text-sm font-semibold transition-colors whitespace-nowrap"
        >
          تواصل معنا للأسعار
        </Link>
      </section>
      </main>
      <SiteFooter locale="ar" />
    </div>
  );
}
