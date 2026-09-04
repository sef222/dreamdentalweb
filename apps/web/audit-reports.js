import sql from './src/app/api/utils/sql.js';

(async () => {
  try {
    console.log("--- Testing Dashboard ---");
    const [patients, appointments, revenue, inventory, todayAppts, recentPatients, monthlyRevenue, revenueToday, revenueDataRaw, procedureDataRaw, recentPaymentsRaw, recentAppointmentsRaw] = await Promise.all([
      sql`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') as new_this_month FROM dental_patients WHERE is_active = true`,
      sql`SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE DATE(scheduled_at) = CURRENT_DATE) as today, COUNT(*) FILTER (WHERE status = 'completed') as completed FROM dental_appointments`,
      sql`SELECT COALESCE(SUM(amount), 0) as total FROM dental_payments WHERE created_at >= NOW() - INTERVAL '30 days'`,
      sql`SELECT COUNT(*) FILTER (WHERE quantity <= min_quantity) as low_stock, COUNT(*) FILTER (WHERE expiry_date IS NOT NULL AND expiry_date <= NOW() + INTERVAL '30 days') as expiring FROM dental_inventory_items WHERE is_active = true`,
      sql`SELECT a.*, p.first_name || ' ' || p.last_name as patient_name, u.first_name || ' ' || u.last_name as dentist_name FROM dental_appointments a LEFT JOIN dental_patients p ON a.patient_id = p.id LEFT JOIN dental_users u ON a.dentist_id = u.id WHERE DATE(a.scheduled_at) = CURRENT_DATE ORDER BY a.scheduled_at ASC LIMIT 10`,
      sql`SELECT id, file_number, first_name, last_name, created_at FROM dental_patients WHERE is_active = true ORDER BY created_at DESC LIMIT 5`,
      sql`SELECT DATE_TRUNC('month', created_at) as month, SUM(amount) as revenue FROM dental_payments WHERE created_at >= NOW() - INTERVAL '6 months' GROUP BY 1 ORDER BY 1`,
      sql`SELECT COALESCE(SUM(amount), 0) as total FROM dental_payments WHERE DATE(created_at) = CURRENT_DATE`,
      sql`SELECT TO_CHAR(DATE(created_at), 'Dy') as name, SUM(amount) as revenue FROM dental_payments WHERE created_at >= NOW() - INTERVAL '7 days' GROUP BY DATE(created_at) ORDER BY DATE(created_at) ASC`,
      sql`SELECT COALESCE(treatment_type, 'General') as name, COUNT(*) as value FROM dental_appointments WHERE created_at >= NOW() - INTERVAL '30 days' GROUP BY treatment_type ORDER BY value DESC LIMIT 5`,
      sql`SELECT id, amount, method, created_at FROM dental_payments ORDER BY created_at DESC LIMIT 5`,
      sql`SELECT id, treatment_type, status, created_at FROM dental_appointments ORDER BY created_at DESC LIMIT 5`,
    ]);
    console.log("Dashboard OK");

    console.log("--- Testing Appointments Report ---");
    const start = '2026-01-01', end = '2026-12-31';
    const byStatus = await sql`SELECT status, COUNT(*)::int as count FROM dental_appointments WHERE DATE(scheduled_at) BETWEEN ${start} AND ${end} GROUP BY status`;
    const byDentist = await sql`SELECT u.first_name || ' ' || u.last_name as dentist, COUNT(*)::int as total, COUNT(*) FILTER (WHERE a.status = 'completed')::int as completed FROM dental_appointments a JOIN dental_users u ON a.dentist_id = u.id WHERE DATE(a.scheduled_at) BETWEEN ${start} AND ${end} GROUP BY u.id, u.first_name, u.last_name`;
    const byDay = await sql`SELECT TO_CHAR(scheduled_at, 'YYYY-MM-DD') as date, COUNT(*)::int as count FROM dental_appointments WHERE DATE(scheduled_at) BETWEEN ${start} AND ${end} GROUP BY 1 ORDER BY 1`;
    console.log("Appointments Report OK:", { statusCount: byStatus.length, dentistCount: byDentist.length, daysCount: byDay.length });

  } catch (e) {
    console.error("Audit failed:", e);
  }
  process.exit();
})();
