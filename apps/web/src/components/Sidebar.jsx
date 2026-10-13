"use client";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { getUser, clearAuth, hasPermission } from "./AppLayout";
import { useLanguage } from "@/utils/useLanguage";
import { CustomToothIcon } from "./CustomToothIcon";
import {
  LayoutDashboard,
  Users,
  Calendar,
  Stethoscope,
  ClipboardList,
  Camera,
  FlaskConical,
  Receipt,
  Wallet,
  Package,
  BarChart3,
  UserCheck,
  Clock,
  FileText,
  Settings,
  LogOut,
  X,
} from "lucide-react";

const NAV_GROUPS = [
  {
    label: "Clinical",
    items: [
      { href: "/dashboard",       label: "Dashboard",       icon: LayoutDashboard, permission: null },
      { href: "/patients",        label: "Patients",        icon: Users,           permission: "view_patients" },
      { href: "/appointments",    label: "Appointments",    icon: Calendar,        permission: "view_appointments" },
      { href: "/procedures",      label: "Procedures",      icon: Stethoscope,     permission: "view_procedures" },
      { href: "/treatment-plans", label: "Treatment Plans", icon: ClipboardList,   permission: "view_treatment_plans" },
      { href: "/dental-chart",    label: "Dental Chart",    icon: CustomToothIcon, permission: "dental_charting" },
      { href: "/xray-viewer",     label: "X-ray Viewer",    icon: Camera,          permission: ["xray_viewer", "view_patients"] },
      { href: "/labs",            label: "Lab Orders",      icon: FlaskConical,    permission: ["view_labs", "view_appointments"] },
    ],
  },
  {
    label: "Business",
    items: [
      { href: "/financial", label: "Financial / Invoicing", icon: Receipt,   permission: "view_financial" },
      { href: "/payroll",    label: "Payroll",              icon: Wallet,    permission: "view_financial" },
      { href: "/inventory",  label: "Inventory",            icon: Package,   permission: "view_inventory" },
      { href: "/reports",   label: "Reports",               icon: BarChart3, permission: "view_reports" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/users",      label: "Users",      icon: UserCheck,  permission: "user_management" },
      { href: "/attendance", label: "Attendance", icon: Clock,      permission: "user_management" },
      { href: "/audit",      label: "Audit Logs", icon: FileText,   permission: "view_audit_logs" },
      { href: "/settings",   label: "Settings",   icon: Settings,   permission: "settings_access" },
    ],
  },
];

const font = (isRTL) =>
  isRTL ? "'IBM Plex Sans Arabic', 'Inter', sans-serif" : "'Inter', sans-serif";

export default function Sidebar({ collapsed, onToggle, currentUser, mobileOpen, onMobileClose }) {
  const [user, setUser] = useState(null);
  const { t, isRTL } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  useEffect(() => {
    setUser(currentUser || getUser());
  }, [currentUser]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    try {
      clearAuth();
    } catch (e) {
      console.error("Logout cleanup error:", e);
    }
    if (onMobileClose) onMobileClose();
    window.location.href = "/login";
  };

  // ── Shared nav content renderer ──────────────────────
  // isMobile=true  → always fully expanded, shows close button
  // isMobile=false → respects `collapsed` prop
  const SidebarContent = ({ isMobile }) => {
    const expanded = isMobile ? true : !collapsed;

    const navItemStyle = (isActive) => ({
      display: "flex",
      alignItems: "center",
      gap: expanded ? 12 : 0,
      padding: expanded ? "9px 12px" : "9px 0",
      justifyContent: expanded ? "flex-start" : "center",
      borderRadius: "var(--radius-md)",
      textDecoration: "none",
      backgroundColor: isActive ? "rgba(47, 111, 106, 0.28)" : "transparent",
      color: isActive ? "#FFFFFF" : "rgba(246, 244, 239, 0.70)",
      fontSize: 14,
      fontWeight: isActive ? 600 : 500,
      fontFamily: font(isRTL),
      whiteSpace: "nowrap",
      overflow: "hidden",
      position: "relative",
      transition: "background-color 0.15s, color 0.15s",
      marginBottom: 2,
    });

    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        {/* Header */}
        <div style={{
          height: "auto", padding: "16px",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          borderBottom: "1px solid rgba(255,255,255,0.07)", flexShrink: 0,
        }}>
          {expanded ? (
            <Link to="/dashboard" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
              <img
                src="/dreamdental-wordmark-dark.svg"
                alt="Dream Dental"
                style={{
                  height: 25,
                  width: "auto",
                  maxWidth: 144,
                  display: "block",
                  objectFit: "contain",
                }}
              />
            </Link>
          ) : (
            <Link to="/dashboard" style={{ display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto", textDecoration: "none" }}>
              <img
                src="/dreamdental-symbol-sparkle.png"
                alt="Dream Dental"
                style={{
                  width: 28,
                  height: 28,
                  display: "block",
                  objectFit: "contain",
                }}
              />
            </Link>
          )}

          {isMobile ? (
            /* Close button — mobile only */
            <button
              onClick={onMobileClose}
              aria-label={t("Close navigation")}
              style={{
                width: 32, height: 32, borderRadius: "var(--radius-sm)",
                background: "rgba(255,255,255,0.06)", border: "none",
                color: "rgba(248,250,252,0.6)", cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18,
                flexShrink: 0, marginInlineStart: "auto", transition: "background 0.2s",
              }}
            >
              <X size={18} />
            </button>
          ) : (
            /* Collapse toggle — desktop/tablet, only visible when expanded */
            expanded && (
              <button
                onClick={onToggle}
                aria-label={t("Collapse menu")}
                style={{
                  width: 28, height: 28, borderRadius: "var(--radius-sm)",
                  background: "transparent", border: "none",
                  color: "rgba(248,250,252,0.35)", cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14,
                  flexShrink: 0, marginInlineStart: "auto", transition: "all 0.2s",
                }}
              >
                {isRTL ? "›" : "‹"}
              </button>
            )
          )}

          {/* Expand button when desktop sidebar is collapsed */}
          {!isMobile && !expanded && (
            <button
              onClick={onToggle}
              aria-label={t("Expand menu")}
              style={{
                position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)",
                width: 28, height: 28, borderRadius: "var(--radius-sm)",
                background: "transparent", border: "none",
                color: "rgba(248,250,252,0.35)", cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14,
                transition: "all 0.2s",
              }}
            >
              {isRTL ? "‹" : "›"}
            </button>
          )}
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: "12px 8px" }}>
          {NAV_GROUPS.map((group, gi) => {
            const visibleItems = group.items.filter(
              (item) => !item.permission || hasPermission(user, item.permission)
            );
            if (!visibleItems.length) return null;
            return (
              <div key={group.label} style={{ marginBottom: 4 }}>
                {expanded ? (
                  <div style={{
                    fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase",
                    color: "rgba(248,250,252,0.3)", padding: "10px 12px 4px", fontFamily: font(isRTL),
                  }}>
                    {t(group.label)}
                  </div>
                ) : gi > 0 ? (
                  <div style={{ height: 1, backgroundColor: "rgba(255,255,255,0.07)", margin: "8px 4px" }} />
                ) : null}

                {visibleItems.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      title={!expanded ? t(item.label) : undefined}
                      style={navItemStyle(isActive)}
                      onClick={isMobile ? onMobileClose : undefined}
                      onMouseEnter={(e) => {
                        if (!isActive) {
                          e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.06)";
                          e.currentTarget.style.color = "rgba(248,250,252,0.9)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) {
                          e.currentTarget.style.backgroundColor = "transparent";
                          e.currentTarget.style.color = "rgba(248,250,252,0.65)";
                        }
                      }}
                    >
                      {/* Active indicator bar */}
                      {isActive && (
                        <div style={{
                          position: "absolute",
                          insetInlineStart: 0, top: 5, bottom: 5,
                          width: 3, borderRadius: isRTL ? "2px 0 0 2px" : "0 2px 2px 0",
                          backgroundColor: "var(--primary)",
                        }} />
                      )}
                      <span style={{ width: 20, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {item.icon && <item.icon className="h-4 w-4" />}
                      </span>
                      {expanded && (
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                          {t(item.label)}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* User footer */}
        {user && (
          <div style={{ padding: "12px 8px", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
            {expanded && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 8px 10px" }} className="fade-in">
                <div style={{
                  width: 32, height: 32, borderRadius: "50%",
                  backgroundColor: "rgba(47, 111, 106, 0.35)", border: "1px solid rgba(47, 111, 106, 0.6)",
                  display: "flex", alignItems: "center", flexShrink: 0,
                  justifyContent: "center", color: "#fff", fontSize: 13, fontWeight: 700,
                }}>
                  {user.first_name?.[0]}{user.last_name?.[0]}
                </div>
                <div style={{ overflow: "hidden" }}>
                  <div style={{ color: "#F8FAFC", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
                    {user.first_name} {user.last_name}
                  </div>
                  <div style={{ color: "rgba(248,250,252,0.4)", fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {user.role_name}
                  </div>
                </div>
              </div>
            )}
            <button
              onClick={handleLogout}
              style={{
                width: "100%", padding: expanded ? "8px 12px" : "8px 0",
                borderRadius: "var(--radius-md)", border: "none", background: "transparent",
                color: "rgba(248,250,252,0.5)", cursor: "pointer", fontSize: 13, fontWeight: 600,
                fontFamily: font(isRTL), display: "flex", alignItems: "center",
                gap: expanded ? 8 : 0, justifyContent: expanded ? "flex-start" : "center",
                transition: "all 0.15s",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "rgba(239,68,68,0.12)"; e.currentTarget.style.color = "#FCA5A5"; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = "rgba(248,250,252,0.5)"; }}
            >
              <LogOut className={`h-4 w-4 flex-shrink-0 ${isRTL ? "rotate-180" : ""}`} />
              {expanded && t("Sign Out")}
            </button>
          </div>
        )}
      </div>
    );
  };

  // ── Desktop sidebar (hidden on mobile) ───────────────
  const W = collapsed ? 56 : 212;

  return (
    <>
      {/* ── DESKTOP / TABLET sidebar: position:fixed, hidden on mobile ── */}
      <div
        className="hidden md:block"
        style={{
          position: "fixed",
          top: 0, bottom: 0,
          insetInlineStart: 0,
          width: W,
          backgroundColor: "var(--bg-sidebar)",
          borderInlineEnd: "1px solid rgba(255,255,255,0.07)",
          zIndex: 50,
          overflowY: "auto",
          overflowX: "hidden",
          transition: "width 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        }}
      >
        <SidebarContent isMobile={false} />
      </div>

      {/* ── MOBILE off-canvas drawer: only on <768px ── */}
      {/* Rendered outside normal flow — never pushes content */}
      <div className="md:hidden">
        {/* Dimmed backdrop */}
        <div
          onClick={onMobileClose}
          aria-hidden="true"
          style={{
            position: "fixed", inset: 0, zIndex: 59,
            backgroundColor: mobileOpen ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0)",
            backdropFilter: mobileOpen ? "blur(3px)" : "none",
            pointerEvents: mobileOpen ? "auto" : "none",
            transition: "background-color 0.3s, backdrop-filter 0.3s",
          }}
        />

        {/* Drawer panel */}
        <div
          style={{
            position: "fixed",
            top: 0, bottom: 0,
            insetInlineStart: 0,
            width: "min(280px, 82vw)",
            backgroundColor: "var(--bg-sidebar)",
            zIndex: 60,
            overflowY: "auto",
            overflowX: "hidden",
            transform: mobileOpen
              ? "translateX(0)"
              : isRTL ? "translateX(100%)" : "translateX(-100%)",
            transition: "transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)",
            boxShadow: mobileOpen ? (isRTL ? "-4px 0 40px rgba(0,0,0,0.4)" : "4px 0 40px rgba(0,0,0,0.4)") : "none",
            willChange: "transform",
          }}
        >
          <SidebarContent isMobile={true} />
        </div>
      </div>
    </>
  );
}
