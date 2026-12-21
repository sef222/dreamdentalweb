import type { Metadata } from "next";
import Image from "next/image";
import { SiteChrome } from "@/components/site/site-chrome";
import { SiteFooter } from "@/components/site/site-footer";
import { PageAnimations } from "@/components/site/page-animations";
import { Hero } from "@/components/sections/hero";
import { ProblemSection } from "@/components/sections/problem";
import { PatientWorkflow } from "@/components/sections/patient-workflow";
import { AppointmentsSection } from "@/components/sections/appointments-section";
import { DentalChartSection } from "@/components/sections/dental-chart-section";
import { ClinicalImaging } from "@/components/sections/clinical-imaging";
import { OperationsSection } from "@/components/sections/operations-section";
import { FinancialSection } from "@/components/sections/financial-section";
import { CompleteSystem } from "@/components/sections/complete-system";
import { WhyDreamDentalSection } from "@/components/sections/why-dream-dental";
import { Security } from "@/components/sections/security";
import { Cta } from "@/components/sections/cta";

const SITE_URL = "https://dreamdental.app";

export const metadata: Metadata = {
  title: "دريم دينتال — برنامج إدارة عيادات الأسنان في مصر والشرق الأوسط",
  description:
    "نظام إدارة عيادات الأسنان ببنية هجينة: سيرفر محلي داخل العيادة مع قاعدة بيانات سحابية معزولة، وتخزين محلي للأشعة، ومخطط أسنان FDI و Universal و Palmer، ودعم كامل للغة العربية RTL، ونسخ احتياطي مشفر على Google Drive.",
  alternates: {
    canonical: "/ar",
    languages: {
      en: "/",
      ar: "/ar",
      "x-default": "/",
    },
  },
  openGraph: {
    title: "دريم دينتال — برنامج إدارة عيادات الأسنان في مصر والشرق الأوسط",
    description:
      "كل ما تحتاجه عيادة الأسنان في نظام واحد: المرضى، المواعيد، مخطط الأسنان، الأشعة، طلبات المعمل، المخزون، الفواتير، عمولات الأطباء، والرواتب.",
    url: `${SITE_URL}/ar`,
    siteName: "Dream Dental",
    locale: "ar_EG",
    type: "website",
    images: [
      {
        url: "/hero/dashboard-screen-ar.png",
        width: 3840,
        height: 2160,
        alt: "واجهة دريم دينتال لإدارة عيادات الأسنان",
      },
    ],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "دريم دينتال — Dream Dental",
  url: `${SITE_URL}/ar`,
  applicationCategory: "HealthApplication",
  operatingSystem:
    "Windows (سيرفر محلي للعيادة) ومتصفحات الويب على الكمبيوتر والتابلت والموبايل",
  softwareVersion: "1.2.1",
  inLanguage: ["ar", "en"],
  areaServed: [
    { "@type": "Country", name: "Egypt" },
    { "@type": "Place", name: "Middle East and North Africa" },
  ],
  description:
    "برنامج إدارة عيادات الأسنان في مصر والشرق الأوسط ببنية هجينة: سيرفر محلي داخل العيادة مع قاعدة بيانات سحابية معزولة لكل عيادة وتخزين محلي للأشعة ونسخ احتياطي مشفر على Google Drive.",
  offers: {
    "@type": "Offer",
    priceCurrency: "USD",
    url: `${SITE_URL}/contact`,
    description: "ترخيص هجين مخصص للعيادة — تواصل معنا لمعرفة الأسعار",
  },
  publisher: { "@id": `${SITE_URL}/#organization` },
};

export default function ArabicHomePage() {
  return (
    <div className="relative min-h-screen bg-[#F6F4EF] text-[#18252B] overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteChrome overlayHero locale="ar" />
      <main>
        {/* 1. Hero */}
        <Hero locale="ar" />

        <div data-landing-content="" className="bg-[#F6F4EF]">
          {/* Bismillah transition divider */}
          <div className="w-full flex items-center justify-center pt-[96px] sm:pt-[112px] pb-4 px-4 select-none bg-[#F6F4EF]">
            <Image
              src="/bismillah.png"
              alt="بسم الله الرحمن الرحيم"
              width={2198}
              height={677}
              className="h-[28px] sm:h-[36px] md:h-[42px] w-auto max-w-full object-contain opacity-85"
            />
          </div>

          {/* 2. The Problem */}
          <ProblemSection locale="ar" />
        </div>

        {/* 3. Patient Workflow */}
        <PatientWorkflow locale="ar" />

        {/* 4. Appointments */}
        <AppointmentsSection locale="ar" />

        {/* 5. Dental Chart — Signature Chairside Section */}
        <DentalChartSection locale="ar" />

        {/* 6. Clinical Imaging */}
        <ClinicalImaging locale="ar" />

        {/* 7. Operations */}
        <OperationsSection locale="ar" />

        {/* 8. Financial Management */}
        <FinancialSection locale="ar" />

        {/* 9. Complete System */}
        <CompleteSystem locale="ar" />

        {/* 10. Why Dream Dental (Differentiators & Comparison) */}
        <WhyDreamDentalSection locale="ar" />

        {/* 11. Security */}
        <Security locale="ar" />

        {/* 12. Final CTA */}
        <Cta locale="ar" />
      </main>
      <SiteFooter locale="ar" />
      <PageAnimations />
    </div>
  );
}
