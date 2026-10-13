"use client";
import React, { useState, useEffect } from "react";
import { ToothGraphic, getSurfaceOrientation } from "./ToothGraphic";
import {
  getToothQuadrantLabel,
  getUniversalNumber,
  getAnatomicalToothName,
} from "@/utils/toothNumbering";
import { useLanguage } from "@/utils/useLanguage";

const DEFAULT_DEFINITIONS = [
  { key: "healthy", label: "Healthy", color: "#10B981", supports_surfaces: false },
  { key: "caries", label: "Caries / Cavity", color: "#EF4444", supports_surfaces: true },
  { key: "filled", label: "Filled / Restoration", color: "#2F6F6A", supports_surfaces: true },
  { key: "crown", label: "Crown", color: "#8B5CF6", supports_surfaces: false },
  { key: "root_canal", label: "Root Canal", color: "#F59E0B", supports_surfaces: false },
  { key: "missing", label: "Missing", color: "#6B7280", supports_surfaces: false },
  { key: "extraction_planned", label: "Extraction Planned", color: "#F97316", supports_surfaces: false },
  { key: "implant", label: "Implant", color: "#14B8A6", supports_surfaces: false },
  { key: "bridge", label: "Bridge", color: "#EC4899", supports_surfaces: false },
  { key: "fracture", label: "Fracture", color: "#DC2626", supports_surfaces: true },
  { key: "watch", label: "Watch / Monitor", color: "#EAB308", supports_surfaces: true },
  { key: "deciduous", label: "Deciduous / Primary", color: "#06B6D4", supports_surfaces: false },
];

export function ToothStateEditorModal({
  isOpen,
  onClose,
  toothNumber,
  patient,
  initialStates = [],
  definitions = DEFAULT_DEFINITIONS,
  onSave,
  saving = false,
}) {
  const { t } = useLanguage();
  const [stagedStates, setStagedStates] = useState([]);
  const [selectedStateType, setSelectedStateType] = useState("caries");
  const [selectedSurfaces, setSelectedSurfaces] = useState([]);
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [feedbackError, setFeedbackError] = useState("");

  const activeDefs = definitions && definitions.length > 0 ? definitions : DEFAULT_DEFINITIONS;
  const currentDef = activeDefs.find((d) => d.key === selectedStateType) || activeDefs[0];
  const supportsSurfaces = currentDef?.supports_surfaces ?? false;

  const quadLabel = getToothQuadrantLabel(toothNumber || 11);
  const univNum = getUniversalNumber(toothNumber || 11);
  const anatName = getAnatomicalToothName(toothNumber || 11);

  // Sync initial states when modal opens
  useEffect(() => {
    if (isOpen && toothNumber) {
      const cloned = initialStates && initialStates.length > 0
        ? JSON.parse(JSON.stringify(initialStates))
        : [];
      setStagedStates(cloned);

      if (cloned.length > 0) {
        // Pre-fill form with first condition so dentist can immediately edit its surfaces or notes
        const primary = cloned[0];
        setEditingId(primary.id || primary._tempId || 1);
        setSelectedStateType(primary.state_type || "caries");
        setSelectedSurfaces(Array.isArray(primary.surfaces) ? [...primary.surfaces] : []);
        setNotes(primary.notes || "");
      } else {
        setEditingId(null);
        setSelectedStateType("caries");
        setSelectedSurfaces([]);
        setNotes("");
      }
      setFeedbackError("");
    }
  }, [isOpen, toothNumber, initialStates]);

  if (!isOpen || !toothNumber) return null;

  const toggleSurface = (surfCode) => {
    setSelectedSurfaces((prev) =>
      prev.includes(surfCode) ? prev.filter((s) => s !== surfCode) : [...prev, surfCode]
    );
  };

  const handleSelectConditionChip = (key) => {
    setSelectedStateType(key);
    const def = activeDefs.find((d) => d.key === key);
    if (!def?.supports_surfaces) {
      setSelectedSurfaces([]);
    }
    // If this condition already exists in stagedStates, load its properties
    const existing = stagedStates.find((s) => s.state_type === key);
    if (existing) {
      setEditingId(existing.id || existing._tempId);
      setSelectedSurfaces(Array.isArray(existing.surfaces) ? [...existing.surfaces] : []);
      setNotes(existing.notes || "");
    } else {
      setEditingId(null);
      setNotes("");
    }
  };

  const handleAddOrUpdateState = () => {
    setFeedbackError("");
    if (!selectedStateType) {
      setFeedbackError("Please select a condition or state.");
      return;
    }

    const cleanNotes = notes.trim() || null;
    const cleanSurfaces = supportsSurfaces ? [...selectedSurfaces] : [];

    if (editingId !== null) {
      // Update existing item in stagedStates
      setStagedStates((prev) =>
        prev.map((s) =>
          (s.id === editingId || s._tempId === editingId)
            ? {
                ...s,
                state_type: selectedStateType,
                surfaces: cleanSurfaces,
                notes: cleanNotes,
              }
            : s
        )
      );
      setEditingId(null);
    } else {
      // Check if state type already exists
      const existingIdx = stagedStates.findIndex((s) => s.state_type === selectedStateType);
      if (existingIdx !== -1) {
        setStagedStates((prev) =>
          prev.map((s, idx) =>
            idx === existingIdx
              ? {
                  ...s,
                  surfaces: cleanSurfaces,
                  notes: cleanNotes || s.notes,
                }
              : s
          )
        );
      } else {
        let next = stagedStates.filter((s) => s.state_type !== "healthy");
        if (selectedStateType === "healthy") {
          next = [];
        }

        const newState = {
          _tempId: `temp_${Date.now()}_${Math.random()}`,
          state_type: selectedStateType,
          surfaces: cleanSurfaces,
          notes: cleanNotes,
        };
        setStagedStates([...next, newState]);
      }
    }

    // Reset surface & notes for next condition
    setSelectedSurfaces([]);
    setNotes("");
  };

  const handleEditState = (stateItem) => {
    const sId = stateItem.id || stateItem._tempId;
    setEditingId(sId);
    setSelectedStateType(stateItem.state_type);
    setSelectedSurfaces(Array.isArray(stateItem.surfaces) ? [...stateItem.surfaces] : []);
    setNotes(stateItem.notes || "");
  };

  const handleRemoveState = (stateItem) => {
    const sId = stateItem.id || stateItem._tempId;
    setStagedStates((prev) => prev.filter((s) => (s.id || s._tempId) !== sId));
    if (editingId === sId) {
      setEditingId(null);
      setSelectedSurfaces([]);
      setNotes("");
    }
  };

  const handleQuickSurface = (type) => {
    if (type === "MOD") {
      setSelectedSurfaces(["M", "O", "D"]);
    } else if (type === "ALL") {
      setSelectedSurfaces(["M", "O", "D", "B", "L"]);
    } else if (type === "CLEAR") {
      setSelectedSurfaces([]);
    }
  };

  // When clicking Save Changes, automatically flush form values into the states array
  const handleSaveCommit = () => {
    let finalStates = [...stagedStates];
    const cleanNotes = notes.trim() || null;
    const cleanSurfaces = supportsSurfaces ? [...selectedSurfaces] : [];

    // If currently editing an existing state, commit it
    if (editingId !== null) {
      const idx = finalStates.findIndex((s) => s.id === editingId || s._tempId === editingId);
      if (idx !== -1) {
        finalStates[idx] = {
          ...finalStates[idx],
          state_type: selectedStateType,
          surfaces: cleanSurfaces,
          notes: cleanNotes,
        };
      }
    } else if (selectedStateType) {
      // If user selected surfaces, entered notes, or there are no states yet, include current form
      const existingIdx = finalStates.findIndex((s) => s.state_type === selectedStateType);
      if (existingIdx !== -1) {
        finalStates[existingIdx] = {
          ...finalStates[existingIdx],
          surfaces: cleanSurfaces.length > 0 ? cleanSurfaces : finalStates[existingIdx].surfaces,
          notes: cleanNotes || finalStates[existingIdx].notes,
        };
      } else if (cleanSurfaces.length > 0 || cleanNotes) {
        if (selectedStateType === "healthy") {
          finalStates = [{ state_type: "healthy", surfaces: [], notes: cleanNotes }];
        } else {
          finalStates = finalStates.filter((s) => s.state_type !== "healthy");
          finalStates.push({
            state_type: selectedStateType,
            surfaces: cleanSurfaces,
            notes: cleanNotes,
          });
        }
      }
    }

    if (onSave) {
      onSave(toothNumber, finalStates);
    }
  };

  // Construct current preview states showing the live selected surfaces & state
  const previewStates = (() => {
    const list = [...stagedStates];
    if (editingId !== null) {
      const idx = list.findIndex((s) => s.id === editingId || s._tempId === editingId);
      if (idx !== -1) {
        list[idx] = {
          ...list[idx],
          state_type: selectedStateType,
          surfaces: supportsSurfaces ? selectedSurfaces : [],
        };
        return list;
      }
    }
    // If new condition in form
    const exists = list.some((s) => s.state_type === selectedStateType);
    if (!exists && (selectedSurfaces.length > 0 || selectedStateType !== "healthy")) {
      list.push({
        state_type: selectedStateType,
        surfaces: supportsSurfaces ? selectedSurfaces : [],
      });
    } else if (exists) {
      return list.map((s) =>
        s.state_type === selectedStateType
          ? { ...s, surfaces: supportsSurfaces ? selectedSurfaces : s.surfaces }
          : s
      );
    }
    return list;
  })();

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 26, 0.65)",
        backdropFilter: "blur(4px)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        overflowY: "auto",
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: "var(--bg-card, #FFFFFF)",
          border: "1px solid var(--border-color)",
          borderRadius: 16,
          boxShadow: "var(--shadow-xl)",
          width: "100%",
          maxWidth: 620,
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          animation: "fadeIn 150ms ease-out",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 24px",
            borderBottom: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  fontSize: 18,
                  fontWeight: 800,
                  color: "var(--text-main)",
                }}
              >
                {quadLabel}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: 6,
                  backgroundColor: "var(--primary-bg)",
                  color: "var(--primary)",
                }}
              >
                Universal #{univNum} • FDI #{toothNumber}
              </span>
            </div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 3 }}>
              {anatName}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-card)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              color: "var(--text-secondary)",
              transition: "all 100ms",
            }}
            title={t("Close")}
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            padding: "20px 24px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          {/* Top Row: Visual Interactive Tooth Preview & Surfaces Info */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 20,
              padding: 16,
              borderRadius: 12,
              backgroundColor: "var(--bg-app)",
              border: "1px solid var(--border-color)",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <ToothGraphic
                toothNumber={toothNumber}
                states={previewStates}
                size={84}
                interactiveSurfaces={supportsSurfaces}
                selectedSurfaces={selectedSurfaces}
                onSurfaceClick={toggleSurface}
                activeStateType={selectedStateType}
              />
              <span style={{ fontSize: 10, color: "var(--text-muted)", fontWeight: 600 }}>
                {supportsSurfaces ? t("Click diagram to toggle surfaces") : t("Live Visual Preview")}
              </span>
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-main)", marginBottom: 6 }}>
                {t("Active Conditions")} ({stagedStates.length})
              </div>
              {stagedStates.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>
                  {t("No conditions recorded yet. Select condition below and click Save.")}
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 150, overflowY: "auto" }}>
                  {stagedStates.map((st, idx) => {
                    const def = activeDefs.find((d) => d.key === st.state_type);
                    const sId = st.id || st._tempId;
                    const isBeingEdited = editingId === sId;

                    return (
                      <div
                        key={sId || idx}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "6px 10px",
                          borderRadius: 8,
                          backgroundColor: isBeingEdited ? "var(--primary-bg)" : "var(--bg-card)",
                          border: `1px solid ${isBeingEdited ? "var(--primary)" : def?.color || "var(--border-color)"}`,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: "50%",
                              backgroundColor: def?.color || "var(--primary)",
                              flexShrink: 0,
                            }}
                          />
                          <div>
                            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-main)" }}>
                              {def?.label ? t(def.label) : st.state_type}
                            </span>
                            {st.surfaces && st.surfaces.length > 0 && (
                              <span
                                style={{
                                  marginLeft: 6,
                                  fontSize: 11,
                                  fontWeight: 800,
                                  color: "var(--primary)",
                                  backgroundColor: "rgba(47, 111, 106, 0.15)",
                                  padding: "1px 6px",
                                  borderRadius: 4,
                                }}
                              >
                                {t("Surfaces")}: {st.surfaces.join(", ")}
                              </span>
                            )}
                            {st.notes && (
                              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                                {t("Note")}: {st.notes}
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => handleEditState(st)}
                            style={{
                              padding: "3px 8px",
                              fontSize: 11,
                              fontWeight: 600,
                              border: "1px solid var(--border-color)",
                              borderRadius: 4,
                              backgroundColor: "var(--bg-surface)",
                              color: "var(--primary)",
                              cursor: "pointer",
                            }}
                          >
                            {t("Edit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveState(st)}
                            style={{
                              padding: "3px 8px",
                              fontSize: 11,
                              fontWeight: 600,
                              border: "1px solid var(--danger)",
                              borderRadius: 4,
                              backgroundColor: "transparent",
                              color: "var(--danger)",
                              cursor: "pointer",
                            }}
                          >
                            {t("Remove")}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Form: Add or Edit State */}
          <div
            style={{
              padding: 16,
              borderRadius: 12,
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-card)",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-main)" }}>
                {editingId !== null ? `${t("Editing Condition:")} ${currentDef?.label ? t(currentDef.label) : ""}` : t("+ Add Condition")}
              </span>
              {editingId !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setSelectedSurfaces([]);
                    setNotes("");
                  }}
                  style={{
                    fontSize: 11,
                    color: "var(--text-muted)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  {t("Clear Selection")}
                </button>
              )}
            </div>

            {feedbackError && (
              <div
                style={{
                  padding: "8px 12px",
                  borderRadius: 6,
                  backgroundColor: "var(--danger-bg)",
                  color: "var(--danger)",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {feedbackError}
              </div>
            )}

            {/* Condition Chips Selection */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginBottom: 8 }}>
                {t("Select Condition / State")}
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {activeDefs.map((def) => {
                  const isSelected = selectedStateType === def.key;
                  return (
                    <button
                      key={def.key}
                      type="button"
                      onClick={() => handleSelectConditionChip(def.key)}
                      style={{
                        padding: "6px 10px",
                        borderRadius: 8,
                        border: isSelected ? `2px solid ${def.color}` : "1px solid var(--border-color)",
                        backgroundColor: isSelected ? "var(--bg-app)" : "var(--bg-card)",
                        color: isSelected ? "var(--text-main)" : "var(--text-secondary)",
                        fontSize: 12,
                        fontWeight: isSelected ? 700 : 500,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        transition: "all 100ms",
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: def.color,
                        }}
                      />
                      {t(def.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Surface Selector (shown if supports_surfaces) */}
            {supportsSurfaces && (
              <div style={{ padding: "12px", borderRadius: 8, backgroundColor: "var(--bg-app)", border: "1px dashed var(--border-color)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-main)" }}>
                    {t("Affected Surfaces")} ({t("Selected")}: {selectedSurfaces.length > 0 ? selectedSurfaces.join(", ") : t("None")})
                  </label>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => handleQuickSurface("MOD")}
                      style={{ fontSize: 11, padding: "3px 8px", borderRadius: 4, border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)", cursor: "pointer", fontWeight: 600 }}
                    >
                      MOD
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickSurface("ALL")}
                      style={{ fontSize: 11, padding: "3px 8px", borderRadius: 4, border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)", cursor: "pointer", fontWeight: 600 }}
                    >
                      {t("All")}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickSurface("CLEAR")}
                      style={{ fontSize: 11, padding: "3px 8px", borderRadius: 4, border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card)", cursor: "pointer", fontWeight: 600 }}
                    >
                      {t("Clear")}
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {[
                    { code: "M", label: "Mesial" },
                    { code: "O", label: "Occlusal / Incisal" },
                    { code: "D", label: "Distal" },
                    { code: "B", label: "Buccal / Facial" },
                    { code: "L", label: "Lingual / Palatal" },
                  ].map((s) => {
                    const isChecked = selectedSurfaces.includes(s.code);
                    return (
                      <button
                        key={s.code}
                        type="button"
                        onClick={() => toggleSurface(s.code)}
                        style={{
                          flex: "1 1 calc(33% - 6px)",
                          minWidth: 100,
                          padding: "8px 10px",
                          borderRadius: 6,
                          border: isChecked ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                          backgroundColor: isChecked ? "var(--primary-bg)" : "var(--bg-card)",
                          color: isChecked ? "var(--primary)" : "var(--text-main)",
                          fontWeight: isChecked ? 800 : 500,
                          fontSize: 12,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          transition: "all 100ms",
                        }}
                      >
                        <span>{t(s.label)}</span>
                        <span style={{ fontSize: 11, fontWeight: 800 }}>[{s.code}]</span>
                      </button>
                    );
                  })}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                  {t("Click buttons above or click directly on the tooth diagram surfaces.")}
                </div>
              </div>
            )}

            {/* Notes */}
            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--text-main)", marginBottom: 4 }}>
                {t("Clinical Notes / Remarks (saved with condition)")}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("e.g. Incipient lesion on mesial; watch margin...")}
                rows={2}
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color)",
                  fontSize: 13,
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: "inherit",
                }}
              />
            </div>

            <button
              type="button"
              onClick={handleAddOrUpdateState}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                backgroundColor: "var(--bg-surface)",
                color: "var(--primary)",
                border: "1px solid var(--border-color)",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                alignSelf: "flex-start",
                transition: "all 100ms",
              }}
            >
              {editingId !== null ? t("✓ Apply Edits to Condition List") : t("+ Add As Additional Condition")}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid var(--border-color)",
            backgroundColor: "var(--bg-surface)",
            display: "flex",
            justifyContent: "flex-end",
            gap: 12,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "9px 18px",
              borderRadius: 8,
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-card)",
              color: "var(--text-secondary)",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            onClick={handleSaveCommit}
            disabled={saving}
            style={{
              padding: "9px 22px",
              borderRadius: 8,
              border: "none",
              backgroundColor: "var(--primary)",
              color: "#FFFFFF",
              fontSize: 13,
              fontWeight: 700,
              cursor: saving ? "not-allowed" : "pointer",
              opacity: saving ? 0.7 : 1,
              boxShadow: "var(--shadow-sm)",
            }}
          >
            {saving ? t("Saving Changes...") : t("Save Changes to {label}", { label: quadLabel })}
          </button>
        </div>
      </div>
    </div>
  );
}
