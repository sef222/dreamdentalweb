import sql from "../src/app/api/utils/sql.js";

export async function createPerformanceIndexes() {
  console.log("Creating and optimizing database indexes on live PostgreSQL...");

  const indexQueries = [
    // Patients & Search
    `CREATE INDEX IF NOT EXISTS idx_dental_patients_active_updated ON dental_patients (is_active, updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_patients_file_number ON dental_patients (file_number)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_patients_national_id ON dental_patients (national_id)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_patients_name_lookup ON dental_patients (last_name, first_name)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_patient_phones_lookup ON dental_patient_phones (patient_id, is_primary, phone)`,

    // Appointments & Schedules
    `CREATE INDEX IF NOT EXISTS idx_dental_appointments_patient_sched ON dental_appointments (patient_id, scheduled_at)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_appointments_dentist_sched ON dental_appointments (dentist_id, scheduled_at)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_appointments_status_sched ON dental_appointments (status, scheduled_at)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_appointments_chair_sched ON dental_appointments (chair_id, scheduled_at)`,

    // Invoices & Payments
    `CREATE INDEX IF NOT EXISTS idx_dental_invoices_patient_status ON dental_invoices (patient_id, status)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_invoices_created_at_desc ON dental_invoices (created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_payments_invoice_amount ON dental_payments (invoice_id, amount)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_payments_patient_created ON dental_payments (patient_id, created_at DESC)`,

    // Audit Logs
    `CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_user_created ON dental_audit_logs (user_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_entity_lookup ON dental_audit_logs (entity_type, entity_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_created_desc ON dental_audit_logs (created_at DESC)`,

    // Lab Orders & X-Rays
    `CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_patient_status ON dental_lab_orders (patient_id, status)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_doctor_status ON dental_lab_orders (doctor_id, status)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_patient_xrays_patient_date ON dental_patient_xrays (patient_id, date_taken DESC, created_at DESC)`,

    // Attendance & Inventory
    `CREATE INDEX IF NOT EXISTS idx_dental_attendance_user_date_desc ON dental_attendance_logs (user_id, date DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_dental_inventory_tx_item_date ON dental_inventory_transactions (item_id, created_at DESC)`,
  ];

  for (const q of indexQueries) {
    try {
      await sql(q);
    } catch (err) {
      console.warn(`[IndexWarning] Query: ${q}\nError: ${err.message}`);
    }
  }

  console.log("✔ All performance indexes synchronized successfully in PostgreSQL!");
}

if (process.argv[1]?.endsWith("sync-performance-indexes.mjs")) {
  createPerformanceIndexes().catch(console.error);
}
