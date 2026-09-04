# Page-by-Page UI Specifications

This document specifies the purpose, URL route, layout structure, key interactions, and empty/loading states for every user interface page in Dream Dental.

---

## 1. Application Pages Catalog

### 1. Login & Initial Setup (`/login`)
- **URL**: `/login`
- **Purpose**: Authenticates staff members or provides first-time Administrator onboarding.
- **Layout**: Centered card layout with brand logo and dual language switcher.
- **Dynamic States**:
  - **Setup Required Mode**: If no Administrator exists, shows "Initial Clinic Administrator Setup" with Name, Email, and Password creation.
  - **Standard Sign-in Mode**: Email and Password inputs with "Sign In" action.
- **Error State**: Displays red alert banner on invalid credentials.

---

### 2. Clinic Dashboard (`/dashboard`)
- **URL**: `/dashboard`
- **Purpose**: Executive operational overview for daily clinic management.
- **Layout**: 4-column metric KPI grid, upcoming appointments feed, recent invoices list, and quick action buttons.
- **KPI Metrics**: Today's Appointments, Active Patients, Today's Revenue, Outstanding Invoices.
- **Interactive Widgets**: Quick appointment check-in, recent patient shortcuts, direct navigation to billing.

---

### 3. Patients Directory (`/patients`)
- **URL**: `/patients`
- **Purpose**: Searchable, paginated directory of registered clinic patients.
- **Layout**: Search toolbar with filters, "+ Add Patient" modal button, and responsive data table (`file_number`, `name`, `primary_phone`, `appointment_count`, `total_outstanding`).
- **Empty State**: `EmptyState` component with "No patients found" and "Add First Patient" CTA.
- **Responsive Stacking**: On screens <768px, rows collapse into formatted patient cards.

---

### 4. Patient Dossier & Profile (`/patients/:id`)
- **URL**: `/patients/:id`
- **Purpose**: Comprehensive clinical record for an individual patient.
- **Layout**: Tabbed interface featuring:
  - **Header**: File number badge, name, age/gender, balance summary, quick appointment/invoice buttons.
  - **Overview Tab**: Demographics, contact information, family members, insurance policies.
  - **Medical History Tab**: Allergy tags, chronic conditions, medications, printable medical declaration.
  - **Dental Chart Tab**: Interactive FDI tooth map with condition history.
  - **Treatment Plans Tab**: Active, proposed, and approved treatment plans.
  - **Appointments Tab**: Historical and upcoming visits.
  - **X-Rays Tab**: Radiograph grid with zoom viewer and upload dropzone.
  - **Billing Tab**: Patient invoices, payment receipts, and statement printout.
  - **Timeline Tab**: Chronological audit of all clinical events.

---

### 5. Appointments & Scheduling (`/appointments`)
- **URL**: `/appointments`
- **Purpose**: Chair-based and doctor-based calendar management.
- **Layout**: Date navigator (Today, Week, Month, Day), Chair filter tabs, Provider selector, and appointment grid.
- **Interactions**: Click-to-create appointment modal, drag-and-drop rescheduling, status updates (`scheduled` -> `confirmed` -> `in_progress` -> `completed` -> `cancelled`).

---

### 6. Procedures & Bundles Catalog (`/procedures`)
- **URL**: `/procedures`
- **Purpose**: Clinic procedure template library and package deal bundle editor.
- **Layout**: Split view: Procedure Templates by Category on left; Procedure Bundles on right.
- **Features**: Custom pricing rules, material depletion mappings, and bundle discount configurations (% or fixed SAR).

---

### 7. Treatment Plans (`/treatment-plans`)
- **URL**: `/treatment-plans`
- **Purpose**: Multi-step treatment plan builder and approval tracker.
- **Layout**: Patient selector, plan status filter tabs (`draft`, `presented`, `approved`, `in_progress`), procedure selector with tooth multi-select, bundle auto-pricing calculation, and "Convert to Invoice" button.

---

### 8. Interactive Dental Chart (`/dental-chart`)
- **URL**: `/dental-chart`
- **Purpose**: Standalone clinical dental charting workspace.
- **Layout**: Patient search header, Adult/Pediatric toggle, interactive SVG `ToothMap`, tooth surface selector (M, D, O, B, L), condition picker, and historical entries table.

---

### 9. Radiograph & X-Ray Viewer (`/xray-viewer`)
- **URL**: `/xray-viewer`
- **Purpose**: High-contrast imaging viewer for intraoral X-rays, panoramic scans, and DICOM series.
- **Layout**: Left patient scan thumbnail gallery; center high-resolution canvas with pan, zoom, brightness, contrast, inversion, and measurement tools.

---

### 10. Dental Lab Orders (`/labs`)
- **URL**: `/labs`
- **Purpose**: Tracking custom prosthetics, crowns, and aligners sent to external dental laboratories.
- **Layout**: Kanban or tabular status columns (`draft`, `sent`, `in_progress`, `received`, `delivered`) with patient link, cost, and delivery date tracking.

---

### 11. Financial Invoicing & Payments (`/financial`)
- **URL**: `/financial`
- **Purpose**: Comprehensive billing management, invoice creation, and payment collection.
- **Layout**: Invoice summary cards, filter toolbar (Status, Date Range, Patient), "+ Create Invoice" modal with unbilled procedure auto-import, and "Record Payment" dialog.

---

### 12. Revenue & Financial Summary (`/financial/summary`)
- **URL**: `/financial/summary`
- **Purpose**: Executive revenue and cash-flow reports.
- **Layout**: Daily, weekly, and monthly revenue graphs (`recharts`), payment method breakdown (Cash vs. Card vs. Transfer), and outstanding aging report.

---

### 13. Staff Attendance Logs (`/attendance`)
- **URL**: `/attendance`
- **Purpose**: Staff time tracking and daily attendance verification.
- **Layout**: Today's active sessions, clock-in/out buttons, grace period indicator, and manager override tools.

---

### 14. Monthly Staff Payroll (`/payroll`)
- **URL**: `/payroll`
- **Purpose**: Employee salary and doctor commission calculation.
- **Layout**: Month/Year selector, "Sync & Calculate Payroll" button, base salary vs. hours vs. commission breakdowns, and payroll approval workflows.

---

### 15. Inventory & Supplies (`/inventory`)
- **URL**: `/inventory`
- **Purpose**: Dental supply tracking, reorder alerts, and stock adjustments.
- **Layout**: Category tabs, low-stock alert banner, stock count table, and transaction history modal.

---

### 16. Operational Reports (`/reports`)
- **URL**: `/reports`
- **Purpose**: Clinic performance and clinical analytics.
- **Layout**: Procedure popularity charts, doctor productivity metrics, patient retention rates, and revenue trends.

---

### 17. Staff & User Management (`/users`)
- **URL**: `/users`
- **Purpose**: Staff account provisioning and shift configuration.
- **Layout**: Staff table with role badges, "+ Add User" modal, shift start/end times, and doctor commission rates.

---

### 18. System Audit Logs (`/audit`)
- **URL**: `/audit`
- **Purpose**: Immutable activity logging for regulatory compliance.
- **Layout**: Filterable log table showing timestamp, user, action name (`LOGIN`, `CREATE_PATIENT`, `CREATE_INVOICE`), IP address, and inspectable JSON payloads.

---

### 19. Clinic Settings (`/settings`)
- **URL**: `/settings`
- **Purpose**: Clinic customization and system configuration.
- **Layout**: General settings (Clinic Name, Currency, VAT Rate), Dental Chairs management, Database connection manager, and License status panel.
