import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_patients");
  if (denied) return denied;

  const url = new URL(request.url);
  const search = url.searchParams.get("search") || "";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get("limit") || "20", 10) || 20));
  const offset = (page - 1) * limit;

  try {
    let patients, total;
    if (search) {
      const s = `%${search}%`;
      patients = await sql`
        SELECT p.*, 
          (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as primary_phone,
          (SELECT COUNT(*) FROM dental_appointments WHERE patient_id = p.id) as appointment_count,
          GREATEST(0, COALESCE((SELECT SUM(CASE WHEN i.status IN ('paid', 'cancelled') THEN 0 ELSE GREATEST(0, i.total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0)) END) FROM dental_invoices i WHERE i.patient_id = p.id), 0) - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.patient_id = p.id AND dp.invoice_id IS NULL), 0)) as total_outstanding
         FROM dental_patients p
         WHERE p.is_active = true AND (
           LOWER(p.first_name || ' ' || p.last_name) LIKE LOWER(${s})
           OR p.file_number LIKE ${s}
           OR p.national_id LIKE ${s}
           OR EXISTS (SELECT 1 FROM dental_patient_phones WHERE patient_id = p.id AND phone LIKE ${s})
         )
         ORDER BY p.updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      const t = await sql`
        SELECT COUNT(*) FROM dental_patients p
         WHERE p.is_active = true AND (
           LOWER(p.first_name || ' ' || p.last_name) LIKE LOWER(${s})
           OR p.file_number LIKE ${s}
           OR p.national_id LIKE ${s}
           OR EXISTS (SELECT 1 FROM dental_patient_phones WHERE patient_id = p.id AND phone LIKE ${s})
         )
      `;
      total = parseInt(t[0].count);
    } else {
      patients = await sql`
        SELECT p.*, 
          (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as primary_phone,
          (SELECT COUNT(*) FROM dental_appointments WHERE patient_id = p.id) as appointment_count,
          GREATEST(0, COALESCE((SELECT SUM(CASE WHEN i.status IN ('paid', 'cancelled') THEN 0 ELSE GREATEST(0, i.total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0)) END) FROM dental_invoices i WHERE i.patient_id = p.id), 0) - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.patient_id = p.id AND dp.invoice_id IS NULL), 0)) as total_outstanding
         FROM dental_patients p WHERE p.is_active = true
         ORDER BY p.updated_at DESC LIMIT ${limit} OFFSET ${offset}
      `;
      const t =
        await sql`SELECT COUNT(*) FROM dental_patients WHERE is_active = true`;
      total = parseInt(t[0].count);
    }

    const canViewFinancial =
      user.role_name === "Administrator" ||
      (user.permissions && user.permissions.includes("view_financial"));
    if (!canViewFinancial) {
      for (const p of patients) {
        delete p.total_outstanding;
      }
    }

    return Response.json({ patients, total, page, limit });
  } catch(e) {
    console.error("GET patients error:", e);
    return Response.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_patients");
  if (denied) return denied;

  try {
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
      phones,
      addresses,
    } = body;

    if (!first_name || !last_name)
      return Response.json(
        { error: "First and last name required" },
        { status: 400 },
      );

    // Generate file number atomically using sequence or max numeric ID
    let patient = null;
    let attempts = 0;
    const maxAttempts = 5;

    while (!patient && attempts < maxAttempts) {
      attempts++;
      let fileNum;

      try {
        const seqRes = await sql`SELECT nextval('dental_patient_file_seq') as seq`;
        fileNum = `PAT-${String(seqRes[0].seq).padStart(4, "0")}`;
      } catch {
        const maxResult = await sql`
          SELECT MAX(NULLIF(regexp_replace(file_number, '\\D', '', 'g'), '')::INTEGER) as max_num 
          FROM dental_patients
        `;
        const nextNum = (maxResult[0]?.max_num || 0) + attempts;
        fileNum = `PAT-${String(nextNum).padStart(4, "0")}`;
      }

      try {
        patient = await sql`
          INSERT INTO dental_patients (file_number, first_name, last_name, date_of_birth, gender, national_id, email, blood_type, occupation, referred_by, notes, created_by)
          VALUES (${fileNum}, ${first_name}, ${last_name}, ${date_of_birth || null}, ${gender || null}, ${national_id || null}, ${email || null}, ${blood_type || null}, ${occupation || null}, ${referred_by || null}, ${notes || null}, ${user.id})
          RETURNING *
        `;
      } catch (insertErr) {
        // If unique constraint collision occurs, loop and retry with next number
        if (insertErr.code === "23505" && attempts < maxAttempts) {
          continue;
        }
        throw insertErr;
      }
    }

    if (!patient || !patient.length) {
      throw new Error("Failed to allocate unique patient file number");
    }

    const pid = patient[0].id;

    if (phones && phones.length) {
      const valuesStr = phones.map((_, i) => `($${i * 4 + 1}, $${i * 4 + 2}, $${i * 4 + 3}, $${i * 4 + 4})`).join(', ');
      const flatValues = phones.flatMap(ph => [pid, ph.phone, ph.label || "Mobile", ph.is_primary || false]);
      await sql(`INSERT INTO dental_patient_phones (patient_id, phone, label, is_primary) VALUES ${valuesStr}`, flatValues);
    }

    if (addresses && addresses.length) {
      const valuesStr = addresses.map((_, i) => `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`).join(', ');
      const flatValues = addresses.flatMap(addr => [pid, addr.address, addr.city || "", addr.country || "Saudi Arabia", addr.is_primary || false]);
      await sql(`INSERT INTO dental_patient_addresses (patient_id, address, city, country, is_primary) VALUES ${valuesStr}`, flatValues);
    }

    // Create medical history record
    await sql`INSERT INTO dental_medical_history (patient_id, allergies, chronic_diseases, medications) VALUES (${pid}, '{}', '{}', '{}') ON CONFLICT (patient_id) DO NOTHING`;

    await logAudit(
      user.id,
      "CREATE_PATIENT",
      "patient",
      pid,
      null,
      patient[0],
      request,
    );

    return Response.json({ patient: patient[0] }, { status: 201 });
  } catch (e) {
    console.error("Create patient error:", e);
    return Response.json(
      { error: "Failed to create patient" },
      { status: 500 },
    );
  }
}
