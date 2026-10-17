import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import { apiError, ERROR_CODES } from "../../utils/api-localization.js";
import { syncCommissionsForInvoices } from "../../commissions/sync/route.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_financial");
  if (denied) return denied;

  const url = new URL(request.url);
  const patient_id = url.searchParams.get("patient_id");
  const invoice_id = url.searchParams.get("invoice_id");

  let query = `
    SELECT py.*, p.first_name || ' ' || p.last_name as patient_name, 
      i.invoice_number, u.first_name || ' ' || u.last_name as received_by_name
    FROM dental_payments py
    LEFT JOIN dental_patients p ON py.patient_id = p.id
    LEFT JOIN dental_invoices i ON py.invoice_id = i.id
    LEFT JOIN dental_users u ON py.received_by = u.id
    WHERE 1=1
  `;
  const values = [];
  let idx = 1;
  if (patient_id) {
    query += ` AND py.patient_id = $${idx++}`;
    values.push(patient_id);
  }
  if (invoice_id) {
    query += ` AND py.invoice_id = $${idx++}`;
    values.push(invoice_id);
  }
  query += " ORDER BY py.created_at DESC LIMIT 100";

  const payments = await sql(query, values);
  return Response.json({ payments });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial");
  if (denied) return denied;

  try {
    const body = await request.json();
    const { invoice_id, patient_id: reqPatientId, amount, method, reference_number, notes } =
      body;
    const paymentAmount = parseFloat(amount || 0);

    if ((!invoice_id && !reqPatientId) || !paymentAmount || paymentAmount <= 0)
      return apiError(
        request,
        "Invoice or patient, and valid amount required",
        400,
        { code: ERROR_CODES.INVALID_INPUT }
      );

    let targetInvoice = null;
    let patientId = reqPatientId;

    if (invoice_id) {
      const invRes = await sql`
        SELECT i.*,
          COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0) as paid_amount
        FROM dental_invoices i
        WHERE i.id = ${invoice_id}
      `;
      if (invRes.length) {
        targetInvoice = invRes[0];
        if (targetInvoice.status === 'cancelled') {
          return apiError(
            request,
            "Cannot process payment for a cancelled invoice",
            400,
            { code: ERROR_CODES.PAYMENT_CANCELLED_INVOICE }
          );
        }
        if (!patientId) patientId = targetInvoice.patient_id;
      }
    }

    let remainingToAllocate = paymentAmount;
    const allocations = [];

    if (targetInvoice) {
      const targetPaid = parseFloat(targetInvoice.paid_amount || 0);
      const targetTotal = parseFloat(targetInvoice.total || 0);
      const targetRemaining = Math.max(0, targetTotal - targetPaid);

      if (targetRemaining > 0) {
        const allocToTarget = Math.min(remainingToAllocate, targetRemaining);
        allocations.push({
          invoiceId: targetInvoice.id,
          patientId: patientId,
          amount: allocToTarget,
          noteText: notes || null,
          priorPaid: targetPaid,
          total: targetTotal,
        });
        remainingToAllocate = parseFloat((remainingToAllocate - allocToTarget).toFixed(2));
      }
    }

    if (remainingToAllocate > 0 && patientId) {
      const olderInvoices = targetInvoice
        ? await sql`
            SELECT id, total, status,
              COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = dental_invoices.id), 0) as paid_amount
            FROM dental_invoices
            WHERE patient_id = ${patientId}
              AND status NOT IN ('paid', 'cancelled')
              AND id != ${targetInvoice.id}
            ORDER BY created_at ASC
          `
        : await sql`
            SELECT id, total, status,
              COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = dental_invoices.id), 0) as paid_amount
            FROM dental_invoices
            WHERE patient_id = ${patientId}
              AND status NOT IN ('paid', 'cancelled')
            ORDER BY created_at ASC
          `;

      for (const olderInv of olderInvoices) {
        if (remainingToAllocate <= 0) break;
        const olderPaid = parseFloat(olderInv.paid_amount || 0);
        const olderTotal = parseFloat(olderInv.total || 0);
        const olderRemaining = Math.max(0, olderTotal - olderPaid);

        if (olderRemaining > 0) {
          const allocToOlder = Math.min(remainingToAllocate, olderRemaining);
          const noteStr = notes
            ? `${notes} (Allocated to prior invoice #${olderInv.id})`
            : `Allocated to prior invoice #${olderInv.id}`;
          allocations.push({
            invoiceId: olderInv.id,
            patientId: patientId,
            amount: allocToOlder,
            noteText: noteStr,
            priorPaid: olderPaid,
            total: olderTotal,
          });
          remainingToAllocate = parseFloat((remainingToAllocate - allocToOlder).toFixed(2));
        }
      }
    }

    if (remainingToAllocate > 0) {
      const fallbackInvoiceId = targetInvoice ? targetInvoice.id : null;
      const noteStr = notes ? `${notes} (Credit / Overpayment)` : `Credit / Overpayment`;
      const fallbackPaid = targetInvoice ? parseFloat(targetInvoice.paid_amount || 0) : 0;
      const fallbackTotal = targetInvoice ? parseFloat(targetInvoice.total || 0) : 0;
      allocations.push({
        invoiceId: fallbackInvoiceId,
        patientId: patientId,
        amount: remainingToAllocate,
        noteText: noteStr,
        priorPaid: fallbackPaid,
        total: fallbackTotal,
      });
    }

    // Execute payment insertions and invoice status updates atomically in a single transaction
    const transactionResults = await sql.transaction((tx) => {
      const operations = [];

      for (const alloc of allocations) {
        operations.push(tx`
          INSERT INTO dental_payments (
            invoice_id, patient_id, amount, method, reference_number, notes, received_by
          )
          VALUES (
            ${alloc.invoiceId || null}, ${alloc.patientId || null}, ${alloc.amount},
            ${method || "cash"}, ${reference_number || null}, ${alloc.noteText || null},
            ${user.id}
          )
          RETURNING *
        `);

        if (alloc.invoiceId) {
          const newPaid = alloc.priorPaid + alloc.amount;
          const newStatus =
            newPaid >= alloc.total
              ? "paid"
              : newPaid > 0
                ? "partial"
                : "pending";

          operations.push(tx`
            UPDATE dental_invoices
            SET paid_amount = ${newPaid},
                status = ${newStatus},
                commissions_processed = false,
                updated_at = NOW()
            WHERE id = ${alloc.invoiceId}
          `);
        }
      }

      return operations;
    });

    const allocatedInvoiceIds = [
      ...new Set(allocations.map((a) => a.invoiceId).filter(Boolean)),
    ];
    let commissionSyncWarning = false;
    if (allocatedInvoiceIds.length > 0) {
      try {
        await syncCommissionsForInvoices(allocatedInvoiceIds);
      } catch (syncErr) {
        console.error("Auto-sync commissions on payment error:", syncErr);
        commissionSyncWarning = true;
      }
    }

    const createdPayments = [];
    for (let i = 0; i < transactionResults.length; i++) {
      if (Array.isArray(transactionResults[i]) && transactionResults[i][0]?.id && transactionResults[i][0]?.amount) {
        createdPayments.push(transactionResults[i][0]);
      }
    }

    const primaryPayment = createdPayments[0] || null;

    await logAudit(
      user.id,
      "CREATE_PAYMENT",
      "payment",
      primaryPayment ? primaryPayment.id : null,
      null,
      primaryPayment || { amount: paymentAmount, patient_id: patientId },
      request,
    );

    return Response.json(
      {
        payment: primaryPayment,
        payments: createdPayments,
        ...(commissionSyncWarning ? { commission_sync_warning: true } : {}),
      },
      { status: 201 }
    );
  } catch (e) {
    console.error("Create payment error:", e);
    return Response.json(
      { error: "Failed to record payment" },
      { status: 500 },
    );
  }
}
