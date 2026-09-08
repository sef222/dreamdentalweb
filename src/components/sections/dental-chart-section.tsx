"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowRightLeft, CheckCircle2 } from "lucide-react";

type SystemKey = "fdi" | "palmer" | "universal";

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

const SYSTEMS: SystemInfo[] = [
  {
    id: "fdi",
    name: "FDI World Dental",
    tag: "ISO 3950",
    badge: "International Standard",
    adultRange: "11–18 · 21–28 · 31–38 · 41–48",
    primaryRange: "51–55 · 61–65 · 71–75 · 81–85",
    adultFormat: "Two-Digit Quadrants 1–4",
    primaryFormat: "Two-Digit Quadrants 5–8",
    sampleAdult: { label: "UR 1st Molar", notation: "16" },
    samplePrimary: { label: "UR 2nd Primary Molar", notation: "55" },
    description:
      "Global standard ISO 3950 used worldwide. Encodes quadrant (1–4 permanent, 5–8 primary) and tooth position from midline.",
  },
  {
    id: "palmer",
    name: "Palmer Notation",
    tag: "Quadrant Grid",
    badge: "Surgical & Orthodontic",
    adultRange: "UR 1–8 · UL 1–8 · LL 1–8 · LR 1–8",
    primaryRange: "UR A–E · UL A–E · LL A–E · LR A–E",
    adultFormat: "Quadrant Numbers 1–8",
    primaryFormat: "Quadrant Letters A–E",
    sampleAdult: { label: "UR 1st Molar", notation: "┘6 (UR 6)" },
    samplePrimary: { label: "UR 2nd Primary Molar", notation: "┘E (UR E)" },
    description:
      "Favored across orthodontics and oral surgery. Uses quadrant brackets with numbers 1–8 for permanent teeth and letters A–E for primary counterparts.",
  },
  {
    id: "universal",
    name: "Universal Numbering",
    tag: "ADA / UNS",
    badge: "North American Standard",
    adultRange: "1–16 (Maxillary) · 17–32 (Mandibular)",
    primaryRange: "A–J (Maxillary) · K–T (Mandibular)",
    adultFormat: "Sequential Numbers 1–32",
    primaryFormat: "Sequential Letters A–T",
    sampleAdult: { label: "UR 1st Molar", notation: "#3" },
    samplePrimary: { label: "UR 2nd Primary Molar", notation: "#A" },
    description:
      "Standard ADA system. Continuous sequential numbering 1–32 for permanent dentition and sequential letters A–T for primary teeth.",
  },
];

export function DentalChartSection() {
  const [activeSystem, setActiveSystem] = useState<SystemKey>("fdi");
  const currentSys = SYSTEMS.find((s) => s.id === activeSystem) ?? SYSTEMS[0];

  const highlights = [
    {
      title: "FDI, Palmer & Universal Notations",
      description:
        "Full native support for all three major global charting systems: FDI World Dental (11–48), Palmer Notation (1–8), and the Universal Numbering System (1–32). Toggle systems chairside with instant automatic translation.",
    },
    {
      title: "Full Primary Dentition Counterparts",
      description:
        "Dedicated pediatric and mixed-dentition charting with primary counterparts across all three systems: FDI deciduous (51–85), Palmer letters (A–E per quadrant), and Universal letters (A–T)—switchable in one click.",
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
  ];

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
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-mono font-semibold tracking-widest text-[#DCEBE7] uppercase mb-6"
          >
            <span>SIGNATURE CLINICAL MODULE</span>
            <span className="text-white/40">·</span>
            <span>FDI · PALMER · UNIVERSAL CHARTING</span>
          </div>

          <h2
            data-r=""
            className="text-4xl sm:text-6xl lg:text-7xl font-normal font-serif tracking-tight text-white leading-[1.06] mb-6 sm:mb-8 text-balance"
          >
            Built for the work
            <br />
            <span className="italic text-[#DCEBE7]">
              that happens chairside.
            </span>
          </h2>

          <p
            data-r=""
            className="text-lg sm:text-xl text-[#DCEBE7]/90 leading-relaxed font-light text-balance"
          >
            Dentistry is an anatomical specialty practiced across distinct global standards. Dream Dental provides an ultra-fast clinical odontogram with native support for FDI World Dental, Palmer Notation, and Universal numbering—complete with their full primary dentition counterparts, 5-surface anatomical precision, and an immutable real-time audit trail.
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
                Multi-System Charting Engine
              </span>
              <p className="text-sm text-white/80 font-light">
                Select a notation system to preview permanent and primary counterpart numbering:
              </p>
            </div>

            {/* Switcher Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {SYSTEMS.map((sys) => {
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

          {/* Active System Details */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
            {/* Left: Summary & Standards */}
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

            {/* Right: Permanent vs Primary Counterpart Comparison */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Permanent Card */}
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-semibold tracking-wider text-[#DCEBE7] uppercase">
                    Permanent Dentition (Adult)
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 text-white/70">
                    {currentSys.adultFormat}
                  </span>
                </div>
                <div className="text-xs font-mono text-white/90 bg-[#142321] p-2.5 rounded-lg border border-white/10 mb-2">
                  {currentSys.adultRange}
                </div>
                <div className="flex items-center justify-between text-xs text-white/70">
                  <span>Sample ({currentSys.sampleAdult.label}):</span>
                  <span className="font-mono font-bold text-[#DCEBE7] text-sm">
                    {currentSys.sampleAdult.notation}
                  </span>
                </div>
              </div>

              {/* Primary Counterpart Card */}
              <div className="rounded-xl bg-white/5 border border-[#DCEBE7]/25 p-4 relative overflow-hidden">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-semibold tracking-wider text-[#DCEBE7] uppercase">
                    Primary Counterpart (Pediatric)
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#DCEBE7]/20 text-[#DCEBE7]">
                    {currentSys.primaryFormat}
                  </span>
                </div>
                <div className="text-xs font-mono text-white/90 bg-[#142321] p-2.5 rounded-lg border border-[#DCEBE7]/20 mb-2">
                  {currentSys.primaryRange}
                </div>
                <div className="flex items-center justify-between text-xs text-white/70">
                  <span>Sample ({currentSys.samplePrimary.label}):</span>
                  <span className="font-mono font-bold text-[#DCEBE7] text-sm">
                    {currentSys.samplePrimary.notation}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Cross-System Translation Strip */}
          <div className="mt-6 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#DCEBE7]/80">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-3.5 h-3.5 text-[#DCEBE7]" />
              <span className="font-medium text-white">Instant Cross-System Conversion:</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px]">
              <span>
                Adult UR 1st Molar: <strong className="text-white">FDI 16</strong> = <strong className="text-white">Palmer ┘6</strong> = <strong className="text-white">Universal #3</strong>
              </span>
              <span className="text-white/30 hidden sm:inline">|</span>
              <span>
                Primary UR 2nd Molar: <strong className="text-white">FDI 55</strong> = <strong className="text-white">Palmer ┘E</strong> = <strong className="text-white">Universal #A</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Extremely Prominent Real Dental Chart Screenshot */}
        <div
          data-r=""
          className="relative w-full mb-16 sm:mb-20"
        >
          <div className="screenshot-frame-dark p-2.5 sm:p-4 bg-[#142321]/90 border border-white/15 shadow-[0_36px_90px_rgba(0,0,0,0.5)]">
            <div className="relative rounded-[14px] overflow-hidden bg-[#18252B] border border-white/10">
              <Image
                src="/screenshots/Dental chart.png"
                alt="Dream Dental interactive clinical odontogram supporting FDI (11-48 / 51-85), Palmer (1-8 / A-E), and Universal (1-32 / A-T) tooth charting with primary counterparts, 5-surface mapping, and real-time clinical audit history"
                width={3834}
                height={2160}
                quality={95}
                className="w-full h-auto object-cover rounded-[14px] block"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#DCEBE7]/70 mt-4 px-2">
            <span>Clinical Odontogram · Surface-Level Anatomical Mapping & Quick Chairside Editor</span>
            <span className="font-mono text-[11px] text-[#DCEBE7]/50">
              FDI (11–48 / 51–85) · Palmer (1–8 / A–E) · Universal (1–32 / A–T)
            </span>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <div
          data-r=""
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10 pt-12 border-t border-white/15"
        >
          {highlights.map((item, idx) => (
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
