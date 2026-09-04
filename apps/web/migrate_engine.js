import sql from './src/app/api/utils/sql.js';

async function run() {
  console.log("Running engine migration...");

  try {
    // 1. Update dental_users
    await sql`
      ALTER TABLE dental_users
      ADD COLUMN IF NOT EXISTS grace_period_minutes INTEGER DEFAULT 15,
      ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS commission_mode VARCHAR(20) DEFAULT 'none';
    `;
    console.log("Updated dental_users");

    await sql`
      ALTER TABLE dental_users
      ADD COLUMN IF NOT EXISTS base_salary NUMERIC(10, 2) DEFAULT 0;
    `;

    // 2. Update dental_attendance_logs
    await sql`
      ALTER TABLE dental_attendance_logs
      ADD COLUMN IF NOT EXISTS is_late BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS overtime_minutes INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS overridden_by INTEGER REFERENCES dental_users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS override_reason TEXT,
      ADD COLUMN IF NOT EXISTS needs_manager_review BOOLEAN DEFAULT false;
    `;
    console.log("Updated dental_attendance_logs");

    // 3. Create dental_doctor_schedules
    await sql`
      CREATE TABLE IF NOT EXISTS dental_doctor_schedules (
        id SERIAL PRIMARY KEY,
        doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
        date DATE NOT NULL,
        shift_start TEXT NOT NULL DEFAULT '09:00',
        shift_end TEXT NOT NULL DEFAULT '17:00',
        room_id INTEGER REFERENCES dental_chairs(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;
    // Create an index for faster lookup by date and doctor
    await sql`CREATE INDEX IF NOT EXISTS idx_dental_doctor_schedules_lookup ON dental_doctor_schedules (doctor_id, date);`;
    console.log("Created dental_doctor_schedules");

    // 4. Create dental_procedure_commissions
    await sql`
      CREATE TABLE IF NOT EXISTS dental_procedure_commissions (
        id SERIAL PRIMARY KEY,
        doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
        template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
        commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(doctor_id, template_id)
      );
    `;
    console.log("Created dental_procedure_commissions");

    // 5. Create dental_payroll_sheets
    await sql`
      CREATE TABLE IF NOT EXISTS dental_payroll_sheets (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
        month INTEGER NOT NULL,
        year INTEGER NOT NULL,
        base_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
        total_hours NUMERIC(12,2) NOT NULL DEFAULT 0,
        late_deductions NUMERIC(12,2) NOT NULL DEFAULT 0,
        overtime_bonus NUMERIC(12,2) NOT NULL DEFAULT 0,
        net_payout NUMERIC(12,2) NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'draft',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, month, year)
      );
    `;
    console.log("Created dental_payroll_sheets");

    // 6. Create dental_doctor_commissions
    await sql`
      CREATE TABLE IF NOT EXISTS dental_doctor_commissions (
        id SERIAL PRIMARY KEY,
        doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
        invoice_item_id INTEGER NOT NULL REFERENCES dental_invoice_items(id) ON DELETE CASCADE,
        commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;
    // Create an index for quick summing by doctor
    await sql`CREATE INDEX IF NOT EXISTS idx_dental_doctor_commissions_doc ON dental_doctor_commissions (doctor_id, status);`;
    console.log("Created dental_doctor_commissions");

    console.log("Migration complete.");
  } catch (err) {
    console.error("Migration failed", err);
    process.exit(1);
  }
}

run();
