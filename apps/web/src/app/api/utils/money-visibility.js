/**
 * Money-Field Visibility Helper
 *
 * Rules:
 * - lab cost: view_financial or Administrator
 * - patient_fee: view_labs, view_financial, or view_appointments (or Administrator)
 * - patient balances (total_billed, total_paid, total_outstanding): view_financial (or Administrator)
 */

export function canViewLabCost(user) {
  if (!user) return false;
  if (user.role_name === 'Administrator' || user.is_admin) return true;
  return Array.isArray(user.permissions) && user.permissions.includes('view_financial');
}

export function canViewPatientFee(user) {
  if (!user) return false;
  if (user.role_name === 'Administrator' || user.is_admin) return true;
  if (!Array.isArray(user.permissions)) return false;
  return (
    user.permissions.includes('view_labs') ||
    user.permissions.includes('view_financial') ||
    user.permissions.includes('view_appointments')
  );
}

export function canViewPatientBalances(user) {
  if (!user) return false;
  if (user.role_name === 'Administrator' || user.is_admin) return true;
  return Array.isArray(user.permissions) && user.permissions.includes('view_financial');
}

export function canViewInventoryCost(user) {
  if (!user) return false;
  if (user.role_name === 'Administrator' || user.is_admin) return true;
  if (!Array.isArray(user.permissions)) return false;
  return (
    user.permissions.includes('view_financial') ||
    user.permissions.includes('edit_financial') ||
    user.permissions.includes('edit_inventory')
  );
}

export function sanitizeInventoryItem(item, user) {
  if (!item) return item;
  const sanitized = { ...item };
  if (!canViewInventoryCost(user)) {
    delete sanitized.unit_cost;
    delete sanitized.selling_price;
  }
  return sanitized;
}

export function sanitizeLabOrder(order, user) {
  if (!order) return order;
  const sanitized = { ...order };
  if (!canViewLabCost(user)) {
    delete sanitized.cost;
  }
  if (!canViewPatientFee(user)) {
    delete sanitized.patient_fee;
  }
  return sanitized;
}

export function sanitizePatient(patient, user) {
  if (!patient) return patient;
  const sanitized = { ...patient };
  if (!canViewPatientBalances(user)) {
    delete sanitized.total_billed;
    delete sanitized.total_paid;
    delete sanitized.total_outstanding;
  }
  return sanitized;
}

export function sanitizeAppointment(appointment, user) {
  if (!appointment) return appointment;
  const sanitized = { ...appointment };
  if (Array.isArray(sanitized.lab_orders)) {
    sanitized.lab_orders = sanitized.lab_orders.map((lo) => sanitizeLabOrder(lo, user));
  }
  if (Array.isArray(sanitized.procedures)) {
    const hasFinancial = canViewLabCost(user);
    if (!hasFinancial) {
      sanitized.procedures = sanitized.procedures.map((p) => {
        const pSan = { ...p };
        delete pSan.cost;
        delete pSan.default_cost;
        delete pSan.cost_override;
        delete pSan.original_unit_price;
        delete pSan.discounted_unit_price;
        delete pSan.unit_price;
        delete pSan.bundle_discount_amount;
        return pSan;
      });
    }
  }
  return sanitized;
}

export function sanitizeTreatmentPlan(plan, user) {
  if (!plan) return plan;
  const sanitized = { ...plan };
  if (Array.isArray(sanitized.lab_orders)) {
    sanitized.lab_orders = sanitized.lab_orders.map((lo) => sanitizeLabOrder(lo, user));
  }
  if (Array.isArray(sanitized.items)) {
    sanitized.items = sanitized.items.map((item) => {
      const itSan = { ...item };
      if (Array.isArray(itSan.lab_orders)) {
        itSan.lab_orders = itSan.lab_orders.map((lo) => sanitizeLabOrder(lo, user));
      }
      if (itSan.lab_order) {
        itSan.lab_order = sanitizeLabOrder(itSan.lab_order, user);
      }
      return itSan;
    });
  }
  return sanitized;
}
