# Complete REST API Reference

This document provides the exhaustive specification for every REST API endpoint in Dream Dental.

---

## 1. Authentication & System Endpoints

### `POST /api/auth/login`
- **Authentication**: Not required
- **Permission**: None
- **Purpose**: Authenticates staff credentials, issues session token, sets HTTP-only cookie, and records audit entry.
- **Request Body**:
```json
{
  "email": "doctor@dreamdental.com",
  "password": "password123"
}
```
- **Response (200 OK)**:
```json
{
  "token": "a1b2c3d4e5f6...",
  "user": {
    "id": 1,
    "email": "doctor@dreamdental.com",
    "first_name": "Sarah",
    "last_name": "Smith",
    "role_name": "Dentist",
    "role_id": 2,
    "permissions": ["view_patients", "edit_patients", "dental_charting"]
  }
}
```
- **Status Codes**: `200` (Success), `400` (Missing fields), `401` (Invalid credentials), `500` (Server error).
- **Side Effects**: Sets `dental_session` cookie; updates `dental_users.last_login`; inserts `dental_sessions`; logs `LOGIN` in `dental_audit_logs`.

---

### `POST /api/auth/logout`
- **Authentication**: Optional (clears session if present)
- **Permission**: None
- **Purpose**: Terminates active session token and expires session cookie.
- **Request Body**: Empty
- **Response (200 OK)**:
```json
{ "success": true }
```
- **Side Effects**: Deletes row from `dental_sessions`; clears `dental_session` cookie (`Max-Age=0`).

---

### `GET /api/auth/me`
- **Authentication**: Required (`Bearer <token>` or cookie)
- **Permission**: None
- **Purpose**: Returns currently authenticated user profile, assigned role, and permissions list.
- **Response (200 OK)**:
```json
{
  "user": {
    "id": 1,
    "email": "admin@dreamdental.com",
    "first_name": "Admin",
    "last_name": "User",
    "role_name": "Administrator",
    "role_id": 1,
    "permissions": ["view_patients", "edit_patients", "..."]
  }
}
```
- **Status Codes**: `200` (Authenticated), `401` (Unauthorized / expired token).

---

### `GET /api/auth/setup`
- **Authentication**: Not required
- **Permission**: None
- **Purpose**: Checks if initial clinic administrator setup is required.
- **Response (200 OK)**:
```json
{ "setup_required": false }
```

---

### `POST /api/auth/setup`
- **Authentication**: Not required (allowed only if no Administrator exists)
- **Permission**: None
- **Purpose**: Creates initial Administrator account during first clinic launch.
- **Request Body**:
```json
{
  "email": "admin@clinic.com",
  "password": "SecurePassword123!",
  "first_name": "Clinic",
  "last_name": "Admin"
}
```
- **Response (200 OK)**:
```json
{
  "success": true,
  "user": {
    "id": 1,
    "email": "admin@clinic.com",
    "first_name": "Clinic",
    "last_name": "Admin"
  }
}
```
- **Status Codes**: `200` (Created), `400` (Validation failure / Admin already exists), `500` (Server error).

---

### `GET /api/health`
- **Authentication**: Not required
- **Permission**: None
- **Purpose**: Liveness probe used by C# desktop launcher to verify server readiness.
- **Response (200 OK)**:
```json
{ "status": "ok" }
```

---

## 2. Licensing Endpoints

### `POST /api/license/activate`
- **Authentication**: Not required
- **Permission**: None
- **Purpose**: Atomically activates a license code and binds it to the host computer's `MachineGuid`.
- **Request Body**:
```json
{
  "code": "DREAM-ABCD-1234-EFGH",
  "clinic_name": "Bright Smiles Dental"
}
```
- **Response (200 OK)**:
```json
{
  "success": true,
  "message": "License activated successfully! Welcome to Dream Dental."
}
```
- **Status Codes**: `200` (Activated), `400` (Invalid / revoked / bound to another machine), `500` (Hardware ID failure / Database error).
- **Side Effects**: Saves license code to `%APPDATA%\DreamDental\license.txt`; updates `licenses` table.

---

### `GET /api/license/check` & `POST /api/license/check`
- **Authentication**: Not required
- **Permission**: None
- **Purpose**: Periodic heartbeat checking validity against DB or 7-day cryptographic offline cache.
- **Response (200 OK - Active)**:
```json
{
  "valid": true,
  "code": "DREAM-ABCD-1234-EFGH",
  "clinic_name": "Bright Smiles Dental"
}
```
- **Response (200 OK - Offline Grace Period)**:
```json
{
  "valid": true,
  "code": "DREAM-ABCD-1234-EFGH",
  "clinic_name": "Bright Smiles Dental",
  "offline": false,
  "grace_period": true,
  "grace_days_remaining": 6
}
```
- **Response (200 OK - Invalid / Expired)**:
```json
{
  "valid": false,
  "error": "License has been revoked",
  "offline": false
}
```

---

### `GET /api/license/validate`
- **Authentication**: Not required
- **Permission**: None
- **Purpose**: Synchronous check of local license file and machine binding.
- **Response (200 OK)**:
```json
{
  "valid": true,
  "code": "DREAM-ABCD-1234-EFGH",
  "clinic_name": "Bright Smiles Dental",
  "activated_at": "2026-01-15T10:00:00Z"
}
```

---

## 3. Patient Management Endpoints

### `GET /api/patients`
- **Authentication**: Required
- **Permission**: `view_patients`
- **Purpose**: Retrieves paginated list of patients with search filtering and financial balances.
- **Query Parameters**:
  - `search` (optional): Query string matching name, file number, national ID, or phone.
  - `page` (optional, default `1`): Page number.
  - `limit` (optional, default `20`): Page size.
- **Response (200 OK)**:
```json
{
  "patients": [
    {
      "id": 1,
      "file_number": "PAT-0001",
      "first_name": "Ahmed",
      "last_name": "Al-Mansoor",
      "date_of_birth": "1988-04-12",
      "gender": "male",
      "national_id": "1098765432",
      "blood_type": "O+",
      "is_active": true,
      "primary_phone": "0501234567",
      "appointment_count": 4,
      "total_outstanding": 450.00
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```

---

### `POST /api/patients`
- **Authentication**: Required
- **Permission**: `edit_patients`
- **Purpose**: Creates a new patient, assigns unique sequential file number (`PAT-xxxx`), and initializes records.
- **Request Body**:
```json
{
  "first_name": "Fatima",
  "last_name": "Zahra",
  "date_of_birth": "1995-08-20",
  "gender": "female",
  "national_id": "1087654321",
  "email": "fatima@example.com",
  "blood_type": "A+",
  "occupation": "Teacher",
  "referred_by": "Dr. Sarah",
  "notes": "Mild dental anxiety",
  "phones": [
    { "phone": "0559876543", "label": "Mobile", "is_primary": true }
  ],
  "addresses": [
    { "address": "King Fahd Rd", "city": "Riyadh", "country": "Saudi Arabia", "is_primary": true }
  ]
}
```
- **Response (201 Created)**:
```json
{
  "patient": {
    "id": 2,
    "file_number": "PAT-0002",
    "first_name": "Fatima",
    "last_name": "Zahra",
    "is_active": true,
    "created_at": "2026-08-16T12:00:00Z"
  }
}
```
- **Side Effects**: Inserts `dental_patients`, `dental_patient_phones`, `dental_patient_addresses`, and empty `dental_medical_history`; logs `CREATE_PATIENT` audit record.

---

### `GET /api/patients/:id`
- **Authentication**: Required
- **Permission**: `view_patients`
- **Purpose**: Retrieves complete patient dossier (demographics, phones, addresses, medical history, dental history, emergency contacts, insurance, timeline, and balance).
- **Response (200 OK)**:
```json
{
  "patient": {
    "id": 1,
    "file_number": "PAT-0001",
    "first_name": "Ahmed",
    "last_name": "Al-Mansoor",
    "family_id": 1,
    "family_name": "Al-Mansoor Family",
    "phones": [{ "id": 1, "phone": "0501234567", "is_primary": true }],
    "addresses": [{ "id": 1, "address": "Olaya St", "city": "Riyadh", "is_primary": true }],
    "medical_history": {
      "allergies": ["Penicillin"],
      "chronic_diseases": ["Hypertension"],
      "medications": ["Amlodipine"],
      "smoking": false
    },
    "dental_history": {
      "brushing_frequency": "Twice daily",
      "flossing_frequency": "Rarely"
    },
    "emergency_contacts": [],
    "insurance": [],
    "total_outstanding": 0.00
  }
}
```

---

### `PUT /api/patients/:id`
- **Authentication**: Required
- **Permission**: `edit_patients`
- **Purpose**: Updates patient demographic data, phone numbers, addresses, and medical/dental histories.
- **Request Body**: Same fields as POST /api/patients.
- **Response (200 OK)**: `{ "patient": { ... } }`

---

### `DELETE /api/patients/:id`
- **Authentication**: Required
- **Permission**: `delete_patients`
- **Purpose**: Soft-deletes (deactivates) a patient record (`is_active = false`).
- **Response (200 OK)**: `{ "success": true }`

---

### `GET /api/patients/:id/unbilled`
- **Authentication**: Required
- **Permission**: `view_financial`
- **Purpose**: Returns unbilled procedures, completed appointments, and unbilled treatment plan items for invoice generation.
- **Response (200 OK)**:
```json
{
  "unbilled_procedures": [
    {
      "id": 10,
      "procedure_name": "Composite Filling",
      "tooth_numbers": ["16"],
      "unit_price": 250.00,
      "source_type": "procedure"
    }
  ],
  "unbilled_appointments": []
}
```

---

## 4. Dental Charting & X-Ray Endpoints

### `GET /api/dental-chart?patient_id=:id`
- **Authentication**: Required
- **Permission**: `dental_charting`
- **Purpose**: Returns all recorded tooth and surface conditions for a patient.
- **Response (200 OK)**:
```json
{
  "entries": [
    {
      "id": 5,
      "patient_id": 1,
      "tooth_number": "16",
      "surface": "MOD",
      "condition": "caries",
      "treatment": "Composite Filling",
      "notes": "Deep caries on occlusal",
      "recorded_at": "2026-08-10T14:30:00Z"
    }
  ]
}
```

---

### `POST /api/dental-chart`
- **Authentication**: Required
- **Permission**: `dental_charting`
- **Purpose**: Records or updates a tooth/surface condition.
- **Request Body**:
```json
{
  "patient_id": 1,
  "tooth_number": "16",
  "surface": "MOD",
  "condition": "caries",
  "treatment": "Composite Filling",
  "notes": "Mesio-occluso-distal decay"
}
```
- **Response (201 Created)**: `{ "entry": { ... } }`

---

### `DELETE /api/dental-chart?id=:entryId`
- **Authentication**: Required
- **Permission**: `dental_charting`
- **Purpose**: Removes a charted condition entry.
- **Response (200 OK)**: `{ "success": true }`

---

### `GET /api/patients/:id/xrays`
- **Authentication**: Required
- **Permission**: `xray_viewer` or `view_patients`
- **Purpose**: Lists radiograph scans attached to a patient.
- **Response (200 OK)**:
```json
{
  "xrays": [
    {
      "id": 1,
      "patient_id": 1,
      "relative_path": "Patients/1/xrays/1723812000000_panoramic.jpg",
      "xray_type": "panoramic",
      "date_taken": "2026-08-16",
      "notes": "Full mouth panoramic scan",
      "created_at": "2026-08-16T12:00:00Z"
    }
  ]
}
```

---

### `POST /api/patients/:id/xrays`
- **Authentication**: Required
- **Permission**: `edit_xrays` or `edit_patients`
- **Purpose**: Multipart form upload of radiograph images or DICOM files (`max 50MB`).
- **Form Fields**: `file` (Binary), `xrayType` (`periapical`, `panoramic`, `bitewing`, `cbct`, `cephalometric`), `dateTaken` (`YYYY-MM-DD`), `notes` (String).
- **Response (200 OK)**: `{ "success": true, "xray": { ... } }`

---

### `GET /api/files?path=:relativePath&token=:token`
- **Authentication**: Required (`Authorization` header or query `token`)
- **Permission**: Valid session
- **Purpose**: Secure file streaming endpoint with directory traversal prevention.
- **Response (200 OK)**: Raw binary file stream with MIME header (`image/jpeg`, `application/dicom`, `application/pdf`).

---

## 5. Appointments & Scheduling Endpoints

### `GET /api/appointments`
- **Authentication**: Required
- **Permission**: `view_appointments`
- **Purpose**: Retrieves appointments by date range, dentist, chair, or patient.
- **Query Parameters**: `start_date`, `end_date`, `dentist_id`, `chair_id`, `patient_id`, `status`.
- **Response (200 OK)**:
```json
{
  "appointments": [
    {
      "id": 1,
      "patient_id": 1,
      "patient_name": "Ahmed Al-Mansoor",
      "dentist_id": 2,
      "dentist_name": "Dr. Sarah Smith",
      "chair_id": 1,
      "chair_name": "Chair 1",
      "scheduled_at": "2026-08-17T09:00:00Z",
      "duration_minutes": 45,
      "treatment_type": "Root Canal Treatment",
      "status": "scheduled",
      "is_invoiced": false
    }
  ]
}
```

---

### `POST /api/appointments`
- **Authentication**: Required
- **Permission**: `edit_appointments`
- **Purpose**: Schedules a new appointment, validates chair/dentist double-booking conflicts, and creates procedure linkages.
- **Request Body**:
```json
{
  "patient_id": 1,
  "dentist_id": 2,
  "chair_id": 1,
  "scheduled_at": "2026-08-17T09:00:00.000Z",
  "duration_minutes": 45,
  "treatment_type": "Root Canal Treatment",
  "notes": "Tooth 16 first session",
  "procedure_template_ids": [4]
}
```
- **Response (201 Created)**: `{ "appointment": { ... } }`

---

### `PUT /api/appointments/:id`
- **Authentication**: Required
- **Permission**: `edit_appointments`
- **Purpose**: Updates schedule time, chair, dentist, or status (`scheduled`, `confirmed`, `completed`, `cancelled`, `no_show`).
- **Response (200 OK)**: `{ "appointment": { ... } }`

---

### `DELETE /api/appointments/:id`
- **Authentication**: Required
- **Permission**: `delete_appointments`
- **Purpose**: Deletes an appointment and cleans up attached procedure records.
- **Response (200 OK)**: `{ "success": true }`

---

## 6. Financial, Invoices & Payments Endpoints

### `GET /api/financial/invoices`
- **Authentication**: Required
- **Permission**: `view_financial`
- **Purpose**: Retrieves invoices with payment tracking, old outstanding balances, and summary stats.
- **Query Parameters**: `patient_id`, `status`, `search`, `page`, `limit`.
- **Response (200 OK)**:
```json
{
  "invoices": [
    {
      "id": 1,
      "invoice_number": "INV-000001",
      "patient_id": 1,
      "patient_name": "Ahmed Al-Mansoor",
      "subtotal": 1000.00,
      "discount": 100.00,
      "tax_rate": 15.00,
      "tax_amount": 135.00,
      "total": 1035.00,
      "paid_amount": 1035.00,
      "outstanding": 0.00,
      "old_outstanding": 0.00,
      "status": "paid",
      "created_at": "2026-08-15T10:00:00Z"
    }
  ],
  "stats": {
    "total_count": 1,
    "total_amount": 1035.00,
    "total_paid": 1035.00,
    "total_outstanding": 0.00
  }
}
```

---

### `POST /api/financial/invoices`
- **Authentication**: Required
- **Permission**: `edit_financial`
- **Purpose**: Creates an invoice, calculates bundle discounts, marks unbilled procedures as billed, and creates line items.
- **Request Body**:
```json
{
  "patient_id": 1,
  "appointment_id": 1,
  "discount": 50,
  "discount_type": "fixed",
  "tax_rate": 15,
  "items": [
    {
      "description": "Composite Restoration",
      "quantity": 1,
      "unit_price": 300,
      "source_type": "procedure",
      "source_id": 10
    }
  ]
}
```
- **Response (201 Created)**: `{ "invoice": { ... } }`

---

### `POST /api/financial/payments`
- **Authentication**: Required
- **Permission**: `edit_financial`
- **Purpose**: Records a patient payment against an invoice or patient balance, recalculates invoice payment status, and queues commissions.
- **Request Body**:
```json
{
  "patient_id": 1,
  "invoice_id": 1,
  "amount": 500.00,
  "method": "card",
  "reference_number": "TXN-987654",
  "notes": "Paid via Visa terminal"
}
```
- **Response (201 Created)**:
```json
{
  "payment": {
    "id": 1,
    "amount": 500.00,
    "method": "card",
    "created_at": "2026-08-16T15:00:00Z"
  },
  "invoice": {
    "id": 1,
    "status": "partial",
    "paid_amount": 500.00,
    "outstanding": 535.00
  }
}
```

---

### `GET /api/financial/summary`
- **Authentication**: Required
- **Permission**: `view_financial`
- **Purpose**: Executive revenue dashboard (today, this week, this month revenue, outstanding balances, and recent payment logs).
- **Response (200 OK)**:
```json
{
  "today_revenue": 1500.00,
  "month_revenue": 45200.00,
  "total_outstanding": 12800.00,
  "payment_methods": {
    "cash": 18000.00,
    "card": 27200.00
  }
}
```

---

## 7. Attendance, Payroll & Commissions Endpoints

### `GET /api/attendance/status`
- **Authentication**: Required
- **Permission**: Logged-in user
- **Purpose**: Checks the current user's active clock-in status for today.
- **Response (200 OK)**:
```json
{
  "is_clocked_in": true,
  "active_session": {
    "id": 12,
    "clock_in_time": "2026-08-16T08:55:00Z",
    "is_late": false
  }
}
```

---

### `POST /api/attendance/clock-in`
- **Authentication**: Required
- **Permission**: Logged-in user
- **Purpose**: Records staff clock-in, evaluates shift start against grace period (`grace_period_minutes`), and flags late status.
- **Response (200 OK)**: `{ "success": true, "log": { ... } }`

---

### `POST /api/attendance/clock-out`
- **Authentication**: Required
- **Permission**: Logged-in user
- **Purpose**: Closes active attendance session and calculates total hours and overtime minutes.
- **Response (200 OK)**: `{ "success": true, "log": { ... } }`

---

### `GET /api/payroll` & `POST /api/payroll/sync`
- **Authentication**: Required
- **Permission**: `view_financial`
- **Purpose**: Generates and synchronizes monthly payroll sheets for all employees based on base salary, hourly attendance logs, late deductions, and doctor commissions.
- **Response (200 OK)**:
```json
{
  "payroll_sheets": [
    {
      "user_id": 2,
      "employee_name": "Dr. Sarah Smith",
      "month": 8,
      "year": 2026,
      "base_salary": 8000.00,
      "total_hours": 160.00,
      "commissions_amount": 3450.00,
      "late_deductions": 0.00,
      "net_payout": 11450.00,
      "status": "draft"
    }
  ]
}
```

---

## 8. Procedures, Inventory & Lab Orders Endpoints

### `GET /api/procedures/catalog`
- **Authentication**: Required
- **Permission**: `view_procedures`
- **Purpose**: Returns complete catalog of procedure categories, active templates, and package bundles.

---

### `GET /api/inventory` & `POST /api/inventory`
- **Authentication**: Required
- **Permission**: `view_inventory` / `edit_inventory`
- **Purpose**: Manages clinic dental supplies, low-stock warnings, and transaction logs.

---

### `GET /api/labs` & `POST /api/labs`
- **Authentication**: Required
- **Permission**: `view_labs` / `edit_labs`
- **Purpose**: Tracks dental lab orders (crowns, dentures, aligners) through lifecycle statuses (`draft`, `sent`, `in_progress`, `received`, `delivered`).

---

## 9. Administration & Settings Endpoints

### `GET /api/users` & `POST /api/users`
- **Authentication**: Required
- **Permission**: `user_management`
- **Purpose**: Staff account provisioning, role assignments, work shift configurations, and commission modes.

---

### `GET /api/roles` & `POST /api/roles`
- **Authentication**: Required
- **Permission**: `user_management`
- **Purpose**: RBAC role definitions and permission mapping.

---

### `GET /api/settings` & `POST /api/settings`
- **Authentication**: Required
- **Permission**: `settings_access`
- **Purpose**: Updates clinic metadata (name, currency, default tax rate, chair names).

---

### `GET /api/settings/database` & `POST /api/settings/database`
- **Authentication**: Required
- **Permission**: `Administrator` role
- **Purpose**: Tests and reconfigures active PostgreSQL connection string stored in `data/database.json`.

---

### `POST /api/settings/reset`
- **Authentication**: Required
- **Permission**: `Administrator` role
- **Purpose**: Cleanses transactional data or executes complete database re-initialization.

---

### `GET /api/audit`
- **Authentication**: Required
- **Permission**: `view_audit_logs`
- **Purpose**: Returns filterable system audit trail with user IDs, entity types, IP addresses, and before/after JSON payloads.
