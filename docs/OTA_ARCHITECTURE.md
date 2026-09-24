# DreamDental Over-The-Air (OTA) Update System Architecture

This document specifies the technical architecture, distribution model, process lifecycle, security invariants, and failure-recovery protocols for the DreamDental OTA update system.

---

## 1. System Overview

DreamDental employs a zero-additional-infrastructure OTA distribution model. All release payloads are hosted as GitHub Release assets in the public distribution repository `sef222/dreamdental-releases-ota`, while releases are compiled, packaged, and verified locally on the developer's workstation.

### Architecture Goals
1. Complete Application Updates: Every release is an immutable, complete application payload (`DreamDental-vX.Y.Z.zip`). Delta patching is strictly prohibited.
2. Invariant Protected Data: Clinic persistent data (`DreamDentalData/`, patient files, radiographs, `data/database.json`, `.env`, and hardware license caches) are structurally isolated and cannot be overwritten or deleted.
3. Process Decoupling: The Windows update supervisor (`DreamDentalUpdater.exe`) runs decoupled from the Win32 Job Object of `DreamDental.exe`, surviving host application shutdown to perform atomic installations.
4. Cryptographic Integrity: Every release payload is strictly verified against its SHA-256 hash before execution or extraction.
5. Automatic Health Check & Rollback: Restores previous working versions automatically if startup verification fails or times out.
6. Design Conformity: Zero emojis across all UI dialogs, notifications, and documentation; Lucide icons are used exclusively.

```mermaid
flowchart TD
    subgraph Public_OTA_Repo ["Public OTA Repository (sef222/dreamdental-releases-ota)"]
        Latest["channel/latest.json"]
        Manifest["channel/X.Y.Z.json"]
        ReleaseAsset["GitHub Release vX.Y.Z (DreamDental-vX.Y.Z.zip)"]
    end

    subgraph Client_App ["DreamDental Clinic Desktop PC"]
        WebHono["React / Hono Server (:4000)"]
        UI["In-App Modal / Settings Center"]
        Launcher["DreamDental.exe (Win32 Job Object)"]
        Updater["DreamDentalUpdater.exe (Breakaway Supervisor)"]
        Protected["Protected Data (DreamDentalData/, database.json, .env)"]
        Backup["DreamDentalBackup/"]
    end

    UI -->|Poll / Check| WebHono
    WebHono -->|1. Fetch latest.json| Latest
    Latest -->|2. Resolve Manifest URL| Manifest
    WebHono -->|3. Validate & Download Payload| ReleaseAsset
    WebHono -->|4. Verify SHA-256| WebHono
    WebHono -->|5. Trigger Detached Updater| Updater
    Updater -->|6. Terminate Application & Port 4000| Launcher
    Updater -->|7. Backup Current Files| Backup
    Updater -->|8. Extract Verified Payload (Skip Protected)| WebHono
    Updater -->|9. Start DreamDental| Launcher
    Updater -->|10. Poll Health Check :4000/api/health| WebHono
    Updater -->|On Health Failure: Restore Backup| Backup
```

---

## 2. Release Repositories & Distribution Flow

### 2.1 Repository Separation
- Private DreamDental Repository: Contains the private source code, launcher implementations, database schemas, and developer release tooling.
- Public OTA Repository (`https://github.com/sef222/dreamdental-releases-ota`): Contains ONLY release metadata (`latest.json` and version manifests) and GitHub Release assets. No application source code or clinic configurations are ever committed.

### 2.2 Distribution Channels
DreamDental provides two release channels:
- `stable`: Fully validated production releases intended for clinic daily operations.
- `beta`: Early-access feature releases for clinic testing.

Directory layout in `dreamdental-releases-ota`:
```text
dreamdental-releases-ota/
├── stable/
│   ├── latest.json
│   ├── 1.1.6.json
│   └── 1.4.0.json
└── beta/
    ├── latest.json
    └── 1.5.0-beta.1.json
```

### 2.3 Channel Index Schema (`latest.json`)
The client begins an update check by fetching `https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/<channel>/latest.json`:
```json
{
  "version": "1.4.0",
  "manifestUrl": "https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/1.4.0.json"
}
```

### 2.4 Immutable Version Manifest Schema (`X.Y.Z.json`)
The client next fetches the immutable manifest defined at `manifestUrl`:
```json
{
  "version": "1.4.0",
  "channel": "stable",
  "mandatory": false,
  "minimumVersion": "1.1.0",
  "releaseDate": "2026-09-24",
  "downloadUrl": "https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip",
  "sha256": "4a5b6c7d8e9f0123456789abcdef0123456789abcdef0123456789abcdef0123",
  "size": 88080384,
  "releaseNotes": {
    "new": [
      "Redesigned treatment planning workflow."
    ],
    "improved": [
      "Enhanced dental charting responsiveness.",
      "Optimized radiograph viewer render speed."
    ],
    "fixed": [
      "Resolved appointment scheduling overlap bug."
    ],
    "security": [
      "Enforced strict file path boundaries."
    ]
  }
}
```

### 2.5 Strict Manifest Validation Rules
The manifest validator (`apps/web/src/updater/manifestValidator.ts`) rejects any manifest failing the following criteria:
- `version`: Must be a valid SemVer 2.0.0 string.
- `channel`: Must be exactly `"stable"` or `"beta"`.
- `mandatory`: Must be a boolean value.
- `minimumVersion`: Optional; if present, must be a valid SemVer string.
- `releaseDate`: Must match `YYYY-MM-DD` ISO format.
- `downloadUrl`: Must be a secure HTTPS URL pointing to the GitHub Release asset.
- `sha256`: Must be an exact 64-character hexadecimal string.
- `size`: Must be a positive integer in bytes.
- `releaseNotes`: Must contain string array fields for `new`, `improved`, `fixed`, `security`.

---

## 3. Update State Machine

The client update manager implements an explicit 15-state state machine (`UpdateStateMachine`):

```text
idle -> checking -> available
available -> skipped (if optional update dismissed by user)
available -> downloading
downloading -> verifying
verifying -> preparing
preparing -> backing_up
backing_up -> installing
installing -> restarting
restarting -> health_check
health_check -> completed (if healthy)
health_check -> rolling_back (if unhealthy or timed out)
rolling_back -> rolled_back
failed (on any fatal error during download, verification, or installation)
```

### Transition Security
Illegal transitions (e.g. attempting to jump from `idle` directly to `installing`) throw an `InvalidStateTransitionError` and fail safely.

---

## 4. Windows Desktop Process Management & Job Objects

### 4.1 Win32 Job Object Supervision
Under standard operations, `DreamDental.exe` initializes a Win32 Job Object with `JobObjectLimitKillOnJobClose (0x00002000)`. Child processes (`bun.exe` and `node.exe`) are assigned to this Job Object so that closing the launcher cleanly terminates all server processes.

### 4.2 Job Object Breakaway Architecture
If the update supervisor were spawned within the same Job Object, it would be terminated by the Windows kernel as soon as `DreamDental.exe` stopped, aborting the update midway.

To solve this, `DreamDentalLauncher.cs` configures the Job Object limits:
```csharp
info.BasicLimitInformation.LimitFlags = 
    JobObjectLimitKillOnJobClose | 
    JobObjectLimitBreakawayOk | 
    JobObjectLimitSilentBreakawayOk;
```
- `JobObjectLimitBreakawayOk (0x00000800)`: Allows child processes created with `CREATE_BREAKAWAY_FROM_JOB` to operate outside the Job Object.
- `JobObjectLimitSilentBreakawayOk (0x00001000)`: Enables processes to break away cleanly.
- `updater.manifest` sets `requestedExecutionLevel level="asInvoker"`, ensuring the updater runs non-interactively without elevation errors.

### 4.3 Updater Lifecycle (`DreamDentalUpdater.exe`)
When invoked:
1. Shuts down `DreamDental.exe` and port 4000 processes.
2. Waits up to 15 seconds for file locks to clear.
3. Generates a pre-update backup of the application into `DreamDentalBackup/` (strictly excluding protected paths).
4. Verifies archive entry paths for directory traversal attacks (`..`, leading `/`, drive letters).
5. Extracts new files, strictly enforcing protected data invariants.
6. Launches `DreamDental.exe`.
7. Polls `http://127.0.0.1:4000/api/health` for up to 45 seconds verifying `{ "status": "ok", "version": "<expectedVersion>" }`.
8. On failure: terminates processes, restores from `DreamDentalBackup/`, restarts the previous version, and verifies health.
9. On success: purges temporary backup and exits cleanly.

---

## 5. Protected Clinic Data Invariants

Under no circumstances may the updater delete, overwrite, or mutate clinic persistent data. The updater enforces the following protected path patterns independently of the package contents:

| Protected Path | Purpose | Enforcement Rule |
|---|---|---|
| `DreamDentalData/` | Patient files, documents, and medical data | Never overwritten, excluded from backup and extraction |
| `DreamDentalData/Patients/**/xrays/**` | Patient radiograph and sensor imaging | Permanent invariance; write-protected against OTA payloads |
| `data/database.json` | PostgreSQL connection URL and clinic credentials | Preserved in place during update and rollback |
| `.env` / `apps/web/.env` | Environment configuration and secrets | Preserved in place |
| `license.txt` | Clinic node-locked license key | Preserved in place |
| `license_cache.json` | Cryptographic offline license grace cache | Preserved in place |

If a release archive mistakenly contains entries matching any protected pattern, the extractor logs an alert and skips the entry.

---

## 6. Health Checks & Automatic Rollback Protocol

The health check ensures the application is fully operational and serving traffic on port 4000 before declaring success.

```mermaid
sequenceDiagram
    participant Updater as DreamDentalUpdater.exe
    participant App as DreamDental.exe (:4000)
    participant Backup as DreamDentalBackup/

    Updater->>App: Launch Process
    loop Health Polling (up to 45s)
        Updater->>App: GET /api/health
        App-->>Updater: HTTP 200 { "status": "ok", "version": "1.4.0" }
    end

    alt Version matches and healthy
        Updater->>Updater: Delete DreamDentalBackup/
        Updater->>Updater: Exit 0 (Update Completed)
    else Health timeout or crashing
        Updater->>App: Terminate Process Tree
        Updater->>Backup: Restore Previous Files
        Updater->>App: Launch Previous DreamDental.exe
        Updater->>App: GET /api/health (Verify Restored Version)
        Updater->>Updater: Exit 1 (Rolled Back)
    end
```

---

## 7. Security Architecture

1. HTTPS Enforced: Update manifests and release package downloads strictly require HTTPS. Plain HTTP and other protocols are rejected.
2. Hash Verification: SHA-256 is computed using a streaming digest before any archive extraction begins.
3. Path Traversal Protection: Zip slip vulnerabilities are neutralized by validating canonical paths against target directory boundaries.
4. Independent Licensing: OTA consumes public GitHub distribution endpoints. No GitHub authentication, Google credentials, or license keys are embedded or transmitted.
5. Zero Emojis: All UI modals, alerts, notifications, and logs adhere to professional clinical software standards using Lucide icons.
