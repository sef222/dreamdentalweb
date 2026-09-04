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
        
        // Try to find doctor from item's appointment
        if (item.appointment_id && appointmentDoctors[item.appointment_id]) {
          doctorId = appointmentDoctors[item.appointment_id];
        }
        // Fallback: try treatment plan creator
        if (!doctorId && item.treatment_plan_id) {
          const plan = await sql`SELECT created_by FROM dental_treatment_plans WHERE id = ${item.treatment_plan_id}`;
          if (plan.length) doctorId = plan[0].created_by;
        }
        // Fallback: use invoice-level appointment
        if (!doctorId && inv.appointment_id && appointmentDoctors[inv.appointment_id]) {
          doctorId = appointmentDoctors[inv.appointment_id];
        }
        // Fallback: use invoice creator if no appointment/plan is linked
        if (!doctorId && inv.created_by) {
          doctorId = inv.created_by;
        }

        if (!doctorId) continue;

        const doctor = await sql`SELECT commission_rate, commission_mode FROM dental_users WHERE id = ${doctorId}`;
        if (!doctor.length) continue;
        
        const baseRate = parseFloat(doctor[0].commission_rate) || 0;
        const mode = doctor[0].commission_mode || 'none';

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
