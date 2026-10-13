import { describe, it, expect, vi } from "vitest";

// ============================================================================
// Logic Helpers mirroring API & UI Implementations for Audit & Verification
// ============================================================================

/**
 * Issue 1: Chronological Next Appointment Resolver
 * Queries / filters patient appointments to select the single chronologically
 * earliest upcoming appointment, prioritizing treatment-plan-linked visits,
 * and strictly excluding appointments assigned to OTHER treatment plans.
 */
export function resolveNextAppointment(appointments, now = new Date(), planId = null) {
  const nowDate = new Date(now);
  const nowTime = nowDate.getTime();
  const EXCLUDED_STATUSES = new Set(["cancelled", "completed", "no-show"]);

  const validUpcoming = appointments
    .filter((a) => {
      const scheduled = new Date(a.scheduled_at);
      const schedTime = scheduled.getTime();
      if (isNaN(schedTime)) return false;
      if (EXCLUDED_STATUSES.has(a.status)) return false;
      const durationMins = a.duration_minutes || 30;
      const endTime = schedTime + durationMins * 60000;
      return schedTime >= nowTime || endTime >= nowTime || (schedTime >= nowTime - 12 * 3600000 && ["scheduled", "confirmed", "in_progress", "arrived"].includes(a.status));
    })
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());

  if (validUpcoming.length === 0) return null;

  if (planId != null) {
    // 1. Prioritize appointment specifically linked to this plan
    const planLinked = validUpcoming.find(
      (a) => a.treatment_plan_id === planId || a.item_plan_id === planId
    );
    if (planLinked) return planLinked;

    // 2. Fallback to unassigned patient appointment that is NOT claimed by another plan
    const unassigned = validUpcoming.find(
      (a) => (!a.treatment_plan_id || a.treatment_plan_id === planId) &&
             (!a.item_plan_id || a.item_plan_id === planId)
    );
    return unassigned || null;
  }

  return validUpcoming[0];
}

/**
 * Issue 2: Relational Lab Order Mapper
 * Maps lab orders from source of truth to treatment plan items and plan level.
 * Prevents cross-procedure bleeding when multiple procedures share an appointment.
 */
export function mapLabOrdersToPlan(planId, items, labOrders) {
  const planItemIds = new Set(items.map((it) => it.id));
  const planApptIds = new Set(items.map((it) => it.appointment_id).filter(Boolean));

  // Lab orders associated with this plan
  const planLabs = labOrders.filter(
    (lo) =>
      lo.treatment_plan_id === planId ||
      (lo.procedure_id && planItemIds.has(lo.procedure_id)) ||
      (lo.appointment_id && planApptIds.has(lo.appointment_id) && (!lo.treatment_plan_id || lo.treatment_plan_id === planId))
  );

  const labsByProcId = new Map();
  for (const lo of planLabs) {
    if (lo.procedure_id) {
      const list = labsByProcId.get(lo.procedure_id) || [];
      list.push(lo);
      labsByProcId.set(lo.procedure_id, list);
    }
  }

  // Count items associated with each appointment to prevent cross-procedure bleed
  const itemsByApptId = new Map();
  for (const item of items) {
    if (item.appointment_id) {
      const list = itemsByApptId.get(item.appointment_id) || [];
      list.push(item);
      itemsByApptId.set(item.appointment_id, list);
    }
  }

  const enrichedItems = items.map((item) => {
    const direct = labsByProcId.get(item.id) || [];
    const fromAppt = [];
    if (item.appointment_id) {
      const procsOnAppt = itemsByApptId.get(item.appointment_id) || [];
      // Only attach appointment-level unassigned lab orders if this procedure is the single procedure on the appointment
      if (procsOnAppt.length === 1) {
        for (const lo of planLabs) {
          if (!lo.procedure_id && lo.appointment_id === item.appointment_id) {
            fromAppt.push(lo);
          }
        }
      }
    }

    const combined = [...direct];
    for (const al of fromAppt) {
      if (!combined.some((x) => x.id === al.id)) combined.push(al);
    }
    return {
      ...item,
      lab_orders: combined,
      has_lab_order: combined.length > 0,
      lab_order: combined[0] || null,
    };
  });

  return { planLabs, enrichedItems };
}

/**
 * Issue 3: Appointment Procedure Synchronization Simulator
 * Models the resilient relational sync logic in syncAppointmentProceduresToTreatmentPlan.
 */
export function simulateAppointmentSync({
  existingPlanItems,
  appointmentId,
  appointmentStatus = "completed",
  appointmentProcedures = [],
}) {
  let items = existingPlanItems.map((it) => ({ ...it }));
  const claimedItemIds = new Set();
  const validApIds = new Set(appointmentProcedures.map((ap) => ap.id));

  let nextSortOrder = Math.max(0, ...items.map((it) => it.sort_order || 0)) + 1;

  for (const ap of appointmentProcedures) {
    const procName = ap.template_name || `Procedure #${ap.template_id}`;
    const apPrice = Number(ap.discounted_unit_price ?? ap.cost_override ?? ap.original_unit_price ?? ap.default_cost ?? 0);
    const qty = 1;

    let procStatus = appointmentStatus === "completed" ? "completed" : "in_progress";

    // 1. Direct match by appointment_procedure_id
    const directMatch = items.find((it) => it.appointment_procedure_id === ap.id);
    if (directMatch) {
      claimedItemIds.add(directMatch.id);
      const currentPrice = Number(directMatch.unit_price ?? directMatch.cost ?? 0);
      const resolvedPrice = ap.manual_price_override ? apPrice : (currentPrice >= 0 && directMatch.unit_price !== null ? currentPrice : apPrice);
      directMatch.unit_price = resolvedPrice;
      directMatch.total_price = resolvedPrice * (directMatch.quantity || qty);
      directMatch.cost = directMatch.total_price;
      directMatch.status = procStatus;
      continue;
    }

    // 2. Re-link item already attached to this appointment whose appointment_procedure_id was regenerated or detached
    const reconnected = items.find(
      (it) =>
        !claimedItemIds.has(it.id) &&
        it.appointment_id === appointmentId &&
        ((it.template_id && it.template_id === ap.template_id) ||
         (it.procedure_name && procName && it.procedure_name.trim().toLowerCase() === procName.trim().toLowerCase()))
    );
    if (reconnected) {
      claimedItemIds.add(reconnected.id);
      reconnected.appointment_procedure_id = ap.id;
      reconnected.status = procStatus;
      const currentPrice = Number(reconnected.unit_price ?? reconnected.cost ?? 0);
      const resolvedPrice = ap.manual_price_override ? apPrice : (currentPrice >= 0 && reconnected.unit_price !== null ? currentPrice : apPrice);
      reconnected.unit_price = resolvedPrice;
      reconnected.total_price = resolvedPrice * (reconnected.quantity || qty);
      reconnected.cost = reconnected.total_price;
      continue;
    }

    // 3. Match unlinked planned procedure ONLY by matching template_id or name
    const matchedPlanned = items.find(
      (it) =>
        !claimedItemIds.has(it.id) &&
        !it.appointment_id &&
        ((it.template_id && it.template_id === ap.template_id) ||
         (it.procedure_name && procName && it.procedure_name.trim().toLowerCase() === procName.trim().toLowerCase()))
    );

    if (matchedPlanned) {
      claimedItemIds.add(matchedPlanned.id);
      matchedPlanned.appointment_id = appointmentId;
      matchedPlanned.appointment_procedure_id = ap.id;
      matchedPlanned.status = procStatus;
      const currentPrice = Number(matchedPlanned.unit_price ?? matchedPlanned.cost ?? 0);
      const resolvedPrice = ap.manual_price_override ? apPrice : (currentPrice >= 0 && matchedPlanned.unit_price !== null ? currentPrice : apPrice);
      matchedPlanned.unit_price = resolvedPrice;
      matchedPlanned.total_price = resolvedPrice * (matchedPlanned.quantity || qty);
      matchedPlanned.cost = matchedPlanned.total_price;
    } else {
      // 4. No planned item matched (e.g. Recheck or consultation added in visit):
      // Insert as a new treatment plan item! NEVER hijack unrelated items!
      const newItem = {
        id: Math.max(0, ...items.map((i) => i.id)) + 1,
        plan_id: 1,
        appointment_id: appointmentId,
        appointment_procedure_id: ap.id,
        template_id: ap.template_id,
        procedure_name: procName,
        quantity: qty,
        unit_price: apPrice,
        total_price: apPrice * qty,
        cost: apPrice * qty,
        status: procStatus,
        sort_order: nextSortOrder++,
      };
      items.push(newItem);
      claimedItemIds.add(newItem.id);
    }
  }

  // 5. Reset items whose appointment procedures were removed
  for (const it of items) {
    if (it.appointment_id === appointmentId && !claimedItemIds.has(it.id)) {
      it.appointment_id = null;
      it.appointment_procedure_id = null;
      it.status = "planned";
    }
  }

  return items;
}

/**
 * Issue 4: Treatment Plan Item → Invoice Line Resolution
 * Resolves pricing faithfully preserving agreed prices, discounts, and preventing zeroing or double discounting.
 */
export function resolveInvoiceItemPricing(tpItem, catalogTemplate = null) {
  const qty = Number(tpItem.quantity || 1);
  const hasDiscounted = tpItem.discounted_unit_price != null && Number(tpItem.discounted_unit_price) >= 0;
  const hasUnitPrice = tpItem.unit_price != null && Number(tpItem.unit_price) >= 0;
  const hasTotalPrice = tpItem.total_price != null && Number(tpItem.total_price) >= 0;

  // Determine effective unit price preserving plan agreed price
  let effectiveUnitPrice = 0;
  if (hasDiscounted) {
    effectiveUnitPrice = Number(tpItem.discounted_unit_price);
  } else if (hasUnitPrice) {
    effectiveUnitPrice = Number(tpItem.unit_price);
  } else if (hasTotalPrice && qty > 0) {
    effectiveUnitPrice = Number(tpItem.total_price) / qty;
  } else if (tpItem.cost != null && Number(tpItem.cost) >= 0 && qty > 0) {
    effectiveUnitPrice = Number(tpItem.cost) / qty;
  } else if (catalogTemplate) {
    effectiveUnitPrice = Number(catalogTemplate.default_cost || catalogTemplate.cost || 0);
  }

  const effectiveTotal = qty * effectiveUnitPrice;

  return {
    source_type: "treatment_plan_item",
    treatment_plan_item_id: tpItem.id,
    template_id: tpItem.template_id,
    description: tpItem.procedure_name,
    quantity: qty,
    unit_price: effectiveUnitPrice,
    total: effectiveTotal,
    original_unit_price: Number(tpItem.original_unit_price ?? (tpItem.unit_price != null ? tpItem.unit_price : effectiveUnitPrice)),
    discounted_unit_price: effectiveUnitPrice,
    bundle_discount_amount: 0, // Zeroed out so invoice totals do not double-discount
    manual_price_override: true, // Prevents catalog bundle recalculation from wiping agreed plan prices
    source_bundle_id: tpItem.source_bundle_id || null,
    bundle_instance_id: tpItem.bundle_instance_id || null,
  };
}

/**
 * Proportional Amount Paid Calculator across Multi-Plan Invoices & Partial Payments
 */
export function calculatePlanAmountPaid(planId, invoices, invoiceItems, payments) {
  let totalPlanPaid = 0;

  for (const inv of invoices) {
    const invPayments = payments.filter((p) => p.invoice_id === inv.id);
    const invPaid = invPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const invTotal = Number(inv.total || 0);

    const itemsOnInv = invoiceItems.filter((it) => it.invoice_id === inv.id);
    const planItems = itemsOnInv.filter((it) => {
      if (it.treatment_plan_id === planId) return true;
      if (it.source_type === "treatment_plan" && it.source_id === planId) return true;
      if (inv.treatment_plan_id === planId && !it.treatment_plan_id) return true;
      return false;
    });

    let planItemsTotal = 0;
    if (itemsOnInv.length > 0) {
      planItemsTotal = planItems.reduce((sum, it) => sum + Number(it.total || 0), 0);
    } else if (inv.treatment_plan_id === planId) {
      planItemsTotal = invTotal;
    }

    const payRatio = invTotal > 0 ? Math.min(1, Math.max(0, invPaid / invTotal)) : 1;
    const planPaid = Math.min(planItemsTotal, planItemsTotal * payRatio);
    totalPlanPaid += planPaid;
  }

  return totalPlanPaid;
}

/**
 * Commission Provider and Rate Resolver
 */
export function resolveCommissionDoctorAndRate({
  item,
  invoice,
  appointmentDoctors = {},
  treatmentPlans = {},
  appointmentProcedures = {},
  procedureCommissions = {},
  users = {},
}) {
  let doctorId = null;
  let templateId = item.template_id || null;

  // 1. Direct item appointment
  if (item.appointment_id && appointmentDoctors[item.appointment_id]) {
    doctorId = appointmentDoctors[item.appointment_id];
  }

  // 2. Procedure source
  if (!doctorId && item.source_type === "procedure" && item.source_id) {
    const ap = appointmentProcedures[item.source_id];
    if (ap) {
      doctorId = ap.dentist_id;
      if (!templateId) templateId = ap.template_id;
    }
  }

  // 3. Treatment plan link (uses dentist_id or approved_by, NEVER created_by)
  if (!doctorId && item.treatment_plan_id) {
    const tp = treatmentPlans[item.treatment_plan_id];
    if (tp) doctorId = tp.dentist_id || tp.approved_by;
  }

  // 4. Invoice appointment
  if (!doctorId && invoice.appointment_id && appointmentDoctors[invoice.appointment_id]) {
    doctorId = appointmentDoctors[invoice.appointment_id];
  }

  // 5. Invoice creator
  if (!doctorId && invoice.created_by) {
    doctorId = invoice.created_by;
  }

  if (!doctorId) return null;

  const doctor = users[doctorId];
  if (!doctor || doctor.commission_mode === "none") return null;

  let rate = parseFloat(doctor.commission_rate) || 0;
  if (templateId && procedureCommissions[`${doctorId}_${templateId}`]) {
    rate = parseFloat(procedureCommissions[`${doctorId}_${templateId}`]);
  }

  if (rate <= 0) return null;

  const commissionAmount = (parseFloat(item.total) * rate) / 100;
  return {
    doctorId,
    templateId,
    rate,
    commissionAmount,
  };
}

/**
 * Lab Orders Stats Calculator
 */
export function calculateLabStats(orders) {
  let total_count = orders.length;
  let draft_count = 0;
  let sent_count = 0;
  let received_count = 0;
  let ready_unassigned_count = 0;
  let delivered_count = 0;

  for (const o of orders) {
    const s = (o.status || "").toLowerCase();
    if (s === "draft") draft_count++;
    else if (s === "sent" || s === "sent_to_lab" || s === "pending") sent_count++;
    else if (s === "received") {
      received_count++;
      if (!o.appointment_id) ready_unassigned_count++;
    } else if (s === "delivered") delivered_count++;
  }

  return {
    total_count,
    draft_count,
    sent_count,
    pending_count: sent_count,
    received_count,
    ready_unassigned_count,
    delivered_count,
  };
}

// ============================================================================
// Vitest Test Cases Covering All 4 Requirements & Edge Cases
// ============================================================================

describe("Treatment Plans Integration & Data Linking Audit Suite", () => {
  // --------------------------------------------------------------------------
  // Requirement 1: Next Appointment Chronological Selection & Status Filtering
  // --------------------------------------------------------------------------
  describe("Issue 1: Next Appointment Selection", () => {
    const fixedNow = new Date("2026-10-10T10:00:00Z");

    it("selects the chronologically earliest future appointment and excludes past appointments", () => {
      const appointments = [
        { id: 1, scheduled_at: "2026-10-05T09:00:00Z", status: "scheduled", patient_id: 100 }, // past
        { id: 2, scheduled_at: "2026-10-25T14:00:00Z", status: "scheduled", patient_id: 100 }, // later future
        { id: 3, scheduled_at: "2026-10-15T11:00:00Z", status: "scheduled", patient_id: 100 }, // earlier future
      ];

      const next = resolveNextAppointment(appointments, fixedNow);
      expect(next).not.toBeNull();
      expect(next.id).toBe(3); // Oct 15 comes before Oct 25
      expect(next.scheduled_at).toBe("2026-10-15T11:00:00Z");
    });

    it("strictly excludes cancelled, completed, and no-show appointments even if in the future", () => {
      const appointments = [
        { id: 1, scheduled_at: "2026-10-12T09:00:00Z", status: "cancelled", patient_id: 100 },
        { id: 2, scheduled_at: "2026-10-13T10:00:00Z", status: "completed", patient_id: 100 },
        { id: 3, scheduled_at: "2026-10-14T11:00:00Z", status: "no-show", patient_id: 100 },
        { id: 4, scheduled_at: "2026-10-18T14:00:00Z", status: "confirmed", patient_id: 100 },
      ];

      const next = resolveNextAppointment(appointments, fixedNow);
      expect(next).not.toBeNull();
      expect(next.id).toBe(4);
      expect(next.status).toBe("confirmed");
    });

    it("prioritizes appointments linked specifically to the treatment plan", () => {
      const planId = 42;
      const appointments = [
        { id: 1, scheduled_at: "2026-10-14T09:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: null }, // sooner general appt
        { id: 2, scheduled_at: "2026-10-20T10:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: planId }, // plan-linked appt
      ];

      const next = resolveNextAppointment(appointments, fixedNow, planId);
      expect(next).not.toBeNull();
      expect(next.id).toBe(2);
      expect(next.treatment_plan_id).toBe(planId);
    });

    it("strictly excludes appointments claimed by OTHER treatment plans", () => {
      const currentPlanId = 10;
      const otherPlanId = 20;
      const appointments = [
        // Sooner appointment belonging to Plan 20
        { id: 1, scheduled_at: "2026-10-12T09:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: otherPlanId },
        // Later unassigned appointment for patient
        { id: 2, scheduled_at: "2026-10-18T10:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: null },
      ];

      // When resolving next appointment for Plan 10, it must NOT pick Plan 20's appointment!
      const next = resolveNextAppointment(appointments, fixedNow, currentPlanId);
      expect(next).not.toBeNull();
      expect(next.id).toBe(2); // Picks unassigned appointment #2, not Plan 20's appointment #1
    });

    it("returns null when no upcoming appointments exist for this plan or unassigned", () => {
      const currentPlanId = 10;
      const otherPlanId = 20;
      const appointments = [
        // Only an appointment for Plan 20 exists
        { id: 1, scheduled_at: "2026-10-12T09:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: otherPlanId },
      ];

      const next = resolveNextAppointment(appointments, fixedNow, currentPlanId);
      expect(next).toBeNull();
    });

    it("selects earliest upcoming visit when multiple upcoming visits exist for the same plan", () => {
      const planId = 15;
      const appointments = [
        { id: 1, scheduled_at: "2026-10-22T09:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: planId },
        { id: 2, scheduled_at: "2026-10-16T14:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: planId },
        { id: 3, scheduled_at: "2026-11-05T10:00:00Z", status: "scheduled", patient_id: 100, treatment_plan_id: planId },
      ];

      const next = resolveNextAppointment(appointments, fixedNow, planId);
      expect(next).not.toBeNull();
      expect(next.id).toBe(2); // Oct 16 is earliest
    });
  });

  // --------------------------------------------------------------------------
  // Requirement 2: Sent to Lab Order Source of Truth Integration
  // --------------------------------------------------------------------------
  describe("Issue 2: Sent to Lab Order Relational Linking", () => {
    it("associates lab orders directly via treatment_plan_id and maps to individual procedures without cross-procedure bleed", () => {
      const planId = 10;
      const items = [
        { id: 101, procedure_name: "Porcelain Crown", appointment_id: 50 },
        { id: 102, procedure_name: "Tooth Extraction", appointment_id: 50 }, // same appointment, NO lab order
        { id: 103, procedure_name: "Composite Filling", appointment_id: null },
      ];

      const labOrders = [
        {
          id: 5001,
          treatment_plan_id: 10,
          procedure_id: 101,
          lab_name: "Apex Dental Lab",
          item_name: "Zirconia Crown #14",
          status: "in_progress",
          patient_fee: 450,
          cost: 150,
          appointment_id: 50,
        },
      ];

      const { planLabs, enrichedItems } = mapLabOrdersToPlan(planId, items, labOrders);

      // Lab order is linked to Crown #101
      const crownItem = enrichedItems.find((i) => i.id === 101);
      expect(crownItem.has_lab_order).toBe(true);
      expect(crownItem.lab_orders).toHaveLength(1);
      expect(crownItem.lab_orders[0].item_name).toBe("Zirconia Crown #14");

      // Extraction #102 on the SAME appointment must NOT have Crown's lab order attached (no bleed!)
      const extractionItem = enrichedItems.find((i) => i.id === 102);
      expect(extractionItem.has_lab_order).toBe(false);
      expect(extractionItem.lab_orders).toHaveLength(0);

      // Filling #103 also has no lab order
      const fillingItem = enrichedItems.find((i) => i.id === 103);
      expect(fillingItem.has_lab_order).toBe(false);
      expect(fillingItem.lab_orders).toHaveLength(0);
    });

    it("correctly handles multiple lab orders belonging to the same procedure", () => {
      const planId = 10;
      const items = [{ id: 101, procedure_name: "Implant Crown", appointment_id: 50 }];

      const labOrders = [
        {
          id: 5001,
          treatment_plan_id: 10,
          procedure_id: 101,
          lab_name: "Apex Lab",
          item_name: "Custom Titanium Abutment",
          status: "completed",
        },
        {
          id: 5002,
          treatment_plan_id: 10,
          procedure_id: 101,
          lab_name: "Apex Lab",
          item_name: "Screw-Retained Crown",
          status: "in_progress",
        },
      ];

      const { enrichedItems } = mapLabOrdersToPlan(planId, items, labOrders);
      expect(enrichedItems[0].lab_orders).toHaveLength(2);
      expect(enrichedItems[0].lab_orders.map((l) => l.item_name)).toEqual([
        "Custom Titanium Abutment",
        "Screw-Retained Crown",
      ]);
    });

    it("accurately handles appointment-linked lab order fallback when procedure_id is null only if single procedure", () => {
      const planId = 10;
      const items = [{ id: 101, procedure_name: "Denture", appointment_id: 60 }];

      const labOrders = [
        {
          id: 6001,
          treatment_plan_id: 10,
          procedure_id: null, // linked only at appointment level
          appointment_id: 60,
          lab_name: "Prosthetics Pro",
          item_name: "Complete Upper Denture",
          status: "received",
        },
      ];

      const { enrichedItems } = mapLabOrdersToPlan(planId, items, labOrders);
      expect(enrichedItems[0].has_lab_order).toBe(true);
      expect(enrichedItems[0].lab_orders[0].item_name).toBe("Complete Upper Denture");
    });
  });

  // --------------------------------------------------------------------------
  // Requirement 3: Recheck Treatment Plan ↔ Appointment Structure
  // --------------------------------------------------------------------------
  describe("Issue 3: Recheck Procedure & Treatment Plan Appointment Structure", () => {
    it("never hijacks or overwrites an unrelated planned procedure when an appointment contains a Recheck", () => {
      const existingPlanItems = [
        {
          id: 1,
          plan_id: 1,
          template_id: 5,
          procedure_name: "Porcelain Crown",
          quantity: 1,
          unit_price: 850,
          total_price: 850,
          cost: 850,
          status: "planned",
          appointment_id: null,
          appointment_procedure_id: null,
          sort_order: 1,
        },
      ];

      // Doctor conducts an appointment that has a Recheck procedure ($0)
      const appointmentProcedures = [
        {
          id: 991,
          template_id: 12, // Recheck template
          template_name: "Follow-up Recheck",
          default_cost: 0,
          cost_override: 0,
          status: "completed",
        },
      ];

      const updatedItems = simulateAppointmentSync({
        existingPlanItems,
        appointmentId: 44,
        appointmentStatus: "completed",
        appointmentProcedures,
      });

      // The existing Crown MUST remain intact!
      const crown = updatedItems.find((i) => i.template_id === 5);
      expect(crown).toBeDefined();
      expect(crown.procedure_name).toBe("Porcelain Crown");
      expect(crown.unit_price).toBe(850);
      expect(crown.status).toBe("planned");
      expect(crown.appointment_id).toBeNull(); // not hijacked!

      // The Recheck MUST be added as a separate procedure
      const recheck = updatedItems.find((i) => i.template_id === 12);
      expect(recheck).toBeDefined();
      expect(recheck.procedure_name).toBe("Follow-up Recheck");
      expect(recheck.unit_price).toBe(0);
      expect(recheck.appointment_id).toBe(44);
      expect(recheck.appointment_procedure_id).toBe(991);
      expect(recheck.status).toBe("completed");

      // Total count is now 2
      expect(updatedItems).toHaveLength(2);
    });

    it("reconnects existing appointment procedure when appointment is rescheduled/edited without duplicate creation", () => {
      // Scenario: Recheck procedure was already synced to appointment #44 with appointment_procedure_id 991
      const existingPlanItems = [
        {
          id: 10,
          plan_id: 1,
          template_id: 12,
          procedure_name: "Follow-up Recheck",
          quantity: 1,
          unit_price: 0,
          total_price: 0,
          cost: 0,
          status: "in_progress",
          appointment_id: 44,
          appointment_procedure_id: 991,
          sort_order: 1,
        },
      ];

      // Appointment was updated/rescheduled: PUT /api/appointments/44 deletes and re-inserts
      // appointment procedures, producing a new procedure ID: 1050
      const appointmentProcedures = [
        {
          id: 1050, // newly generated ID
          template_id: 12,
          template_name: "Follow-up Recheck",
          default_cost: 0,
          cost_override: 0,
          status: "completed",
        },
      ];

      const updatedItems = simulateAppointmentSync({
        existingPlanItems,
        appointmentId: 44,
        appointmentStatus: "completed",
        appointmentProcedures,
      });

      // Must NOT duplicate: count remains 1!
      expect(updatedItems).toHaveLength(1);
      expect(updatedItems[0].id).toBe(10); // same treatment plan item preserved!
      expect(updatedItems[0].appointment_procedure_id).toBe(1050); // reconnected!
      expect(updatedItems[0].status).toBe("completed");
    });

    it("correctly links when an appointment procedure matches a planned procedure by template_id", () => {
      const existingPlanItems = [
        {
          id: 1,
          plan_id: 1,
          template_id: 5,
          procedure_name: "Root Canal Therapy",
          quantity: 1,
          unit_price: 600, // custom agreed price
          total_price: 600,
          cost: 600,
          status: "planned",
          appointment_id: null,
          appointment_procedure_id: null,
          sort_order: 1,
        },
      ];

      const appointmentProcedures = [
        {
          id: 992,
          template_id: 5, // matches RCT
          template_name: "Root Canal Therapy",
          default_cost: 750, // catalog is higher
          status: "completed",
        },
      ];

      const updatedItems = simulateAppointmentSync({
        existingPlanItems,
        appointmentId: 45,
        appointmentStatus: "completed",
        appointmentProcedures,
      });

      expect(updatedItems).toHaveLength(1);
      const rct = updatedItems[0];
      expect(rct.id).toBe(1);
      expect(rct.appointment_id).toBe(45);
      expect(rct.appointment_procedure_id).toBe(992);
      expect(rct.status).toBe("completed");
      // Preserved agreed price ($600) instead of blindly clobbering to catalog ($750)
      expect(rct.unit_price).toBe(600);
      expect(rct.total_price).toBe(600);
    });

    it("resets an item to planned if it is removed from the appointment procedures list", () => {
      const existingPlanItems = [
        {
          id: 1,
          plan_id: 1,
          template_id: 5,
          procedure_name: "Tooth Extraction",
          quantity: 1,
          unit_price: 200,
          status: "completed",
          appointment_id: 46,
          appointment_procedure_id: 993,
          sort_order: 1,
        },
      ];

      // Appointment now has 0 procedures
      const updatedItems = simulateAppointmentSync({
        existingPlanItems,
        appointmentId: 46,
        appointmentStatus: "in_progress",
        appointmentProcedures: [],
      });

      expect(updatedItems).toHaveLength(1);
      expect(updatedItems[0].appointment_id).toBeNull();
      expect(updatedItems[0].appointment_procedure_id).toBeNull();
      expect(updatedItems[0].status).toBe("planned");
    });
  });

  // --------------------------------------------------------------------------
  // Requirement 4: Treatment Plan → Invoice Price Integrity
  // --------------------------------------------------------------------------
  describe("Issue 4: Treatment Plan → Invoice Price Integrity", () => {
    it("preserves custom agreed prices when invoicing instead of re-reading catalog rates", () => {
      const tpItem = {
        id: 201,
        template_id: 10,
        procedure_name: "Premium Ceramic Crown",
        quantity: 1,
        unit_price: 450, // Agreed in plan
        total_price: 450,
      };

      const catalogTemplate = {
        id: 10,
        name: "Premium Ceramic Crown",
        default_cost: 650, // Current higher catalog price
      };

      const invoiceItem = resolveInvoiceItemPricing(tpItem, catalogTemplate);
      expect(invoiceItem.unit_price).toBe(450);
      expect(invoiceItem.total).toBe(450);
      expect(invoiceItem.manual_price_override).toBe(true);
      expect(invoiceItem.source_type).toBe("treatment_plan_item");
    });

    it("correctly respects discounted_unit_price from treatment plan item without double-discounting", () => {
      const tpItem = {
        id: 202,
        template_id: 15,
        procedure_name: "Dental Cleaning",
        quantity: 2,
        unit_price: 100,
        discounted_unit_price: 75, // 25% discount applied in plan
        total_price: 150,
        bundle_discount_amount: 25,
      };

      const invoiceItem = resolveInvoiceItemPricing(tpItem);
      expect(invoiceItem.unit_price).toBe(75);
      expect(invoiceItem.quantity).toBe(2);
      expect(invoiceItem.total).toBe(150);
      expect(invoiceItem.discounted_unit_price).toBe(75);
      // bundle_discount_amount MUST be 0 so invoice calculation doesn't subtract 25 twice!
      expect(invoiceItem.bundle_discount_amount).toBe(0);
    });

    it("correctly handles deliberately free follow-up procedures (price 0) without falling back to catalog", () => {
      const tpItem = {
        id: 203,
        template_id: 30,
        procedure_name: "Post-Op Suture Removal",
        quantity: 1,
        unit_price: 0,
        total_price: 0,
        cost: 0,
      };

      const catalogTemplate = {
        id: 30,
        default_cost: 50,
      };

      const invoiceItem = resolveInvoiceItemPricing(tpItem, catalogTemplate);
      expect(invoiceItem.unit_price).toBe(0);
      expect(invoiceItem.total).toBe(0);
    });

    it("locks in bundle items with manual_price_override: true and zero bundle_discount_amount so bundle recalculation does not distort agreed pricing", () => {
      const tpItem = {
        id: 204,
        template_id: 40,
        procedure_name: "Orthodontic Aligners Tier 1",
        quantity: 1,
        unit_price: 1800,
        total_price: 1800,
        source_bundle_id: "bundle_ortho_combo",
        bundle_instance_id: "inst_789",
        bundle_discount_amount: 200,
      };

      const invoiceItem = resolveInvoiceItemPricing(tpItem);
      expect(invoiceItem.manual_price_override).toBe(true);
      expect(invoiceItem.source_bundle_id).toBe("bundle_ortho_combo");
      expect(invoiceItem.bundle_instance_id).toBe("inst_789");
      expect(invoiceItem.unit_price).toBe(1800);
      expect(invoiceItem.total).toBe(1800);
      expect(invoiceItem.bundle_discount_amount).toBe(0);
    });

    it("correctly calculates invoice totals across multiple line items with different quantities and prices", () => {
      const planItems = [
        { id: 1, quantity: 2, unit_price: 150, total_price: 300, procedure_name: "Composite 2-Surface" },
        { id: 2, quantity: 1, unit_price: 500, discounted_unit_price: 400, total_price: 400, procedure_name: "Zirconia Inlay" },
        { id: 3, quantity: 1, unit_price: 0, total_price: 0, procedure_name: "Clinical Recheck" },
      ];

      const invoiceLines = planItems.map((item) => resolveInvoiceItemPricing(item));

      const subtotal = invoiceLines.reduce((sum, item) => sum + item.total, 0);
      expect(subtotal).toBe(700); // 300 + 400 + 0 = 700

      const overallPlanDiscount = 50;
      const finalInvoiceTotal = Math.max(0, subtotal - overallPlanDiscount);
      expect(finalInvoiceTotal).toBe(650);
    });
  });

  // --------------------------------------------------------------------------
  // Requirement 5: Amount Paid & Multi-Invoice Partial Payment Integration
  // --------------------------------------------------------------------------
  describe("Issue 5: Treatment Plan Amount Paid & Invoicing Allocation", () => {
    it("reports exact amount paid for a dedicated fully paid invoice", () => {
      const planId = 41;
      const invoices = [{ id: 10, total: 3750, treatment_plan_id: planId }];
      const invoiceItems = [
        { id: 1, invoice_id: 10, treatment_plan_id: planId, total: 250 },
        { id: 2, invoice_id: 10, treatment_plan_id: planId, total: 3500 },
      ];
      const payments = [{ id: 1, invoice_id: 10, amount: 3750 }];

      const paid = calculatePlanAmountPaid(planId, invoices, invoiceItems, payments);
      expect(paid).toBe(3750);
    });

    it("reports 0 amount paid when invoices exist but no payments have been made", () => {
      const planId = 25;
      const invoices = [{ id: 77, total: 250, treatment_plan_id: planId }];
      const invoiceItems = [{ id: 78, invoice_id: 77, treatment_plan_id: planId, total: 250 }];
      const payments = []; // No payments recorded

      const paid = calculatePlanAmountPaid(planId, invoices, invoiceItems, payments);
      expect(paid).toBe(0);
    });

    it("correctly handles partial payments proportionally without overcounting", () => {
      const planId = 10;
      const invoices = [{ id: 5, total: 1000, treatment_plan_id: planId }];
      const invoiceItems = [{ id: 1, invoice_id: 5, treatment_plan_id: planId, total: 1000 }];
      const payments = [{ id: 1, invoice_id: 5, amount: 400 }]; // 40% paid

      const paid = calculatePlanAmountPaid(planId, invoices, invoiceItems, payments);
      expect(paid).toBe(400);
    });

    it("correctly calculates plan portion on an invoice bundling procedures from MULTIPLE treatment plans", () => {
      // Like invoice #78 which bundled procedures from Plan 41 ($3,750), Plan 12 ($7,500), and other items
      const planA = 41;
      const planB = 12;

      const invoices = [
        { id: 78, total: 15000, treatment_plan_id: null }, // Multi-plan invoice
      ];
      const invoiceItems = [
        // Items for Plan A (total $3,750)
        { id: 79, invoice_id: 78, treatment_plan_id: planA, total: 250 },
        { id: 80, invoice_id: 78, treatment_plan_id: planA, total: 3500 },
        // Items for Plan B (total $7,500)
        { id: 82, invoice_id: 78, treatment_plan_id: planB, total: 3750 },
        { id: 83, invoice_id: 78, treatment_plan_id: planB, total: 3750 },
        // Other item ($3,750)
        { id: 84, invoice_id: 78, treatment_plan_id: null, total: 3750 },
      ];

      // Fully paid invoice
      const paymentsFull = [{ id: 1, invoice_id: 78, amount: 15000 }];
      expect(calculatePlanAmountPaid(planA, invoices, invoiceItems, paymentsFull)).toBe(3750);
      expect(calculatePlanAmountPaid(planB, invoices, invoiceItems, paymentsFull)).toBe(7500);

      // Half-paid invoice (partial payment $7,500 of $15,000)
      const paymentsHalf = [{ id: 2, invoice_id: 78, amount: 7500 }];
      expect(calculatePlanAmountPaid(planA, invoices, invoiceItems, paymentsHalf)).toBe(1875); // 50% of 3750
      expect(calculatePlanAmountPaid(planB, invoices, invoiceItems, paymentsHalf)).toBe(3750); // 50% of 7500
    });

    it("correctly aggregates payments across multiple distinct invoices for the same plan", () => {
      const planId = 12;
      const invoices = [
        { id: 59, total: 450, treatment_plan_id: planId },
        { id: 78, total: 10000, treatment_plan_id: null },
      ];
      const invoiceItems = [
        { id: 1, invoice_id: 59, treatment_plan_id: planId, total: 450 },
        { id: 2, invoice_id: 78, treatment_plan_id: planId, total: 5000 },
        { id: 3, invoice_id: 78, treatment_plan_id: 99, total: 5000 },
      ];
      const payments = [
        { id: 10, invoice_id: 59, amount: 450 },
        { id: 11, invoice_id: 78, amount: 10000 },
      ];

      const paid = calculatePlanAmountPaid(planId, invoices, invoiceItems, payments);
      expect(paid).toBe(5450); // 450 + 5000
    });
  });

  // --------------------------------------------------------------------------
  // Requirement 6: Payroll Commission Sync Provider Resolution
  // --------------------------------------------------------------------------
  describe("Issue 6: Payroll Commission Sync Provider & Rate Resolution", () => {
    const mockUsers = {
      4: { id: 4, commission_rate: "15.00", commission_mode: "percentage" },
      5: { id: 5, commission_rate: "20.00", commission_mode: "percentage" },
      6: { id: 6, commission_rate: "0.00", commission_mode: "none" },
    };

    it("resolves provider from linked appointment", () => {
      const res = resolveCommissionDoctorAndRate({
        item: { id: 1, appointment_id: 10, total: "1000.00" },
        invoice: { id: 1 },
        appointmentDoctors: { 10: 4 },
        users: mockUsers,
      });

      expect(res).not.toBeNull();
      expect(res.doctorId).toBe(4);
      expect(res.rate).toBe(15);
      expect(res.commissionAmount).toBe(150);
    });

    it("resolves provider from appointment_procedures when item source_type is procedure", () => {
      const res = resolveCommissionDoctorAndRate({
        item: { id: 2, source_type: "procedure", source_id: 86, total: "2000.00" },
        invoice: { id: 2 },
        appointmentProcedures: { 86: { dentist_id: 5, template_id: 12 } },
        users: mockUsers,
      });

      expect(res).not.toBeNull();
      expect(res.doctorId).toBe(5);
      expect(res.rate).toBe(20);
      expect(res.commissionAmount).toBe(400);
    });

    it("resolves provider from treatment plan (dentist_id or approved_by) without referencing created_by", () => {
      const res = resolveCommissionDoctorAndRate({
        item: { id: 3, treatment_plan_id: 41, total: "500.00" },
        invoice: { id: 3 },
        treatmentPlans: { 41: { dentist_id: 4, approved_by: null } },
        users: mockUsers,
      });

      expect(res).not.toBeNull();
      expect(res.doctorId).toBe(4);
      expect(res.commissionAmount).toBe(75);
    });

    it("applies procedure-specific commission override from dental_procedure_commissions", () => {
      const res = resolveCommissionDoctorAndRate({
        item: { id: 4, appointment_id: 10, template_id: 25, total: "1000.00" },
        invoice: { id: 4 },
        appointmentDoctors: { 10: 4 },
        procedureCommissions: { "4_25": "25.00" }, // Special 25% override instead of default 15%
        users: mockUsers,
      });

      expect(res).not.toBeNull();
      expect(res.rate).toBe(25);
      expect(res.commissionAmount).toBe(250);
    });

    it("skips doctor when commission_mode is none or rate is zero", () => {
      const res = resolveCommissionDoctorAndRate({
        item: { id: 5, appointment_id: 20, total: "1000.00" },
        invoice: { id: 5 },
        appointmentDoctors: { 20: 6 },
        users: mockUsers,
      });

      expect(res).toBeNull();
    });
  });

  // --------------------------------------------------------------------------
  // Requirement 7: Labs "Sent to Lab" Source of Truth Aggregation
  // --------------------------------------------------------------------------
  describe("Issue 7: Labs Status & Counter Aggregation", () => {
    it("accurately aggregates sent_count and pending_count for 'sent', 'sent_to_lab', and 'pending' aliases", () => {
      const orders = [
        { id: 1, status: "sent", item_name: "Crown" },
        { id: 2, status: "sent_to_lab", item_name: "Bridge" },
        { id: 3, status: "pending", item_name: "Aligner" },
        { id: 4, status: "draft", item_name: "Inlay" },
        { id: 5, status: "delivered", item_name: "Denture" },
        { id: 6, status: "received", appointment_id: 12, item_name: "Veneer" },
        { id: 7, status: "received", appointment_id: null, item_name: "Nightguard" },
      ];

      const stats = calculateLabStats(orders);
      expect(stats.total_count).toBe(7);
      expect(stats.sent_count).toBe(3);
      expect(stats.pending_count).toBe(3);
      expect(stats.draft_count).toBe(1);
      expect(stats.delivered_count).toBe(1);
      expect(stats.received_count).toBe(2);
      expect(stats.ready_unassigned_count).toBe(1);
    });

    it("returns 0 sent count when no sent lab orders exist, without throwing", () => {
      const orders = [
        { id: 1, status: "draft" },
        { id: 2, status: "delivered" },
      ];

      const stats = calculateLabStats(orders);
      expect(stats.sent_count).toBe(0);
      expect(stats.pending_count).toBe(0);
      expect(stats.total_count).toBe(2);
    });
  });
});
