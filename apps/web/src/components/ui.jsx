import React, { useState, useEffect, useRef, useMemo } from "react";
import { FolderOpen } from "lucide-react";
import { useLanguage } from "../utils/useLanguage";

export const Card = React.memo(function Card({ 
  children, 
  className = "", 
  style = {}, 
  onClick, 
  hover = false,
  variant = "default",
  padding = "24px",
}) {
  const isClickable = Boolean(onClick);
  const shouldLift = hover || (isClickable && hover !== false);
  const bg = variant === "surface" ? "var(--bg-surface)" : "var(--bg-card)";

  return (
    <div
      onClick={onClick}
      className={`${shouldLift ? "hover-lift " : ""}${className}`}
      style={{
        backgroundColor: bg,
        border: "1px solid var(--border-color)",
        borderRadius: "var(--radius-xl)",
        boxShadow: "var(--shadow-sm)",
        transition: "all 0.25s cubic-bezier(0.16, 1, 0.3, 1)",
        cursor: isClickable ? "pointer" : "default",
        padding,
        ...style,
      }}
    >
      {children}
    </div>
  );
});

export const Button = React.memo(function Button({ 
  children, 
  variant = "primary", 
  size = "md",
  onClick, 
  className = "", 
  style = {},
  disabled = false,
  loading = false,
  type = "button",
  fullWidth = false,
  icon = null,
}) {
  const sizeStyles = {
    sm: {
      padding: "6px 12px",
      fontSize: "13px",
      borderRadius: "var(--radius-md)",
      gap: "6px",
    },
    md: {
      padding: "9px 18px",
      fontSize: "14px",
      borderRadius: "var(--radius-md)",
      gap: "8px",
    },
    lg: {
      padding: "12px 24px",
      fontSize: "15px",
      borderRadius: "var(--radius-lg)",
      gap: "10px",
    },
  };

  const currentSize = sizeStyles[size] || sizeStyles.md;

  const baseStyle = {
    ...currentSize,
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: disabled || loading ? "not-allowed" : "pointer",
    opacity: disabled || loading ? 0.6 : 1,
    border: "1px solid transparent",
    width: fullWidth ? "100%" : "auto",
    whiteSpace: "nowrap",
    textDecoration: "none",
    transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
    userSelect: "none",
    ...style,
  };

  const variants = {
    primary: {
      backgroundColor: "var(--primary)",
      color: "#FFFFFF",
      boxShadow: "0 2px 8px rgba(47, 111, 106, 0.25)",
      borderColor: "transparent",
    },
    secondary: {
      backgroundColor: "var(--bg-surface)",
      color: "var(--text-main)",
      borderColor: "var(--border-color)",
    },
    outline: {
      backgroundColor: "transparent",
      color: "var(--primary)",
      borderColor: "var(--primary-border)",
    },
    danger: {
      backgroundColor: "var(--danger)",
      color: "#FFFFFF",
      boxShadow: "0 2px 8px rgba(220, 38, 38, 0.2)",
      borderColor: "transparent",
    },
    ghost: {
      backgroundColor: "transparent",
      color: "var(--text-secondary)",
      borderColor: "transparent",
    }
  };

  const vStyle = variants[variant] || variants.primary;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={className}
      style={{ ...baseStyle, ...vStyle }}
      onMouseEnter={(e) => {
        if (!disabled && !loading) {
          if (variant === "primary") e.currentTarget.style.backgroundColor = "var(--primary-hover)";
          if (variant === "secondary") e.currentTarget.style.backgroundColor = "var(--border-color)";
          if (variant === "outline") e.currentTarget.style.backgroundColor = "var(--primary-bg)";
          if (variant === "ghost") {
            e.currentTarget.style.backgroundColor = "var(--bg-surface)";
            e.currentTarget.style.color = "var(--text-main)";
          }
        }
      }}
      onMouseLeave={(e) => {
        if (!disabled && !loading) {
          if (variant === "primary") e.currentTarget.style.backgroundColor = "var(--primary)";
          if (variant === "secondary") e.currentTarget.style.backgroundColor = "var(--bg-surface)";
          if (variant === "outline") e.currentTarget.style.backgroundColor = "transparent";
          if (variant === "ghost") {
            e.currentTarget.style.backgroundColor = "transparent";
            e.currentTarget.style.color = "var(--text-secondary)";
          }
        }
      }}
    >
      {loading ? (
        <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.25" />
          <path d="M12 2a10 10 0 0110 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      ) : icon ? (
        <span style={{ display: "inline-flex", alignItems: "center" }}>{icon}</span>
      ) : null}
      {children}
    </button>
  );
});

export const Badge = React.memo(function Badge({ children, status = "default", style = {} }) {
  const styles = {
    // Success / Completed
    active: { bg: "var(--success-bg)", color: "var(--success)", border: "var(--success-border)" },
    completed: { bg: "var(--success-bg)", color: "var(--success)", border: "var(--success-border)" },
    paid: { bg: "var(--success-bg)", color: "var(--success)", border: "var(--success-border)" },
    delivered: { bg: "var(--success-bg)", color: "var(--success)", border: "var(--success-border)" },
    done: { bg: "var(--success-bg)", color: "var(--success)", border: "var(--success-border)" },

    // Primary Clinical / In Progress
    scheduled: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    confirmed: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    proposed: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    approved: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    in_progress: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    in_treatment: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    partial: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    sent: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    received: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },

    // Warning / Pending / Attention
    pending: { bg: "var(--warning-bg)", color: "var(--warning)", border: "var(--warning-border)" },
    draft: { bg: "var(--warning-bg)", color: "var(--warning)", border: "var(--warning-border)" },
    arrived: { bg: "var(--warning-bg)", color: "var(--warning)", border: "var(--warning-border)" },
    waiting: { bg: "var(--warning-bg)", color: "var(--warning)", border: "var(--warning-border)" },
    low_stock: { bg: "var(--warning-bg)", color: "var(--warning)", border: "var(--warning-border)" },
    expiring: { bg: "var(--warning-bg)", color: "var(--warning)", border: "var(--warning-border)" },

    // Neutral / Cancelled / Muted
    cancelled: { bg: "var(--bg-surface)", color: "var(--text-muted)", border: "var(--border-color)" },
    inactive: { bg: "var(--bg-surface)", color: "var(--text-muted)", border: "var(--border-color)" },
    out_of_stock: { bg: "var(--bg-surface)", color: "var(--text-muted)", border: "var(--border-color)" },
    default: { bg: "var(--bg-surface)", color: "var(--text-secondary)", border: "var(--border-color)" },

    // Danger / Overdue
    overdue: { bg: "var(--danger-bg)", color: "var(--danger)", border: "var(--danger-border)" },
    "no-show": { bg: "var(--danger-bg)", color: "var(--danger)", border: "var(--danger-border)" },
    danger: { bg: "var(--danger-bg)", color: "var(--danger)", border: "var(--danger-border)" },
    error: { bg: "var(--danger-bg)", color: "var(--danger)", border: "var(--danger-border)" },

    // Gender & Categories
    male: { bg: "var(--primary-bg)", color: "var(--primary)", border: "var(--primary-border)" },
    female: { bg: "rgba(168, 85, 247, 0.12)", color: "#a855f7", border: "rgba(168, 85, 247, 0.25)" },
  };

  const key = String(status || "default").toLowerCase();
  const s = styles[key] || styles.default;

  return (
    <span
      style={{
        padding: "3px 9px",
        borderRadius: "var(--radius-full)",
        fontSize: "12px",
        fontWeight: 600,
        backgroundColor: s.bg,
        color: s.color,
        border: `1px solid ${s.border || "transparent"}`,
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        textTransform: "capitalize",
        whiteSpace: "nowrap",
        lineHeight: 1.4,
        ...style
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: "currentColor", flexShrink: 0 }} />
      {children}
    </span>
  );
});

export const PageHeader = React.memo(function PageHeader({
  title,
  subtitle,
  icon: Icon = null,
  actions = null,
  className = "",
  style = {},
}) {
  return (
    <div
      className={`mobile-stack mobile-gap-3 ${className}`}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        marginBottom: 24,
        gap: 16,
        ...style,
      }}
    >
      <div>
        <h1
          style={{
            fontSize: 24,
            fontWeight: 700,
            color: "var(--text-main)",
            margin: 0,
            letterSpacing: "-0.02em",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          {Icon && (
            <span style={{ color: "var(--primary)", display: "inline-flex", alignItems: "center" }}>
              <Icon className="h-6 w-6" />
            </span>
          )}
          {title}
        </h1>
        {subtitle && (
          <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {actions}
        </div>
      )}
    </div>
  );
});

export const Input = React.memo(function Input({ label, error, isRTL, style, required, hint, type, ...props }) {
  const [focused, setFocused] = useState(false);
  const isLtrType = type === "email" || type === "tel" || type === "password" || type === "url";

  return (
    <div style={{ marginBottom: "20px", ...style }}>
      {label && (
        <label style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: "8px", fontSize: "13px", fontWeight: 600, color: "var(--text-main)" }}>
          {label} {required && <span style={{ color: "var(--danger)" }}>*</span>}
        </label>
      )}
      <input
        type={type}
        {...props}
        onFocus={(e) => { setFocused(true); if(props.onFocus) props.onFocus(e); }}
        onBlur={(e) => { setFocused(false); if(props.onBlur) props.onBlur(e); }}
        style={{
          width: "100%",
          padding: "10px 14px",
          borderRadius: "var(--radius-md)",
          border: `1px solid ${error ? "var(--danger)" : (focused ? "var(--input-border-focus)" : "var(--input-border)")}`,
          backgroundColor: "var(--bg-card)",
          color: "var(--text-main)",
          fontSize: "14px",
          textAlign: isLtrType ? "left" : "start",
          direction: isLtrType ? "ltr" : undefined,
          transition: "all 0.2s ease",
          boxShadow: focused && !error ? "0 0 0 3px rgba(47, 111, 106, 0.20)" : (error ? "0 0 0 3px rgba(220,38,38,0.15)" : "none"),
          ...props.style
        }}
      />
      {error && <div style={{ color: "var(--danger)", fontSize: "12px", marginTop: "6px", fontWeight: 500, display: "flex", alignItems: "center", gap: 4 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        {error}
      </div>}
      {hint && !error && <div style={{ color: "var(--text-muted)", fontSize: "12px", marginTop: "6px" }}>{hint}</div>}
    </div>
  );
});

export const Select = React.memo(function Select({ label, error, isRTL, options, style, required, hint, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ marginBottom: "20px", ...style }}>
      {label && (
        <label style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: "8px", fontSize: "13px", fontWeight: 600, color: "var(--text-main)" }}>
          {label} {required && <span style={{ color: "var(--danger)" }}>*</span>}
        </label>
      )}
      <div style={{ position: "relative" }}>
        <select
          {...props}
          onFocus={(e) => { setFocused(true); if(props.onFocus) props.onFocus(e); }}
          onBlur={(e) => { setFocused(false); if(props.onBlur) props.onBlur(e); }}
          style={{
            width: "100%",
            padding: "10px 14px",
            paddingInlineEnd: "36px",
            borderRadius: "var(--radius-md)",
            border: `1px solid ${error ? "var(--danger)" : (focused ? "var(--input-border-focus)" : "var(--input-border)")}`,
            backgroundColor: "var(--bg-card)",
            color: "var(--text-main)",
            fontSize: "14px",
            textAlign: "start",
            appearance: "none",
            transition: "all 0.2s ease",
            boxShadow: focused && !error ? "0 0 0 3px rgba(47, 111, 106, 0.20)" : (error ? "0 0 0 3px rgba(220,38,38,0.15)" : "none"),
            ...props.style
          }}
        >
          <option value="">{isRTL ? "اختر..." : "Select..."}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <span style={{ position: "absolute", insetInlineEnd: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--text-muted)" }}>▼</span>
      </div>
      {error && <div style={{ color: "var(--danger)", fontSize: "12px", marginTop: "6px", fontWeight: 500, display: "flex", alignItems: "center", gap: 4 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        {error}
      </div>}
      {hint && !error && <div style={{ color: "var(--text-muted)", fontSize: "12px", marginTop: "6px" }}>{hint}</div>}
    </div>
  );
});

export const Skeleton = React.memo(function Skeleton({ width = "100%", height = "20px", borderRadius = "var(--radius-md)", style = {} }) {
  return (
    <div
      style={{
        width,
        height,
        borderRadius,
        background: "linear-gradient(90deg, var(--bg-surface), var(--border-color), var(--bg-surface))",
        backgroundSize: "200% 100%",
        animation: "shimmer 1.5s cubic-bezier(0.4, 0, 0.2, 1) infinite",
        ...style
      }}
    />
  );
});

export const EmptyState = React.memo(function EmptyState({ icon, title, description = "", action }) {
  const { t } = useLanguage();
  const displayTitle = title || t("No data");
  return (
    <div style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: "64px 24px",
      textAlign: "center",
      backgroundColor: "var(--bg-card)",
      borderRadius: "var(--radius-xl)",
      border: "1px dashed var(--input-border)",
      boxShadow: "var(--shadow-sm)",
    }}>
      <div style={{ marginBottom: "20px", color: "var(--text-muted)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {icon || <FolderOpen size={48} strokeWidth={1.5} />}
      </div>
      <h3 style={{ fontSize: "18px", fontWeight: 600, color: "var(--text-main)", margin: "0 0 8px 0", fontFamily: "Outfit, Inter, sans-serif" }}>{displayTitle}</h3>
      {description && <p style={{ fontSize: "14px", color: "var(--text-muted)", margin: "0 0 24px 0", maxWidth: "420px", lineHeight: 1.5 }}>{description}</p>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
});

export const SearchableSelect = React.memo(function SearchableSelect({ options, value, onChange, isMulti, placeholder, label, error, required, hint }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [dropdownStyle, setDropdownStyle] = useState({});
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const clickOut = (e) => {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target) &&
        dropdownRef.current && !dropdownRef.current.contains(e.target)
      ) setOpen(false);
    };
    document.addEventListener("mousedown", clickOut);
    return () => document.removeEventListener("mousedown", clickOut);
  }, []);

  const openDropdown = () => {
    if (!open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const dropHeight = Math.min(280, options.length * 37 + 60);
      const showBelow = spaceBelow >= dropHeight || spaceBelow >= spaceAbove;
      setDropdownStyle({
        position: "fixed",
        zIndex: 9999,
        width: rect.width,
        left: rect.left,
        ...(showBelow
          ? { top: rect.bottom + 6 }
          : { bottom: window.innerHeight - rect.top + 6 }),
        backgroundColor: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "var(--radius-lg)",
        boxShadow: "var(--shadow-xl)",
        overflow: "hidden",
      });
    }
    setOpen(o => !o);
  };

  const filtered = useMemo(() => {
    if (!search) return options;
    const q = search.toLowerCase();
    return options.filter(o => o.label.toLowerCase().includes(q));
  }, [search, options]);

  const displayValue = useMemo(() => {
    if (isMulti) {
      if (!value || value.length === 0) return placeholder || "Select items...";
      if (value.length === 1) return options.find(o => o.value === value[0])?.label || "1 item";
      return `${value.length} selected`;
    } else {
      const selected = options.find(o => o.value === value);
      return selected ? selected.label : (placeholder || "Select...");
    }
  }, [value, isMulti, options, placeholder]);

  return (
    <div style={{ marginBottom: 20, position: "relative" }}>
      {label && <label style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 8, fontSize: 13, fontWeight: 600, color: "var(--text-main)" }}>
        {label} {required && <span style={{ color: "var(--danger)" }}>*</span>}
      </label>}

      <div
        ref={triggerRef}
        onClick={openDropdown}
        style={{
          padding: "10px 14px", border: `1px solid ${error ? "var(--danger)" : (open ? "var(--primary)" : "var(--input-border)")}`,
          borderRadius: "var(--radius-md)", backgroundColor: "var(--bg-card)",
          color: !value || (isMulti && value.length === 0) ? "var(--text-muted)" : "var(--text-main)",
          fontSize: 14, cursor: "pointer",
          display: "flex", justifyContent: "space-between", alignItems: "center",
          transition: "all 0.2s ease", userSelect: "none",
          boxShadow: open && !error ? "0 0 0 3px rgba(47, 111, 106, 0.20)" : (error ? "0 0 0 3px rgba(220,38,38,0.15)" : "none"),
        }}
      >
        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: (!value || (isMulti && value.length === 0)) ? 400 : 500 }}>{displayValue}</span>
        <span style={{ fontSize: 10, color: "var(--text-muted)", flexShrink: 0, marginInlineStart: 6, transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "rotate(0deg)" }}>▼</span>
      </div>

      {open && (
        <div ref={dropdownRef} style={dropdownStyle} className="slide-up">
          <div style={{ padding: 12, borderBottom: "1px solid var(--border-color)", backgroundColor: "var(--bg-surface)" }}>
            <input
              autoFocus
              type="text"
              placeholder={placeholder || t("Search...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%", padding: "8px 12px", borderRadius: "var(--radius-sm)",
                border: "1px solid var(--input-border)", outline: "none", backgroundColor: "var(--bg-card)",
                color: "var(--text-main)", fontSize: 13, boxSizing: "border-box",
              }}
            />
          </div>
          <div style={{ maxHeight: 240, overflowY: "auto", padding: 6 }}>
            {filtered.map(o => {
              const isSelected = isMulti ? (value || []).includes(o.value) : value === o.value;
              return (
                <div
                  key={o.value}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (isMulti) {
                      const nv = isSelected ? value.filter(v => v !== o.value) : [...(value || []), o.value];
                      onChange(nv);
                    } else {
                      onChange(o.value);
                      setOpen(false);
                      setSearch("");
                    }
                  }}
                  style={{
                    padding: "10px 12px", cursor: "pointer", fontSize: 13,
                    display: "flex", alignItems: "center", gap: 10, borderRadius: "var(--radius-md)",
                    backgroundColor: isSelected ? "var(--primary-bg)" : "transparent",
                    color: isSelected ? "var(--primary)" : "var(--text-main)",
                    fontWeight: isSelected ? 600 : 400,
                    transition: "background 0.15s ease",
                  }}
                  onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = "var(--bg-surface)"; }}
                  onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = "transparent"; }}
                >
                  {isMulti && (
                    <input type="checkbox" checked={isSelected} readOnly style={{ margin: 0, cursor: "pointer", accentColor: "var(--primary)" }} />
                  )}
                  {o.label}
                  {isSelected && !isMulti && (
                    <span style={{ marginInlineStart: "auto", color: "var(--primary)" }}>✓</span>
                  )}
                </div>
              );
            })}
            {filtered.length === 0 && <div style={{ padding: "24px", color: "var(--text-muted)", fontSize: 14, textAlign: "center" }}>{t("No results found")}</div>}
          </div>
          {isMulti && value && value.length > 0 && (
            <div style={{ padding: "10px 16px", borderTop: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "var(--bg-surface)" }}>
              <span style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>{value.length} {t("selected")}</span>
              <button
                onMouseDown={(e) => { e.preventDefault(); onChange([]); setOpen(false); }}
                style={{ fontSize: 13, color: "var(--danger)", background: "none", border: "none", cursor: "pointer", fontWeight: 600 }}
              >
                {t("Clear all")}
              </button>
            </div>
          )}
        </div>
      )}
      {error && <div style={{ color: "var(--danger)", fontSize: "12px", marginTop: "6px", fontWeight: 500, display: "flex", alignItems: "center", gap: 4 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        {error}
      </div>}
      {hint && !error && <div style={{ color: "var(--text-muted)", fontSize: "12px", marginTop: "6px" }}>{hint}</div>}
    </div>
  );
});

export const Modal = React.memo(function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = "560px",
  style = {},
  showClose = true,
}) {
  const { t } = useLanguage();
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && onClose) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        backdropFilter: "blur(4px)",
        padding: "16px",
        overflowY: "auto",
        transition: "opacity 0.2s ease",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className="fade-in slide-up"
        style={{
          width: `min(95vw, ${maxWidth})`,
          maxHeight: "90vh",
          backgroundColor: "var(--bg-card)",
          borderRadius: "var(--radius-xl)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--shadow-xl)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          ...style,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || showClose) && (
          <div
            style={{
              padding: "20px 24px",
              borderBottom: "1px solid var(--border-color)",
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 16,
            }}
          >
            <div>
              {title && (
                <h3
                  style={{
                    margin: 0,
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "var(--text-main)",
                    fontFamily: "Outfit, Inter, sans-serif",
                  }}
                >
                  {title}
                </h3>
              )}
              {description && (
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "13px",
                    color: "var(--text-muted)",
                  }}
                >
                  {description}
                </p>
              )}
            </div>
            {showClose && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={t("Close modal")}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  fontSize: "22px",
                  lineHeight: 1,
                  padding: "4px",
                  borderRadius: "var(--radius-sm)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                &times;
              </button>
            )}
          </div>
        )}
        <div style={{ padding: "24px", overflowY: "auto", flex: 1 }}>
          {children}
        </div>
      </div>
    </div>
  );
});

