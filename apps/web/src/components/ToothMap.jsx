"use client";
import { useState } from "react";

const CONDITIONS = [
  { key: "healthy", label: "Healthy", color: "var(--success)" },
  { key: "decay", label: "Decay / Caries", color: "var(--danger)" },
  { key: "filled", label: "Filled", color: "var(--primary)" },
  { key: "crown", label: "Crown", color: "#8B5CF6" },
  { key: "missing", label: "Missing", color: "var(--text-secondary)" },
  { key: "root_canal", label: "Root Canal", color: "var(--warning)" },
  { key: "bridge", label: "Bridge", color: "#EC4899" },
  { key: "implant", label: "Implant", color: "#14B8A6" },
  { key: "planned", label: "Planned Treatment", color: "#F97316" },
];

const UPPER_TEETH = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_TEETH = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

const UPPER_PRIMARY = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
const LOWER_PRIMARY = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

function getToothDisplayLabel(tooth, isPrimary) {
  if (isPrimary) {
    if (tooth >= 51 && tooth <= 55) return String.fromCharCode(64 + (tooth - 50));
    if (tooth >= 61 && tooth <= 65) return String.fromCharCode(64 + (tooth - 60));
    if (tooth >= 71 && tooth <= 75) return String.fromCharCode(64 + (tooth - 70));
    if (tooth >= 81 && tooth <= 85) return String.fromCharCode(64 + (tooth - 80));
  } else {
    if (tooth >= 11 && tooth <= 18) return tooth - 10;
    if (tooth >= 21 && tooth <= 28) return tooth - 20;
    if (tooth >= 31 && tooth <= 38) return tooth - 30;
    if (tooth >= 41 && tooth <= 48) return tooth - 40;
  }
  return tooth;
}

function ToothBox({ num, state, isSelected, isHovered, isPrimary, onClick, onMouseEnter, onMouseLeave, interactive, isLarge = false }) {
  const cond = CONDITIONS.find((c) => c.key === state);
  return (
    <div
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        width: isLarge ? "clamp(34px, 8.5vw, 48px)" : "clamp(20px, 5.2vw, 36px)",
        height: isLarge ? "clamp(46px, 11vw, 62px)" : "clamp(30px, 7vw, 44px)",
        border: `2px solid ${isSelected ? "var(--primary)" : cond ? cond.color : "var(--border-color)"}`,
        borderRadius: 6,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "2px 1px",
        cursor: interactive ? "pointer" : "default",
        backgroundColor: isSelected ? "var(--primary-bg)" : isHovered && interactive ? "var(--bg-app)" : "var(--bg-surface)",
        transition: "all 100ms",
        flexShrink: 0,
        position: "relative",
        overflow: "hidden",
      }}
      title={`Tooth ${num}${cond ? ` - ${cond.label}` : ""}`}
    >
      {cond && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: cond.color,
            opacity: 0.32,
          }}
        />
      )}
      <span style={{ fontSize: isLarge ? "clamp(11px, 2.8vw, 13px)" : "clamp(9px, 2.2vw, 11px)", fontWeight: 700, color: "var(--text-main)", position: "relative", zIndex: 1 }}>
        {getToothDisplayLabel(num, isPrimary)}
      </span>
      <div
        style={{
          width: isLarge ? "clamp(16px, 4.2vw, 24px)" : "clamp(12px, 3.2vw, 21px)",
          height: isLarge ? "clamp(16px, 4.2vw, 24px)" : "clamp(12px, 3.2vw, 21px)",
          borderRadius: "50%",
          backgroundColor: cond ? cond.color : "var(--bg-subtle)",
          border: `1px solid ${cond ? cond.color : "var(--border-color)"}`,
          position: "relative",
          zIndex: 1,
          boxShadow: cond ? `0 0 0 2px ${cond.color}` : "none",
        }}
      />
    </div>
  );
}

export { CONDITIONS };

export function ToothMap({
  selectedTeeth = [],
  toothStates = {},
  onChange = () => {},
  selectionMode = "multiple",
  readOnly = false,
  isPrimary: isPrimaryProp,
  onTogglePrimary,
  showToggle = true,
}) {
  const [hoveredTooth, setHoveredTooth] = useState(null);
  const [isPrimaryInternal, setIsPrimaryInternal] = useState(false);
  const [mobileQuadrant, setMobileQuadrant] = useState("all");

  const isPrimary = isPrimaryProp !== undefined ? isPrimaryProp : isPrimaryInternal;
  const handleToggle = () => {
    if (onTogglePrimary) {
      onTogglePrimary(!isPrimary);
    } else {
      setIsPrimaryInternal((v) => !v);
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

  const interactive = !readOnly && selectionMode !== "none";

  const handleToothClick = (tooth) => {
    if (!interactive) return;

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
    const isSelected = selectedTeeth.includes(tooth);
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
        onClick={() => handleToothClick(tooth)}
        onMouseEnter={() => setHoveredTooth(tooth)}
        onMouseLeave={() => setHoveredTooth(null)}
      />
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", maxWidth: "100%", overflowX: "hidden" }}>
      {/* Controls & Quadrant Pills */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 8, marginBottom: 16 }}>
        {showToggle && (
          <button
            onClick={() => handleToggle()}
            style={{
              padding: "6px 12px",
              borderRadius: "6px",
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-surface)",
              cursor: "pointer",
              fontSize: "12px",
              fontWeight: "600",
              color: "var(--text-main)",
            }}
          >
            {isPrimary ? "Permanent Teeth" : "Primary Teeth"}
          </button>
        )}

        {/* Mobile Quadrant Zoom Selector */}
        <div className="flex md:hidden" style={{ gap: 4, flexWrap: "wrap", justifyContent: "center" }}>
          {[
            { id: "all", label: "Full Arch" },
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
                backgroundColor: mobileQuadrant === q.id ? "var(--primary)" : "var(--bg-surface)",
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
        <div style={{ width: "100%", padding: "12px", backgroundColor: "var(--bg-app)", borderRadius: "10px", border: "1px solid var(--border-color)", marginBottom: 16 }}>
          <div style={{ textAlign: "center", fontSize: "12px", fontWeight: 700, color: "var(--text-main)", marginBottom: 10 }}>
            {mobileQuadrant === "UR" && "Upper Right Quadrant (Q1)"}
            {mobileQuadrant === "UL" && "Upper Left Quadrant (Q2)"}
            {mobileQuadrant === "LL" && "Lower Left Quadrant (Q3)"}
            {mobileQuadrant === "LR" && "Lower Right Quadrant (Q4)"}
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap" }}>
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
              fontWeight: 500,
              textAlign: "center",
            }}
          >
            UPPER JAW (Maxilla)
          </div>
          <div className="overflow-x-auto mobile-scroll-x max-w-full w-full pb-1" style={{ WebkitOverflowScrolling: "touch" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 3,
                marginBottom: 20,
                position: "relative",
                minWidth: "max-content",
                margin: "0 auto",
              }}
            >
              <div className="hidden sm:block" style={{ position: "absolute", left: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 14 }}>R</div>
              <div style={{ display: "flex", gap: 3, padding: "0 10px" }}>
                {upperRight.map((t) => renderTooth(t))}
                <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                {upperLeft.map((t) => renderTooth(t))}
              </div>
              <div className="hidden sm:block" style={{ position: "absolute", right: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 14 }}>L</div>
            </div>
          </div>

          {/* Divider */}
          <div
            style={{
              height: 2,
              backgroundColor: "var(--bg-subtle)",
              margin: "0 0 20px",
              borderRadius: 1,
              width: "100%",
            }}
          />

          {/* Lower Jaw */}
          <div className="overflow-x-auto mobile-scroll-x max-w-full w-full pb-1" style={{ WebkitOverflowScrolling: "touch" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: 3,
                marginBottom: 6,
                position: "relative",
                minWidth: "max-content",
                margin: "0 auto",
              }}
            >
              <div className="hidden sm:block" style={{ position: "absolute", left: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 14 }}>R</div>
              <div style={{ display: "flex", gap: 3, padding: "0 10px" }}>
                {lowerRight.map((t) => renderTooth(t))}
                <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                {lowerLeft.map((t) => renderTooth(t))}
              </div>
              <div className="hidden sm:block" style={{ position: "absolute", right: 0, fontWeight: "bold", color: "var(--text-muted)", fontSize: 14 }}>L</div>
            </div>
          </div>
          <div
            style={{
              marginTop: 6,
              fontSize: 11,
              color: "var(--text-muted)",
              fontWeight: 500,
              textAlign: "center",
            }}
          >
            LOWER JAW (Mandible)
          </div>
        </>
      )}

      {/* Legend */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          marginTop: 20,
          paddingTop: 14,
          borderTop: "1px solid var(--bg-subtle)",
          justifyContent: "center",
        }}
      >
        {CONDITIONS.map((c) => (
          <div
            key={c.key}
            style={{ display: "flex", alignItems: "center", gap: 4 }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                backgroundColor: c.color,
              }}
            />
            <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
              {c.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
