import { CustomToothIcon } from "./CustomToothIcon";
"use client";
import { useLocation } from "react-router";
import { useLanguage } from "@/utils/useLanguage";
import AttendanceToggle from "./AttendanceToggle";

const PAGE_TITLES = {
  "/dashboard": "Dashboard",
  "/patients": "Patients",
  "/appointments": "Appointments",
  "/procedures": "Procedures",
  "/treatment-plans": "Treatment Plans",
  "/dental-chart": "Dental Chart",
  "/xray-viewer": "X-ray Viewer",
  "/labs": "Lab Orders",
  "/financial": "Financial",
  "/payroll": "Payroll",
  "/inventory": "Inventory",
  "/reports": "Reports",
  "/users": "Users",
  "/attendance": "Attendance",
  "/audit": "Audit Logs",
  "/settings": "Settings",
};

export default function TopAppBar({ onOpenMenu, user, theme, toggleTheme, language, setLanguage }) {
  const { t, isRTL } = useLanguage();
  const location = useLocation();
  const pathname = location.pathname;

  // Match current route to a title
  const titleEntry = Object.entries(PAGE_TITLES).find(([key]) =>
    pathname === key || pathname.startsWith(key + "/")
  );
  const title = titleEntry
    ? t(titleEntry[1])
    : "Dream Dental";

  return (
    // Only shown on mobile (<768px). Desktop uses the header inside AppLayout.
    <div
      className="flex md:hidden"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 16px",
        height: 56,
        backgroundColor: "var(--bg-card)",
        borderBottom: "1px solid var(--border-color)",
        direction: isRTL ? "rtl" : "ltr",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <img
          src="/dreamdental-symbol-sparkle.png"
          alt="Dream Dental"
          style={{ width: 22, height: 22, objectFit: "contain", display: "inline-block" }}
        />
        <span style={{
          fontWeight: 700, fontSize: 16,
          color: "var(--text-main)",
          fontFamily: isRTL ? "'IBM Plex Sans Arabic','Inter',sans-serif" : "'Inter',sans-serif",
          letterSpacing: "-0.02em",
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
          maxWidth: "110px",
        }}>
          {title}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {user && <AttendanceToggle user={user} />}
        
        <button
          onClick={toggleTheme}
          style={{ background: "transparent", border: "none", color: "var(--text-secondary)", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "var(--radius-md)", flexShrink: 0 }}
        >
          {theme === "light"
            ? <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
            : <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
          }
        </button>

        <button
          onClick={() => setLanguage?.(language === "en" ? "ar" : "en")}
          style={{ background: "transparent", border: "none", color: "var(--text-secondary)", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "var(--radius-md)", fontWeight: 600, fontSize: 13, flexShrink: 0 }}
        >
          {language === "en" ? "EN" : "عربي"}
        </button>

        <button
          onClick={onOpenMenu}
          aria-label={t("Open navigation menu")}
          style={{
            background: "none", border: "none",
            cursor: "pointer", color: "var(--text-main)",
            padding: "8px 6px",
            display: "flex", alignItems: "center", justifyContent: "center",
            borderRadius: "var(--radius-sm)",
            minHeight: "unset",
            flexShrink: 0,
          }}
        >
          <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </div>
    </div>
  );
}
