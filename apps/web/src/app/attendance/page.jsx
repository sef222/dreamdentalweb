"use client";
import React, { useState, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { Card, Skeleton } from "@/components/ui";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { formatTime as formatTzTime, utcToLocalDatetimeInput, localDatetimeToUtcIso } from "@/utils/time";
import { getAppointmentTimeMinutes } from "@/utils/working-hours";
import { Download, Settings, Users, AlertTriangle, X, Stethoscope, Clock } from "lucide-react";
import { toast } from "sonner";
import Papa from "papaparse";

function formatDuration(start, end) {
  if (!start) return "-";
  const s = new Date(start);
  const e = end ? new Date(end) : new Date();
  const seconds = Math.floor((e - s) / 1000);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

const getAttendanceStatus = (log, timezone = "Africa/Cairo") => {
  if (!log.shift_start || !log.shift_end) return { inStatus: null, outStatus: null };
  
  let inStatus = null;
  if (log.clock_in_time) {
    const inMinutes = getAppointmentTimeMinutes(log.clock_in_time, timezone);
    const [sh, sm] = log.shift_start.split(':').map(Number);
    const expectedInMinutes = sh * 60 + sm;
    if (inMinutes !== null && inMinutes > expectedInMinutes + 10) inStatus = "Late";
    else if (inMinutes !== null) inStatus = "On Time";
  }

  let outStatus = null;
  if (log.clock_out_time) {
    const outMinutes = getAppointmentTimeMinutes(log.clock_out_time, timezone);
    const [eh, em] = log.shift_end.split(':').map(Number);
    const expectedOutMinutes = eh * 60 + em;
    if (outMinutes !== null && outMinutes < expectedOutMinutes - 10) outStatus = "Early";
    else if (outMinutes !== null) outStatus = "On Time";
  }

  return { inStatus, outStatus };
};

const renderTimeWithStatus = (timeString, status, timezone = "Africa/Cairo", locale = "en-US") => {
  if (!timeString) return "—";
  const isWarning = status === "Late" || status === "Early";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div><bdi dir="ltr">{formatTzTime(timeString, timezone, locale)}</bdi></div>
      {status && (
        <span style={{ 
          fontSize: 10, 
          fontWeight: 600, 
          color: isWarning ? "#F59E0B" : "var(--text-muted)",
          background: isWarning ? "rgba(245, 158, 11, 0.1)" : "var(--bg-surface)",
          border: isWarning ? "1px solid rgba(245, 158, 11, 0.2)" : "1px solid var(--border-color)",
          padding: "2px 6px",
          borderRadius: 4,
          display: "inline-block",
          width: "fit-content"
        }}>
          {status}
        </span>
      )}
    </div>
  );
};

const ModalOverlay = ({ children, onClose }) => (
  <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.6)", zIndex: 100000, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>
    <div className="fade-in" style={{ backgroundColor: "var(--bg-card)", padding: 32, borderRadius: 16, width: "90%", maxWidth: 600, border: "1px solid var(--border-color)", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)" }} onClick={e => e.stopPropagation()}>
      {children}
    </div>
  </div>
);

export default function AttendancePage() {
  const { t, isRTL } = useLanguage();
  const { timezone, locale, todayDate } = useTime();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [filterType, setFilterType] = useState("All");

  // Admin Config State
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [users, setUsers] = useState([]);
  const [modifiedUsers, setModifiedUsers] = useState({});
  
  // Edit Log State
  const [activeLog, setActiveLog] = useState(null);
  const [editInTime, setEditInTime] = useState("");
  const [editOutTime, setEditOutTime] = useState("");
  const [editReason, setEditReason] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = sessionStorage.getItem("dental_token");
      const url = `/api/attendance/logs?employmentType=${filterType}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 403 || res.status === 401) {
        setError("Access Denied");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? data.logs : []);
      } else {
        setError("Failed to fetch logs");
      }
    } catch (err) {
      setError("An error occurred");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [filterType]);

  const fetchUsers = async () => {
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/users", { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        const parsedUsers = (data.users || []).map(u => {
          let parsedWorkDays = [];
          try { parsedWorkDays = typeof u.work_days === 'string' ? JSON.parse(u.work_days) : (u.work_days || []); } catch(e) {}
          return {
            ...u,
            work_days: Array.isArray(parsedWorkDays) ? parsedWorkDays : [],
            visiting_schedules: u.visiting_schedules || [],
            grace_period_minutes: u.grace_period_minutes || 15
          };
        });
        setUsers(parsedUsers);
      }
    } catch (err) {
      console.error("Failed to fetch users");
    }
  };

  const handleOpenConfig = () => {
    setModifiedUsers({});
    fetchUsers();
    setShowConfigModal(true);
  };

  const handleUpdateConfig = async (userId) => {
    const changes = modifiedUsers[userId];
    if (!changes) return;
    
    const u = users.find(user => user.id === userId);
    if (!u) return;
    
    const payload = {
      employment_type: changes.employment_type !== undefined ? changes.employment_type : (u.employment_type || "FULL_TIME"),
      work_days: changes.work_days !== undefined ? changes.work_days : (u.work_days || []),
      visiting_schedules: changes.visiting_schedules !== undefined ? changes.visiting_schedules : (u.visiting_schedules || []),
      shift_start: changes.shift_start !== undefined ? changes.shift_start : (u.shift_start || "09:00"),
      shift_end: changes.shift_end !== undefined ? changes.shift_end : (u.shift_end || "17:00"),
      grace_period_minutes: changes.grace_period_minutes !== undefined ? changes.grace_period_minutes : (u.grace_period_minutes || 15)
    };

    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/users/${userId}/attendance-config`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error || t("Failed to save configuration. You might not have permission."));
        return;
      }

      setModifiedUsers(prev => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      fetchUsers();
    } catch (err) {
      console.error("Failed to update user config");
      toast.error(t("Network error. Failed to save configuration."));
    }
  };

  const setLocalUserChange = (userId, field, value) => {
    setModifiedUsers(prev => {
      const userBase = users.find(u => u.id === userId);
      const currentMod = prev[userId] || { 
        employment_type: userBase?.employment_type || "FULL_TIME",
        work_days: userBase?.work_days || [],
        visiting_dates: userBase?.visiting_dates || [],
        shift_start: userBase?.shift_start || "09:00",
        shift_end: userBase?.shift_end || "17:00"
      };
      return {
        ...prev,
        [userId]: { ...currentMod, [field]: value }
      };
    });
  };

  const handleForceClockOut = async () => {
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/attendance/force-clock-out", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || t("Failed to force clock out"));
        return;
      }
      fetchLogs();
    } catch (err) {
      console.error("Failed to force clock out");
      toast.error(t("Failed to force clock out"));
    }
  };

  const handleEditLogSave = async () => {
    if (!activeLog) return;
    if (!editReason.trim()) {
      toast.error(t("Please provide a reason for overriding this log."));
      return;
    }
    try {
      const token = sessionStorage.getItem("dental_token");
      const inUtc = localDatetimeToUtcIso(editInTime, timezone);
      const outUtc = editOutTime ? localDatetimeToUtcIso(editOutTime, timezone) : null;
      const res = await fetch(`/api/attendance/logs/${activeLog.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ clock_in_time: inUtc, clock_out_time: outUtc, override_reason: editReason })
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || t("Failed to save log edit"));
        return;
      }
      setActiveLog(null);
      setEditReason("");
      fetchLogs();
    } catch (err) {
      console.error("Failed to save log edit");
      toast.error(t("Failed to save log edit"));
    }
  };

  const handleExportCSV = () => {
    if (!logs.length) return;
    const csvData = logs.map(l => ({
      "Staff Member": `${l.first_name} ${l.last_name}`,
      "Role Type": l.employment_type === "VISITING_SPECIALIST" ? "Visiting Specialist" : "Full-Time",
      "Date": l.date,
      "Clock In": l.clock_in_time ? formatTzTime(l.clock_in_time, timezone, locale) : "-",
      "Clock Out": l.clock_out_time ? formatTzTime(l.clock_out_time, timezone, locale) : "-",
      "Duration": formatDuration(l.clock_in_time, l.clock_out_time),
      "Status": l.status
    }));
    
    // Add \uFEFF for BOM
    const csvString = '\uFEFF' + Papa.unparse(csvData);
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `attendance_export_${todayDate || new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const stats = {
    presentToday: logs.filter(l => l.status === 'ACTIVE' && l.session_type === 'DAILY_SHIFT').length,
    activeVisiting: logs.filter(l => l.status === 'ACTIVE' && l.session_type === 'VISITING_SESSION').length,
    totalHours: logs.reduce((acc, l) => {
      if (l.clock_out_time) {
        return acc + Math.floor((new Date(l.clock_out_time) - new Date(l.clock_in_time)) / 3600000);
      }
      return acc;
    }, 0)
  };

  if (error === "Access Denied") {
    return (
      <AppLayout>
        <div style={{ padding: 40, textAlign: "center" }}>
          <h2 style={{ fontSize: 24, fontWeight: 700, color: "var(--text-main)" }}>{t("Access Denied")}</h2>
          <p style={{ color: "var(--text-muted)", marginTop: 8 }}>{t("You do not have permission to view attendance records.")}</p>
        </div>
      </AppLayout>
    );
  }

  const tabStyle = (isActive) => ({
    padding: "8px 16px",
    borderRadius: "var(--radius-md)",
    border: isActive ? "1px solid var(--primary-border)" : "1px solid transparent",
    background: isActive ? "var(--primary-bg)" : "transparent",
    color: isActive ? "var(--primary)" : "var(--text-secondary)",
    fontWeight: isActive ? 600 : 500,
    fontSize: 14,
    cursor: "pointer",
    transition: "all 0.2s",
  });

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:justify-between md:align-bottom mb-8 gap-4">
          <div>
            <div style={{ color: "var(--primary)", fontSize: 13, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", marginBottom: 4 }}>
              {t("Administration")}
            </div>
            <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0, color: "var(--text-main)", letterSpacing: "-0.03em" }}>
              {t("attendance")}
            </h1>
          </div>
          
          <div className="flex flex-col md:flex-row gap-3">
            <div style={{ display: "flex", gap: 4, background: "var(--bg-card)", padding: 4, borderRadius: "var(--radius-lg)", border: "1px solid var(--border-color)" }}>
              <button onClick={() => setFilterType("All")} style={tabStyle(filterType === "All")}>{t("all")}</button>
              <button onClick={() => setFilterType("FULL_TIME")} style={tabStyle(filterType === "FULL_TIME")}>{t("fullTime")}</button>
              <button onClick={() => setFilterType("VISITING_SPECIALIST")} style={tabStyle(filterType === "VISITING_SPECIALIST")}>{t("visitingSpecialists")}</button>
            </div>
            <button onClick={handleExportCSV} style={{ padding: "8px 16px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", fontWeight: 600, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
              <Download className="h-5 w-5 inline-block" /> {t("Export CSV")}
            </button>
            <button onClick={handleOpenConfig} style={{ padding: "8px 16px", borderRadius: "var(--radius-md)", border: "none", background: "var(--primary)", color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
              <Settings className="h-5 w-5 inline-block" /> {t("Manage Schedules")}
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
          <Card style={{ padding: "20px 24px", background: "linear-gradient(145deg, rgba(30,41,59,0.7) 0%, rgba(15,23,42,0.9) 100%)", border: "1px solid rgba(255,255,255,0.05)", backdropFilter: "blur(10px)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                  {t("staffPresentToday")}
                </div>
                <div style={{ fontSize: 36, fontWeight: 800, color: "var(--text-main)", lineHeight: 1 }}>{stats.presentToday}</div>
              </div>
              <div style={{ width: 48, height: 48, borderRadius: "var(--radius-lg)", background: "rgba(16, 185, 129, 0.1)", color: "#10B981", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Users size={24} />
              </div>
            </div>
          </Card>
          
          <Card style={{ padding: "20px 24px", background: "linear-gradient(145deg, rgba(30,41,59,0.7) 0%, rgba(15,23,42,0.9) 100%)", border: "1px solid rgba(255,255,255,0.05)", backdropFilter: "blur(10px)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                  {t("activeVisitingSpecialists")}
                </div>
                <div style={{ fontSize: 36, fontWeight: 800, color: "var(--text-main)", lineHeight: 1 }}>{stats.activeVisiting}</div>
              </div>
              <div style={{ width: 48, height: 48, borderRadius: "var(--radius-lg)", background: "rgba(217, 121, 91, 0.15)", color: "#D9795B", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Stethoscope size={24} />
              </div>
            </div>
          </Card>
          
          <Card style={{ padding: "20px 24px", background: "linear-gradient(145deg, rgba(30,41,59,0.7) 0%, rgba(15,23,42,0.9) 100%)", border: "1px solid rgba(255,255,255,0.05)", backdropFilter: "blur(10px)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ color: "var(--text-muted)", fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                  {t("totalHoursLogged")}
                </div>
                <div style={{ fontSize: 36, fontWeight: 800, color: "var(--text-main)", lineHeight: 1 }}>{stats.totalHours}</div>
              </div>
              <div style={{ width: 48, height: 48, borderRadius: "var(--radius-lg)", background: "var(--primary-bg)", color: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Clock size={24} />
              </div>
            </div>
          </Card>
        </div>

        {/* Data Table */}
        <Card style={{ padding: 0, overflow: "hidden", border: "1px solid rgba(255,255,255,0.05)", background: "var(--bg-card)" }}>
          <div style={{ padding: "16px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-color)", background: "rgba(15,23,42,0.4)" }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("Recent Activity")}</h3>
            <button onClick={handleForceClockOut} style={{ padding: "6px 12px", borderRadius: "var(--radius-md)", border: "1px solid rgba(220, 38, 38, 0.3)", background: "rgba(220, 38, 38, 0.1)", color: "#DC2626", fontWeight: 600, fontSize: 12, cursor: "pointer", transition: "all 0.2s" }} onMouseEnter={e => e.currentTarget.style.background = "rgba(220, 38, 38, 0.2)"} onMouseLeave={e => e.currentTarget.style.background = "rgba(220, 38, 38, 0.1)"}>
              {t("Force Clock Out (14h+)")}
            </button>
          </div>

          {loading ? (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {[1, 2, 3, 4, 5].map(i => (
                <div key={i} style={{ padding: "16px 24px", borderBottom: "1px solid var(--border-color)", display: "flex", gap: 24 }}>
                  <Skeleton height="32px" width="32px" borderRadius="50%" />
                  <div style={{ flex: 1 }}><Skeleton height="20px" width="40%" /></div>
                  <div style={{ flex: 1 }}><Skeleton height="20px" width="60%" /></div>
                  <div style={{ flex: 1 }}><Skeleton height="20px" width="50%" /></div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div style={{ padding: 60, textAlign: "center", color: "var(--danger)" }}>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}><AlertTriangle size={48} /></div>
              <h3 style={{ fontSize: 18, fontWeight: 600 }}>{error}</h3>
            </div>
          ) : logs.length === 0 ? (
            <div style={{ padding: 80, textAlign: "center", color: "var(--text-muted)" }}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 16px", opacity: 0.5 }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="16" y1="13" x2="8" y2="13"></line>
                <line x1="16" y1="17" x2="8" y2="17"></line>
                <polyline points="10 9 9 9 8 9"></polyline>
              </svg>
              <h3 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-main)", marginBottom: 8 }}>{t("No attendance logs found.")}</h3>
              <p style={{ fontSize: 14 }}>{t("There are no records matching your current filters.")}</p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "start" }}>
                <thead>
                  <tr style={{ background: "rgba(15,23,42,0.6)", borderBottom: "1px solid var(--border-color)" }}>
                    <th style={{ padding: "16px 24px", color: "var(--text-muted)", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "start" }}>{t("Staff Member")}</th>
                    <th style={{ padding: "16px 24px", color: "var(--text-muted)", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "start" }}>{t("Role Type")}</th>
                    <th style={{ padding: "16px 24px", color: "var(--text-muted)", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "start" }}>{t("clockIn")}</th>
                    <th style={{ padding: "16px 24px", color: "var(--text-muted)", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "start" }}>{t("clockOut")}</th>
                    <th style={{ padding: "16px 24px", color: "var(--text-muted)", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "start" }}>{t("status")}</th>
                    <th style={{ padding: "16px 24px", color: "var(--text-muted)", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "end" }}>{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const isVisiting = log.employment_type === "VISITING_SPECIALIST";
                    const isActive = log.status === "ACTIVE";
                    const { inStatus, outStatus } = getAttendanceStatus(log, timezone);
                    return (
                      <tr key={log.id} style={{ borderBottom: "1px solid var(--border-color)", transition: "background 0.2s" }} onMouseEnter={e => e.currentTarget.style.background = "var(--bg-surface)"} onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                        <td style={{ padding: "16px 24px", textAlign: "start" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <div style={{ width: 36, height: 36, borderRadius: "50%", background: isVisiting ? "rgba(217, 121, 91, 0.15)" : "var(--primary-bg)", color: isVisiting ? "#D9795B" : "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 14 }}>
                              {log.first_name?.[0]}{log.last_name?.[0]}
                            </div>
                            <div>
                              <div style={{ fontWeight: 600, color: "var(--text-main)", fontSize: 14 }}>{log.first_name} {log.last_name}</div>
                              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}><bdi dir="ltr">{log.date}</bdi></div>
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: "16px 24px" }}>
                          <span style={{ 
                            padding: "4px 10px", 
                            borderRadius: "20px", 
                            fontSize: 11, 
                            fontWeight: 600,
                            letterSpacing: "0.03em",
                            background: isVisiting ? "rgba(217, 121, 91, 0.12)" : "var(--primary-bg)",
                            color: isVisiting ? "#D9795B" : "var(--primary)",
                            border: isVisiting ? "1px solid rgba(217, 121, 91, 0.25)" : "1px solid var(--border-color)"
                          }}>
                            {isVisiting ? "Visiting" : "Full-Time"}
                          </span>
                        </td>
                        <td style={{ padding: "16px 24px", color: "var(--text-secondary)", fontSize: 14, fontFamily: "'Inter', sans-serif" }}>
                          {renderTimeWithStatus(log.clock_in_time, inStatus, timezone, locale)}
                        </td>
                        <td style={{ padding: "16px 24px", color: "var(--text-secondary)", fontSize: 14, fontFamily: "'Inter', sans-serif" }}>
                          {renderTimeWithStatus(log.clock_out_time, outStatus, timezone, locale)}
                        </td>
                        <td style={{ padding: "16px 24px" }}>
                          {isActive ? (
                            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#10B981", fontWeight: 600, fontSize: 13, background: "rgba(16, 185, 129, 0.1)", padding: "4px 10px", borderRadius: 20, border: "1px solid rgba(16, 185, 129, 0.2)" }}>
                              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10B981", boxShadow: "0 0 8px #10B981" }} className="animate-pulse"></span>
                              Active
                            </div>
                          ) : (
                            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--text-muted)", fontWeight: 500, fontSize: 13, background: "var(--bg-surface)", padding: "4px 10px", borderRadius: 20 }}>
                              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--text-muted)" }}></span>
                              Completed
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "16px 24px", textAlign: "end" }}>
                          <button 
                            onClick={() => {
                              setActiveLog(log);
                              setEditInTime(log.clock_in_time ? utcToLocalDatetimeInput(log.clock_in_time, timezone) : "");
                              setEditOutTime(log.clock_out_time ? utcToLocalDatetimeInput(log.clock_out_time, timezone) : "");
                            }}
                            style={{ padding: "6px 12px", background: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: "var(--radius-sm)", color: "var(--text-main)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Modals */}
      {showConfigModal && (
        <ModalOverlay onClose={() => setShowConfigModal(false)}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>{t("Manage Staff Schedules")}</h2>
            <button onClick={() => setShowConfigModal(false)} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 24 }}>&times;</button>
          </div>
          <div style={{ maxHeight: "60vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 16 }}>
            {users.map(u => {
              const modifications = modifiedUsers[u.id];
              const isModified = !!modifications;
              const currentEmployment = modifications ? modifications.employment_type : (u.employment_type || "FULL_TIME");
              const currentWorkDays = modifications ? modifications.work_days : (u.work_days || []);
              const currentVisitingSchedules = modifications && modifications.visiting_schedules !== undefined ? modifications.visiting_schedules : (u.visiting_schedules || []);
              const currentShiftStart = modifications && modifications.shift_start !== undefined ? modifications.shift_start : (u.shift_start || "09:00");
              const currentShiftEnd = modifications && modifications.shift_end !== undefined ? modifications.shift_end : (u.shift_end || "17:00");
              const currentGracePeriod = modifications && modifications.grace_period_minutes !== undefined ? modifications.grace_period_minutes : (u.grace_period_minutes || 15);

              return (
                <div key={u.id} style={{ background: "var(--bg-surface)", padding: 16, borderRadius: "var(--radius-lg)", border: "1px solid var(--border-color)", position: "relative" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--text-main)", fontSize: 15 }}>{u.first_name} {u.last_name}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{u.role_name}</div>
                    </div>
                    {isModified && (
                      <button 
                        onClick={() => handleUpdateConfig(u.id)}
                        style={{ padding: "6px 12px", background: "var(--success)", color: "#fff", border: "none", borderRadius: "var(--radius-md)", fontSize: 12, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}
                      >
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#fff" }} className="animate-pulse"></span>
                        {t("Save")}
                      </button>
                    )}
                  </div>
                  <div style={{ marginBottom: 12, display: "flex", gap: 12 }}>
                    <select
                      value={currentEmployment}
                      onChange={(e) => setLocalUserChange(u.id, "employment_type", e.target.value)}
                      style={{ padding: "6px 10px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)", background: "var(--bg-card)", color: "var(--text-main)", fontSize: 13, outline: "none" }}
                    >
                      <option value="FULL_TIME">{t("Full-Time")}</option>
                      <option value="VISITING_SPECIALIST">{t("Visiting Specialist")}</option>
                    </select>

                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 500 }}>{t("Grace Period (mins):")}</span>
                      <input 
                        type="number"
                        min="0"
                        value={currentGracePeriod}
                        onChange={(e) => setLocalUserChange(u.id, "grace_period_minutes", parseInt(e.target.value) || 0)}
                        style={{ width: 60, padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)", background: "var(--bg-card)", color: "var(--text-main)", fontSize: 13, outline: "none" }}
                      />
                    </div>
                  </div>

                  {currentEmployment === "FULL_TIME" ? (
                    <>
                      <div style={{ display: "flex", gap: 12, marginBottom: 12, alignItems: "center" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 500 }}>{t("Default Start:")}</span>
                          <input 
                            type="time"
                            value={currentShiftStart}
                            onChange={(e) => setLocalUserChange(u.id, "shift_start", e.target.value)}
                            style={{ padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)", background: "var(--bg-card)", color: "var(--text-main)", fontSize: 13, outline: "none" }}
                          />
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 500 }}>{t("Default End:")}</span>
                          <input 
                            type="time"
                            value={currentShiftEnd}
                            onChange={(e) => setLocalUserChange(u.id, "shift_end", e.target.value)}
                            style={{ padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)", background: "var(--bg-card)", color: "var(--text-main)", fontSize: 13, outline: "none" }}
                          />
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 6, fontWeight: 500 }}>{t("Working Days:")}</div>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(day => {
                            const isActive = currentWorkDays.includes(day);
                            return (
                              <button
                                key={day}
                                onClick={() => {
                                  const updated = isActive ? currentWorkDays.filter(d => d !== day) : [...currentWorkDays, day];
                                  setLocalUserChange(u.id, "work_days", updated);
                                }}
                                style={{
                                  padding: "4px 8px", borderRadius: "12px", fontSize: 11, fontWeight: 600, cursor: "pointer", border: "1px solid",
                                  background: isActive ? "var(--primary)" : "transparent",
                                  color: isActive ? "#fff" : "var(--text-secondary)",
                                  borderColor: isActive ? "var(--primary)" : "var(--border-color)"
                                }}
                              >
                                {day}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 6, fontWeight: 500 }}>{t("Scheduled Visit Sessions:")}</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
                        {currentVisitingSchedules.map((sess, idx) => (
                          <div key={idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", borderRadius: "var(--radius-md)", background: "rgba(217, 121, 91, 0.08)", border: "1px solid rgba(217, 121, 91, 0.2)" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ fontSize: 13, fontWeight: 600, color: "#D9795B" }}>
                                {new Date(sess.date).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}
                              </span>
                              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                                {sess.shift_start} - {sess.shift_end}
                              </span>
                            </div>
                            <button 
                              onClick={() => {
                                const newArr = [...currentVisitingSchedules];
                                newArr.splice(idx, 1);
                                setLocalUserChange(u.id, "visiting_schedules", newArr);
                              }}
                              style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}
                            >
                              <X className="h-5 w-5 inline-block" />
                            </button>
                          </div>
                        ))}
                        {currentVisitingSchedules.length === 0 && (
                          <div style={{ fontSize: 12, color: "var(--text-muted)", fontStyle: "italic" }}>{t("No sessions scheduled.")}</div>
                        )}
                      </div>
                      
                      {/* Add new session row */}
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: "var(--bg-card)", padding: 12, borderRadius: "var(--radius-md)", border: "1px dashed var(--border-color)" }}>
                        <input 
                          type="date" 
                          id={`vs-date-${u.id}`}
                          style={{ padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", fontSize: 12, outline: "none" }}
                        />
                        <input 
                          type="time" 
                          id={`vs-start-${u.id}`}
                          defaultValue="09:00"
                          style={{ padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", fontSize: 12, outline: "none" }}
                        />
                        <span style={{ color: "var(--text-muted)", fontSize: 12 }}>{t("to")}</span>
                        <input 
                          type="time" 
                          id={`vs-end-${u.id}`}
                          defaultValue="17:00"
                          style={{ padding: "4px 8px", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", fontSize: 12, outline: "none" }}
                        />
                        <button 
                          onClick={() => {
                            const d = document.getElementById(`vs-date-${u.id}`).value;
                            const s = document.getElementById(`vs-start-${u.id}`).value;
                            const e = document.getElementById(`vs-end-${u.id}`).value;
                            if (d && s && e) {
                              if (!currentVisitingSchedules.find(sess => sess.date === d)) {
                                setLocalUserChange(u.id, "visiting_schedules", [...currentVisitingSchedules, { date: d, shift_start: s, shift_end: e }]);
                              }
                            }
                          }}
                          style={{ padding: "4px 10px", background: "rgba(217, 121, 91, 0.12)", color: "#D9795B", border: "1px solid rgba(217, 121, 91, 0.25)", borderRadius: "var(--radius-sm)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                        >
                          {t("+ Add Session")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </ModalOverlay>
      )}

      {activeLog && (
        <ModalOverlay onClose={() => setActiveLog(null)}>
          <div style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 20, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>{t("Edit Attendance Log")}</h2>
            <p style={{ color: "var(--text-muted)", fontSize: 14, marginTop: 4 }}>{activeLog.first_name} {activeLog.last_name} {t("on")} {activeLog.date}</p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>{t("Clock In Time")}</label>
              <input 
                type="datetime-local" 
                value={editInTime} 
                onChange={e => setEditInTime(e.target.value)}
                style={{ width: "100%", padding: "10px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", outline: "none" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>{t("Clock Out Time (Optional)")}</label>
              <input 
                type="datetime-local" 
                value={editOutTime} 
                onChange={e => setEditOutTime(e.target.value)}
                style={{ width: "100%", padding: "10px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", outline: "none" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>{t("Reason for Override *")}</label>
              <textarea 
                value={editReason}
                onChange={e => setEditReason(e.target.value)}
                placeholder={t("Manager note / reason...")}
                required
                style={{ width: "100%", padding: "10px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", outline: "none", minHeight: 80, resize: "vertical" }}
              />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 24 }}>
            <button onClick={() => { setActiveLog(null); setEditReason(""); }} style={{ padding: "8px 16px", borderRadius: "var(--radius-md)", border: "none", background: "var(--bg-surface)", color: "var(--text-main)", fontWeight: 600, cursor: "pointer" }}>{t("Cancel")}</button>
            <button onClick={handleEditLogSave} style={{ padding: "8px 16px", borderRadius: "var(--radius-md)", border: "none", background: "var(--primary)", color: "#fff", fontWeight: 600, cursor: "pointer" }}>{t("Save Changes")}</button>
          </div>
        </ModalOverlay>
      )}

    </AppLayout>
  );
}
