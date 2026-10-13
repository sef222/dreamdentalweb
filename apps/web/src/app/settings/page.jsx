"use client";
import { useEffect, useMemo, useState } from "react";
import AppLayout from "@/components/AppLayout";
import { clearAuth } from "@/lib/auth";
import { setLanguage as saveLanguage, useLanguage } from "@/utils/useLanguage";
import { useCachedFetch, invalidateCache } from "@/utils/cache";
import { useTime } from "@/utils/useTime";
import { COMMON_TIMEZONES, getTimezoneFriendlyLabel, isValidTimezone, DEFAULT_CLINIC_TIMEZONE } from "@/utils/time";
import { Button, Input, Select, Card, Skeleton } from "@/components/ui";
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Download,
  ArrowUpCircle,
  Clock,
  Sparkles,
} from "lucide-react";
import { useUpdateStatus } from "@/hooks/useUpdateStatus";

export default function SettingsPage() {
  const [settings, setSettings] = useState({});
  const [chairs, setChairs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [tab, setTab] = useState("general");
  const [databaseUrl, setDatabaseUrl] = useState("");
  const [databaseSaving, setDatabaseSaving] = useState(false);
  const [resetText, setResetText] = useState("");
  const [resetting, setResetting] = useState(false);
  const { isRTL, language, t } = useLanguage();
  const { setTimezone } = useTime();
  const isArabic = language === "ar";
  const locale = isArabic ? "ar-EG" : "en-US";
  const {
    status: updateStatus,
    isChecking: isUpdateChecking,
    isUpdating,
    checkForUpdates,
    setChannel,
    startDownload,
    startBackgroundDownload,
    updateNow,
    applyUpdate,
    retryUpdate,
    showNotification,
  } = useUpdateStatus();

  const { data: settingsData, isLoading: settingsLoading } = useCachedFetch("/api/settings");
  const { data: dbData, isLoading: dbLoading } = useCachedFetch("/api/settings/database");
  const loading = settingsLoading || dbLoading;

  useEffect(() => {
    if (settingsData) {
      setSettings(settingsData.settings || {});
      setChairs(settingsData.chairs || []);
    }
    if (dbData) {
      setDatabaseUrl(dbData.databaseUrl || "");
    }
  }, [settingsData, dbData]);

  const timezoneOptions = useMemo(() => {
    const opts = COMMON_TIMEZONES.map((t) => [
      t.id,
      getTimezoneFriendlyLabel(t.id, locale),
    ]);
    const currentTz = settings.timezone;
    if (currentTz && isValidTimezone(currentTz) && !COMMON_TIMEZONES.some((t) => t.id === currentTz)) {
      opts.unshift([currentTz, getTimezoneFriendlyLabel(currentTz, locale)]);
    }
    return opts;
  }, [settings.timezone, locale]);

  const sections = useMemo(
    () => [
      {
        id: "general",
        label: isArabic ? "عام" : "General",
        fields: [
          ["clinic_name", isArabic ? "اسم العيادة" : "Clinic Name", "text", "Dream Dental Clinic"],
          ["clinic_phone", isArabic ? "رقم الهاتف" : "Phone", "text", "+20 100 000 0000"],
          ["clinic_email", isArabic ? "البريد الإلكتروني" : "Email", "email", "info@clinic.com"],
          ["clinic_address", isArabic ? "العنوان" : "Address", "text", "123 Medical District"],
          [
            "language",
            isArabic ? "اللغة" : "Language",
            "select",
            "en",
            [
              ["en", "English"],
              ["ar", "العربية (Arabic)"],
            ],
          ],
          [
            "timezone",
            isArabic ? "المنطقة الزمنية" : "Clinic Timezone",
            "select",
            DEFAULT_CLINIC_TIMEZONE,
            timezoneOptions,
          ],
        ],
      },
      {
        id: "financial",
        label: isArabic ? "مالي" : "Financial",
        fields: [
          ["currency", isArabic ? "رمز العملة" : "Currency Code", "text", "EGP"],
          ["currency_symbol", isArabic ? "رمز العملة" : "Currency Symbol", "text", "E£"],
          ["tax_rate", isArabic ? "نسبة الضريبة الافتراضية (%)" : "Default Tax Rate (%)", "number", "14"],
        ],
      },
      {
        id: "appointments",
        label: isArabic ? "المواعيد" : "Appointments",
        fields: [
          ["appointment_duration", isArabic ? "المدة الافتراضية (دقائق)" : "Default Duration (min)", "number", "30"],
          ["working_hours_start", isArabic ? "بداية ساعات العمل" : "Working Hours Start", "time", "08:00"],
          ["working_hours_end", isArabic ? "نهاية ساعات العمل" : "Working Hours End", "time", "22:00"],
        ],
      },
    ],
    [isArabic],
  );

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ settings, chairs }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      setSettings(data.settings || settings);
      setChairs(data.chairs || chairs);
      if (data.settings?.language) saveLanguage(data.settings.language);
      if (data.settings?.timezone) setTimezone(data.settings.timezone);
      if (data.settings?.working_hours_start) localStorage.setItem("dental_work_start", data.settings.working_hours_start);
      if (data.settings?.working_hours_end) localStorage.setItem("dental_work_end", data.settings.working_hours_end);
      invalidateCache("/api/settings");
      invalidateCache("/api/system/time");
      setSuccess("Settings saved successfully.");
      setTimeout(() => setSuccess(""), 3000);
    } catch (e) {
      setError(e.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const saveDatabase = async () => {
    setDatabaseSaving(true);
    setError("");
    setSuccess("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/settings/database", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ databaseUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update database");
      setDatabaseUrl(data.databaseUrl || "");
      try { await fetch("/api/auth/logout", { method: "POST" }); } catch (e) {}
      clearAuth();
      setSuccess("Database updated. The new database is ready; sign in or run setup again.");
    } catch (e) {
      setError(e.message || "Failed to update database");
    } finally {
      setDatabaseSaving(false);
    }
  };

  const resetEverything = async () => {
    if (resetText !== "DELETE EVERYTHING") {
      setError("Type DELETE EVERYTHING to confirm");
      return;
    }
    setResetting(true);
    setError("");
    setSuccess("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/settings/reset", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: resetText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset data");
      clearAuth();
      localStorage.clear();
      window.location.href = "/login";
    } catch (e) {
      setError(e.message || "Failed to reset data");
      setResetting(false);
    }
  };

  const set = (key, val) => {
    setSettings((s) => ({
      ...s,
      [key]: key === "currency" ? val.toUpperCase() : val,
    }));
    if (key === "language") saveLanguage(val);
  };

  const updateChair = (i, key, val) =>
    setChairs((c) =>
      c.map((ch, idx) => (idx === i ? { ...ch, [key]: val } : ch)),
    );

  const addChair = () =>
    setChairs((c) => [
      ...c,
      { name: `Chair ${c.length + 1}`, room: "", is_active: true },
    ]);

  if (loading) {
    return (
      <AppLayout>
        <div className="p-4 md:p-8 max-w-5xl mx-auto w-full">
          <Skeleton height="40px" width="200px" style={{ marginBottom: 8 }} />
          <Skeleton height="20px" width="300px" style={{ marginBottom: 32 }} />
          <Skeleton height="40px" width="100%" style={{ marginBottom: 24 }} />
          <Card>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Skeleton height="56px" />
              <Skeleton height="56px" />
              <Skeleton height="56px" />
              <Skeleton height="56px" />
            </div>
          </Card>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="p-4 md:p-8 max-w-6xl mx-auto w-full fade-in" style={{ direction: isRTL ? "rtl" : "ltr" }}>
        <div style={{ marginBottom: 32 }}>
          <h1 style={{ fontSize: 28, fontWeight: 700, color: "var(--text-main)", marginBottom: 8, fontFamily: "Outfit, Inter, sans-serif" }}>
            {isArabic ? "الإعدادات" : "Settings"}
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 15 }}>
            {isArabic ? "قم بإدارة إعدادات النظام وعيادتك" : "Manage your clinic and system preferences"}
          </p>
        </div>

        {/* Custom Tabs */}
        <div style={{ display: "flex", borderBottom: "1px solid var(--border-color)", marginBottom: 32, overflowX: "auto" }} className="hide-scrollbar">
          {[
            ...sections.map((s) => [s.id, s.label]),
            ["chairs", isArabic ? "الكراسي" : "Dental Chairs"],
            ["database", isArabic ? "قاعدة البيانات" : "Database"],
            ["updates", isArabic ? "التحديثات" : "Updates"],
            ["danger", isArabic ? "منطقة الخطر" : "Danger Zone"],
          ].map(([value, label]) => {
            const isActive = tab === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                style={{
                  padding: "12px 24px",
                  border: "none",
                  backgroundColor: "transparent",
                  fontSize: 14,
                  fontWeight: isActive ? 600 : 500,
                  color: isActive ? "var(--primary)" : "var(--text-secondary)",
                  borderBottom: isActive ? "2px solid var(--primary)" : "2px solid transparent",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: "all 0.2s",
                }}
                className="hover:text-blue-500 hover:bg-blue-50/5 dark:hover:bg-blue-900/10"
              >
                {label}
              </button>
            );
          })}
        </div>

        {error && (
          <div style={{ padding: "12px 16px", backgroundColor: "var(--danger-bg)", border: "1px solid rgba(220,38,38,0.2)", borderRadius: "var(--radius-md)", color: "var(--danger)", fontSize: 14, marginBottom: 24, display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={16} /> {error}
          </div>
        )}
        {success && (
          <div style={{ padding: "12px 16px", backgroundColor: "var(--success-bg)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: "var(--radius-md)", color: "var(--success)", fontSize: 14, marginBottom: 24, display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 size={16} /> {success}
          </div>
        )}

        <form onSubmit={handleSave}>
          {sections
            .filter((s) => s.id === tab)
            .map((section) => (
              <div key={section.id} className="slide-up">
                <Card>
                  <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-main)", marginBottom: 24 }}>{section.label}</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                    {section.fields.map(([key, label, type, placeholder, options]) => (
                      <div key={key}>
                        {type === "select" ? (
                          <Select
                            label={label}
                            value={settings[key] || ""}
                            onChange={(e) => set(key, e.target.value)}
                            options={options.map(([value, optionLabel]) => ({ label: optionLabel, value }))}
                            isRTL={isRTL}
                          />
                        ) : (
                          <Input
                            label={label}
                            type={type}
                            value={settings[key] || ""}
                            onChange={(e) => set(key, e.target.value)}
                            placeholder={placeholder}
                            isRTL={isRTL}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            ))}

          {tab === "chairs" && (
            <div className="slide-up">
              <Card>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                  <div>
                    <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-main)", marginBottom: 4 }}>
                      {isArabic ? "كراسي الأسنان" : "Dental Chairs"}
                    </h2>
                    <p style={{ color: "var(--text-secondary)", fontSize: 14 }}>
                      {isArabic ? "أضف وحدد غرف الكراسي الخاصة بالعيادة" : "Manage the chairs and rooms in your clinic"}
                    </p>
                  </div>
                  <Button type="button" onClick={addChair} variant="secondary">
                    + {isArabic ? "إضافة كرسي" : "Add Chair"}
                  </Button>
                </div>

                <div className="flex flex-col gap-4">
                  {chairs.map((chair, i) => (
                    <div key={i} style={{ padding: 16, backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: "var(--radius-lg)" }} className="flex flex-col md:grid md:grid-cols-[2fr_2fr_1fr_auto] gap-4 items-center">
                      <Input
                        value={chair.name}
                        onChange={(e) => updateChair(i, "name", e.target.value)}
                        placeholder={isArabic ? "اسم الكرسي" : "Chair name"}
                        style={{ marginBottom: 0, width: "100%" }}
                        isRTL={isRTL}
                      />
                      <Input
                        value={chair.room || ""}
                        onChange={(e) => updateChair(i, "room", e.target.value)}
                        placeholder={isArabic ? "الغرفة" : "Room"}
                        style={{ marginBottom: 0, width: "100%" }}
                        isRTL={isRTL}
                      />
                      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--text-main)", cursor: "pointer", userSelect: "none" }}>
                        <input
                          type="checkbox"
                          checked={chair.is_active !== false}
                          onChange={(e) => updateChair(i, "is_active", e.target.checked)}
                          style={{ width: 18, height: 18, accentColor: "var(--primary)", cursor: "pointer" }}
                        />
                        {isArabic ? "نشط" : "Active"}
                      </label>
                      <button
                        type="button"
                        onClick={() => setChairs((c) => c.filter((_, idx) => idx !== i))}
                        style={{ background: "none", border: "none", color: "var(--danger)", cursor: "pointer", padding: 8, borderRadius: "var(--radius-md)", display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.2s" }}
                        className="hover:bg-red-500/10"
                        title={isArabic ? "إزالة" : "Remove"}
                      >
                        <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      </button>
                    </div>
                  ))}
                  {chairs.length === 0 && (
                    <div style={{ textAlign: "center", padding: "32px", color: "var(--text-muted)", fontSize: 14 }}>
                      {isArabic ? "لم يتم إضافة كراسي" : "No chairs added yet"}
                    </div>
                  )}
                </div>
              </Card>
            </div>
          )}

          {(sections.some((s) => s.id === tab) || tab === "chairs") && (
            <div style={{ marginTop: 24, display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" loading={saving} disabled={saving} style={{ minWidth: 140 }}>
                {saving ? (isArabic ? "جاري الحفظ..." : "Saving...") : (isArabic ? "حفظ الإعدادات" : "Save Settings")}
              </Button>
            </div>
          )}
        </form>

        {tab === "database" && (
          <div className="slide-up">
            <Card>
              <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-main)", marginBottom: 8 }}>{t("Neon Database")}</h2>
              <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 24, lineHeight: 1.5, maxWidth: 600 }}>
                {t("Paste a PostgreSQL Neon connection string. The app will test it, create the required tables, then use it for new requests.")}
              </p>
              
              <div style={{ marginBottom: 24 }}>
                <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-main)", marginBottom: 8 }}>{t("Database URL")}</label>
                <textarea
                  value={databaseUrl}
                  onChange={(e) => setDatabaseUrl(e.target.value)}
                  rows={4}
                  placeholder="postgresql://user:password@host/db?sslmode=require"
                  style={{
                    width: "100%", padding: "12px", borderRadius: "var(--radius-md)",
                    border: "1px solid var(--input-border)", backgroundColor: "var(--bg-surface)",
                    color: "var(--text-main)", fontSize: 14, fontFamily: "monospace",
                    outline: "none", resize: "vertical", transition: "all 0.2s"
                  }}
                  className="focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
              
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <Button type="button" disabled={databaseSaving} loading={databaseSaving} onClick={saveDatabase}>
                  {databaseSaving ? t("Testing...") : t("Save Database")}
                </Button>
              </div>
            </Card>
          </div>
        )}

        {tab === "updates" && (
          <div className="slide-up" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <Card>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-main)", margin: "0 0 4px 0" }}>
                    {isArabic ? "تحديثات DreamDental" : "DreamDental Updates"}
                  </h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: 0 }}>
                    {isArabic ? "إدارة إصدارات النظام وقناة التحديثات والتنزيل" : "Manage system versions, update channels, and installations"}
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => checkForUpdates(true)}
                  loading={isUpdateChecking}
                  style={{ display: "flex", alignItems: "center", gap: 8 }}
                >
                  <RefreshCw size={15} className={isUpdateChecking ? "animate-spin" : ""} />
                  <span>{isArabic ? "التحقق من وجود تحديثات" : "Check for updates"}</span>
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6" style={{ marginBottom: 24 }}>
                <div style={{ padding: "16px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--border-color)" }}>
                  <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500, display: "block", marginBottom: 4 }}>
                    {isArabic ? "الإصدار الحالي" : "Current version"}
                  </span>
                  <span style={{ fontSize: 20, fontWeight: 700, color: "var(--text-main)", fontFamily: "Outfit, Inter, sans-serif" }}>
                    <bdi dir="ltr">{updateStatus.currentVersion || "1.2.0"}</bdi>
                  </span>
                </div>

                <div style={{ padding: "16px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--border-color)" }}>
                  <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500, display: "block", marginBottom: 4 }}>
                    {isArabic ? "قناة التحديث" : "Update channel"}
                  </span>
                  <select
                    value={updateStatus.channel}
                    onChange={(e) => setChannel(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "6px 10px",
                      borderRadius: "6px",
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      fontWeight: 600,
                    }}
                  >
                    <option value="stable">{isArabic ? "مستقر (Stable)" : "Stable"}</option>
                    <option value="beta">{isArabic ? "تجريبي (Beta)" : "Beta"}</option>
                  </select>
                </div>

                <div style={{ padding: "16px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--border-color)" }}>
                  <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500, display: "block", marginBottom: 4 }}>
                    {isArabic ? "الحالة" : "Status"}
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {(updateStatus.stagedUpdate || updateStatus.availableUpdate) ? (
                      <span style={{ fontSize: 14, fontWeight: 600, color: "#0d9488", display: "flex", alignItems: "center", gap: 6 }}>
                        <ArrowUpCircle size={16} />
                        {isArabic
                          ? `تحديث متاح: ${(updateStatus.stagedUpdate || updateStatus.availableUpdate).version}`
                          : `Update available: ${(updateStatus.stagedUpdate || updateStatus.availableUpdate).version}`}
                      </span>
                    ) : (
                      <span style={{ fontSize: 14, fontWeight: 600, color: "#16a34a", display: "flex", alignItems: "center", gap: 6 }}>
                        <CheckCircle2 size={16} />
                        {isArabic ? "النظام محدث بالكامل" : "Up to date"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {(updateStatus.stagedUpdate || updateStatus.availableUpdate) && (
                <div style={{
                  padding: "16px",
                  borderRadius: "var(--radius-lg)",
                  backgroundColor: "rgba(13, 148, 136, 0.06)",
                  border: "1px solid rgba(13, 148, 136, 0.2)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}>
                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                  }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 15, fontWeight: 600, color: "var(--text-main)" }}>
                          DreamDental {(updateStatus.stagedUpdate || updateStatus.availableUpdate).version}
                        </span>
                        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                          ({(updateStatus.stagedUpdate || updateStatus.availableUpdate).releaseDate})
                        </span>
                      </div>
                      <p style={{ margin: "4px 0 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                        {updateStatus.stageMessage && updateStatus.stageMessage !== "Idle"
                          ? updateStatus.stageMessage
                          : isArabic
                          ? "حزمة الإصدار جاهزة للتنزيل والتثبيت"
                          : "Release package is ready for download and installation"}
                      </p>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {updateStatus.state === "staged" ? (
                        <Button
                          type="button"
                          onClick={applyUpdate}
                          loading={isUpdating}
                          style={{ display: "flex", alignItems: "center", gap: 8 }}
                        >
                          <RefreshCw size={16} />
                          <span>{isArabic ? "تثبيت الآن" : "Install Now"}</span>
                        </Button>
                      ) : updateStatus.state === "failed" || updateStatus.error ? (
                        <Button
                          type="button"
                          onClick={retryUpdate}
                          loading={isUpdating}
                          style={{ display: "flex", alignItems: "center", gap: 8, backgroundColor: "#dc2626", color: "#fff" }}
                        >
                          <RefreshCw size={16} />
                          <span>{isArabic ? "إعادة المحاولة" : "Retry"}</span>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          onClick={startBackgroundDownload}
                          loading={isUpdating}
                          disabled={updateStatus.state === "downloading" || updateStatus.state === "verifying"}
                          style={{ display: "flex", alignItems: "center", gap: 8 }}
                        >
                          <Download size={15} />
                          <span>{isArabic ? "التنزيل في الخلفية" : "Download in background"}</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {(updateStatus.state === "downloading" || updateStatus.state === "verifying") && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ height: 6, width: "100%", borderRadius: 999, backgroundColor: "rgba(13, 148, 136, 0.15)", overflow: "hidden" }}>
                        <div
                          style={{
                            height: "100%",
                            width: `${updateStatus.progress?.percentage || 0}%`,
                            backgroundColor: "#0d9488",
                            transition: "width 0.2s ease",
                          }}
                        />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-secondary)" }}>
                        <span>{updateStatus.stageMessage || "Downloading..."}</span>
                        <span>{updateStatus.progress?.percentage || 0}%</span>
                      </div>
                    </div>
                  )}

                  {updateStatus.error && (
                    <div
                      style={{
                        padding: "10px 12px",
                        borderRadius: "8px",
                        backgroundColor: "rgba(220, 38, 38, 0.08)",
                        border: "1px solid rgba(220, 38, 38, 0.25)",
                        color: "#dc2626",
                        fontSize: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>
                        Update Failed: {updateStatus.error}
                      </div>
                      <div style={{ color: "var(--text-secondary)" }}>
                        DreamDental {updateStatus.currentVersion || "1.2.0"} is still running. The current installation was not modified.
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Card>

            <Card>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                <Clock size={16} color="var(--text-secondary)" />
                <h3 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-main)", margin: 0 }}>
                  {isArabic ? "سجل الإصدارات" : "Release history"}
                </h3>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  { version: "1.1.6", date: "2026-09-20", note: isArabic ? "الإصدار المستقر للإنتاج." : "Production stable release." },
                  { version: "1.1.5", date: "2026-08-15", note: isArabic ? "تحسينات الأداء والرسوم السريرية." : "Performance and charting optimizations." },
                  { version: "1.1.0", date: "2026-07-01", note: isArabic ? "سير عمل خطط العلاج." : "Treatment planning workflow." },
                ].map((item) => (
                  <div
                    key={item.version}
                    style={{
                      padding: "12px 16px",
                      borderRadius: "8px",
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, color: "var(--text-main)", marginInlineEnd: 10 }}>
                        <bdi dir="ltr">v{item.version}</bdi>
                      </span>
                      <span style={{ color: "var(--text-secondary)" }}>{item.note}</span>
                    </div>
                    <span style={{ color: "var(--text-secondary)", fontSize: 12 }}><bdi dir="ltr">{item.date}</bdi></span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === "danger" && (
          <div className="slide-up">
            <div style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid rgba(220, 38, 38, 0.4)",
              borderRadius: "var(--radius-xl)",
              padding: 24,
            }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--danger)", marginBottom: 8 }}>{t("Delete Everything")}</h2>
              <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 24, lineHeight: 1.5, maxWidth: 600 }}>
                {t("This deletes all clinic data in Neon and clears this browser's local storage. Roles and empty settings are recreated so setup can start again. This action cannot be undone.")}
              </p>
              
              <Input
                label={t("Type DELETE EVERYTHING to confirm")}
                value={resetText}
                onChange={(e) => setResetText(e.target.value)}
                placeholder="DELETE EVERYTHING"
                isRTL={isRTL}
                style={{ maxWidth: 400 }}
              />
              
              <div style={{ display: "flex", justifyContent: "flex-start", marginTop: 8 }}>
                <Button
                  type="button"
                  variant="danger"
                  disabled={resetting || resetText !== "DELETE EVERYTHING"}
                  loading={resetting}
                  onClick={resetEverything}
                >
                  {resetting ? t("Deleting...") : t("Delete Everything")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
