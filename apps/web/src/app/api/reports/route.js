import sql from "../utils/sql.js";
import { getAuthUser, requirePermission } from "../utils/auth-helper.js";
import { getClinicTimezone, getTodayDate, getDayRange } from "../utils/time-service.js";
import { sanitizeInventoryItem } from "../utils/money-visibility.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const timezone = await getClinicTimezone();
  const todayStr = getTodayDate(timezone);
  const todayRange = getDayRange(todayStr, timezone);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "dashboard";
  const start =
    url.searchParams.get("start") ||
    new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const end =
    url.searchParams.get("end") || todayStr;

  if (type !== "dashboard") {
    if (type === "revenue" || type === "financial" || type === "summary") {
      const denied = requirePermission(user, ["view_financial", "edit_financial"]);
      if (denied) return denied;
    } else {
      const denied = requirePermission(user, "view_reports");
      if (denied) return denied;
    }
  }

  if (type === "dashboard") {
    const userPerms = Array.isArray(user?.permissions) ? user.permissions : [];
    const canViewFinancial =
      user?.role_name === "Administrator" ||
      userPerms.includes("view_financial") ||
      userPerms.includes("edit_financial");

    const [
      patients,
      appointments,
      inventory,
      todayAppts,
      recentPatients,
      recentAppointmentsRaw,
      revenue,
      monthlyRevenue,
      revenueToday,
      revenueDataRaw,
      procedureDataRaw,
      recentPaymentsRaw,
    ] = await Promise.all([
      sql`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') as new_this_month FROM dental_patients WHERE is_active = true`,
      sql`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE scheduled_at >= ${todayRange.start} AND scheduled_at <= ${todayRange.end}) as today, COUNT(*) FILTER (WHERE status = 'completed') as completed FROM dental_appointments`,
      sql`SELECT COUNT(*) FILTER (WHERE quantity <= min_quantity) as low_stock, COUNT(*) FILTER (WHERE expiry_date IS NOT NULL AND expiry_date <= NOW() + INTERVAL '30 days') as expiring FROM dental_inventory_items WHERE is_active = true`,
      sql`SELECT a.*, p.first_name || ' ' || p.last_name as patient_name, u.first_name || ' ' || u.last_name as dentist_name, c.name as chair_name FROM dental_appointments a LEFT JOIN dental_patients p ON a.patient_id = p.id LEFT JOIN dental_users u ON a.dentist_id = u.id LEFT JOIN dental_chairs c ON a.chair_id = c.id WHERE a.scheduled_at >= ${todayRange.start} AND a.scheduled_at <= ${todayRange.end} ORDER BY a.scheduled_at ASC LIMIT 10`,
      sql`SELECT id, file_number, first_name, last_name, created_at FROM dental_patients WHERE is_active = true ORDER BY created_at DESC LIMIT 5`,
      sql`SELECT id, treatment_type, status, created_at FROM dental_appointments WHERE created_at <= NOW() ORDER BY created_at DESC LIMIT 5`,
      canViewFinancial
        ? sql`SELECT COALESCE(SUM(amount), 0) as total FROM dental_payments WHERE created_at >= NOW() - INTERVAL '30 days'`
        : Promise.resolve([{ total: 0 }]),
      canViewFinancial
        ? sql`SELECT DATE_TRUNC('month', created_at AT TIME ZONE ${timezone}) as month, SUM(amount) as revenue FROM dental_payments WHERE created_at >= NOW() - INTERVAL '6 months' GROUP BY 1 ORDER BY 1`
        : Promise.resolve([]),
      canViewFinancial
        ? sql`SELECT COALESCE(SUM(amount), 0) as total FROM dental_payments WHERE created_at >= ${todayRange.start} AND created_at <= ${todayRange.end}`
        : Promise.resolve([{ total: 0 }]),
      canViewFinancial
        ? sql`SELECT TO_CHAR(DATE(created_at AT TIME ZONE ${timezone}), 'Dy') as name, SUM(amount) as revenue FROM dental_payments WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY DATE(created_at AT TIME ZONE ${timezone}) ORDER BY DATE(created_at AT TIME ZONE ${timezone}) ASC`
        : Promise.resolve([]),
      sql`SELECT COALESCE(treatment_type, 'General') as name, COUNT(*) as value FROM dental_appointments WHERE scheduled_at >= NOW() - INTERVAL '60 days' OR created_at >= NOW() - INTERVAL '60 days' GROUP BY treatment_type ORDER BY value DESC LIMIT 5`,
      canViewFinancial
        ? sql`SELECT id, amount, method, created_at FROM dental_payments WHERE created_at <= NOW() ORDER BY created_at DESC LIMIT 5`
        : Promise.resolve([]),
    ]);

    // Format recent activity
    const activities = [
      ...recentPatients.map(p => ({ icon: "patient", type: "patient", text: `New patient ${p.first_name} ${p.last_name} registered`, time: p.created_at, link: `/patients/${p.id}` })),
      ...(canViewFinancial ? recentPaymentsRaw.map(p => ({ icon: "payment", type: "payment", text: `Payment of ${p.amount} received via ${p.method}`, time: p.created_at, link: `/financial` })) : []),
      ...recentAppointmentsRaw.map(a => ({ icon: "appointment", type: "appointment", text: `Appointment ${a.status}: ${a.treatment_type || 'General'}`, time: a.created_at, link: `/appointments` }))
    ].sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 5);

    return Response.json({
      stats: {
        patients: patients[0] || { total: 0, new_this_month: 0 },
        appointments: appointments[0] || { total: 0, today: 0, completed: 0 },
        revenue: canViewFinancial
          ? { total: Number(revenue[0]?.total || 0), today: Number(revenueToday[0]?.total || 0) }
          : { total: 0, today: 0 },
        inventory: inventory[0] || { low_stock: 0, expiring: 0 },
      },
      today_appointments: todayAppts || [],
      recent_patients: recentPatients || [],
      monthly_revenue: canViewFinancial ? monthlyRevenue : [],
      revenueData: canViewFinancial && revenueDataRaw.length
        ? revenueDataRaw.map(r => ({ name: r.name, revenue: Number(r.revenue) }))
        : [],
      procedureData: procedureDataRaw.length
        ? procedureDataRaw.map(r => ({ name: r.name, value: Number(r.value) }))
        : [{ name: 'General', value: 1 }],
      recent_activity: activities,
      can_view_financial: Boolean(canViewFinancial),
    });
  }

  if (type === "revenue") {
    const revenue = await sql(
      `SELECT DATE_TRUNC('day', py.created_at AT TIME ZONE $3) as date, SUM(py.amount) as amount, COUNT(*) as payment_count, py.method
       FROM dental_payments py WHERE DATE(py.created_at AT TIME ZONE $3) BETWEEN $1::date AND $2::date
       GROUP BY 1, py.method ORDER BY 1`,
      [start, end, timezone],
    );
    const byMethod = await sql(
      `SELECT method, SUM(amount) as total FROM dental_payments WHERE DATE(created_at AT TIME ZONE $3) BETWEEN $1::date AND $2::date GROUP BY method`,
      [start, end, timezone],
    );
    const outstanding =
      await sql`SELECT COALESCE(SUM(GREATEST(0, total - COALESCE(paid_amount, 0))), 0) as outstanding FROM dental_invoices WHERE status NOT IN ('paid', 'cancelled')`;
    const labFinancials = await sql(
      `SELECT
         COALESCE(SUM(patient_fee), 0)::float as total_patient_fees,
         COALESCE(SUM(cost), 0)::float as total_costs,
         COALESCE(SUM(patient_fee - cost), 0)::float as total_margin,
         COUNT(*)::int as order_count
       FROM dental_lab_orders WHERE DATE(created_at AT TIME ZONE $3) BETWEEN $1::date AND $2::date`,
      [start, end, timezone],
    ).catch(() => [{ total_patient_fees: 0, total_costs: 0, total_margin: 0, order_count: 0 }]);
    return Response.json({
      revenue,
      by_method: byMethod,
      outstanding: outstanding[0],
      lab_financials: labFinancials[0],
    });
  }

  if (type === "appointments") {
    const byStatus = await sql(
      `SELECT status, COUNT(*)::int as count FROM dental_appointments WHERE DATE(scheduled_at AT TIME ZONE $3) BETWEEN $1::date AND $2::date GROUP BY status`,
      [start, end, timezone],
    );
    const byDentist = await sql(
      `SELECT u.first_name || ' ' || u.last_name as dentist, COUNT(*)::int as total, COUNT(*) FILTER (WHERE a.status = 'completed')::int as completed
       FROM dental_appointments a JOIN dental_users u ON a.dentist_id = u.id
       WHERE DATE(a.scheduled_at AT TIME ZONE $3) BETWEEN $1::date AND $2::date GROUP BY u.id, u.first_name, u.last_name`,
      [start, end, timezone],
    );
    const byDay = await sql(
      `SELECT TO_CHAR(scheduled_at AT TIME ZONE $3, 'YYYY-MM-DD') as date, COUNT(*)::int as count FROM dental_appointments WHERE DATE(scheduled_at AT TIME ZONE $3) BETWEEN $1::date AND $2::date GROUP BY 1 ORDER BY 1`,
      [start, end, timezone],
    );
    return Response.json({
      by_status: byStatus,
      by_dentist: byDentist,
      by_day: byDay,
    });
  }

  if (type === "inventory") {
    const items = await sql`
      SELECT i.*, c.name as category_name,
        CASE WHEN i.quantity <= i.min_quantity THEN true ELSE false END as is_low_stock
      FROM dental_inventory_items i LEFT JOIN dental_inventory_categories c ON i.category_id = c.id
      WHERE i.is_active = true ORDER BY i.quantity ASC
    `;
    return Response.json({ items: items.map((it) => sanitizeInventoryItem(it, user)) });
  }

  return Response.json({ error: "Unknown report type" }, { status: 400 });
}
