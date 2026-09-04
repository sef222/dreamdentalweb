# Complete System Architecture

This document provides the exhaustive architectural specification of Dream Dental, detailing each runtime layer, communication boundary, local networking protocol, and process management model.

---

## 1. High-Level Architectural Model

Dream Dental implements a **Local-Server / Hybrid-Cloud** architectural model. A single clinic PC acts as the local application host and internal proxy, serving client web interfaces to desktop PCs, tablets, and smartphones connected to the clinic's local area network (LAN). Clinical and transactional data is persisted to an external or self-hosted PostgreSQL database over secure TLS.

```mermaid
flowchart TD
    subgraph Client_Layer ["1. Client Layer"]
        HostBrowser["Host Browser (localhost:4000)"]
        LANDesktop["LAN PC / Mac (dreamdental.local)"]
        MobileClient["Mobile / Tablet (192.168.x.x:4000 / QR Code)"]
    end

    subgraph Desktop_Process_Manager ["2. Windows Desktop Process Infrastructure"]
        LauncherExe["DreamDental.exe (C# Launcher)"]
        SetupExe["DreamDentalSetup.exe (Config GUI)"]
        StopExe["StopDreamDental.exe (Process Cleanup)"]
        JobObject["Win32 Job Object (Kill-On-Close)"]
    end

    subgraph Server_Host ["3. Server & Networking Layer (Node.js / Bun on Host PC)"]
        MdnsService["Multicast DNS Service (:5353 udp)"]
        ReverseProxy["Internal HTTP Proxy (:80 tcp)"]
        HonoServer["Hono HTTP Server (:4000 tcp)"]
        RouteBuilder["File-Route Builder (__create/route-builder.ts)"]
        AuthMiddleware["Auth & Context Middleware (AsyncLocalStorage)"]
        ApiRoutes["REST API Controllers (/api/*)"]
        ReactRenderer["React Router v7 SSR / Client Bundle"]
    end

    subgraph Storage_Layer ["4. Local File Storage"]
        DataDir["DreamDentalData/"]
        XrayStorage["Patients/<id>/xrays/*.{jpg,png,dcm,pdf}"]
    end

    subgraph Database_Layer ["5. Persistence & Cloud Infrastructure"]
        PostgresPool["Neon PostgreSQL Pool / WebSocket Client"]
        ClinicDB[("Clinic Database (42 dental_* tables)")]
        LicenseDB[("Central License Database (licenses table)")]
    end

    LauncherExe -->|Creates Job & Launches| HonoServer
    LauncherExe -->|Assigns PID to| JobObject
    HonoServer -->|Spawns on port 80| ReverseProxy
    HonoServer -->|Spawns on port 5353| MdnsService

    HostBrowser -->|HTTP GET/POST| HonoServer
    LANDesktop -->|HTTP :80| ReverseProxy
    ReverseProxy -->|Forward to 127.0.0.1:4000| HonoServer
    MobileClient -->|HTTP :4000| HonoServer
    MdnsService -.->|Broadcasts IP to| LANDesktop

    HonoServer --> RouteBuilder
    RouteBuilder --> AuthMiddleware
    AuthMiddleware --> ApiRoutes
    AuthMiddleware --> ReactRenderer

    ApiRoutes -->|File Stream IO| Storage_Layer
    ApiRoutes -->|SQL Parameterized Queries| PostgresPool
    PostgresPool -->|TLS / WebSocket| ClinicDB
    ApiRoutes -->|Heartbeat / Activation Query| LicenseDB
```

---

## 2. Layer-by-Layer Responsibilities

### Layer 1: Client Layer (Web & Mobile Browsers)
- **Technology**: Single-Page Application (SPA) delivered via React Router v7 and client-side JavaScript.
- **Client Cache**: `@tanstack/react-query` and custom `cachedFetch` (`src/utils/cache.js`) for in-memory TTL caching of read queries (5-minute TTL on `/api/auth/me`).
- **Offline Mutation Queue**: `src/utils/offlineQueue.js` and `apiFetch` in `src/lib/auth.js`. When the network drops, mutating requests (POST/PUT/PATCH/DELETE) are automatically serialized into `localStorage` (`offline_actions_queue`) and replayed upon reconnection with toast notifications.
- **Client State**: Session token and user details stored in `sessionStorage` (`dental_token`, `dental_user`). Theme state stored in `localStorage` (`theme`).

### Layer 2: Windows Desktop Launcher & Process Infrastructure
- **Technology**: C# .NET Windows Forms and Console applications (`apps/launcher`).
- **Process Supervision**: `DreamDentalLauncher.cs` uses Win32 `CreateJobObject` and `SetInformationJobObject` with `JobObjectLimitKillOnJobClose` (`0x00002000`). If the launcher window is closed, Windows kernel automatically terminates all child processes (`bun.exe`, `node.exe`).
- **Port Conflict Resolution**: Uses Windows `netstat -ano -p tcp` regex matching to locate any PID occupying port 4000 and kills the process tree via `taskkill /F /T /PID <pid>`.
- **Runtime Discovery**: Automatically locates `bun.exe` in the application root, user profile (`%USERPROFILE%\.bun\bin\bun.exe`), LocalAppData, or WinGet packages, falling back to silent installation via PowerShell.

### Layer 3: Web Server & Routing Layer (`apps/web/__create`)
- **Technology**: Hono v4 HTTP server running on Bun or Node.js runtime, bundled via `react-router-hono-server`.
- **Port 4000 Engine**: Default server listening on `0.0.0.0:4000`.
- **Internal Port 80 Proxy**: In-process Node `http.createServer` listening on `0.0.0.0:80` that pipes requests directly to `127.0.0.1:4000`. If port 80 requires elevation or is occupied (e.g. IIS), it falls back gracefully with a console warning.
- **mDNS Service**: `multicast-dns` service broadcasting `dreamdental.local` pointing to the host's LAN IPv4 address (port 5353 UDP).
- **Request Tracing**: `hono/request-id` middleware coupled with Node's `AsyncLocalStorage` (`als`). Console logs automatically prefix with `[traceId:<requestId>]`.
- **CORS Handling**: Dynamic origin evaluation allowing `localhost`, `dreamdental.local`, and private subnet regexes (`192.168.*`, `10.*`, `172.*`), with `credentials: true`.
- **Payload Limits**: `hono/body-limit` enforces a 4.5 MB maximum body size on all POST/PUT/PATCH routes (returns HTTP 413).
- **Dynamic Route Loader**: `apps/web/__create/route-builder.ts` automatically scans `src/app/api/**/route.{js,ts}` using Vite's `import.meta.glob`, converts Next.js-style folder paths (including `[id]` parameters and `[...catchAll]`) into Hono route handlers, and supports hot-module replacement in development.

### Layer 4: Local Media & X-Ray Storage
- **Directory**: `DreamDentalData/` located at the root of the server working directory.
- **Path Isolation**: Patient X-rays are segregated into `DreamDentalData/Patients/<patientId>/xrays/<timestamp>_<type>.<ext>`.
- **Security Validation**: Traversal protection validates `absolutePath.startsWith(DATA_DIR)`. Supported extensions: `.jpg`, `.jpeg`, `.png`, `.webp`, `.dcm`, `.pdf`. Maximum upload size: 50 MB.
- **Static Delivery**: Served via `GET /api/files?path=...` requiring an authenticated session token.

### Layer 5: Database & Persistence Layer
- **Driver**: `@neondatabase/serverless` using `Pool` and `neon()` query function with `ws` WebSocket constructor.
- **Connection Configuration**: URL loaded from `data/database.json` (`databaseUrl`) or fallback to `process.env.DATABASE_URL`.
- **Schema Design**: 42 relational tables with extensive composite B-Tree indexes, explicit foreign keys with `ON DELETE CASCADE` or `ON DELETE SET NULL`, and serialized sequence generators (`dental_patient_file_seq`).

---

## 3. Communication & Network Architecture

### Port & Protocol Matrix
| Port | Protocol | Service | Bound Interface | Purpose |
|---|---|---|---|---|
| **4000** | TCP (HTTP) | Hono Application Server | `0.0.0.0` | Primary web UI and REST API endpoint |
| **80** | TCP (HTTP) | Internal Node.js Reverse Proxy | `0.0.0.0` | Standard web port forwarding to port 4000 for LAN clients |
| **5353** | UDP (mDNS) | Multicast DNS Responder | `0.0.0.0` | Broadcasts `dreamdental.local` to LAN devices |
| **5432 / 443** | TCP (TLS/WSS) | PostgreSQL Database | Remote Host | Encrypted database traffic to Neon or self-hosted Postgres |

### Windows Firewall & Port Proxy Rules
Configured during setup via `DreamDentalSetup.exe` or installer:
```powershell
# Enable IP Helper service for IPv6/LAN routing
sc.exe config iphlpsvc start=auto
net.exe start iphlpsvc

# Open inbound firewall for HTTP ports
netsh.exe advfirewall firewall add rule name="Dream Dental (Web & API)" dir=in action=allow protocol=TCP localport=80,4000

# Windows portproxy fallback (forward external port 80 to localhost:4000)
netsh.exe interface portproxy add v4tov4 listenport=80 listenaddress=0.0.0.0 connectport=4000 connectaddress=127.0.0.1
```

---

## 4. Trust Boundaries & Security Enclaves

```mermaid
graph LR
    subgraph Untrusted_Zone ["Untrusted / Local Network"]
        LAN_Client["Mobile / Desktop Clients"]
    end

    subgraph Perimeter_Zone ["Perimeter (Hono Gateway)"]
        CorsValidation["CORS & Origin Validation"]
        BodyLimit["Body Limit (4.5MB)"]
        AuthJs["Auth Token Interceptor"]
    end

    subgraph Application_Zone ["Application Core (Host Memory)"]
        AuthHelper["Auth Helper (getAuthUser)"]
        RBAC["RBAC Policy Engine (requirePermission)"]
        AuditEngine["Audit Log Engine (dental_audit_logs)"]
        BusinessLogic["Clinical / Financial Logic"]
    end

    subgraph Data_Zone ["Secure Storage & DB"]
        FileDir["DreamDentalData (FS Permissions)"]
        EncryptedDB[("PostgreSQL Database (TLS / Role RBAC)")]
    end

    LAN_Client -->|HTTP Request| CorsValidation
    CorsValidation --> BodyLimit
    BodyLimit --> AuthJs
    AuthJs --> AuthHelper
    AuthHelper --> RBAC
    RBAC --> BusinessLogic
    BusinessLogic --> AuditEngine
    BusinessLogic --> FileDir
    BusinessLogic --> EncryptedDB
```

1. **Client to Gateway**: Requests over LAN must present a valid Bearer token in `Authorization` header or a valid `dental_session` cookie. Unauthenticated requests are rejected with HTTP 401.
2. **Gateway to RBAC**: Even if authenticated, endpoints verify role permissions (e.g. `view_financial`, `dental_charting`). Unauthorized users receive HTTP 403.
3. **Application to Database**: Database connection strings are masked in logs and stored in `apps/web/data/database.json` (server filesystem only, never exposed to client bundles).
