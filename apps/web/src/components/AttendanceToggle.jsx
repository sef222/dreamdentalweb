"use client";
import { useState, useEffect } from "react";
import { useLanguage } from "@/utils/useLanguage";
import { Card } from "@/components/ui";
import { toast } from "sonner";

export default function AttendanceToggle({ user }) {
  const { t, isRTL } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [activeSession, setActiveSession] = useState(null);
  const [elapsedTime, setElapsedTime] = useState(0);

  const shiftSeconds = (user?.shift_start && user?.shift_end) 
    ? (() => {
        const [h1, m1] = user.shift_start.split(':').map(Number);
        const [h2, m2] = user.shift_end.split(':').map(Number);
        let s1 = h1 * 3600 + m1 * 60;
        let s2 = h2 * 3600 + m2 * 60;
        if (s2 < s1) s2 += 24 * 3600;
        return s2 - s1;
      })()
    : 0;

  const isVisiting = user?.employment_type === "VISITING_SPECIALIST";
  const activeColor = isVisiting ? "var(--accent)" : "var(--success)";
  const isOvertime = shiftSeconds > 0 && elapsedTime > shiftSeconds;
  const timerColor = isOvertime ? "var(--warning, #F59E0B)" : activeColor;

  const actionTextIn = isVisiting ? t("startVisitingSession") : t("clockIn");
  const actionTextOut = isVisiting ? t("endVisitingSession") : t("clockOut");
  const idleColor = "var(--primary)";
  const dangerColor = "var(--danger)";

  useEffect(() => {
    let cancelled = false;
    const fetchStatus = async () => {
      try {
        const token = sessionStorage.getItem("dental_token");
        const res = await fetch("/api/attendance/status", {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data.isActive && data.log) {
          setActiveSession(data.log);
        }
      } catch (err) {
        console.error("Failed to fetch attendance status", err);
      }
    };
    fetchStatus();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let timer;
    if (activeSession?.clock_in_time) {
      const startTime = new Date(activeSession.clock_in_time).getTime();
      timer = setInterval(() => {
        setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);
    } else {
      setElapsedTime(0);
    }
    return () => clearInterval(timer);
  }, [activeSession]);

  const handleToggle = async () => {
    setLoading(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const endpoint = activeSession ? "/api/attendance/clock-out" : "/api/attendance/clock-in";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (activeSession) {
          // clocked out
          setActiveSession(null);
        } else {
          // clocked in
          setActiveSession(data.log);
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.error ? t(errData.error) : t("Failed to update attendance status."));
      }
    } catch (err) {
      console.error("Attendance action failed", err);
      toast.error(t("Network error. Failed to update attendance status."));
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  if (!user) return null;

  return (
    <>
      {/* Desktop View */}
      <div className="hidden md:flex items-center gap-3">
        {activeSession && (
          <div style={{ 
            display: "flex", 
            alignItems: "center", 
            gap: 6,
            backgroundColor: "var(--bg-surface)",
            padding: "4px 12px",
            borderRadius: "var(--radius-full)",
            border: "1px solid var(--border-color)",
            color: timerColor,
            fontWeight: 600,
            fontFamily: "monospace",
            fontSize: 13
          }}>
            <span style={{ 
              width: 6, height: 6, borderRadius: "50%", 
              backgroundColor: timerColor, 
              boxShadow: `0 0 6px ${timerColor}`
            }} className="animate-pulse"></span>
            {formatTime(elapsedTime)}
            {shiftSeconds > 0 && <span style={{ opacity: 0.6 }}> / {formatTime(shiftSeconds)}</span>}
          </div>
        )}
        
        <button
          onClick={handleToggle}
          disabled={loading}
          style={{
            background: activeSession ? dangerColor : idleColor,
            color: "#fff",
            border: "none",
            padding: "6px 16px",
            borderRadius: "var(--radius-md)",
            fontSize: 13,
            fontWeight: 600,
            cursor: loading ? "not-allowed" : "pointer",
            opacity: loading ? 0.7 : 1,
            transition: "all 0.2s",
            boxShadow: "var(--shadow-sm)"
          }}
        >
          {activeSession ? actionTextOut : actionTextIn}
        </button>
      </div>

      {/* Mobile Floating Action Pill */}
      <div className="md:hidden flex items-center justify-center fixed bottom-6 left-0 right-0 z-[1000]" style={{ pointerEvents: "none" }}>
        <button
          onClick={handleToggle}
          disabled={loading}
          style={{
            pointerEvents: "auto",
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: activeSession ? dangerColor : idleColor,
            color: "#fff",
            border: "none",
            padding: "10px 20px",
            borderRadius: "999px", // Fully rounded pill
            fontSize: 15,
            fontWeight: 700,
            cursor: loading ? "not-allowed" : "pointer",
            opacity: loading ? 0.7 : 1,
            transition: "all 0.2s",
            boxShadow: "0 10px 25px -5px rgba(0,0,0,0.5), 0 8px 10px -6px rgba(0,0,0,0.3)"
          }}
        >
          {activeSession && (
            <span style={{ 
              width: 8, height: 8, borderRadius: "50%", 
              backgroundColor: "#fff", 
              boxShadow: `0 0 8px #fff`
            }} className="animate-pulse"></span>
          )}
          {activeSession ? `${actionTextOut} • ${formatTime(elapsedTime)}${shiftSeconds > 0 ? ` / ${formatTime(shiftSeconds)}` : ''}` : actionTextIn}
        </button>
      </div>
    </>
  );
}
