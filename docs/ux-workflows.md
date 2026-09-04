# End-to-End UX Workflows & User Journeys

This document traces the end-to-end clinical and operational user journeys in Dream Dental, detailing every trigger, state transition, and background database commit.

---

## 1. Complete Patient Clinical Lifecycle

```mermaid
flowchart TD
    Journey1["1. Patient Registration & Intake\n(Front Desk)"] --> Journey2["2. Clinical Exam & Dental Charting\n(Dentist / Operatory)"]
    Journey2 --> Journey3["3. Treatment Planning & Estimation\n(Dentist / Patient Consultation)"]
    Journey3 --> Journey4["4. Appointment Execution & Procedures\n(Operatory Chair)"]
    Journey4 --> Journey5["5. Radiographs & Lab Orders\n(Assistant / Outside Lab)"]
    Journey5 --> Journey6["6. Invoicing & Discount Bundling\n(Front Desk / Billing)"]
    Journey6 --> Journey7["7. Payment Collection & Recalls\n(Cash / Card / Scheduling)"]
```

---

## 2. Journey 1: Patient Registration & Medical Intake

- **Persona**: Clinic Receptionist
- **Trigger**: New patient arrives at the clinic or calls to book an appointment.
- **Workflow**:
  1. Receptionist navigates to `/patients` and clicks **"+ Add Patient"** (or presses `Ctrl+N`).
  2. Fills demographic fields: First Name, Last Name, Phone Number, Date of Birth, Gender, National ID.
  3. Checks medical history alerts: Allergies (e.g. Penicillin), Chronic Conditions (e.g. Diabetes, Hypertension).
  4. Clicks **"Save Patient"**.
  5. **System Commit**:
     - Atomically fetches next sequence number (`PAT-0042`).
     - Inserts row in `dental_patients`, `dental_patient_phones`, `dental_medical_history`.
     - Logs `CREATE_PATIENT` in `dental_audit_logs`.
     - Redirects automatically to the patient dossier at `/patients/42`.
  6. Optional: Receptionist clicks **"Print Medical Declaration"** to generate a signed physical intake consent sheet.

---

## 3. Journey 2: Clinical Examination & Dental Charting

- **Persona**: Dentist / Dental Assistant
- **Trigger**: Patient is seated in the dental operatory chair.
- **Workflow**:
  1. Dentist opens the patient's record on the operatory PC or iPad and selects the **Dental Chart** tab.
  2. Clicks on Tooth **16** (Upper Right First Molar) on the interactive `ToothMap`.
  3. A surface selector modal appears: Dentist clicks **"O"** (Occlusal) and **"M"** (Mesial).
  4. Selects Condition: **"Caries / Decay"** (`caries`) and suggested treatment **"Composite Restoration"**.
  5. Clicks **"Save Condition"**.
  6. **System Commit**:
     - Inserts row into `dental_chart_entries` with `tooth_number = '16'`, `surface = 'MO'`, `condition = 'caries'`.
     - Appends an entry to `dental_patient_timeline`.
     - Updates the SVG tooth graphic to render a red cavitated highlight on Tooth 16.

---

## 4. Journey 3: Treatment Plan Creation & Pricing

- **Persona**: Dentist
- **Trigger**: Clinical examination reveals multiple required restorative procedures.
- **Workflow**:
  1. Dentist navigates to **Treatment Plans** tab on patient profile and clicks **"+ Create Treatment Plan"**.
  2. Enters title (e.g., *"Full Restorative & Hygiene Plan"*).
  3. Adds procedures:
     - Item 1: Tooth 16 Composite Restoration (SAR 300).
     - Item 2: Ultrasonic Scaling & Polishing (SAR 250).
     - Item 3: Fluoride Varnish (SAR 150).
  4. Selects Bundle: **"Preventive Care Package"** (applies 20% bundle discount).
  5. System calculates discounted subtotal automatically via `calculateBundlePricing()`.
  6. Dentist presents the plan to the patient and marks status as **"Approved"**.
  7. **System Commit**:
     - Inserts `dental_treatment_plans` and `dental_treatment_plan_items`.
     - Sets `approved_by` to dentist user ID and `approved_at = NOW()`.

---

## 5. Journey 4: Appointment Execution & Billing Conversion

- **Persona**: Receptionist / Billing Specialist
- **Trigger**: Patient completes appointment; receptionist prepares bill at checkout.
- **Workflow**:
  1. Receptionist opens `/financial` and clicks **"+ Create Invoice"**.
  2. Selects patient **Ahmed Al-Mansoor**.
  3. System automatically fetches all unbilled completed procedures and approved treatment plan items.
  4. Receptionist checks the items performed today.
  5. System calculates tax (15% VAT) and displays total: **SAR 575.00**.
  6. Receptionist clicks **"Generate Invoice"**.
  7. **System Commit**:
     - Generates invoice `INV-000105` in `dental_invoices`.
     - Inserts itemized lines in `dental_invoice_items`.
     - Updates `dental_appointment_procedures.is_invoiced = true`.
  8. Receptionist clicks **"Record Payment"** -> Enters **SAR 575.00** -> Method **"Card"** -> Clicks **"Confirm Payment"**.
  9. **System Commit**:
     - Inserts `dental_payments`.
     - Updates `dental_invoices.paid_amount = 575.00` and `status = 'paid'`.
     - Queues doctor commission in `dental_doctor_commissions`.
     - Generates printable POS receipt with clinic branding and tax breakdown.
