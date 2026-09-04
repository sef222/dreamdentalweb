export function parseWorkingHours(startStr, endStr) {
  const parseTime = (str, defaultMinutes, isEnd = false) => {
    if (!str || typeof str !== "string") return defaultMinutes;
    const s = str.trim().toUpperCase();
    if (!s) return defaultMinutes;

    const isPM = s.includes("PM");
    const isAM = s.includes("AM");
    const cleaned = s.replace(/[^\d:]/g, "");
    if (!cleaned) return defaultMinutes;

    const parts = cleaned.split(":");
    let h = parseInt(parts[0], 10);
    let m = parseInt(parts[1] || "0", 10);
    if (isNaN(h)) return defaultMinutes;
    if (isNaN(m)) m = 0;

    if (isPM && h < 12) h += 12;
    if (isAM && h === 12) h = 0;

    // Special handling for 12:00 AM / 00:00 as end time (midnight = 24:00 = 1440 min)
    if (isEnd && (h === 0 || (isAM && h === 0))) {
      h = 24;
    }

    return h * 60 + m;
  };

  let startMin = parseTime(startStr, 8 * 60, false);
  let endMin = parseTime(endStr, 22 * 60, true);

  // Handle case where end time is <= start time
  if (endMin <= startMin) {
    if (endMin <= 12 * 60) {
      endMin += 1440;
    } else {
      endMin = Math.min(24 * 60, startMin + 8 * 60);
    }
  }

  const startHour = Math.max(0, Math.min(23, Math.floor(startMin / 60)));
  const endHour = Math.max(startHour + 1, Math.min(24, Math.ceil(endMin / 60)));

  return {
    startMin,
    endMin,
    startHour,
    endHour,
  };
}

export function getAppointmentTimeMinutes(scheduledDateInput, clinicTimezone = "Africa/Cairo") {
  if (!scheduledDateInput) return null;
  const d =
    typeof scheduledDateInput === "string" || typeof scheduledDateInput === "number"
      ? new Date(scheduledDateInput)
      : scheduledDateInput;
  if (isNaN(d.getTime())) return null;

  try {
    const tz = clinicTimezone || "Africa/Cairo";
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    });
    const parts = formatter.formatToParts(d);
    let hour = parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10);
    if (hour === 24) hour = 0;
    const minute = parseInt(parts.find((p) => p.type === "minute")?.value || "0", 10);
    return hour * 60 + minute;
  } catch (e) {
    return d.getHours() * 60 + d.getMinutes();
  }
}

