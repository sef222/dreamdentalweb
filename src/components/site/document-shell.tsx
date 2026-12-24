import type { Metadata } from "next";
import { El_Messiri, Instrument_Serif, Manrope, Readex_Pro } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "@/app/globals.css";

const instrumentSerif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const elMessiri = El_Messiri({
  variable: "--font-arabic-serif",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const readexPro = Readex_Pro({
  variable: "--font-arabic-sans",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const SITE_URL = "https://dreamdental.app";
const OG_IMAGE = "/hero/dashboard-screen.jpg";

export const sharedIcons: Metadata["icons"] = {
  icon: [
    { url: "/favicon.ico?v=3" },
    { url: "/favicon.svg?v=3", type: "image/svg+xml" },
    { url: "/favicon.png?v=3", type: "image/png" },
  ],
  apple: [{ url: "/apple-icon.png?v=3" }],
};

export const enRootMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Dream Dental — Clinic Management Software for Egypt & MENA",
  description:
    "Hybrid local-server and cloud-database dental clinic management software built for Egypt and MENA. Unifies patients, appointments, FDI/Universal/Palmer charting, local X-rays, lab orders, finances, and Arabic/English RTL workflows.",
  keywords: [
    "dental clinic management software Egypt",
    "dental software MENA",
    "Arabic dental software RTL",
    "hybrid dental clinic software",
    "local server cloud database dental EHR",
    "dental charting",
    "odontogram",
    "FDI tooth notation",
    "Palmer dental notation",
    "Universal numbering system",
    "primary tooth charting",
    "pediatric odontogram",
    "dental x-ray viewer DICOM",
    "dental lab order tracking",
    "doctor commission dental software",
    "encrypted Google Drive dental backup",
  ],
  alternates: {
    canonical: "/",
    languages: {
      en: "/",
      ar: "/ar",
      "x-default": "/",
    },
  },
  openGraph: {
    title: "Dream Dental — Clinic Management Software for Egypt & MENA",
    description:
      "Local clinic server with isolated cloud database, local X-ray storage, 3-system odontogram (FDI, Universal, Palmer), bilingual EN/AR RTL interface, and AES-256-GCM Google Drive backups.",
    url: SITE_URL,
    siteName: "Dream Dental",
    type: "website",
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 675,
        alt: "Dream Dental clinic management workspace",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Dream Dental — Clinic Management Software for Egypt & MENA",
    description:
      "Hybrid local-server + cloud-DB dental clinic OS with FDI/Universal/Palmer charting, local X-rays, Arabic RTL, and encrypted Google Drive backups.",
    images: [OG_IMAGE],
  },
  icons: sharedIcons,
};

export const arRootMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "دريم دينتال — برنامج إدارة عيادات الأسنان في مصر والشرق الأوسط",
  description:
    "نظام إدارة عيادات الأسنان ببنية هجينة: سيرفر محلي داخل العيادة مع قاعدة بيانات سحابية معزولة، وتخزين محلي للأشعة، ومخطط أسنان FDI و Universal و Palmer، ودعم كامل للغة العربية RTL، ونسخ احتياطي مشفر على Google Drive.",
  twitter: {
    card: "summary_large_image",
    title: "دريم دينتال — برنامج إدارة عيادات الأسنان في مصر والشرق الأوسط",
    description:
      "نظام إدارة عيادات الأسنان ببنية هجينة مع مخطط أسنان FDI و Universal و Palmer وتخزين محلي للأشعة ودعم كامل للعربية RTL.",
    images: ["/hero/dashboard-screen-ar.png"],
  },
  icons: sharedIcons,
};

const structuredDataGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Dream Dental",
      url: SITE_URL,
      logo: `${SITE_URL}/dreamdental-logo.png`,
      email: "hello@dreamdental.app",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Cairo",
        addressCountry: "EG",
      },
      areaServed: [
        { "@type": "Country", name: "Egypt" },
        { "@type": "Place", name: "Middle East and North Africa" },
      ],
      contactPoint: {
        "@type": "ContactPoint",
        email: "hello@dreamdental.app",
        contactType: "sales",
        areaServed: ["EG", "MENA"],
        availableLanguage: ["en", "ar"],
      },
      sameAs: ["https://instagram.com/dreamdental.exe"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Dream Dental",
      url: SITE_URL,
      inLanguage: ["en", "ar"],
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#software`,
      name: "Dream Dental",
      url: SITE_URL,
      applicationCategory: "HealthApplication",
      applicationSubCategory: "Dental Clinic Management Software",
      operatingSystem:
        "Windows (local clinic host server); Web browser on desktop, tablet, and mobile LAN clients",
      softwareVersion: "1.2.1",
      inLanguage: ["en", "ar"],
      description:
        "Hybrid local-server and cloud-database dental clinic management software built for Egypt and MENA practices. Unlike slow cloud-only multi-tenant SaaS or fragile desktop-only tools, Dream Dental runs locally on the clinic's main Windows PC over LAN (dreamdental.local) with zero per-device installs, stores structured records in an isolated per-clinic cloud database over TLS, keeps X-rays local, and backs up directly to the clinic's own Google Drive with client-side AES-256-GCM encryption.",
      featureList: [
        "Hybrid local Windows clinic server with zero-install LAN browser and QR code access (dreamdental.local)",
        "Database-per-clinic isolation (55 relational tables, 100 REST API endpoints, no shared patient tables)",
        "Local radiograph and DICOM storage (JPG, PNG, WEBP, DCM, PDF up to 50 MB) behind authenticated routes",
        "All 3 global odontogram standards with pediatric counterparts: FDI (11–48 / 51–85), Universal (1–32 / A–T), and Palmer Quadrant (TR/TL/BL/BR 1–8 / A–E)",
        "5-surface tooth mapping (M, D, O, B, L) and 12 default clinical condition states",
        "Patient records, medical history, allergies, prescriptions, and family accounts",
        "Multi-chair appointment scheduling with overlap conflict detection",
        "Treatment plans, procedure bundles, and fixed or percentage discounting",
        "External dental lab order tracking separating lab cost and patient fee",
        "Inventory tracking with low-stock monitoring",
        "Invoicing, multi-method split payments (cash, card, transfer, insurance, check), procedure-level doctor commissions, staff attendance, and payroll",
        "Role-based access control with 5 default roles and 23 server-enforced permissions",
        "Immutable timestamped audit logs",
        "Clinic-owned Google Drive OAuth 2.0 + PKCE (drive.file scope) backups with client-side AES-256-GCM encryption and tamper-evident deletion ledger",
        "Native bilingual English and Arabic interface with instant RTL layout mirroring (1,064 translation keys)",
        "Offline mutation queue and 7-day signed offline license grace cache",
      ],
      screenshot: `${SITE_URL}${OG_IMAGE}`,
      areaServed: [
        { "@type": "Country", name: "Egypt" },
        { "@type": "Place", name: "Middle East and North Africa" },
      ],
      offers: {
        "@type": "Offer",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: `${SITE_URL}/contact`,
        description: "Custom hybrid clinic license — contact for pricing",
      },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export function DocumentShell({
  locale,
  children,
}: {
  locale: "en" | "ar";
  children: React.ReactNode;
}) {
  const isAr = locale === "ar";
  return (
    <html
      lang={locale}
      dir={isAr ? "rtl" : "ltr"}
      className={`${instrumentSerif.variable} ${manrope.variable} ${elMessiri.variable} ${readexPro.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <link rel="icon" href="/favicon.ico?v=3" sizes="any" />
        <link rel="icon" href="/favicon.svg?v=3" type="image/svg+xml" />
        <link rel="icon" href="/favicon.png?v=3" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-icon.png?v=3" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.classList.add("anim")}}catch(e){}`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredDataGraph),
          }}
        />
      </head>
      <body
        className={`min-h-screen bg-[#F6F4EF] text-[#18252B] font-sans selection:bg-[#2F6F6A] selection:text-white${
          isAr ? " overflow-x-clip" : ""
        }`}
        style={
          isAr
            ? {
                fontFamily:
                  "var(--font-arabic-sans), var(--font-sans), sans-serif",
              }
            : undefined
        }
        suppressHydrationWarning
      >
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
