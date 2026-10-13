import sql from "../../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../../utils/auth-helper.js";
import { ensureBundleWorkflowSchema } from "../../../utils/procedure-pricing.js";

export async function GET(request, { params }) {
  const user = await getAuthUser(request);
  // Accept either view_invoices or view_financial permission
  const hasInvoicePerm = !requirePermission(user, "view_invoices");
  const hasFinancialPerm = !requirePermission(user, "view_financial");
  if (!hasInvoicePerm && !hasFinancialPerm) {
    return Response.json({ error: "Forbidden: insufficient permissions" }, { status: 403 });
  }
  await ensureBundleWorkflowSchema();

  const { id } = params;
  const items = [];

  // Completed appointments that have not been invoiced yet.
  const appointments = await sql`
    SELECT
      a.id,
      a.treatment_type,
      a.treatment_plan_id,
      a.scheduled_at,
      COALESCE(a.is_invoiced, false) AS is_invoiced,
      tp.title AS treatment_plan_title
    FROM dental_appointments a
    LEFT JOIN dental_treatment_plans tp ON a.treatment_plan_id = tp.id
    WHERE a.patient_id = ${id}
      AND a.status = 'completed'
      AND COALESCE(a.is_invoiced, false) = false
    ORDER BY a.scheduled_at DESC
  `;

  // Fetch all procedures for these appointments in a single query to avoid N+1
  let allProcs = [];
  if (appointments.length > 0) {
    const apptIds = appointments.map((a) => a.id);
    allProcs = await sql`
      SELECT
        ap.id,
        ap.appointment_id,
        ap.template_id,
        ap.source_bundle_id,
        ap.source_bundle_name,
        ap.bundle_instance_id,
        ap.bundle_sort_order,
        ap.original_unit_price,
        ap.discounted_unit_price,
        ap.bundle_discount_amount,
        ap.bundle_discount_type,
        ap.manual_price_override,
        ap.pricing_rule_id,
        ap.pricing_rule_name,
        ap.cost_override,
        ap.is_invoiced,
        pt.name,
        pt.default_cost,
        tpi.unit_price as plan_unit_price,
        tpi.discounted_unit_price as plan_discounted_unit_price,
        tpi.total_price as plan_total_price,
        tpi.quantity as plan_quantity
      FROM dental_appointment_procedures ap
      JOIN dental_procedure_templates pt ON ap.template_id = pt.id
      LEFT JOIN dental_treatment_plan_items tpi ON tpi.appointment_procedure_id = ap.id
      WHERE ap.appointment_id = ANY(${apptIds})
        AND ap.is_invoiced = false
    `;
  }

  // Group procedures by appointment ID for quick lookup
  const procsByApptId = allProcs.reduce((acc, proc) => {
    if (!acc[proc.appointment_id]) {
      acc[proc.appointment_id] = [];
    }
    acc[proc.appointment_id].push(proc);
    return acc;
  }, {});

  for (const appt of appointments) {
    const procs = procsByApptId[appt.id] || [];

    const apptLabel = appt.treatment_plan_title || appt.treatment_type || "Appointment";
    const apptDate = new Date(appt.scheduled_at).toLocaleDateString();

    if (procs.length > 0) {
      for (const p of procs) {
        const procQty = Number(p.plan_quantity || 1);
        const resolvedUnitPrice = (p.plan_discounted_unit_price != null && Number(p.plan_discounted_unit_price) >= 0)
          ? Number(p.plan_discounted_unit_price)
          : (p.plan_unit_price != null && Number(p.plan_unit_price) >= 0)
          ? Number(p.plan_unit_price)
          : (p.discounted_unit_price != null && Number(p.discounted_unit_price) >= 0)
          ? Number(p.discounted_unit_price)
          : (p.cost_override != null && Number(p.cost_override) >= 0)
          ? Number(p.cost_override)
          : Number(p.default_cost ?? 0);

        items.push({
          source_id: p.id,
          source_type: "procedure",
          appointment_id: appt.id,
          treatment_plan_id: appt.treatment_plan_id,
          template_id: p.template_id,
          source_bundle_id: p.source_bundle_id,
          source_bundle_name: p.source_bundle_name,
          bundle_instance_id: p.bundle_instance_id,
          bundle_sort_order: p.bundle_sort_order,
          description: `${p.name} (${apptDate})`,
          quantity: procQty,
          unit_price: resolvedUnitPrice,
          original_unit_price: p.original_unit_price ? parseFloat(p.original_unit_price) : null,
          discounted_unit_price: resolvedUnitPrice,
          bundle_discount_amount: 0,
          bundle_discount_type: p.bundle_discount_type,
          manual_price_override: true,
          pricing_rule_id: p.pricing_rule_id,
          pricing_rule_name: p.pricing_rule_name,
        });
      }
      continue;
    }

    if (appt.treatment_type || appt.treatment_plan_id) {
      items.push({
        source_id: null,
        source_type: "appointment",
        appointment_id: appt.id,
        treatment_plan_id: appt.treatment_plan_id,
        description: `${apptLabel} (${apptDate})`,
        quantity: 1,
        unit_price: 0,
      });
    }
  }

  // Approved treatment plan items that have not been invoiced yet AND whose linked appointment is completed
  const tpItems = await sql`
    SELECT tpi.id, tpi.template_id, tpi.procedure_name, tpi.cost, tpi.unit_price, tpi.quantity, tpi.total_price,
           tpi.tooth_numbers, tpi.is_invoiced,
           tpi.appointment_id, tpi.appointment_procedure_id,
           tpi.source_bundle_id, tpi.source_bundle_name, tpi.bundle_instance_id, tpi.bundle_sort_order,
           tpi.original_unit_price, tpi.discounted_unit_price, tpi.bundle_discount_amount, tpi.bundle_discount_type,
           tpi.manual_price_override, tpi.pricing_rule_id, tpi.pricing_rule_name,
           tp.title as plan_title, tp.id as plan_id
    FROM dental_treatment_plan_items tpi
    JOIN dental_treatment_plans tp ON tpi.plan_id = tp.id
    JOIN dental_appointments a ON tpi.appointment_id = a.id
    WHERE tp.patient_id = ${id}
      AND tp.status = 'approved'
      AND tpi.is_invoiced = false
      AND a.status = 'completed'
    ORDER BY tp.created_at DESC, tpi.sort_order ASC
  `;

  // Track procedures already included in the unbilled list or already invoiced in DB
  const includedProcIds = new Set(allProcs.map((p) => Number(p.id)));
  const alreadyInvoicedProcRows = await sql`
    SELECT ap.id FROM dental_appointment_procedures ap
    JOIN dental_appointments a ON ap.appointment_id = a.id
    WHERE a.patient_id = ${id} AND ap.is_invoiced = true
  `;
  const alreadyInvoicedProcIds = new Set(alreadyInvoicedProcRows.map((r) => Number(r.id)));

  for (const ti of tpItems) {
    // If this treatment plan procedure was already performed in an appointment that is included or already billed, skip to prevent double-billing!
    if (ti.appointment_procedure_id) {
      const apId = Number(ti.appointment_procedure_id);
      if (includedProcIds.has(apId) || alreadyInvoicedProcIds.has(apId)) {
        continue;
      }
    }

    const teeth =
      ti.tooth_numbers && ti.tooth_numbers.length
        ? ` [Teeth: ${ti.tooth_numbers.join(", ")}]`
        : "";
    const qty = Number(ti.quantity || 1);
    const resolvedPrice = (ti.discounted_unit_price != null && Number(ti.discounted_unit_price) >= 0)
      ? Number(ti.discounted_unit_price)
      : (ti.unit_price != null && Number(ti.unit_price) >= 0)
      ? Number(ti.unit_price)
      : (ti.total_price != null && Number(ti.total_price) >= 0 && qty > 0)
      ? Number(ti.total_price) / qty
      : (ti.cost != null && Number(ti.cost) >= 0 && qty > 0)
      ? Number(ti.cost) / qty
      : Number(ti.cost ?? 0);

    items.push({
      source_id: ti.id,
      source_type: "treatment_plan_item",
      treatment_plan_id: ti.plan_id,
      template_id: ti.template_id,
      source_bundle_id: ti.source_bundle_id,
      source_bundle_name: ti.source_bundle_name,
      bundle_instance_id: ti.bundle_instance_id,
      bundle_sort_order: ti.bundle_sort_order,
      description: `${ti.procedure_name}${teeth} (Plan: ${ti.plan_title})`,
      quantity: qty,
      unit_price: resolvedPrice,
      original_unit_price: ti.original_unit_price ? parseFloat(ti.original_unit_price) : null,
      discounted_unit_price: resolvedPrice,
      bundle_discount_amount: 0,
      bundle_discount_type: ti.bundle_discount_type,
      manual_price_override: true,
      pricing_rule_id: ti.pricing_rule_id,
      pricing_rule_name: ti.pricing_rule_name,
    });
  }

  // Unbilled lab orders for patient (invoice_id IS NULL)
  try {
    const labOrders = await sql`
      SELECT id, lab_name, item_name, patient_fee, status, created_at, appointment_id
      FROM dental_lab_orders
      WHERE patient_id = ${id}
        AND invoice_id IS NULL
      ORDER BY created_at DESC
    `;

    for (const lab of labOrders) {
      items.push({
        source_id: lab.id,
        source_type: "lab_order",
        lab_order_id: lab.id,
        appointment_id: lab.appointment_id,
        description: `Lab Work: ${lab.item_name} (${lab.lab_name})`,
        quantity: 1,
        unit_price: parseFloat(lab.patient_fee || 0),
      });
    }
  } catch (e) {
    // If dental_lab_orders table doesn't exist yet, ignore
  }

  return Response.json({ items });
}
