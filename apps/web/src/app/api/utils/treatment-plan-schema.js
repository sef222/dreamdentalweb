import sql from "./sql.js";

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

    // 5. Ensure all clinical roles have treatment plan permissions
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
          WHEN total_price IS NOT NULL AND total_price > 0 THEN total_price
          WHEN unit_price IS NOT NULL AND unit_price > 0 THEN quantity * unit_price
          ELSE cost
        END
      ), 0) as total
      FROM dental_treatment_plan_items
      WHERE plan_id = ${planId}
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
        await sql`
          DELETE FROM dental_treatment_plan_items
          WHERE appointment_id = ${appointmentId} AND plan_id = ${prev.plan_id}
        `;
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

    // Check existing items already linked to this appointment
    const existingItems = await sql`
      SELECT id, appointment_procedure_id, template_id, procedure_name, status
      FROM dental_treatment_plan_items
      WHERE appointment_id = ${appointmentId} AND plan_id = ${planId}
    `;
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

    // CASE 1: Appointment has NO procedures in dental_appointment_procedures yet,
    // but the plan already has unlinked procedures (e.g. from new plan wizard or plan editor)
    if (procs.length === 0 && unlinkedItems.length > 0) {
      // Link the plan's unlinked procedures to this appointment
      for (let i = 0; i < unlinkedItems.length; i++) {
        const item = unlinkedItems[i];
        let newApId = null;

        if (item.template_id) {
          const newAp = await sql`
            INSERT INTO dental_appointment_procedures (
              appointment_id, template_id, source_bundle_id, source_bundle_name,
              bundle_instance_id, bundle_sort_order, original_unit_price, discounted_unit_price,
              bundle_discount_amount, bundle_discount_type, manual_price_override,
              cost_override, status
            )
            VALUES (
              ${appointmentId},
              ${item.template_id},
              ${item.source_bundle_id || null},
              ${item.source_bundle_name || null},
              ${item.bundle_instance_id || null},
              ${item.bundle_sort_order ?? i},
              ${item.original_unit_price || item.unit_price},
              ${item.discounted_unit_price || null},
              ${Number(item.bundle_discount_amount || 0)},
              ${item.bundle_discount_type || null},
              false,
              ${item.unit_price},
              ${mappedStatus === 'completed' ? 'completed' : 'pending'}
            )
            RETURNING id
          `;
          newApId = newAp[0]?.id || null;
        }

        await sql`
          UPDATE dental_treatment_plan_items
          SET appointment_id = ${appointmentId},
              appointment_procedure_id = ${newApId},
              status = ${mappedStatus}
          WHERE id = ${item.id}
        `;
      }

      // Update appointment treatment_type if empty or generic
      const planRes = await sql`SELECT title FROM dental_treatment_plans WHERE id = ${planId}`;
      const planTitle = planRes[0]?.title;
      if (!appt.treatment_type || appt.treatment_type === planTitle) {
        const procNames = unlinkedItems.map(it => it.procedure_name).filter(Boolean).join(", ");
        if (procNames) {
          await sql`UPDATE dental_appointments SET treatment_type = ${procNames} WHERE id = ${appointmentId}`;
        }
      }

      await updatePlanEstimatedCost(planId);
      return;
    }

    // CASE 2: Appointment has procedures
    const validApIds = new Set();
    const claimedUnlinkedIds = new Set();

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
      const unitPrice = Number(ap.discounted_unit_price ?? ap.cost_override ?? ap.original_unit_price ?? ap.default_cost ?? 0);
      const qty = 1;
      const totalPrice = unitPrice * qty;

      let procStatus = mappedStatus;
      if (apptStatus !== "completed" && apptStatus !== "cancelled") {
        if (ap.status === "completed") procStatus = "completed";
        else if (ap.status === "in_progress") procStatus = "in_progress";
        else procStatus = "planned";
      }

      if (existingByApId.has(Number(ap.id))) {
        // Already linked: update existing item
        const existing = existingByApId.get(Number(ap.id));
        await sql`
          UPDATE dental_treatment_plan_items
          SET
            procedure_name = ${procName},
            description = COALESCE(${desc}, description),
            quantity = ${qty},
            unit_price = ${unitPrice},
            total_price = ${totalPrice},
            cost = ${totalPrice},
            status = ${procStatus},
            notes = COALESCE(${ap.notes || null}, notes),
            source_bundle_id = ${ap.source_bundle_id || null},
            source_bundle_name = ${ap.source_bundle_name || null},
            bundle_instance_id = ${ap.bundle_instance_id || null},
            bundle_sort_order = ${ap.bundle_sort_order ?? null},
            original_unit_price = ${ap.original_unit_price || null},
            discounted_unit_price = ${ap.discounted_unit_price || null},
            template_id = ${ap.template_id}
          WHERE id = ${existing.id}
        `;
      } else {
        // Check if there is an unlinked item in this plan that we can link to this appointment!
        let matchedUnlinked = unlinkedItems.find(it =>
          !claimedUnlinkedIds.has(it.id) &&
          it.template_id && Number(it.template_id) === Number(ap.template_id)
        );

        if (!matchedUnlinked) {
          matchedUnlinked = unlinkedItems.find(it =>
            !claimedUnlinkedIds.has(it.id) &&
            it.procedure_name && it.procedure_name.trim().toLowerCase() === procName.trim().toLowerCase()
          );
        }

        if (!matchedUnlinked) {
          matchedUnlinked = unlinkedItems.find(it => !claimedUnlinkedIds.has(it.id));
        }

        if (matchedUnlinked) {
          claimedUnlinkedIds.add(matchedUnlinked.id);
          await sql`
            UPDATE dental_treatment_plan_items
            SET
              appointment_id = ${appointmentId},
              appointment_procedure_id = ${ap.id},
              template_id = COALESCE(template_id, ${ap.template_id}),
              procedure_name = ${procName},
              description = COALESCE(${desc}, description),
              quantity = ${qty},
              unit_price = ${unitPrice},
              total_price = ${totalPrice},
              cost = ${totalPrice},
              status = ${procStatus},
              notes = COALESCE(${ap.notes || null}, notes),
              source_bundle_id = ${ap.source_bundle_id || null},
              source_bundle_name = ${ap.source_bundle_name || null},
              bundle_instance_id = ${ap.bundle_instance_id || null},
              bundle_sort_order = ${ap.bundle_sort_order ?? null},
              original_unit_price = ${ap.original_unit_price || null},
              discounted_unit_price = ${ap.discounted_unit_price || null}
            WHERE id = ${matchedUnlinked.id}
          `;
        } else {
          // No unlinked item to claim: insert new item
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
              ${procName}, ${desc}, ${qty}, ${unitPrice}, ${totalPrice}, ${totalPrice},
              ${procStatus}, ${ap.notes || null}, ${nextSortOrder++},
              ${ap.source_bundle_id || null}, ${ap.source_bundle_name || null}, ${ap.bundle_instance_id || null}, ${ap.bundle_sort_order ?? null},
              ${ap.original_unit_price || null}, ${ap.discounted_unit_price || null}
            )
          `;
        }
      }
    }

    for (const existing of existingItems) {
      if (existing.appointment_procedure_id && !validApIds.has(Number(existing.appointment_procedure_id))) {
        await sql`
          UPDATE dental_treatment_plan_items
          SET appointment_id = NULL, appointment_procedure_id = NULL, status = 'planned'
          WHERE id = ${existing.id}
        `;
      }
    }

    await updatePlanEstimatedCost(planId);
  } catch (err) {
    console.error(`Error syncing procedures for appointment ${appointmentId} to plan ${targetPlanId}:`, err);
  }
}

