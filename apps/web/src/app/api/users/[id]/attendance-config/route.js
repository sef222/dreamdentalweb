import sql from "../../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../../utils/auth-helper.js";

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management");
  if (denied) return denied;

  const { id } = params;

  try {
    const body = await request.json();
    const { employment_type, work_days, visiting_schedules, shift_start, shift_end, grace_period_minutes } = body;

    const workDaysJson = Array.isArray(work_days) ? JSON.stringify(work_days) : '[]';

    const updatedUser = await sql`
      UPDATE dental_users
      SET employment_type = ${employment_type},
          work_days = ${workDaysJson}::jsonb,
          shift_start = ${shift_start || '09:00'},
          shift_end = ${shift_end || '17:00'},
          grace_period_minutes = ${grace_period_minutes !== undefined ? grace_period_minutes : 15},
          updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, employment_type, work_days, shift_start, shift_end, grace_period_minutes
    `;

    if (Array.isArray(visiting_schedules)) {
      await sql`DELETE FROM dental_doctor_schedules WHERE doctor_id = ${id}`;
      for (const sess of visiting_schedules) {
        if (sess.date && sess.shift_start && sess.shift_end) {
          await sql`
            INSERT INTO dental_doctor_schedules (doctor_id, date, shift_start, shift_end)
            VALUES (${id}, ${sess.date}, ${sess.shift_start}, ${sess.shift_end})
          `;
        }
      }
    }

    if (!updatedUser.length) {
      return Response.json({ error: "User not found" }, { status: 404 });
    }

    return Response.json({ user: updatedUser[0] });
  } catch (error) {
    console.error("Attendance config error:", error);
    return Response.json({ error: "Failed to update attendance config" }, { status: 500 });
  }
}
