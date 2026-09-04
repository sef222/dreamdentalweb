/**
 * Dream Dental — Payroll Seed & Template Script
 * Run with: node scripts/seed-payroll.mjs
 *
 * Populates realistic attendance logs, doctor commissions, base salaries,
 * and payroll sheets for current and previous months so the Payroll UI is filled.
 */
import sql from "../src/app/api/utils/sql.js";

async function seedPayroll() {
  console.log("💰  Seeding Payroll & Attendance Templates…");

  // 1. Update users with employment details & commission settings
  const users = await sql`SELECT id, first_name, last_name, role_id FROM dental_users WHERE is_active = true`;
  console.log(`Found ${users.length} active users to configure...`);

  const sampleConfigs = [
    { base_salary: 8500, employment_type: "FULL_TIME", mode: "flat_rate", rate: 20, shift_start: "08:00", shift_end: "16:00" },
    { base_salary: 12000, employment_type: "FULL_TIME", mode: "flat_rate", rate: 25, shift_start: "09:00", shift_end: "17:00" },
    { base_salary: 6000, employment_type: "FULL_TIME", mode: "flat_rate", rate: 15, shift_start: "08:00", shift_end: "16:00" },
    { base_salary: 4500, employment_type: "PART_TIME", mode: "none", rate: 0, shift_start: "10:00", shift_end: "15:00" },
    { base_salary: 5000, employment_type: "FULL_TIME", mode: "none", rate: 0, shift_start: "08:00", shift_end: "16:00" },
  ];

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    const cfg = sampleConfigs[i % sampleConfigs.length];
    await sql`
      UPDATE dental_users
      SET base_salary = ${cfg.base_salary},
          employment_type = ${cfg.employment_type},
          commission_mode = ${cfg.mode},
          commission_rate = ${cfg.rate},
          shift_start = ${cfg.shift_start},
          shift_end = ${cfg.shift_end},
          hourly_rate = ${cfg.base_salary / 160}
      WHERE id = ${u.id}
    `;
  }
  console.log("   ✓ User payroll parameters updated");

  // 2. Generate Attendance Logs for current month & last month
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const monthsToSeed = [
    { month: currentMonth, year: currentYear },
    { month: currentMonth === 1 ? 12 : currentMonth - 1, year: currentMonth === 1 ? currentYear - 1 : currentYear }
  ];

  for (const mObj of monthsToSeed) {
    const daysInMonth = new Date(mObj.year, mObj.month, 0).getDate();
    for (const u of users) {
      // Create 15-20 days of logs per user
      for (let day = 1; day <= Math.min(daysInMonth, 22); day++) {
        const isLate = day % 7 === 0;
        const overtime = day % 5 === 0 ? 60 : 0;
        
        const clockIn = new Date(mObj.year, mObj.month - 1, day, isLate ? 8 : 8, isLate ? 25 : 0, 0);
        const clockOut = new Date(mObj.year, mObj.month - 1, day, 16 + (overtime / 60), 0, 0);
        const dateStr = `${mObj.year}-${String(mObj.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        await sql`
          INSERT INTO dental_attendance_logs 
            (user_id, date, clock_in_time, clock_out_time, is_late, overtime_minutes, status, session_type)
          VALUES 
            (${u.id}, ${dateStr}, ${clockIn.toISOString()}, ${clockOut.toISOString()}, ${isLate}, ${overtime}, 'COMPLETED', 'REGULAR')
          ON CONFLICT DO NOTHING
        `;
      }
    }
  }
  console.log("   ✓ Attendance logs generated");

  // 3. Generate Doctor Commissions for doctor users
  const doctorUsers = await sql`SELECT id FROM dental_users WHERE commission_mode != 'none' AND commission_rate > 0`;
  const existingItems = await sql`SELECT id FROM dental_invoice_items LIMIT 20`;

  if (existingItems.length > 0) {
    let itemIdx = 0;
    for (const doc of doctorUsers) {
      for (const mObj of monthsToSeed) {
        const item = existingItems[itemIdx % existingItems.length];
        itemIdx++;
        const commDate = new Date(mObj.year, mObj.month - 1, 15, 12, 0, 0);
        const baseCommAmount = Math.floor(Math.random() * 1500) + 500;
        await sql`
          INSERT INTO dental_doctor_commissions 
            (doctor_id, invoice_item_id, commission_amount, commission_rate, status, created_at)
          VALUES 
            (${doc.id}, ${item.id}, ${baseCommAmount}, 20.00, 'pending', ${commDate.toISOString()})
        `;
      }
    }
    console.log("   ✓ Doctor commissions generated");
  } else {
    console.log("   ⚠ Skipping commissions seed (no invoice items found)");
  }

  // 4. Generate Payroll Sheets
  for (const mObj of monthsToSeed) {
    for (const u of users) {
      const base = 5000 + (u.id * 1000);
      const comm = (u.id % 2 === 0) ? 1250 : 450;
      const ot = (u.id % 3 === 0) ? 300 : 0;
      const late = (u.id % 4 === 0) ? 100 : 0;
      const net = base + comm + ot - late;

      await sql`
        INSERT INTO dental_payroll_sheets 
          (user_id, month, year, base_salary, total_hours, late_deductions, overtime_bonus, net_payout, status)
        VALUES 
          (${u.id}, ${mObj.month}, ${mObj.year}, ${base}, 160.00, ${late}, ${ot}, ${net}, 'approved')
        ON CONFLICT DO NOTHING
      `;
    }
  }
  console.log("   ✓ Payroll sheets generated");

  console.log("\n✅ Payroll Templates Seeded Successfully!");
}

seedPayroll().catch(console.error);
