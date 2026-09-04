import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management");
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const filterDate = url.searchParams.get("date");
    const employmentType = url.searchParams.get("employmentType");

    let logs;
    if (filterDate && employmentType && employmentType !== "All") {
      logs = await sql`
        SELECT 
          l.id, l.date, l.clock_in_time, l.clock_out_time, l.session_type, l.status, l.notes,
          u.first_name, u.last_name, u.employment_type, u.shift_start, u.shift_end
        FROM dental_attendance_logs l
        JOIN dental_users u ON l.user_id = u.id
        WHERE l.date = ${filterDate} AND u.employment_type = ${employmentType}
        ORDER BY l.created_at DESC LIMIT 100
      `;
    } else if (filterDate) {
      logs = await sql`
        SELECT 
          l.id, l.date, l.clock_in_time, l.clock_out_time, l.session_type, l.status, l.notes,
          u.first_name, u.last_name, u.employment_type, u.shift_start, u.shift_end
        FROM dental_attendance_logs l
        JOIN dental_users u ON l.user_id = u.id
        WHERE l.date = ${filterDate}
        ORDER BY l.created_at DESC LIMIT 100
      `;
    } else if (employmentType && employmentType !== "All") {
      logs = await sql`
        SELECT 
          l.id, l.date, l.clock_in_time, l.clock_out_time, l.session_type, l.status, l.notes,
          u.first_name, u.last_name, u.employment_type, u.shift_start, u.shift_end
        FROM dental_attendance_logs l
        JOIN dental_users u ON l.user_id = u.id
        WHERE u.employment_type = ${employmentType}
        ORDER BY l.created_at DESC LIMIT 100
      `;
    } else {
      logs = await sql`
        SELECT 
          l.id, l.date, l.clock_in_time, l.clock_out_time, l.session_type, l.status, l.notes,
          u.first_name, u.last_name, u.employment_type, u.shift_start, u.shift_end
        FROM dental_attendance_logs l
        JOIN dental_users u ON l.user_id = u.id
        ORDER BY l.created_at DESC LIMIT 100
      `;
    }
    return Response.json({ logs });
  } catch (error) {
    console.error("Attendance logs error:", error);
    return Response.json({ error: "Failed to fetch logs" }, { status: 500 });
  }
}
