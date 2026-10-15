import React, { useState, useEffect } from "react";
import { AlertCircle, Trash2, RotateCcw, Sliders, Check, X, Loader2 } from "lucide-react";
import { useLanguage } from "../utils/useLanguage.js";

/**
 * AppointmentSupplyTriageModal
 * 
 * Implements Approved Owner Decision 1:
 * 3-way triage policy when cancelling or reverting an appointment with pre-allocated clinical supplies.
 * 
 * Options:
 * 1. Keep all deductions (Mark all as waste) - Default
 * 2. Remove all deductions (Return all to stock)
 * 3. Custom item selection (granular per-item choice)
 */
export default function AppointmentSupplyTriageModal({
  isOpen,
  appointment,
  onConfirm,
  onCancel,
  loading = false,
}) {
  const { t, isRTL } = useLanguage();

  const [strategy, setStrategy] = useState("waste");
  const [reason, setReason] = useState("");
  const [supplies, setSupplies] = useState(appointment?.supplies || []);
  const [itemActions, setItemActions] = useState({});
  const [fetchingSupplies, setFetchingSupplies] = useState(false);
  const [fetchError, setFetchError] = useState("");

  useEffect(() => {
    if (!isOpen || !appointment?.id) return;

    setStrategy("waste");
    setReason("");
    setFetchError("");

    if (appointment?.supplies && Array.isArray(appointment.supplies) && appointment.supplies.length > 0) {
      setSupplies(appointment.supplies);
      const initialActions = {};
      for (const it of appointment.supplies) {
        initialActions[it.item_id] = "waste";
      }
      setItemActions(initialActions);
      setFetchingSupplies(false);
      return;
    }

    setFetchingSupplies(true);

    const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
    fetch(`/api/appointments/${appointment.id}/supplies`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((res) => {
        if (!res.ok) throw new Error(t("Failed to load appointment supplies"));
        return res.json();
      })
      .then((data) => {
        const items = data.supplies || [];
        setSupplies(items);
        const initialActions = {};
        for (const it of items) {
          initialActions[it.item_id] = "waste";
        }
        setItemActions(initialActions);
      })
      .catch((err) => {
        console.error("Error fetching supplies:", err);
        setFetchError(err.message);
      })
      .finally(() => {
        setFetchingSupplies(false);
      });
  }, [isOpen, appointment?.id, appointment?.supplies]);

  if (!isOpen) return null;

  const handleActionChange = (itemId, action) => {
    setItemActions((prev) => ({
      ...prev,
      [itemId]: action,
    }));
  };

  const handleConfirm = () => {
    let payload = {
      strategy,
      reason: reason.trim() || undefined,
    };

    if (strategy === "custom") {
      payload.items = supplies.map((it) => ({
        item_id: it.item_id,
        action: itemActions[it.item_id] || "waste",
        quantity: it.quantity,
      }));
    }

    onConfirm(payload);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="triage-modal-title"
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: 16,
        direction: isRTL ? "rtl" : "ltr",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onCancel();
        }
      }}
    >
      <div
        style={{
          backgroundColor: "var(--bg-surface, #ffffff)",
          color: "var(--text-main, #111827)",
          borderRadius: 16,
          width: "100%",
          maxWidth: 580,
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid var(--border-color, #e5e7eb)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 24px",
            borderBottom: "1px solid var(--border-color, #e5e7eb)",
            backgroundColor: "rgba(239, 68, 68, 0.06)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                backgroundColor: "rgba(239, 68, 68, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--danger, #ef4444)",
              }}
            >
              <AlertCircle size={22} />
            </div>
            <div>
              <h2
                id="triage-modal-title"
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  margin: 0,
                  color: "var(--text-main, #111827)",
                }}
              >
                {t("Supply Triage & Cancellation")}
              </h2>
              <p
                style={{
                  fontSize: 13,
                  margin: 0,
                  color: "var(--text-secondary, #6b7280)",
                  marginTop: 2,
                }}
              >
                {t("Appointment")} #{appointment?.id} &bull; {appointment?.patient_name || t("Patient")}
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            disabled={loading}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary, #6b7280)",
              cursor: "pointer",
              padding: 6,
              borderRadius: 8,
            }}
            aria-label={t("Close")}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div
          style={{
            padding: "20px 24px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          {fetchingSupplies ? (
            <div style={{ textAlign: "center", padding: "30px 0" }}>
              <Loader2 className="animate-spin" size={24} style={{ margin: "0 auto", color: "var(--primary)" }} />
              <p style={{ marginTop: 8, fontSize: 13, color: "var(--text-secondary)" }}>
                {t("Loading pre-allocated clinical supplies...")}
              </p>
            </div>
          ) : fetchError ? (
            <div
              style={{
                padding: "10px 14px",
                backgroundColor: "var(--danger-bg, #fee2e2)",
                color: "var(--danger, #ef4444)",
                borderRadius: 8,
                fontSize: 13,
              }}
            >
              {fetchError}
            </div>
          ) : (
            <>
              {supplies.length > 0 && (
                <div
                  style={{
                    backgroundColor: "var(--bg-app, #f9fafb)",
                    padding: "10px 14px",
                    borderRadius: 10,
                    border: "1px solid var(--border-color, #e5e7eb)",
                    fontSize: 13,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{t("Allocated Supplies:")}</span>{" "}
                  {supplies.map((s) => `${s.item_name} (${s.quantity} ${s.unit})`).join(", ")}
                </div>
              )}

              {/* 3 Strategy Options */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)" }}>
                  {t("Select Reconciliation Policy:")}
                </label>

                {/* Option 1: Waste (Default) */}
                <div
                  onClick={() => setStrategy("waste")}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 12,
                    border: `2px solid ${strategy === "waste" ? "var(--primary, #0d9488)" : "var(--border-color, #e5e7eb)"}`,
                    backgroundColor: strategy === "waste" ? "rgba(13, 148, 136, 0.05)" : "var(--bg-surface)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                    transition: "all 0.15s ease",
                  }}
                >
                  <input
                    type="radio"
                    name="triage-strategy"
                    checked={strategy === "waste"}
                    onChange={() => setStrategy("waste")}
                    style={{ marginTop: 3 }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Trash2 size={16} color="var(--danger, #ef4444)" />
                      <span style={{ fontWeight: 600, fontSize: 14 }}>
                        {t("Keep all deductions (Mark all as waste)")}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          padding: "2px 6px",
                          borderRadius: 6,
                          backgroundColor: "var(--bg-surface)",
                          border: "1px solid var(--border-color)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {t("Default")}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
                      {t("Operatory tray was prepped/exposed. Keeps inventory decremented and records clinical waste.")}
                    </p>
                  </div>
                </div>

                {/* Option 2: Return all to stock */}
                <div
                  onClick={() => setStrategy("return_stock")}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 12,
                    border: `2px solid ${strategy === "return_stock" ? "var(--primary, #0d9488)" : "var(--border-color, #e5e7eb)"}`,
                    backgroundColor: strategy === "return_stock" ? "rgba(13, 148, 136, 0.05)" : "var(--bg-surface)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                    transition: "all 0.15s ease",
                  }}
                >
                  <input
                    type="radio"
                    name="triage-strategy"
                    checked={strategy === "return_stock"}
                    onChange={() => setStrategy("return_stock")}
                    style={{ marginTop: 3 }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <RotateCcw size={16} color="var(--success, #10b981)" />
                      <span style={{ fontWeight: 600, fontSize: 14 }}>
                        {t("Remove all deductions (Return all to stock)")}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
                      {t("Clerical mistake or early cancellation where supplies never left sterile storage. Re-increments stock.")}
                    </p>
                  </div>
                </div>

                {/* Option 3: Custom item selection */}
                <div
                  onClick={() => setStrategy("custom")}
                  style={{
                    padding: "14px 16px",
                    borderRadius: 12,
                    border: `2px solid ${strategy === "custom" ? "var(--primary, #0d9488)" : "var(--border-color, #e5e7eb)"}`,
                    backgroundColor: strategy === "custom" ? "rgba(13, 148, 136, 0.05)" : "var(--bg-surface)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                    transition: "all 0.15s ease",
                  }}
                >
                  <input
                    type="radio"
                    name="triage-strategy"
                    checked={strategy === "custom"}
                    onChange={() => setStrategy("custom")}
                    style={{ marginTop: 3 }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Sliders size={16} color="var(--primary, #0d9488)" />
                      <span style={{ fontWeight: 600, fontSize: 14 }}>
                        {t("Custom item selection")}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
                      {t("Granular line-item triage where staff chooses per-item whether to mark as waste or return to stock.")}
                    </p>
                  </div>
                </div>
              </div>

              {/* Granular Item Table when 'custom' is selected */}
              {strategy === "custom" && supplies.length > 0 && (
                <div
                  style={{
                    marginTop: 6,
                    border: "1px solid var(--border-color, #e5e7eb)",
                    borderRadius: 10,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      padding: "8px 12px",
                      backgroundColor: "var(--bg-app, #f9fafb)",
                      borderBottom: "1px solid var(--border-color, #e5e7eb)",
                      fontWeight: 600,
                      fontSize: 12,
                      display: "grid",
                      gridTemplateColumns: "1fr 90px 140px",
                    }}
                  >
                    <div>{t("Item")}</div>
                    <div>{t("Quantity")}</div>
                    <div style={{ textAlign: isRTL ? "left" : "right" }}>{t("Action")}</div>
                  </div>
                  {supplies.map((item) => (
                    <div
                      key={item.item_id}
                      style={{
                        padding: "10px 12px",
                        borderBottom: "1px solid var(--border-color, #e5e7eb)",
                        display: "grid",
                        gridTemplateColumns: "1fr 90px 140px",
                        alignItems: "center",
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 500 }}>{item.item_name}</span>
                        {item.sku && (
                          <span style={{ fontSize: 11, color: "var(--text-secondary)", marginInlineStart: 6 }}>
                            ({item.sku})
                          </span>
                        )}
                      </div>
                      <div>
                        {item.quantity} {item.unit}
                      </div>
                      <div style={{ display: "flex", justifyContent: isRTL ? "flex-start" : "flex-end", gap: 4 }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActionChange(item.item_id, "waste");
                          }}
                          style={{
                            padding: "4px 8px",
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 600,
                            border: "none",
                            backgroundColor:
                              itemActions[item.item_id] === "waste"
                                ? "var(--danger-bg, #fee2e2)"
                                : "var(--bg-app, #f3f4f6)",
                            color:
                              itemActions[item.item_id] === "waste"
                                ? "var(--danger, #ef4444)"
                                : "var(--text-secondary, #6b7280)",
                            cursor: "pointer",
                          }}
                        >
                          {t("Waste")}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActionChange(item.item_id, "return");
                          }}
                          style={{
                            padding: "4px 8px",
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 600,
                            border: "none",
                            backgroundColor:
                              itemActions[item.item_id] === "return"
                                ? "var(--success-bg, #d1fae5)"
                                : "var(--bg-app, #f3f4f6)",
                            color:
                              itemActions[item.item_id] === "return"
                                ? "var(--success, #10b981)"
                                : "var(--text-secondary, #6b7280)",
                            cursor: "pointer",
                          }}
                        >
                          {t("Return")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Reason / Notes */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: 6 }}>
                  {t("Clinical Reason / Audit Note (Optional):")}
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    strategy === "waste"
                      ? t("e.g., Operatory tray prepped and exposed")
                      : strategy === "return_stock"
                      ? t("e.g., Patient called early, materials stayed in sterile supply")
                      : t("e.g., Anesthetic discarded, unused instruments sterilized")
                  }
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--border-color, #e5e7eb)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-main)",
                    fontSize: 13,
                  }}
                />
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid var(--border-color, #e5e7eb)",
            backgroundColor: "var(--bg-app, #f9fafb)",
            display: "flex",
            justifyContent: "flex-end",
            gap: 12,
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              border: "1px solid var(--border-color, #e5e7eb)",
              backgroundColor: "var(--bg-surface, #ffffff)",
              color: "var(--text-main, #111827)",
              fontWeight: 600,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            {t("Keep Appointment")}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || fetchingSupplies}
            style={{
              padding: "8px 18px",
              borderRadius: 8,
              border: "none",
              backgroundColor: "var(--danger, #ef4444)",
              color: "#ffffff",
              fontWeight: 600,
              fontSize: 13,
              cursor: loading ? "wait" : "pointer",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                {t("Cancelling...")}
              </>
            ) : (
              <>
                <Check size={16} />
                {t("Confirm & Cancel Appointment")}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
