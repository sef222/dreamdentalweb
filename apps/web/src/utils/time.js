/**
 * Pure timezone and date formatting utilities for Dream Dental.
 * Uses the clinic's configured IANA timezone as the single source of truth.
 */

export const DEFAULT_CLINIC_TIMEZONE = "Africa/Cairo";

export const COMMON_TIMEZONES = [
  { id: "Africa/Cairo", city: "Cairo", country: "Egypt", region: "Middle East & Africa" },
  { id: "Asia/Riyadh", city: "Riyadh", country: "Saudi Arabia", region: "Middle East & Africa" },
  { id: "Asia/Dubai", city: "Dubai", country: "United Arab Emirates", region: "Middle East & Africa" },
  { id: "Asia/Kuwait", city: "Kuwait City", country: "Kuwait", region: "Middle East & Africa" },
  { id: "Asia/Amman", city: "Amman", country: "Jordan", region: "Middle East & Africa" },
  { id: "Asia/Beirut", city: "Beirut", country: "Lebanon", region: "Middle East & Africa" },
  { id: "Africa/Tripoli", city: "Tripoli", country: "Libya", region: "Middle East & Africa" },
  { id: "Africa/Tunis", city: "Tunis", country: "Tunisia", region: "Middle East & Africa" },
  { id: "Africa/Algiers", city: "Algiers", country: "Algeria", region: "Middle East & Africa" },
  { id: "Africa/Casablanca", city: "Casablanca", country: "Morocco", region: "Middle East & Africa" },
  { id: "Asia/Baghdad", city: "Baghdad", country: "Iraq", region: "Middle East & Africa" },
  { id: "Asia/Qatar", city: "Doha", country: "Qatar", region: "Middle East & Africa" },
  { id: "Asia/Muscat", city: "Muscat", country: "Oman", region: "Middle East & Africa" },
  { id: "Asia/Bahrain", city: "Manama", country: "Bahrain", region: "Middle East & Africa" },
  { id: "Europe/London", city: "London", country: "United Kingdom", region: "Europe" },
  { id: "Europe/Paris", city: "Paris", country: "France", region: "Europe" },
  { id: "Europe/Berlin", city: "Berlin", country: "Germany", region: "Europe" },
  { id: "Europe/Rome", city: "Rome", country: "Italy", region: "Europe" },
  { id: "Europe/Madrid", city: "Madrid", country: "Spain", region: "Europe" },
  { id: "Europe/Athens", city: "Athens", country: "Greece", region: "Europe" },
  { id: "Europe/Istanbul", city: "Istanbul", country: "Turkey", region: "Europe" },
  { id: "America/New_York", city: "New York", country: "United States (Eastern)", region: "Americas" },
  { id: "America/Chicago", city: "Chicago", country: "United States (Central)", region: "Americas" },
  { id: "America/Denver", city: "Denver", country: "United States (Mountain)", region: "Americas" },
  { id: "America/Los_Angeles", city: "Los Angeles", country: "United States (Pacific)", region: "Americas" },
  { id: "America/Toronto", city: "Toronto", country: "Canada (Eastern)", region: "Americas" },
  { id: "America/Sao_Paulo", city: "São Paulo", country: "Brazil", region: "Americas" },
  { id: "Asia/Singapore", city: "Singapore", country: "Singapore", region: "Asia Pacific" },
  { id: "Asia/Tokyo", city: "Tokyo", country: "Japan", region: "Asia Pacific" },
  { id: "Australia/Sydney", city: "Sydney", country: "Australia", region: "Asia Pacific" },
  { id: "UTC", city: "UTC", country: "Coordinated Universal Time", region: "Global" },
];

/**
 * Validates whether a given string is a valid IANA timezone identifier.
 */
export function isValidTimezone(tz) {
  if (!tz || typeof tz !== "string") return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get dynamic formatted offset label for a timezone (e.g. "Cairo — UTC+02:00" or "London — UTC+01:00").
 */
export function getTimezoneFriendlyLabel(ianaId, locale = "en-US") {
  if (!isValidTimezone(ianaId)) return ianaId || DEFAULT_CLINIC_TIMEZONE;
  const match = COMMON_TIMEZONES.find((t) => t.id === ianaId);
  const cityName = match ? match.city : ianaId.split("/").pop().replace(/_/g, " ");

  try {
    const parts = new Intl.DateTimeFormat(locale, {
      timeZone: ianaId,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date());
    const offsetPart = parts.find((p) => p.type === "timeZoneName");
    const offset = offsetPart ? offsetPart.value : "UTC";
    return `${cityName} — ${offset} (${ianaId})`;
  } catch {
    return `${cityName} (${ianaId})`;
  }
}

/**
 * Parses date input into a valid Date object.
 */
export function parseDate(input) {
  if (!input) return null;
  if (input instanceof Date) return isNaN(input.getTime()) ? null : input;
  const d = new Date(input);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Format a date in the specified clinic timezone.
 */
export function formatDate(dateInput, timezone = DEFAULT_CLINIC_TIMEZONE, locale = "en-US", options = {}) {
  const d = parseDate(dateInput);
  if (!d) return "—";
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  const defaultOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
  };
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: tz,
      ...defaultOptions,
      ...options,
    }).format(d);
  } catch (e) {
    return d.toLocaleDateString(locale);
  }
}

/**
 * Format a time in the specified clinic timezone.
 */
export function formatTime(dateInput, timezone = DEFAULT_CLINIC_TIMEZONE, locale = "en-US", options = {}) {
  const d = parseDate(dateInput);
  if (!d) return "—";
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  const defaultOptions = {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: tz,
      ...defaultOptions,
      ...options,
    }).format(d);
  } catch (e) {
    return d.toLocaleTimeString(locale);
  }
}

/**
 * Format date and time together in the specified clinic timezone.
 */
export function formatDateTime(dateInput, timezone = DEFAULT_CLINIC_TIMEZONE, locale = "en-US", options = {}) {
  const d = parseDate(dateInput);
  if (!d) return "—";
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  const defaultOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: tz,
      ...defaultOptions,
      ...options,
    }).format(d);
  } catch (e) {
    return d.toLocaleString(locale);
  }
}

/**
 * Returns today's date formatted as "YYYY-MM-DD" in the clinic timezone.
 */
export function getTodayDate(timezone = DEFAULT_CLINIC_TIMEZONE) {
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    return `${year}-${month}-${day}`;
  } catch {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
}

/**
 * Gets the current hour (0-23) in the specified clinic timezone.
 */
export function getHourInTimezone(dateInput = new Date(), timezone = DEFAULT_CLINIC_TIMEZONE) {
  const d = parseDate(dateInput) || new Date();
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      hour12: false,
    }).formatToParts(d);
    let hour = parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10);
    if (hour === 24) hour = 0;
    return hour;
  } catch {
    return d.getHours();
  }
}

/**
 * Checks if a given date string or Date matches "today" in the clinic timezone.
 */
export function isToday(dateInput, timezone = DEFAULT_CLINIC_TIMEZONE) {
  const d = parseDate(dateInput);
  if (!d) return false;
  const todayStr = getTodayDate(timezone);
  const targetDateStr = formatDate(d, timezone, "en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
  return todayStr === targetDateStr;
}

/**
 * Checks if two dates are on the same calendar day in the clinic timezone.
 */
export function isSameDay(date1, date2, timezone = DEFAULT_CLINIC_TIMEZONE) {
  const d1 = parseDate(date1);
  const d2 = parseDate(date2);
  if (!d1 || !d2) return false;
  const str1 = formatDate(d1, timezone, "en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
  const str2 = formatDate(d2, timezone, "en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
  return str1 === str2;
}

/**
 * Formats relative time (e.g. "5 minutes ago", "2 hours ago", "Yesterday") in a human-friendly way.
 */
export function formatRelativeTime(dateInput, locale = "en-US") {
  const d = parseDate(dateInput);
  if (!d) return "—";
  const now = Date.now();
  const diffMs = now - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const isArabic = locale.startsWith("ar");

  if (diffSec < 60) return isArabic ? "الآن" : "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isArabic ? `منذ ${diffMin} دقيقة` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isArabic ? `منذ ${diffHr} ساعة` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return isArabic ? "أمس" : "Yesterday";
  if (diffDays < 7) return isArabic ? `منذ ${diffDays} أيام` : `${diffDays}d ago`;
  return formatDate(d, DEFAULT_CLINIC_TIMEZONE, locale);
}

/**
 * Converts a local datetime-local string (e.g. "2026-08-17T14:30") from the clinic timezone
 * into an absolute UTC ISO string (e.g. "2026-08-17T11:30:00.000Z") without browser timezone skew.
 */
export function localDatetimeToUtcIso(localDatetimeStr, timezone = DEFAULT_CLINIC_TIMEZONE) {
  if (!localDatetimeStr) return null;
  // If already an ISO string with Z or offset, return standardized ISO
  if (typeof localDatetimeStr === "string" && (localDatetimeStr.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(localDatetimeStr))) {
    const parsed = new Date(localDatetimeStr);
    return isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  const match = String(localDatetimeStr).match(/^(\d{4})-(\d{2})-(\d{2})(?:T|\s+)(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) {
    const parsed = new Date(localDatetimeStr);
    return isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  const [, yStr, mStr, dStr, hrStr, minStr, secStr] = match;
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);
  const hour = parseInt(hrStr, 10);
  const minute = parseInt(minStr, 10);
  const second = secStr ? parseInt(secStr, 10) : 0;

  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;

  // Initial estimate assuming UTC
  let guess = Date.UTC(year, month - 1, day, hour, minute, second);

  // Refine guess by matching exact parts in target timezone
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(guess));

    let gYear = parseInt(parts.find((p) => p.type === "year")?.value || "0", 10);
    let gMonth = parseInt(parts.find((p) => p.type === "month")?.value || "0", 10);
    let gDay = parseInt(parts.find((p) => p.type === "day")?.value || "0", 10);
    let gHour = parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10);
    if (gHour === 24) gHour = 0;
    let gMinute = parseInt(parts.find((p) => p.type === "minute")?.value || "0", 10);
    let gSecond = parseInt(parts.find((p) => p.type === "second")?.value || "0", 10);

    const actualLocalAsUtc = Date.UTC(gYear, gMonth - 1, gDay, gHour, gMinute, gSecond);
    const targetLocalAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    const diff = targetLocalAsUtc - actualLocalAsUtc;

    if (diff === 0) break;
    guess += diff;
  }

  return new Date(guess).toISOString();
}

/**
 * Converts an absolute UTC timestamp into a "YYYY-MM-DDTHH:mm" string
 * representing the wall-clock local time in the specified clinic timezone (suitable for <input type="datetime-local">).
 */
export function utcToLocalDatetimeInput(utcDateInput, timezone = DEFAULT_CLINIC_TIMEZONE) {
  const d = parseDate(utcDateInput);
  if (!d) return "";
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(d);

    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    let hour = parts.find((p) => p.type === "hour")?.value || "00";
    if (hour === "24") hour = "00";
    const minute = parts.find((p) => p.type === "minute")?.value || "00";

    return `${year}-${month}-${day}T${hour}:${minute}`;
  } catch {
    return d.toISOString().slice(0, 16);
  }
}
