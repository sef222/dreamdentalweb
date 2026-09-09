import React from "react";

// Anatomical surface quadrant orientation helper:
// In dental charting, viewed from the dentist facing the patient:
// Upper Right (Q1) & Lower Right (Q4): Mesial is to the RIGHT (towards midline), Distal is to the LEFT.
// Upper Left (Q2) & Lower Left (Q3): Mesial is to the LEFT (towards midline), Distal is to the RIGHT.
export function getSurfaceOrientation(toothNumber) {
  const n = parseInt(toothNumber, 10);
  // Quadrants 1, 4, 5, 8 are Patient's Right (viewer's Left side of mouth, midline is to their Right)
  const isPatientRight = (n >= 11 && n <= 18) || (n >= 41 && n <= 48) || (n >= 51 && n <= 55) || (n >= 81 && n <= 85);
  return {
    isPatientRight,
    leftSurface: isPatientRight ? "D" : "M",
    rightSurface: isPatientRight ? "M" : "D",
  };
}

export function ToothGraphic({
  toothNumber,
  states = [],
  size = 24,
  interactiveSurfaces = false,
  selectedSurfaces = [],
  onSurfaceClick = null,
  activeStateType = null,
  className = "",
  style = {},
  isSelected = false,
}) {
  // Normalize states array: can accept array of state objects or legacy single state string
  const normalizedStates = Array.isArray(states)
    ? states
    : typeof states === "string" && states
    ? [{ state_type: states, surfaces: [] }]
    : [];

  const stateTypes = new Set(normalizedStates.map((s) => s.state_type));

  // Determine surface orientation
  const { leftSurface, rightSurface } = getSurfaceOrientation(toothNumber || 11);

  // Surface color resolution:
  // Check which condition affects which surface
  const getSurfaceFill = (surfCode) => {
    // In interactive editor mode:
    if (interactiveSurfaces && selectedSurfaces.includes(surfCode)) {
      if (activeStateType === "caries" || activeStateType === "decay") return "var(--danger, #EF4444)";
      if (activeStateType === "filled") return "var(--primary, #2F6F6A)";
      if (activeStateType === "watch") return "#EAB308";
      if (activeStateType === "fracture") return "#DC2626";
      return "var(--primary, #2F6F6A)";
    }

    // Check states in order of clinical priority
    // 1. Caries
    const caries = normalizedStates.find((s) => s.state_type === "caries" || s.state_type === "decay");
    if (caries) {
      if (!caries.surfaces || caries.surfaces.length === 0 || caries.surfaces.includes(surfCode)) {
        return "var(--danger, #EF4444)";
      }
    }

    // 2. Filled / Restoration
    const filled = normalizedStates.find((s) => s.state_type === "filled");
    if (filled) {
      if (!filled.surfaces || filled.surfaces.length === 0 || filled.surfaces.includes(surfCode)) {
        return "var(--primary, #2F6F6A)";
      }
    }

    // 3. Fracture
    const fracture = normalizedStates.find((s) => s.state_type === "fracture");
    if (fracture) {
      if (fracture.surfaces && fracture.surfaces.includes(surfCode)) {
        return "#DC2626";
      }
    }

    // 4. Watch
    const watch = normalizedStates.find((s) => s.state_type === "watch");
    if (watch) {
      if (watch.surfaces && watch.surfaces.includes(surfCode)) {
        return "rgba(234, 179, 8, 0.4)";
      }
    }

    // Default neutral enamel color
    return "var(--bg-card, #FFFFFF)";
  };

  const hasCrown = stateTypes.has("crown");
  const hasRootCanal = stateTypes.has("root_canal");
  const hasMissing = stateTypes.has("missing");
  const hasExtractionPlanned = stateTypes.has("extraction_planned") || stateTypes.has("planned");
  const hasImplant = stateTypes.has("implant");
  const hasBridge = stateTypes.has("bridge");
  const hasFracture = stateTypes.has("fracture");
  const hasWatch = stateTypes.has("watch");
  const hasHealthy = stateTypes.has("healthy") || stateTypes.size === 0;

  // Geometry: 100x100 coordinate space
  // Center: 50, 50. Center box: 34 to 66
  const centerBox = { x: 32, y: 32, size: 36, r: 6 };

  const handleSurface = (code, e) => {
    if (interactiveSurfaces && onSurfaceClick) {
      e.stopPropagation();
      onSurfaceClick(code);
    }
  };

  return (
    <div
      style={{
        width: size,
        height: size,
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        opacity: hasMissing ? 0.45 : 1,
        transition: "opacity 150ms ease",
        ...style,
      }}
      className={className}
    >
      <svg
        viewBox="0 0 100 100"
        width="100%"
        height="100%"
        style={{
          overflow: "visible",
          cursor: interactiveSurfaces ? "pointer" : "default",
        }}
      >
        <defs>
          <filter id={`shadow-${toothNumber}`} x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="1" stdDeviation="1" floodOpacity="0.1" />
          </filter>
        </defs>

        {/* Base Tooth Surface Disk / Border */}
        <circle
          cx="50"
          cy="50"
          r="47"
          fill="var(--bg-surface, #ECE9E2)"
          stroke={
            hasCrown
              ? "#8B5CF6"
              : isSelected
              ? "var(--primary, #2F6F6A)"
              : "var(--border-color, rgba(24, 37, 43, 0.16))"
          }
          strokeWidth={hasCrown ? 5 : isSelected ? 2.5 : 1}
        />

        {/* 1. TOP SURFACE: Buccal (B) */}
        <path
          d="M 17 21 C 26 10, 74 10, 83 21 L 68 32 L 32 32 Z"
          fill={getSurfaceFill("B")}
          stroke="var(--border-color, rgba(24, 37, 43, 0.16))"
          strokeWidth="1"
          onClick={(e) => handleSurface("B", e)}
          style={{ transition: "fill 120ms ease" }}
        />

        {/* 2. BOTTOM SURFACE: Lingual (L) */}
        <path
          d="M 17 79 C 26 90, 74 90, 83 79 L 68 68 L 32 68 Z"
          fill={getSurfaceFill("L")}
          stroke="var(--border-color, rgba(24, 37, 43, 0.16))"
          strokeWidth="1"
          onClick={(e) => handleSurface("L", e)}
          style={{ transition: "fill 120ms ease" }}
        />

        {/* 3. LEFT SURFACE: (Mesial or Distal) */}
        <path
          d="M 21 17 C 10 26, 10 74, 21 83 L 32 68 L 32 32 Z"
          fill={getSurfaceFill(leftSurface)}
          stroke="var(--border-color, rgba(24, 37, 43, 0.16))"
          strokeWidth="1"
          onClick={(e) => handleSurface(leftSurface, e)}
          style={{ transition: "fill 120ms ease" }}
        />

        {/* 4. RIGHT SURFACE: (Distal or Mesial) */}
        <path
          d="M 79 17 C 90 26, 90 74, 79 83 L 68 68 L 68 32 Z"
          fill={getSurfaceFill(rightSurface)}
          stroke="var(--border-color, rgba(24, 37, 43, 0.16))"
          strokeWidth="1"
          onClick={(e) => handleSurface(rightSurface, e)}
          style={{ transition: "fill 120ms ease" }}
        />

        {/* 5. CENTER SURFACE: Occlusal / Incisal (O) */}
        <rect
          x={centerBox.x}
          y={centerBox.y}
          width={centerBox.size}
          height={centerBox.size}
          rx={centerBox.r}
          fill={getSurfaceFill("O")}
          stroke="var(--border-color, rgba(24, 37, 43, 0.16))"
          strokeWidth="1"
          onClick={(e) => handleSurface("O", e)}
          style={{ transition: "fill 120ms ease" }}
        />

        {/* OVERLAY 1: Crown (Golden/Purple Outline + Cap) */}
        {hasCrown && (
          <g>
            <circle
              cx="50"
              cy="50"
              r="47"
              fill="none"
              stroke="#8B5CF6"
              strokeWidth="5"
              strokeDasharray="none"
            />
            {/* Crown top peaks */}
            <path
              d="M 32 10 L 38 18 L 50 12 L 62 18 L 68 10 L 64 22 L 36 22 Z"
              fill="#8B5CF6"
              opacity="0.9"
            />
          </g>
        )}

        {/* OVERLAY 2: Root Canal (Vertical canal line / stripe in center) */}
        {hasRootCanal && (
          <g>
            {/* Canal vertical line */}
            <line
              x1="50"
              y1="12"
              x2="50"
              y2="88"
              stroke="#D97706"
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Canal nerve fill accent */}
            <line
              x1="50"
              y1="18"
              x2="50"
              y2="82"
              stroke="#FBBF24"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* OVERLAY 3: Implant (Titanium screw post at base/center) */}
        {hasImplant && (
          <g>
            {/* Screw thread post */}
            <rect x="42" y="52" width="16" height="42" rx="3" fill="#14B8A6" stroke="#0F766E" strokeWidth="1.5" />
            <line x1="42" y1="62" x2="58" y2="62" stroke="#FFFFFF" strokeWidth="1.5" />
            <line x1="42" y1="72" x2="58" y2="72" stroke="#FFFFFF" strokeWidth="1.5" />
            <line x1="42" y1="82" x2="58" y2="82" stroke="#FFFFFF" strokeWidth="1.5" />
            {/* Hex head */}
            <polygon points="40,52 60,52 56,44 44,44" fill="#0F766E" />
          </g>
        )}

        {/* OVERLAY 4: Bridge (Pontic bar connector across tooth) */}
        {hasBridge && (
          <g>
            <rect x="4" y="44" width="92" height="12" rx="3" fill="#EC4899" opacity="0.85" />
            <rect x="8" y="46" width="84" height="4" rx="1" fill="#FDF2F8" opacity="0.6" />
          </g>
        )}

        {/* OVERLAY 5: Fracture (Jagged crack line) */}
        {hasFracture && (
          <path
            d="M 22 28 L 44 46 L 38 56 L 62 70 L 58 84"
            fill="none"
            stroke="#DC2626"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* OVERLAY 6: Extraction Planned (Bold diagonal slash) */}
        {hasExtractionPlanned && (
          <line
            x1="16"
            y1="84"
            x2="84"
            y2="16"
            stroke="#F97316"
            strokeWidth="7"
            strokeLinecap="round"
          />
        )}

        {/* OVERLAY 7: Missing (Bold cross X + faded) */}
        {hasMissing && (
          <g>
            <line x1="16" y1="16" x2="84" y2="84" stroke="var(--text-secondary, #6B7280)" strokeWidth="7" strokeLinecap="round" />
            <line x1="84" y1="16" x2="16" y2="84" stroke="var(--text-secondary, #6B7280)" strokeWidth="7" strokeLinecap="round" />
          </g>
        )}

        {/* OVERLAY 8: Watch / Monitor (Amber alert badge in corner) */}
        {hasWatch && (
          <g>
            <circle cx="80" cy="20" r="13" fill="#EAB308" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="80" cy="20" r="4" fill="#78350F" />
          </g>
        )}

        {/* Labels for Interactive mode in editor preview */}
        {interactiveSurfaces && (
          <g style={{ fontSize: "9px", fontWeight: "700", fill: "var(--text-main)", userSelect: "none", pointerEvents: "none" }}>
            <text x="50" y="24" textAnchor="middle">B</text>
            <text x="50" y="83" textAnchor="middle">L</text>
            <text x="23" y="53" textAnchor="middle">{leftSurface}</text>
            <text x="77" y="53" textAnchor="middle">{rightSurface}</text>
            <text x="50" y="53" textAnchor="middle">O</text>
          </g>
        )}
      </svg>
    </div>
  );
}
