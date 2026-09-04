import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_reports");
  if (denied) return denied;

  const url = new URL(request.url);
  const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
  const startOfMonth = `${month}-01`;
  const endOfMonth = `${month}-31`;

  try {
    // Top procedures this month
    const topProcedures = await sql`
      SELECT t.name, t.emoji, t.color_tag, COUNT(ap.id) as count, SUM(COALESCE(ap.cost_override, t.default_cost)) as revenue
      FROM dental_appointment_procedures ap
      JOIN dental_procedure_templates t ON ap.template_id = t.id
      JOIN dental_appointments a ON ap.appointment_id = a.id
      WHERE a.scheduled_at >= ${startOfMonth} AND a.scheduled_at <= ${endOfMonth}
      GROUP BY t.id, t.name, t.emoji, t.color_tag
      ORDER BY count DESC
      LIMIT 5
    `;

    // Completion rates
    const completionStats = await sql`
      SELECT ap.status, COUNT(ap.id) as count
      FROM dental_appointment_procedures ap
      JOIN dental_appointments a ON ap.appointment_id = a.id
      WHERE a.scheduled_at >= ${startOfMonth} AND a.scheduled_at <= ${endOfMonth}
      GROUP BY ap.status
    `;

    // Dentist performance
    const dentistPerformance = await sql`
      SELECT u.first_name || ' ' || u.last_name as dentist_name,
             COUNT(ap.id) as procedures_count,
             SUM(COALESCE(ap.cost_override, t.default_cost)) as revenue_generated
      FROM dental_appointment_procedures ap
      JOIN dental_procedure_templates t ON ap.template_id = t.id
      JOIN dental_appointments a ON ap.appointment_id = a.id
      JOIN dental_users u ON a.dentist_id = u.id
      WHERE a.scheduled_at >= ${startOfMonth} AND a.scheduled_at <= ${endOfMonth}
      GROUP BY u.id, u.first_name, u.last_name
      ORDER BY revenue_generated DESC NULLS LAST
    `;

    // Average duration (using estimated vs actual appointment time)
    // For simplicity, just averaging the estimated duration of templates performed
    const avgDuration = await sql`
      SELECT t.name, AVG(t.estimated_duration_minutes) as avg_duration
      FROM dental_appointment_procedures ap
      JOIN dental_procedure_templates t ON ap.template_id = t.id
      JOIN dental_appointments a ON ap.appointment_id = a.id
      WHERE a.scheduled_at >= ${startOfMonth} AND a.scheduled_at <= ${endOfMonth}
      GROUP BY t.name
      ORDER BY avg_duration DESC
      LIMIT 5
    `;

    return Response.json({
      topProcedures,
      completionStats,
      dentistPerformance,
      avgDuration
    });
  } catch (e) {
    console.error("Analytics error:", e);
    return Response.json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
