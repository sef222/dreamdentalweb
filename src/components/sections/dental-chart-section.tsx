"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowRightLeft, CheckCircle2 } from "lucide-react";

type SystemKey = "palmer" | "universal" | "fdi";

interface SystemInfo {
  id: SystemKey;
  name: string;
  tag: string;
  badge: string;
  adultRange: string;
  primaryRange: string;
  adultFormat: string;
  primaryFormat: string;
  sampleAdult: { label: string; notation: string };
  samplePrimary: { label: string; notation: string };
  description: string;
}

const SYSTEMS_EN: SystemInfo[] = [
  {
    id: "palmer",
    name: "Palmer / Quadrant",
    tag: "TR · TL · BL · BR",
    badge: "Chairside & Orthodontic",
    adultRange: "TR 1–8 · TL 1–8 · BL 1–8 · BR 1–8",
    primaryRange: "TR A–E · TL A–E · BL A–E · BR A–E",
    adultFormat: "Quadrant Notation 1–8",
    primaryFormat: "Quadrant Letters A–E",
    sampleAdult: { label: "Selected in Screenshot (LL 1st Premolar)", notation: "BL 4" },
    samplePrimary: { label: "Logged in Audit History (UL Central Incisor)", notation: "TL A" },
    description:
      "Chairside quadrant system (Top Right, Top Left, Bottom Left, Bottom Right). Uses numbers 1–8 for permanent teeth and letters A–E for primary counterparts.",
  },
  {
    id: "universal",
    name: "Universal Numbering",
    tag: "ADA / UNS #1–32",
    badge: "North American Standard",
    adultRange: "Maxillary 1–16 · Mandibular 17–32",
    primaryRange: "Maxillary A–J · Mandibular K–T",
    adultFormat: "Sequential Numbers 1–32",
    primaryFormat: "Sequential Letters A–T",
    sampleAdult: { label: "Cross-Reference for BL 4", notation: "#21" },
    samplePrimary: { label: "Cross-Reference for TL A", notation: "#D" },
    description:
      "Standard ADA system. Continuous sequential numbering 1–32 for permanent dentition and sequential letters A–T for primary teeth.",
  },
  {
    id: "fdi",
    name: "FDI World Dental",
    tag: "ISO 3950 #11–48",
    badge: "International Standard",
    adultRange: "Q1: 11–18 · Q2: 21–28 · Q3: 31–38 · Q4: 41–48",
    primaryRange: "Q5: 51–55 · Q6: 61–65 · Q7: 71–75 · Q8: 81–85",
    adultFormat: "Two-Digit Quadrants 1–4",
    primaryFormat: "Two-Digit Quadrants 5–8",
    sampleAdult: { label: "Cross-Reference for BL 4", notation: "#34" },
    samplePrimary: { label: "Cross-Reference for TL A", notation: "#61" },
    description:
      "Global standard ISO 3950. Encodes quadrant (1–4 permanent, 5–8 primary) and tooth position from midline.",
  },
];

const SYSTEMS_AR: SystemInfo[] = [
  {
    id: "palmer",
    name: "Palmer / الرباعي",
    tag: "TR · TL · BL · BR",
    badge: "شائع في الشرق الأوسط والتقويم",
    adultRange: "TR 1–8 · TL 1–8 · BL 1–8 · BR 1–8",
    primaryRange: "TR A–E · TL A–E · BL A–E · BR A–E",
    adultFormat: "ترقيم رباعي 1–8",
    primaryFormat: "حروف رباعية A–E",
    sampleAdult: { label: "المحدد بالصورة (الضاحك السفلي الأيسر)", notation: "BL 4" },
    samplePrimary: { label: "المسجّل بالسجل (القاطع العلوي الأيسر)", notation: "TL A" },
    description:
      "نظام الأرباع الأربعة (أعلى يمين، أعلى يسار، أسفل يسار، أسفل يمين). يستخدم الأرقام 1–8 للأسنان الدائمة والحروف A–E للأسنان اللبنية.",
  },
  {
    id: "universal",
    name: "Universal (ADA)",
    tag: "ADA / UNS #1–32",
    badge: "المعيار الأمريكي",
    adultRange: "Maxillary 1–16 · Mandibular 17–32",
    primaryRange: "Maxillary A–J · Mandibular K–T",
    adultFormat: "ترقيم متسلسل 1–32",
    primaryFormat: "حروف متسلسلة A–T",
    sampleAdult: { label: "المقابل لـ BL 4", notation: "#21" },
    samplePrimary: { label: "المقابل لـ TL A", notation: "#D" },
    description:
      "نظام ADA القياسي: ترقيم متسلسل 1–32 للأسنان الدائمة وحروف متسلسلة A–T للأسنان اللبنية.",
  },
  {
    id: "fdi",
    name: "FDI العالمي",
    tag: "ISO 3950 #11–48",
    badge: "المعيار الدولي",
    adultRange: "Q1: 11–18 · Q2: 21–28 · Q3: 31–38 · Q4: 41–48",
    primaryRange: "Q5: 51–55 · Q6: 61–65 · Q7: 71–75 · Q8: 81–85",
    adultFormat: "رقمان للأرباع 1–4",
    primaryFormat: "رقمان للأرباع 5–8",
    sampleAdult: { label: "المقابل لـ BL 4", notation: "#34" },
    samplePrimary: { label: "المقابل لـ TL A", notation: "#61" },
    description:
      "المعيار الدولي ISO 3950: يجمع رقم الربع (1–4 للدائمة، 5–8 للبنية) مع موقع السن من خط الوسط.",
  },
];

const COPY = {
  en: {
    pillLeft: "SIGNATURE CLINICAL MODULE",
    pillRight: "PALMER · UNIVERSAL · FDI CHARTING",
    titleTop: "Built for the work",
    titleAccent: "that happens chairside.",
    lead: "Dentistry is an anatomical specialty practiced across distinct global standards. Dream Dental provides an ultra-fast clinical odontogram with native support for Palmer Notation, Universal numbering, and FDI World Dental—complete with their full primary dentition counterparts, 5-surface anatomical precision, and an immutable real-time audit trail.",
    switcherTitle: "Multi-System Charting Engine",
    switcherSub:
      "Select a notation system to preview permanent and primary counterpart numbering:",
    permTitle: "Permanent Dentition (Adult)",
    primTitle: "Primary Counterpart (Pediatric)",
    crossRef: "Live Chairside Cross-Reference (as shown below):",
    captionLeft:
      "Clinical Odontogram · Surface-Level Anatomical Mapping & Quick Chairside Editor",
    captionRight:
      "Palmer (TR/TL/BL/BR 1–8 · A–E) · Universal (#1–32 · A–T) · FDI (#11–48 · #51–85)",
    alt: "Dream Dental interactive clinical odontogram with Palmer (TR, TL, BL, BR 1-8 / A-E), Universal (#1-32 / A-T), and FDI (#11-48 / #51-85) support, showing selected tooth BL 4 with cross-notation Univ #21 and FDI #34, surface condition mapping [M, B, L], and real-time clinical audit log",
    highlights: [
      {
        title: "Palmer, Universal & FDI Notations",
        description:
          "Full native support for all three major global charting systems: Palmer Quadrant (1–8), Universal Numbering (#1–32), and FDI World Dental (#11–48). Toggle systems chairside with instant automatic translation.",
      },
      {
        title: "Full Primary Dentition Counterparts",
        description:
          "Dedicated pediatric and mixed-dentition charting with primary counterparts across all three systems: Palmer letters (A–E per quadrant), Universal letters (A–T), and FDI deciduous (#51–85)—switchable in one click.",
      },
      {
        title: "5-Surface Mapping & 12 Clinical Conditions",
        description:
          "Anatomical tracking across Mesial, Occlusal, Distal, Buccal, and Lingual surfaces with automatic quadrant orientation. Dedicated visual overlays for Caries, Restorations, Crowns, Root Canals, Implants, Bridges, Fractures, Missing, and Watch states.",
      },
      {
        title: "Glove-Friendly Speed & Real-Time Audit Trail",
        description:
          "One-click tooth selection paired with a rapid side panel and full multi-condition editor. Every condition logged or cleared produces an immutable event with clinician attribution, quadrant tags, and timestamps.",
      },
    ],
  },
  ar: {
    pillLeft: "الوحدة السريرية الأبرز",
    pillRight: "PALMER · UNIVERSAL · FDI",
    titleTop: "مصمم للعمل الذي يتم",
    titleAccent: "بجانب كرسي المريض.",
    lead: "طب الأسنان تخصص تشريحي يُمارس بأنظمة ترقيم عالمية متعددة. يقدّم دريم دينتال مخطط أسنان سريرياً فائق السرعة يدعم أصيلاً أنظمة Palmer و Universal و FDI — مع مقابلها الكامل للأسنان اللبنية، وتحديد دقيق لـ 5 أسطح، وسجل تدقيق فوري غير قابل للتعديل.",
    switcherTitle: "محرك مخطط الأسنان متعدد الأنظمة",
    switcherSub:
      "اختر نظام الترقيم لمعاينة الأرقام الدائمة ومقابلها للأسنان اللبنية:",
    permTitle: "الأسنان الدائمة (البالغين)",
    primTitle: "المقابل اللبني (الأطفال)",
    crossRef: "مطابقة فورية بين الأنظمة (كما يظهر أدناه):",
    captionLeft: "مخطط الأسنان السريري · تحديد تشريحي للأسطح ومحرر سريع",
    captionRight:
      "Palmer (TR/TL/BL/BR 1–8 · A–E) · Universal (#1–32 · A–T) · FDI (#11–48 · #51–85)",
    alt: "مخطط الأسنان التفاعلي في دريم دينتال مع دعم أنظمة Palmer و Universal و FDI وتحديد الأسطح وسجل التدقيق الفوري",
    highlights: [
      {
        title: "أنظمة Palmer و Universal و FDI",
        description:
          "دعم أصيل كامل للأنظمة العالمية الثلاثة مع التبديل الفوري والترجمة التلقائية بجانب الكرسي.",
      },
      {
        title: "المقابل الكامل للأسنان اللبنية",
        description:
          "تخطيط مخصص للأطفال والإطباق المختلط عبر الأنظمة الثلاثة بنقرة واحدة.",
      },
      {
        title: "5 أسطح و12 حالة سريرية",
        description:
          "تتبع تشريحي لأسطح Mesial و Occlusal و Distal و Buccal و Lingual مع 12 حالة سريرية افتراضية واضحة بصرياً.",
      },
      {
        title: "سرعة استخدام وسجل تدقيق لحظي",
        description:
          "اختيار السن بنقرة واحدة مع محرر متعدد الحالات؛ وكل تعديل يُسجَّل بحدث غير قابل للتعديل يحمل اسم الطبيب والوقت.",
      },
    ],
  },
} as const;

export function DentalChartSection({ locale = "en" }: { locale?: "en" | "ar" }) {
  const c = COPY[locale];
  const systems = locale === "ar" ? SYSTEMS_AR : SYSTEMS_EN;
  const [activeSystem, setActiveSystem] = useState<SystemKey>("palmer");
  const currentSys = systems.find((s) => s.id === activeSystem) ?? systems[0];

  return (
    <section
      id="chairside"
      className="relative py-32 sm:py-40 lg:py-48 px-4 sm:px-8 lg:px-12 bg-[#214F4B] text-[#F6F4EF] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto">
        {/* Section Header */}
        <div className="max-w-3xl mb-16 sm:mb-20">
          <div
            data-r=""
            className="inline-flex flex-wrap items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-mono font-semibold tracking-widest text-[#DCEBE7] uppercase mb-6"
          >
            <span>{c.pillLeft}</span>
            <span className="text-white/40">·</span>
            <span dir="ltr">{c.pillRight}</span>
          </div>

          <h2
            data-r=""
            className="text-4xl sm:text-6xl lg:text-7xl font-normal font-serif tracking-tight text-white leading-[1.06] mb-6 sm:mb-8 text-balance"
          >
            {c.titleTop}
            <br />
            <span className="italic text-[#DCEBE7]">{c.titleAccent}</span>
          </h2>

          <p
            data-r=""
            className="text-lg sm:text-xl text-[#DCEBE7]/90 leading-relaxed font-light text-balance"
          >
            {c.lead}
          </p>
        </div>

        {/* Multi-System Notation Showcase Card */}
        <div
          data-r=""
          className="mb-14 rounded-2xl bg-[#142321]/90 border border-white/15 p-6 sm:p-8 backdrop-blur-sm shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10">
            <div>
              <span className="text-xs font-mono font-semibold tracking-wider text-[#DCEBE7] uppercase block mb-1">
                {c.switcherTitle}
              </span>
              <p className="text-sm text-white/80 font-light">{c.switcherSub}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {systems.map((sys) => {
                const isActive = activeSystem === sys.id;
                return (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => setActiveSystem(sys.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-mono font-semibold transition-all duration-200 cursor-pointer flex items-center gap-2 ${
                      isActive
                        ? "bg-[#DCEBE7] text-[#142321] shadow-md ring-2 ring-white/40"
                        : "bg-white/10 text-white/80 hover:bg-white/15 hover:text-white border border-white/10"
                    }`}
                  >
                    <span>{sys.name}</span>
                    <span
                      dir="ltr"
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                        isActive
                          ? "bg-[#142321]/15 text-[#142321] font-bold"
                          : "bg-white/10 text-[#DCEBE7]/80"
                      }`}
                    >
                      {sys.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
            <div className="lg:col-span-4 space-y-3">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/10 text-[11px] font-mono text-[#DCEBE7]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#DCEBE7]" />
                <span>{currentSys.badge}</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-serif text-white">
                {currentSys.name}
              </h3>
              <p className="text-xs sm:text-sm text-white/75 leading-relaxed font-light">
                {currentSys.description}
              </p>
            </div>

            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-semibold tracking-wider text-[#DCEBE7] uppercase">
                    {c.permTitle}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-white/70">
                    {currentSys.adultFormat}
                  </span>
                </div>
                <div
                  dir="ltr"
                  className="text-xs font-mono text-white/90 bg-[#142321] p-2.5 rounded-lg border border-white/10 mb-2"
                >
                  {currentSys.adultRange}
                </div>
                <div className="flex items-center justify-between text-xs text-white/70 gap-2">
                  <span>{currentSys.sampleAdult.label}:</span>
                  <span
                    dir="ltr"
                    className="font-mono font-bold text-[#DCEBE7] text-sm shrink-0"
                  >
                    {currentSys.sampleAdult.notation}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-white/5 border border-[#DCEBE7]/25 p-4 relative overflow-hidden">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-semibold tracking-wider text-[#DCEBE7] uppercase">
                    {c.primTitle}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#DCEBE7]/20 text-[#DCEBE7]">
                    {currentSys.primaryFormat}
                  </span>
                </div>
                <div
                  dir="ltr"
                  className="text-xs font-mono text-white/90 bg-[#142321] p-2.5 rounded-lg border border-[#DCEBE7]/20 mb-2"
                >
                  {currentSys.primaryRange}
                </div>
                <div className="flex items-center justify-between text-xs text-white/70 gap-2">
                  <span>{currentSys.samplePrimary.label}:</span>
                  <span
                    dir="ltr"
                    className="font-mono font-bold text-[#DCEBE7] text-sm shrink-0"
                  >
                    {currentSys.samplePrimary.notation}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#DCEBE7]/80">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#DCEBE7]" />
              <span className="font-medium text-white">{c.crossRef}</span>
            </div>
            <div
              dir="ltr"
              className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px]"
            >
              <span>
                Adult BL 4: <strong className="text-white">Palmer BL 4</strong> ={" "}
                <strong className="text-white">Universal #21</strong> ={" "}
                <strong className="text-white">FDI #34</strong>
              </span>
              <span className="text-white/30 hidden sm:inline">|</span>
              <span>
                Primary TL A: <strong className="text-white">Palmer TL A</strong> ={" "}
                <strong className="text-white">Universal #D</strong> ={" "}
                <strong className="text-white">FDI #61</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Real Dental Chart Screenshot */}
        <div data-r="" className="relative w-full mb-16 sm:mb-20">
          <div className="screenshot-frame-dark p-2.5 sm:p-4 bg-[#142321]/90 border border-white/15 shadow-[0_36px_90px_rgba(0,0,0,0.5)]">
            <div className="relative rounded-[14px] overflow-hidden bg-[#18252B] border border-white/10">
              <Image
                src={
                  locale === "ar"
                    ? "/screenshots/dental-chart-ar.png"
                    : "/screenshots/Dental chart.png"
                }
                alt={c.alt}
                width={3840}
                height={2160}
                quality={95}
                className="w-full h-auto object-cover rounded-[14px] block"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#DCEBE7]/70 mt-4 px-2">
            <span>{c.captionLeft}</span>
            <span dir="ltr" className="font-mono text-[11px] text-[#DCEBE7]/50">
              {c.captionRight}
            </span>
          </div>
        </div>

        {/* Highlights Grid */}
        <div
          data-r=""
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10 pt-12 border-t border-white/15"
        >
          {c.highlights.map((item, idx) => (
            <div key={idx} className="flex flex-col">
              <span className="text-xs font-mono font-semibold tracking-wider uppercase text-[#DCEBE7] block mb-2">
                0{idx + 1} — {item.title}
              </span>
              <p className="text-sm text-white/85 leading-relaxed font-light">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
