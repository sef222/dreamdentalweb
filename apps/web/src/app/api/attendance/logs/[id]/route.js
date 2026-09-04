import sql from "../../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../../utils/auth-helper.js";
import { getClinicTimezone, localDatetimeToUtcIso } from "../../../utils/time-service.js";

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management");
  if (denied) return denied;

  const { id } = params;

  try {
    const body = await request.json();
    const { clock_in_time, clock_out_time, override_reason } = body;

    if (!clock_in_time) {
      return Response.json({ error: "clock_in_time is required" }, { status: 400 });
    }

    const timezone = await getClinicTimezone();
    const inUtc = localDatetimeToUtcIso(clock_in_time, timezone);
    const outUtc = clock_out_time ? localDatetimeToUtcIso(clock_out_time, timezone) : null;
    const status = outUtc ? 'COMPLETED' : 'ACTIVE';

    const updatedLog = await sql`
      UPDATE dental_attendance_logs
      SET clock_in_time = ${inUtc},
          clock_out_time = ${outUtc},
          status = ${status},
          needs_manager_review = false,
          overridden_by = ${user.id},
          override_reason = ${override_reason || 'Manual override'},
          updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    if (!updatedLog.length) {
      return Response.json({ error: "Log not found" }, { status: 404 });
    }

    await logAudit(user.id, "UPDATE_ATTENDANCE", "attendance_log", id, null, updatedLog[0], request);

    return Response.json({ log: updatedLog[0] });
  } catch (error) {
    console.error("Attendance override error:", error);
    return Response.json({ error: "Failed to override attendance log" }, { status: 500 });
  }
}
