"use client";
import React from "react";
import { ToothGraphic } from "./ToothGraphic";
import {
  getToothQuadrantLabel,
  getUniversalNumber,
  getAnatomicalToothName,
  getToothFullDescription,
} from "@/utils/toothNumbering";

export const DEFAULT_TOOTH_CONDITIONS = [
  { key: "healthy", label: "Healthy", color: "var(--success)" },
  { key: "caries", label: "Caries / Cavity", color: "var(--danger)" },
  { key: "decay", label: "Caries / Cavity", color: "var(--danger)" },
  { key: "filled", label: "Filled / Restoration", color: "var(--primary)" },
  { key: "crown", label: "Crown", color: "#8B5CF6" },
  { key: "root_canal", label: "Root Canal", color: "var(--warning)" },
  { key: "missing", label: "Missing", color: "var(--text-secondary)" },
  { key: "extraction_planned", label: "Extraction Planned", color: "#F97316" },
  { key: "planned", label: "Extraction Planned", color: "#F97316" },
  { key: "implant", label: "Implant", color: "#14B8A6" },
  { key: "bridge", label: "Bridge", color: "#EC4899" },
  { key: "fracture", label: "Fracture", color: "#DC2626" },
  { key: "watch", label: "Watch / Monitor", color: "#EAB308" },
  { key: "deciduous", label: "Deciduous / Primary", color: "#06B6D4" },
];

export function ToothBox({
  num,
  states = [],
  state,
  selected = false,
  isSelected,
  onSelect,
  onClick,
  isPrimary = false,
  isLarge = false,
  notation = "quadrant",
  interactive = true,
  isHovered = false,
  onMouseEnter,
  onMouseLeave,
  conditions = DEFAULT_TOOTH_CONDITIONS,
}) {
  const effectiveState = states && states.length > 0 ? states : state;
  const statesList = Array.isArray(effectiveState)
    ? effectiveState
    : typeof effectiveState === "string" && effectiveState
    ? [{ state_type: effectiveState, surfaces: [] }]
    : [];

  const activeSelected =
    isSelected !== undefined
      ? Boolean(isSelected)
      : typeof selected === "boolean"
      ? selected
      : selected != null && (selected === num || selected === String(num));
  const topState = statesList[0];

  const matchedCond = topState
    ? conditions.find((c) => c.key === (topState.state_type || topState))
    : null;
  const condColor =
    topState?.state_color ||
    matchedCond?.color ||
    (topState?.state_type === "caries" || topState?.state_type === "decay"
      ? "var(--danger)"
      : topState?.state_type === "filled"
      ? "var(--primary)"
      : null);

  const quadLabel = getToothQuadrantLabel(num);
  const univNum = getUniversalNumber(num);
  const anatName = getAnatomicalToothName(num);

  const displayLabel =
    notation === "universal"
      ? `#${univNum}`
      : notation === "fdi"
      ? String(num)
      : quadLabel;

  const statesSummary =
    statesList.length > 0
      ? statesList
          .map(
            (s) =>
              `${s.state_label || s.label || s.state_type || s}${
                s.surfaces && s.surfaces.length > 0 ? ` [${s.surfaces.join(",")}]` : ""
              }`
          )
          .join(", ")
      : "Healthy";

  const titleText = `${quadLabel} (Universal #${univNum} • FDI ${num})\n${anatName}\nStatus: ${statesSummary}`;

  const handleClick = (e) => {
    if (!interactive) return;
    if (onSelect) onSelect(num);
    if (onClick) onClick(e);
  };

  return (
    <div
      onClick={handleClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        width: isLarge ? "clamp(36px, 9vw, 52px)" : "clamp(24px, 5.5vw, 38px)",
        height: isLarge ? "clamp(48px, 11.5vw, 64px)" : "clamp(34px, 7.2vw, 48px)",
        border: activeSelected
          ? "2px solid var(--primary)"
          : condColor
          ? `1px solid ${condColor}`
          : "1px solid var(--border-color)",
        borderRadius: 6,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "3px 2px",
        cursor: interactive ? "pointer" : "default",
        backgroundColor: activeSelected
          ? "var(--primary-bg)"
          : isHovered && interactive
          ? "var(--bg-app)"
          : "var(--bg-surface)",
        boxShadow: activeSelected
          ? "0 0 0 2px var(--primary), 0 2px 6px rgba(47, 111, 106, 0.25)"
          : "none",
        zIndex: activeSelected ? 2 : 1,
        transition: "all 100ms",
        flexShrink: 0,
        position: "relative",
        overflow: "hidden",
      }}
      title={titleText}
    >
      {condColor && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: condColor,
            opacity: 0.18,
          }}
        />
      )}
      <span
        style={{
          fontSize: isLarge ? "clamp(11px, 2.8vw, 13px)" : "clamp(9px, 2.2vw, 11px)",
          fontWeight: 800,
          color: activeSelected ? "var(--primary)" : "var(--text-main)",
          position: "relative",
          zIndex: 1,
          letterSpacing: "-0.3px",
          whiteSpace: "nowrap",
        }}
      >
        {displayLabel}
      </span>

      <div
        style={{
          width: isLarge ? "clamp(20px, 4.5vw, 28px)" : "clamp(16px, 3.8vw, 23px)",
          height: isLarge ? "clamp(20px, 4.5vw, 28px)" : "clamp(16px, 3.8vw, 23px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          zIndex: 1,
        }}
      >
        <ToothGraphic toothNumber={num} states={statesList} size="100%" isSelected={activeSelected} />
      </div>
    </div>
  );
}

export default ToothBox;
