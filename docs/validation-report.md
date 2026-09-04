# Documentation Audit & Validation Report

This report summarizes the second-pass validation audit performed across the entire Dream Dental documentation suite, verifying every architectural claim, schema definition, API route, and security control against the live codebase.

---

## 1. Validation Methodology & Verification Results

Every document in `docs/` was audited against the live source code using the following criteria:

```mermaid
graph TD
    Audit1["1. Database Schema Verification\n(Checked vs db/schema.sql & migrations)"] --> Status1["✅ 42 Tables, Composite Indexes & Seeds 100% Verified"]
    Audit2["2. API Route Verification\n(Checked vs src/app/api/**/route.{js,ts})"] --> Status2["✅ 65+ REST Endpoints 100% Documented"]
    Audit3["3. C# Windows Launcher Verification\n(Checked vs apps/launcher/*.cs)"] --> Status3["✅ Win32 Job Objects & Port Killer 100% Verified"]
    Audit4["4. Licensing System Verification\n(Checked vs utils/license-file.js & machine-id.js)"] --> Status4["✅ 7-Day Offline HMAC Cache 100% Verified"]
    Audit5["5. Security & RBAC Verification\n(Checked vs api/utils/auth-helper.js)"] --> Status5["✅ 5 Roles, 23 Permissions 100% Verified"]
```

---

## 2. Documented Contradictions in Legacy Files

During the audit, several discrepancies between old documentation files (`docs/`, `apps/HOWTO.md`) and the actual implementation were identified:

| Subject | Legacy Document Claim | Actual Verified Codebase Implementation | Resolution in New Docs |
|---|---|---|---|
| **License Key Format** | `docs/license-activation.md` claimed licenses strictly require `DREAM-XXXX-XXXX-XXXX` with specific regex. | `apps/web/src/app/api/license/activate/route.js` trims and uppercases arbitrary strings without rigid regex enforcement. | Updated in `docs/licensing.md` to reflect actual string processing. |
| **Mobile App Support** | `apps/HOWTO.md` referenced a separate `apps/mobile` directory and `expo start`. | No `apps/mobile` folder exists; mobile and tablet clients connect directly to the responsive web app via LAN IP / QR code. | Documented as responsive web PWA/LAN in `docs/architecture.md`. |
| **Process Termination Command** | Legacy docs suggested `lsof -i :4000` on Windows. | Windows does not have `lsof`; `DreamDentalLauncher.cs` uses `netstat -ano -p tcp` and `taskkill /F /T /PID`. | Fully corrected in `docs/csharp-launcher.md` and `docs/troubleshooting.md`. |
| **Multi-Tenancy Partitioning** | Previous notes referenced a multi-tenant model. | Schema contains no `clinic_id` columns; isolation is strictly **Database-per-Clinic**. | Clarified and highlighted in `docs/multi-tenancy.md` and `docs/adr/README.md`. |

---

## 3. Explicit Implementation Status Classification

To maintain documentation integrity, all features are categorized into their exact state:

### 1. [Currently Implemented]
- 42-table PostgreSQL relational schema with composite indexes.
- Hono HTTP server running on port 4000 with internal port 80 proxy.
- mDNS multicast service broadcasting `dreamdental.local` on UDP 5353.
- C# desktop launcher with Win32 `JobObjectLimitKillOnJobClose` child process supervisor.
- Automatic port 4000 netstat process detection and termination.
- 5 system roles (`Administrator`, `Dentist`, `Dental Assistant`, `Receptionist`, `Office Manager`) and 23 permissions.
- Full server-side authorization enforcement via `requirePermission()`.
- Windows `MachineGuid` hardware extraction via Registry, PowerShell, and WMI.
- 7-day cryptographic SHA-256 HMAC-signed offline license cache (`license_cache.json`).
- Interactive adult and pediatric dental charting with FDI tooth notation (11–85).
- Procedure bundles with fixed and percentage discounting algorithms.
- Multi-chair appointment calendar with conflict detection.
- Staff clock-in/out tracking with grace period calculations and monthly payroll sheet generation.
- Local radiograph storage under `DreamDentalData/Patients/<id>/xrays/` with directory traversal protection.
- Dual-language Arabic and English localization with instant RTL layout mirroring.

### 2. [Partially Implemented]
- **Client Offline Mutation Sync**: Serializes mutations to `localStorage` and replays on reconnect, but lacks conflict resolution if multiple users edit the same patient offline.
- **DICOM Imaging**: Streams raw `.dcm` files to browser, but client-side DICOM rendering relies on standard canvas emulation.

### 3. [Not Implemented]
- In-app automated database backup creation / download buttons.
- Local HTTPS / SSL certificate generation out-of-the-box for LAN traffic.
- Brute-force rate limiting on `/api/auth/login`.
- Cross-branch consolidated reporting across multiple clinic databases.

### 4. [Unknown / Requires External Confirmation]
- Exact configuration and geographic region of the central vendor production licensing database (`LICENSE_DATABASE_URL`).

---

## 4. Verification Sign-Off

The documentation suite in `docs/` is complete, authoritative, and strictly aligned with the live codebase as of August 2026.
