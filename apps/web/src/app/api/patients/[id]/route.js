import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import { sanitizePatient } from "../../utils/money-visibility.js";

export async function GET(request, { params }) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "view_patients");
    if (denied) return denied;

    const numericId = parseInt(params.id, 10);
    if (isNaN(numericId) || numericId <= 0) {
      return Response.json({ error: "Invalid patient ID" }, { status: 400 });
    }
    const id = numericId;
    const patients = await sql`
      SELECT p.*,
        GREATEST(0, 
          COALESCE((SELECT SUM(CASE WHEN i.status IN ('paid', 'cancelled') THEN 0 ELSE GREATEST(0, i.total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0)) END) FROM dental_invoices i WHERE i.patient_id = p.id), 0)
          - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.patient_id = p.id AND dp.invoice_id IS NULL), 0)
        ) as total_outstanding,
        COALESCE((SELECT SUM(CASE WHEN i.status = 'cancelled' THEN 0 ELSE i.total END) FROM dental_invoices i WHERE i.patient_id = p.id), 0) as total_billed,
        COALESCE((
          SELECT SUM(dp.amount) 
          FROM dental_payments dp 
          WHERE dp.patient_id = p.id 
            AND (dp.invoice_id IS NULL OR EXISTS (SELECT 1 FROM dental_invoices i WHERE i.id = dp.invoice_id AND i.status != 'cancelled'))
        ), 0) as total_paid
      FROM dental_patients p WHERE p.id = ${id}
    `;
    if (!patients.length)
      return Response.json({ error: "Patient not found" }, { status: 404 });

    const patient = sanitizePatient(patients[0], user);
    const [
      phones,
      addresses,
      medical,
      dental,
      emergency,
      insurance,
      timeline,
      appointments,
      chart_entries,
      tooth_states,
    ] = await Promise.all([
      sql`SELECT * FROM dental_patient_phones WHERE patient_id = ${id} ORDER BY is_primary DESC`,
      sql`SELECT * FROM dental_patient_addresses WHERE patient_id = ${id} ORDER BY is_primary DESC`,
      sql`SELECT * FROM dental_medical_history WHERE patient_id = ${id}`,
      sql`SELECT * FROM dental_dental_history WHERE patient_id = ${id}`,
      sql`SELECT * FROM dental_emergency_contacts WHERE patient_id = ${id}`,
      sql`SELECT * FROM dental_insurance WHERE patient_id = ${id}`,
      sql`SELECT pt.*, u.first_name || ' ' || u.last_name as performed_by_name FROM dental_patient_timeline pt LEFT JOIN dental_users u ON pt.performed_by = u.id WHERE patient_id = ${id} ORDER BY event_date DESC LIMIT 50`,
      sql`SELECT a.*, u.first_name || ' ' || u.last_name as dentist_name, c.name as chair_name,
        (
          SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            'id', lo.id, 'item_name', lo.item_name, 'lab_name', lo.lab_name, 'status', lo.status
          )), '[]'::json)
          FROM dental_lab_orders lo WHERE lo.appointment_id = a.id
        ) as lab_orders,
        EXISTS (SELECT 1 FROM dental_lab_orders lo WHERE lo.appointment_id = a.id) as has_lab_order,
        EXISTS (SELECT 1 FROM dental_lab_orders lo WHERE lo.appointment_id = a.id AND lo.status = 'received') as has_lab_ready
        FROM dental_appointments a LEFT JOIN dental_users u ON a.dentist_id = u.id LEFT JOIN dental_chairs c ON a.chair_id = c.id WHERE a.patient_id = ${id} ORDER BY a.scheduled_at DESC LIMIT 10`,
      sql`SELECT h.id, h.tooth_number, 
                 COALESCE(h.new_state->>'state_type', h.previous_state->>'state_type', 'unknown') as condition,
                 COALESCE(h.new_state->>'notes', h.previous_state->>'notes', h.change_reason) as notes,
                 h.changed_at as recorded_at,
                 u.first_name || ' ' || u.last_name as recorded_by_name
          FROM dental_tooth_state_history h
          LEFT JOIN dental_users u ON h.changed_by = u.id
          WHERE h.patient_id = ${id}
          ORDER BY h.changed_at DESC`,
      sql`SELECT s.*, d.label as state_label, d.color as state_color, d.supports_surfaces, d.visual_marker
          FROM dental_tooth_states s
          LEFT JOIN dental_tooth_state_definitions d ON s.state_type = d.key
          WHERE s.patient_id = ${id} AND s.is_active = true
          ORDER BY s.created_at ASC`,
    ]);

    let family = null;
    let familyMembers = [];
    let familySuggestions = [];

    if (patient.family_id) {
      const families = await sql`SELECT * FROM dental_families WHERE id = ${patient.family_id}`;
      if (families.length) {
        family = families[0];
        familyMembers = await sql`
          SELECT p.id, p.first_name, p.last_name, p.file_number, p.date_of_birth,
                 (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as phone
          FROM dental_patients p
          WHERE p.family_id = ${patient.family_id} AND p.id != ${id}
        `;
      }
    } else {
      const primaryPhone = phones.find(p => p.is_primary)?.phone || phones[0]?.phone;
      if (primaryPhone) {
        familySuggestions = await sql`
          SELECT p.id, p.first_name, p.last_name, p.file_number, ph.phone
          FROM dental_patients p
          JOIN dental_patient_phones ph ON p.id = ph.patient_id
          WHERE p.id != ${id}
            AND p.family_id IS NULL
            AND p.is_active = true
            AND ph.phone = ${primaryPhone}
        `;
      }
    }

    return Response.json({
      patient,
      family,
      familyMembers,
      familySuggestions,
      phones,
      addresses,
      medical: medical[0] || null,
      dental: dental[0] || null,
      emergency,
      insurance,
      timeline,
      appointments,
      chart_entries,
      tooth_states,
    });
  } catch (e) {
    console.error("Get patient error:", e);
    return Response.json({ error: "Failed to load patient" }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_patients");
  if (denied) return denied;

  const numericId = parseInt(params.id, 10);
  if (isNaN(numericId) || numericId <= 0) {
    return Response.json({ error: "Invalid patient ID" }, { status: 400 });
  }
  const id = numericId;
  const old = await sql`SELECT * FROM dental_patients WHERE id = ${id}`;
  if (!old.length)
    return Response.json({ error: "Patient not found" }, { status: 404 });

  const body = await request.json();
  const {
    first_name,
    last_name,
    date_of_birth,
    gender,
    national_id,
    email,
    blood_type,
    occupation,
    referred_by,
    notes,
    medical,
    phones,
    addresses,
    emergency,
    insurance,
  } = body;

  try {
    const txResults = await sql.transaction((tx) => {
      const operations = [
        tx`
          UPDATE dental_patients SET
            first_name = COALESCE(${first_name || null}, first_name),
            last_name = COALESCE(${last_name || null}, last_name),
            date_of_birth = COALESCE(${date_of_birth || null}, date_of_birth),
            gender = COALESCE(${gender || null}, gender),
            national_id = COALESCE(${national_id !== undefined ? national_id : null}, national_id),
            email = COALESCE(${email !== undefined ? email : null}, email),
            blood_type = COALESCE(${blood_type !== undefined ? blood_type : null}, blood_type),
            occupation = COALESCE(${occupation !== undefined ? occupation : null}, occupation),
            referred_by = COALESCE(${referred_by !== undefined ? referred_by : null}, referred_by),
            notes = COALESCE(${notes !== undefined ? notes : null}, notes),
            updated_at = NOW()
          WHERE id = ${id} RETURNING *
        `,
      ];

      if (medical) {
        operations.push(
          tx`
            INSERT INTO dental_medical_history (patient_id, allergies, chronic_diseases, medications, previous_surgeries, family_history, smoking, alcohol, notes)
            VALUES (${id}, ${medical.allergies || []}, ${medical.chronic_diseases || []}, ${medical.medications || []}, ${medical.previous_surgeries || []}, ${medical.family_history || ""}, ${medical.smoking || false}, ${medical.alcohol || false}, ${medical.notes || ""})
            ON CONFLICT (patient_id) DO UPDATE SET
              allergies = EXCLUDED.allergies, chronic_diseases = EXCLUDED.chronic_diseases,
              medications = EXCLUDED.medications, previous_surgeries = EXCLUDED.previous_surgeries,
              family_history = EXCLUDED.family_history, smoking = EXCLUDED.smoking,
              alcohol = EXCLUDED.alcohol, notes = EXCLUDED.notes, updated_at = NOW()
          `
        );
      }

      if (phones) {
        operations.push(tx`DELETE FROM dental_patient_phones WHERE patient_id = ${id}`);
        if (phones.length > 0) {
          const valuesStr = phones.map((_, i) => `($${i * 4 + 1}, $${i * 4 + 2}, $${i * 4 + 3}, $${i * 4 + 4})`).join(', ');
          const flatValues = phones.flatMap(ph => [id, ph.phone, ph.label || "Mobile", ph.is_primary || false]);
          operations.push(tx(`INSERT INTO dental_patient_phones (patient_id, phone, label, is_primary) VALUES ${valuesStr}`, flatValues));
        }
      }
      if (addresses) {
        operations.push(tx`DELETE FROM dental_patient_addresses WHERE patient_id = ${id}`);
        if (addresses.length > 0) {
          const valuesStr = addresses.map((_, i) => `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`).join(', ');
          const flatValues = addresses.flatMap(addr => [id, addr.address, addr.city || "", addr.country || "Saudi Arabia", addr.is_primary || false]);
          operations.push(tx(`INSERT INTO dental_patient_addresses (patient_id, address, city, country, is_primary) VALUES ${valuesStr}`, flatValues));
        }
      }
      if (emergency !== undefined) {
        operations.push(tx`DELETE FROM dental_emergency_contacts WHERE patient_id = ${id}`);
        if (emergency && emergency.length > 0) {
          const valuesStr = emergency.map((_, i) => `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`).join(', ');
          const flatValues = emergency.flatMap(ec => [id, ec.name, ec.relationship || "", ec.phone, ec.email || ""]);
          operations.push(tx(`INSERT INTO dental_emergency_contacts (patient_id, name, relationship, phone, email) VALUES ${valuesStr}`, flatValues));
        }
      }
      if (insurance !== undefined) {
        operations.push(tx`DELETE FROM dental_insurance WHERE patient_id = ${id}`);
        if (insurance && (insurance.provider || insurance.policy_number || insurance.group_number || insurance.coverage_notes)) {
          operations.push(
            tx`
              INSERT INTO dental_insurance (patient_id, provider, policy_number, group_number, coverage_notes)
              VALUES (${id}, ${insurance.provider || null}, ${insurance.policy_number || null}, ${insurance.group_number || null}, ${insurance.coverage_notes || null})
            `
          );
        }
      }

      return operations;
    });
    const updated = txResults[0] || [];

    await logAudit(
      user.id,
      "UPDATE_PATIENT",
      "patient",
      parseInt(id),
      old[0],
      updated[0],
      request,
    );
    return Response.json({ patient: updated[0] });
  } catch (e) {
    console.error("Update patient error:", e);
    return Response.json(
      { error: "Failed to update patient" },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "delete_patients");
    if (denied) return denied;

    const numericId = parseInt(params.id, 10);
    if (isNaN(numericId) || numericId <= 0) {
      return Response.json({ error: "Invalid patient ID" }, { status: 400 });
    }
    const id = numericId;
    const old = await sql`SELECT * FROM dental_patients WHERE id = ${id}`;
    if (!old.length)
      return Response.json({ error: "Patient not found" }, { status: 404 });

    await sql`UPDATE dental_patients SET is_active = false, updated_at = NOW() WHERE id = ${id}`;
    await logAudit(
      user.id,
      "DELETE_PATIENT",
      "patient",
      parseInt(id),
      old[0],
      null,
      request,
    );
    return Response.json({ success: true });
  } catch (e) {
    console.error("Delete patient error:", e);
    return Response.json({ error: "Failed to delete patient" }, { status: 500 });
  }
}
