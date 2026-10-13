"use client";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import AppLayout from "@/components/AppLayout";
import { CustomToothIcon } from "@/components/CustomToothIcon";
import { ToothGraphic } from "@/components/ToothGraphic";
import { ToothStateEditorModal } from "@/components/ToothStateEditorModal";
import { ToothBox, DEFAULT_TOOTH_CONDITIONS as DEFAULT_CONDITIONS } from "@/components/ToothBox";
import {
  getToothQuadrantLabel,
  getUniversalNumber,
  getAnatomicalToothName,
} from "@/utils/toothNumbering";
import { useLanguage } from "@/utils/useLanguage";

const UPPER_ADULT = [
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
];
const LOWER_ADULT = [
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38,
];

const UPPER_PRIMARY = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
const LOWER_PRIMARY = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

export default function DentalChartPage() {
  const { t, isRTL } = useLanguage();
  const [patientSearch, setPatientSearch] = useState("");
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [chart, setChart] = useState(null);
  const [states, setStates] = useState([]);
  const [definitions, setDefinitions] = useState(DEFAULT_CONDITIONS);
  const [history, setHistory] = useState([]);
  const [selectedTooth, setSelectedTooth] = useState(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(false);
  const [isPrimary, setIsPrimary] = useState(false);
  const [mobileQuadrant, setMobileQuadrant] = useState("all");
  const [notation, setNotation] = useState("quadrant");

  // Quick editor fields in side panel
  const [panelCondition, setPanelCondition] = useState("caries");
  const [panelSurfaces, setPanelSurfaces] = useState([]);
  const [panelNotes, setPanelNotes] = useState("");

  const currentUpper = isPrimary ? UPPER_PRIMARY : UPPER_ADULT;
  const currentLower = isPrimary ? LOWER_PRIMARY : LOWER_ADULT;

  // Group states by tooth number
  const statesByTooth = {};
  states.forEach((s) => {
    const tNum = String(s.tooth_number);
    if (!statesByTooth[tNum]) statesByTooth[tNum] = [];
    statesByTooth[tNum].push(s);
  });

  const getStatesForTooth = (tooth) => {
    return statesByTooth[String(tooth)] || [];
  };

  // Clicking a tooth ONLY selects the tooth; DOES NOT open modal automatically
  const handleSelectTooth = (tooth) => {
    setSelectedTooth(tooth);
    const existing = getStatesForTooth(tooth);
    if (existing.length > 0) {
      const top = existing[0];
      setPanelCondition(top.state_type || "caries");
      setPanelSurfaces(Array.isArray(top.surfaces) ? [...top.surfaces] : []);
      setPanelNotes(top.notes || "");
    } else {
      setPanelCondition("caries");
      setPanelSurfaces([]);
      setPanelNotes("");
    }
  };

  const handleTogglePrimaryMode = (newPrimary) => {
    setIsPrimary(newPrimary);
    // Deselect if tooth was from the other arch
    if (selectedTooth) {
      const isSelectedInPrimary = selectedTooth >= 51 && selectedTooth <= 85;
      if (newPrimary && !isSelectedInPrimary) {
        setSelectedTooth(null);
      } else if (!newPrimary && isSelectedInPrimary) {
        setSelectedTooth(null);
      }
    }
  };

  // Auto-load chart when patient_id is in the URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const patientId = params.get("patient_id");
    if (patientId) {
      const token = sessionStorage.getItem("dental_token");
      fetch(`/api/patients/${patientId}`, { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d) => {
          if (d.patient) {
            setSelectedPatient(d.patient);
            setPatientSearch(`${d.patient.first_name} ${d.patient.last_name} (${d.patient.file_number})`);
            loadChart(patientId);
          }
        })
        .catch(() => {});
    }
  }, []);

  const searchPatients = async (q) => {
    if (!q) {
      setPatients([]);
      return;
    }
    const token = sessionStorage.getItem("dental_token");
    const res = await fetch(
      `/api/patients?search=${encodeURIComponent(q)}&limit=8`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const d = await res.json();
    setPatients(d.patients || []);
  };

  const loadChart = async (patientId) => {
    setLoading(true);
    setSelectedTooth(null);
    setIsEditorOpen(false);
    setStates([]);
    setHistory([]);
    setPanelCondition("caries");
    setPanelSurfaces([]);
    setPanelNotes("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/dental-chart?patient_id=${patientId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json();
      setChart(d.chart || null);
      setStates(d.states || []);
      if (d.definitions && d.definitions.length > 0) {
        setDefinitions(d.definitions);
      }
      setHistory(d.history || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // Save Tooth States (from modal or side panel)
  const handleSaveToothStates = async (toothNumber, updatedStates) => {
    if (!toothNumber || !selectedPatient) return;
    setSaving(true);
    setFeedback("");

    const toothNumStr = String(toothNumber);
    const previousStates = [...states];

    // Optimistic Update: Immediately reflect new states on odontogram
    const optimisticNewStates = [
      ...states.filter((s) => String(s.tooth_number) !== toothNumStr),
      ...updatedStates.map((st) => {
        const def = definitions.find((d) => d.key === st.state_type);
        return {
          ...st,
          id: st.id || `opt_${Date.now()}_${Math.random()}`,
          patient_id: selectedPatient.id,
          tooth_number: toothNumStr,
          state_label: def?.label || st.state_type,
          state_color: def?.color || "var(--primary)",
          supports_surfaces: def?.supports_surfaces || false,
          is_active: true,
          created_at: new Date().toISOString(),
        };
      }),
    ];
    setStates(optimisticNewStates);

    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/dental-chart", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          patient_id: selectedPatient.id,
          tooth_number: toothNumStr,
          states: updatedStates,
        }),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Unable to save tooth states");

      // Replace optimistic items with server persisted states
      setStates((current) => [
        ...current.filter((s) => String(s.tooth_number) !== toothNumStr),
        ...(result.states || []),
      ]);
      setIsEditorOpen(false);
      const successMsg = `${getToothQuadrantLabel(toothNumber)} ${t("updated successfully.")}`;
      setFeedback(successMsg);
      toast.success(successMsg);

      // Refresh history in background
      const histRes = await fetch(`/api/dental-chart?patient_id=${selectedPatient.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const histData = await histRes.json();
      if (histData.history) setHistory(histData.history);
    } catch (e) {
      console.error(e);
      // Revert optimistic update
      setStates(previousStates);
      const errMsg = e.message || t("Failed to save tooth states. Changes reverted.");
      setFeedback(errMsg);
      toast.error(errMsg, {
        description: t("Network error saving tooth states. Please try again."),
        action: {
          label: t("Retry"),
          onClick: () => handleSaveToothStates(toothNumber, updatedStates),
        },
      });
    } finally {
      setSaving(false);
    }
  };

  // Quick save from side panel: merge with existing active conditions to prevent data wipeout
  const handleQuickSaveSidePanel = async () => {
    if (!selectedTooth) return;
    const def = definitions.find((d) => d.key === panelCondition);
    const surfacesToSave = def?.supports_surfaces ? panelSurfaces : [];

    const existing = getStatesForTooth(selectedTooth);
    let statesToSave = [];

    if (panelCondition === "healthy") {
      statesToSave = [{ state_type: "healthy", surfaces: [], notes: panelNotes.trim() || null }];
    } else {
      const nonHealthy = existing.filter((s) => s.state_type !== "healthy");
      const matchIdx = nonHealthy.findIndex((s) => s.state_type === panelCondition);

      if (matchIdx !== -1) {
        // Update existing condition preserving its database id
        statesToSave = nonHealthy.map((s, idx) =>
          idx === matchIdx
            ? {
                ...s,
                surfaces: surfacesToSave,
                notes: panelNotes.trim() || null,
              }
            : s
        );
      } else {
        // Append new condition alongside other existing conditions
        statesToSave = [
          ...nonHealthy,
          {
            state_type: panelCondition,
            surfaces: surfacesToSave,
            notes: panelNotes.trim() || null,
          },
        ];
      }
    }

    await handleSaveToothStates(selectedTooth, statesToSave);
  };

  const handleMarkToothHealthy = async (toothNumber) => {
    if (!toothNumber || !selectedPatient) return;
    await handleSaveToothStates(toothNumber, [
      { state_type: "healthy", surfaces: [], notes: "Marked healthy" },
    ]);
  };

  const selectedToothStates = selectedTooth ? getStatesForTooth(selectedTooth) : [];
  const selectedQuadLabel = selectedTooth ? getToothQuadrantLabel(selectedTooth) : "";
  const selectedUnivNum = selectedTooth ? getUniversalNumber(selectedTooth) : "";
  const selectedAnatName = selectedTooth ? getAnatomicalToothName(selectedTooth) : "";

  const panelDef = definitions.find((d) => d.key === panelCondition);
  const panelSupportsSurfaces = panelDef?.supports_surfaces ?? false;

  const togglePanelSurface = (code) => {
    setPanelSurfaces((prev) =>
      prev.includes(code) ? prev.filter((s) => s !== code) : [...prev, code]
    );
  };

  return (
    <AppLayout>
      <div
        className="p-4 md:p-8 min-h-screen"
        style={{
          fontFamily: "Inter, sans-serif",
        }}
      >
        <div style={{ marginBottom: 24 }}>
          <h1
            style={{
              fontSize: 24,
              fontWeight: 700,
              color: "var(--text-main)",
              margin: 0,
            }}
          >
            {t("Dental Charting")}
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
            {t("Interactive clinical odontogram with Palmer/Quadrant (TL 4), Universal (#1-32), and FDI (#11-48) support")}
          </p>
        </div>

        {/* Patient Search */}
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            border: "1px solid var(--border-color)",
            borderRadius: "var(--radius-lg)",
            padding: 20,
            marginBottom: 20,
          }}
        >
          <label
            style={{
              display: "block",
              fontSize: 13,
              fontWeight: 600,
              color: "var(--text-main)",
              marginBottom: 8,
            }}
          >
            {t("Select Patient")}
          </label>
          <input
            value={patientSearch}
            onChange={(e) => {
              setPatientSearch(e.target.value);
              searchPatients(e.target.value);
            }}
            placeholder={t("Search patient by name, file number...")}
            style={{
              width: "100%",
              padding: "9px 12px",
              border: "1px solid var(--border-color)",
              borderRadius: 8,
              fontSize: 14,
              color: "var(--text-main)",
              outline: "none",
              boxSizing: "border-box",
              fontFamily: "Inter, sans-serif",
            }}
          />
          {patients.length > 0 && (
            <div
              style={{
                border: "1px solid var(--border-color)",
                borderRadius: 8,
                marginTop: 4,
                backgroundColor: "var(--bg-surface)",
                maxHeight: 180,
                overflowY: "auto",
              }}
            >
              {patients.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setSelectedPatient(p);
                    setPatientSearch(
                      `${p.first_name} ${p.last_name} (${p.file_number})`,
                    );
                    setPatients([]);
                    setSelectedTooth(null);
                    setIsEditorOpen(false);
                    setStates([]);
                    setHistory([]);
                    loadChart(p.id);
                  }}
                  style={{
                    padding: "10px 14px",
                    cursor: "pointer",
                    fontSize: 13,
                    borderBottom: "1px solid var(--bg-subtle)",
                    display: "flex",
                    gap: 10,
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = "transparent")
                  }
                >
                  <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                    {p.first_name} {p.last_name}
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>— {p.file_number}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {selectedPatient && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5">
            {/* Tooth Chart Area */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-color)",
                borderRadius: 12,
                padding: 24,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    margin: 0,
                  }}
                >
                  {t("Tooth Chart")} — {selectedPatient.first_name} {selectedPatient.last_name}
                </h3>

                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  {/* Numbering System Selector */}
                  <div style={{ display: "flex", borderRadius: 8, border: "1px solid var(--border-color)", overflow: "hidden", backgroundColor: "var(--bg-card)" }}>
                    <button
                      type="button"
                      onClick={() => setNotation("quadrant")}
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
                      {t("Palmer")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotation("universal")}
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
                      {t("Universal (#1-32)")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotation("fdi")}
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
                      {t("FDI")}
                    </button>
                  </div>

                  {/* Primary vs Permanent Tab Selector */}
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
                </div>
              </div>

              {/* Mobile Quadrant Zoom Tabs */}
              <div className="flex md:hidden" style={{ gap: 4, flexWrap: "wrap", justifyContent: "center", marginBottom: 16 }}>
                {[
                  { id: "all", label: t("Full Arch") },
                  { id: "UR", label: t("UR (Q1)") },
                  { id: "UL", label: t("UL (Q2)") },
                  { id: "LL", label: t("LL (Q3)") },
                  { id: "LR", label: t("LR (Q4)") },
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

              {/* Mobile Focused Quadrant Mode */}
              {mobileQuadrant !== "all" ? (
                <div style={{ width: "100%", padding: "14px", backgroundColor: "var(--bg-app)", borderRadius: "10px", border: "1px solid var(--border-color)", marginBottom: 16 }}>
                  <div style={{ textAlign: "center", fontSize: "13px", fontWeight: 700, color: "var(--text-main)", marginBottom: 12 }}>
                    {mobileQuadrant === "UR" && (isPrimary ? t("Upper Right Primary (TR A-E)") : t("Upper Right Quadrant (TR 1-8)"))}
                    {mobileQuadrant === "UL" && (isPrimary ? t("Upper Left Primary (TL A-E)") : t("Upper Left Quadrant (TL 1-8)"))}
                    {mobileQuadrant === "LL" && (isPrimary ? t("Lower Left Primary (BL A-E)") : t("Lower Left Quadrant (BL 1-8)"))}
                    {mobileQuadrant === "LR" && (isPrimary ? t("Lower Right Primary (BR A-E)") : t("Lower Right Quadrant (BR 1-8)"))}
                  </div>
                  <div dir="ltr" style={{ display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap", direction: "ltr" }}>
                    {mobileQuadrant === "UR" && currentUpper.slice(0, currentUpper.length / 2).map((n) => (
                      <ToothBox key={n} num={n} states={getStatesForTooth(n)} onSelect={handleSelectTooth} selected={selectedTooth === n} isPrimary={isPrimary} isLarge={true} notation={notation} />
                    ))}
                    {mobileQuadrant === "UL" && currentUpper.slice(currentUpper.length / 2).map((n) => (
                      <ToothBox key={n} num={n} states={getStatesForTooth(n)} onSelect={handleSelectTooth} selected={selectedTooth === n} isPrimary={isPrimary} isLarge={true} notation={notation} />
                    ))}
                    {mobileQuadrant === "LL" && currentLower.slice(currentLower.length / 2).map((n) => (
                      <ToothBox key={n} num={n} states={getStatesForTooth(n)} onSelect={handleSelectTooth} selected={selectedTooth === n} isPrimary={isPrimary} isLarge={true} notation={notation} />
                    ))}
                    {mobileQuadrant === "LR" && currentLower.slice(0, currentLower.length / 2).map((n) => (
                      <ToothBox key={n} num={n} states={getStatesForTooth(n)} onSelect={handleSelectTooth} selected={selectedTooth === n} isPrimary={isPrimary} isLarge={true} notation={notation} />
                    ))}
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
                    {isPrimary ? t("UPPER JAW (Maxilla) — PRIMARY TEETH") : t("UPPER JAW (Maxilla) — PERMANENT TEETH")}
                  </div>
                  <div dir="ltr" className="overflow-x-auto mobile-scroll-x max-w-full pb-2 w-full" style={{ WebkitOverflowScrolling: "touch", direction: "ltr" }}>
                    <div dir="ltr" style={{ display: "flex", gap: 4, padding: "0 10px", minWidth: "max-content", margin: "0 auto", justifyContent: "center", direction: "ltr" }}>
                      {currentUpper.slice(0, currentUpper.length / 2).map((n) => (
                        <ToothBox
                          key={n}
                          num={n}
                          states={getStatesForTooth(n)}
                          onSelect={handleSelectTooth}
                          selected={selectedTooth === n}
                          isPrimary={isPrimary}
                          notation={notation}
                        />
                      ))}
                      <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                      {currentUpper.slice(currentUpper.length / 2).map((n) => (
                        <ToothBox
                          key={n}
                          num={n}
                          states={getStatesForTooth(n)}
                          onSelect={handleSelectTooth}
                          selected={selectedTooth === n}
                          isPrimary={isPrimary}
                          notation={notation}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Divider */}
                  <div
                    style={{
                      height: 2,
                      backgroundColor: "var(--bg-subtle)",
                      margin: "0 0 20px",
                      borderRadius: 1,
                    }}
                  />

                  {/* Lower Jaw */}
                  <div dir="ltr" className="overflow-x-auto mobile-scroll-x max-w-full pb-2 w-full" style={{ WebkitOverflowScrolling: "touch", direction: "ltr" }}>
                    <div dir="ltr" style={{ display: "flex", gap: 4, padding: "0 10px", minWidth: "max-content", margin: "0 auto", justifyContent: "center", direction: "ltr" }}>
                      {currentLower.slice(0, currentLower.length / 2).map((n) => (
                        <ToothBox
                          key={n}
                          num={n}
                          states={getStatesForTooth(n)}
                          onSelect={handleSelectTooth}
                          selected={selectedTooth === n}
                          isPrimary={isPrimary}
                          notation={notation}
                        />
                      ))}
                      <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                      {currentLower.slice(currentLower.length / 2).map((n) => (
                        <ToothBox
                          key={n}
                          num={n}
                          states={getStatesForTooth(n)}
                          onSelect={handleSelectTooth}
                          selected={selectedTooth === n}
                          isPrimary={isPrimary}
                          notation={notation}
                        />
                      ))}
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
                    {isPrimary ? t("LOWER JAW (Mandible) — PRIMARY TEETH") : t("LOWER JAW (Mandible) — PERMANENT TEETH")}
                  </div>
                </>
              )}

              {/* Legend */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                  marginTop: 24,
                  paddingTop: 16,
                  borderTop: "1px solid var(--border-color)",
                  justifyContent: "center",
                }}
              >
                {definitions.map((c) => (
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
                      {t(c.label)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Side Panel: Selected Tooth Details, Quick Form & Full Editor Button */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {feedback && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 8,
                    backgroundColor: feedback.includes("Failed") || feedback.includes("Unable") ? "var(--danger-bg)" : "var(--success-bg)",
                    color: feedback.includes("Failed") || feedback.includes("Unable") ? "var(--danger)" : "var(--success)",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  {feedback}
                </div>
              )}

              {/* Selected Tooth Card */}
              {selectedTooth ? (
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 18,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>
                          {selectedQuadLabel}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 6px", borderRadius: 4, backgroundColor: "var(--primary-bg)", color: "var(--primary)" }}>
                          Univ #{selectedUnivNum} • FDI #{selectedTooth}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                        {selectedAnatName}
                      </div>
                    </div>
                    <ToothGraphic toothNumber={selectedTooth} states={selectedToothStates} size={42} />
                  </div>

                  {/* Active States summary */}
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("Active Conditions")} ({selectedToothStates.length}):
                    </div>
                    {selectedToothStates.length === 0 ? (
                      <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic", padding: "4px 0" }}>
                        {t("Healthy enamel (no condition recorded).")}
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {selectedToothStates.map((st, i) => (
                          <div
                            key={st.id || i}
                            style={{
                              padding: "6px 8px",
                              borderRadius: 6,
                              backgroundColor: "var(--bg-card)",
                              border: "1px solid var(--border-color)",
                              fontSize: 12,
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <div>
                              <span style={{ fontWeight: 700, color: "var(--text-main)" }}>
                                {t(st.state_label || st.state_type)}
                              </span>
                              {st.surfaces && st.surfaces.length > 0 && (
                                <span style={{ marginLeft: 6, color: "var(--primary)", fontWeight: 800, fontSize: 11, backgroundColor: "var(--primary-bg)", padding: "1px 5px", borderRadius: 3 }}>
                                  [{st.surfaces.join(", ")}]
                                </span>
                              )}
                              {st.notes && (
                                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                                  "{st.notes}"
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons: Edit Tooth States opens modal */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => setIsEditorOpen(true)}
                      style={{
                        width: "100%",
                        padding: "10px",
                        backgroundColor: "var(--primary)",
                        color: "#FFFFFF",
                        border: "none",
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: "pointer",
                        boxShadow: "var(--shadow-sm)",
                      }}
                    >
                      {t("✏️ Edit Tooth States (Full Editor)")}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMarkToothHealthy(selectedTooth)}
                      disabled={saving}
                      style={{
                        width: "100%",
                        padding: "8px",
                        backgroundColor: "transparent",
                        color: "var(--success)",
                        border: "1px solid var(--success)",
                        borderRadius: 8,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {t("Mark Healthy / Clear Conditions")}
                    </button>
                  </div>

                  {/* Quick Side-Panel Editor for immediate fast edits */}
                  <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-main)" }}>
                      {t("Quick Update for")} {selectedQuadLabel}
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4 }}>
                        {t("Condition")}
                      </label>
                      <select
                        value={panelCondition}
                        onChange={(e) => {
                          setPanelCondition(e.target.value);
                          const d = definitions.find((x) => x.key === e.target.value);
                          if (!d?.supports_surfaces) setPanelSurfaces([]);
                        }}
                        style={{
                          width: "100%",
                          padding: "7px 9px",
                          borderRadius: 6,
                          border: "1px solid var(--border-color)",
                          fontSize: 12,
                          backgroundColor: "var(--bg-card)",
                          color: "var(--text-main)",
                        }}
                      >
                        {definitions.map((d) => (
                          <option key={d.key} value={d.key}>
                            {t(d.label)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {panelSupportsSurfaces && (
                      <div>
                        <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4 }}>
                          {t("Affected Surfaces")}
                        </label>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          {["M", "O", "D", "B", "L"].map((surf) => {
                            const isChecked = panelSurfaces.includes(surf);
                            return (
                              <button
                                key={surf}
                                type="button"
                                onClick={() => togglePanelSurface(surf)}
                                style={{
                                  padding: "4px 8px",
                                  borderRadius: 4,
                                  border: isChecked ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                                  backgroundColor: isChecked ? "var(--primary-bg)" : "var(--bg-card)",
                                  color: isChecked ? "var(--primary)" : "var(--text-main)",
                                  fontSize: 11,
                                  fontWeight: 800,
                                  cursor: "pointer",
                                }}
                              >
                                {surf}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4 }}>
                        {t("Notes")}
                      </label>
                      <input
                        value={panelNotes}
                        onChange={(e) => setPanelNotes(e.target.value)}
                        placeholder={t("e.g. Incipient caries...")}
                        style={{
                          width: "100%",
                          padding: "6px 8px",
                          borderRadius: "var(--radius-sm)",
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-app)",
                          color: "var(--text-main)",
                          fontSize: 12,
                          boxSizing: "border-box",
                        }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleQuickSaveSidePanel}
                      disabled={saving}
                      style={{
                        padding: "7px 12px",
                        borderRadius: 6,
                        backgroundColor: "var(--bg-card)",
                        color: "var(--primary)",
                        border: "1px solid var(--primary)",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: saving ? "not-allowed" : "pointer",
                      }}
                    >
                      {saving ? t("Saving...") : `${t("Save")} ${t(panelDef?.label || "Condition")}`}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: "var(--bg-app)",
                    border: "1px dashed var(--border-color)",
                    borderRadius: 12,
                    padding: 24,
                    textAlign: "center",
                    color: "var(--text-muted)",
                    fontSize: 13,
                  }}
                >
                  {t("Click any tooth to view its status and access the editor")}
                </div>
              )}

              {/* Chart Audit History */}
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <h3
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: "var(--text-main)",
                      margin: 0,
                    }}
                  >
                    {t("Clinical Audit History")}
                  </h3>
                  <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>
                    {history.length} {t("events")}
                  </span>
                </div>

                <div style={{ maxHeight: 320, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                  {history.map((h) => {
                    const toothNum = h.tooth_number;
                    const quad = getToothQuadrantLabel(toothNum);
                    const stType = h.new_state?.state_type || h.previous_state?.state_type || "state";
                    const surfaces = h.new_state?.surfaces || h.previous_state?.surfaces || [];
                    const action = h.action || "UPDATE";
                    const actionColor = action === "CREATE" ? "var(--success)" : action === "DELETE" ? "var(--danger)" : "var(--primary)";

                    return (
                      <div
                        key={h.id}
                        onClick={() => handleSelectTooth(parseInt(toothNum, 10) || toothNum)}
                        style={{
                          padding: "8px 10px",
                          borderRadius: 8,
                          backgroundColor: "var(--bg-card, #FFFFFF)",
                          border: "1px solid var(--border-color)",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          gap: 2,
                          transition: "background 100ms",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: 12, fontWeight: 800, color: "var(--text-main)" }}>
                            {quad}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: actionColor,
                              backgroundColor: action === "CREATE" ? "var(--success-bg)" : action === "DELETE" ? "var(--danger-bg)" : "var(--primary-bg)",
                              padding: "1px 6px",
                              borderRadius: 4,
                            }}
                          >
                            {action}
                          </span>
                        </div>

                        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                          <span style={{ fontWeight: 600 }}>{t(h.state_label || stType)}</span>
                          {surfaces.length > 0 && (
                            <span style={{ marginLeft: 4, color: "var(--primary)", fontWeight: 700 }}>
                              [{surfaces.join(", ")}]
                            </span>
                          )}
                        </div>

                        {h.new_state?.notes && (
                          <div style={{ fontSize: 11, color: "var(--text-muted)", fontStyle: "italic" }}>
                            "{h.new_state.notes}"
                          </div>
                        )}

                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                          <span>{h.changed_by_name || t("Dentist")}</span>
                          <span>{new Date(h.changed_at).toLocaleDateString("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                        </div>
                      </div>
                    );
                  })}

                  {history.length === 0 && (
                    <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "16px 0", fontSize: 13 }}>
                      {t("No dental chart history recorded yet.")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {!selectedPatient && (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px dashed var(--border-color)",
              borderRadius: 12,
              padding: 60,
              textAlign: "center",
            }}
          >
            <div style={{ marginBottom: 12, display: "inline-block", color: "var(--primary)" }}>
              <CustomToothIcon size={48} />
            </div>
            <h3
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: "var(--text-main)",
                marginBottom: 6,
              }}
            >
              {t("Select a Patient")}
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
              {t("Search for a patient above to open their dental chart")}
            </p>
          </div>
        )}

        {/* Tooth State Editor Modal - ONLY opens when dentist clicks "Edit Tooth States" */}
        <ToothStateEditorModal
          isOpen={isEditorOpen}
          onClose={() => setIsEditorOpen(false)}
          toothNumber={selectedTooth}
          patient={selectedPatient}
          initialStates={selectedToothStates}
          definitions={definitions}
          onSave={handleSaveToothStates}
          saving={saving}
        />
      </div>
    </AppLayout>
  );
}
