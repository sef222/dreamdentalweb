"use client";
import { useState } from "react";
import { ToothGraphic } from "./ToothGraphic";
import {
  getToothQuadrantLabel,
  getUniversalNumber,
  getToothFullDescription,
} from "@/utils/toothNumbering";

import { ToothBox, DEFAULT_TOOTH_CONDITIONS as CONDITIONS } from "./ToothBox";
import { useLanguage } from "@/utils/useLanguage";

const UPPER_TEETH = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_TEETH = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

const UPPER_PRIMARY = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
const LOWER_PRIMARY = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

export { ToothBox, CONDITIONS };

export function ToothMap({
  selectedTeeth = [],
  selectedTooth = null,
  onSelectTooth,
  toothStates = {},
  onChange = () => {},
  selectionMode = "multiple",
  readOnly = false,
  isPrimary: isPrimaryProp,
  onTogglePrimary,
  showToggle = true,
  notation: notationProp,
  onNotationChange,
  showNotationToggle = true,
  definitions,
}) {
  const { t } = useLanguage();
  const [hoveredTooth, setHoveredTooth] = useState(null);
  const [isPrimaryInternal, setIsPrimaryInternal] = useState(false);
  const [internalNotation, setInternalNotation] = useState("quadrant");
  const [mobileQuadrant, setMobileQuadrant] = useState("all");

  const isPrimary = isPrimaryProp !== undefined ? isPrimaryProp : isPrimaryInternal;
  const notation = notationProp !== undefined ? notationProp : internalNotation;

  const handleTogglePrimaryMode = (newMode) => {
    if (onTogglePrimary) {
      onTogglePrimary(newMode);
    } else {
      setIsPrimaryInternal(newMode);
    }
  };

  const handleNotationChange = (newNotation) => {
    if (onNotationChange) {
      onNotationChange(newNotation);
    } else {
      setInternalNotation(newNotation);
    }
  };

  const currentUpper = isPrimary ? UPPER_PRIMARY : UPPER_TEETH;
  const currentLower = isPrimary ? LOWER_PRIMARY : LOWER_TEETH;

  const halfUpper = currentUpper.length / 2;
  const halfLower = currentLower.length / 2;

  const upperRight = currentUpper.slice(0, halfUpper);
  const upperLeft = currentUpper.slice(halfUpper);
  const lowerRight = currentLower.slice(0, halfLower);
  const lowerLeft = currentLower.slice(halfLower);

  const interactive = !readOnly && (selectionMode !== "none" || !!onSelectTooth);

  const handleToothClick = (tooth) => {
    if (onSelectTooth) {
      onSelectTooth(tooth);
    }
    if (readOnly || selectionMode === "none") return;

    if (selectionMode === "single") {
      onChange([tooth]);
    } else if (selectionMode === "multiple") {
      if (selectedTeeth.includes(tooth)) {
        onChange(selectedTeeth.filter((t) => t !== tooth));
      } else {
        onChange([...selectedTeeth, tooth]);
      }
    } else if (selectionMode === "arch") {
      const isUpper = currentUpper.includes(tooth);
      onChange(isUpper ? [...currentUpper] : [...currentLower]);
    } else if (selectionMode === "quadrant") {
      let quad = [];
      if (tooth >= 11 && tooth <= 18) quad = [11, 12, 13, 14, 15, 16, 17, 18];
      else if (tooth >= 21 && tooth <= 28) quad = [21, 22, 23, 24, 25, 26, 27, 28];
      else if (tooth >= 31 && tooth <= 38) quad = [31, 32, 33, 34, 35, 36, 37, 38];
      else if (tooth >= 41 && tooth <= 48) quad = [41, 42, 43, 44, 45, 46, 47, 48];
      else if (tooth >= 51 && tooth <= 55) quad = [51, 52, 53, 54, 55];
      else if (tooth >= 61 && tooth <= 65) quad = [61, 62, 63, 64, 65];
      else if (tooth >= 71 && tooth <= 75) quad = [71, 72, 73, 74, 75];
      else if (tooth >= 81 && tooth <= 85) quad = [81, 82, 83, 84, 85];
      onChange(quad);
    }
  };

  const renderTooth = (tooth, isLarge = false) => {
    const isSelected = selectedTooth === tooth || selectedTeeth.includes(tooth);
    const isHovered = hoveredTooth === tooth;
    const state = toothStates[tooth];

    return (
      <ToothBox
        key={tooth}
        num={tooth}
        state={state}
        isSelected={isSelected}
        isHovered={isHovered}
        isPrimary={isPrimary}
        interactive={interactive}
        isLarge={isLarge}
        notation={notation}
        onClick={() => handleToothClick(tooth)}
        onMouseEnter={() => setHoveredTooth(tooth)}
        onMouseLeave={() => setHoveredTooth(null)}
      />
    );
  };

  const activeDefs = definitions && definitions.length > 0 ? definitions : CONDITIONS;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", maxWidth: "100%", overflowX: "hidden" }}>
      {/* Controls: Notation Selector & Dentition Mode */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", width: "100%", gap: 10, marginBottom: 18 }}>
        {showNotationToggle && (
          <div style={{ display: "flex", borderRadius: 8, border: "1px solid var(--border-color)", overflow: "hidden", backgroundColor: "var(--bg-card)" }}>
            <button
              type="button"
              onClick={() => handleNotationChange("quadrant")}
              style={{
                padding: "6px 10px",
                border: "none",
                backgroundColor: notation === "quadrant" ? "var(--primary)" : "transparent",
                color: notation === "quadrant" ? "#FFFFFF" : "var(--text-secondary)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 100ms",
              }}
              title={t("Palmer / Quadrant notation (e.g. TR 8, TL 4)")}
            >
              Palmer
            </button>
            <button
              type="button"
              onClick={() => handleNotationChange("universal")}
              style={{
                padding: "6px 10px",
                border: "none",
                borderInlineStart: "1px solid var(--border-color)",
                backgroundColor: notation === "universal" ? "var(--primary)" : "transparent",
                color: notation === "universal" ? "#FFFFFF" : "var(--text-secondary)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 100ms",
              }}
              title={t("Universal numbering system (#1 - #32)")}
            >
              Universal (#1-32)
            </button>
            <button
              type="button"
              onClick={() => handleNotationChange("fdi")}
              style={{
                padding: "6px 10px",
                border: "none",
                borderInlineStart: "1px solid var(--border-color)",
                backgroundColor: notation === "fdi" ? "var(--primary)" : "transparent",
                color: notation === "fdi" ? "#FFFFFF" : "var(--text-secondary)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 100ms",
              }}
              title={t("FDI two-digit notation (#11 - #48)")}
            >
              FDI
            </button>
          </div>
        )}

        {showToggle && (
          <div style={{ display: "flex", borderRadius: 8, border: "1px solid var(--border-color)", overflow: "hidden", backgroundColor: "var(--bg-card)" }}>
            <button
              type="button"
              onClick={() => handleTogglePrimaryMode(false)}
              style={{
                padding: "6px 14px",
                border: "none",
                backgroundColor: !isPrimary ? "var(--primary)" : "transparent",
                color: !isPrimary ? "#FFFFFF" : "var(--text-secondary)",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 100ms",
              }}
            >
              {t("Permanent Teeth (1-8)")}
            </button>
            <button
              type="button"
              onClick={() => handleTogglePrimaryMode(true)}
              style={{
                padding: "6px 14px",
                border: "none",
                borderInlineStart: "1px solid var(--border-color)",
                backgroundColor: isPrimary ? "var(--primary)" : "transparent",
                color: isPrimary ? "#FFFFFF" : "var(--text-secondary)",
                fontSize: "12px",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 100ms",
              }}
            >
              {t("Primary Teeth (A-E)")}
            </button>
          </div>
        )}

        {/* Mobile Quadrant Zoom Selector */}
        <div className="flex md:hidden" style={{ gap: 4, flexWrap: "wrap", justifyContent: "center" }}>
          {[
            { id: "all", label: t("Full Arch") },
            { id: "UR", label: "UR (Q1)" },
            { id: "UL", label: "UL (Q2)" },
            { id: "LL", label: "LL (Q3)" },
            { id: "LR", label: "LR (Q4)" },
          ].map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setMobileQuadrant(q.id)}
              style={{
                padding: "4px 8px",
                borderRadius: "6px",
                border: mobileQuadrant === q.id ? "1px solid var(--primary)" : "1px solid var(--border-color)",
                backgroundColor: mobileQuadrant === q.id ? "var(--primary)" : "var(--bg-card)",
                color: mobileQuadrant === q.id ? "#fff" : "var(--text-secondary)",
                fontSize: "11px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Focused Quadrant View */}
      {mobileQuadrant !== "all" ? (
        <div style={{ width: "100%", padding: "14px", backgroundColor: "var(--bg-app)", borderRadius: "10px", border: "1px solid var(--border-color)", marginBottom: 16 }}>
          <div style={{ textAlign: "center", fontSize: "13px", fontWeight: 700, color: "var(--text-main)", marginBottom: 12 }}>
            {mobileQuadrant === "UR" && (isPrimary ? "Upper Right Primary (TR A-E)" : "Upper Right Quadrant (TR 1-8)")}
            {mobileQuadrant === "UL" && (isPrimary ? "Upper Left Primary (TL A-E)" : "Upper Left Quadrant (TL 1-8)")}
            {mobileQuadrant === "LL" && (isPrimary ? "Lower Left Primary (BL A-E)" : "Lower Left Quadrant (BL 1-8)")}
            {mobileQuadrant === "LR" && (isPrimary ? "Lower Right Primary (BR A-E)" : "Lower Right Quadrant (BR 1-8)")}
          </div>
          <div dir="ltr" style={{ display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap", direction: "ltr" }}>
            {mobileQuadrant === "UR" && upperRight.map((t) => renderTooth(t, true))}
            {mobileQuadrant === "UL" && upperLeft.map((t) => renderTooth(t, true))}
            {mobileQuadrant === "LL" && lowerLeft.map((t) => renderTooth(t, true))}
            {mobileQuadrant === "LR" && lowerRight.map((t) => renderTooth(t, true))}
          </div>
        </div>
      ) : (
        <>
          {/* Upper Jaw */}
          <div
            style={{
              marginBottom: 6,
              fontSize: 11,
              color: "var(--text-muted)",
              fontWeight: 700,
              textAlign: "center",
              letterSpacing: "0.5px",
            }}
          >
            {isPrimary ? "UPPER JAW (Maxilla) — PRIMARY TEETH" : "UPPER JAW (Maxilla) — PERMANENT TEETH"}
          </div>
          <div dir="ltr" className="overflow-x-auto mobile-scroll-x max-w-full w-full pb-1" style={{ WebkitOverflowScrolling: "touch", direction: "ltr" }}>
            <div
              dir="ltr"
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 4,
                marginBottom: 16,
                position: "relative",
                minWidth: "max-content",
                margin: "0 auto",
                direction: "ltr",
              }}
            >
              <div className="hidden sm:block" style={{ position: "absolute", left: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 13 }}>R</div>
              <div dir="ltr" style={{ display: "flex", gap: 4, padding: "0 10px", direction: "ltr" }}>
                {upperRight.map((t) => renderTooth(t))}
                <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                {upperLeft.map((t) => renderTooth(t))}
              </div>
              <div className="hidden sm:block" style={{ position: "absolute", right: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 13 }}>L</div>
            </div>
          </div>

          {/* Divider */}
          <div
            style={{
              height: 2,
              backgroundColor: "var(--bg-subtle)",
              margin: "0 0 16px",
              borderRadius: 1,
              width: "100%",
            }}
          />

          {/* Lower Jaw */}
          <div dir="ltr" className="overflow-x-auto mobile-scroll-x max-w-full w-full pb-1" style={{ WebkitOverflowScrolling: "touch", direction: "ltr" }}>
            <div
              dir="ltr"
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 4,
                marginBottom: 6,
                position: "relative",
                minWidth: "max-content",
                margin: "0 auto",
                direction: "ltr",
              }}
            >
              <div className="hidden sm:block" style={{ position: "absolute", left: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 13 }}>R</div>
              <div dir="ltr" style={{ display: "flex", gap: 4, padding: "0 10px", direction: "ltr" }}>
                {lowerRight.map((t) => renderTooth(t))}
                <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                {lowerLeft.map((t) => renderTooth(t))}
              </div>
              <div className="hidden sm:block" style={{ position: "absolute", right: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 13 }}>L</div>
            </div>
          </div>
          <div
            style={{
              marginTop: 6,
              fontSize: 11,
              color: "var(--text-muted)",
              fontWeight: 700,
              textAlign: "center",
              letterSpacing: "0.5px",
            }}
          >
            {isPrimary ? "LOWER JAW (Mandible) — PRIMARY TEETH" : "LOWER JAW (Mandible) — PERMANENT TEETH"}
          </div>
        </>
      )}

      {/* Legend */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          marginTop: 20,
          paddingTop: 16,
          borderTop: "1px solid var(--border-color)",
          justifyContent: "center",
        }}
      >
        {activeDefs.map((c) => (
          <div
            key={c.key}
            style={{ display: "flex", alignItems: "center", gap: 5 }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                backgroundColor: c.color,
              }}
            />
            <span style={{ fontSize: 11, color: "var(--text-secondary)", fontWeight: 500 }}>
              {c.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
