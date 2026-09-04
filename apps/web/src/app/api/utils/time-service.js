import sql from "./sql.js";

export const DEFAULT_CLINIC_TIMEZONE = "Africa/Cairo";

let cachedTimezone = null;
let lastFetchTime = 0;
const CACHE_TTL_MS = 60 * 1000; // 1 minute in-memory cache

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
 * Invalidate or manually update the in-memory clinic timezone cache.
 */
export function setCachedClinicTimezone(tz) {
  if (isValidTimezone(tz)) {
    cachedTimezone = tz.trim();
    lastFetchTime = Date.now();
  } else {
    cachedTimezone = null;
    lastFetchTime = 0;
  }
}

/**
 * Asynchronously retrieves the clinic timezone from dental_clinic_settings table.
 * Falls back to DEFAULT_CLINIC_TIMEZONE (Africa/Cairo) if missing or database is offline.
 */
export async function getClinicTimezone() {
  const now = Date.now();
  if (cachedTimezone && now - lastFetchTime < CACHE_TTL_MS) {
    return cachedTimezone;
  }

  try {
    const rows = await sql`
      SELECT value FROM dental_clinic_settings 
      WHERE key = 'timezone' 
      LIMIT 1
    `;
    if (rows && rows.length > 0 && isValidTimezone(rows[0].value)) {
      cachedTimezone = rows[0].value.trim();
      lastFetchTime = now;
      return cachedTimezone;
    }
  } catch (err) {
    console.warn("[TimeService] Could not fetch clinic timezone from DB:", err.message);
  }

  cachedTimezone = DEFAULT_CLINIC_TIMEZONE;
  lastFetchTime = now;
  return cachedTimezone;
}

/**
 * Synchronous helper: returns current cached timezone or default.
 */
export function getCachedClinicTimezone() {
  return cachedTimezone || DEFAULT_CLINIC_TIMEZONE;
}

/**
 * Returns the current date formatted as "YYYY-MM-DD" in the specified timezone.
 */
export function getTodayDate(timezone = DEFAULT_CLINIC_TIMEZONE) {
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

/**
 * Returns full time context for a date (or now) in the specified timezone.
 */
export function getTimeContext(dateInput = new Date(), timezone = DEFAULT_CLINIC_TIMEZONE) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
    timeZoneName: "shortOffset",
  }).formatToParts(date);

  const map = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }

  let hour = parseInt(map.hour || "0", 10);
  if (hour === 24) hour = 0;
  const minute = parseInt(map.minute || "0", 10);
  const second = parseInt(map.second || "0", 10);
  const year = parseInt(map.year || "1970", 10);
  const month = parseInt(map.month || "1", 10);
  const day = parseInt(map.day || "1", 10);

  const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const timeStr = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}`;
  const timeZoneName = map.timeZoneName || "UTC";

  return {
    timezone: tz,
    utcTime: date.toISOString(),
    localDate: dateStr,
    localTime: timeStr,
    year,
    month,
    day,
    hour,
    minute,
    second,
    offsetString: timeZoneName,
    minutesFromMidnight: hour * 60 + minute,
  };
}

/**
 * Calculates start and end of a specific day (YYYY-MM-DD) in the clinic timezone
 * and returns UTC ISO strings for database range queries.
 */
export function getDayRange(dateStr, timezone = DEFAULT_CLINIC_TIMEZONE) {
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid date string: ${dateStr}. Expected YYYY-MM-DD.`);
  }

  let startUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  for (let i = -14; i <= 14; i++) {
    const test = new Date(Date.UTC(y, m - 1, d, -i, 0, 0));
    const testCtx = getTimeContext(test, tz);
    if (testCtx.year === y && testCtx.month === m && testCtx.day === d && testCtx.hour === 0 && testCtx.minute === 0) {
      startUtc = test;
      break;
    }
  }

  const nextDay = new Date(startUtc.getTime() + 24 * 60 * 60 * 1000);
  const endUtc = new Date(nextDay.getTime() - 1);

  return {
    start: startUtc.toISOString(),
    end: endUtc.toISOString(),
    nextDayStart: nextDay.toISOString(),
  };
}

/**
 * Calculates start and end of a month (1-12) in the clinic timezone
 * and returns UTC ISO strings for database range queries.
 */
export function getMonthRange(year, month, timezone = DEFAULT_CLINIC_TIMEZONE) {
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_CLINIC_TIMEZONE;
  const y = Number(year);
  const m = Number(month);

  const startMonthStr = `${y}-${String(m).padStart(2, "0")}-01`;
  const nextMonthYear = m === 12 ? y + 1 : y;
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextMonthStr = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-01`;

  const startRange = getDayRange(startMonthStr, tz);
  const nextRange = getDayRange(nextMonthStr, tz);

  return {
    start: startRange.start,
    end: nextRange.start, // non-inclusive upper bound
  };
}

/**
 * Calculates minutes from midnight for a scheduled date in the clinic timezone.
 */
export function getAppointmentTimeMinutes(scheduledDateInput, clinicTimezone = DEFAULT_CLINIC_TIMEZONE) {
  if (!scheduledDateInput) return null;
  const d =
    typeof scheduledDateInput === "string" || typeof scheduledDateInput === "number"
      ? new Date(scheduledDateInput)
      : scheduledDateInput;
  if (isNaN(d.getTime())) return null;

  try {
    const ctx = getTimeContext(d, clinicTimezone);
    return ctx.minutesFromMidnight;
  } catch (e) {
    return d.getHours() * 60 + d.getMinutes();
  }
}

/**
 * Converts a local datetime string (e.g. "2026-08-17T14:30") from the clinic timezone
 * into an absolute UTC ISO string (e.g. "2026-08-17T11:30:00.000Z") without host clock skew.
 */
export function localDatetimeToUtcIso(localDatetimeStr, timezone = DEFAULT_CLINIC_TIMEZONE) {
  if (!localDatetimeStr) return null;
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

  let guess = Date.UTC(year, month - 1, day, hour, minute, second);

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
 * representing the wall-clock local time in the clinic timezone.
 */
export function utcToLocalDatetimeInput(utcDateInput, timezone = DEFAULT_CLINIC_TIMEZONE) {
  const d = utcDateInput instanceof Date ? utcDateInput : new Date(utcDateInput);
  if (!d || isNaN(d.getTime())) return "";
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
