import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "سياسة الخصوصية — دريم دينتال",
  description:
    "كيف يتعامل دريم دينتال وخدمة النسخ الاحتياطي مع بيانات العيادة عبر السيرفر المحلي وقاعدة البيانات السحابية المعزولة وتخزين الأشعة المحلي والنسخ الاحتياطي المشفر على Google Drive.",
  alternates: {
    canonical: "/ar/privacy",
    languages: {
      en: "/privacy",
      ar: "/ar/privacy",
      "x-default": "/privacy",
    },
  },
  openGraph: {
    title: "سياسة الخصوصية — دريم دينتال",
    description:
      "سياسة الخصوصية لنظام دريم دينتال وخدمة النسخ الاحتياطي المشفر على Google Drive.",
    url: "https://dreamdental.app/ar/privacy",
    siteName: "Dream Dental",
    locale: "ar_EG",
    type: "website",
  },
};

const EFFECTIVE_DATE = "22 ديسمبر 2026";
const LAST_UPDATED_DATE = "22 ديسمبر 2026";

const SECTIONS = [
  { id: "roles", title: "1. البنية الهجينة ومسؤولية البيانات" },
  { id: "data-map", title: "2. أين تُحفظ بيانات العيادة؟" },
  { id: "admin-data", title: "3. بيانات مدير العيادة والترخيص" },
  { id: "local-storage", title: "4. التخزين المحلي والأسرار" },
  { id: "portal-firebase", title: "5. بوابة النسخ الاحتياطي (Firebase)" },
  { id: "google-drive", title: "6. ربط Google Drive عبر OAuth 2.0" },
  { id: "xray-locality", title: "7. بقاء الأشعة والصور محلياً" },
  { id: "limited-use", title: "8. سياسة الاستخدام المحدود من Google" },
  { id: "encryption", title: "9. التشفير والمفاتيح والصلاحيات" },
  { id: "retention", title: "10. الاحتفاظ بالنسخ ومحو بيانات المرضى" },
  { id: "compliance", title: "11. القانون المطبق والشفافية" },
  { id: "changes-contact", title: "12. التعديلات والتواصل" },
] as const;

export default function ArabicPrivacyPolicyPage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col">
      <SiteChrome locale="ar" />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-14 sm:py-20 space-y-10">
        {/* Page Header */}
        <header className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-[#5F696B]">
            <Link href="/ar" className="hover:text-[#18252B]">
              الرئيسية
            </Link>
            <span>/</span>
            <span className="text-[#2F6F6A] font-semibold">سياسة الخصوصية</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-serif text-[#18252B] tracking-tight leading-[1.2]">
            سياسة الخصوصية
          </h1>
          <p className="text-base sm:text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            توضّح هذه السياسة كيف يتعامل نظام <strong>دريم دينتال (Dream Dental)</strong> وخدمة{" "}
            <strong>النسخ الاحتياطي (Dream Dental Backup)</strong>، التي يطوّرها ويشغّلها{" "}
            <strong>سيف رضا سافين عبد العاطي</strong> في جمهورية مصر العربية، مع البيانات عبر السيرفر المحلي داخل العيادة، وقاعدة البيانات السحابية المعزولة، وبوابة النسخ الاحتياطي، والربط الاختياري مع Google Drive.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5F696B] pt-1">
            <span>
              <strong className="text-[#18252B]">تاريخ السريان:</strong> {EFFECTIVE_DATE}
            </span>
            <span>·</span>
            <span>
              <strong className="text-[#18252B]">آخر تحديث:</strong> {LAST_UPDATED_DATE}
            </span>
            <span>·</span>
            <Link href="/privacy" hrefLang="en" className="text-[#2F6F6A] font-semibold hover:underline">
              English Version
            </Link>
          </div>
        </header>

        {/* Key Guarantees Summary */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "متحكم البيانات",
              value: "عيادتك",
              detail: "تمتلك كل عيادة بيانات مرضاها وسجلاتها السريرية والمالية بالكامل.",
            },
            {
              label: "الأشعة و DICOM",
              value: "محلية فقط",
              detail: "ملفات الأشعة والصور المصغّرة و PDF لا تغادر جهاز العيادة إطلاقاً.",
            },
            {
              label: "قاعدة البيانات",
              value: "معزولة لكل عيادة",
              detail: "قاعدة PostgreSQL مستقلة عبر TLS بدون جداول مرضى مشتركة.",
            },
            {
              label: "نسخ Google Drive",
              value: "AES-256-GCM",
              detail: "اختياري ومشفر من جهة العميل بصلاحية drive.file المحدودة فقط.",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-white border border-[#18252B]/10 rounded-2xl p-5 shadow-sm space-y-1.5"
            >
              <span className="text-[11px] font-semibold text-[#2F6F6A] block">
                {item.label}
              </span>
              <div className="text-lg font-semibold text-[#18252B]">{item.value}</div>
              <p className="text-xs text-[#5F696B] leading-relaxed">{item.detail}</p>
            </div>
          ))}
        </section>

        {/* Quick Navigation */}
        <nav
          aria-label="فهرس المحتويات"
          className="bg-white border border-[#18252B]/10 rounded-2xl p-5 sm:p-6 shadow-sm"
        >
          <span className="text-xs font-semibold text-[#2F6F6A] block mb-3">
            المحتويات
          </span>
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-sm text-[#5F696B]">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="hover:text-[#2F6F6A] transition-colors">
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* Policy Body */}
        <article className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-10 shadow-sm space-y-10 leading-relaxed text-sm sm:text-base text-[#5F696B]">
          <section id="roles" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              1. البنية الهجينة ومسؤولية البيانات
            </h2>
            <p>
              يعمل دريم دينتال ببنية هجينة تجمع بين السرعة ووضوح ملكية البيانات. يشغّل كل مركز أو عيادة سيرفر دريم دينتال محلياً على جهاز Windows الرئيسي عبر الشبكة الداخلية للعيادة (
              <code dir="ltr" className="text-[#18252B]">dreamdental.local</code>) مع HTTPS محلي مدمج عبر Caddy (شهادة Root CA فريدة لكل عيادة تُثبَّت مرة واحدة عبر{" "}
              <code dir="ltr" className="text-[#18252B]">/cert</code>).
            </p>
            <p>
              تُعد <strong className="text-[#18252B]">العيادة هي المتحكم في البيانات</strong> لجميع سجلات المرضى، ومخطط الأسنان، وخطط العلاج، والوصفات الطبية، وطلبات المعمل، والفواتير، ورواتب الموظفين، والأشعة. ويعمل دريم دينتال فقط كمزوّد برمجيات ومعالج تقني محدود لإدارة التراخيص وبوابة النسخ الاحتياطي.
            </p>
          </section>

          <section id="data-map" className="space-y-4 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              2. أين تُحفظ بيانات العيادة؟
            </h2>
            <div className="overflow-x-auto border border-[#18252B]/10 rounded-xl">
              <table className="w-full text-right border-collapse text-sm">
                <thead>
                  <tr className="bg-[#ECE9E2]/60 border-b border-[#18252B]/10 text-xs font-semibold text-[#2F6F6A]">
                    <th className="py-3 px-4">الموقع</th>
                    <th className="py-3 px-4">ما الذي يُحفظ</th>
                    <th className="py-3 px-4">ما لا يُحفظ هنا إطلاقاً</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#18252B]/8">
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      جهاز العيادة الرئيسي (محلياً)
                    </td>
                    <td className="py-3.5 px-4">
                      الأشعة الأصلية و DICOM و PDF والصور المصغّرة (<code dir="ltr" className="text-xs text-[#18252B]">DreamDentalData/</code>)، النسخ الاحتياطية المحلية المشفرة، مفاتيح التشفير المحمية بـ DPAPI، توكن Google OAuth، وسجل الحذف.
                    </td>
                    <td className="py-3.5 px-4">بيانات أي عيادة أخرى.</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      قاعدة بيانات سحابية معزولة (TLS)
                    </td>
                    <td className="py-3.5 px-4">
                      قاعدة PostgreSQL مستقلة لكل عيادة (55 جدولاً): المرضى، المواعيد، مخطط الأسنان، الخطط العلاجية، طلبات المعمل، المخزون، الفواتير، العمولات، الرواتب، سجل التدقيق، والبيانات الوصفية للأشعة.
                    </td>
                    <td className="py-3.5 px-4">ملفات الأشعة/DICOM الخام أو الصور المصغّرة أو بيانات عيادات أخرى.</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      بوابة النسخ الاحتياطي (Firebase)
                    </td>
                    <td className="py-3.5 px-4">
                      إيميلات المديرين والأدوار، معرّف العيادة، بيانات ربط السيرفر، جدولة النسخ، حالة النسخ المنقّاة، بصمة سجل الحذف، ونسخة اختيارية مشفرة من مفتاح الاسترداد بـ Argon2id.
                    </td>
                    <td className="py-3.5 px-4">سجلات المرضى، المخططات، الأشعة، أرشيفات النسخ الاحتياطي، المفاتيح غير المشفرة، أو توكنات OAuth.</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 font-semibold text-[#18252B] align-top whitespace-nowrap">
                      Google Drive الخاص بالعيادة (اختياري)
                    </td>
                    <td className="py-3.5 px-4">
                      نسخ قاعدة بيانات مشفرة بـ AES-256-GCM (<code dir="ltr" className="text-xs text-[#18252B]">db.archive.enc</code>)، وملفات manifest مشفرة، وسجل حذف مشفر داخل مجلد <code dir="ltr" className="text-xs text-[#18252B]">DreamDental_Backups_&lt;clinicId&gt;</code>.
                    </td>
                    <td className="py-3.5 px-4">الأشعة، DICOM، الصور، PDF، بيانات غير مشفرة، أو مفاتيح فك التشفير.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="admin-data" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              3. بيانات مدير العيادة والترخيص
            </h2>
            <p>عند تسجيل العيادة أو ربط سيرفرها، نجمع فقط البيانات الإدارية اللازمة لتشغيل الحساب والترخيص:</p>
            <ul className="list-disc pr-5 space-y-2">
              <li><strong className="text-[#18252B]">بيانات حساب البوابة:</strong> البريد الإلكتروني، كلمة المرور (تُدار عبر Firebase Authentication)، حالة التحقق من البريد، والاسم الظاهر الاختياري.</li>
              <li><strong className="text-[#18252B]">بيانات العيادة والعضوية:</strong> اسم العيادة، المعرّف الفريد (<code dir="ltr">cln_...</code>)، الدور (<code dir="ltr">owner</code> أو <code dir="ltr">admin</code>)، وعناوين تسليم الإدارة.</li>
              <li><strong className="text-[#18252B]">بيانات ربط السيرفر والترخيص:</strong> معرّف السيرفر، معرّف جهاز Windows مُجزّأ (hash)، تاريخ الربط، معرّف مصادقة خاص بالسيرفر، وذاكرة ترخيص موقّعة تعمل دون إنترنت حتى 7 أيام.</li>
            </ul>
          </section>

          <section id="local-storage" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              4. التخزين المحلي والأسرار
            </h2>
            <ul className="list-disc pr-5 space-y-2">
              <li><strong className="text-[#18252B]">أجيال النسخ المحلية:</strong> تُحفظ داخل <code dir="ltr">DreamDentalBackup/generations/</code> وتشمل نسخة قاعدة بيانات مشفرة وأرشيف أشعة محلي مشفر فقط.</li>
              <li><strong className="text-[#18252B]">المفاتيح والتوكنات:</strong> يُحفظ المفتاح الرئيسي للنسخ (<code dir="ltr">BMK</code>) وتوكن Google OAuth وبيانات ربط البوابة حصرياً على جهاز العيادة تحت <code dir="ltr">%APPDATA%\DreamDental\backup-secrets\</code>، ومشفرة بـ <strong>Windows DPAPI</strong>.</li>
              <li><strong className="text-[#18252B]">سجل الحذف المستقل:</strong> يُحفظ خارج أرشيفات النسخ تحت <code dir="ltr">%APPDATA%\DreamDental\backup-ledger\</code> ومشفر بـ <code dir="ltr">HKDF-SHA256</code> + AES-256-GCM، ويستخدم رموز <code dir="ltr">HMAC-SHA256</code> دون أي أسماء أو أرقام مرضى واضحة.</li>
              <li><strong className="text-[#18252B]">قائمة الانتظار دون إنترنت:</strong> يحتفظ المتصفح بقائمة مؤقتة للعمليات عند انقطاع الإنترنت ثم يُعيد مزامنتها تلقائياً عند عودة الاتصال.</li>
            </ul>
          </section>

          <section id="portal-firebase" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              5. بوابة النسخ الاحتياطي (Firebase)
            </h2>
            <p>
              تعمل بوابة النسخ الاحتياطي على Firebase Authentication و Cloud Firestore (منطقة <code dir="ltr">me-central1</code>) كطبقة تحكم خالية تماماً من بيانات المرضى. لا يتم حفظ أي سجلات مرضى أو مخططات أو أشعة أو أرشيفات نسخ أو مفاتيح غير مشفرة أو توكنات OAuth في Firebase.
            </p>
          </section>

          <section id="google-drive" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              6. ربط Google Drive عبر OAuth 2.0
            </h2>
            <p>
              الربط مع Google Drive اختياري تماماً ويتم عبر تدفق OAuth 2.0 Authorization Code + PKCE من جهاز العيادة مباشرة باستخدام حساب Google مملوك للعيادة:
            </p>
            <ul className="list-disc pr-5 space-y-2">
              <li><strong className="text-[#18252B]">صلاحية <code dir="ltr">drive.file</code>:</strong> تمنح وصولاً فقط لمجلد <code dir="ltr">DreamDental_Backups_&lt;clinicId&gt;</code> والملفات المشفرة التي ينشئها البرنامج، دون أي قدرة على قراءة أو تعديل أو حذف بقية ملفات Google Drive.</li>
              <li><strong className="text-[#18252B]">صلاحيتا <code dir="ltr">openid</code> و <code dir="ltr">email</code>:</strong> لعرض البريد الإلكتروني للحساب المتصل فقط.</li>
              <li><strong className="text-[#18252B]">الملفات المرفوعة:</strong> فقط <code dir="ltr">db.archive.enc</code> و <code dir="ltr">cloud-manifest.json.enc</code> و <code dir="ltr">deletion-ledger.enc</code>، وجميعها مشفرة محلياً بـ AES-256-GCM قبل الرفع.</li>
            </ul>
          </section>

          <section id="xray-locality" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              7. بقاء الأشعة والصور محلياً
            </h2>
            <p>
              <strong className="text-[#18252B]">ملفات الأشعة الأصلية والصور المصغّرة والملاحظات لا تغادر جهاز العيادة إطلاقاً.</strong> يمنع دريم دينتال رفع أي ملفات DICOM (<code dir="ltr">.dcm</code>) أو JPEG أو PNG أو TIFF أو WebP أو PDF أو مجلد <code dir="ltr">DreamDentalData/</code> أو <code dir="ltr">local-imaging.archive.enc</code> إلى Google Drive أو Firebase.
            </p>
          </section>

          <section id="limited-use" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              8. سياسة الاستخدام المحدود لبيانات Google APIs
            </h2>
            <p>
              يلتزم استخدام دريم دينتال ونقل المعلومات الواردة من Google APIs بسياسة{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#2F6F6A] underline hover:text-[#214F4B]"
              >
                Google API Services User Data Policy
              </a>{" "}
              بما يشمل متطلبات <strong>الاستخدام المحدود (Limited Use)</strong>: نستخدم بيانات Google فقط لتقديم وظائف النسخ الاحتياطي والتحقق والاستعادة والمحو التي يطلبها مدير العيادة، ولا نبيعها أبداً، ولا نستخدمها للإعلانات أو تدريب نماذج الذكاء الاصطناعي، ولا يطلع أي عنصر بشري على محتوى Google Drive.
            </p>
          </section>

          <section id="encryption" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              9. التشفير والمفاتيح والصلاحيات
            </h2>
            <ul className="list-disc pr-5 space-y-2">
              <li><strong className="text-[#18252B]">تشفير النسخ الاحتياطية:</strong> AES-256-GCM بمفتاح بيانات عشوائي (DEK) لكل ملف و IV بطول 96-بت و AAD يربط الملف بالعيادة، وتُغلّف المفاتيح بـ BMK المحمي بـ DPAPI أو بحزمة الاسترداد (<code dir="ltr">DDRK-...</code>) أو عبارة مرور اختيارية مشفرة بـ Argon2id.</li>
              <li><strong className="text-[#18252B]">أمان التطبيق:</strong> تجزئة كلمات المرور بـ Argon2/Bcrypt، كوكيز جلسة <code dir="ltr">HttpOnly</code>، استعلامات SQL محمية من الحقن، 5 أدوار و23 صلاحية مُطبقة على السيرفر، وسجل تدقيق غير قابل للتعديل.</li>
            </ul>
          </section>

          <section id="retention" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              10. الاحتفاظ بالنسخ ومحو بيانات المرضى
            </h2>
            <ul className="list-disc pr-5 space-y-2">
              <li><strong className="text-[#18252B]">الاحتفاظ بـ 5 أجيال:</strong> يحتفظ النظام افتراضياً بما يصل إلى 5 أجيال محلياً و5 أجيال مشفرة في Google Drive، مع حذف الأقدم نهائياً (دون المرور بسلة المهملات) بعد التحقق من الجيل الجديد.</li>
              <li><strong className="text-[#18252B]">المحو النهائي للمريض:</strong> عند تنفيذ محو نهائي من قِبل مدير مخوّل (بعد التأكد من التوافق مع قوانين حفظ السجلات الطبية والضريبية)، تُحذف السجلات والملفات المحلية المؤهلة، وتُنقّى بيانات التدقيق، ويُسجَّل رمز <code dir="ltr">HMAC-SHA256</code> في سجل الحذف، وتُطهّر النسخ المتأثرة محلياً وسحابياً ثم يُنشأ جيل نسخ نظيف. وعند أي استعادة مستقبلية يُطبّق سجل الحذف تلقائياً لمنع عودة السجل المحذوف.</li>
            </ul>
          </section>

          <section id="compliance" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              11. القانون المطبق والشفافية
            </h2>
            <p>
              يُشغّل النظام من <strong className="text-[#18252B]">جمهورية مصر العربية</strong>. قد تخضع العيادات العاملة في مصر لـ{" "}
              <strong>قانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020</strong> وقوانين حفظ السجلات الطبية المحلية، كما تلتزم العيادات في الدول الأخرى بقوانينها المحلية.
            </p>
            <p>
              ولا يدّعي دريم دينتال الحصول على شهادتي HIPAA أو SOC 2. نوصي بتفعيل Windows BitLocker على جهاز العيادة الرئيسي، وفصل شبكة Wi-Fi الخاصة بالعيادة عن شبكة الضيوف، ومراجعة النسخ الاحتياطية وحزمة الاسترداد بانتظام.
            </p>
          </section>

          <section id="changes-contact" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              12. التعديلات والتواصل
            </h2>
            <p>
              قد نحدّث هذه السياسة من وقت لآخر، مع تحديث تاريخ &laquo;آخر تحديث&raquo; في أعلى الصفحة.
            </p>
            <div className="bg-[#F6F4EF] border border-[#18252B]/10 rounded-xl p-5 text-sm text-[#18252B] space-y-1">
              <p><strong>المشغّل:</strong> سيف رضا سافين عبد العاطي (القاهرة، مصر)</p>
              <p>
                <strong>الخصوصية والدعم:</strong>{" "}
                <a href="mailto:hello@dreamdental.app" dir="ltr" className="text-[#2F6F6A] underline hover:text-[#214F4B] inline-block">
                  hello@dreamdental.app
                </a>{" "}
                ·{" "}
                <a href="mailto:seif.safina27@gmail.com" dir="ltr" className="text-[#2F6F6A] underline hover:text-[#214F4B] inline-block">
                  seif.safina27@gmail.com
                </a>
              </p>
              <p className="text-xs text-[#5F696B] pt-1">
                راجع أيضاً{" "}
                <Link href="/ar/terms" className="text-[#2F6F6A] underline">
                  شروط الاستخدام
                </Link>{" "}
                و{" "}
                <Link href="/ar/security" className="text-[#2F6F6A] underline">
                  صفحة الأمان
                </Link>
                .
              </p>
            </div>
          </section>
        </article>
      </main>

      <SiteFooter locale="ar" />
    </div>
  );
}
