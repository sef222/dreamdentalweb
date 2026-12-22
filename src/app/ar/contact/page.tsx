import type { Metadata } from "next";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";
import { Mail, MapPin } from "lucide-react";

export const metadata: Metadata = {
  title: "تواصل معنا — دريم دينتال",
  description:
    "هل لديك أسئلة حول تشغيل دريم دينتال داخل عيادتك؟ تواصل معنا مباشرة عبر أي من قنواتنا الرسمية.",
  alternates: {
    canonical: "/ar/contact",
    languages: {
      en: "/contact",
      ar: "/ar/contact",
      "x-default": "/contact",
    },
  },
  openGraph: {
    title: "تواصل معنا — دريم دينتال",
    description:
      "هل لديك أسئلة حول تشغيل دريم دينتال داخل عيادتك؟ تواصل معنا مباشرة عبر أي من قنواتنا الرسمية.",
    url: "https://dreamdental.app/ar/contact",
    siteName: "Dream Dental",
    locale: "ar_EG",
    type: "website",
  },
};

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export default function ArabicContactPage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] flex flex-col">
      <SiteChrome locale="ar" />

      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 py-20 sm:py-28">
        <div className="max-w-xl w-full text-center space-y-10">
          <div>
            <span className="text-xs font-semibold tracking-wider text-[#2F6F6A] uppercase font-mono block mb-3">
              استفسارات مباشرة
            </span>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#18252B] mb-4">
              تواصل معنا
            </h1>
            <p className="text-base sm:text-lg text-[#5F696B] leading-relaxed text-balance">
              هل لديك أسئلة حول تشغيل دريم دينتال داخل عيادتك أو طلب عرض تجريبي؟ تواصل معنا مباشرة عبر أي من قنواتنا.
            </p>
          </div>

          <div className="space-y-4 text-right">
            <a
              href="mailto:hello@dreamdental.app"
              className="group bg-white border border-[#18252B]/10 rounded-2xl p-6 flex items-center justify-between gap-4 shadow-sm hover:border-[#2F6F6A]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F6F6A]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#2F6F6A]/10 text-[#2F6F6A] flex items-center justify-center flex-shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#899193] tracking-wider uppercase block">
                    البريد الإلكتروني
                  </span>
                  <span
                    dir="ltr"
                    className="text-base font-semibold text-[#18252B] group-hover:text-[#2F6F6A] transition-colors inline-block"
                  >
                    hello@dreamdental.app
                  </span>
                </div>
              </div>
              <span className="text-xs text-[#2F6F6A] font-medium hidden sm:inline group-hover:-translate-x-0.5 transition-transform">
                ← راسلنا
              </span>
            </a>

            <a
              href="https://instagram.com/dreamdental.exe"
              target="_blank"
              rel="noopener noreferrer"
              className="group bg-white border border-[#18252B]/10 rounded-2xl p-6 flex items-center justify-between gap-4 shadow-sm hover:border-[#D9795B]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9795B]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#D9795B]/10 text-[#D9795B] flex items-center justify-center flex-shrink-0">
                  <InstagramIcon className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#899193] tracking-wider uppercase block">
                    إنستغرام
                  </span>
                  <span
                    dir="ltr"
                    className="text-base font-semibold text-[#18252B] group-hover:text-[#D9795B] transition-colors inline-block"
                  >
                    @dreamdental.exe
                  </span>
                </div>
              </div>
              <span className="text-xs text-[#D9795B] font-medium hidden sm:inline group-hover:-translate-x-0.5 transition-transform">
                ← تابعنا
              </span>
            </a>

            <div className="bg-white border border-[#18252B]/10 rounded-2xl p-6 flex items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#54799A]/10 text-[#54799A] flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-[#899193] tracking-wider uppercase block">
                    المقر الرئيسي
                  </span>
                  <span className="text-base font-medium text-[#18252B]">
                    القاهرة، مصر
                  </span>
                </div>
              </div>
              <span className="text-xs text-[#899193] font-mono" dir="ltr">
                UTC+2
              </span>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter locale="ar" />
    </div>
  );
}
