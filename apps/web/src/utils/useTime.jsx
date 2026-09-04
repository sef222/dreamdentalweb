"use client";
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { useLanguage } from "./useLanguage";
import {
  DEFAULT_CLINIC_TIMEZONE,
  isValidTimezone,
  formatDate as formatWithTz,
  formatTime as formatTimeWithTz,
  formatDateTime as formatDateTimeWithTz,
  getTodayDate as getTodayWithTz,
  getHourInTimezone,
  isToday as isTodayWithTz,
  isSameDay as isSameDayWithTz,
  formatRelativeTime,
  getTimezoneFriendlyLabel,
} from "./time";

const TimeContext = createContext(null);

export function TimeProvider({ children }) {
  const [timezone, setTimezoneState] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("dental_clinic_timezone");
      if (stored && isValidTimezone(stored)) return stored;
    }
    return DEFAULT_CLINIC_TIMEZONE;
  });

  const [currentTime, setCurrentTime] = useState(() => new Date());
  const { language } = useLanguage();
  const locale = language === "ar" ? "ar-EG" : "en-US";

  // Fetch timezone from /api/system/time or /api/settings on mount
  useEffect(() => {
    let isMounted = true;
    async function syncTime() {
      try {
        const res = await fetch("/api/system/time");
        if (res.ok) {
          const data = await res.json();
          if (data.timezone && isValidTimezone(data.timezone) && isMounted) {
            setTimezoneState(data.timezone);
            if (typeof window !== "undefined") {
              localStorage.setItem("dental_clinic_timezone", data.timezone);
            }
          }
        }
      } catch (err) {
        // Offline or fetch failed — keep using cached or default
      }
    }
    syncTime();
    return () => { isMounted = false; };
  }, []);

  // Minute tick for todayDate/currentHour refresh without 1-second re-render churn
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const setTimezone = useCallback((newTz) => {
    if (!isValidTimezone(newTz)) return false;
    const cleanTz = newTz.trim();
    setTimezoneState(cleanTz);
    if (typeof window !== "undefined") {
      localStorage.setItem("dental_clinic_timezone", cleanTz);
    }
    return true;
  }, []);

  const todayDate = useMemo(() => getTodayWithTz(timezone), [timezone, currentTime]);
  const currentHour = useMemo(() => getHourInTimezone(currentTime, timezone), [currentTime, timezone]);

  const formatDate = useCallback(
    (dateInput, options = {}) => formatWithTz(dateInput, timezone, locale, options),
    [timezone, locale]
  );

  const formatTime = useCallback(
    (dateInput, options = {}) => formatTimeWithTz(dateInput, timezone, locale, options),
    [timezone, locale]
  );

  const formatDateTime = useCallback(
    (dateInput, options = {}) => formatDateTimeWithTz(dateInput, timezone, locale, options),
    [timezone, locale]
  );

  const isToday = useCallback(
    (dateInput) => isTodayWithTz(dateInput, timezone),
    [timezone]
  );

  const isSameDay = useCallback(
    (date1, date2) => isSameDayWithTz(date1, date2, timezone),
    [timezone]
  );

  const friendlyLabel = useMemo(
    () => getTimezoneFriendlyLabel(timezone, locale),
    [timezone, locale]
  );

  const value = useMemo(
    () => ({
      timezone,
      setTimezone,
      currentTime,
      now: () => new Date(),
      todayDate,
      currentHour,
      locale,
      formatDate,
      formatTime,
      formatDateTime,
      formatRelativeTime: (d) => formatRelativeTime(d, locale),
      isToday,
      isSameDay,
      friendlyLabel,
    }),
    [
      timezone,
      setTimezone,
      currentTime,
      todayDate,
      currentHour,
      locale,
      formatDate,
      formatTime,
      formatDateTime,
      isToday,
      isSameDay,
      friendlyLabel,
    ]
  );

  return <TimeContext.Provider value={value}>{children}</TimeContext.Provider>;
}

/**
 * Hook for components that require an active ticking clock without forcing global re-renders.
 */
export function useLiveClock(intervalMs = 1000) {
  const [tick, setTick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setTick(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return tick;
}

export function useTime() {
  const context = useContext(TimeContext);
  if (!context) {
    // Fallback if rendered outside provider
    return {
      timezone: DEFAULT_CLINIC_TIMEZONE,
      setTimezone: () => {},
      currentTime: new Date(),
      todayDate: getTodayWithTz(DEFAULT_CLINIC_TIMEZONE),
      currentHour: getHourInTimezone(new Date(), DEFAULT_CLINIC_TIMEZONE),
      locale: "en-US",
      formatDate: (d, opts) => formatWithTz(d, DEFAULT_CLINIC_TIMEZONE, "en-US", opts),
      formatTime: (d, opts) => formatTimeWithTz(d, DEFAULT_CLINIC_TIMEZONE, "en-US", opts),
      formatDateTime: (d, opts) => formatDateTimeWithTz(d, DEFAULT_CLINIC_TIMEZONE, "en-US", opts),
      formatRelativeTime: (d) => formatRelativeTime(d, "en-US"),
      isToday: (d) => isTodayWithTz(d, DEFAULT_CLINIC_TIMEZONE),
      isSameDay: (d1, d2) => isSameDayWithTz(d1, d2, DEFAULT_CLINIC_TIMEZONE),
      friendlyLabel: getTimezoneFriendlyLabel(DEFAULT_CLINIC_TIMEZONE, "en-US"),
    };
  }
  return context;
}
