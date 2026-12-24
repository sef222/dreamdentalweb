const LOCALIZED_ROUTES = [
  ["/", "/ar"],
  ["/architecture", "/ar/architecture"],
  ["/dental-chart", "/ar/dental-chart"],
  ["/compare", "/ar/compare"],
  ["/security", "/ar/security"],
  ["/faq", "/ar/faq"],
  ["/guides/tooth-numbering-systems", "/ar/guides/tooth-numbering-systems"],
  ["/contact", "/ar/contact"],
  ["/privacy", "/ar/privacy"],
  ["/terms", "/ar/terms"],
] as const;

export function getAlternateHref(
  pathname: string | null,
  targetLocale: "en" | "ar",
): string {
  const fallback = targetLocale === "ar" ? "/ar" : "/";
  if (!pathname) return fallback;

  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  for (const [enPath, arPath] of LOCALIZED_ROUTES) {
    if (normalized === enPath || normalized === arPath) {
      return targetLocale === "ar" ? arPath : enPath;
    }
  }

  return fallback;
}
