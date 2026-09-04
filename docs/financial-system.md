# Financial System, Billing & Payroll

This document details the financial engine of Dream Dental, including procedure pricing algorithms, bundle discounting, invoice generation, payment processing, doctor commissions, and staff payroll.

---

## 1. Financial Architecture & Pricing Engine

The financial core resides in `apps/web/src/app/api/utils/procedure-pricing.js` and `apps/web/src/app/api/financial/invoices/route.js`.

```mermaid
flowchart TD
    SelectItems["1. Select Unbilled Procedures & Bundles"]
    CalcBundle["2. Group Items by bundle_instance_id\nApply Bundle Discount (fixed or %)"]
    ApplyPricingRule["3. Apply Clinic Tiered Pricing Rules"]
    ApplyManualDiscount["4. Apply Invoice Manual Discount (fixed or %)"]
    ComputeTax["5. Calculate Tax Amount (Default 15% VAT)"]
    GenerateInvoice["6. Generate Invoice (dental_invoices) & Items (dental_invoice_items)"]
    ProcessPayment["7. Record Payment (dental_payments)\nRecalculate Paid / Outstanding Balance"]
    TriggerCommissions["8. Calculate Doctor Commissions (dental_doctor_commissions)"]

    SelectItems --> CalcBundle
    CalcBundle --> ApplyPricingRule
    ApplyPricingRule --> ApplyManualDiscount
    ApplyManualDiscount --> ComputeTax
    ComputeTax --> GenerateInvoice
    GenerateInvoice --> ProcessPayment
    ProcessPayment --> TriggerCommissions
```

---

## 2. Bundle Pricing & Discount Engine (`procedure-pricing.js`)

Dream Dental supports package pricing bundles (e.g. "Root Canal + Post + Core + Zirconia Crown"):

### Pricing Formula
1. **Original Subtotal**: Sum of `original_unit_price * quantity` across all items in the bundle.
2. **Bundle Discount Calculation**:
   - **Percentage Discount**: `discountAmount = bundleSubtotal * (bundle.discount_percent / 100)`.
   - **Fixed Amount Discount**: `discountAmount = bundle.discount_amount`.
3. **Prorated Line Item Discount**:
   The total bundle discount is distributed proportionally across each procedure item:
   ```javascript
   const itemProportion = itemSubtotal / bundleSubtotal;
   const itemDiscount = discountAmount * itemProportion;
   const discountedUnitPrice = (itemSubtotal - itemDiscount) / item.quantity;
   ```
4. **Manual Override Protection**: If an item has `manual_price_override: true`, the system preserves the custom rate and adjusts remaining items.

---

## 3. Invoicing & Balance Calculations

### Invoice Status Rules
- `pending`: `paid_amount == 0` and `status != 'cancelled'`.
- `partial`: `0 < paid_amount < total` and `status != 'cancelled'`.
- `paid`: `paid_amount >= total` and `status != 'cancelled'`.
- `cancelled`: Invoice voided; excluded from revenue stats and outstanding balances.

### Outstanding Balance Formula
```sql
outstanding = CASE
  WHEN status IN ('paid', 'cancelled') THEN 0
  ELSE GREATEST(0, total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = dental_invoices.id), 0))
END
```

### Cumulative Patient Balance (`old_outstanding`)
When rendering invoices or patient bills, the system computes `old_outstanding`:
```sql
SELECT COALESCE(SUM(
  CASE WHEN status IN ('paid', 'cancelled') THEN 0
  ELSE GREATEST(0, total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = dental_invoices.id), 0))
  END
), 0)
FROM dental_invoices
WHERE patient_id = ${patient_id} AND id != ${currentInvoiceId};
```

---

## 4. Payment Processing (`dental_payments`)

- **Methods**: `cash`, `card`, `transfer`, `insurance`, `check`.
- **Payment Application**: Payments link to a specific `invoice_id` and/or directly to `patient_id` as account credit.
- **Side Effects**: Recording a payment updates `dental_invoices.paid_amount`, recalculates invoice status, and queues doctor commissions.

---

## 5. Doctor Commission Engine (`dental_doctor_commissions`)

Doctors can be compensated on commission or hybrid base + commission:

### Commission Determination Hierarchy
1. **Procedure-Specific Override**: Check `dental_procedure_commissions` for `(doctor_id, template_id)`.
2. **Doctor Default Rate**: Fallback to `dental_users.commission_rate`.
3. **Calculation**:
   ```javascript
   commission_amount = item_total * (effective_rate / 100);
   ```
4. **Status**: Set to `pending` upon invoice generation; marked `approved` or `paid` during monthly payroll runs.

---

## 6. Staff Attendance & Monthly Payroll (`dental_payroll_sheets`)

### Attendance Tracking (`dental_attendance_logs`)
- Staff clock in/out via the top app bar toggle or attendance page.
- **Grace Period**: If clock-in time exceeds `shift_start + grace_period_minutes`, the session is marked `is_late = true`.
- **Overtime**: If clock-out exceeds `shift_end`, extra time is logged in `overtime_minutes`.
- **Manager Overrides**: If attendance is manually edited, `overridden_by` and `override_reason` are recorded, and `needs_manager_review` is flagged.

### Payroll Calculation Engine (`POST /api/payroll/sync`)
For each employee in month `M`, year `Y`:
1. **Hourly Employees**: `total_payout = (total_worked_hours * hourly_rate) - late_deductions + overtime_bonus`.
2. **Salaried Employees**: `total_payout = base_salary - late_deductions + overtime_bonus + commissions_total`.
3. **Net Payout**: Stored in `dental_payroll_sheets` with status `draft`, `approved`, or `paid`.
