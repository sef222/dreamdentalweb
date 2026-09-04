"use client";
import { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { CustomToothIcon } from "@/components/CustomToothIcon";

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

const UPPER_ADULT = [
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
];
const LOWER_ADULT = [
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38,
];

const UPPER_PRIMARY = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
const LOWER_PRIMARY = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

// Convert FDI number → readable Palmer label e.g. "TR-3", "BL-A"
function getToothLabel(tooth) {
  const n = parseInt(tooth, 10);
  if (n >= 11 && n <= 18) return `TR-${n - 10}`;
  if (n >= 21 && n <= 28) return `TL-${n - 20}`;
  if (n >= 41 && n <= 48) return `BR-${n - 40}`;
  if (n >= 31 && n <= 38) return `BL-${n - 30}`;
  // Primary
  if (n >= 51 && n <= 55) return `TR-${String.fromCharCode(64 + (n - 50))}`;
  if (n >= 61 && n <= 65) return `TL-${String.fromCharCode(64 + (n - 60))}`;
  if (n >= 81 && n <= 85) return `BR-${String.fromCharCode(64 + (n - 80))}`;
  if (n >= 71 && n <= 75) return `BL-${String.fromCharCode(64 + (n - 70))}`;
  return `Tooth ${tooth}`;
}

function ToothBox({ num, entries, onSelect, selected, isPrimary, previewCondition, isLarge = false }) {
  const getToothLabel = (tooth) => {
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
  };
  const entry = entries.find((e) => e.display_tooth === num);
  const cond = CONDITIONS.find((c) => c.key === entry?.condition)
    || (selected === num ? CONDITIONS.find((c) => c.key === previewCondition) : null);
  const isSelected = selected === num;
  return (
    <div
      onClick={() => onSelect(num)}
      style={{
        width: isLarge ? "clamp(34px, 8.5vw, 48px)" : "clamp(20px, 5.2vw, 36px)",
        height: isLarge ? "clamp(46px, 11vw, 62px)" : "clamp(30px, 7vw, 44px)",
        border: `2px solid ${isSelected ? "var(--primary)" : cond ? cond.color : "var(--border-color)"}`,
        borderRadius: 6,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "3px 2px",
        cursor: "pointer",
        backgroundColor: isSelected ? "var(--primary-bg)" : "var(--bg-surface)",
        transition: "all 100ms",
        flexShrink: 0,
        position: "relative",
        overflow: "hidden",
      }}
      title={`Tooth ${num}${entry ? ` - ${entry.condition}` : ""}`}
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
      <span style={{ fontSize: isLarge ? "clamp(11px, 2.8vw, 13px)" : 11, fontWeight: 700, color: "var(--text-main)", position: "relative", zIndex: 1 }}>
        {getToothLabel(num)}
      </span>
      <div
        style={{
          width: isLarge ? "clamp(16px, 4.2vw, 24px)" : 21,
          height: isLarge ? "clamp(16px, 4.2vw, 24px)" : 21,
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

export default function DentalChartPage() {
  const [patientSearch, setPatientSearch] = useState("");
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [entries, setEntries] = useState([]);
  const [selectedTooth, setSelectedTooth] = useState(null);
  const [condition, setCondition] = useState("decay");
  const [surface, setSurface] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(false);
  const [isPrimary, setIsPrimary] = useState(false);
  const [mobileQuadrant, setMobileQuadrant] = useState("all");
  
  const toPrimaryEquivalent = (n) => {
    if (n >= 11 && n <= 15) return n + 40;
    if (n >= 21 && n <= 25) return n + 40;
    if (n >= 31 && n <= 35) return n + 40;
    if (n >= 41 && n <= 45) return n + 40;
    if (n >= 50 && n <= 89) return n;
    return null;
  };

  const toPermanentEquivalent = (n) => {
    if (n >= 51 && n <= 55) return n - 40;
    if (n >= 61 && n <= 65) return n - 40;
    if (n >= 71 && n <= 75) return n - 40;
    if (n >= 81 && n <= 85) return n - 40;
    if (n >= 11 && n <= 48) return n;
    return null;
  };

  const currentUpper = isPrimary ? UPPER_PRIMARY : UPPER_ADULT;
  const currentLower = isPrimary ? LOWER_PRIMARY : LOWER_ADULT;

  // Compute what the entries look like in the current view
  const displayEntries = entries
    .map(e => {
      const n = parseInt(e.tooth_number, 10);
      const displayNum = isPrimary ? toPrimaryEquivalent(n) : toPermanentEquivalent(n);
      return { ...e, display_tooth: displayNum, original_tooth: n };
    })
    .filter(e => e.display_tooth !== null);

  const selectedEntry = displayEntries.find((e) => e.display_tooth === selectedTooth);

  const selectTooth = (tooth) => {
    const entry = displayEntries.find((e) => e.display_tooth === tooth);
    setSelectedTooth(tooth);
    setCondition(entry?.condition || "decay");
    setSurface(entry?.surface || "");
    setNotes(entry?.notes || "");
  };

  // Auto-load chart when patient_id is in the URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const patientId = params.get("patient_id");
    if (patientId) {
      const token = sessionStorage.getItem("dental_token");
      fetch(`/api/patients/${patientId}`, { headers: { Authorization: `Bearer ${token}` } })
        .then(r => r.json())
        .then(d => {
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
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/dental-chart?patient_id=${patientId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json();
      setEntries(d.entries || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedTooth || !selectedPatient) return;
    setSaving(true);
    setFeedback("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(
        selectedEntry ? `/api/dental-chart?id=${selectedEntry.id}` : "/api/dental-chart",
        {
        method: selectedEntry ? "PUT" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...(selectedEntry ? {} : { patient_id: selectedPatient.id, tooth_number: selectedTooth }),
          condition,
          surface,
          notes,
        }),
        },
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Unable to save tooth condition");
      setEntries((currentEntries) =>
        selectedEntry
          ? currentEntries.map((entry) => entry.id === selectedEntry.id ? result.entry : entry)
          : [result.entry, ...currentEntries],
      );
      setSelectedTooth(null);
      setCondition("decay");
      setSurface("");
      setNotes("");
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (entry) => {
    if (!entry || !selectedPatient) return;
    if (!window.confirm(`Delete the recorded condition for tooth ${entry.display_tooth}?`)) return;

    setDeleting(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/dental-chart?id=${entry.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Unable to delete tooth condition");
      await loadChart(selectedPatient.id);
      setSelectedTooth(null);
      setCondition("decay");
      setSurface("");
      setNotes("");
      setFeedback(`Tooth ${selectedTooth} saved as ${condition.replaceAll("_", " ")}.`);
    } catch (e) {
      console.error(e);
      setFeedback(e.message || "Unable to save tooth condition.");
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = () => deleteEntry(selectedEntry);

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
            Dental Charting
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
            Interactive tooth chart for clinical documentation
          </p>
        </div>

        {/* Patient Search */}
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            border: "1px solid var(--border-color)",
            borderRadius: 12,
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
            Select Patient
          </label>
          <input
            value={patientSearch}
            onChange={(e) => {
              setPatientSearch(e.target.value);
              searchPatients(e.target.value);
            }}
            placeholder="Search patient by name, file number..."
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
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">
            {/* Tooth Chart */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-color)",
                borderRadius: 12,
                padding: 24,
              }}
            >
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 600,
                  color: "var(--text-main)",
                  marginBottom: 20,
                  marginTop: 0,
                }}
              >
                Tooth Chart — {selectedPatient.first_name}{" "}
                {selectedPatient.last_name}
              </h3>

              <div style={{ marginBottom: 16, display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 8 }}>
                <button
                  onClick={() => setIsPrimary(!isPrimary)}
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

                {/* Mobile Quadrant Zoom Tabs */}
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

              {/* Mobile Focused Quadrant Mode */}
              {mobileQuadrant !== "all" ? (
                <div style={{ width: "100%", padding: "14px", backgroundColor: "var(--bg-app)", borderRadius: "10px", border: "1px solid var(--border-color)", marginBottom: 16 }}>
                  <div style={{ textAlign: "center", fontSize: "13px", fontWeight: 700, color: "var(--text-main)", marginBottom: 12 }}>
                    {mobileQuadrant === "UR" && "Upper Right Quadrant (Q1)"}
                    {mobileQuadrant === "UL" && "Upper Left Quadrant (Q2)"}
                    {mobileQuadrant === "LL" && "Lower Left Quadrant (Q3)"}
                    {mobileQuadrant === "LR" && "Lower Right Quadrant (Q4)"}
                  </div>
                  <div style={{ display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap" }}>
                    {mobileQuadrant === "UR" && currentUpper.slice(0, currentUpper.length / 2).map((n) => (
                      <ToothBox key={n} num={n} entries={displayEntries} onSelect={selectTooth} selected={selectedTooth} isPrimary={isPrimary} previewCondition={condition} isLarge={true} />
                    ))}
                    {mobileQuadrant === "UL" && currentUpper.slice(currentUpper.length / 2).map((n) => (
                      <ToothBox key={n} num={n} entries={displayEntries} onSelect={selectTooth} selected={selectedTooth} isPrimary={isPrimary} previewCondition={condition} isLarge={true} />
                    ))}
                    {mobileQuadrant === "LL" && currentLower.slice(currentLower.length / 2).map((n) => (
                      <ToothBox key={n} num={n} entries={displayEntries} onSelect={selectTooth} selected={selectedTooth} isPrimary={isPrimary} previewCondition={condition} isLarge={true} />
                    ))}
                    {mobileQuadrant === "LR" && currentLower.slice(0, currentLower.length / 2).map((n) => (
                      <ToothBox key={n} num={n} entries={displayEntries} onSelect={selectTooth} selected={selectedTooth} isPrimary={isPrimary} previewCondition={condition} isLarge={true} />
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
                      fontWeight: 500,
                      textAlign: "center",
                    }}
                  >
                    UPPER JAW (Maxilla)
                  </div>
                  <div className="overflow-x-auto mobile-scroll-x max-w-full pb-2 w-full" style={{ WebkitOverflowScrolling: "touch" }}>
                    <div style={{ display: "flex", gap: 3, padding: "0 10px", minWidth: "max-content", margin: "0 auto", justifyContent: "center" }}>
                    {currentUpper.slice(0, currentUpper.length / 2).map((n) => (
                      <ToothBox
                        key={n}
                        num={n}
                        entries={displayEntries}
                        onSelect={selectTooth}
                        selected={selectedTooth}
                        isPrimary={isPrimary}
                        previewCondition={condition}
                      />
                    ))}
                    <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                    {currentUpper.slice(currentUpper.length / 2).map((n) => (
                      <ToothBox
                        key={n}
                        num={n}
                        entries={displayEntries}
                        onSelect={selectTooth}
                        selected={selectedTooth}
                        isPrimary={isPrimary}
                        previewCondition={condition}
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
                  <div className="overflow-x-auto mobile-scroll-x max-w-full pb-2 w-full" style={{ WebkitOverflowScrolling: "touch" }}>
                    <div style={{ display: "flex", gap: 3, padding: "0 10px", minWidth: "max-content", margin: "0 auto", justifyContent: "center" }}>
                    {currentLower.slice(0, currentLower.length / 2).map((n) => (
                      <ToothBox
                        key={n}
                        num={n}
                        entries={displayEntries}
                        onSelect={selectTooth}
                        selected={selectedTooth}
                        isPrimary={isPrimary}
                        previewCondition={condition}
                      />
                    ))}
                    <div style={{ width: 2, backgroundColor: "var(--border-color)", margin: "0 4px" }} />
                    {currentLower.slice(currentLower.length / 2).map((n) => (
                      <ToothBox
                        key={n}
                        num={n}
                        entries={displayEntries}
                        onSelect={selectTooth}
                        selected={selectedTooth}
                        isPrimary={isPrimary}
                        previewCondition={condition}
                      />
                    ))}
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
                  marginTop: 24,
                  paddingTop: 16,
                  borderTop: "1px solid var(--bg-subtle)",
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

            {/* Side Panel */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {feedback && (
                <div style={{ padding: "10px 12px", borderRadius: 8, backgroundColor: feedback.startsWith("Unable") ? "var(--danger-bg)" : "var(--success-bg)", color: feedback.startsWith("Unable") ? "var(--danger)" : "var(--success)", fontSize: 13, fontWeight: 600 }}>
                  {feedback}
                </div>
              )}
              {/* Selected Tooth Info */}
              {selectedTooth && (
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 18,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      marginBottom: 14,
                      marginTop: 0,
                    }}
                  >
                    Tooth {selectedTooth}
                  </h3>
                  {selectedEntry && (
                    <div
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderRadius: 8,
                        padding: "10px 12px",
                        marginBottom: 14,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          fontWeight: 500,
                        }}
                      >
                        Current Status
                      </div>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: "var(--text-main)",
                          marginTop: 2,
                        }}
                      >
                        {selectedEntry.condition}
                      </div>
                      {selectedEntry.notes && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-secondary)",
                            marginTop: 4,
                          }}
                        >
                          {selectedEntry.notes}
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ marginBottom: 12 }}>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        fontWeight: 500,
                        color: "var(--text-main)",
                        marginBottom: 6,
                      }}
                    >
                      Condition
                    </label>
                    <select
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        border: "1px solid var(--border-color)",
                        borderRadius: 8,
                        fontSize: 13,
                        outline: "none",
                        fontFamily: "Inter, sans-serif",
                      }}
                    >
                      {CONDITIONS.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        fontWeight: 500,
                        color: "var(--text-main)",
                        marginBottom: 6,
                      }}
                    >
                      Surface
                    </label>
                    <input
                      value={surface}
                      onChange={(e) => setSurface(e.target.value)}
                      placeholder="e.g. Mesial, Distal, Buccal"
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        border: "1px solid var(--border-color)",
                        borderRadius: 8,
                        fontSize: 13,
                        outline: "none",
                        boxSizing: "border-box",
                        fontFamily: "Inter, sans-serif",
                      }}
                    />
                  </div>
                  <div style={{ marginBottom: 14 }}>
                    <label
                      style={{
                        display: "block",
                        fontSize: 12,
                        fontWeight: 500,
                        color: "var(--text-main)",
                        marginBottom: 6,
                      }}
                    >
                      Notes
                    </label>
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        border: "1px solid var(--border-color)",
                        borderRadius: 8,
                        fontSize: 13,
                        outline: "none",
                        boxSizing: "border-box",
                        resize: "vertical",
                        fontFamily: "Inter, sans-serif",
                      }}
                    />
                  </div>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    style={{
                      width: "100%",
                      padding: "9px",
                      backgroundColor: "var(--primary)",
                      color: "var(--bg-surface)",
                      border: "none",
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {saving ? "Saving..." : selectedEntry ? `Update Tooth ${selectedTooth}` : `Record Tooth ${selectedTooth}`}
                  </button>
                  {selectedEntry && (
                    <button
                      onClick={handleDelete}
                      disabled={deleting}
                      style={{
                        width: "100%",
                        padding: "9px",
                        marginTop: 8,
                        backgroundColor: "transparent",
                        color: "var(--danger)",
                        border: "1px solid var(--danger)",
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {deleting ? "Deleting..." : "Delete Tooth Condition"}
                    </button>
                  )}
                </div>
              )}

              {!selectedTooth && (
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
                  Click a tooth to record its condition
                </div>
              )}

              {/* Chart History */}
              {displayEntries.length > 0 && (
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 16,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      marginBottom: 12,
                      marginTop: 0,
                    }}
                  >
                    Chart History
                  </h3>
                  <div style={{ maxHeight: 300, overflowY: "auto" }}>
                    {displayEntries.map((e) => {
                      const cond = CONDITIONS.find(
                        (c) => c.key === e.condition,
                      );
                      return (
                          <div
                            onClick={() => selectTooth(e.display_tooth)}
                            key={e.id}
                            style={{
                            padding: "8px 0",
                            borderBottom: "1px solid var(--bg-subtle)",
                              display: "flex",
                              alignItems: "flex-start",
                              gap: 8,
                              cursor: "pointer",
                          }}
                        >
                          <div
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: "50%",
                              backgroundColor: cond?.color || "var(--text-secondary)",
                              marginTop: 5,
                              flexShrink: 0,
                            }}
                          />
                          <div style={{ flex: 1 }}>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: "var(--text-main)",
                              }}
                            >
                              {getToothLabel(e.display_tooth)} — {e.condition}
                            </div>
                            {e.notes && (
                              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                {e.notes}
                              </div>
                            )}
                            <div
                              style={{
                                fontSize: 10,
                                color: "#D1D5DB",
                                marginTop: 2,
                              }}
                            >
                              {new Date(e.recorded_at).toLocaleDateString("en")}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                selectTooth(e.display_tooth);
                              }}
                              style={{ background: "transparent", border: "none", color: "var(--primary)", cursor: "pointer", fontSize: 11, fontWeight: 600, padding: 0 }}
                            >
                              Edit
                            </button>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                deleteEntry(e);
                              }}
                              disabled={deleting}
                              style={{ background: "transparent", border: "none", color: "var(--danger)", cursor: deleting ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 600, padding: 0, opacity: deleting ? 0.6 : 1 }}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {displayEntries.length === 0 && (
                      <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: "16px 0", fontSize: 13 }}>
                        No {isPrimary ? "primary" : "permanent"} teeth entries yet.
                      </div>
                    )}
                  </div>
                </div>
              )}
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
              Select a Patient
            </h3>
            <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
              Search for a patient above to start charting
            </p>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
