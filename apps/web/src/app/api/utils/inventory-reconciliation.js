import sql from "./sql.js";

/**
 * Fetch deducted or required clinical supplies for an appointment
 */
export async function getAppointmentSupplies(appointmentId) {
  const numericId = parseInt(appointmentId, 10);
  if (isNaN(numericId) || numericId <= 0) {
    throw new Error("Invalid appointment ID");
  }

  // 1. Get appointment info
  const apptRows = await sql`
    SELECT id, status, inventory_deducted, patient_id, dentist_id, treatment_type
    FROM dental_appointments
    WHERE id = ${numericId}
  `;
  if (!apptRows.length) return null;
  const appt = apptRows[0];

  // 2. Query procedure templates and linked materials
  let procs = await sql`
    SELECT ap.id as procedure_id, ap.template_id, ap.status as procedure_status,
      pt.name as procedure_name,
      m.inventory_item_id as item_id,
      i.name as item_name, i.sku, i.unit,
      COALESCE(i.current_stock, i.quantity) as current_stock,
      m.quantity_used as quantity
    FROM dental_appointment_procedures ap
    JOIN dental_procedure_template_materials m ON ap.template_id = m.template_id
    JOIN dental_inventory_items i ON m.inventory_item_id = i.id
    LEFT JOIN dental_procedure_templates pt ON ap.template_id = pt.id
    WHERE ap.appointment_id = ${numericId}
  `;

  if (!procs.length) {
    procs = await sql`
      SELECT NULL as procedure_id, pt.id as template_id, 'pending' as procedure_status,
        pt.name as procedure_name,
        m.inventory_item_id as item_id,
        i.name as item_name, i.sku, i.unit,
        COALESCE(i.current_stock, i.quantity) as current_stock,
        m.quantity_used as quantity
      FROM dental_appointments a
      JOIN dental_procedure_templates pt ON LOWER(TRIM(a.treatment_type)) = LOWER(TRIM(pt.name))
      JOIN dental_procedure_template_materials m ON pt.id = m.template_id
      JOIN dental_inventory_items i ON m.inventory_item_id = i.id
      WHERE a.id = ${numericId}
    `;
  }

  if (!procs.length) {
    procs = await sql`
      SELECT tpi.id as procedure_id, tpi.template_id, tpi.status as procedure_status,
        tpi.procedure_name,
        m.inventory_item_id as item_id,
        i.name as item_name, i.sku, i.unit,
        COALESCE(i.current_stock, i.quantity) as current_stock,
        m.quantity_used as quantity
      FROM dental_treatment_plan_items tpi
      JOIN dental_procedure_template_materials m ON tpi.template_id = m.template_id
      JOIN dental_inventory_items i ON m.inventory_item_id = i.id
      WHERE tpi.appointment_id = ${numericId} AND tpi.template_id IS NOT NULL
    `;
  }

  // 3. Query existing movements for this appointment
  const existingMovements = await sql`
    SELECT item_id, movement_type, quantity, reason, reconciliation_key, created_at
    FROM dental_inventory_movements
    WHERE appointment_id = ${numericId}
  `;
  const movementMap = new Map();
  for (const m of existingMovements) {
    movementMap.set(Number(m.item_id), m);
  }

  // Consolidate materials by item_id
  const itemMap = new Map();
  for (const p of procs) {
    const itemId = Number(p.item_id);
    const qty = parseFloat(p.quantity || 0);
    if (qty <= 0) continue;

    if (itemMap.has(itemId)) {
      const existing = itemMap.get(itemId);
      existing.quantity = parseFloat((existing.quantity + qty).toFixed(2));
      existing.procedure_names.push(p.procedure_name || "Procedure");
    } else {
      const prevMovement = movementMap.get(itemId);
      itemMap.set(itemId, {
        item_id: itemId,
        item_name: p.item_name,
        sku: p.sku || null,
        unit: p.unit || "unit",
        current_stock: parseFloat(p.current_stock || 0),
        quantity: qty,
        procedure_names: [p.procedure_name || "Procedure"],
        is_reconciled: !!prevMovement,
        reconciled_action: prevMovement ? prevMovement.movement_type : null,
        reconciliation_key: `${numericId}:${itemId}:reconciliation`,
      });
    }
  }

  return {
    appointment_id: numericId,
    status: appt.status,
    inventory_deducted: !!appt.inventory_deducted,
    supplies: Array.from(itemMap.values()),
  };
}

/**
 * Reconcile appointment inventory on cancellation or status reversal.
 * Enforces atomic database transaction, idempotency, and 3-way triage policy:
 * - 'waste': Keep all deductions (Mark all as waste in inventory_movements).
 * - 'return_stock': Return all deductions to inventory_items, log stock_return in inventory_movements.
 * - 'custom': Per-item triage selection.
 */
export async function reconcileAppointmentInventory({
  appointmentId,
  newStatus = "cancelled",
  strategy = "waste",
  reason = null,
  items = null,
  userId = null,
  wasAlreadyDeducted = null,
}) {
  const numericId = parseInt(appointmentId, 10);
  if (isNaN(numericId) || numericId <= 0) {
    throw new Error("Invalid appointment ID");
  }

  const validStrategies = ["waste", "return_stock", "custom"];
  const chosenStrategy = validStrategies.includes(strategy) ? strategy : "waste";

  // 1. Get appointment details
  const apptRows = await sql`
    SELECT id, status, inventory_deducted, treatment_type
    FROM dental_appointments
    WHERE id = ${numericId}
  `;
  if (!apptRows.length) {
    throw new Error("Appointment not found");
  }
  const appt = apptRows[0];

  // Determine if inventory had previously been deducted
  let isDeducted = wasAlreadyDeducted;
  if (isDeducted === null || isDeducted === undefined) {
    if (appt.inventory_deducted || appt.status === "completed") {
      isDeducted = true;
    } else {
      const txCheck = await sql`
        SELECT 
          COALESCE(SUM(CASE WHEN transaction_type = 'used' THEN 1 ELSE 0 END), 0)::int as used_count,
          COALESCE(SUM(CASE WHEN transaction_type = 'adjustment' AND (notes LIKE ${'Restored from Appointment #' + numericId + '%'} OR notes LIKE ${'Stock return from Appointment #' + numericId + '%'}) THEN 1 ELSE 0 END), 0)::int as restored_count
        FROM dental_inventory_transactions 
        WHERE (notes LIKE ${'Used in Appointment #' + numericId + '%'} OR notes LIKE ${'Restored from Appointment #' + numericId + '%'} OR notes LIKE ${'Stock return from Appointment #' + numericId + '%'})
      `;
      isDeducted = txCheck.length > 0 && Number(txCheck[0].used_count) > Number(txCheck[0].restored_count);
    }
  }

  // 2. Fetch procedure templates and materials with fallbacks
  let procs = await sql`
    SELECT ap.template_id, m.inventory_item_id as item_id, m.quantity_used as quantity
    FROM dental_appointment_procedures ap
    JOIN dental_procedure_template_materials m ON ap.template_id = m.template_id
    WHERE ap.appointment_id = ${numericId}
  `;

  if (!procs.length) {
    procs = await sql`
      SELECT pt.id as template_id, m.inventory_item_id as item_id, m.quantity_used as quantity
      FROM dental_appointments a
      JOIN dental_procedure_templates pt ON LOWER(TRIM(a.treatment_type)) = LOWER(TRIM(pt.name))
      JOIN dental_procedure_template_materials m ON pt.id = m.template_id
      WHERE a.id = ${numericId}
    `;
  }

  if (!procs.length) {
    procs = await sql`
      SELECT tpi.template_id, m.inventory_item_id as item_id, m.quantity_used as quantity
      FROM dental_treatment_plan_items tpi
      JOIN dental_procedure_template_materials m ON tpi.template_id = m.template_id
      WHERE tpi.appointment_id = ${numericId} AND tpi.template_id IS NOT NULL
    `;
  }

  // Aggregate item quantities
  const aggregatedItems = new Map();
  for (const p of procs) {
    const itemId = Number(p.item_id);
    const qty = parseFloat(p.quantity || 0);
    if (qty <= 0) continue;
    aggregatedItems.set(itemId, (aggregatedItems.get(itemId) || 0) + qty);
  }

  // 3. Fetch existing movements to guarantee idempotency via composite key
  const existingMovements = await sql`
    SELECT item_id, reconciliation_key
    FROM dental_inventory_movements
    WHERE appointment_id = ${numericId}
  `;
  const reconciledItemIds = new Set(existingMovements.map((m) => Number(m.item_id)));

  const customItemMap = new Map();
  if (chosenStrategy === "custom" && Array.isArray(items)) {
    for (const it of items) {
      if (it && it.item_id) {
        customItemMap.set(Number(it.item_id), it);
      }
    }
  }

  const results = {
    appointment_id: numericId,
    strategy: chosenStrategy,
    new_status: newStatus,
    waste_items: [],
    returned_items: [],
    skipped_items: [],
  };

  // 4. Execute updates atomically inside a transaction
  await sql.transaction(async (tx) => {
    for (const [itemId, qty] of aggregatedItems.entries()) {
      const compositeKey = `${numericId}:${itemId}:reconciliation`;

      // If already reconciled with this composite key, skip to prevent double deductions/returns
      if (reconciledItemIds.has(itemId)) {
        results.skipped_items.push({ item_id: itemId, reason: "Already reconciled" });
        continue;
      }

      let action = "waste";
      let itemReason = reason;

      if (chosenStrategy === "return_stock") {
        action = "return";
        itemReason = itemReason || "Clerical mistake / early cancellation: returned to sterile stock";
      } else if (chosenStrategy === "custom") {
        const itemConfig = customItemMap.get(itemId);
        if (itemConfig && itemConfig.action === "return") {
          action = "return";
          itemReason = itemConfig.reason || itemReason || "Selected for stock return";
        } else {
          action = "waste";
          itemReason = itemConfig?.reason || itemReason || "Selected for clinical waste";
        }
      } else {
        // Default: 'waste'
        action = "waste";
        itemReason = itemReason || "Operatory tray prepped/exposed: marked as clinical waste";
      }

      if (action === "return") {
        if (isDeducted) {
          // Re-increment current_stock and quantity in inventory_items only if it was previously deducted
          const updateRes = await tx`
            UPDATE dental_inventory_items
            SET quantity = quantity + ${qty},
                current_stock = COALESCE(current_stock, quantity) + ${qty},
                updated_at = NOW()
            WHERE id = ${itemId}
            RETURNING quantity
          `;

          const newQty = updateRes.length ? parseFloat(updateRes[0].quantity) : 0;
          const prevQty = newQty - qty;

          // Log transaction in dental_inventory_transactions for auditability
          await tx`
            INSERT INTO dental_inventory_transactions (
              item_id, transaction_type, quantity, quantity_before, quantity_after,
              notes, performed_by
            )
            VALUES (
              ${itemId}, 'adjustment', ${qty}, ${prevQty}, ${newQty},
              ${'Stock return from Appointment #' + numericId + ': ' + itemReason}, ${userId}
            )
          `;
        }

        // Always log movement in dental_inventory_movements
        await tx`
          INSERT INTO dental_inventory_movements (
            appointment_id, item_id, movement_type, quantity, reason,
            reconciliation_key, performed_by
          )
          VALUES (
            ${numericId}, ${itemId}, 'stock_return', ${qty},
            ${isDeducted ? itemReason : (itemReason ? `${itemReason} (remained in sterile storage)` : 'Supplies remained in sterile storage (never deducted)')},
            ${compositeKey}, ${userId}
          )
          ON CONFLICT (reconciliation_key) DO NOTHING
        `;

        results.returned_items.push({ item_id: itemId, quantity: qty, reason: itemReason });
      } else {
        // 'waste':
        if (!isDeducted) {
          // Operatory tray was prepped/exposed, so supplies were wasted, but inventory was not yet deducted from stock!
          // Deduct from dental_inventory_items now to reflect waste
          const updateRes = await tx`
            UPDATE dental_inventory_items
            SET quantity = GREATEST(0, quantity - ${qty}),
                current_stock = GREATEST(0, COALESCE(current_stock, quantity) - ${qty}),
                updated_at = NOW()
            WHERE id = ${itemId}
            RETURNING quantity
          `;

          const newQty = updateRes.length ? parseFloat(updateRes[0].quantity) : 0;
          const prevQty = newQty + qty;

          await tx`
            INSERT INTO dental_inventory_transactions (
              item_id, transaction_type, quantity, quantity_before, quantity_after,
              notes, performed_by
            )
            VALUES (
              ${itemId}, 'used', ${-qty}, ${prevQty}, ${newQty},
              ${'Clinical waste from Appointment #' + numericId + ': ' + itemReason}, ${userId}
            )
          `;
        }

        // Always log movement in dental_inventory_movements
        await tx`
          INSERT INTO dental_inventory_movements (
            appointment_id, item_id, movement_type, quantity, reason,
            reconciliation_key, performed_by
          )
          VALUES (
            ${numericId}, ${itemId}, 'clinical_waste', ${qty}, ${itemReason},
            ${compositeKey}, ${userId}
          )
          ON CONFLICT (reconciliation_key) DO NOTHING
        `;

        results.waste_items.push({ item_id: itemId, quantity: qty, reason: itemReason });
      }
    }

    // 5. Reset procedure statuses appropriately
    const procStatus = newStatus === "cancelled" ? "cancelled" : "pending";
    await tx`
      UPDATE dental_appointment_procedures
      SET status = ${procStatus}, updated_at = NOW()
      WHERE appointment_id = ${numericId}
    `;

    // 6. Reset appointment status and clear inventory_deducted flag
    await tx`
      UPDATE dental_appointments
      SET status = ${newStatus},
          inventory_deducted = false,
          updated_at = NOW()
      WHERE id = ${numericId}
    `;
  });

  return results;
}
