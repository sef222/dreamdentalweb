/**
 * In-memory SQL mock harness for DreamDental commission trace scripts.
 * Zero real database connections or mutations.
 */
export let currentState = null;

export function setState(newState) {
  currentState = newState;
}

export function makeEmptyState() {
  return {
    users: [],
    procedure_commissions: [],
    appointments: [],
    appointment_procedures: [],
    treatment_plans: [],
    treatment_plan_items: [],
    lab_orders: [],
    invoices: [],
    invoice_items: [],
    payments: [],
    doctor_commissions: [],
    payroll_sheets: [],
  };
}

function buildQueryText(stringsOrQuery) {
  if (Array.isArray(stringsOrQuery)) {
    return stringsOrQuery.join(" ? ");
  }
  return String(stringsOrQuery);
}

export const mockSql = async (stringsOrQuery, ...values) => {
  const q = buildQueryText(stringsOrQuery).replace(/\s+/g, " ").trim();
  const s = currentState;
  if (!s) return [];

  if (q.includes("FROM dental_clinic_settings") && q.includes("timezone")) {
    return [{ value: "Africa/Cairo" }];
  }

  if (q.includes("FROM dental_invoices") && q.includes("SELECT id, status, appointment_id")) {
    return s.invoices.filter((inv) => {
      const paidOk =
        inv.status === "paid" ||
        inv.status === "partial" ||
        inv.status === "partially_paid" ||
        (Number(inv.paid_amount || 0) > 0 && inv.status !== "cancelled");
      if (!paidOk) return false;
      if (q.includes("WHERE id = ANY")) {
        const ids = (values[0] || []).map(Number);
        return ids.includes(Number(inv.id));
      }
      const unproc = !inv.commissions_processed;
      const items = s.invoice_items.filter((ii) => ii.invoice_id === inv.id);
      const hasItemWithoutComm = items.some(
        (ii) =>
          !s.doctor_commissions.some(
            (c) =>
              c.invoice_item_id === ii.id &&
              c.status !== "voided" &&
              c.status !== "cancelled"
          )
      );
      return unproc || hasItemWithoutComm;
    });
  }

  if (q.includes("SELECT * FROM dental_invoice_items WHERE invoice_id =")) {
    const invId = Number(values[0]);
    return s.invoice_items.filter((ii) => ii.invoice_id === invId);
  }

  if (q.includes("SELECT id, dentist_id FROM dental_appointments WHERE id = ANY")) {
    const ids = (values[0] || []).map(Number);
    return s.appointments.filter((a) => ids.includes(Number(a.id)));
  }

  if (q.includes("as paid_amount") && q.includes("FROM dental_payments WHERE invoice_id =")) {
    const invId = Number(values[0]);
    const pRows = s.payments.filter((p) => p.invoice_id === invId);
    if (pRows.length === 0) return [{ paid_amount: 0, latest_payment_at: null, payment_count: 0 }];
    const sum = pRows.reduce((acc, r) => acc + Number(r.amount), 0);
    const latest = pRows.map((r) => r.created_at).sort().slice(-1)[0];
    return [{ paid_amount: String(sum.toFixed(2)), latest_payment_at: latest, payment_count: pRows.length }];
  }

  if (q.includes("FROM dental_lab_orders") && q.includes("WHERE id = ANY")) {
    const ids = (values[0] || []).map(Number);
    return s.lab_orders.filter((l) => ids.includes(Number(l.id)));
  }

  if (q.includes("FROM dental_lab_orders") && q.includes("WHERE invoice_id =")) {
    const invId = Number(values[0]);
    return s.lab_orders.filter((l) => Number(l.invoice_id) === invId);
  }

  if (q.includes("FROM dental_appointment_procedures ap") && q.includes("WHERE ap.id =")) {
    const procId = Number(values[0]);
    const ap = s.appointment_procedures.find((p) => p.id === procId);
    if (!ap) return [];
    const appt = s.appointments.find((a) => a.id === ap.appointment_id);
    return [
      {
        template_id: ap.template_id,
        appointment_id: ap.appointment_id,
        dentist_id: appt ? appt.dentist_id : null,
      },
    ];
  }

  if (q.includes("FROM dental_treatment_plan_items tpi") && q.includes("WHERE tpi.id =")) {
    const tpiId = Number(values[0]);
    const tpi = s.treatment_plan_items.find((t) => t.id === tpiId);
    if (!tpi) return [];
    const tp = s.treatment_plans.find((p) => p.id === tpi.plan_id);
    const appt = s.appointments.find((a) => a.id === tpi.appointment_id);
    return [
      {
        template_id: tpi.template_id,
        appointment_id: tpi.appointment_id,
        plan_dentist_id: tp ? tp.dentist_id : null,
        approved_by: tp ? tp.approved_by : null,
        appt_dentist_id: appt ? appt.dentist_id : null,
      },
    ];
  }

  if (q.includes("SELECT dentist_id, approved_by") && q.includes("FROM dental_treatment_plans")) {
    const planId = Number(values[0]);
    const tp = s.treatment_plans.find((p) => p.id === planId);
    return tp ? [{ dentist_id: tp.dentist_id, approved_by: tp.approved_by }] : [];
  }

  if (q.includes("FROM dental_lab_orders lo") && q.includes("WHERE lo.id =")) {
    const loId = Number(values[0]);
    const lo = s.lab_orders.find((l) => l.id === loId);
    if (!lo) return [];
    const appt = s.appointments.find((a) => a.id === lo.appointment_id);
    const tp = s.treatment_plans.find((p) => p.id === lo.treatment_plan_id);
    return [
      {
        doctor_id: lo.doctor_id,
        appointment_id: lo.appointment_id,
        treatment_plan_id: lo.treatment_plan_id,
        patient_fee: lo.patient_fee,
        cost: lo.cost,
        appt_dentist_id: appt ? appt.dentist_id : null,
        plan_dentist_id: tp ? tp.dentist_id : null,
        plan_approved_by: tp ? tp.approved_by : null,
      },
    ];
  }

  return handleRemainingQueries(q, values, s);
};

function handleRemainingQueries(q, values, s) {
  if (q.includes("FROM dental_lab_orders lo") && q.includes("WHERE lo.invoice_id =")) {
    const invId = Number(values[0]);
    return s.lab_orders
      .filter((l) => l.invoice_id === invId)
      .map((lo) => {
        const appt = s.appointments.find((a) => a.id === lo.appointment_id);
        const tp = s.treatment_plans.find((p) => p.id === lo.treatment_plan_id);
        return {
          doctor_id: lo.doctor_id,
          appointment_id: lo.appointment_id,
          treatment_plan_id: lo.treatment_plan_id,
          patient_fee: lo.patient_fee,
          cost: lo.cost,
          appt_dentist_id: appt ? appt.dentist_id : null,
          plan_dentist_id: tp ? tp.dentist_id : null,
          plan_approved_by: tp ? tp.approved_by : null,
        };
      });
  }

  if (q.includes("FROM dental_doctor_commissions") && q.includes("WHERE invoice_item_id =")) {
    const itemId = Number(values[0]);
    return s.doctor_commissions
      .filter(
        (c) =>
          c.invoice_item_id === itemId &&
          c.status !== "voided" &&
          c.status !== "cancelled"
      )
      .sort((a, b) => a.id - b.id);
  }

  if (q.includes("SELECT commission_rate, commission_mode FROM dental_users WHERE id =")) {
    const docId = Number(values[0]);
    const u = s.users.find((x) => x.id === docId);
    return u ? [{ commission_rate: u.commission_rate, commission_mode: u.commission_mode }] : [];
  }

  if (q.includes("SELECT commission_rate FROM dental_procedure_commissions WHERE doctor_id =")) {
    const docId = Number(values[0]);
    const tplId = Number(values[1]);
    const ov = s.procedure_commissions.find(
      (p) => p.doctor_id === docId && p.template_id === tplId
    );
    return ov ? [{ commission_rate: ov.commission_rate }] : [];
  }

  if (q.includes("INSERT INTO dental_doctor_commissions")) {
    const nextId = s.doctor_commissions.length + 1;
    if (q.includes("reversal_of_id")) {
      const [doctor_id, invoice_item_id, commission_amount, commission_rate, reversal_of_id] = values;
      const row = {
        id: nextId,
        doctor_id: Number(doctor_id),
        invoice_item_id: Number(invoice_item_id),
        commission_amount: Number(commission_amount).toFixed(2),
        commission_rate: Number(commission_rate).toFixed(2),
        status: "reversed",
        reversal_of_id: Number(reversal_of_id),
        voided_at: null,
        void_reason: "Reversal: invoice cancelled after payroll payout",
        created_at: "2026-10-16T12:00:00.000Z",
        updated_at: "2026-10-16T12:00:00.000Z",
      };
      s.doctor_commissions.push(row);
      return [row];
    } else {
      const [doctor_id, invoice_item_id, commission_amount, commission_rate, created_at] = values;
      const ts = created_at || "2026-10-15T10:00:00.000Z";
      const row = {
        id: nextId,
        doctor_id: Number(doctor_id),
        invoice_item_id: Number(invoice_item_id),
        commission_amount: Number(commission_amount).toFixed(2),
        commission_rate: Number(commission_rate).toFixed(2),
        status: "pending",
        reversal_of_id: null,
        voided_at: null,
        void_reason: null,
        created_at: ts,
        updated_at: ts,
      };
      s.doctor_commissions.push(row);
      return [row];
    }
  }

  return handleUpdatesAndPayroll(q, values, s);
}

function handleUpdatesAndPayroll(q, values, s) {
  if (q.includes("UPDATE dental_doctor_commissions")) {
    if (q.includes("SET commission_amount =")) {
      const [newAmt, id] = values;
      const row = s.doctor_commissions.find((c) => c.id === Number(id));
      if (row) {
        row.commission_amount = Number(newAmt).toFixed(2);
        row.updated_at = "2026-10-16T10:00:00.000Z";
      }
      return row ? [row] : [];
    }
    if (q.includes("SET status = 'voided'")) {
      const [id] = values;
      const row = s.doctor_commissions.find((c) => c.id === Number(id));
      if (row) {
        row.status = "voided";
        row.voided_at = "2026-10-16T12:00:00.000Z";
        row.void_reason = "Invoice cancelled";
        row.updated_at = "2026-10-16T12:00:00.000Z";
      }
      return row ? [row] : [];
    }
    if (q.includes("SET status = 'paid'")) {
      const [docId, startDate, endDate] = values;
      const updated = [];
      for (const c of s.doctor_commissions) {
        if (
          c.doctor_id === Number(docId) &&
          c.status === "pending" &&
          new Date(c.created_at) >= new Date(startDate) &&
          new Date(c.created_at) < new Date(endDate)
        ) {
          c.status = "paid";
          c.updated_at = "2026-10-16T15:00:00.000Z";
          updated.push(c);
        }
      }
      return updated;
    }
    if (q.includes("SET status = 'pending'")) {
      const [docId, startDate, endDate] = values;
      const updated = [];
      for (const c of s.doctor_commissions) {
        if (
          c.doctor_id === Number(docId) &&
          c.status === "paid" &&
          new Date(c.created_at) >= new Date(startDate) &&
          new Date(c.created_at) < new Date(endDate)
        ) {
          c.status = "pending";
          c.updated_at = "2026-10-16T15:00:00.000Z";
          updated.push(c);
        }
      }
      return updated;
    }
  }

  if (q.includes("UPDATE dental_invoices SET commissions_processed = true")) {
    const invId = Number(values[0]);
    const inv = s.invoices.find((i) => i.id === invId);
    if (inv) inv.commissions_processed = true;
    return inv ? [inv] : [];
  }

  if (q.includes("SELECT * FROM dental_invoices WHERE id =")) {
    const invId = Number(values[0]);
    return s.invoices.filter((i) => i.id === invId);
  }
  if (q.includes("FROM dental_doctor_commissions c") && q.includes("JOIN dental_invoice_items ii ON c.invoice_item_id = ii.id") && !q.includes("LEFT JOIN dental_invoice_items")) {
    const invId = Number(values[0]);
    const itemIds = s.invoice_items.filter((ii) => ii.invoice_id === invId).map((ii) => ii.id);
    return s.doctor_commissions.filter(
      (c) =>
        itemIds.includes(c.invoice_item_id) &&
        c.status !== "voided" &&
        c.status !== "cancelled" &&
        c.status !== "reversed" &&
        c.reversal_of_id === null
    );
  }
  if (q.includes("SELECT reversal_of_id FROM dental_doctor_commissions WHERE reversal_of_id = ANY")) {
    const ids = (values[0] || []).map(Number);
    return s.doctor_commissions.filter((c) => ids.includes(Number(c.reversal_of_id)));
  }
  if (q.includes("SELECT user_id, month, year, status FROM dental_payroll_sheets")) {
    return s.payroll_sheets.filter((ps) => ps.status === "approved" || ps.status === "paid");
  }
  if (q.includes("SET status = 'cancelled', updated_at = NOW()")) {
    const invId = Number(values[0]);
    const inv = s.invoices.find((i) => i.id === invId);
    if (inv) inv.status = "cancelled";
    return inv ? [inv] : [];
  }

  return handlePayrollQueries(q, values, s);
}

function handlePayrollQueries(q, values, s) {
  if (q.includes("FROM dental_users u") && q.includes("LEFT JOIN dental_roles r")) {
    const [m, y] = values.map(Number);
    return s.users
      .filter((u) => {
        if (u.is_active !== false) return true;
        const hasPendingComm = s.doctor_commissions.some(
          (c) => c.doctor_id === u.id && c.status === "pending"
        );
        const hasOpenSheet = s.payroll_sheets.some(
          (ps) =>
            ps.user_id === u.id &&
            (!m || ps.month === m) &&
            (!y || ps.year === y) &&
            (ps.status === "draft" || ps.status === "approved")
        );
        return hasPendingComm || hasOpenSheet;
      })
      .map((u) => ({
        ...u,
        first_name: `Doctor`,
        last_name: `#${u.id}`,
        role_name: "Dentist",
      }));
  }
  if (q.includes("SELECT * FROM dental_payroll_sheets WHERE user_id =")) {
    const [uId, m, y] = values.map(Number);
    return s.payroll_sheets.filter((ps) => ps.user_id === uId && ps.month === m && ps.year === y);
  }
  if (q.includes("SELECT * FROM dental_payroll_sheets WHERE month =")) {
    const [m, y] = values.map(Number);
    return s.payroll_sheets.filter((ps) => ps.month === m && ps.year === y);
  }
  if (q.includes("SELECT doctor_id, SUM(commission_amount) as total FROM dental_doctor_commissions")) {
    const [empIds, startDate, endDate] = values;
    const ids = (empIds || []).map(Number);
    const totals = {};
    for (const c of s.doctor_commissions) {
      if (
        ids.includes(c.doctor_id) &&
        c.status !== "voided" &&
        c.status !== "cancelled" &&
        new Date(c.created_at) >= new Date(startDate) &&
        new Date(c.created_at) < new Date(endDate)
      ) {
        totals[c.doctor_id] = (totals[c.doctor_id] || 0) + Number(c.commission_amount);
      }
    }
    return Object.entries(totals).map(([docId, tot]) => ({
      doctor_id: Number(docId),
      total: tot.toFixed(2),
    }));
  }
  if (q.includes("FROM dental_doctor_commissions c") && q.includes("LEFT JOIN dental_invoice_items ii")) {
    const [empIds, startDate, endDate] = values;
    const ids = (empIds || []).map(Number);
    return s.doctor_commissions
      .filter(
        (c) =>
          ids.includes(c.doctor_id) &&
          new Date(c.created_at) >= new Date(startDate) &&
          new Date(c.created_at) < new Date(endDate)
      )
      .map((c) => {
        const ii = s.invoice_items.find((x) => x.id === c.invoice_item_id) || {};
        const inv = s.invoices.find((x) => x.id === ii.invoice_id) || {};
        const paidSum = s.payments
          .filter((p) => p.invoice_id === inv.id)
          .reduce((a, b) => a + Number(b.amount), 0);
        const lo = s.lab_orders.find(
          (l) => (ii.source_type === "lab_order" && l.id === ii.source_id) || l.invoice_id === inv.id
        );
        return {
          ...c,
          item_description: ii.description || "Item",
          source_type: ii.source_type || null,
          source_id: ii.source_id || null,
          appointment_id: ii.appointment_id || null,
          treatment_plan_id: ii.treatment_plan_id || null,
          item_total: ii.total || "0.00",
          invoice_id: inv.id || null,
          invoice_number: inv.invoice_number || `INV-${inv.id}`,
          invoice_status: inv.status || "paid",
          invoice_total: inv.total || "0.00",
          invoice_paid_amount: String(paidSum || inv.paid_amount || 0),
          invoice_lab_cost_total: lo ? lo.cost : "0.00",
          lab_order_id: lo ? lo.id : null,
          lab_item_name: lo ? lo.item_name : null,
          lab_name: lo ? lo.lab_name : null,
          lab_patient_fee: lo ? lo.patient_fee : null,
          lab_cost: lo ? lo.cost : null,
        };
      });
  }
  if (q.includes("INSERT INTO dental_payroll_sheets")) {
    const [user_id, month, year, base_salary, late_deductions, overtime_bonus, net_payout, status] = values;
    const sheet = {
      id: s.payroll_sheets.length + 1,
      user_id: Number(user_id),
      month: Number(month),
      year: Number(year),
      base_salary: Number(base_salary).toFixed(2),
      late_deductions: Number(late_deductions).toFixed(2),
      overtime_bonus: Number(overtime_bonus).toFixed(2),
      net_payout: Number(net_payout).toFixed(2),
      status,
    };
    s.payroll_sheets.push(sheet);
    return [sheet];
  }
  if (q.includes("UPDATE dental_payroll_sheets")) {
    const [base_salary, late_deductions, overtime_bonus, net_payout, status, id] = values;
    const sheet = s.payroll_sheets.find((ps) => ps.id === Number(id));
    if (sheet) {
      sheet.base_salary = Number(base_salary).toFixed(2);
      sheet.late_deductions = Number(late_deductions).toFixed(2);
      sheet.overtime_bonus = Number(overtime_bonus).toFixed(2);
      sheet.net_payout = Number(net_payout).toFixed(2);
      sheet.status = status;
    }
    return sheet ? [sheet] : [];
  }

  return [];
}

mockSql.transaction = async (cbOrOps) => {
  if (typeof cbOrOps === "function") {
    const ops = cbOrOps(mockSql);
    return Array.isArray(ops) ? Promise.all(ops) : ops;
  }
  return Array.isArray(cbOrOps) ? Promise.all(cbOrOps) : [];
};
