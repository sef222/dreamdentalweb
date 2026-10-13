import sql from "./sql.js";
import { runLabOrderPlanLinkMigration } from "./migration.js";

let treatmentSchemaEnsured = false;

export async function ensureTreatmentPlanSchema() {
  if (treatmentSchemaEnsured) return;
  try {
    // 1. Ensure columns on dental_treatment_plans
    await sql`
      ALTER TABLE dental_treatment_plans
        ADD COLUMN IF NOT EXISTS discount NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'fixed',
        ADD COLUMN IF NOT EXISTS total_cost NUMERIC(12,2) NOT NULL DEFAULT 0
    `;

    // 2. Ensure columns on dental_treatment_plan_items
    await sql`
      ALTER TABLE dental_treatment_plan_items
        ADD COLUMN IF NOT EXISTS description TEXT,
        ADD COLUMN IF NOT EXISTS quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS total_price NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'planned',
        ADD COLUMN IF NOT EXISTS appointment_id INTEGER REFERENCES dental_appointments(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS appointment_procedure_id INTEGER REFERENCES dental_appointment_procedures(id) ON DELETE SET NULL
    `;

    await sql`
      ALTER TABLE dental_treatment_plan_items
        ALTER COLUMN tooth_numbers DROP NOT NULL,
        ALTER COLUMN tooth_numbers SET DEFAULT '{}'::text[]
    `.catch(() => {});

    await sql`
      CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_appt_id
        ON dental_treatment_plan_items (appointment_id)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_appt_proc_id
        ON dental_treatment_plan_items (appointment_procedure_id)
    `;

    // 3. Ensure dedicated treatment plan history table
    await sql`
      CREATE TABLE IF NOT EXISTS dental_treatment_plan_history (
        id SERIAL PRIMARY KEY,
        plan_id INTEGER NOT NULL REFERENCES dental_treatment_plans(id) ON DELETE CASCADE,
        user_id INTEGER REFERENCES dental_users(id),
        user_name TEXT,
        change_type TEXT NOT NULL,
        description TEXT NOT NULL,
        details JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_history_plan_id
        ON dental_treatment_plan_history (plan_id)
    `;

    // 4. Ensure treatment_plan_id column exists on dental_appointments
    await sql`
      ALTER TABLE dental_appointments
        ADD COLUMN IF NOT EXISTS treatment_plan_id INTEGER REFERENCES dental_treatment_plans(id) ON DELETE SET NULL
    `;

    // 5. Ensure dental_invoices.treatment_plan_id has ON DELETE SET NULL
    await sql`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.table_constraints
          WHERE constraint_name = 'dental_invoices_treatment_plan_id_fkey'
            AND table_name = 'dental_invoices'
        ) THEN
          ALTER TABLE dental_invoices DROP CONSTRAINT dental_invoices_treatment_plan_id_fkey;
        END IF;
        ALTER TABLE dental_invoices
          ADD CONSTRAINT dental_invoices_treatment_plan_id_fkey
          FOREIGN KEY (treatment_plan_id) REFERENCES dental_treatment_plans(id) ON DELETE SET NULL;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END $$;
    `.catch(() => {});

    // 6. Ensure lab order plan link schema via version-gated migration
    await runLabOrderPlanLinkMigration();

    // 7. Ensure all clinical roles have treatment plan permissions
    await sql`
      INSERT INTO dental_role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM dental_roles r
      CROSS JOIN dental_permissions p
      WHERE p.key IN ('view_treatment_plans', 'edit_treatment_plans')
      ON CONFLICT DO NOTHING
    `.catch(() => {});

    treatmentSchemaEnsured = true;
  } catch (e) {
    console.error("Error ensuring treatment plan schema:", e);
  }
}

export async function updatePlanEstimatedCost(planId) {
  if (!planId) return 0;
  try {
    const totalRow = await sql`
      SELECT COALESCE(SUM(
        CASE
          WHEN total_price IS NOT NULL AND total_price >= 0 THEN total_price
          WHEN discounted_unit_price IS NOT NULL AND discounted_unit_price >= 0 THEN quantity * discounted_unit_price
          WHEN unit_price IS NOT NULL AND unit_price >= 0 THEN quantity * unit_price
          WHEN cost IS NOT NULL AND cost >= 0 THEN cost
          ELSE 0
        END
      ), 0) as total
      FROM dental_treatment_plan_items
      WHERE plan_id = ${planId} AND (status IS NULL OR status != 'cancelled')
    `;
    const cost = Number(totalRow[0]?.total || 0);
    await sql`
      UPDATE dental_treatment_plans
      SET estimated_cost = ${cost}, total_cost = ${cost}, updated_at = NOW()
      WHERE id = ${planId}
    `;
    return cost;
  } catch (e) {
    console.error("Error updating plan estimated cost:", e);
    return 0;
  }
}

export async function syncAppointmentProceduresToTreatmentPlan(appointmentId, targetPlanId = null, appointmentStatus = null) {
  if (!appointmentId) return;
  try {
    await ensureTreatmentPlanSchema();

    const apptRows = await sql`
      SELECT id, treatment_plan_id, status
      FROM dental_appointments
      WHERE id = ${appointmentId}
      LIMIT 1
    `;
    if (!apptRows.length) return;
    const appt = apptRows[0];

    const planId = (targetPlanId !== undefined && targetPlanId !== null) ? targetPlanId : appt.treatment_plan_id;
    const apptStatus = appointmentStatus || appt.status || "scheduled";

    // If this appointment was linked to other plans previously, clean up orphaned items
    const previousPlans = await sql`
      SELECT DISTINCT plan_id
      FROM dental_treatment_plan_items
      WHERE appointment_id = ${appointmentId}
    `;

    for (const prev of previousPlans) {
      if (!planId || Number(prev.plan_id) !== Number(planId)) {
        const detachedLabs = await sql`
          SELECT lo.id, lo.item_name, tpi.procedure_name
          FROM dental_lab_orders lo
          JOIN dental_treatment_plan_items tpi ON lo.procedure_id = tpi.id
          WHERE tpi.appointment_id = ${appointmentId} AND tpi.plan_id = ${prev.plan_id}
        `.catch(() => []);
        await sql`
          DELETE FROM dental_treatment_plan_items
          WHERE appointment_id = ${appointmentId} AND plan_id = ${prev.plan_id}
        `;
        for (const dl of detachedLabs) {
          await sql`
            INSERT INTO dental_treatment_plan_history (plan_id, change_type, description, details)
            VALUES (
              ${prev.plan_id}, 'lab_order_procedure_detached',
              ${`Lab order #${dl.id} ("${dl.item_name}") detached from procedure "${dl.procedure_name}" (appointment moved)`},
              ${JSON.stringify({ order_id: dl.id, procedure_name: dl.procedure_name })}::jsonb
            )
          `.catch(() => {});
        }
        await updatePlanEstimatedCost(prev.plan_id);
      }
    }

    if (!planId) return;

    // Get procedures on this appointment
    const procs = await sql`
      SELECT ap.*, pt.name as template_name, pt.default_cost, COALESCE(c.name, pt.description) as template_category
      FROM dental_appointment_procedures ap
      LEFT JOIN dental_procedure_templates pt ON ap.template_id = pt.id
      LEFT JOIN dental_procedure_categories c ON pt.category_id = c.id
      WHERE ap.appointment_id = ${appointmentId}
      ORDER BY ap.id ASC
    `;

    // Map appointment status to procedure status
    let mappedStatus = "planned";
    if (apptStatus === "completed") mappedStatus = "completed";
    else if (apptStatus === "cancelled") mappedStatus = "cancelled";
    else if (apptStatus === "in_progress") mappedStatus = "in_progress";

    // When appointment has NO procedures in dental_appointment_procedures,
    // do NOT hijack unlinked procedures! If the appointment status changed, update already-linked items only:
    if (procs.length === 0) {
      await sql`
        UPDATE dental_treatment_plan_items
        SET status = ${mappedStatus}
        WHERE appointment_id = ${appointmentId} AND plan_id = ${planId}
      `;
      await updatePlanEstimatedCost(planId);
      return;
    }

    // Check existing items in the plan already linked to this appointment
    const existingItems = await sql`
      SELECT id, appointment_procedure_id, template_id, procedure_name, status, unit_price, cost, total_price, quantity, is_invoiced
      FROM dental_treatment_plan_items
      WHERE appointment_id = ${appointmentId} AND plan_id = ${planId}
    `;

    // Map existing items by appointment_procedure_id
    const existingByApId = new Map();
    for (const it of existingItems) {
      if (it.appointment_procedure_id) {
        existingByApId.set(Number(it.appointment_procedure_id), it);
      }
    }

    // Check unlinked items in the plan (appointment_id IS NULL)
    const unlinkedItems = await sql`
      SELECT *
      FROM dental_treatment_plan_items
      WHERE plan_id = ${planId} AND appointment_id IS NULL
      ORDER BY sort_order ASC, id ASC
    `;

    const validApIds = new Set();
    const claimedItemIds = new Set();

    const maxOrderRes = await sql`
      SELECT COALESCE(MAX(sort_order), 0) as max_order
      FROM dental_treatment_plan_items
      WHERE plan_id = ${planId}
    `;
    let nextSortOrder = Number(maxOrderRes[0]?.max_order || 0) + 1;

    for (let i = 0; i < procs.length; i++) {
      const ap = procs[i];
      validApIds.add(Number(ap.id));

      const procName = ap.template_name || ap.source_bundle_name || `Procedure #${ap.template_id}`;
      const desc = ap.template_category || ap.source_bundle_name || null;
      const apPrice = Number(ap.discounted_unit_price ?? ap.cost_override ?? ap.original_unit_price ?? ap.default_cost ?? 0);
      const qty = 1;

      let procStatus = mappedStatus;
      if (apptStatus !== "completed" && apptStatus !== "cancelled") {
        if (ap.status === "completed") procStatus = "completed";
        else if (ap.status === "in_progress") procStatus = "in_progress";
        else procStatus = "planned";
      }

      // 1. Direct match by appointment_procedure_id
      if (existingByApId.has(Number(ap.id))) {
        const existing = existingByApId.get(Number(ap.id));
        claimedItemIds.add(existing.id);

        // Keep agreed price if set, unless appointment explicitly has a manual price override or discounted unit price
        const currentUnitPrice = Number(existing.unit_price ?? existing.cost ?? 0);
        const resolvedUnitPrice = (ap.manual_price_override || (ap.discounted_unit_price != null && Number(ap.discounted_unit_price) >= 0))
          ? apPrice
          : (currentUnitPrice >= 0 && existing.unit_price !== null ? currentUnitPrice : apPrice);
        const totalPrice = resolvedUnitPrice * Number(existing.quantity || qty);

        await sql`
          UPDATE dental_treatment_plan_items
          SET
            procedure_name = COALESCE(procedure_name, ${procName}),
            description = COALESCE(description, ${desc}),
            unit_price = ${resolvedUnitPrice},
            total_price = ${totalPrice},
            cost = ${totalPrice},
            status = ${procStatus},
            notes = COALESCE(${ap.notes || null}, notes),
            source_bundle_id = COALESCE(${ap.source_bundle_id || null}, source_bundle_id),
            source_bundle_name = COALESCE(${ap.source_bundle_name || null}, source_bundle_name),
            bundle_instance_id = COALESCE(${ap.bundle_instance_id || null}, bundle_instance_id),
            bundle_sort_order = COALESCE(${ap.bundle_sort_order ?? null}, bundle_sort_order),
            original_unit_price = COALESCE(${ap.original_unit_price || null}, original_unit_price),
            discounted_unit_price = COALESCE(${ap.discounted_unit_price || null}, discounted_unit_price),
            template_id = COALESCE(template_id, ${ap.template_id})
          WHERE id = ${existing.id}
        `;
        continue;
      }

      // 2. Re-link item already attached to this appointment whose appointment_procedure_id became detached or regenerated
      let reconnectedItem = existingItems.find(it =>
        !claimedItemIds.has(it.id) &&
        ((it.template_id && Number(it.template_id) === Number(ap.template_id)) ||
         (it.procedure_name && procName && it.procedure_name.trim().toLowerCase() === procName.trim().toLowerCase()))
      );

      if (reconnectedItem) {
        claimedItemIds.add(reconnectedItem.id);
        const currentUnitPrice = Number(reconnectedItem.unit_price ?? reconnectedItem.cost ?? 0);
        const resolvedUnitPrice = (ap.manual_price_override || (ap.discounted_unit_price != null && Number(ap.discounted_unit_price) >= 0))
          ? apPrice
          : (currentUnitPrice >= 0 && reconnectedItem.unit_price !== null ? currentUnitPrice : apPrice);
        const totalPrice = resolvedUnitPrice * Number(reconnectedItem.quantity || qty);

        await sql`
          UPDATE dental_treatment_plan_items
          SET
            appointment_procedure_id = ${ap.id},
            unit_price = ${resolvedUnitPrice},
            total_price = ${totalPrice},
            cost = ${totalPrice},
            status = ${procStatus},
            template_id = COALESCE(template_id, ${ap.template_id})
          WHERE id = ${reconnectedItem.id}
        `;
        continue;
      }

      // 3. Match unlinked planned procedure ONLY by matching template_id or matching procedure name
      let matchedUnlinked = unlinkedItems.find(it =>
        !claimedItemIds.has(it.id) &&
        it.template_id && Number(it.template_id) === Number(ap.template_id)
      );

      if (!matchedUnlinked && procName) {
        matchedUnlinked = unlinkedItems.find(it =>
          !claimedItemIds.has(it.id) &&
          it.procedure_name && it.procedure_name.trim().toLowerCase() === procName.trim().toLowerCase()
        );
      }

      if (matchedUnlinked) {
        claimedItemIds.add(matchedUnlinked.id);
        const currentUnitPrice = Number(matchedUnlinked.unit_price ?? matchedUnlinked.cost ?? 0);
        const resolvedUnitPrice = (ap.manual_price_override || (ap.discounted_unit_price != null && Number(ap.discounted_unit_price) >= 0))
          ? apPrice
          : (currentUnitPrice >= 0 && matchedUnlinked.unit_price !== null ? currentUnitPrice : apPrice);
        const totalPrice = resolvedUnitPrice * Number(matchedUnlinked.quantity || qty);

        await sql`
          UPDATE dental_treatment_plan_items
          SET
            appointment_id = ${appointmentId},
            appointment_procedure_id = ${ap.id},
            template_id = COALESCE(template_id, ${ap.template_id}),
            procedure_name = ${procName},
            description = COALESCE(description, ${desc}),
            quantity = COALESCE(quantity, ${qty}),
            unit_price = ${resolvedUnitPrice},
            total_price = ${totalPrice},
            cost = ${totalPrice},
            status = ${procStatus},
            notes = COALESCE(${ap.notes || null}, notes),
            source_bundle_id = COALESCE(${ap.source_bundle_id || null}, source_bundle_id),
            source_bundle_name = COALESCE(${ap.source_bundle_name || null}, source_bundle_name),
            bundle_instance_id = COALESCE(${ap.bundle_instance_id || null}, bundle_instance_id),
            bundle_sort_order = COALESCE(${ap.bundle_sort_order ?? null}, bundle_sort_order),
            original_unit_price = COALESCE(${ap.original_unit_price || null}, original_unit_price),
            discounted_unit_price = COALESCE(${ap.discounted_unit_price || null}, discounted_unit_price)
          WHERE id = ${matchedUnlinked.id}
        `;
      } else {
        // 4. No planned item to claim: Insert new item for this appointment procedure
        // (e.g. recheck procedure, consultation, or newly added clinical procedure)
        const totalPrice = apPrice * qty;
        await sql`
          INSERT INTO dental_treatment_plan_items (
            plan_id, appointment_id, appointment_procedure_id, template_id,
            procedure_name, description, quantity, unit_price, total_price, cost,
            status, notes, sort_order,
            source_bundle_id, source_bundle_name, bundle_instance_id, bundle_sort_order,
            original_unit_price, discounted_unit_price
          )
          VALUES (
            ${planId}, ${appointmentId}, ${ap.id}, ${ap.template_id},
            ${procName}, ${desc}, ${qty}, ${apPrice}, ${totalPrice}, ${totalPrice},
            ${procStatus}, ${ap.notes || null}, ${nextSortOrder++},
            ${ap.source_bundle_id || null}, ${ap.source_bundle_name || null}, ${ap.bundle_instance_id || null}, ${ap.bundle_sort_order ?? null},
            ${ap.original_unit_price || null}, ${ap.discounted_unit_price || null}
          )
        `;
      }
    }

    // 5. Clean up existing items on this appointment that were not claimed
    for (const existing of existingItems) {
      if (!claimedItemIds.has(existing.id)) {
        await sql`
          UPDATE dental_treatment_plan_items
          SET appointment_id = NULL,
              appointment_procedure_id = NULL,
              status = CASE WHEN is_invoiced = true THEN status ELSE 'planned' END
          WHERE id = ${existing.id}
        `;
      }
    }

    await updatePlanEstimatedCost(planId);
  } catch (err) {
    console.error(`Error syncing procedures for appointment ${appointmentId} to plan ${targetPlanId}:`, err);
  }
}

