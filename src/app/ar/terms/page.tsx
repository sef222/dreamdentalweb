import type { Metadata } from "next";
import Link from "next/link";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "شروط الاستخدام — دريم دينتال",
  description:
    "شروط الاستخدام لنظام دريم دينتال وخدمة النسخ الاحتياطي، بما يشمل الترخيص، الاستخدام المقبول، مسؤوليات مدير العيادة، ربط Google Drive، مفاتيح التشفير، وحدود المسؤولية.",
  alternates: {
    canonical: "/ar/terms",
    languages: {
      en: "/terms",
      ar: "/ar/terms",
      "x-default": "/terms",
    },
  },
  openGraph: {
    title: "شروط الاستخدام — دريم دينتال",
    description:
      "شروط الاستخدام لنظام دريم دينتال وخدمة النسخ الاحتياطي.",
    url: "https://dreamdental.app/ar/terms",
    siteName: "Dream Dental",
    locale: "ar_EG",
    type: "website",
  },
};

const EFFECTIVE_DATE = "22 ديسمبر 2026";
const LAST_UPDATED_DATE = "22 ديسمبر 2026";

const SECTIONS = [
  { id: "scope", title: "1. نطاق الخدمة والترخيص" },
  { id: "acceptable-use", title: "2. الاستخدام المقبول" },
  { id: "admin-resp", title: "3. مسؤوليات مدير العيادة" },
  { id: "security-creds", title: "4. أمان الحساب وجهاز العيادة" },
  { id: "google-drive", title: "5. ربط Google Drive" },
  { id: "keys", title: "6. مفاتيح التشفير والاسترداد" },
  { id: "backups", title: "7. النسخ الاحتياطي وبقاء الأشعة محلياً" },
  { id: "restore", title: "8. مخاطر الاستعادة وتطبيق المحو" },
  { id: "third-party", title: "9. الاعتماد على خدمات خارجية والعمل دون إنترنت" },
  { id: "termination", title: "10. الإيقاف والإنهاء" },
  { id: "liability", title: "11. إخلاء المسؤولية وحدودها" },
  { id: "governing-law", title: "12. القانون الحاكم والتواصل" },
] as const;

export default function ArabicTermsOfServicePage() {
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
            <span className="text-[#2F6F6A] font-semibold">شروط الاستخدام</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-serif text-[#18252B] tracking-tight leading-[1.2]">
            شروط الاستخدام
          </h1>
          <p className="text-base sm:text-lg text-[#5F696B] leading-relaxed max-w-3xl">
            تنظم هذه الشروط استخدامك لنظام <strong>دريم دينتال (Dream Dental)</strong> وخدمة{" "}
            <strong>النسخ الاحتياطي (Dream Dental Backup)</strong> المقدّمة من{" "}
            <strong>سيف رضا سافين عبد العاطي</strong> في جمهورية مصر العربية. بتثبيت سيرفر العيادة أو إنشاء حساب في البوابة أو تفعيل النسخ الاحتياطي، فإنك توافق على هذه الشروط نيابةً عن عيادتك.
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
            <Link href="/terms" hrefLang="en" className="text-[#2F6F6A] font-semibold hover:underline">
              English Version
            </Link>
          </div>
        </header>

        {/* Key Highlights */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "الملكية",
              value: "البيانات ملك لك",
              detail: "سجلات المرضى والملفات السريرية والمالية والأشعة ملك حصري لعيادتك.",
            },
            {
              label: "مفاتيح الاسترداد",
              value: "احتفظ بنسخة خارجية",
              detail: "فقدان الجهاز مع فقدان حزمة الاسترداد/عبارة المرور يمنع فك تشفير النسخ.",
            },
            {
              label: "نسخ الأشعة",
              value: "مسؤولية العيادة",
              detail: "الأشعة الأصلية تبقى محلية ولا تُرفع إلى Google Drive إطلاقاً.",
            },
            {
              label: "العمل دون إنترنت",
              value: "حتى 7 أيام",
              detail: "ذاكرة ترخيص موقّعة تحافظ على استمرارية العمل عند انقطاع الإنترنت.",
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

        {/* Terms Body */}
        <article className="bg-white border border-[#18252B]/10 rounded-2xl p-6 sm:p-10 shadow-sm space-y-10 leading-relaxed text-sm sm:text-base text-[#5F696B]">
          <section id="scope" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              1. نطاق الخدمة والترخيص
            </h2>
            <p>
              بموجب هذه الشروط وأي اتفاقية ترخيص هجين مخصصة، يمنحك دريم دينتال ترخيصاً غير حصري وغير قابل للتحويل لتشغيل سيرفر العيادة المحلي على جهاز Windows المعتمد، والوصول إليه عبر الشبكة الداخلية (<code dir="ltr" className="text-[#18252B]">dreamdental.local</code>)، والاتصال بقاعدة البيانات السحابية المعزولة الخاصة بعيادتك، واستخدام بوابة النسخ الاحتياطي.
            </p>
            <p>
              تبقى حقوق البرمجيات والعلامة التجارية مملوكة لدريم دينتال، بينما تبقى جميع بيانات المرضى والمخططات والفواتير وطلبات المعمل والأشعة ملكاً حصرياً لعيادتك.
            </p>
          </section>

          <section id="acceptable-use" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              2. الاستخدام المقبول
            </h2>
            <p>
              يُستخدم النظام فقط لإدارة عمليات عيادة الأسنان المشروعة والنسخ الاحتياطي والتحقق والاستعادة والمحو المصرّح به. يُحظر محاولة الوصول إلى بيانات أو قاعدة بيانات عيادة أخرى، أو تجاوز المصادقة أو قواعد الحماية، أو تعطيل البنية التحتية، أو رفع محتوى غير قانوني.
            </p>
          </section>

          <section id="admin-resp" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              3. مسؤوليات مدير العيادة
            </h2>
            <ul className="list-disc pr-5 space-y-2">
              <li>منح صلاحيات <code dir="ltr">owner</code> / <code dir="ltr">admin</code> في البوابة ودور <code dir="ltr">Administrator</code> محلياً للموظفين المخوّلين فقط.</li>
              <li>توزيع الصلاحيات المناسبة عبر الأدوار الخمسة (23 صلاحية) ومراجعة سجل التدقيق دورياً.</li>
              <li>الحفاظ على صلاحية وصول احتياطية للإدارة أو نقلها عند تغيّر الموظفين.</li>
              <li>التحقق من المشروعية القانونية قبل تنفيذ أي عملية محو نهائي لبيانات مريض.</li>
            </ul>
          </section>

          <section id="security-creds" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              4. أمان الحساب وجهاز العيادة
            </h2>
            <p>
              أنت مسؤول عن حماية بيانات دخول البوابة، وحساب مستخدم Windows على الجهاز الرئيسي (الذي يحمي أسرار DPAPI وشهادة Caddy)، وشبكة Wi-Fi الخاصة بالعيادة، وحساب Google المرتبط. نوصي بتفعيل تشفير Windows BitLocker على الجهاز الرئيسي وإبلاغنا فوراً عند الاشتباه بأي وصول غير مصرّح به عبر{" "}
              <a href="mailto:hello@dreamdental.app" dir="ltr" className="text-[#2F6F6A] underline inline-block">
                hello@dreamdental.app
              </a>
              .
            </p>
          </section>

          <section id="google-drive" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              5. ربط Google Drive
            </h2>
            <p>
              الربط مع Google Drive اختياري ويجب أن يتم باستخدام <strong className="text-[#18252B]">حساب Google مملوك للعيادة</strong> وليس حساباً شخصياً لموظف. العيادة مسؤولة عن مساحة التخزين وأمان الحساب، وإلغاء الصلاحية يوقف رفع النسخ السحابية أو الاستعادة منها حتى إعادة الربط.
            </p>
          </section>

          <section id="keys" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              6. مفاتيح التشفير والاسترداد
            </h2>
            <p>
              يستخدم النظام تشفيراً من جهة العميل (AES-256-GCM) ولا يمتلك دريم دينتال أي نسخة غير مشفرة من مفتاح العيادة (<code dir="ltr">BMK</code>) أو عبارة مرور الاسترداد.
            </p>
            <div className="bg-[#F6F4EF] border border-[#D9795B]/40 rounded-xl p-4 text-[#18252B] text-sm">
              <strong>تنبيه مهم:</strong> إذا فقدت جهاز العيادة الرئيسي وفقدت أيضاً كلاً من حزمة الاسترداد (<code dir="ltr">DDRK-...</code>) وعبارة المرور الاختيارية، فلن يتمكن دريم دينتال أو أي طرف ثالث من فك تشفير النسخ الاحتياطية.
            </div>
          </section>

          <section id="backups" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              7. النسخ الاحتياطي وبقاء الأشعة محلياً
            </h2>
            <ul className="list-disc pr-5 space-y-2">
              <li>لا يضمن دريم دينتال عدم انقطاع النسخ الاحتياطي أو استحالة فقدان البيانات تماماً.</li>
              <li>تعتمد النسخ المحلية على المساحة المتاحة وسلامة الجهاز، بينما تعتمد النسخ السحابية على الإنترنت وخدمات Google APIs.</li>
              <li>الأشعة الأصلية والصور المصغّرة لا تُرفع أبداً إلى Google Drive أو Firebase؛ ويجب على العيادة الاحتفاظ بنسخة خارجية مشفرة منفصلة من مجلد <code dir="ltr">DreamDentalBackup/</code> لحمايتها من أعطال الأجهزة.</li>
              <li>الاحتفاظ الافتراضي يصل إلى 5 أجيال محلياً و5 أجيال مشفرة سحابياً.</li>
            </ul>
          </section>

          <section id="restore" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              8. مخاطر الاستعادة وتطبيق المحو
            </h2>
            <p>
              تؤدي استعادة أي نسخة احتياطية إلى استبدال السجلات الحالية بالجيل المختار (مع تطبيق سجل الحذف تلقائياً لمنع عودة المرضى المحذوفين)، وبالتالي ستُستبدل أي إدخالات سريرية أو مالية سُجّلت بعد تاريخ تلك النسخة.
            </p>
          </section>

          <section id="third-party" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              9. الاعتماد على خدمات خارجية والعمل دون إنترنت
            </h2>
            <p>
              تعتمد الميزات السحابية على مزوّد قاعدة البيانات PostgreSQL المعزولة و Google Firebase و Cloudflare DNS و Google Drive APIs. وعند انقطاع الاتصال مؤقتاً، يستمر السيرفر المحلي في خدمة الأجهزة عبر قائمة الانتظار في المتصفح وذاكرة ترخيص موقّعة تصل إلى 7 أيام.
            </p>
          </section>

          <section id="termination" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              10. الإيقاف والإنهاء
            </h2>
            <p>
              يجوز لنا إيقاف أو إنهاء الوصول إلى البوابة أو الخدمات السحابية عند الإخلال الجوهري بهذه الشروط أو إساءة الاستخدام الأمني أو عدم سداد الترخيص أو بموجب التزام قانوني. ويمكنك في أي وقت فصل سيرفر العيادة وقطع ربط Google Drive مع الاحتفاظ بنسخك المحلية.
            </p>
          </section>

          <section id="liability" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              11. إخلاء المسؤولية وحدودها
            </h2>
            <p>
              دريم دينتال هو برنامج لإدارة العيادات ولا يقدّم استشارات طبية أو تشخيصاً، ولا يدّعي الحصول على شهادتي HIPAA أو SOC 2. إلى أقصى حد يسمح به القانون، تُقدَّم الخدمة &laquo;كما هي&raquo; دون ضمان عدم الانقطاع، ولا يتحمل سيف رضا سافين عبد العاطي أو المساهمون مسؤولية الأضرار غير المباشرة أو فقدان البيانات الناتج عن أعطال الأجهزة أو فقدان مفاتيح الاسترداد أو عدم نسخ الأشعة محلياً أو انقطاع خدمات الطرف الثالث.
            </p>
          </section>

          <section id="governing-law" className="space-y-3 scroll-mt-24">
            <h2 className="text-2xl font-serif text-[#18252B] border-b border-[#18252B]/10 pb-2">
              12. القانون الحاكم والتواصل
            </h2>
            <p>
              تخضع هذه الشروط لقوانين <strong className="text-[#18252B]">جمهورية مصر العربية</strong>، دون الإخلال بأي قواعد آمرة لحماية المستهلك أو البيانات الشخصية. قد نحدّث هذه الشروط بنشر نسخة محدّثة مع تغيير تاريخ &laquo;آخر تحديث&raquo;.
            </p>
            <div className="bg-[#F6F4EF] border border-[#18252B]/10 rounded-xl p-5 text-sm text-[#18252B] space-y-1">
              <p><strong>المشغّل:</strong> سيف رضا سافين عبد العاطي (القاهرة، مصر)</p>
              <p>
                <strong>للتواصل:</strong>{" "}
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
                <Link href="/ar/privacy" className="text-[#2F6F6A] underline">
                  سياسة الخصوصية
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
