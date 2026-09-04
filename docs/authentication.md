# Authentication & Session Management

This document details the complete authentication lifecycle, session storage mechanics, token lifecycle, multi-device isolation guarantees, and offline handling in Dream Dental.

---

## 1. Authentication Architecture Overview

Dream Dental uses a **Stateful Bearer Token + Cookie Hybrid Session System** persisted in the PostgreSQL database (`dental_sessions` table).

```mermaid
sequenceDiagram
    autonumber
    actor User as Staff Member (Browser/Tablet)
    participant Client as Frontend (lib/auth.js)
    participant Server as Hono Server (api/auth/login)
    participant DB as PostgreSQL (dental_sessions)

    User->>Client: Enter Email & Password
    Client->>Server: POST /api/auth/login
    Server->>DB: Query user by email (dental_users)
    Server->>Server: bcrypt.compare(password, password_hash)
    alt Invalid Credentials
        Server-->>Client: HTTP 401 Unauthorized
        Client-->>User: Show "Invalid email or password"
    else Valid Credentials
        Server->>Server: Generate 64-char Cryptographic Token
        Server->>DB: INSERT INTO dental_sessions (user_id, token, expires_at, ip, ua)
        Server->>DB: UPDATE dental_users SET last_login = NOW()
        Server->>DB: INSERT INTO dental_audit_logs (LOGIN)
        Server-->>Client: HTTP 200 OK + Set-Cookie (dental_session) + Body { token, user }
        Client->>Client: sessionStorage.setItem("dental_token", token)
        Client->>Client: sessionStorage.setItem("dental_user", JSON.stringify(user))
        Client->>User: Redirect to /dashboard
    end
```

---

## 2. Token Generation & Storage Mechanics

### Token Generation
- **Source**: `apps/web/src/app/api/auth/login/route.js`
- **Format**: 64-character alphanumeric string generated via `Math.random()` over `[A-Za-z0-9]`.
- **Validity Duration**: 30 days (`expires_at = NOW() + 30 days`).

### Client-Side Storage
- **Primary Token Storage**: `window.sessionStorage.getItem("dental_token")`.
- **Primary User Profile**: `window.sessionStorage.getItem("dental_user")` (contains user ID, name, role name, and permissions array).
- **Why `sessionStorage` instead of `localStorage`?**
  `sessionStorage` guarantees tab/window isolation. If two staff members log in on different browser tabs or if two devices connect to the local server, each session operates completely independently.

### Server-Side Cookie
- In addition to returning the token in the JSON response body, `POST /api/auth/login` sets a secure HTTP cookie:
  ```http
  Set-Cookie: dental_session=<token>; HttpOnly; Path=/; Max-Age=2592000; SameSite=Strict
  ```
- This cookie enables seamless authentication for direct browser GET requests, such as viewing and downloading X-rays via `/api/files?path=...`.

---

## 3. Request Authentication Flow

Every protected API request is validated through `apps/web/src/app/api/utils/auth-helper.js` (`getAuthUser(request)`):

1. **Header Extraction**: Checks `Authorization: Bearer <token>`.
2. **Cookie Extraction Fallback**: If no Bearer header exists, inspects `Cookie: dental_session=<token>`.
3. **Database Validation**:
   ```sql
   SELECT s.*, u.id as user_id, u.email, u.first_name, u.last_name, u.role_id, u.is_active,
          u.employment_type, u.shift_start, u.shift_end, r.name as role_name
   FROM dental_sessions s
   JOIN dental_users u ON s.user_id = u.id
   LEFT JOIN dental_roles r ON u.role_id = r.id
   WHERE s.token = ${token}
     AND s.expires_at > NOW()
     AND u.is_active = true;
   ```
4. **Permission Aggregation**: Queries all permission keys assigned to the user's role from `dental_role_permissions`.
5. **Context Return**: Injects full user object and permissions into the request context. If token is invalid, expired, or user is inactive, returns `null` (triggering HTTP 401).

---

## 4. Multi-Device & Concurrent Session Independence

Dream Dental is designed for multi-device clinical use where different staff members operate simultaneously:

| Device | Staff Member | Session State | Isolation Mechanism |
|---|---|---|---|
| **Receptionist PC** | Receptionist (`reception@clinic.com`) | Token A in `sessionStorage` (Device 1) | Unique row in `dental_sessions` for User ID 3 |
| **Dentist Tablet** | Dr. Sarah (`sarah@clinic.com`) | Token B in `sessionStorage` (Device 2) | Unique row in `dental_sessions` for User ID 2 |
| **Admin Laptop** | Admin (`admin@clinic.com`) | Token C in `sessionStorage` (Device 3) | Unique row in `dental_sessions` for User ID 1 |

### Concurrent Independent Sessions
- A single user account can also log in from multiple devices simultaneously. Each login generates a distinct row in `dental_sessions`.
- Logging out on the tablet deletes **only Token B**; the session on the desktop (Token A) remains active and unaffected.
- **Session Revocation**: Deactivating a user (`is_active = false`) immediately invalidates all active sessions across all devices on the next API call because `getAuthUser` requires `u.is_active = true`.

---

## 5. Offline Queueing & Reconnection Sync

The client-side API layer (`apps/web/src/lib/auth.js` and `apps/web/src/utils/offlineQueue.js`) includes built-in offline resilience for spotty clinic Wi-Fi:

1. **Detection**: Listens to `window.navigator.onLine` and fetch network failure (`TypeError`).
2. **Offline Mutation Queue**: If a mutating request (`POST`, `PUT`, `DELETE`, `PATCH`) fails due to network loss, it is serialized and stored in `localStorage` under `offline_actions_queue`:
   ```json
   {
     "id": "1723812000000_1",
     "url": "/api/patients",
     "method": "POST",
     "body": "{...}",
     "timestamp": 1723812000000,
     "description": "POST /api/patients"
   }
   ```
3. **Optimistic Client Response**: Returns HTTP 202 Accepted `{ offlineQueued: true }` so the UI does not crash or lose input.
4. **Auto-Sync on Reconnect**: When the browser fires `online`, `offlineQueue.js` processes the queue sequentially with the user's stored token, dispatching a Sonner toast notification when sync is complete.
