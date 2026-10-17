import sql from "../src/app/api/utils/sql.js";
import { getClinicTimezone, getTodayDate, getDayRange } from "../src/app/api/utils/time-service.js";
import { syncCommissionsForInvoices } from "../src/app/api/commissions/sync/route.js";

async function populate() {
  console.log("🚀 Starting comprehensive app & dashboard data population...");

  const timezone = await getClinicTimezone();
  const todayStr = getTodayDate(timezone);
  const todayRange = getDayRange(todayStr, timezone);
  const now = new Date();

  console.log(`Clinic Timezone: ${timezone}, Today: ${todayStr}`);

  // 1. Ensure Doctors & Users
  const users = await sql`SELECT id, first_name, last_name, role_id FROM dental_users WHERE is_active = true`;
  const dentists = await sql`
    SELECT id, first_name, last_name FROM dental_users 
    WHERE role_id IN (SELECT id FROM dental_roles WHERE name = 'Dentist') AND is_active = true
  `;
  const [adminUser] = await sql`
    SELECT id FROM dental_users 
    WHERE role_id IN (SELECT id FROM dental_roles WHERE name = 'Administrator') AND is_active = true
    LIMIT 1
  `;
  const adminId = adminUser?.id || users[0]?.id;

  // 2. Ensure Chairs
  const chairs = await sql`SELECT id, name, room FROM dental_chairs WHERE is_active = true ORDER BY id`;

  // 3. Ensure Patients
  const patients = await sql`SELECT id, file_number, first_name, last_name FROM dental_patients WHERE is_active = true ORDER BY id`;

  // 4. Ensure Procedure Templates Map
  const templates = await sql`SELECT id, name, default_cost, estimated_duration_minutes FROM dental_procedure_templates WHERE is_active = true`;
  const tmplMap = new Map(templates.map(t => [t.name, t]));

  console.log(`Found: ${dentists.length} dentists, ${chairs.length} chairs, ${patients.length} patients, ${templates.length} templates.`);

  // 5. Update some patients created_at to this month so "New Patients This Month" > 0
  await sql`
    UPDATE dental_patients
    SET created_at = NOW() - INTERVAL '3 days', updated_at = NOW() - INTERVAL '3 days'
    WHERE id IN (SELECT id FROM dental_patients ORDER BY id DESC LIMIT 5)
  `;

  // 6. Delete any existing appointments scheduled strictly for TODAY to avoid duplicate clutter
  await sql`
    DELETE FROM dental_appointments
    WHERE scheduled_at >= ${todayRange.start} AND scheduled_at <= ${todayRange.end}
  `;

  // 7. Insert Today's Appointments with Realistic Slots
  // helper to construct today at H:M in clinic timezone
  function getTodayIso(hour, minute = 0) {
    const [y, m, d] = todayStr.split("-").map(Number);
    // Convert to Date in UTC that matches local H:M in Africa/Cairo (UTC+2)
    // Cairo is UTC+2 currently
    const localMs = new Date(Date.UTC(y, m - 1, d, hour, minute, 0)).getTime();
    // Offset correction:
    // Let's create an ISO string directly
    const dObj = new Date(Date.UTC(y, m - 1, d, hour - 2, minute, 0)); // Cairo is UTC+2
    return dObj.toISOString();
  }

  const todaySchedule = [
    {
      patIdx: 0, docIdx: 0, chairIdx: 0,
      hour: 8, min: 30, dur: 45, status: "completed",
      procedure: "Routine Cleaning", notes: "Routine 6-month hygiene recall",
      isPaid: true
    },
    {
      patIdx: 1, docIdx: 0, chairIdx: 1,
      hour: 9, min: 15, dur: 60, status: "completed",
      procedure: "Composite Filling", notes: "Class II cavity restoration on tooth 36",
      isPaid: true
    },
    {
      patIdx: 2, docIdx: 1, chairIdx: 2,
      hour: 10, min: 0, dur: 90, status: "in_treatment",
      procedure: "Root Canal (Molar)", notes: "Multi-canal molar endodontic treatment",
      isPaid: false
    },
    {
      patIdx: 3, docIdx: 2, chairIdx: 3,
      hour: 10, min: 45, dur: 45, status: "arrived",
      procedure: "Orthodontic Consultation", notes: "Clear aligner progress assessment",
      isPaid: false
    },
    {
      patIdx: 4, docIdx: 0, chairIdx: 0,
      hour: 11, min: 30, dur: 30, status: "arrived",
      procedure: "Dental X-rays (Full Set)", notes: "Full mouth panoramic and bitewing series",
      isPaid: false
    },
    {
      patIdx: 5, docIdx: 1, chairIdx: 2,
      hour: 12, min: 30, dur: 60, status: "scheduled",
      procedure: "Teeth Whitening (In-Office)", notes: "Professional in-office laser whitening",
      isPaid: false
    },
    {
      patIdx: 6, docIdx: 2, chairIdx: 4,
      hour: 13, min: 45, dur: 60, status: "scheduled",
      procedure: "Deep Cleaning (Scaling)", notes: "Quadrant scaling and root planing",
      isPaid: false
    },
    {
      patIdx: 7, docIdx: 0, chairIdx: 1,
      hour: 15, min: 0, dur: 90, status: "scheduled",
      procedure: "Dental Crown (Zirconia)", notes: "Permanent crown delivery and seating",
      isPaid: false
    },
    {
      patIdx: 8, docIdx: 1, chairIdx: 2,
      hour: 16, min: 0, dur: 45, status: "scheduled",
      procedure: "Simple Extraction", notes: "Non-surgical lower premolar extraction",
      isPaid: false
    },
    {
      patIdx: 9, docIdx: 2, chairIdx: 3,
      hour: 17, min: 0, dur: 45, status: "scheduled",
      procedure: "Routine Cleaning", notes: "Evening checkup and prophylaxis",
      isPaid: false
    }
  ];

  let todayApptCount = 0;
  let todayRevenue = 0;

  for (const s of todaySchedule) {
    const pat = patients[s.patIdx % patients.length];
    const doc = dentists[s.docIdx % dentists.length] || users[0];
    const chair = chairs[s.chairIdx % chairs.length] || chairs[0];
    const scheduledAt = getTodayIso(s.hour, s.min);
    const tmpl = tmplMap.get(s.procedure) || templates[0];
    const cost = Number(tmpl.default_cost || 300);

    const [appt] = await sql`
      INSERT INTO dental_appointments
        (patient_id, dentist_id, chair_id, scheduled_at, duration_minutes,
         treatment_type, status, notes, is_invoiced, created_by, created_at, updated_at)
      VALUES
        (${pat.id}, ${doc.id}, ${chair.id}, ${scheduledAt}, ${s.dur},
         ${s.procedure}, ${s.status}, ${s.notes}, ${s.isPaid}, ${adminId}, ${scheduledAt}, ${scheduledAt})
      RETURNING id
    `;

    if (appt) {
      todayApptCount++;
      // Link procedure template
      await sql`
        INSERT INTO dental_appointment_procedures
          (appointment_id, template_id, original_unit_price, discounted_unit_price, status, is_invoiced, created_at)
        VALUES
          (${appt.id}, ${tmpl.id}, ${cost}, ${cost}, ${s.status === 'completed' ? 'completed' : 'pending'}, ${s.isPaid}, ${scheduledAt})
      `;

      // If marked paid/completed, create invoice, item, and payment atomically in one transaction
      if (s.isPaid) {
        const invNum = `INV-TD-${1000 + appt.id}`;
        const taxRate = 15;
        const taxAmount = Number(((cost * taxRate) / 100).toFixed(2));
        const total = cost + taxAmount;

        const txRes = await sql.transaction((tx) => [
          tx`
            WITH inv AS (
              INSERT INTO dental_invoices
                (invoice_number, patient_id, appointment_id, subtotal, discount, discount_type,
                 tax_rate, tax_amount, total, paid_amount, status, due_date, created_by, created_at, updated_at)
              VALUES
                (${invNum}, ${pat.id}, ${appt.id}, ${cost}, 0, 'fixed',
                 ${taxRate}, ${taxAmount}, ${total}, ${total}, 'paid', ${todayStr}, ${adminId}, ${scheduledAt}, ${scheduledAt})
              RETURNING id
            ),
            item AS (
              INSERT INTO dental_invoice_items
                (invoice_id, appointment_id, description, quantity, unit_price, total, created_at)
              SELECT id, ${appt.id}, ${s.procedure}, 1, ${cost}, ${cost}, ${scheduledAt}
              FROM inv
              RETURNING id
            )
            INSERT INTO dental_payments
              (invoice_id, patient_id, amount, method, received_by, created_at)
            SELECT id, ${pat.id}, ${total}, 'card', ${adminId}, ${scheduledAt}
            FROM inv
            RETURNING invoice_id
          `,
        ]);
        const createdInvId = txRes?.[0]?.[0]?.invoice_id;
        if (createdInvId) {
          await syncCommissionsForInvoices([createdInvId]);
          todayRevenue += total;
        }
      }
    }
  }

  console.log(`   ✓ Inserted ${todayApptCount} appointments for today.`);
  console.log(`   ✓ Recorded ${todayRevenue.toFixed(2)} revenue for today.`);

  // 8. Seed Recent 7-Day Revenue Trends
  // Check if we have payments for the last 7 days; if missing days, add payments
  for (let dayOffset = 1; dayOffset <= 7; dayOffset++) {
    const dayDate = new Date(now.getTime() - dayOffset * 86400000);
    const dayDateStr = dayDate.toISOString().slice(0, 10);
    const dayDateIso = dayDate.toISOString();

    const existingDayPay = await sql`
      SELECT COUNT(*) as count FROM dental_payments
      WHERE created_at >= ${dayDateStr + " 00:00:00Z"} AND created_at <= ${dayDateStr + " 23:59:59Z"}
    `;

    if (Number(existingDayPay[0]?.count || 0) === 0) {
      const p = patients[dayOffset % patients.length];
      const amount = 850 + (dayOffset * 320);
      const invNum = `INV-D7-${1000 + dayOffset}`;

      const txRes = await sql.transaction((tx) => [
        tx`
          WITH inv AS (
            INSERT INTO dental_invoices
              (invoice_number, patient_id, subtotal, discount, discount_type,
               tax_rate, tax_amount, total, paid_amount, status, due_date, created_by, created_at, updated_at)
            VALUES
              (${invNum}, ${p.id}, ${amount}, 0, 'fixed',
               15, ${amount * 0.15}, ${amount * 1.15}, ${amount * 1.15}, 'paid', ${dayDateStr}, ${adminId}, ${dayDateIso}, ${dayDateIso})
            RETURNING id
          ),
          item AS (
            INSERT INTO dental_invoice_items
              (invoice_id, description, quantity, unit_price, total, created_at)
            SELECT id, 'Comprehensive Dental Treatment', 1, ${amount}, ${amount}, ${dayDateIso}
            FROM inv
            RETURNING id
          )
          INSERT INTO dental_payments
            (invoice_id, patient_id, amount, method, received_by, created_at)
          SELECT id, ${p.id}, ${amount * 1.15}, ${dayOffset % 2 === 0 ? 'card' : 'cash'}, ${adminId}, ${dayDateIso}
          FROM inv
          RETURNING invoice_id
        `,
      ]);
      const createdInvId = txRes?.[0]?.[0]?.invoice_id;
      if (createdInvId) {
        await syncCommissionsForInvoices([createdInvId]);
      }
    }
  }
  console.log("   ✓ Verified last 7 days revenue distribution.");

  // 9. Upcoming Appointments for Next 7 Days
  for (let dayOffset = 1; dayOffset <= 5; dayOffset++) {
    const futDate = new Date(now.getTime() + dayOffset * 86400000);
    const futDateIso = futDate.toISOString();
    const pat = patients[(dayOffset + 3) % patients.length];
    const doc = dentists[dayOffset % dentists.length] || users[0];
    const chair = chairs[dayOffset % chairs.length] || chairs[0];

    const existing = await sql`
      SELECT COUNT(*) as count FROM dental_appointments
      WHERE scheduled_at >= ${futDateIso.slice(0, 10) + " 00:00:00Z"} AND scheduled_at <= ${futDateIso.slice(0, 10) + " 23:59:59Z"}
    `;

    if (Number(existing[0]?.count || 0) === 0) {
      await sql`
        INSERT INTO dental_appointments
          (patient_id, dentist_id, chair_id, scheduled_at, duration_minutes,
           treatment_type, status, notes, is_invoiced, created_by, created_at, updated_at)
        VALUES
          (${pat.id}, ${doc.id}, ${chair.id}, ${futDateIso}, 45,
           'Composite Filling', 'confirmed', 'Follow-up appointment scheduled', false, ${adminId}, NOW(), NOW())
      `;
    }
  }
  console.log("   ✓ Verified upcoming appointments for the next 5 days.");

  // 10. Dental Chart Entries for visual charting
  const [chartCount] = await sql`SELECT count(*)::int as count FROM dental_chart_entries;`;
  if (chartCount.count < 10) {
    const conditions = [
      { tooth: "16", surface: "MOD", condition: "caries", treatment: "Composite Filling", notes: "Occlusal decay" },
      { tooth: "26", surface: "O", condition: "amalgam", treatment: "Amalgam Filling", notes: "Existing amalgam intact" },
      { tooth: "11", surface: "F", condition: "crown", treatment: "Dental Crown (Zirconia)", notes: "Full coverage ceramic" },
      { tooth: "36", surface: "DO", condition: "caries", treatment: "Inlay / Onlay", notes: "Distal decay" },
      { tooth: "46", surface: "M", condition: "missing", treatment: "Dental Implant (Fixture)", notes: "Extracted 2025" },
    ];
    for (const c of conditions) {
      await sql`
        INSERT INTO dental_chart_entries
          (patient_id, tooth_number, surface, condition, treatment, notes, recorded_by, recorded_at)
        VALUES
          (${patients[0].id}, ${c.tooth}, ${c.surface}, ${c.condition}, ${c.treatment}, ${c.notes}, ${adminId}, NOW())
      `;
    }
    console.log("   ✓ Added dental chart entries.");
  }

  console.log("\n🎉 Population complete! The dashboard and all modules are fully populated with active live data.");
}

populate().catch(console.error);
