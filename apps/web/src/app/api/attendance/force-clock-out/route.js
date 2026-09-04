import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management");
  if (denied) return denied;

  try {
    const closedLogs = await sql`
      UPDATE dental_attendance_logs
      SET clock_out_time = clock_in_time + interval '14 hours',
          status = 'COMPLETED',
          needs_manager_review = TRUE,
          overridden_by = ${user.id},
          override_reason = 'Forced clock out due to exceeding 14 hours limit',
          updated_at = NOW()
      WHERE status = 'ACTIVE' 
        AND EXTRACT(EPOCH FROM (NOW() - clock_in_time)) / 3600 > 14
      RETURNING id, user_id, clock_in_time, clock_out_time
    `;

    if (closedLogs.length > 0) {
      await logAudit(user.id, "FORCE_CLOCK_OUT_BATCH", "attendance_log", null, null, { count: closedLogs.length }, request);
    }

    return Response.json({ success: true, count: closedLogs.length, logs: closedLogs });
  } catch (error) {
    console.error("Force clock-out error:", error);
    return Response.json({ error: "Failed to force clock out" }, { status: 500 });
  }
}
