# Architecture Decision Records (ADRs)

This directory documents the core architectural decisions made in the development and evolution of Dream Dental.

---

## Index of Architecture Decision Records

| ADR ID | Title | Status | Date |
|---|---|:---:|---|
| [**ADR-001**](#adr-001-postgresql--neon-serverless-for-relational-clinical-persistence) | PostgreSQL & Neon Serverless for Relational Clinical Persistence | **Accepted** | 2025-11-10 |
| [**ADR-002**](#adr-002-hono-framework--react-router-v7-ssr-integration) | Hono Framework & React Router v7 Integration | **Accepted** | 2025-12-05 |
| [**ADR-003**](#adr-003-c-desktop-supervisor-with-win32-job-objects) | C# Desktop Supervisor with Win32 Job Objects | **Accepted** | 2026-01-12 |
| [**ADR-004**](#adr-004-local-filesystem-storage-for-patient-radiographs) | Local Filesystem Storage for Patient Radiographs (`DreamDentalData`) | **Accepted** | 2026-01-20 |
| [**ADR-005**](#adr-005-hardware-bound-machineguid-with-7-day-offline-cryptographic-cache) | Hardware-Bound MachineGuid with 7-Day Offline Cryptographic Cache | **Accepted** | 2026-02-01 |
| [**ADR-006**](#adr-006-database-per-clinic-tenancy-isolation-model) | Database-per-Clinic Tenancy Isolation Model | **Accepted** | 2026-02-15 |
| [**ADR-007**](#adr-007-stateful-session-tokens-in-sessionstorage-and-http-only-cookies) | Stateful Session Tokens in `sessionStorage` and HTTP-Only Cookies | **Accepted** | 2026-03-01 |
| [**ADR-008**](#adr-008-fdi-world-dental-federation-two-digit-tooth-notation) | FDI World Dental Federation Two-Digit Tooth Notation | **Accepted** | 2026-03-10 |
| [**ADR-009**](#adr-009-multicast-dns-mdns-and-internal-port-80-reverse-proxy) | Multicast DNS (mDNS) & Internal Port 80 Reverse Proxy | **Accepted** | 2026-04-05 |
| [**ADR-010**](#adr-010-client-side-offline-mutation-queueing-for-network-resilience) | Client-Side Offline Mutation Queueing for Network Resilience | **Accepted** | 2026-05-18 |

---

## ADR-001: PostgreSQL & Neon Serverless for Relational Clinical Persistence
- **Context**: Dental clinics generate relational data (patients, appointments, teeth, invoices, payments) requiring ACID transactions and data integrity.
- **Decision**: Adopt PostgreSQL 15+ using `@neondatabase/serverless` over WebSocket.
- **Consequences**: Enables strict foreign keys and relational queries. Requires active internet connection or local PostgreSQL instance.

---

## ADR-002: Hono Framework & React Router v7 SSR Integration
- **Context**: The application requires fast startup, low memory footprint on clinic PCs, and unified TypeScript API routing.
- **Decision**: Use Hono v4 on Node.js/Bun paired with React Router v7.
- **Consequences**: Extremely low memory usage (<60MB server RAM); dynamic route resolution via `route-builder.ts`.

---

## ADR-003: C# Desktop Supervisor with Win32 Job Objects
- **Context**: On Windows, child Node/Bun processes frequently become orphaned when a command console is closed, locking port 4000.
- **Decision**: Wrap the background server inside a C# supervisor utilizing Win32 `JobObjectLimitKillOnJobClose`.
- **Consequences**: Guarantees all server child processes terminate when the launcher window closes; eliminates zombie process locks.

---

## ADR-004: Local Filesystem Storage for Patient Radiographs (`DreamDentalData`)
- **Context**: Dental X-rays and 3D CBCT scans are large (up to 50MB per scan). Cloud storage uploads can be slow on clinic Wi-Fi.
- **Decision**: Store all radiographs locally on the host clinic PC in `DreamDentalData/Patients/<id>/xrays/`.
- **Consequences**: Instant local viewing across LAN; requires regular local disk backup alongside PostgreSQL.

---

## ADR-005: Hardware-Bound MachineGuid with 7-Day Offline Cryptographic Cache
- **Context**: Software piracy protection must prevent unauthorized license copying while preventing clinic lockouts during internet outages.
- **Decision**: Bind licenses to Windows `MachineGuid` and generate a SHA-256 HMAC-signed local cache valid for 7 offline days.
- **Consequences**: Protects software licensing without disrupting clinical operations during internet service provider outages.

---

## ADR-006: Database-per-Clinic Tenancy Isolation Model
- **Context**: Clinics handle sensitive patient health data and require strict privacy and separation.
- **Decision**: Use a dedicated PostgreSQL database per clinic instead of a shared multi-tenant database with `tenant_id` columns.
- **Consequences**: Zero risk of cross-clinic data leakage; simpler backup and restore per clinic.

---

## ADR-007: Stateful Session Tokens in `sessionStorage` and HTTP-Only Cookies
- **Context**: Multiple staff members operate simultaneously from different browser tabs and devices on the local network.
- **Decision**: Store 64-character session tokens in `sessionStorage` (for API calls) and `dental_session` HTTP-Only cookie (for file viewing).
- **Consequences**: Prevents tab session collisions; provides secure media downloads.

---

## ADR-008: FDI World Dental Federation Two-Digit Tooth Notation
- **Context**: Dental charting requires international tooth numbering standards.
- **Decision**: Standardize on FDI notation (teeth 11–48 for adult, 51–85 for pediatric).
- **Consequences**: Full compatibility with dental practices across Saudi Arabia, Europe, and international clinics.

---

## ADR-009: Multicast DNS (mDNS) & Internal Port 80 Reverse Proxy
- **Context**: Staff with tablets/smartphones need to connect without typing complex IP addresses or configuring router DNS.
- **Decision**: Broadcast `dreamdental.local` via `multicast-dns` (UDP 5353) and host an internal port 80 proxy forwarding to port 4000.
- **Consequences**: Instant plug-and-play tablet pairing on local Wi-Fi without router reconfiguration.

---

## ADR-010: Client-Side Offline Mutation Queueing for Network Resilience
- **Context**: Clinic Wi-Fi can drop intermittently while staff enter clinical notes or patient details.
- **Decision**: Implement `offlineQueue.js` storing mutating requests in `localStorage` and replaying automatically on reconnect.
- **Consequences**: Zero data loss during temporary Wi-Fi drops; optimistic user interface feedback.
