# Security Architecture & Risk Assessment

This document details the security controls currently implemented in Dream Dental, identifies security gaps, and outlines hardening recommendations for healthcare compliance (HIPAA / Saudi MOH data protection standards).

---

## 1. Implemented Security Controls

### 1. Authentication & Credential Security
- **[Implemented] Argon2 & Bcrypt Password Hashing**: Passwords in `dental_users` are hashed using bcrypt / Argon2 with individual salts.
- **[Implemented] Session Invalidation**: Inactive users (`is_active = false`) are blocked from logging in, and any existing tokens are rejected on the next request.
- **[Implemented] HTTP-Only Session Cookies**: Session cookies are marked `HttpOnly` and `SameSite=Strict` (or `SameSite=Lax` for licensing checks) to mitigate Cross-Site Scripting (XSS) token exfiltration.
- **[Implemented] Tab/Device Isolation**: Client tokens are stored in `sessionStorage` rather than `localStorage`, preventing cross-tab credential leaks.

### 2. Authorization & RBAC
- **[Implemented] Server-Side RBAC**: Every sensitive API endpoint enforces granular permissions (`requirePermission()`) before executing queries.
- **[Implemented] Administrator Superuser Protection**: Critical administrative operations (database reset, raw SQL reconfiguration) require the explicit `Administrator` role.

### 3. File System & Media Security
- **[Implemented] Path Traversal Protection**: Both file uploads and downloads sanitize paths (`replace(/\.\.+/g, "")`) and verify `absolutePath.startsWith(DATA_DIR)`.
- **[Implemented] Extension & MIME Whitelisting**: X-ray uploads enforce an explicit whitelist (`.jpg`, `.jpeg`, `.png`, `.webp`, `.dcm`, `.pdf`) and block executable types.
- **[Implemented] Size Capping**: File uploads are capped at 50 MB to prevent disk exhaustion attacks.

### 4. Database & Injection Security
- **[Implemented] Parameterized Queries**: The database abstraction uses tagged template literals (`sql`...``) and parameterized positional arguments (`$1`, `$2`), preventing SQL injection.
- **[Implemented] Credential Masking**: Database passwords are masked in memory and console logs via `maskDatabaseUrl()`.

### 5. Audit Logging
- **[Implemented] Comprehensive Audit Trail**: The `dental_audit_logs` table records user ID, action name, entity type, entity ID, before/after JSON payloads, and client IP address for all clinical, financial, and authentication events.

---

## 2. Security Gaps & Identified Risks

| Security Domain | Status | Gap Description | Risk Level |
|---|---|---|---|
| **Local Network TLS / HTTPS** | **[Not Implemented]** | LAN communication between mobile devices/tablets and the host server over port 4000/80 is unencrypted HTTP. Plaintext tokens could be intercepted on untrusted Wi-Fi. | **High** |
| **API Rate Limiting** | **[Not Implemented]** | `POST /api/auth/login` lacks rate limiting or account lockout after repeated failed login attempts, leaving the login form susceptible to brute-force attacks on the local network. | **Medium** |
| **Data Encryption at Rest** | **[Partially Implemented]** | Database data in Neon is encrypted at rest by cloud provider; however, local X-ray files in `DreamDentalData/` are stored unencrypted on the host Windows drive. | **Medium** |
| **Session Inactivity Timeout** | **[Not Implemented]** | Tokens expire after 30 days, but there is no idle/inactivity timeout to automatically lock the screen when an operatory terminal is unattended. | **Medium** |
| **CSRF Protection on API** | **[Partially Implemented]** | While `SameSite=Strict` cookies are used, custom API routes rely on Bearer headers without CSRF tokens for stateful cookie fallback requests. | **Low** |

---

## 3. Recommended Security Hardening Roadmap

```mermaid
graph TD
    subgraph Phase_1 ["Phase 1: High Priority (LAN & Auth Hardening)"]
        H1["1. Enforce Local HTTPS via Self-Signed / MKCert SSL Certificate"]
        H2["2. Implement Rate Limiting on /api/auth/login (e.g. 5 attempts / min)"]
        H3["3. Add Screen Auto-Lock on 15-Minute Inactivity (react-idle-timer)"]
    end

    subgraph Phase_2 ["Phase 2: Data Protection & Compliance"]
        H4["4. Enable BitLocker Drive Encryption on Clinic Host PC"]
        H5["5. Implement Automated Daily Encrypted PostgreSQL Dumps"]
        H6["6. Add Two-Factor Authentication (2FA / TOTP) for Administrator Role"]
    end

    Phase_1 --> Phase_2
```

### Key Recommendations for Production Clinics
1. **Enable Windows BitLocker**: Enable full-disk encryption (BitLocker) on the clinic host PC to protect patient records and X-rays in `DreamDentalData/` in case of physical device theft.
2. **Isolate Clinic Wi-Fi**: Operate Dream Dental on a dedicated, WPA3-secured clinic VLAN/Wi-Fi network separated from public patient guest Wi-Fi.
3. **Daily Backup Verification**: Ensure automated off-site encrypted backups of the PostgreSQL database and `DreamDentalData/` directory.
