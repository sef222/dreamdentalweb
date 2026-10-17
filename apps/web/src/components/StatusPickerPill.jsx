import React, { useState, useEffect, useRef, useCallback, useId } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../utils/useLanguage";

export const STATUS_COLORS = {
  scheduled: "var(--primary)",
  confirmed: "#8B5CF6",
  arrived: "var(--warning)",
  in_treatment: "var(--danger)",
  completed: "var(--success)",
  cancelled: "var(--text-secondary)",
  "no-show": "var(--danger)",
};

export const STATUS_BG = {
  scheduled: "var(--primary-bg)",
  confirmed: "#F5F3FF",
  arrived: "var(--warning-bg)",
  in_treatment: "var(--danger-bg)",
  completed: "#F0FDF4",
  cancelled: "var(--bg-app)",
  "no-show": "var(--danger-bg)",
};

export const STATUS_LABELS = {
  scheduled: "Scheduled",
  confirmed: "Confirmed",
  arrived: "Arrived",
  in_treatment: "In Treatment",
  completed: "Completed",
  cancelled: "Cancelled",
  "no-show": "No Show",
};

export function StatusPickerPill({ currentStatus, onSelectStatus, compact = false, disabled = false }) {
  const { t, isRTL } = useLanguage();
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState("down");
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, maxHeight: 300 });
  const pillRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const listboxId = useId();

  const updatePosition = useCallback(() => {
    if (!pillRef.current) return;
    const rect = pillRef.current.getBoundingClientRect();
    const menuWidth = compact ? 165 : 180;
    const menuEstimatedHeight = 245;
    const padding = 8;
    const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 800;
    const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1200;

    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

    // Vertical collision detection: prefer below unless below is tight (< menuEstimatedHeight) and above has more space
    const openDown = spaceBelow >= menuEstimatedHeight || spaceBelow >= spaceAbove;
    setPlacement(openDown ? "down" : "up");

    const calculatedMaxHeight = Math.min(
      320,
      Math.max(120, openDown ? spaceBelow - 16 : spaceAbove - 16)
    );

    // Horizontal collision detection and viewport clamping
    // Default alignment: align to the trailing edge of the pill (right edge in LTR, left edge in RTL)
    const targetLeft = isRTL ? rect.left : rect.right - menuWidth;
    const clampedLeft = Math.max(padding, Math.min(viewportWidth - menuWidth - padding, targetLeft));

    setMenuPosition({
      top: openDown ? rect.bottom + 6 : undefined,
      bottom: openDown ? undefined : viewportHeight - rect.top + 6,
      left: clampedLeft,
      width: menuWidth,
      maxHeight: calculatedMaxHeight,
    });
  }, [compact, isRTL]);

  useEffect(() => {
    if (!open) return;

    updatePosition();

    const handleOutsideClick = (e) => {
      if (
        pillRef.current &&
        !pillRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };

    const handleScrollOrResize = () => {
      updatePosition();
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [open, updatePosition]);

  const handleToggle = (e) => {
    e.stopPropagation();
    if (disabled) return;
    if (!open) {
      updatePosition();
    }
    setOpen((prev) => !prev);
  };

  const handleSelect = (key) => {
    if (onSelectStatus) {
      onSelectStatus(key);
    }
    setOpen(false);
    if (buttonRef.current) {
      buttonRef.current.focus();
    }
  };

  const handleButtonKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (!open) {
        updatePosition();
        setOpen(true);
      } else {
        const firstOption = menuRef.current?.querySelector('[role="option"]');
        firstOption?.focus();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (!open) {
        updatePosition();
        setOpen(true);
      } else {
        const options = menuRef.current?.querySelectorAll('[role="option"]');
        options?.[options.length - 1]?.focus();
      }
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  const handleOptionKeyDown = (e, key, index, total) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      handleSelect(key);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      const options = menuRef.current?.querySelectorAll('[role="option"]');
      const nextIdx = (index + 1) % total;
      options?.[nextIdx]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      const options = menuRef.current?.querySelectorAll('[role="option"]');
      const prevIdx = (index - 1 + total) % total;
      options?.[prevIdx]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const color = STATUS_COLORS[currentStatus] || "var(--primary)";
  const label = t(STATUS_LABELS[currentStatus] || currentStatus);

  const statusEntries = Object.entries(STATUS_LABELS);

  const dropdownPortal =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={t("Change Status")}
            data-testid="status-picker-dropdown"
            data-placement={placement}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                buttonRef.current?.focus();
              }
            }}
            style={{
              position: "fixed",
              top: menuPosition.top !== undefined ? `${menuPosition.top}px` : "auto",
              bottom: menuPosition.bottom !== undefined ? `${menuPosition.bottom}px` : "auto",
              left: `${menuPosition.left}px`,
              width: `${menuPosition.width}px`,
              maxHeight: `${menuPosition.maxHeight}px`,
              overflowY: "auto",
              zIndex: 99999,
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              padding: 8,
              boxShadow: "0 10px 25px -5px rgba(0,0,0,0.35), 0 8px 10px -6px rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--text-muted)",
                padding: "2px 6px 4px",
                userSelect: "none",
              }}
            >
              {t("Change Status")}
            </div>
            {statusEntries.map(([key, lbl], idx) => {
              const isSelected = key === currentStatus;
              const c = STATUS_COLORS[key] || "var(--primary)";
              const isNoShow = key === "no-show";
              return (
                <button
                  key={key}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-status-value={key}
                  tabIndex={0}
                  onClick={() => handleSelect(key)}
                  onKeyDown={(e) => handleOptionKeyDown(e, key, idx, statusEntries.length)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "6px 10px",
                    borderRadius: 8,
                    border: "none",
                    backgroundColor: isSelected
                      ? "var(--primary-bg)"
                      : isNoShow
                      ? "rgba(220,38,38,0.12)"
                      : "transparent",
                    color: isSelected
                      ? "var(--primary)"
                      : isNoShow
                      ? "#EF4444"
                      : "var(--text-main)",
                    fontSize: 12,
                    fontWeight: isSelected || isNoShow ? 700 : 500,
                    cursor: "pointer",
                    textAlign: "start",
                    outline: "none",
                    transition: "background-color 0.15s ease",
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) e.currentTarget.style.backgroundColor = "var(--bg-surface)";
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = isNoShow
                        ? "rgba(220,38,38,0.12)"
                        : "transparent";
                    }
                  }}
                  onFocus={(e) => {
                    if (!isSelected) e.currentTarget.style.backgroundColor = "var(--bg-surface)";
                  }}
                  onBlur={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = isNoShow
                        ? "rgba(220,38,38,0.12)"
                        : "transparent";
                    }
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        backgroundColor: c,
                        flexShrink: 0,
                      }}
                    />
                    <span>{t(lbl)}</span>
                  </div>
                  {isNoShow && (
                    <span
                      style={{
                        fontSize: 9,
                        padding: "2px 6px",
                        borderRadius: 10,
                        backgroundColor: "#EF4444",
                        color: "#fff",
                        fontWeight: 700,
                      }}
                    >
                      ALERT
                    </span>
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div
      ref={pillRef}
      style={{
        position: "relative",
        display: "inline-block",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={`${t("Status: ")}${label}`}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleButtonKeyDown}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: compact ? "4px 8px" : "6px 12px",
          borderRadius: 20,
          border: `1.5px solid ${color}`,
          backgroundColor:
            currentStatus === "no-show" ? "rgba(220,38,38,0.12)" : "var(--bg-surface)",
          color: currentStatus === "no-show" ? "#EF4444" : color,
          fontSize: compact ? 11 : 12,
          fontWeight: 700,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.6 : 1,
          transition: "all 0.15s ease",
          outline: "none",
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            backgroundColor: currentStatus === "no-show" ? "#EF4444" : color,
            flexShrink: 0,
          }}
        />
        <span style={{ whiteSpace: "nowrap" }}>{label}</span>
        <span style={{ fontSize: 9, opacity: 0.7 }}>
          {placement === "up" ? "▲" : "▼"}
        </span>
      </button>

      {dropdownPortal}
    </div>
  );
}

export default StatusPickerPill;
