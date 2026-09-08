import sql from "../utils/sql.js";
import { getAuthUser, requirePermission } from "../utils/auth-helper.js";
import { getClinicTimezone, getMonthRange } from "../utils/time-service.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const hasAccess = user.role_name === "Administrator" || 
                    user.permissions.includes("financial_management") || 
                    user.permissions.includes("view_financial") || 
                    user.permissions.includes("view_reports");
  if (!hasAccess) {
    return Response.json({ error: "Forbidden: insufficient permissions" }, { status: 403 });
  }

  const url = new URL(request.url);
  const month = parseInt(url.searchParams.get("month"));
  const year = parseInt(url.searchParams.get("year"));
  const userId = url.searchParams.get("user_id");

  if (!month || !year) {
    return Response.json({ error: "Month and year are required" }, { status: 400 });
  }

  try {
    const timezone = await getClinicTimezone();
    const { start: startDate, end: endDate } = getMonthRange(year, month, timezone);
    // We will generate the payroll report for all users or a specific user
    let usersQuery = sql`
      SELECT u.id, u.first_name, u.last_name, r.name as role_name, u.employment_type, u.base_salary, u.commission_mode 
      FROM dental_users u
      LEFT JOIN dental_roles r ON u.role_id = r.id
      WHERE u.is_active = true
    `;
    if (userId) {
      usersQuery = sql`
        SELECT u.id, u.first_name, u.last_name, r.name as role_name, u.employment_type, u.base_salary, u.commission_mode 
        FROM dental_users u
        LEFT JOIN dental_roles r ON u.role_id = r.id
        WHERE u.id = ${userId}
      `;
    }
    const employees = await usersQuery;

    // Fetch saved payroll sheets for this month/year
    const sheets = await sql`SELECT * FROM dental_payroll_sheets WHERE month = ${month} AND year = ${year}`;
    const sheetsMap = {};
    for (const sheet of sheets) {
      sheetsMap[sheet.user_id] = sheet;
    }

    const empIds = employees.map(e => e.id);
    const [allComms, allAttendance] = await Promise.all([
      empIds.length > 0
        ? sql`
            SELECT doctor_id, SUM(commission_amount) as total 
            FROM dental_doctor_commissions 
            WHERE doctor_id = ANY(${empIds}::int[]) AND created_at >= ${startDate} AND created_at < ${endDate}
            GROUP BY doctor_id
          `
        : [],
      empIds.length > 0
        ? sql`
            SELECT user_id, clock_in_time, clock_out_time, is_late, overtime_minutes 
            FROM dental_attendance_logs 
            WHERE user_id = ANY(${empIds}::int[]) AND clock_in_time >= ${startDate} AND clock_in_time < ${endDate} AND status = 'COMPLETED'
          `
        : []
    ]);

    const commsByDoctor = new Map();
    for (const c of allComms) {
      commsByDoctor.set(c.doctor_id, parseFloat(c.total) || 0);
    }

    const attendanceByUser = new Map();
    for (const a of allAttendance) {
      const list = attendanceByUser.get(a.user_id) || [];
      list.push(a);
      attendanceByUser.set(a.user_id, list);
    }

    const payrolls = [];

    for (const emp of employees) {
      // Always calculate live commissions for this month
      let totalCommission = 0;
      if (emp.commission_mode && emp.commission_mode !== 'none') {
        totalCommission = commsByDoctor.get(emp.id) || 0;
      }

      if (sheetsMap[emp.id]) {
        // We have a saved sheet — use it but overlay live commissions
        const sheet = sheetsMap[emp.id];
        const baseSalary = parseFloat(sheet.base_salary) || 0;
        const lateDeductions = parseFloat(sheet.late_deductions) || 0;
        const overtimeBonus = parseFloat(sheet.overtime_bonus) || 0;
        const netPayout = baseSalary + totalCommission + overtimeBonus - lateDeductions;
        payrolls.push({
          ...sheet,
          employee_name: `${emp.first_name} ${emp.last_name}`,
          role_name: emp.role_name,
          commissions: totalCommission,
          net_payout: netPayout
        });
        continue;
      }

      // Calculate draft payroll
      // 1. Calculate total hours and tardiness from attendance logs
      const attendance = attendanceByUser.get(emp.id) || [];

      let totalMinutes = 0;
      let lateCount = 0;
      let totalOvertime = 0;

      for (const log of attendance) {
        if (log.clock_out_time && log.clock_in_time) {
          const start = new Date(log.clock_in_time);
          const end = new Date(log.clock_out_time);
          totalMinutes += (end - start) / 60000;
        }
        if (log.is_late) lateCount++;
        totalOvertime += (log.overtime_minutes || 0);
      }

      const totalHours = totalMinutes / 60;
      
      // Calculate deductions (e.g. 50 flat per late count)
      const lateDeductions = lateCount * 50; 
      
      // Get base salary
      const baseSalary = emp.base_salary ? parseFloat(emp.base_salary) : 0; 

      const netPayout = baseSalary + totalCommission - lateDeductions;

      payrolls.push({
        user_id: emp.id,
        employee_name: `${emp.first_name} ${emp.last_name}`,
        role_name: emp.role_name,
        month,
        year,
        base_salary: baseSalary,
        total_hours: totalHours,
        late_deductions: lateDeductions,
        overtime_bonus: 0,
        commissions: totalCommission,
        net_payout: netPayout,
        status: 'draft'
      });
    }

    return Response.json({ payrolls });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to generate payroll" }, { status: 500 });
  }
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial");
  if (denied) return denied;

  try {
    const { user_id, month, year, base_salary, late_deductions, overtime_bonus, net_payout, status } = await request.json();
    
    // update default base_salary for the user
    await sql`UPDATE dental_users SET base_salary = ${base_salary} WHERE id = ${user_id}`;

    // Check if payroll sheet exists
    const existing = await sql`SELECT id FROM dental_payroll_sheets WHERE user_id = ${user_id} AND month = ${month} AND year = ${year}`;

    let sheet;
    if (existing.length) {
      const res = await sql`
        UPDATE dental_payroll_sheets 
        SET base_salary = ${base_salary}, 
            late_deductions = ${late_deductions}, 
            overtime_bonus = ${overtime_bonus}, 
            net_payout = ${net_payout}, 
            status = ${status},
            updated_at = NOW()
        WHERE id = ${existing[0].id}
        RETURNING *
      `;
      sheet = res[0];
    } else {
      const res = await sql`
        INSERT INTO dental_payroll_sheets (user_id, month, year, base_salary, late_deductions, overtime_bonus, net_payout, status)
        VALUES (${user_id}, ${month}, ${year}, ${base_salary}, ${late_deductions}, ${overtime_bonus}, ${net_payout}, ${status})
        RETURNING *
      `;
      sheet = res[0];
    }
    
    return Response.json({ sheet });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to save payroll" }, { status: 500 });
  }
}
