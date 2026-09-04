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
    
    // Check if user has an active session
    const activeSession = await sql`
      SELECT id FROM dental_attendance_logs 
      WHERE user_id = ${user.id} AND status = 'ACTIVE' 
      LIMIT 1
    `;

    if (activeSession.length > 0) {
      return Response.json({ error: "User is already clocked in" }, { status: 400 });
    }

    // Fetch user details including grace period
    const dbUser = await sql`SELECT employment_type, work_days, shift_start, shift_end, grace_period_minutes FROM dental_users WHERE id = ${user.id}`;
    const employmentType = dbUser[0]?.employment_type || 'FULL_TIME';
    const gracePeriodMinutes = dbUser[0]?.grace_period_minutes || 15;
    
    let workDays = dbUser[0]?.work_days || [];
    if (typeof workDays === 'string') { try { workDays = JSON.parse(workDays); } catch(e) { workDays = []; } }
    if (!Array.isArray(workDays)) workDays = [];
    
    let expectedShiftStart = dbUser[0]?.shift_start || "09:00";
    
    if (employmentType === 'FULL_TIME') {
      const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
      const currentDayIndex = new Date(currentDateStr + "T12:00:00Z").getUTCDay();
      const currentDay = days[currentDayIndex];
      if (workDays.length > 0 && !workDays.includes(currentDay)) {
        return Response.json({ error: "Today is not a scheduled working day for you" }, { status: 403 });
      }
    } else if (employmentType === 'VISITING_SPECIALIST') {
      const activeSchedules = await sql`SELECT shift_start, shift_end FROM dental_doctor_schedules WHERE doctor_id = ${user.id} AND date = ${currentDateStr}`;
      if (activeSchedules.length === 0) {
        return Response.json({ error: "You do not have a visiting session scheduled for today" }, { status: 403 });
      }
      expectedShiftStart = activeSchedules[0].shift_start;
    }

    // Calculate if user is late in clinic timezone
    const [sh, sm] = expectedShiftStart.split(':').map(Number);
    const shiftStartMinutes = sh * 60 + sm;
    const cutoffMinutes = shiftStartMinutes + gracePeriodMinutes;
    const isLate = timeCtx.minutesFromMidnight > cutoffMinutes;
    const sessionType = employmentType === 'VISITING_SPECIALIST' ? 'VISITING_SESSION' : 'DAILY_SHIFT';

    const newLog = await sql`
      INSERT INTO dental_attendance_logs (user_id, date, clock_in_time, session_type, status, is_late)
      VALUES (${user.id}, ${currentDateStr}, NOW(), ${sessionType}, 'ACTIVE', ${isLate})
      RETURNING id, clock_in_time, session_type, is_late
    `;

    return Response.json({ success: true, log: newLog[0] }, { status: 201 });
  } catch (error) {
    console.error("Clock-in error:", error);
    return Response.json({ error: "Failed to clock in" }, { status: 500 });
  }
}
