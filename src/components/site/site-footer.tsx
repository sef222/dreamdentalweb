import Image from "next/image";
import Link from "next/link";

type SiteFooterProps = {
  locale?: "en" | "ar";
};

const FOOTER_DATA = {
  en: {
    brandAlt: "dreamdental",
    homeHref: "/",
    summary:
      "Hybrid local-server and cloud-database dental clinic management software built for Egypt and MENA. Runs locally over clinic LAN with an isolated cloud database, local X-ray storage, bilingual EN/AR RTL, and AES-256-GCM Google Drive backups.",
    groups: [
      {
        heading: "CLINICAL MODULES",
        links: [
          { href: "/dental-chart", label: "Dental Chart (Odontogram)" },
          { href: "/guides/tooth-numbering-systems", label: "Tooth Numbering Guide" },
          { href: "/#workflow", label: "Patient Workflow" },
          { href: "/#appointments", label: "Appointments & Scheduling" },
          { href: "/#imaging", label: "Clinical Imaging" },
          { href: "/#operations", label: "Lab Orders & Operations" },
          { href: "/#financial", label: "Financial Management" },
        ],
      },
      {
        heading: "PLATFORM",
        links: [
          { href: "/architecture", label: "Hybrid Architecture" },
          { href: "/compare", label: "Why Dream Dental" },
          { href: "/security", label: "Security & Backups" },
          { href: "/faq", label: "FAQ" },
          { href: "/ar", label: "العربية (Egypt & MENA)" },
          { href: "/llms.txt", label: "llms.txt" },
        ],
      },
      {
        heading: "COMPANY",
        links: [
          { href: "/contact", label: "Contact / Pricing" },
          { href: "/contact", label: "Request a Demo" },
          { href: "/privacy", label: "Privacy Policy" },
          { href: "/terms", label: "Terms of Service" },
        ],
      },
    ],
    copyright: "© 2026 Dream Dental. All rights reserved.",
    tagline: "Purpose-built dental healthcare technology · Cairo, Egypt",
  },
  ar: {
    brandAlt: "دريم دينتال",
    homeHref: "/ar",
    summary:
      "نظام إدارة عيادات الأسنان ببنية هجينة صُمّم لمصر والشرق الأوسط. يعمل على سيرفر محلي داخل العيادة مع قاعدة بيانات سحابية معزولة وتخزين محلي للأشعة ودعم كامل للعربية (RTL) ونسخ احتياطي مشفر على Google Drive.",
    groups: [
      {
        heading: "الوحدات السريرية",
        links: [
          { href: "/ar/dental-chart", label: "مخطط الأسنان التفاعلي" },
          { href: "/guides/tooth-numbering-systems", label: "دليل ترقيم الأسنان (EN)" },
          { href: "/ar#workflow", label: "سير عمل المريض" },
          { href: "/ar#appointments", label: "المواعيد والجدولة" },
          { href: "/ar#imaging", label: "الأشعة والتشخيص" },
          { href: "/ar#operations", label: "طلبات المعمل والمخزون" },
          { href: "/ar#financial", label: "الإدارة المالية والرواتب" },
        ],
      },
      {
        heading: "المنصة",
        links: [
          { href: "/ar/architecture", label: "البنية الهجينة" },
          { href: "/ar/compare", label: "لماذا دريم دينتال" },
          { href: "/ar/security", label: "الأمان والنسخ الاحتياطي" },
          { href: "/ar/faq", label: "الأسئلة الشائعة" },
          { href: "/", label: "English Version" },
          { href: "/llms.txt", label: "llms.txt" },
        ],
      },
      {
        heading: "الشركة",
        links: [
          { href: "/ar/contact", label: "تواصل معنا / الأسعار" },
          { href: "/ar/contact", label: "اطلب عرضاً تجريبياً" },
          { href: "/ar/privacy", label: "سياسة الخصوصية" },
          { href: "/ar/terms", label: "شروط الاستخدام" },
        ],
      },
    ],
    copyright: "© 2026 دريم دينتال (Dream Dental). جميع الحقوق محفوظة.",
    tagline: "تقنية متخصصة لإدارة عيادات الأسنان · القاهرة، مصر",
  },
} as const;

function FootLinkGroup({
  heading,
  links,
}: {
  heading: string;
  links: readonly { href: string; label: string }[];
}) {
  return (
    <div className="flex flex-col gap-3">
      <span className="text-xs font-semibold tracking-wider text-[#2F6F6A] uppercase font-mono">
        {heading}
      </span>
      <div className="flex flex-col gap-2.5">
        {links.map((link, i) => (
          <a
            key={`${link.href}-${link.label}-${i}`}
            href={link.href}
            className="text-sm text-[#5F696B] hover:text-[#18252B] transition-colors duration-150"
          >
            {link.label}
          </a>
        ))}
      </div>
    </div>
  );
}

export function SiteFooter({ locale = "en" }: SiteFooterProps) {
  const data = FOOTER_DATA[locale];
  return (
    <footer className="relative border-t border-[#18252B]/10 bg-[#F6F4EF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-12">
          <div className="lg:col-span-2 flex flex-col gap-4">
            <Link href={data.homeHref} className="inline-block">
              <Image
                src="/dreamdental-wordmark.svg"
                alt={data.brandAlt}
                height={144}
                width={638}
                className="h-[24px] w-auto block"
              />
            </Link>
            <p className="text-sm text-[#5F696B] leading-relaxed max-w-sm">
              {data.summary}
            </p>
          </div>

          {data.groups.map((g) => (
            <FootLinkGroup key={g.heading} heading={g.heading} links={g.links} />
          ))}
        </div>

        <div className="mt-16 pt-8 border-t border-[#18252B]/8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#899193]">
          <span>{data.copyright}</span>
          <span>{data.tagline}</span>
        </div>
      </div>
    </footer>
  );
}
