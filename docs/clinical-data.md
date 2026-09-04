# Clinical Data & Workflows

This document specifies the clinical workflows, medical documentation structures, tooth notation standards, and patient lifecycle in Dream Dental.

---

## 1. Patient Profile & Registration Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Staff as Receptionist / Assistant
    participant UI as Patient Form (patients/page.jsx)
    participant API as POST /api/patients
    participant DB as PostgreSQL (dental_patients)

    Staff->>UI: Fill demographics, phones, addresses, medical history
    UI->>API: POST /api/patients
    API->>API: Validate first_name & last_name
    API->>DB: SELECT nextval('dental_patient_file_seq') -> PAT-0001
    API->>DB: INSERT INTO dental_patients
    API->>DB: INSERT INTO dental_patient_phones (batch)
    API->>DB: INSERT INTO dental_patient_addresses (batch)
    API->>DB: INSERT INTO dental_medical_history (defaults)
    API->>DB: INSERT INTO dental_audit_logs (CREATE_PATIENT)
    API-->>UI: HTTP 201 Created { patient: { id, file_number, ... } }
    UI-->>Staff: Navigate to /patients/:id Profile
```

### Medical & Dental History Attributes
- **Allergies**: Text array (`TEXT[]`) tracking drug and material allergies (e.g. `Penicillin`, `Latex`, `Local Anesthetics`).
- **Chronic Diseases**: Text array (`TEXT[]`) tracking systemic conditions (`Diabetes`, `Hypertension`, `Cardiovascular Disease`, `Asthma`, `Bleeding Disorders`).
- **Medications**: Text array (`TEXT[]`) of current patient prescriptions.
- **Previous Surgeries**: Text array (`TEXT[]`) of historical surgical operations.
- **Lifestyle Factors**: `smoking` (Boolean), `alcohol` (Boolean), `brushing_frequency` (Text), `flossing_frequency` (Text).

---

## 2. Interactive Visual Dental Charting (`ToothMap.jsx`)

Dream Dental features an interactive SVG dental tooth map supporting both **Adult (Permanent)** and **Pediatric (Deciduous)** dentition using the international **FDI Two-Digit World Dental Federation Notation System**.

```
                UPPER ARCH (Maxillary)
      Patient Right (Q1)     |     Patient Left (Q2)
18 17 16 15 14 13 12 11      |      21 22 23 24 25 26 27 28
   (55 54 53 52 51)          |         (61 62 63 64 65)
-----------------------------+-----------------------------
   (85 84 83 82 81)          |         (71 72 73 74 75)
48 47 46 45 44 43 42 41      |      31 32 33 34 35 36 37 38
      Patient Right (Q4)     |     Patient Left (Q3)
                LOWER ARCH (Mandibular)
```

### Tooth Conditions & Visual Codes
| Condition | Internal Key | Visual Representation | Clinical Interpretation |
|---|---|---|---|
| **Sound / Healthy** | `sound` | Clean white/translucent fill | Natural tooth without pathology |
| **Caries / Decay** | `caries` | Dark Red fill (`#DC2626`) | Active cavitated decay on tooth or surface |
| **Filled / Restored** | `filled` | Blue fill (`#3B82F6`) | Existing composite, amalgam, or GIC restoration |
| **Crown** | `crown` | Gold / Amber outline (`#D97706`) | Full or partial prosthetic crown coverage |
| **Missing** | `missing` | Cross-out / Grayed outline | Extracted or congenitally absent tooth |
| **Endodontic** | `endodontic` | Purple root canal canal line (`#9333EA`) | Root canal treated tooth |
| **Implant** | `implant` | Titanium screw post graphic | Osseointegrated dental implant fixture |

### Surface-Level Granularity
For restorations and caries, the chart records anatomical surfaces:
- `M` (Mesial) — Surface facing the midline.
- `D` (Distal) — Surface facing away from the midline.
- `O` (Occlusal / Incisal) — Biting/chewing surface.
- `B` (Buccal / Facial / Labial) — Surface facing cheeks/lips.
- `L` (Lingual / Palatal) — Surface facing tongue/palate.
- **Compound surfaces**: e.g., `MOD`, `MO`, `DO`, `OB`.

---

## 3. Treatment Planning & Cost Estimation

```mermaid
flowchart TD
    ChartEntry["1. Dentist identifies caries on Tooth 16 (MOD)"]
    CreatePlan["2. Create Treatment Plan (dental_treatment_plans)"]
    AddItems["3. Add Procedure Items & Bundles (dental_treatment_plan_items)"]
    CalcDiscount["4. Bundle Pricing Calculation (calculateBundlePricing)"]
    PlanApproval["5. Patient approves plan (status='approved', approved_at=NOW())"]
    ConvertToInvoice["6. Convert to Invoice (dental_invoices & dental_invoice_items)"]

    ChartEntry --> CreatePlan
    CreatePlan --> AddItems
    AddItems --> CalcDiscount
    CalcDiscount --> PlanApproval
    PlanApproval --> ConvertToInvoice
```

### Treatment Plan Lifecycle States
1. `draft`: Initial plan created by dentist or assistant; cost estimate generated.
2. `presented`: Shared with patient for review and cost discussion.
3. `approved`: Signed and approved by patient; locked for execution.
4. `in_progress`: Procedures are being performed across appointments.
5. `completed`: All line items have been completed and billed.
6. `cancelled`: Patient declined or treatment revised.

---

## 4. Appointment Scheduling & Chair Management

- **Operatory Tracking**: Each appointment maps to a chair (`dental_chairs`) and doctor (`dental_users`).
- **Conflict Avoidance**: The appointment API queries overlapping schedules on the same chair or doctor:
  ```sql
  WHERE chair_id = ${chair_id}
    AND status != 'cancelled'
    AND scheduled_at < ${endTime}
    AND (scheduled_at + duration_minutes * interval '1 minute') > ${startTime}
  ```
- **Statuses**: `scheduled`, `confirmed`, `in_progress`, `completed`, `cancelled`, `no_show`.
- **Billing Integration**: When an appointment is billed, `is_invoiced` is set to `true`, and all attached appointment procedures (`dental_appointment_procedures`) are marked `is_invoiced = true`.

---

## 5. Dental Laboratory Orders (`dental_lab_orders`)

- **Purpose**: Tracks custom prosthetics, crowns, bridges, dentures, and clear aligners sent to external dental laboratories.
- **Workflow Statuses**:
  1. `draft`: Prescription created with specifications.
  2. `sent`: Impression or digital STL scan dispatched to lab.
  3. `in_progress`: Lab is fabricating the prosthetic.
  4. `received`: Physical prosthetic received at clinic; ready for try-in.
  5. `delivered`: Prosthetic successfully fitted in patient mouth; auto-attached to invoice.
- **Cost Separation**: Tracks both `cost` (lab fee paid to laboratory) and `patient_fee` (amount charged to patient on invoice).
