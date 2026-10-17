import sql from "../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../utils/auth-helper.js";
import { getClinicTimezone, getMonthRange } from "../utils/time-service.js";
import { runCommissionsHardeningMigration } from "../utils/migration.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["view_financial", "edit_financial"], request);
  if (denied) return denied;

  const url = new URL(request.url);
  const month = parseInt(url.searchParams.get("month"));
  const year = parseInt(url.searchParams.get("year"));
  const userId = url.searchParams.get("user_id");

  if (!month || !year) {
    return Response.json({ error: "Month and year are required" }, { status: 400 });
  }

  try {
    await runCommissionsHardeningMigration();
    const timezone = await getClinicTimezone();
    const { start: startDate, end: endDate } = getMonthRange(year, month, timezone);
    // We will generate the payroll report for all users or a specific user
    let usersQuery = sql`
      SELECT u.id, u.first_name, u.last_name, u.is_active, r.name as role_name, u.employment_type, u.base_salary, u.commission_mode 
      FROM dental_users u
      LEFT JOIN dental_roles r ON u.role_id = r.id
      WHERE u.is_active = true
         OR EXISTS (
           SELECT 1 FROM dental_doctor_commissions c
           WHERE c.doctor_id = u.id
             AND c.status = 'pending'
         )
         OR EXISTS (
           SELECT 1 FROM dental_payroll_sheets ps
           WHERE ps.user_id = u.id
             AND ps.month = ${month}
             AND ps.year = ${year}
             AND ps.status IN ('draft', 'approved')
         )
    `;
    if (userId) {
      usersQuery = sql`
        SELECT u.id, u.first_name, u.last_name, u.is_active, r.name as role_name, u.employment_type, u.base_salary, u.commission_mode 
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
    const [allComms, allAttendance, allCommDetails] = await Promise.all([
      empIds.length > 0
        ? sql`
            SELECT doctor_id, SUM(commission_amount) as total 
            FROM dental_doctor_commissions 
            WHERE doctor_id = ANY(${empIds}::int[]) 
              AND status NOT IN ('voided', 'cancelled')
              AND created_at >= ${startDate} AND created_at < ${endDate}
            GROUP BY doctor_id
          `
        : [],
      empIds.length > 0
        ? sql`
            SELECT user_id, clock_in_time, clock_out_time, is_late, overtime_minutes 
            FROM dental_attendance_logs 
            WHERE user_id = ANY(${empIds}::int[]) AND clock_in_time >= ${startDate} AND clock_in_time < ${endDate} AND status = 'COMPLETED'
          `
        : [],
      empIds.length > 0
        ? Promise.resolve(
            sql`
              SELECT
                c.id, c.doctor_id, c.invoice_item_id, c.commission_amount, c.commission_rate,
                c.status, c.voided_at, c.void_reason, c.reversal_of_id, c.created_at, c.updated_at,
                ii.description as item_description, ii.source_type, ii.source_id,
                ii.appointment_id, ii.treatment_plan_id, ii.total as item_total,
                i.id as invoice_id, i.invoice_number, i.status as invoice_status, i.total as invoice_total,
                COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0) as invoice_paid_amount,
                COALESCE((SELECT SUM(lo2.cost) FROM dental_lab_orders lo2 WHERE lo2.invoice_id = i.id), 0) as invoice_lab_costs,
                lo.id as lab_order_id, lo.item_name as lab_item_name, lo.lab_name,
                lo.patient_fee as lab_patient_fee, lo.cost as lab_cost
              FROM dental_doctor_commissions c
              LEFT JOIN dental_invoice_items ii ON c.invoice_item_id = ii.id
              LEFT JOIN dental_invoices i ON ii.invoice_id = i.id
              LEFT JOIN dental_lab_orders lo ON (ii.source_type = 'lab_order' AND ii.source_id = lo.id)
              WHERE c.doctor_id = ANY(${empIds}::int[])
                AND c.created_at >= ${startDate} AND c.created_at < ${endDate}
              ORDER BY c.created_at DESC, c.id DESC
            `
          ).catch((err) => {
            console.error("GET payroll commission details error:", err);
            return [];
          })
        : [],
    ]);

    const commsByDoctor = new Map();
    for (const c of allComms) {
      commsByDoctor.set(c.doctor_id, parseFloat(c.total) || 0);
    }

    const detailsByDoctor = new Map();
    for (const row of allCommDetails || []) {
      const isLab = row.source_type === "lab_order" || Boolean(row.lab_order_id);
      const grossItem = isLab
        ? parseFloat(row.lab_patient_fee != null ? row.lab_patient_fee : row.item_total || 0)
        : parseFloat(row.item_total || 0);
      const labCostDeduction = isLab ? parseFloat(row.lab_cost || 0) : 0;
      const commissionableBase = Math.max(0, parseFloat((grossItem - labCostDeduction).toFixed(2)));
      const rate = parseFloat(row.commission_rate || 0);
      const fullCommission = parseFloat(((commissionableBase * rate) / 100).toFixed(2));
      const invTotal = parseFloat(row.invoice_total || 0);
      const rawPaid = parseFloat(row.invoice_paid_amount || 0);
      const effectivePaid = row.invoice_status === "paid" ? Math.max(invTotal, rawPaid) : rawPaid;
      const invLabCosts = parseFloat(row.invoice_lab_costs || 0);
      const cashAfterLab = Math.max(0, parseFloat((effectivePaid - invLabCosts).toFixed(2)));
      const nonLabPool = Math.max(0, parseFloat((invTotal - invLabCosts).toFixed(2)));
      const collectionRatio =
        row.invoice_status === "paid"
          ? 1
          : nonLabPool > 0
            ? Math.min(1, parseFloat((cashAfterLab / nonLabPool).toFixed(4)))
            : 0;
      const commAmount = parseFloat(row.commission_amount || 0);
      const isVoided = row.status === "voided" || row.status === "cancelled";
      const payableAmount = isVoided ? 0 : commAmount;

      const entry = {
        id: row.id,
        doctor_id: row.doctor_id,
        invoice_item_id: row.invoice_item_id,
        source_type: row.source_type || (row.lab_order_id ? "lab_order" : row.appointment_id ? "procedure" : row.treatment_plan_id ? "treatment_plan_item" : "custom"),
        source_id: row.source_id || row.lab_order_id || row.appointment_id || row.treatment_plan_id || row.invoice_item_id || null,
        description: row.item_description || (row.lab_item_name ? `Lab Work: ${row.lab_item_name}` : "Clinical Procedure"),
        invoice_id: row.invoice_id || null,
        invoice_number: row.invoice_number || (row.invoice_id ? `INV-${row.invoice_id}` : null),
        invoice_status: row.invoice_status || null,
        invoice_total: invTotal,
        invoice_paid_amount: effectivePaid,
        gross_item_amount: grossItem,
        lab_cost_deduction: labCostDeduction,
        commissionable_base: commissionableBase,
        commission_rate: rate,
        full_commission_amount: fullCommission,
        waterfall_lab_cost_pool: invLabCosts,
        waterfall_cash_after_lab: cashAfterLab,
        waterfall_non_lab_pool: nonLabPool,
        waterfall_collection_ratio: collectionRatio,
        commission_amount: commAmount,
        payable_amount: payableAmount,
        status: row.status,
        voided_at: row.voided_at || null,
        void_reason: row.void_reason || null,
        reversal_of_id: row.reversal_of_id || null,
        created_at: row.created_at,
      };
      const list = detailsByDoctor.get(row.doctor_id) || [];
      list.push(entry);
      detailsByDoctor.set(row.doctor_id, list);
    }

    const attendanceByUser = new Map();
    for (const a of allAttendance) {
      const list = attendanceByUser.get(a.user_id) || [];
      list.push(a);
      attendanceByUser.set(a.user_id, list);
    }

    const payrolls = [];

    for (const emp of employees) {
      const breakdown = detailsByDoctor.get(emp.id) || [];
      const breakdownPayableSum = parseFloat(
        breakdown.reduce((sum, item) => sum + item.payable_amount, 0).toFixed(2)
      );
      let totalCommission = 0;
      if (emp.commission_mode && emp.commission_mode !== 'none') {
        totalCommission =
          breakdown.length > 0
            ? breakdownPayableSum
            : parseFloat((commsByDoctor.get(emp.id) || 0).toFixed(2));
      } else if (breakdown.length > 0) {
        totalCommission = breakdownPayableSum;
      }

      const commissionSummary = {
        payable_total: totalCommission,
        accrued_gross: parseFloat(
          breakdown
            .filter((it) => it.status !== "voided" && it.status !== "cancelled" && it.status !== "reversed" && it.commission_amount > 0)
            .reduce((sum, it) => sum + it.commission_amount, 0)
            .toFixed(2)
        ),
        reversals_total: parseFloat(
          breakdown
            .filter((it) => it.status === "reversed" || it.commission_amount < 0)
            .reduce((sum, it) => sum + it.commission_amount, 0)
            .toFixed(2)
        ),
        voided_total: parseFloat(
          breakdown
            .filter((it) => it.status === "voided" || it.status === "cancelled")
            .reduce((sum, it) => sum + Math.abs(it.commission_amount), 0)
            .toFixed(2)
        ),
        entry_count: breakdown.length,
      };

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
          is_active: emp.is_active !== false,
          is_inactive: emp.is_active === false,
          status_label: emp.is_active === false ? "inactive" : "active",
          role_name: emp.role_name,
          commissions: totalCommission,
          commission_breakdown: breakdown,
          commission_summary: commissionSummary,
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
        is_active: emp.is_active !== false,
        is_inactive: emp.is_active === false,
        status_label: emp.is_active === false ? "inactive" : "active",
        role_name: emp.role_name,
        month,
        year,
        base_salary: baseSalary,
        total_hours: totalHours,
        late_deductions: lateDeductions,
        overtime_bonus: 0,
        commissions: totalCommission,
        commission_breakdown: breakdown,
        commission_summary: commissionSummary,
        net_payout: netPayout,
        status: 'draft'
      });
    }

    return Response.json({
      payrolls,
      period: { month, year, timezone, start: startDate, end: endDate },
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to generate payroll" }, { status: 500 });
  }
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial", request);
  if (denied) return denied;

  try {
    const { user_id, month, year, base_salary, late_deductions, overtime_bonus, net_payout, status } = await request.json();
    const timezone = await getClinicTimezone();
    const { start: startDate, end: endDate } = getMonthRange(Number(year), Number(month), timezone);

    const existing = await sql`SELECT * FROM dental_payroll_sheets WHERE user_id = ${user_id} AND month = ${month} AND year = ${year}`;
    const isReopeningPaidSheet = Boolean(existing.length && existing[0].status === "paid" && status !== "paid");

    const txResults = await sql.transaction((tx) => {
      const operations = [
        tx`UPDATE dental_users SET base_salary = ${base_salary}, updated_at = NOW() WHERE id = ${user_id}`,
      ];

      if (existing.length) {
        operations.push(tx`
          UPDATE dental_payroll_sheets 
          SET base_salary = ${base_salary}, 
              late_deductions = ${late_deductions}, 
              overtime_bonus = ${overtime_bonus}, 
              net_payout = ${net_payout}, 
              status = ${status},
              updated_at = NOW()
          WHERE id = ${existing[0].id}
          RETURNING *
        `);
      } else {
        operations.push(tx`
          INSERT INTO dental_payroll_sheets (user_id, month, year, base_salary, late_deductions, overtime_bonus, net_payout, status)
          VALUES (${user_id}, ${month}, ${year}, ${base_salary}, ${late_deductions}, ${overtime_bonus}, ${net_payout}, ${status})
          RETURNING *
        `);
      }

      if (status === "paid") {
        operations.push(tx`
          UPDATE dental_doctor_commissions
          SET status = 'paid', updated_at = NOW()
          WHERE doctor_id = ${user_id}
            AND status = 'pending'
            AND created_at >= ${startDate} AND created_at < ${endDate}
        `);
      } else if (isReopeningPaidSheet) {
        operations.push(tx`
          UPDATE dental_doctor_commissions
          SET status = 'pending', updated_at = NOW()
          WHERE doctor_id = ${user_id}
            AND status = 'paid'
            AND created_at >= ${startDate} AND created_at < ${endDate}
          RETURNING id, commission_amount
        `);
      }

      return operations;
    });

    const sheet = txResults[1]?.[0] || null;

    if (isReopeningPaidSheet) {
      const flippedRows = Array.isArray(txResults[2]) ? txResults[2] : [];
      const flippedCount = flippedRows.length;
      const flippedSum = parseFloat(
        flippedRows.reduce((sum, r) => sum + (parseFloat(r.commission_amount) || 0), 0).toFixed(2)
      );
      await logAudit(
        user.id,
        "REOPEN_PAID_PAYROLL_SHEET",
        "payroll_sheet",
        sheet?.id || existing[0]?.id || null,
        existing[0] || null,
        {
          doctor_id: Number(user_id),
          user_id: Number(user_id),
          month: Number(month),
          year: Number(year),
          previous_status: existing[0].status,
          new_status: status,
          commissions_flipped_count: flippedCount,
          commissions_flipped_sum: flippedSum,
        },
        request,
      );
    }

    await logAudit(
      user.id,
      "SAVE_PAYROLL",
      "payroll_sheet",
      sheet?.id || existing[0]?.id || null,
      existing[0] || null,
      sheet,
      request,
    );
    
    return Response.json({ sheet });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to save payroll" }, { status: 500 });
  }
}
