import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

let activeSyncPromise = null;

export async function syncCommissionsForInvoices(targetInvoiceIds = null, options = {}) {
  if (activeSyncPromise) {
    try {
      await activeSyncPromise;
    } catch {}
  }

  const runSync = async () => {
    // Find all invoices that are paid, partial, or have recorded payments and need commission processing
    let unpaidInvoices;
    if (Array.isArray(targetInvoiceIds) && targetInvoiceIds.length > 0) {
      unpaidInvoices = await sql`
        SELECT id, status, appointment_id, treatment_plan_id, created_by, total, created_at
        FROM dental_invoices 
        WHERE id = ANY(${targetInvoiceIds.map(Number)}::int[])
          AND (status = 'paid' OR status = 'partial' OR status = 'partially_paid' OR (paid_amount > 0 AND status != 'cancelled'))
      `;
    } else if (options.month && options.year) {
      unpaidInvoices = await sql`
        SELECT id, status, appointment_id, treatment_plan_id, created_by, total, created_at
        FROM dental_invoices 
        WHERE (status = 'paid' OR status = 'partial' OR status = 'partially_paid' OR (paid_amount > 0 AND status != 'cancelled'))
          AND (
            commissions_processed = false 
            OR commissions_processed IS NULL
            OR id IN (
              SELECT ii.invoice_id 
              FROM dental_invoice_items ii
              LEFT JOIN dental_doctor_commissions c ON c.invoice_item_id = ii.id AND c.status NOT IN ('voided', 'cancelled')
              WHERE c.id IS NULL
            )
            OR id IN (
              SELECT invoice_id FROM dental_payments 
              WHERE invoice_id IS NOT NULL 
                AND EXTRACT(MONTH FROM created_at) = ${options.month} 
                AND EXTRACT(YEAR FROM created_at) = ${options.year}
            )
          )
      `;
    } else {
      unpaidInvoices = await sql`
        SELECT id, status, appointment_id, treatment_plan_id, created_by, total, created_at
        FROM dental_invoices 
        WHERE (status = 'paid' OR status = 'partial' OR status = 'partially_paid' OR (paid_amount > 0 AND status != 'cancelled'))
          AND (
            commissions_processed = false 
            OR commissions_processed IS NULL
            OR id IN (
              SELECT ii.invoice_id 
              FROM dental_invoice_items ii
              LEFT JOIN dental_doctor_commissions c ON c.invoice_item_id = ii.id AND c.status NOT IN ('voided', 'cancelled')
              WHERE c.id IS NULL
            )
          )
      `;
    }

    let generatedCount = 0;
    const doctorCache = new Map();
    const specRateCache = new Map();

    for (const inv of unpaidInvoices || []) {
      const invoice_id = inv.id;
      
      const items = await sql`SELECT * FROM dental_invoice_items WHERE invoice_id = ${invoice_id}`;
      
      // Collect all unique appointment_ids from items and invoice
      const allAppointmentIds = new Set();
      for (const item of items) {
        if (item.appointment_id) allAppointmentIds.add(item.appointment_id);
      }
      if (inv.appointment_id) allAppointmentIds.add(inv.appointment_id);
      
      // Get dentist from appointments in one query
      let appointmentDoctors = {};
      if (allAppointmentIds.size > 0) {
        const appts = await sql`SELECT id, dentist_id FROM dental_appointments WHERE id = ANY(${[...allAppointmentIds]})`;
        for (const a of appts) {
          if (a.dentist_id) appointmentDoctors[a.id] = a.dentist_id;
        }
      }

      // 1. Fetch total cash collected and latest payment allocation time on this invoice
      const payRows = await sql`
        SELECT COALESCE(SUM(amount), 0) as paid_amount, MAX(created_at) as latest_payment_at
        FROM dental_payments
        WHERE invoice_id = ${invoice_id}
      `;
      const recordedPaid = parseFloat(payRows[0]?.paid_amount || 0);
      const latestPaymentAt = payRows[0]?.latest_payment_at || inv.created_at || new Date();
      const invoiceTotal = parseFloat(inv.total || 0);
      const totalPaid = inv.status === "paid" ? Math.max(invoiceTotal, recordedPaid) : recordedPaid;

      // 2. Fetch lab orders linked to this invoice or referenced by items
      const labOrders = await sql`
        SELECT id, doctor_id, patient_fee, cost
        FROM dental_lab_orders
        WHERE invoice_id = ${invoice_id}
      `;
      const labOrdersById = new Map();
      for (const lo of labOrders) {
        labOrdersById.set(Number(lo.id), lo);
      }

      const missingLabIds = items
        .filter((it) => (it.source_type === "lab_order" || it.lab_order_id) && (it.source_id || it.lab_order_id))
        .map((it) => Number(it.source_id || it.lab_order_id))
        .filter((id) => !isNaN(id) && !labOrdersById.has(id));

      if (missingLabIds.length > 0) {
        const extraLabs = await sql`
          SELECT id, doctor_id, patient_fee, cost
          FROM dental_lab_orders
          WHERE id = ANY(${missingLabIds}::int[])
        `;
        for (const lo of extraLabs) {
          labOrdersById.set(Number(lo.id), lo);
        }
      }

      // Calculate total lab production cost across all invoice lab orders
      let totalLabCosts = 0;
      for (const lo of labOrdersById.values()) {
        totalLabCosts += parseFloat(lo.cost || 0);
      }

      // Waterfall: collections first recover lab costs in full
      const cashForCommissions = Math.max(0, totalPaid - totalLabCosts);
      const totalNonLabPool = Math.max(0, invoiceTotal - totalLabCosts);

      let fractionCollected = 1.0;
      if (inv.status !== "paid" && totalPaid < invoiceTotal) {
        fractionCollected = totalNonLabPool > 0 ? Math.min(1.0, cashForCommissions / totalNonLabPool) : 0;
      }

      const commissionsToInsert = [];
      const commissionsToUpdate = [];

      for (const item of items) {
        let doctorId = null;
        let templateId = item.template_id || null;
        let commissionableBase = parseFloat(item.total || 0);

        const isLabOrder = item.source_type === "lab_order" || Boolean(item.lab_order_id);
        const labOrderId = isLabOrder ? Number(item.source_id || item.lab_order_id) : null;

        if (isLabOrder && labOrderId && labOrdersById.has(labOrderId)) {
          // APPROVED POLICY: Lab commission base is (patient_fee - lab_cost).
          // Credit ONLY the lab order's assigned clinician (lo.doctor_id).
          // Treatment plan lead does NOT receive commission for this lab work.
          // Never fall back to invoice creator.
          const lo = labOrdersById.get(labOrderId);
          if (!lo || !lo.doctor_id) continue;
          doctorId = lo.doctor_id;

          const pFee = parseFloat(lo.patient_fee != null ? lo.patient_fee : item.total || 0);
          const lCost = parseFloat(lo.cost || 0);
          const netBase = Math.max(0, pFee - lCost);
          if (netBase <= 0) continue;
          commissionableBase = netBase;
        } else {
          // 1. Try procedure link if source_type is procedure
          if (item.source_type === "procedure" && item.source_id) {
            const procRows = await sql`
              SELECT ap.appointment_id, ap.template_id, a.dentist_id
              FROM dental_appointment_procedures ap
              JOIN dental_appointments a ON ap.appointment_id = a.id
              WHERE ap.id = ${item.source_id}
              LIMIT 1
            `;
            if (procRows.length) {
              if (!doctorId) doctorId = procRows[0].dentist_id;
              if (!templateId) templateId = procRows[0].template_id;
            }
          }

          // 2. Try treatment plan item link if source_type is treatment_plan_item
          if ((item.source_type === "treatment_plan_item" || item.source_type === "treatment_plan") && item.source_id) {
            const tpiRows = await sql`
              SELECT tpi.template_id, tpi.appointment_id, tp.dentist_id as plan_dentist_id, tp.approved_by, a.dentist_id as appt_dentist_id
              FROM dental_treatment_plan_items tpi
              LEFT JOIN dental_treatment_plans tp ON tpi.plan_id = tp.id
              LEFT JOIN dental_appointments a ON tpi.appointment_id = a.id
              WHERE tpi.id = ${item.source_id}
              LIMIT 1
            `;
            if (tpiRows.length) {
              if (!doctorId) doctorId = tpiRows[0].appt_dentist_id || tpiRows[0].plan_dentist_id || tpiRows[0].approved_by;
              if (!templateId) templateId = tpiRows[0].template_id;
            }
          }

          // 3. Try to find doctor from item's appointment
          if (!doctorId && item.appointment_id && appointmentDoctors[item.appointment_id]) {
            doctorId = appointmentDoctors[item.appointment_id];
          }

          // 4. Try treatment plan directly from item
          if (!doctorId && item.treatment_plan_id) {
            const plan = await sql`SELECT dentist_id, approved_by FROM dental_treatment_plans WHERE id = ${item.treatment_plan_id} LIMIT 1`;
            if (plan.length) doctorId = plan[0].dentist_id || plan[0].approved_by;
          }

          // 5. Fallback: use invoice-level treatment plan
          if (!doctorId && inv.treatment_plan_id) {
            const plan = await sql`SELECT dentist_id, approved_by FROM dental_treatment_plans WHERE id = ${inv.treatment_plan_id} LIMIT 1`;
            if (plan.length) doctorId = plan[0].dentist_id || plan[0].approved_by;
          }

          // 6. Fallback: use invoice-level appointment
          if (!doctorId && inv.appointment_id && appointmentDoctors[inv.appointment_id]) {
            doctorId = appointmentDoctors[inv.appointment_id];
          }

          // NOTE: Do NOT fall back to inv.created_by.
        }

        // Idempotency & freeze: check if non-voided commission rows already exist for this invoice item
        const existingComm = await sql`
          SELECT id, doctor_id, commission_amount, commission_rate, status, created_at
          FROM dental_doctor_commissions
          WHERE invoice_item_id = ${item.id} AND status NOT IN ('voided', 'cancelled')
          ORDER BY created_at ASC, id ASC
        `;

        const earliestRow = existingComm.length > 0 ? existingComm[0] : null;
        if (earliestRow && earliestRow.doctor_id != null) {
          doctorId = earliestRow.doctor_id;
        }

        if (!doctorId) continue;

        let baseRate = 0;
        let mode = 'none';

        if (earliestRow && earliestRow.commission_rate != null && parseFloat(earliestRow.commission_rate) > 0) {
          baseRate = parseFloat(earliestRow.commission_rate);
          mode = 'percentage';
        } else {
          let doctor = doctorCache.get(doctorId);
          if (!doctor) {
            doctor = await sql`SELECT commission_rate, commission_mode FROM dental_users WHERE id = ${doctorId}`;
            doctorCache.set(doctorId, doctor);
          }
          if (!doctor.length) continue;
          
          baseRate = parseFloat(doctor[0].commission_rate) || 0;
          mode = doctor[0].commission_mode || 'none';

          // Check for template-specific commission override if available
          if (templateId) {
            const cacheKey = `${doctorId}:${templateId}`;
            let specRate = specRateCache.get(cacheKey);
            if (!specRate) {
              specRate = await sql`
                SELECT commission_rate FROM dental_procedure_commissions
                WHERE doctor_id = ${doctorId} AND template_id = ${templateId}
                LIMIT 1
              `;
              specRateCache.set(cacheKey, specRate);
            }
            if (specRate.length && parseFloat(specRate[0].commission_rate) > 0) {
              baseRate = parseFloat(specRate[0].commission_rate);
            }
          }
        }

        if (mode === 'none' || baseRate <= 0) continue;

        // Calculate doctor's line-item commission (clinic absorbs header discount)
        const fullCommission = parseFloat(((commissionableBase * baseRate) / 100).toFixed(2));
        if (fullCommission <= 0) continue;

        // Apply waterfall collection proportion
        const accruedAmount = parseFloat((fullCommission * fractionCollected).toFixed(2));
        if (accruedAmount <= 0) continue;

        if (existingComm.length > 0) {
          const totalRecorded = existingComm.reduce(
            (sum, row) => sum + parseFloat(row.commission_amount || 0),
            0
          );
          const pendingRow = existingComm.find((row) => row.status === 'pending');

          if (accruedAmount > totalRecorded + 0.005) {
            const delta = parseFloat((accruedAmount - totalRecorded).toFixed(2));
            if (pendingRow) {
              commissionsToUpdate.push({
                id: pendingRow.id,
                commissionAmount: parseFloat((parseFloat(pendingRow.commission_amount || 0) + delta).toFixed(2)),
                accruedAt: latestPaymentAt,
              });
            } else {
              commissionsToInsert.push({
                doctorId,
                itemId: item.id,
                commissionAmount: delta,
                baseRate,
                accruedAt: latestPaymentAt,
              });
            }
          }
        } else {
          commissionsToInsert.push({
            doctorId,
            itemId: item.id,
            commissionAmount: accruedAmount,
            baseRate,
            accruedAt: latestPaymentAt,
          });
        }
      }

      // Execute commission creations/updates and invoice status update atomically in a single transaction
      await sql.transaction((tx) => {
        const operations = [];
        for (const c of commissionsToInsert) {
          if (c.accruedAt) {
            operations.push(tx`
              INSERT INTO dental_doctor_commissions (doctor_id, invoice_item_id, commission_amount, commission_rate, status, created_at)
              VALUES (${c.doctorId}, ${c.itemId}, ${c.commissionAmount}, ${c.baseRate}, 'pending', ${c.accruedAt})
            `);
          } else {
            operations.push(tx`
              INSERT INTO dental_doctor_commissions (doctor_id, invoice_item_id, commission_amount, commission_rate, status)
              VALUES (${c.doctorId}, ${c.itemId}, ${c.commissionAmount}, ${c.baseRate}, 'pending')
            `);
          }
        }
        for (const u of commissionsToUpdate) {
          operations.push(tx`
            UPDATE dental_doctor_commissions
            SET commission_amount = ${u.commissionAmount}, updated_at = NOW()
            WHERE id = ${u.id}
          `);
        }
        if (inv.status === "paid" || totalPaid >= invoiceTotal) {
          operations.push(tx`
            UPDATE dental_invoices SET commissions_processed = true, updated_at = NOW() WHERE id = ${invoice_id}
          `);
        }
        return operations;
      });

      generatedCount += commissionsToInsert.length;
    }

    return generatedCount;
  };

  activeSyncPromise = runSync();
  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial", request);
  if (denied) return denied;

  try {
    let body = {};
    try {
      body = await request.json();
    } catch {}

    const targetInvoiceIds = body.targetInvoiceIds || (body.invoice_id ? [body.invoice_id] : body.invoice_ids) || null;
    const month = body.month ? parseInt(body.month, 10) : null;
    const year = body.year ? parseInt(body.year, 10) : null;
    const force = Boolean(body.force);

    const generatedCount = await syncCommissionsForInvoices(targetInvoiceIds, { month, year, force });

    await logAudit(
      user.id,
      "SYNC_COMMISSIONS",
      "commissions",
      null,
      null,
      { generatedCount, month, year, targetInvoiceIds },
      request,
    );

    return Response.json({ success: true, count: generatedCount });
  } catch (e) {
    console.error("Commission sync error:", e);
    return Response.json(
      { error: "Failed to sync commissions" },
      { status: 500 },
    );
  }
}
