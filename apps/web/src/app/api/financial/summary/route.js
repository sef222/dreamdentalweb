import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../utils/auth-helper.js";
import { getClinicTimezone, getMonthRange } from "../../utils/time-service.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const deniedFinancial = requirePermission(user, "view_financial");
  const deniedReports = requirePermission(user, "view_reports");
  if (deniedFinancial && deniedReports) return deniedFinancial;

  const url = new URL(request.url);
  const month = parseInt(url.searchParams.get("month"));
  const year = parseInt(url.searchParams.get("year"));

  if (!month || !year) {
    return Response.json({ error: "Month and year required" }, { status: 400 });
  }

  try {
    const timezone = await getClinicTimezone();
    const { start: startDate, end: endDate } = getMonthRange(year, month, timezone);

    // 1. Calculate Revenue from Invoices paid this month (using dental_payments date)
    const revenueRes = await sql`
      SELECT SUM(amount) as total_revenue
      FROM dental_payments
      WHERE created_at >= ${startDate} AND created_at < ${endDate}
    `;
    const totalRevenue = revenueRes.length && revenueRes[0].total_revenue ? parseFloat(revenueRes[0].total_revenue) : 0;

    // Users with view_reports but without view_financial receive ONLY totalRevenue and paymentRevenue
    const canViewFinancial = deniedFinancial === null;
    if (!canViewFinancial) {
      return Response.json({
        summary: {
          totalRevenue,
          paymentRevenue: totalRevenue,
        },
      });
    }

    // 2. Calculate Payroll & Commission cost (dental_payroll_sheets + live doctor commissions)
    const payrollRes = await sql`
      SELECT 
        COALESCE(SUM(base_salary), 0) as total_base_salary,
        COALESCE(SUM(overtime_bonus), 0) as total_overtime,
        COALESCE(SUM(late_deductions), 0) as total_deductions,
        COALESCE(SUM(net_payout), 0) as total_payroll_sheets
      FROM dental_payroll_sheets
      WHERE month = ${month} AND year = ${year} AND status IN ('approved', 'paid')
    `.catch(() => [{ total_base_salary: 0, total_overtime: 0, total_deductions: 0, total_payroll_sheets: 0 }]);

    const commissionsRes = await sql`
      SELECT COALESCE(SUM(commission_amount), 0) as total_commissions
      FROM dental_doctor_commissions
      WHERE created_at >= ${startDate} AND created_at < ${endDate}
        AND status NOT IN ('voided', 'cancelled')
    `.catch(() => [{ total_commissions: 0 }]);

    const totalBaseSalary = parseFloat(payrollRes[0].total_base_salary || 0);
    const totalCommissions = parseFloat(commissionsRes[0].total_commissions || 0);
    const totalOvertime = parseFloat(payrollRes[0].total_overtime || 0);
    const totalDeductions = parseFloat(payrollRes[0].total_deductions || 0);
    const totalPayroll = totalBaseSalary + totalCommissions + totalOvertime - totalDeductions;

    // 3. Other Operational Expenses
    const expensesRes = await sql`
      SELECT COALESCE(SUM(amount), 0) as total_expenses
      FROM dental_expenses
      WHERE expense_date >= ${startDate} AND expense_date < ${endDate}
    `.catch(() => [{ total_expenses: 0 }]);
    const totalExpenses = parseFloat(expensesRes[0].total_expenses || 0);

    // 4. Lab Management Financials (Patient Fees + / Lab Costs -)
    const labRes = await sql`
      SELECT 
        COALESCE(SUM(patient_fee), 0) as lab_patient_fees,
        COALESCE(SUM(cost), 0) as lab_costs
      FROM dental_lab_orders
      WHERE created_at >= ${startDate} AND created_at < ${endDate}
    `.catch(() => [{ lab_patient_fees: 0, lab_costs: 0 }]);

    const labPatientFees = parseFloat(labRes[0].lab_patient_fees || 0);
    const labCosts = parseFloat(labRes[0].lab_costs || 0);
    const labNetMargin = labPatientFees - labCosts;

    // totalRevenue (from dental_payments) already includes paid invoice revenue (including any billed lab fees)
    const netProfit = totalRevenue - (totalPayroll + totalExpenses + labCosts);

    return Response.json({
      summary: {
        totalRevenue,
        paymentRevenue: totalRevenue,
        labPatientFees,
        labCosts,
        labNetMargin,
        totalPayroll,
        totalBaseSalary,
        totalCommissions,
        totalOvertime,
        totalDeductions,
        totalExpenses,
        totalCosts: totalPayroll + totalExpenses + labCosts,
        netProfit
      }
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to load financial summary" }, { status: 500 });
  }
}
