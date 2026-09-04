import sql from "../../utils/sql.js";
import { getAuthUser } from "../../utils/auth-helper.js";
import { getClinicTimezone, getTimeContext } from "../../utils/time-service.js";

export async function POST(request) {
  const user = await getAuthUser(request);
  if (!user || user.error) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const timezone = await getClinicTimezone();
    const now = new Date();
    const timeCtx = getTimeContext(now, timezone);
    const currentDateStr = timeCtx.localDate;

    const activeSession = await sql`
      SELECT id, clock_in_time FROM dental_attendance_logs 
      WHERE user_id = ${user.id} AND status = 'ACTIVE' 
      LIMIT 1
    `;

    if (activeSession.length === 0) {
      return Response.json({ error: "No active session found" }, { status: 400 });
    }

    const sessionId = activeSession[0].id;
    
    // Determine expected shift end
    const dbUser = await sql`SELECT employment_type, shift_end FROM dental_users WHERE id = ${user.id}`;
    const employmentType = dbUser[0]?.employment_type || 'FULL_TIME';
    let expectedShiftEnd = dbUser[0]?.shift_end || "17:00";

    if (employmentType === 'VISITING_SPECIALIST') {
      const activeSchedules = await sql`SELECT shift_end FROM dental_doctor_schedules WHERE doctor_id = ${user.id} AND date = ${currentDateStr}`;
      if (activeSchedules.length > 0) {
        expectedShiftEnd = activeSchedules[0].shift_end;
      }
    }

    const [eh, em] = expectedShiftEnd.split(':').map(Number);
    const expectedEndMinutes = eh * 60 + em;

    let overtimeMinutes = 0;
    if (timeCtx.minutesFromMidnight > expectedEndMinutes) {
      overtimeMinutes = timeCtx.minutesFromMidnight - expectedEndMinutes;
    }

    // Close the session
    const updatedLog = await sql`
      UPDATE dental_attendance_logs 
      SET clock_out_time = NOW(), 
          status = 'COMPLETED', 
          overtime_minutes = ${overtimeMinutes},
          updated_at = NOW()
      WHERE id = ${sessionId}
      RETURNING id, clock_in_time, clock_out_time, overtime_minutes
    `;

    // Calculate duration in minutes (if we want to return it)
    const log = updatedLog[0];
    const clockIn = new Date(log.clock_in_time);
    const clockOut = new Date(log.clock_out_time);
    const durationMs = clockOut.getTime() - clockIn.getTime();
    const durationMinutes = Math.floor(durationMs / 60000);

    return Response.json({ 
      success: true, 
      durationMinutes,
      overtimeMinutes,
      log
    }, { status: 200 });
  } catch (error) {
    console.error("Clock-out error:", error);
    return Response.json({ error: "Failed to clock out" }, { status: 500 });
  }
}
