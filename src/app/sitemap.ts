import type { MetadataRoute } from "next";

const BASE_URL = "https://dreamdental.app";
const UPDATED_AT = "2026-12-21";
const LEGAL_UPDATED_AT = "2026-12-22";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: BASE_URL,
      lastModified: UPDATED_AT,
      changeFrequency: "weekly",
      priority: 1,
      alternates: {
        languages: {
          en: BASE_URL,
          ar: `${BASE_URL}/ar`,
          "x-default": BASE_URL,
        },
      },
    },
    {
      url: `${BASE_URL}/architecture`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: {
        languages: {
          en: `${BASE_URL}/architecture`,
          ar: `${BASE_URL}/ar/architecture`,
          "x-default": `${BASE_URL}/architecture`,
        },
      },
    },
    {
      url: `${BASE_URL}/dental-chart`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: {
        languages: {
          en: `${BASE_URL}/dental-chart`,
          ar: `${BASE_URL}/ar/dental-chart`,
          "x-default": `${BASE_URL}/dental-chart`,
        },
      },
    },
    {
      url: `${BASE_URL}/compare`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: {
        languages: {
          en: `${BASE_URL}/compare`,
          ar: `${BASE_URL}/ar/compare`,
          "x-default": `${BASE_URL}/compare`,
        },
      },
    },
    {
      url: `${BASE_URL}/security`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: {
        languages: {
          en: `${BASE_URL}/security`,
          ar: `${BASE_URL}/ar/security`,
          "x-default": `${BASE_URL}/security`,
        },
      },
    },
    {
      url: `${BASE_URL}/faq`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.9,
      alternates: {
        languages: {
          en: `${BASE_URL}/faq`,
          ar: `${BASE_URL}/ar/faq`,
          "x-default": `${BASE_URL}/faq`,
        },
      },
    },
    {
      url: `${BASE_URL}/guides/tooth-numbering-systems`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.85,
      alternates: {
        languages: {
          en: `${BASE_URL}/guides/tooth-numbering-systems`,
          ar: `${BASE_URL}/ar/guides/tooth-numbering-systems`,
          "x-default": `${BASE_URL}/guides/tooth-numbering-systems`,
        },
      },
    },
    {
      url: `${BASE_URL}/contact`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: {
        languages: {
          en: `${BASE_URL}/contact`,
          ar: `${BASE_URL}/ar/contact`,
          "x-default": `${BASE_URL}/contact`,
        },
      },
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: LEGAL_UPDATED_AT,
      changeFrequency: "yearly",
      priority: 0.4,
      alternates: {
        languages: {
          en: `${BASE_URL}/privacy`,
          ar: `${BASE_URL}/ar/privacy`,
          "x-default": `${BASE_URL}/privacy`,
        },
      },
    },
    {
      url: `${BASE_URL}/terms`,
      lastModified: LEGAL_UPDATED_AT,
      changeFrequency: "yearly",
      priority: 0.4,
      alternates: {
        languages: {
          en: `${BASE_URL}/terms`,
          ar: `${BASE_URL}/ar/terms`,
          "x-default": `${BASE_URL}/terms`,
        },
      },
    },
    // Arabic (MENA / Egypt) routes
    {
      url: `${BASE_URL}/ar`,
      lastModified: UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.95,
      alternates: {
        languages: {
          en: BASE_URL,
          ar: `${BASE_URL}/ar`,
          "x-default": BASE_URL,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/architecture`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.85,
      alternates: {
        languages: {
          en: `${BASE_URL}/architecture`,
          ar: `${BASE_URL}/ar/architecture`,
          "x-default": `${BASE_URL}/architecture`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/dental-chart`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.85,
      alternates: {
        languages: {
          en: `${BASE_URL}/dental-chart`,
          ar: `${BASE_URL}/ar/dental-chart`,
          "x-default": `${BASE_URL}/dental-chart`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/compare`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.85,
      alternates: {
        languages: {
          en: `${BASE_URL}/compare`,
          ar: `${BASE_URL}/ar/compare`,
          "x-default": `${BASE_URL}/compare`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/security`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.85,
      alternates: {
        languages: {
          en: `${BASE_URL}/security`,
          ar: `${BASE_URL}/ar/security`,
          "x-default": `${BASE_URL}/security`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/faq`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.85,
      alternates: {
        languages: {
          en: `${BASE_URL}/faq`,
          ar: `${BASE_URL}/ar/faq`,
          "x-default": `${BASE_URL}/faq`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/guides/tooth-numbering-systems`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.8,
      alternates: {
        languages: {
          en: `${BASE_URL}/guides/tooth-numbering-systems`,
          ar: `${BASE_URL}/ar/guides/tooth-numbering-systems`,
          "x-default": `${BASE_URL}/guides/tooth-numbering-systems`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/contact`,
      lastModified: UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.75,
      alternates: {
        languages: {
          en: `${BASE_URL}/contact`,
          ar: `${BASE_URL}/ar/contact`,
          "x-default": `${BASE_URL}/contact`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/privacy`,
      lastModified: LEGAL_UPDATED_AT,
      changeFrequency: "yearly",
      priority: 0.35,
      alternates: {
        languages: {
          en: `${BASE_URL}/privacy`,
          ar: `${BASE_URL}/ar/privacy`,
          "x-default": `${BASE_URL}/privacy`,
        },
      },
    },
    {
      url: `${BASE_URL}/ar/terms`,
      lastModified: LEGAL_UPDATED_AT,
      changeFrequency: "yearly",
      priority: 0.35,
      alternates: {
        languages: {
          en: `${BASE_URL}/terms`,
          ar: `${BASE_URL}/ar/terms`,
          "x-default": `${BASE_URL}/terms`,
        },
      },
    },
  ];
}
