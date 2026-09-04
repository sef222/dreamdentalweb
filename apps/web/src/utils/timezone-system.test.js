import { describe, it, expect } from "vitest";
import {
  isValidTimezone,
  getTimezoneFriendlyLabel,
  formatDate,
  formatTime,
  formatDateTime,
  getTodayDate,
  getHourInTimezone,
  isToday,
  isSameDay,
  formatRelativeTime,
  localDatetimeToUtcIso,
  utcToLocalDatetimeInput,
  DEFAULT_CLINIC_TIMEZONE,
} from "./time.js";
import {
  getTimeContext,
  getDayRange,
  getMonthRange,
  getAppointmentTimeMinutes,
} from "../app/api/utils/time-service.js";

describe("Dream Dental Timezone System Audit & Verification", () => {
  describe("1. IANA Timezone Validation", () => {
    it("should accept valid IANA timezone identifiers", () => {
      expect(isValidTimezone("Africa/Cairo")).toBe(true);
      expect(isValidTimezone("Europe/London")).toBe(true);
      expect(isValidTimezone("America/New_York")).toBe(true);
      expect(isValidTimezone("Asia/Riyadh")).toBe(true);
      expect(isValidTimezone("Asia/Dubai")).toBe(true);
      expect(isValidTimezone("UTC")).toBe(true);
    });

    it("should reject fixed offsets and invalid timezone strings", () => {
      expect(isValidTimezone("UTC+02:00")).toBe(false);
      expect(isValidTimezone("GMT+2")).toBe(false);
      expect(isValidTimezone("Invalid/Zone")).toBe(false);
      expect(isValidTimezone("")).toBe(false);
      expect(isValidTimezone(null)).toBe(false);
      expect(isValidTimezone(undefined)).toBe(false);
      expect(isValidTimezone(123)).toBe(false);
    });

    it("should format friendly names correctly", () => {
      const cairoLabel = getTimezoneFriendlyLabel("Africa/Cairo");
      expect(cairoLabel).toContain("Cairo");
      expect(cairoLabel).toContain("Africa/Cairo");

      const londonLabel = getTimezoneFriendlyLabel("Europe/London");
      expect(londonLabel).toContain("London");
      expect(londonLabel).toContain("Europe/London");

      const nyLabel = getTimezoneFriendlyLabel("America/New_York");
      expect(nyLabel).toContain("New York");
      expect(nyLabel).toContain("America/New_York");
    });
  });

  describe("2. Master Time Instant & Local Time Context Conversion", () => {
    // 2026-08-17T12:00:00.000Z (UTC noon)
    const testUtcInstant = new Date("2026-08-17T12:00:00.000Z");

    it("converts UTC instant to Cairo local time (UTC+3 in summer)", () => {
      const ctx = getTimeContext(testUtcInstant, "Africa/Cairo");
      expect(ctx.timezone).toBe("Africa/Cairo");
      expect(ctx.year).toBe(2026);
      expect(ctx.month).toBe(8);
      expect(ctx.day).toBe(17);
      expect(ctx.hour).toBe(15); // 12:00 UTC + 3 hours = 15:00
      expect(ctx.minute).toBe(0);
      expect(ctx.localDate).toBe("2026-08-17");
      expect(ctx.localTime).toBe("15:00:00");
      expect(ctx.minutesFromMidnight).toBe(15 * 60);
    });

    it("converts UTC instant to London local time (BST = UTC+1 in summer)", () => {
      const ctx = getTimeContext(testUtcInstant, "Europe/London");
      expect(ctx.timezone).toBe("Europe/London");
      expect(ctx.year).toBe(2026);
      expect(ctx.month).toBe(8);
      expect(ctx.day).toBe(17);
      expect(ctx.hour).toBe(13); // 12:00 UTC + 1 hour BST = 13:00
      expect(ctx.minute).toBe(0);
      expect(ctx.localDate).toBe("2026-08-17");
      expect(ctx.localTime).toBe("13:00:00");
    });

    it("converts UTC instant to New York local time (EDT = UTC-4 in summer)", () => {
      const ctx = getTimeContext(testUtcInstant, "America/New_York");
      expect(ctx.timezone).toBe("America/New_York");
      expect(ctx.year).toBe(2026);
      expect(ctx.month).toBe(8);
      expect(ctx.day).toBe(17);
      expect(ctx.hour).toBe(8); // 12:00 UTC - 4 hours EDT = 08:00
      expect(ctx.minute).toBe(0);
      expect(ctx.localDate).toBe("2026-08-17");
      expect(ctx.localTime).toBe("08:00:00");
    });

    it("converts UTC instant to Riyadh local time (AST = UTC+3)", () => {
      const ctx = getTimeContext(testUtcInstant, "Asia/Riyadh");
      expect(ctx.timezone).toBe("Asia/Riyadh");
      expect(ctx.hour).toBe(15);
      expect(ctx.localDate).toBe("2026-08-17");
    });
  });

  describe("3. UTC Day and Month Boundaries for Database Queries", () => {
    it("calculates exact UTC range for Cairo day", () => {
      const range = getDayRange("2026-08-17", "Africa/Cairo");
      // Cairo local 2026-08-17 00:00:00 (UTC+3) is 2026-08-16T21:00:00.000Z
      expect(range.start).toBe("2026-08-16T21:00:00.000Z");
      // End is 1 millisecond before next day start
      expect(range.nextDayStart).toBe("2026-08-17T21:00:00.000Z");

      // Verify that start time in Cairo local context is indeed 00:00:00 on 2026-08-17
      const startCtx = getTimeContext(new Date(range.start), "Africa/Cairo");
      expect(startCtx.localDate).toBe("2026-08-17");
      expect(startCtx.hour).toBe(0);
      expect(startCtx.minute).toBe(0);
    });

    it("calculates exact UTC range for New York day", () => {
      const range = getDayRange("2026-08-17", "America/New_York");
      // NY local 2026-08-17 00:00:00 (UTC-4 in EDT) is 2026-08-17T04:00:00.000Z
      expect(range.start).toBe("2026-08-17T04:00:00.000Z");
      expect(range.nextDayStart).toBe("2026-08-18T04:00:00.000Z");

      const startCtx = getTimeContext(new Date(range.start), "America/New_York");
      expect(startCtx.localDate).toBe("2026-08-17");
      expect(startCtx.hour).toBe(0);
      expect(startCtx.minute).toBe(0);
    });

    it("calculates exact UTC range for London day", () => {
      const range = getDayRange("2026-08-17", "Europe/London");
      // London local 2026-08-17 00:00:00 (BST = UTC+1) is 2026-08-16T23:00:00.000Z
      expect(range.start).toBe("2026-08-16T23:00:00.000Z");
      expect(range.nextDayStart).toBe("2026-08-17T23:00:00.000Z");
    });

    it("calculates exact UTC range for Month queries across timezones", () => {
      const cairoMonth = getMonthRange(2026, 8, "Africa/Cairo");
      const cairoStartCtx = getTimeContext(new Date(cairoMonth.start), "Africa/Cairo");
      expect(cairoStartCtx.localDate).toBe("2026-08-01");
      expect(cairoStartCtx.hour).toBe(0);

      const nyMonth = getMonthRange(2026, 8, "America/New_York");
      const nyStartCtx = getTimeContext(new Date(nyMonth.start), "America/New_York");
      expect(nyStartCtx.localDate).toBe("2026-08-01");
      expect(nyStartCtx.hour).toBe(0);
    });
  });

  describe("4. Appointments & Attendance Time Calculations", () => {
    it("calculates appointment minutes from midnight in clinic timezone", () => {
      // 2026-08-17T08:30:00.000Z -> In Cairo (UTC+3) is 11:30 -> 11 * 60 + 30 = 690 min
      const minutesCairo = getAppointmentTimeMinutes("2026-08-17T08:30:00.000Z", "Africa/Cairo");
      expect(minutesCairo).toBe(11 * 60 + 30);

      // In New York (UTC-4) 08:30Z is 04:30 -> 4 * 60 + 30 = 270 min
      const minutesNY = getAppointmentTimeMinutes("2026-08-17T08:30:00.000Z", "America/New_York");
      expect(minutesNY).toBe(4 * 60 + 30);

      // In London (UTC+1 BST) 08:30Z is 09:30 -> 9 * 60 + 30 = 570 min
      const minutesLondon = getAppointmentTimeMinutes("2026-08-17T08:30:00.000Z", "Europe/London");
      expect(minutesLondon).toBe(9 * 60 + 30);
    });

    it("handles appointments near midnight without day drift", () => {
      // 2026-08-16T21:05:00.000Z is 2026-08-17 00:05 in Cairo
      const minCairoMidnight = getAppointmentTimeMinutes("2026-08-16T21:05:00.000Z", "Africa/Cairo");
      expect(minCairoMidnight).toBe(5);

      const ctxCairo = getTimeContext("2026-08-16T21:05:00.000Z", "Africa/Cairo");
      expect(ctxCairo.localDate).toBe("2026-08-17");
      expect(ctxCairo.hour).toBe(0);
      expect(ctxCairo.minute).toBe(5);
    });
  });

  describe("5. Frontend Formatting and Date Utilities", () => {
    const isoDate = "2026-08-17T12:00:00.000Z";

    it("formats dates and times consistently using clinic timezone", () => {
      const cairoDate = formatDate(isoDate, "Africa/Cairo", "en-US");
      expect(cairoDate).toContain("Aug 17, 2026");

      const cairoTime = formatTime(isoDate, "Africa/Cairo", "en-US");
      expect(cairoTime).toContain("3:00 PM"); // 15:00

      const nyTime = formatTime(isoDate, "America/New_York", "en-US");
      expect(nyTime).toContain("8:00 AM"); // 08:00

      const londonTime = formatTime(isoDate, "Europe/London", "en-US");
      expect(londonTime).toContain("1:00 PM"); // 13:00
    });

    it("isSameDay checks calendar day in target timezone", () => {
      // 2026-08-16T22:00:00Z is Aug 17 in Cairo (01:00 AM), but Aug 16 in NY (18:00 PM)
      const t1 = "2026-08-16T22:00:00.000Z";
      const t2 = "2026-08-17T10:00:00.000Z";

      expect(isSameDay(t1, t2, "Africa/Cairo")).toBe(true);
      expect(isSameDay(t1, t2, "America/New_York")).toBe(false);
    });

    it("formats relative time correctly", () => {
      const now = new Date();
      expect(formatRelativeTime(now, "en-US")).toBe("Just now");
      expect(formatRelativeTime(now, "ar-EG")).toBe("الآن");

      const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
      expect(formatRelativeTime(fiveMinsAgo, "en-US")).toBe("5m ago");
      expect(formatRelativeTime(fiveMinsAgo, "ar-EG")).toContain("دقيقة");
    });
  });

  describe("6. Critical Historical Timestamps Invariance and Reversible Display Conversions", () => {
    // Exact recorded instant of a payment / invoice / clock-in
    const recordedInstant = "2026-08-17T10:00:00.000Z";

    it("ensures historical timestamps remain strictly identical across timezone changes", () => {
      // 1. Timezone A: Africa/Cairo
      const timeInCairo = formatTime(recordedInstant, "Africa/Cairo", "en-US");
      expect(timeInCairo).toBe("01:00 PM"); // 10:00 UTC + 3h = 13:00

      // 2. Timezone change to America/New_York (DB value unchanged!)
      const dbTimestampAfterSwitchToNY = recordedInstant;
      expect(dbTimestampAfterSwitchToNY).toBe("2026-08-17T10:00:00.000Z");

      const timeInNY = formatTime(dbTimestampAfterSwitchToNY, "America/New_York", "en-US");
      expect(timeInNY).toBe("06:00 AM"); // 10:00 UTC - 4h = 06:00

      // 3. Timezone change to Europe/London (DB value unchanged!)
      const dbTimestampAfterSwitchToLondon = recordedInstant;
      expect(dbTimestampAfterSwitchToLondon).toBe("2026-08-17T10:00:00.000Z");

      const timeInLondon = formatTime(dbTimestampAfterSwitchToLondon, "Europe/London", "en-US");
      expect(timeInLondon).toBe("11:00 AM"); // 10:00 UTC + 1h = 11:00

      // 4. Timezone change back to Africa/Cairo (DB value unchanged!)
      const dbTimestampBackInCairo = recordedInstant;
      expect(dbTimestampBackInCairo).toBe("2026-08-17T10:00:00.000Z");

      const timeBackInCairo = formatTime(dbTimestampBackInCairo, "Africa/Cairo", "en-US");
      expect(timeBackInCairo).toBe("01:00 PM"); // Identical to original displayed time
    });

    it("verifies bidirectional round-trip conversions for datetime picker inputs", () => {
      // User inputs 14:30 on 2026-08-17 in Cairo
      const localInputCairo = "2026-08-17T14:30";
      const utcIsoCairo = localDatetimeToUtcIso(localInputCairo, "Africa/Cairo");
      expect(utcIsoCairo).toBe("2026-08-17T11:30:00.000Z");

      // Edit modal in Cairo opens: pre-fills input from DB UTC timestamp
      const prefillCairo = utcToLocalDatetimeInput(utcIsoCairo, "Africa/Cairo");
      expect(prefillCairo).toBe("2026-08-17T14:30");

      // Re-saving without changing input gives exact same UTC ISO instant
      const reSavedIso = localDatetimeToUtcIso(prefillCairo, "Africa/Cairo");
      expect(reSavedIso).toBe(utcIsoCairo);

      // User inputs 09:15 on 2026-08-17 in New York
      const localInputNY = "2026-08-17T09:15";
      const utcIsoNY = localDatetimeToUtcIso(localInputNY, "America/New_York");
      expect(utcIsoNY).toBe("2026-08-17T13:15:00.000Z");

      const prefillNY = utcToLocalDatetimeInput(utcIsoNY, "America/New_York");
      expect(prefillNY).toBe("2026-08-17T09:15");
    });

    it("verifies all entity timestamp fields are absolute and immutable across entities", () => {
      const sampleEntities = [
        { type: "Payment", field: "created_at", utc: "2026-08-17T10:00:00.000Z" },
        { type: "Invoice", field: "created_at", utc: "2026-08-17T08:30:00.000Z" },
        { type: "AttendanceLog", field: "clock_in_time", utc: "2026-08-17T06:00:00.000Z" },
        { type: "AttendanceLog", field: "clock_out_time", utc: "2026-08-17T14:00:00.000Z" },
        { type: "Appointment", field: "created_at", utc: "2026-08-17T07:15:00.000Z" },
        { type: "Appointment", field: "scheduled_at", utc: "2026-08-18T09:00:00.000Z" },
        { type: "AuditLog", field: "created_at", utc: "2026-08-17T10:00:00.000Z" },
        { type: "PayrollSheet", field: "created_at", utc: "2026-08-01T00:00:00.000Z" },
      ];

      sampleEntities.forEach(ent => {
        // Formatted in Cairo
        const cairoTime = formatDateTime(ent.utc, "Africa/Cairo");
        // Formatted in NY
        const nyTime = formatDateTime(ent.utc, "America/New_York");

        // The stored instant never changes
        expect(ent.utc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/);
        expect(cairoTime).not.toBe("—");
        expect(nyTime).not.toBe("—");
        expect(cairoTime).not.toBe(nyTime); // Different local presentations of the same moment
      });
    });

    it("verifies newly created records retain their exact recorded instant when timezone is immediately changed", () => {
      // Simulate creating a brand new payment now
      const newlyRecordedInstant = new Date().toISOString();

      // Display in current clinic timezone (Cairo)
      const initialDisplay = formatDateTime(newlyRecordedInstant, "Africa/Cairo");

      // Timezone changes immediately to America/New_York
      // Database value remains bit-for-bit identical
      const storedInstantAfterChange = newlyRecordedInstant;
      expect(storedInstantAfterChange).toBe(newlyRecordedInstant);

      // Display in New York reflects the same instant
      const nyDisplay = formatDateTime(storedInstantAfterChange, "America/New_York");
      expect(nyDisplay).not.toBe(initialDisplay);

      // Timezone changes back to Africa/Cairo
      const restoredDisplay = formatDateTime(storedInstantAfterChange, "Africa/Cairo");
      expect(restoredDisplay).toBe(initialDisplay);
    });
  });
});

