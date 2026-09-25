"use client";
import { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "react-router";
import { Users, Calendar, ClipboardList, CreditCard } from "lucide-react";
import { CustomToothIcon } from "./CustomToothIcon";
import Sidebar from "./Sidebar";
import TopAppBar from "./TopAppBar";
import ConnectDevicesModal from "./ConnectDevicesModal";
import LicenseLockModal from "./LicenseLockModal";
import LicenseActivationModal from "./LicenseActivationModal";
import UpdateModal from "./UpdateModal";
import BackgroundUpdateIndicator from "./BackgroundUpdateIndicator";
import GlobalUpdateNotification from "./GlobalUpdateNotification";
import { useLicenseHeartbeat } from "@/hooks/useLicenseHeartbeat";
import { useUpdateStatus } from "@/hooks/useUpdateStatus";
import { useLanguage } from "@/utils/useLanguage";
import { Card } from "./ui";
import { cachedFetch, clearCache } from "@/utils/cache";
import { useKeyboardShortcuts } from "@/utils/useKeyboardShortcuts";
import AttendanceToggle from "./AttendanceToggle";

export function getToken() {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem("dental_token");
}

export function getUser() {
  if (typeof window === "undefined") return null;
  try {
    const u = sessionStorage.getItem("dental_user");
    return u ? JSON.parse(u) : null;
  } catch {
    return null;
  }
}

export function clearAuth() {
  sessionStorage.removeItem("dental_user");
  sessionStorage.removeItem("dental_token");
  clearCache();
}

export function hasPermission(user, permission) {
  if (!user) return false;
  if (user.role_name === "Administrator") return true;
  if (!permission) return true;
  const allowedList = Array.isArray(permission) ? permission : [permission];
  const userPerms = user.permissions || [];
  return allowedList.some((p) => userPerms.includes(p));
}

export default function AppLayout({ children }) {
  const [theme, setTheme] = useState("light");
  const { language, isRTL, t, setLanguage } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isQuickActionsOpen, setIsQuickActionsOpen] = useState(false);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);

  const { isLicensed, isLocked, isLicenseLoading, forceRetry } = useLicenseHeartbeat();
  const {
    status: updateStatus,
    startDownload,
    startBackgroundDownload,
    startUpdateNow,
    updateNow,
    pauseDownload,
    resumeDownload,
    applyUpdate,
    retryUpdate,
    skipVersion,
    cancelDownload,
    showNotification,
    hasPromptedAvailable,
    markAvailablePrompted,
    hasPromptedStaged,
    markStagedPrompted,
  } = useUpdateStatus();

  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);

  useEffect(() => {
    const availVer = updateStatus?.availableUpdate?.version || "available";
    const stagedVer = updateStatus?.stagedUpdate?.version || updateStatus?.availableUpdate?.version || "staged";
    if (updateStatus?.state === "available" && !hasPromptedAvailable(availVer)) {
      markAvailablePrompted(availVer);
      setIsUpdateModalOpen(true);
    } else if (
      updateStatus?.state === "staged" &&
      updateStatus?.mode === "immediate" &&
      !hasPromptedStaged(stagedVer)
    ) {
      markStagedPrompted(stagedVer);
      setIsUpdateModalOpen(true);
    }
  }, [
    updateStatus?.state,
    updateStatus?.mode,
    updateStatus?.availableUpdate?.version,
    updateStatus?.stagedUpdate?.version,
    hasPromptedAvailable,
    markAvailablePrompted,
    hasPromptedStaged,
    markStagedPrompted,
  ]);

  const isArabic = language === "ar";
  const searchRef = useRef(null);
  const location = useLocation();

  // ── Keyboard shortcuts ──────────────────────────────
  useKeyboardShortcuts([
    { key: "n", ctrl: true, action: () => setIsQuickActionsOpen((p) => !p) },
    {
      key: "Escape",
      action: () => {
        setIsQuickActionsOpen(false);
        setIsSearchOpen(false);
        setMobileDrawerOpen(false);
      },
    },
  ]);

  // Close everything on route change
  useEffect(() => {
    setMobileDrawerOpen(false);
    setIsQuickActionsOpen(false);
    setIsSearchOpen(false);
  }, [location.pathname]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    document.body.style.overflow = mobileDrawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileDrawerOpen]);

  // Auto-collapse on tablet, expand on desktop
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      if (w >= 768 && w < 1024) setCollapsed(true);
      else if (w >= 1024) setCollapsed(false);
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Auth / theme init
  useEffect(() => {
    let cancelled = false;
    let removeClickOutside = null;

    (async () => {
      const cached = sessionStorage.getItem("dental_user");
      if (cached) {
        try { setUser(JSON.parse(cached)); setLoading(false); } catch {}
      }

      cachedFetch("/api/auth/me", 5 * 60 * 1000)
        .then((data) => {
          if (cancelled) return;
          if (!data?.user) { clearAuth(); window.location.href = "/login"; return; }
          const newStr = JSON.stringify(data.user);
          if (newStr !== cached) {
            sessionStorage.setItem("dental_user", newStr);
            setUser(data.user);
          }
          if (data.token && !sessionStorage.getItem("dental_token")) {
            sessionStorage.setItem("dental_token", data.token);
          }
          setLoading(false);
        })
        .catch(() => { if (!cached) { clearAuth(); window.location.href = "/login"; } });

      const savedTheme = localStorage.getItem("theme") || "light";
      setTheme(savedTheme);
      document.documentElement.setAttribute("data-theme", savedTheme);

      const handleClickOutside = (e) => {
        if (searchRef.current && !searchRef.current.contains(e.target)) setIsSearchOpen(false);
      };
      document.addEventListener("mousedown", handleClickOutside);
      removeClickOutside = () => document.removeEventListener("mousedown", handleClickOutside);
    })();

    return () => { cancelled = true; if (removeClickOutside) removeClickOutside(); };
  }, []);

  // Debounced search
  useEffect(() => {
    if (!searchQuery) { setSearchResults(null); return; }
    const timer = setTimeout(async () => {
      try {
        const token = sessionStorage.getItem("dental_token");
        const res = await fetch(`/api/search?q=${encodeURIComponent(searchQuery)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) { setSearchResults(await res.json()); setIsSearchOpen(true); }
      } catch {}
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const fontFamily = isRTL
    ? "'IBM Plex Sans Arabic', -apple-system, sans-serif"
    : "'Inter', -apple-system, sans-serif";

  // ── Loading screen ──────────────────────────────────
  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", backgroundColor: "var(--bg-app)", fontFamily }}>
        <div style={{ textAlign: "center" }} className="fade-in">
          <div className="animate-spin" style={{ marginBottom: 16, display: "inline-block" }}>
            <img src="/dreamdental-symbol-sparkle.png" alt="Dream Dental" style={{ width: 44, height: 44, objectFit: "contain" }} />
          </div>
          <div style={{ color: "var(--text-muted)", fontSize: 14, fontWeight: 500 }}>
            {isArabic ? "جار تحميل Dream Dental..." : "Loading Dream Dental..."}
          </div>
        </div>
      </div>
    );
  }

  const sidebarW = collapsed ? 56 : 212;

  return (
    <div
      style={{ minHeight: "100vh", backgroundColor: "var(--bg-app)", fontFamily, direction: isRTL ? "rtl" : "ltr" }}
    >
      <style>{`
        @media (min-width: 768px) {
          .app-main-wrapper {
            margin-inline-start: ${sidebarW}px;
          }
        }
        @media (max-width: 767px) {
          .app-main-wrapper {
            margin-left: 0 !important;
            margin-right: 0 !important;
            width: 100% !important;
          }
        }
      `}</style>

      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        currentUser={user}
        mobileOpen={mobileDrawerOpen}
        onMobileClose={() => setMobileDrawerOpen(false)}
      />

      <div
        className="app-main-wrapper"
        style={{ transition: "margin 0.3s cubic-bezier(0.16, 1, 0.3, 1)", minHeight: "100vh", display: "flex", flexDirection: "column" }}
      >
        <TopAppBar 
          onOpenMenu={() => setMobileDrawerOpen(true)} 
          user={user}
          theme={theme}
          toggleTheme={toggleTheme}
          language={language}
          setLanguage={setLanguage}
        />

        <header
          className="hidden md:flex items-center justify-between px-6 sticky top-0 z-40"
          style={{
            height: 64,
            backgroundColor: "var(--bg-card)",
            borderBottom: "1px solid var(--border-color)",
            backdropFilter: "blur(8px)",
          }}
        >
          <div ref={searchRef} style={{ position: "relative", width: "100%", maxWidth: 440 }}>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", insetInlineStart: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-light)", pointerEvents: "none" }}>
                <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              </span>
              <input
                type="text"
                placeholder={t("Search patients, appointments, invoices...")}
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setIsSearchOpen(true); }}
                onFocus={() => { if (searchQuery) setIsSearchOpen(true); }}
                style={{
                  width: "100%", padding: "9px 16px", paddingInlineStart: 40,
                  borderRadius: "var(--radius-lg)", border: "1px solid var(--input-border)",
                  backgroundColor: "var(--bg-surface)", color: "var(--text-main)",
                  fontSize: 14, outline: "none", transition: "all 0.2s",
                }}
              />
            </div>
            {isSearchOpen && searchResults && (
              <Card style={{ position: "absolute", top: "calc(100% + 6px)", insetInlineStart: 0, insetInlineEnd: 0, maxHeight: 380, overflowY: "auto", zIndex: 100, padding: 0 }} className="slide-up">
                {Object.entries(searchResults).map(([category, items]) => {
                  if (!items?.length) return null;
                  return (
                    <div key={category} style={{ borderBottom: "1px solid var(--border-color)" }}>
                      <div style={{ padding: "8px 16px", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", backgroundColor: "var(--bg-surface)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{t(category)}</div>
                      {items.map((item) => (
                        <a key={item.id} href={item.url} onClick={() => { setIsSearchOpen(false); setSearchQuery(""); }}
                          style={{ display: "block", padding: "12px 16px", textDecoration: "none", color: "var(--text-main)", fontSize: 14, transition: "background 0.15s" }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "var(--bg-surface)"}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "transparent"}
                        >
                          <div style={{ fontWeight: 500 }}>{item.title}</div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{item.subtitle}</div>
                        </a>
                      ))}
                    </div>
                  );
                })}
                {Object.values(searchResults).every((a) => !a?.length) && (
                  <div style={{ padding: 24, textAlign: "center", color: "var(--text-muted)", fontSize: 14 }}>{t("No results found")}</div>
                )}
              </Card>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
            <button
              onClick={toggleTheme}
              style={{ background: "var(--bg-surface)", border: "1px solid var(--border-color)", cursor: "pointer", color: "var(--text-secondary)", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "var(--radius-md)", transition: "all 0.2s" }}
              title="Toggle theme"
            >
              {theme === "light"
                ? <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
                : <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
              }
            </button>
            <BackgroundUpdateIndicator
              status={updateStatus}
              onOpenModal={() => setIsUpdateModalOpen(true)}
              onPause={pauseDownload}
              onResume={resumeDownload}
            />

            <AttendanceToggle user={user} />

            <button
              onClick={() => setLanguage(language === "en" ? "ar" : "en")}
              style={{ background: "var(--bg-surface)", border: "1px solid var(--border-color)", cursor: "pointer", color: "var(--text-secondary)", width: 44, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "var(--radius-md)", transition: "all 0.2s", fontWeight: 600, fontSize: 13 }}
              title="Toggle Language"
            >
              {language === "en" ? "AR" : "EN"}
            </button>

            <button
              onClick={() => setIsConnectModalOpen(true)}
              style={{ background: "var(--bg-surface)", border: "1px solid var(--border-color)", cursor: "pointer", color: "var(--text-secondary)", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "var(--radius-md)", transition: "all 0.2s" }}
              title="Connect Devices"
            >
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <rect x="4" y="2" width="16" height="20" rx="2" ry="2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <line x1="12" y1="18" x2="12.01" y2="18" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            {user && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, paddingInlineStart: 12, borderInlineStart: "1px solid var(--border-color)" }}>
                <div className="hidden lg:block" style={{ textAlign: "end" }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)", lineHeight: 1.2 }}>{user.first_name} {user.last_name}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{t(user.role_name)}</div>
                </div>
                <div style={{ width: 34, height: 34, borderRadius: "50%", backgroundColor: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
                  {user.first_name?.[0]}{user.last_name?.[0]}
                </div>
              </div>
            )}
          </div>
        </header>

        <main style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          {children}
        </main>
      </div>

      <div style={{ position: "fixed", bottom: 24, insetInlineEnd: 24, zIndex: 55 }}>
        <div style={{ position: "relative" }}>
          <button
            onClick={() => setIsQuickActionsOpen((p) => !p)}
            style={{
              width: 52, height: 52, borderRadius: "50%",
              backgroundColor: "var(--primary)", color: "#fff", border: "none", cursor: "pointer",
              boxShadow: "0 8px 24px rgba(47, 111, 106, 0.40)",
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
              transform: isQuickActionsOpen ? "rotate(45deg) scale(1.08)" : "rotate(0deg) scale(1)",
            }}
            aria-label="Quick actions"
            title="Quick Actions (Ctrl+N)"
          >
            <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" /></svg>
          </button>

          {isQuickActionsOpen && (
            <Card
              className="slide-up"
              style={{
                position: "absolute",
                bottom: 62, insetInlineEnd: 0,
                width: 200, padding: 8,
                display: "flex", flexDirection: "column", gap: 4,
              }}
            >
              {[
                { label: t("New Patient"), icon: Users, to: "/patients" },
                { label: t("New Appointment"), icon: Calendar, to: "/appointments" },
                { label: t("New Treatment Plan"), icon: ClipboardList, to: "/treatment-plans" },
                { label: t("New Invoice"), icon: CreditCard, to: "/financial" },
              ].map(({ label, icon: IconComponent, to }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setIsQuickActionsOpen(false)}
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "10px 18px", borderRadius: "var(--radius-xl)",
                    backgroundColor: "var(--bg-card)", color: "var(--text-main)",
                    textDecoration: "none", fontSize: 13, fontWeight: 600,
                    boxShadow: "var(--shadow-lg)", border: "1px solid var(--border-color)",
                    whiteSpace: "nowrap", transition: "all 0.2s",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "var(--primary)"; e.currentTarget.style.color = "#fff"; e.currentTarget.style.borderColor = "var(--primary)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "var(--bg-card)"; e.currentTarget.style.color = "var(--text-main)"; e.currentTarget.style.borderColor = "var(--border-color)"; }}
                >
                  <IconComponent size={16} />
                  <span>{label}</span>
                </Link>
              ))}
            </Card>
          )}
        </div>
      </div>

      <ConnectDevicesModal isOpen={isConnectModalOpen} onClose={() => setIsConnectModalOpen(false)} />
      
      {/* 3-State License Security Overlays */}
      {!isLicenseLoading && (
        <LicenseActivationModal isLicensed={isLicensed} onActivated={forceRetry} />
      )}
      <LicenseLockModal isLocked={isLicensed && isLocked} forceRetry={forceRetry} />

      {/* Global Top-Right Persistent OTA Update Notification */}
      <GlobalUpdateNotification />

      {/* In-App OTA Update Modal */}
      <UpdateModal
        status={updateStatus}
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        onUpdate={() => {
          const isAlreadyStaged = updateStatus?.state === "staged";
          startUpdateNow();
          if (!isAlreadyStaged) {
            setIsUpdateModalOpen(false);
          }
        }}
        onDownloadBackground={() => {
          startBackgroundDownload();
          setIsUpdateModalOpen(false);
        }}
        onApply={() => {
          applyUpdate();
          setIsUpdateModalOpen(false);
        }}
        onRetry={() => {
          retryUpdate();
          setIsUpdateModalOpen(false);
        }}
        onSkip={(ver) => {
          skipVersion(ver);
          setIsUpdateModalOpen(false);
        }}
        onCancel={cancelDownload}
        onPause={pauseDownload}
        onResume={resumeDownload}
      />
    </div>
  );
}
