"use client";
import { CheckCircle2, Zap, Ruler, AlertTriangle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import AppLayout, { getUser, hasPermission } from "@/components/AppLayout";
import { Button } from "@/components/ui";
import { useLanguage } from "@/utils/useLanguage";

const getSampleTips = (t) => [
  t("Use invert for bright-on-dark film review."),
  t("Increase contrast for subtle root and bone detail."),
  t("Set calibration before measuring distances."),
  t("For auto-calibration, draw a line over a known reference object (e.g. a ruler or implant of known size) then enter its real length."),
];

// Estimate physical mm/pixel from screen DPI
function estimateMmPerPixelFromScreen() {
  // Standard dental monitor is typically 96–110 DPI
  // 1 inch = 25.4 mm → mm/px = 25.4 / DPI
  const dpi = window.devicePixelRatio
    ? 96 * window.devicePixelRatio
    : 96;
  return 25.4 / dpi;
}

export default function XrayViewerPage() {
  const { t } = useLanguage();
  const sampleTips = useMemo(() => getSampleTips(t), [t]);
  const [imageUrl, setImageUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(120);
  const [invert, setInvert] = useState(false);
  const [grayscale, setGrayscale] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState(null);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState([]);
  const [mmPerPixel, setMmPerPixel] = useState(0.1);
  const [allowed, setAllowed] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Calibration state
  const [calibMode, setCalibMode] = useState(false);
  const [calibPoints, setCalibPoints] = useState([]);
  const [calibKnownMm, setCalibKnownMm] = useState("10");
  const [calibResult, setCalibResult] = useState(null); // { px, mm, mmPerPixel }
  const [calibSource, setCalibSource] = useState("manual"); // 'manual' | 'screen' | 'object'

  const objectUrlRef = useRef("");
  const fileInputRef = useRef(null);
  const imgRef = useRef(null);

  useEffect(() => {
    const user = getUser();
    setAllowed(hasPermission(user, "xray_viewer"));

    const params = new URLSearchParams(window.location.search);
    const xrayId = params.get("id");
    if (xrayId) {
      const token = sessionStorage.getItem("dental_token");
      fetch(`/api/files/xrays/${xrayId}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((res) => {
          if (!res.ok) throw new Error(`Server returned ${res.status}`);
          const ct = res.headers.get('Content-Type') || '';
          if (!ct.startsWith('image/')) throw new Error(`Non-image response: ${ct}`);
          return res.blob();
        })
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          objectUrlRef.current = url;
          setImageUrl(url);
          setFileName(`XRay-${xrayId}`);
          setLoadError("");
        })
        .catch((err) => {
          console.error("X-Ray load error:", err);
          setLoadError(err.message || "Failed to load radiograph");
        });
    }

    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const filter = useMemo(
    () =>
      [
        grayscale ? "grayscale(1)" : "",
        invert ? "invert(1)" : "",
        `brightness(${brightness}%)`,
        `contrast(${contrast}%)`,
      ]
        .filter(Boolean)
        .join(" "),
    [brightness, contrast, grayscale, invert],
  );

  const measurement = useMemo(() => {
    if (measurePoints.length !== 2) return null;
    const [a, b] = measurePoints;
    const px = Math.hypot(b.x - a.x, b.y - a.y) / zoom;
    return { px, mm: px * mmPerPixel };
  }, [measurePoints, mmPerPixel, zoom]);

  const loadFile = (file) => {
    if (!file) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setImageUrl(url);
    setFileName(file.name);
    setMeasurePoints([]);
    setCalibPoints([]);
    setCalibResult(null);
    setOffset({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
  };

  const resetView = () => {
    setBrightness(100);
    setContrast(120);
    setInvert(false);
    setGrayscale(true);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    setMeasurePoints([]);
    setCalibPoints([]);
    setCalibResult(null);
  };

  // Auto-calibrate using screen DPI
  const autoCalibScreen = () => {
    const mmpp = estimateMmPerPixelFromScreen();
    setMmPerPixel(Number(mmpp.toFixed(4)));
    setCalibSource("screen");
    setCalibResult(null);
  };

  // Finish calibration from drawn line
  const applyCalibration = () => {
    if (calibPoints.length !== 2) return;
    const [a, b] = calibPoints;
    const px = Math.hypot(b.x - a.x, b.y - a.y) / zoom;
    const knownMm = parseFloat(calibKnownMm);
    if (!knownMm || !px) return;
    const mmpp = knownMm / px;
    setMmPerPixel(Number(mmpp.toFixed(4)));
    setCalibSource("object");
    setCalibResult({ px: px.toFixed(0), mm: knownMm, mmPerPixel: mmpp.toFixed(4) });
    setCalibMode(false);
    setCalibPoints([]);
  };

  const handlePointerDown = (e) => {
    if (!imageUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const point = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    if (calibMode) {
      setCalibPoints((pts) => (pts.length >= 2 ? [point] : [...pts, point]));
      return;
    }
    if (measureMode) {
      setMeasurePoints((pts) => (pts.length >= 2 ? [point] : [...pts, point]));
      return;
    }
    setDragStart({ x: e.clientX, y: e.clientY, offsetX: offset.x, offsetY: offset.y });
  };

  const handlePointerMove = (e) => {
    if (!dragStart || measureMode || calibMode) return;
    setOffset({
      x: dragStart.offsetX + e.clientX - dragStart.x,
      y: dragStart.offsetY + e.clientY - dragStart.y,
    });
  };

  const handleWheel = (e) => {
    if (!imageUrl) return;
    e.preventDefault();
    const next = zoom + (e.deltaY > 0 ? -0.1 : 0.1);
    setZoom(Math.min(4, Math.max(0.25, Number(next.toFixed(2)))));
  };

  const calibSourceLabel = {
    manual: t("Manual"),
    screen: t("Screen DPI estimate"),
    object: t("Known-object calibration"),
  }[calibSource];

  return (
    <AppLayout>
      <div style={{ minHeight: "100vh", backgroundColor: "var(--bg-app)" }}>
        <div className="h-auto md:h-[68px] py-4 md:py-0 px-4 md:px-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b bg-card border-color"
          style={{
            backgroundColor: "var(--bg-card)",
          }}
        >
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>
              {t("X-ray Viewer")}
            </h1>
            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 3 }}>
              {fileName || t("Load a radiograph to inspect locally")}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Button variant="primary" size="sm" onClick={() => fileInputRef.current?.click()}>
              {t("Open Image")}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.dcm"
              onChange={(e) => loadFile(e.target.files?.[0])}
              style={{ display: "none" }}
            />
            <Button variant="secondary" size="sm" onClick={resetView}>
              {t("Reset")}
            </Button>
          </div>
        </div>

        {!allowed ? (
          <div style={{ padding: 32, color: "var(--danger)", fontSize: 14 }}>
            {t("You do not have permission to open the X-ray viewer.")}
          </div>
        ) : (
          <div className="flex flex-col xl:grid xl:grid-cols-[280px_1fr_280px]" style={{ minHeight: "calc(100vh - 68px)" }}>
            {/* Left Panel — Image Controls */}
            <aside style={sidePanel}>
              <SectionTitle label={t("Image")} />
              <Control label={t("Brightness")} value={`${brightness}%`}>
                <input type="range" min="20" max="220" value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))} style={range} />
              </Control>
              <Control label={t("Contrast")} value={`${contrast}%`}>
                <input type="range" min="20" max="260" value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))} style={range} />
              </Control>
              <Control label={t("Zoom")} value={`${Math.round(zoom * 100)}%`}>
                <input type="range" min="0.25" max="4" step="0.05" value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))} style={range} />
              </Control>
              <Control label={t("Rotation")} value={`${rotation}°`}>
                <input type="range" min="-180" max="180" step="1" value={rotation}
                  onChange={(e) => setRotation(Number(e.target.value))} style={range} />
              </Control>
              <label style={checkRow}>
                <input type="checkbox" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} />
                {t("Grayscale")}
              </label>
              <label style={checkRow}>
                <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} />
                {t("Invert")}
              </label>

              {/* Calibration Section */}
              <SectionTitle label={t("Calibration")} />

              {/* Current mm/px badge */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "8px 10px", borderRadius: 8,
                backgroundColor: calibSource === "manual" ? "var(--bg-app)" : "var(--primary-bg)",
                border: `1px solid ${calibSource === "manual" ? "var(--border-color)" : "var(--primary)"}`,
                marginBottom: 10,
              }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>
                    {mmPerPixel.toFixed(4)}
                    <span style={{ fontSize: 11, fontWeight: 400, color: "var(--text-muted)", marginLeft: 4 }}>{t("mm/px")}</span>
                  </div>
                  <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                    {calibSourceLabel}
                  </div>
                </div>
                {calibSource !== "manual" && (
                  <span style={{ fontSize: 18 }}><CheckCircle2 className="h-5 w-5 inline-block" /></span>
                )}
              </div>

              {/* Method 1: Screen DPI estimate */}
              <button onClick={autoCalibScreen} style={{ ...ghostButton, marginBottom: 8, fontSize: 12 }}>
                <Zap className="h-5 w-5 inline-block" /> {t("Auto (Screen DPI)")}
              </button>

              {/* Method 2: Known-object calibration */}
              <button
                onClick={() => {
                  if (!imageUrl) return;
                  setCalibMode((v) => !v);
                  setCalibPoints([]);
                  setMeasureMode(false);
                }}
                style={calibMode ? activeButton : { ...ghostButton, fontSize: 12 }}
              >
                <Ruler className="h-5 w-5 inline-block" /> {calibMode ? t("Click 2 points on image…") : t("Calibrate via Known Object")}
              </button>

              {calibMode && (
                <div style={{
                  marginTop: 10, padding: 12, borderRadius: 8,
                  backgroundColor: "var(--bg-app)", border: "1px solid var(--primary)",
                }}>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                    {t("Step 1: Click two points on a reference of known size (e.g. ruler, implant, crown).")}
                  </div>
                  <div style={{
                    fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginBottom: 4
                  }}>
                    {t("Points placed:")} {calibPoints.length}/2
                  </div>
                  {calibPoints.length === 2 && (
                    <>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 6 }}>
                        {t("Step 2: Enter the real-world length of that line:")}
                      </div>
                      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                        <input
                          type="number"
                          min="0.1"
                          step="0.1"
                          value={calibKnownMm}
                          onChange={(e) => setCalibKnownMm(e.target.value)}
                          style={{ ...numberInput, marginBottom: 0, flex: 1 }}
                          placeholder={t("mm")}
                        />
                        <span style={{ fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" }}>{t("mm")}</span>
                      </div>
                      <button
                        onClick={applyCalibration}
                        style={{ ...primaryButton, width: "100%", display: "block", textAlign: "center" }}
                      >
                        {t("Apply Calibration")}
                      </button>
                    </>
                  )}
                </div>
              )}

              {calibResult && (
                <div style={{ ...resultBox, marginTop: 8, fontSize: 13 }}>
                  <div style={{ fontWeight: 700, color: "var(--success)" }}><CheckCircle2 className="h-5 w-5 inline-block" /> {t("Calibrated!")}</div>
                  <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 4 }}>
                    {calibResult.px}px → {calibResult.mm}mm = <strong>{calibResult.mmPerPixel} mm/px</strong>
                  </div>
                </div>
              )}

              {/* Manual override */}
              <div style={{ marginTop: 12 }}>
                <label style={{ ...smallLabel, marginBottom: 4 }}>{t("Manual override (mm/px)")}</label>
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={mmPerPixel}
                  onChange={(e) => {
                    setMmPerPixel(Number(e.target.value) || 0.1);
                    setCalibSource("manual");
                    setCalibResult(null);
                  }}
                  style={numberInput}
                />
              </div>
            </aside>

            {/* Main Canvas */}
            <main
              dir="ltr"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDragStart(null)}
              onPointerLeave={() => setDragStart(null)}
              onWheel={handleWheel}
              style={{
                position: "relative",
                overflow: "hidden",
                backgroundColor: "#0B1120",
                cursor: calibMode ? "crosshair" : measureMode ? "crosshair" : dragStart ? "grabbing" : "grab",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                direction: "ltr",
              }}
              className="flex-1 min-h-[50vh] xl:min-h-0"
            >
              {loadError ? (
                <div style={{ textAlign: "center", padding: 32 }}>
                  <div style={{ fontSize: 46, marginBottom: 12 }}><AlertTriangle className="h-5 w-5 inline-block" />️</div>
                  <div style={{ fontWeight: 700, fontSize: 18, color: "#ef4444" }}>
                    Failed to load radiograph
                  </div>
                  <div style={{ fontSize: 13, marginTop: 8, color: "var(--text-muted)", maxWidth: 400 }}>
                    {loadError}
                  </div>
                </div>
              ) : imageUrl ? (
                <>
                  <img
                    ref={imgRef}
                    src={imageUrl}
                    alt="Dental X-ray"
                    draggable={false}
                    onError={() => setLoadError("Image could not be decoded by the browser")}
                    style={{
                      maxWidth: "100%",
                      maxHeight: "86%",
                      transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                      filter,
                      transformOrigin: "center",
                      userSelect: "none",
                      boxShadow: "0 24px 80px rgba(0,0,0,0.45)",
                    }}
                  />
                  <MeasurementOverlay points={measurePoints} color="#22D3EE" />
                  <MeasurementOverlay points={calibPoints} color="#F59E0B" dashed />
                  {/* Mode banner */}
                  {(calibMode || measureMode) && (
                    <div style={{
                      position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)",
                      backgroundColor: calibMode ? "rgba(245,158,11,0.9)" : "rgba(34,211,238,0.9)",
                      color: "#000", padding: "6px 16px", borderRadius: 20, fontSize: 13, fontWeight: 700,
                      pointerEvents: "none",
                    }}>
                      {calibMode
                        ? ` Calibration mode — ${calibPoints.length === 0 ? "click first point" : calibPoints.length === 1 ? "click second point" : "enter mm in panel"}`
                        : ` Measurement mode — ${measurePoints.length === 0 ? "click first point" : measurePoints.length === 1 ? "click second point" : "drag to remeasure"}`}
                    </div>
                  )}
                </>
              ) : (
                <div style={{ textAlign: "center", color: "var(--border-color)" }}>
                  <div style={{ fontSize: 46, marginBottom: 12 }}>▣</div>
                  <div style={{ fontWeight: 700, fontSize: 18, color: "var(--text-muted)" }}>
                    {t("Open an X-ray image")}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 6, color: "var(--text-light)" }}>
                    {t("PNG, JPG, and browser-supported image formats work here.")}
                  </div>
                </div>
              )}
            </main>

            {/* Right Panel — Measure & Notes */}
            <aside style={{ ...sidePanel, borderInlineEnd: "none", borderInlineStart: "1px solid var(--border-color)" }}>
              <SectionTitle label={t("Measure Distance")} />
              <button
                onClick={() => {
                  setMeasureMode((v) => !v);
                  setMeasurePoints([]);
                  setCalibMode(false);
                }}
                style={measureMode ? activeButton : ghostButton}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Ruler className="h-4 w-4" />
                  {measureMode ? t("Measuring…") : t("Measure Distance")}
                </span>
              </button>
              {measurement && (
                <div style={resultBox}>
                  <div style={{ fontSize: 26, fontWeight: 800, color: "var(--text-main)" }}>
                    {measurement.mm.toFixed(2)} <span style={{ fontSize: 14, fontWeight: 400 }}>mm</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    {measurement.px.toFixed(0)} px × {mmPerPixel.toFixed(4)} mm/px
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                    {t("Calibration:")} {calibSourceLabel}
                  </div>
                </div>
              )}

              <SectionTitle label={t("Review Notes")} />
              <textarea
                placeholder={t("Clinical notes...")}
                style={{
                  ...numberInput,
                  height: 140,
                  resize: "vertical",
                  lineHeight: 1.5,
                  backgroundColor: "var(--bg-app)",
                }}
              />
              <SectionTitle label={t("Tips")} />
              {sampleTips.map((tip) => (
                <div key={tip} style={tipRow}>
                  {tip}
                </div>
              ))}
            </aside>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function MeasurementOverlay({ points, color = "#22D3EE", dashed = false }) {
  if (!points.length) return null;
  const [a, b] = points;
  return (
    <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
      {b && (
        <line
          x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          stroke={color} strokeWidth="2"
          strokeDasharray={dashed ? "6 4" : undefined}
        />
      )}
      {points.map((p, index) => (
        <g key={index}>
          <circle cx={p.x} cy={p.y} r="6" fill={color} opacity={0.3} />
          <circle cx={p.x} cy={p.y} r="4" fill={color} stroke="#fff" strokeWidth="1.5" />
          <text x={p.x + 8} y={p.y - 6} fill={color} fontSize="11" fontWeight="700">
            {index === 0 ? "A" : "B"}
          </text>
        </g>
      ))}
    </svg>
  );
}

function SectionTitle({ label }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 700, color: "var(--text-secondary)",
      textTransform: "uppercase", margin: "18px 0 10px", letterSpacing: "0.04em",
    }}>
      {label}
    </div>
  );
}

function Control({ label, value, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-main)", marginBottom: 6 }}>
        <span>{label}</span>
        <span style={{ fontWeight: 600 }}>{value}</span>
      </div>
      {children}
    </div>
  );
}

const sidePanel = {
  backgroundColor: "var(--bg-card)",
  borderInlineEnd: "1px solid var(--border-color)",
  padding: 18,
  overflowY: "auto",
};

const primaryButton = {
  padding: "9px 14px",
  backgroundColor: "var(--primary)",
  color: "#fff",
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
  border: "none",
  display: "inline-block",
};

const ghostButton = {
  padding: "9px 12px",
  backgroundColor: "var(--bg-surface)",
  color: "var(--text-main)",
  border: "1px solid var(--border-color)",
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  width: "100%",
  marginBottom: 6,
};

const activeButton = {
  ...ghostButton,
  backgroundColor: "var(--primary-bg)",
  color: "var(--primary)",
  border: "1px solid var(--primary)",
};

const range = { width: "100%", accentColor: "var(--primary)" };

const checkRow = {
  display: "flex", gap: 8, alignItems: "center",
  fontSize: 13, color: "var(--text-main)", marginBottom: 10,
};

const smallLabel = {
  display: "block", fontSize: 12,
  color: "var(--text-muted)", marginBottom: 6,
};

const numberInput = {
  width: "100%",
  border: "1px solid var(--border-color)",
  borderRadius: 8,
  padding: "9px 10px",
  fontSize: 13,
  color: "var(--text-main)",
  backgroundColor: "var(--bg-app)",
  boxSizing: "border-box",
  marginBottom: 10,
  fontFamily: "Inter, sans-serif",
};

const resultBox = {
  marginTop: 10, padding: 14,
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-color)",
  borderRadius: 8,
  marginBottom: 16,
};

const tipRow = {
  padding: "10px 0",
  borderBottom: "1px solid var(--border-color)",
  fontSize: 12,
  color: "var(--text-muted)",
  lineHeight: 1.55,
};
