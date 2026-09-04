import { getClinicTimezone, getTimeContext } from "../../utils/time-service.js";

export async function GET() {
  try {
    const timezone = await getClinicTimezone();
    const now = new Date();
    const context = getTimeContext(now, timezone);

    return Response.json({
      success: true,
      timezone,
      utcTime: context.utcTime,
      clinicTime: `${context.localDate}T${context.localTime}`,
      today: context.localDate,
      time: context.localTime,
      year: context.year,
      month: context.month,
      day: context.day,
      hour: context.hour,
      minute: context.minute,
      offset: context.offsetString,
    });
  } catch (error) {
    console.error("[SystemTime API] Error:", error);
    return Response.json(
      {
        success: false,
        error: "Failed to retrieve system time",
        timezone: "Africa/Cairo",
      },
      { status: 500 }
    );
  }
}
