import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

type SiteHeaderProps = {
  menuOpen: boolean;
  onToggleMenu: () => void;
  onRequestDemo?: () => void;
  overlayHero?: boolean;
  locale?: "en" | "ar";
  switchHref?: string;
};

const NAV_LINKS = {
  en: [
    { href: "/architecture", label: "Architecture" },
    { href: "/dental-chart", label: "Dental Chart" },
    { href: "/compare", label: "Why Us" },
    { href: "/security", label: "Security" },
    { href: "/faq", label: "FAQ" },
    { href: "/contact", label: "Contact" },
  ],
  ar: [
    { href: "/ar/architecture", label: "البنية الهجينة" },
    { href: "/ar/dental-chart", label: "مخطط الأسنان" },
    { href: "/ar/compare", label: "لماذا نحن" },
    { href: "/ar/security", label: "الأمان" },
    { href: "/ar/faq", label: "الأسئلة الشائعة" },
    { href: "/ar/contact", label: "تواصل" },
  ],
} as const;

export function SiteHeader({
  menuOpen,
  onToggleMenu,
  overlayHero = false,
  locale = "en",
  switchHref,
}: SiteHeaderProps) {
  const isAr = locale === "ar";
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const links = NAV_LINKS[locale];
  const langSwitchHref = switchHref ?? (isAr ? "/" : "/ar");
  return (
    <>
      {/* Subtle top progress indicator */}
      <div
        data-progress=""
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          height: "2px",
          width: "100%",
          transform: "scaleX(0)",
          transformOrigin: isAr ? "right center" : "left center",
          willChange: "transform",
          background: "#2F6F6A",
          zIndex: 100,
        }}
      />



      <header
        data-header=""
        {...(overlayHero ? { "data-hero-overlay": "" } : {})}
        className={`${
          overlayHero ? "fixed top-0 inset-x-0" : "sticky top-0"
        } z-40 flex items-center justify-between h-[72px] px-4 sm:px-8 lg:px-12 bg-[#F6F4EF]/85 backdrop-blur-md border-b border-[#18252B]/8 transition-colors duration-300`}
      >
        {/* Brand Wordmark */}
        <Link
          href={isAr ? "/ar" : "/"}
          className="flex items-center gap-2 select-none group"
        >
          <Image
            src="/dreamdental-wordmark.svg"
            alt={isAr ? "دريم دينتال" : "dreamdental"}
            height={144}
            width={638}
            className="h-[24px] sm:h-[26px] w-auto block transition-opacity group-hover:opacity-85"
            priority
          />
        </Link>

        {/* Desktop Navigation */}
        <nav
          data-desktop-nav=""
          className="hidden md:flex items-center gap-1 lg:gap-1.5"
        >
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="px-3 py-2 text-sm font-medium text-[#5F696B] hover:text-[#18252B] hover:bg-[#ECE9E2]/60 rounded-lg transition-colors whitespace-nowrap"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Action Button & Mobile Burger */}
        <div className="flex items-center gap-2.5">
          <Link
            href={langSwitchHref}
            hrefLang={isAr ? "en" : "ar"}
            className="hidden sm:inline-flex items-center h-9 px-3 rounded-lg border border-[#18252B]/12 bg-white/70 hover:bg-[#ECE9E2] text-[#18252B] text-xs font-semibold transition-colors"
            style={{
              fontFamily: isAr
                ? "var(--font-sans), sans-serif"
                : "var(--font-arabic-sans), var(--font-sans), sans-serif",
            }}
          >
            {isAr ? "English" : "العربية"}
          </Link>
          <Link
            href={isAr ? "/ar/contact" : "/contact"}
            className="hidden sm:inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#2F6F6A] hover:bg-[#214F4B] text-white text-sm font-medium transition-colors shadow-sm whitespace-nowrap"
          >
            <span>{isAr ? "اطلب عرضاً تجريبياً" : "Request a Demo"}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </Link>

          {/* Mobile menu trigger */}
          <button
            data-burger=""
            type="button"
            aria-label={isAr ? "القائمة" : "Menu"}
            aria-expanded={menuOpen}
            onClick={onToggleMenu}
            className="flex md:hidden w-10 h-10 items-center justify-center rounded-lg border border-[#18252B]/12 bg-white/60 hover:bg-[#ECE9E2] text-[#18252B] transition-colors"
          >
            <div className="flex flex-col gap-1.5 items-center justify-center w-5">
              <span
                className={`block h-0.5 w-4 bg-[#18252B] rounded-full transition-transform duration-200 ${
                  menuOpen ? "translate-y-2 rotate-45" : ""
                }`}
              />
              <span
                className={`block h-0.5 w-4 bg-[#18252B] rounded-full transition-opacity duration-200 ${
                  menuOpen ? "opacity-0" : ""
                }`}
              />
              <span
                className={`block h-0.5 w-4 bg-[#18252B] rounded-full transition-transform duration-200 ${
                  menuOpen ? "-translate-y-2 -rotate-45" : ""
                }`}
              />
            </div>
          </button>
        </div>
      </header>

      {/* Bismillah: Centered under the navbar when not overlaying the hero */}
      {!overlayHero && (
        <div className="w-full flex items-center justify-center pt-8 sm:pt-10 pb-2 px-4 select-none">
          <Image
            src="/bismillah.png"
            alt="Bismillah"
            width={2198}
            height={677}
            priority
            className="h-[28px] sm:h-[36px] md:h-[42px] w-auto max-w-full object-contain opacity-85 hover:opacity-100 transition-opacity"
          />
        </div>
      )}
    </>
  );
}
