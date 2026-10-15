"use client";
import React from "react";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";

export const ProcedureCard = React.memo(function ProcedureCard({
  tmpl,
  categoryName,
  onEdit,
  onDelete,
  formatCost,
  translate,
  isArabic: isArabicProp,
}) {
  const currency = useCurrency();
  const languageContext = useLanguage();

  const format = formatCost || currency.format;
  const t = translate || languageContext.t;
  const isArabic =
    isArabicProp !== undefined
      ? isArabicProp
      : languageContext.language === "ar";

  const displayName = isArabic && tmpl.name_ar ? tmpl.name_ar : tmpl.name;
  const displayCategory = categoryName || "-";
  const hasMaterials =
    Array.isArray(tmpl.materials) && tmpl.materials.length > 0;

  return (
    <div
      data-testid={`procedure-card-${tmpl.id}`}
      className="procedure-card"
      style={{
        backgroundColor: "var(--bg-surface)",
        border: "1px solid var(--border-color)",
        borderRadius: 12,
        padding: 20,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* Header: Emoji, Title, Category */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 12,
          minWidth: 0,
        }}
      >
        <div style={{ fontSize: 24, lineHeight: 1, flexShrink: 0 }}>
          {tmpl.emoji || "🦷"}
        </div>
        <div style={{ minWidth: 0, flex: 1, overflow: "hidden" }}>
          <div
            style={{
              fontWeight: 600,
              color: "var(--text-main)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.3,
            }}
            title={displayName}
          >
            {displayName}
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              lineHeight: 1.3,
            }}
            title={displayCategory}
          >
            {displayCategory}
          </div>
        </div>
      </div>

      {/* Cost and Duration */}
      <div
        style={{
          display: "flex",
          gap: 16,
          marginBottom: 12,
          fontSize: 13,
          flexShrink: 0,
        }}
      >
        <div>
          <span style={{ color: "var(--text-secondary)" }}>{t("Cost:")}</span>{" "}
          <span style={{ fontWeight: 500 }}>{format(tmpl.default_cost)}</span>
        </div>
        <div>
          <span style={{ color: "var(--text-secondary)" }}>{t("Duration:")}</span>{" "}
          <span style={{ fontWeight: 500 }}>
            {tmpl.estimated_duration_minutes}m
          </span>
        </div>
      </div>

      {/* Materials Area: consistent minimum height whether materials are present or absent */}
      <div
        className="procedure-materials-area"
        data-testid="procedure-materials-area"
        style={{
          minHeight: 48,
          marginBottom: 14,
          flexGrow: 1,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {hasMaterials ? (
          <div
            data-testid="procedure-materials-list"
            style={{
              fontSize: 12,
              color: "var(--text-secondary)",
              backgroundColor: "var(--bg-app)",
              padding: "6px 10px",
              borderRadius: 6,
              lineHeight: 1.4,
              minHeight: 48,
              boxSizing: "border-box",
              wordBreak: "break-word",
              flex: 1,
            }}
          >
            <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
              {t("Materials")}:{" "}
            </span>
            {tmpl.materials
              .map(
                (m) =>
                  `${m.inventory_item_name} (${m.quantity_used} ${
                    m.unit || "unit"
                  })`
              )
              .join(", ")}
          </div>
        ) : null}
      </div>

      {/* Action Buttons: Pinned to bottom */}
      <div
        data-testid="procedure-card-actions"
        style={{
          display: "flex",
          gap: 8,
          marginTop: "auto",
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={onEdit}
          style={{
            flex: 1,
            padding: "6px",
            backgroundColor: "var(--bg-subtle)",
            border: "1px solid var(--border-color)",
            borderRadius: 6,
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          {t("Edit")}
        </button>
        <button
          type="button"
          onClick={onDelete}
          style={{
            flex: 1,
            padding: "6px",
            backgroundColor: "var(--danger-bg)",
            color: "var(--danger)",
            border: "1px solid #FCA5A5",
            borderRadius: 6,
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          {t("Delete")}
        </button>
      </div>
    </div>
  );
}, (prev, next) => {
  return (
    prev.tmpl === next.tmpl &&
    prev.categoryName === next.categoryName &&
    prev.isArabicProp === next.isArabicProp &&
    prev.formatCost === next.formatCost &&
    prev.translate === next.translate
  );
});

export default ProcedureCard;

