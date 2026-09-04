# Multi-Clinic Separation & Tenant Isolation Model

This document clarifies the tenancy architecture of Dream Dental, detailing how clinics are separated, how data isolation is enforced, and the distinction between clinic data and central licensing data.

---

## 1. Architectural Model: Database-per-Clinic (Single-Tenant-per-Instance)

> [!IMPORTANT]
> **No Row-Level `tenant_id` Partitioning**  
> Inspection of the database schema (`apps/web/db/schema.sql`) and backend API controllers confirms that Dream Dental does **not** use a shared multi-tenant database partitioned by a `tenant_id` or `clinic_id` column.  
> Instead, Dream Dental implements a **Database-per-Clinic / Local-Instance Isolation Model**.

```mermaid
graph TD
    subgraph Clinic_A ["Clinic A (e.g. Riyadh Branch)"]
        ServerA["Local Dream Dental Server (Port 4000)"]
        FilesA["Local Filesystem (DreamDentalData/ A)"]
        DatabaseA[("PostgreSQL Database A (DATABASE_URL_A)")]
    end

    subgraph Clinic_B ["Clinic B (e.g. Jeddah Branch)"]
        ServerB["Local Dream Dental Server (Port 4000)"]
        FilesB["Local Filesystem (DreamDentalData/ B)"]
        DatabaseB[("PostgreSQL Database B (DATABASE_URL_B)")]
    end

    subgraph Central_Licensing ["Central Vendor Infrastructure"]
        LicenseDB[("Central License Database (LICENSE_DATABASE_URL)")]
    end

    ServerA -->|Persists Clinical & Financial Data| DatabaseA
    ServerA -->|Saves X-rays Locally| FilesA
    ServerA -->|Verifies Hardware License| LicenseDB

    ServerB -->|Persists Clinical & Financial Data| DatabaseB
    ServerB -->|Saves X-rays Locally| FilesB
    ServerB -->|Verifies Hardware License| LicenseDB
```

---

## 2. Cross-Clinic Isolation Mechanisms

| Domain | Isolation Mechanism | Guarantee |
|---|---|---|
| **Patient Records** | Discrete PostgreSQL Database | Clinic A's SQL queries connect strictly to `DATABASE_URL_A`. There is no physical network route or database link to Clinic B's records. |
| **Appointments & Schedules** | Discrete PostgreSQL Database | Scheduled chairs, appointments, and doctor rosters are entirely contained within the clinic's dedicated database. |
| **Financial & Invoicing Data** | Discrete PostgreSQL Database | Invoices, revenue reports, pricing rules, and payroll sheets cannot be accessed or queried across clinics. |
| **X-Ray & Radiograph Files** | Local Server Filesystem (`DreamDentalData/`) | X-ray images are stored on the clinic host PC's local hard drive under `DreamDentalData/Patients/<id>/xrays/`. They are not uploaded to a shared public S3 bucket or shared multi-tenant store. |
| **User Accounts & Roles** | Dedicated `dental_users` Table per DB | Staff credentials, roles, and attendance logs exist solely within that clinic's database instance. |

---

## 3. Central Licensing vs. Clinic Database

The only centralized component in the architecture is the **Licensing Database** (`LICENSE_DATABASE_URL`):

```mermaid
flowchart LR
    subgraph Clinic_Host ["Clinic Host PC"]
        App["Dream Dental Server"]
        Config["data/database.json"]
    end

    subgraph Clinic_Data ["Clinic Isolation Zone"]
        ClinicDB[("Clinic Database (DATABASE_URL)\n42 dental_* Tables\n(Patients, Invoices, Charts)")]
    end

    subgraph License_Zone ["Licensing Zone"]
        LicenseDB[("Central License DB (LICENSE_DATABASE_URL)\nlicenses Table\n(Code, MachineGuid, Clinic Name)")]
    end

    App -->|Reads Connection String| Config
    App -->|All Daily Operations| ClinicDB
    App -.->|Heartbeat Check / Activation Only| LicenseDB
```

### Table Comparison
| Feature | Clinic Database (`DATABASE_URL`) | Central Licensing Database (`LICENSE_DATABASE_URL`) |
|---|---|---|
| **Tables Stored** | `dental_patients`, `dental_invoices`, `dental_chart_entries`, `dental_users`, etc. (42 tables) | `licenses` table (`id`, `code`, `machine_id`, `clinic_name`, `is_activated`, `is_revoked`, `activated_at`) |
| **Location** | Dedicated Neon project or self-hosted PostgreSQL | Central managed cloud PostgreSQL |
| **Access Frequency** | Every API request / UI interaction | On startup, on activation, and every 5 minutes (cached for 7 days) |
| **Failure Mode** | Critical — app displays connection error | Resilient — switches to 7-day signed offline cryptographic grace period |
| **Credentials** | Stored in `apps/web/data/database.json` | Stored in `.env` (`LICENSE_DATABASE_URL`) |

---

## 4. Multi-Branch Operations

For organizations operating multiple clinic branches:
1. Each branch deploys an independent Dream Dental host PC with its own Windows launcher and local storage.
2. Each branch connects to a dedicated PostgreSQL database (e.g., `postgresql://.../clinic_branch_01` and `postgresql://.../clinic_branch_02`).
3. Each branch has its own node-locked license code bound to that physical computer's `MachineGuid`.
4. **Current Status**: Cross-branch consolidated reporting or federated patient search is **[Not Implemented]** in the current codebase.
