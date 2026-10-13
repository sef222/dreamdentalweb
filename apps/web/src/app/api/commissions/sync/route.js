import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../utils/auth-helper.js";

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["financial_management", "edit_financial"]);
  if (denied) return denied;

  try {

    // Find all invoices that are fully paid and either haven't been processed or had 0 commissions generated
    const unpaidInvoices = await sql`
      SELECT id, status, appointment_id, created_by
      FROM dental_invoices 
      WHERE status = 'paid' AND (
        commissions_processed = false OR 
        id NOT IN (SELECT DISTINCT invoice_id FROM dental_invoice_items item JOIN dental_doctor_commissions c ON c.invoice_item_id = item.id)
      )
    `;

    let generatedCount = 0;

    for (const inv of unpaidInvoices) {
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

      for (const item of items) {
        // Prevent duplicate commissions for the same item
        const existingComm = await sql`SELECT id FROM dental_doctor_commissions WHERE invoice_item_id = ${item.id}`;
        if (existingComm.length > 0) continue;

        let doctorId = null;
        let templateId = item.template_id || null;
        
        // 1. Try to find doctor from item's appointment
        if (item.appointment_id && appointmentDoctors[item.appointment_id]) {
          doctorId = appointmentDoctors[item.appointment_id];
        }

        // 2. Try procedure link if source_type is procedure
        if (!doctorId && item.source_type === "procedure" && item.source_id) {
          const procRows = await sql`
            SELECT ap.appointment_id, ap.template_id, a.dentist_id
            FROM dental_appointment_procedures ap
            JOIN dental_appointments a ON ap.appointment_id = a.id
            WHERE ap.id = ${item.source_id}
            LIMIT 1
          `;
          if (procRows.length) {
            doctorId = procRows[0].dentist_id;
            if (!templateId) templateId = procRows[0].template_id;
          }
        }

        // 3. Try treatment plan item link if source_type is treatment_plan_item
        if (!doctorId && item.source_type === "treatment_plan_item" && item.source_id) {
          const tpiRows = await sql`
            SELECT tpi.template_id, tpi.appointment_id, tp.dentist_id as plan_dentist_id, tp.approved_by, a.dentist_id as appt_dentist_id
            FROM dental_treatment_plan_items tpi
            LEFT JOIN dental_treatment_plans tp ON tpi.plan_id = tp.id
            LEFT JOIN dental_appointments a ON tpi.appointment_id = a.id
            WHERE tpi.id = ${item.source_id}
            LIMIT 1
          `;
          if (tpiRows.length) {
            doctorId = tpiRows[0].appt_dentist_id || tpiRows[0].plan_dentist_id || tpiRows[0].approved_by;
            if (!templateId) templateId = tpiRows[0].template_id;
          }
        }

        // 4. Try treatment plan directly
        if (!doctorId && item.treatment_plan_id) {
          const plan = await sql`SELECT dentist_id, approved_by FROM dental_treatment_plans WHERE id = ${item.treatment_plan_id} LIMIT 1`;
          if (plan.length) doctorId = plan[0].dentist_id || plan[0].approved_by;
        }

        // 5. Fallback: use invoice-level appointment
        if (!doctorId && inv.appointment_id && appointmentDoctors[inv.appointment_id]) {
          doctorId = appointmentDoctors[inv.appointment_id];
        }

        // 6. Fallback: use invoice creator if no appointment/plan is linked
        if (!doctorId && inv.created_by) {
          doctorId = inv.created_by;
        }

        if (!doctorId) continue;

        const doctor = await sql`SELECT commission_rate, commission_mode FROM dental_users WHERE id = ${doctorId}`;
        if (!doctor.length) continue;
        
        let baseRate = parseFloat(doctor[0].commission_rate) || 0;
        const mode = doctor[0].commission_mode || 'none';

        // Check for template-specific commission override if available
        if (templateId) {
          const specRate = await sql`
            SELECT commission_rate FROM dental_procedure_commissions
            WHERE doctor_id = ${doctorId} AND template_id = ${templateId}
            LIMIT 1
          `;
          if (specRate.length && parseFloat(specRate[0].commission_rate) > 0) {
            baseRate = parseFloat(specRate[0].commission_rate);
          }
        }

        if (mode === 'none' || baseRate <= 0) continue;

        const commissionAmount = (parseFloat(item.total) * baseRate) / 100;
        await sql`
          INSERT INTO dental_doctor_commissions (doctor_id, invoice_item_id, commission_amount, commission_rate, status)
          VALUES (${doctorId}, ${item.id}, ${commissionAmount}, ${baseRate}, 'pending')
        `;
        generatedCount++;
        console.log(`Manual Sync Commission generated: doctor=${doctorId}, item=${item.id}, amount=${commissionAmount}, rate=${baseRate}%`);
      }

      // Mark the invoice as processed
      await sql`UPDATE dental_invoices SET commissions_processed = true WHERE id = ${invoice_id}`;
    }

    return Response.json({ success: true, count: generatedCount });
  } catch (e) {
    console.error("Commission sync error:", e);
    return Response.json(
      { error: "Failed to sync commissions" },
      { status: 500 },
    );
  }
}
