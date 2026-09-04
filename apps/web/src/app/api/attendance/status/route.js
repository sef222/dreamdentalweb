import sql from "../../utils/sql.js";
import { getAuthUser } from "../../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  if (!user || user.error) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const activeSession = await sql`
      SELECT id, clock_in_time, session_type, status 
      FROM dental_attendance_logs 
      WHERE user_id = ${user.id} AND status = 'ACTIVE' 
      LIMIT 1
    `;

    if (activeSession.length > 0) {
      return Response.json({
        isActive: true,
        log: activeSession[0]
      });
    }

    return Response.json({
      isActive: false,
      log: null
    });
  } catch (error) {
    console.error("Attendance status error:", error);
    return Response.json({ error: "Failed to fetch status" }, { status: 500 });
  }
}
