import React from "react";
import { AlertTriangle } from "lucide-react";
import { useLanguage } from "../utils/useLanguage.js";
import { formatQuantityWithUnit } from "../utils/material-check.js";

/**
 * Modal to warn the user when one or more materials required for an appointment's
 * procedures are insufficient or missing in inventory.
 *
 * It provides two clear options:
 * - Continue Anyway: bypasses warning and saves the appointment anyway.
 * - Cancel: closes the modal with no database modifications.
 */
export default function InsufficientMaterialsModal({
  isOpen,
  shortages = [],
  onContinue,
  onCancel,
  loading = false,
}) {
  const { t, isRTL } = useLanguage();

  if (!isOpen || !shortages || shortages.length === 0) return null;

  return (
    <div
      className="mobile-bottom-sheet"
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.55)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "16px",
        direction: isRTL ? "rtl" : "ltr",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="insufficient-materials-title"
        style={{
          backgroundColor: "var(--bg-surface, #ffffff)",
          color: "var(--text-main, #111827)",
          borderRadius: 14,
          width: "100%",
          maxWidth: 480,
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 10px 10px -5px rgba(0, 0, 0, 0.1)",
          border: "1px solid var(--border-color, #e5e7eb)",
          overflow: "hidden",
          animation: "fadeIn 0.15s ease-out",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 22px",
            borderBottom: "1px solid var(--border-color, #e5e7eb)",
            backgroundColor: "rgba(245, 158, 11, 0.08)",
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: "50%",
              backgroundColor: "rgba(245, 158, 11, 0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#D97706",
              flexShrink: 0,
            }}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div style={{ flex: 1 }}>
            <h2
              id="insufficient-materials-title"
              style={{
                fontSize: 17,
                fontWeight: 700,
                margin: 0,
                color: "var(--text-main, #111827)",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span>⚠️</span> {t("Insufficient Materials")}
            </h2>
            <p
              style={{
                fontSize: 12,
                color: "var(--text-muted, #6B7280)",
                margin: "3px 0 0 0",
              }}
            >
              {t("Some required materials are low or out of stock in current inventory.")}
            </p>
          </div>
        </div>

        {/* Content / Shortages List */}
        <div
          style={{
            padding: "18px 22px",
            maxHeight: "360px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {shortages.map((item, idx) => {
            const procedureList = Array.isArray(item.procedures) ? item.procedures : [];
            const procLabel =
              procedureList.length > 1
                ? `${t("Procedures")}: ${procedureList.join(", ")}`
                : `${t("Procedure")}: ${procedureList[0] || t("Unknown Procedure")}`;

            return (
              <div
                key={item.material_id || idx}
                style={{
                  border: "1px solid rgba(245, 158, 11, 0.35)",
                  backgroundColor: "rgba(245, 158, 11, 0.04)",
                  borderRadius: 10,
                  padding: "14px 16px",
                }}
              >
                {/* Material Name */}
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: "var(--text-main, #111827)",
                    marginBottom: 8,
                  }}
                >
                  {item.material_name}
                </div>

                {/* Requirements Breakdown */}
                <div
                  style={{
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: "var(--text-main, #374151)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,
                  }}
                >
                  <div>
                    <span style={{ color: "var(--text-muted, #6B7280)" }}>{t("Required")}: </span>
                    <span style={{ fontWeight: 600 }}>
                      {formatQuantityWithUnit(item.required_quantity, item.unit)}
                    </span>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted, #6B7280)" }}>{t("In stock")}: </span>
                    <span style={{ fontWeight: 600 }}>
                      {formatQuantityWithUnit(item.available_quantity, item.unit)}
                    </span>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted, #6B7280)" }}>{t("Shortage")}: </span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: "#DC2626",
                        backgroundColor: "rgba(239, 68, 68, 0.1)",
                        padding: "1px 6px",
                        borderRadius: 4,
                      }}
                    >
                      {formatQuantityWithUnit(item.shortage_amount, item.unit)}
                    </span>
                  </div>
                </div>

                {/* Procedure Attribution */}
                <div
                  style={{
                    marginTop: 10,
                    paddingTop: 8,
                    borderTop: "1px dashed rgba(245, 158, 11, 0.3)",
                    fontSize: 12,
                    fontWeight: 500,
                    color: "var(--text-secondary, #4B5563)",
                  }}
                >
                  {procLabel}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer / Actions */}
        <div
          style={{
            padding: "16px 22px",
            borderTop: "1px solid var(--border-color, #e5e7eb)",
            backgroundColor: "var(--bg-card, #f9fafb)",
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            style={{
              padding: "9px 16px",
              borderRadius: 8,
              border: "1px solid var(--border-color, #D1D5DB)",
              backgroundColor: "var(--bg-surface, #ffffff)",
              color: "var(--text-main, #374151)",
              fontSize: 13,
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={loading}
            style={{
              padding: "9px 18px",
              borderRadius: 8,
              border: "none",
              backgroundColor: "#D97706",
              color: "#ffffff",
              fontSize: 13,
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              boxShadow: "0 2px 4px rgba(217, 119, 6, 0.25)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {loading ? t("Saving...") : t("Continue Anyway")}
          </button>
        </div>
      </div>
    </div>
  );
}
