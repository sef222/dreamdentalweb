# Hardware-Bound Licensing & Offline Grace System

This document details the node-locked licensing system of Dream Dental, including machine hardware binding, atomic activation, offline cryptographic caching, and periodic heartbeat verification.

---

## 1. Licensing Architecture Overview

Dream Dental implements a **Node-Locked / Machine-Bound Licensing Architecture**. Each license code is bound to a single physical computer via the Windows `MachineGuid`. The system guarantees full offline resilience for up to 7 consecutive days through a signed local cache.

```mermaid
stateDiagram-v2
    [*] --> Startup: App Starts

    Startup --> ReadLocalLicense: Read %APPDATA%/DreamDental/license.txt
    
    state License_Check {
        ReadLocalLicense --> MissingLicense: No File Found
        MissingLicense --> ActivationModal: Show LicenseActivationModal
        
        ReadLocalLicense --> QueryDB: Read Code & Get MachineGuid
        QueryDB --> ActiveDB: DB Available & Code Valid
        QueryDB --> OfflineFallback: DB Timeout (>4s) / Network Down
        
        ActiveDB --> UpdateCache: Write SHA-256 Signed Cache (license_cache.json)
        UpdateCache --> VerifiedState: Valid Active License
        
        OfflineFallback --> ValidateCache: Inspect license_cache.json
        ValidateCache --> CacheValid: Signature Matches & Age < 7 Days
        CacheValid --> VerifiedState: Run in Grace Period (X Days Left)
        ValidateCache --> CacheExpired: Corrupted or Age > 7 Days
        CacheExpired --> LockModal: Show LicenseLockModal
    }
    
    VerifiedState --> NormalOperation: Unrestricted Clinic Access
    ActivationModal --> POST_Activate: User Enters Code
    POST_Activate --> AtomicDBUpdate: Atomic UPDATE licenses WHERE is_activated=false
    AtomicDBUpdate --> VerifiedState: Success
```

---

## 2. Machine Hardware Identification (`machine-id.js`)

To uniquely identify the clinic host computer, `apps/web/src/app/utils/machine-id.js` queries the Windows operating system using a 3-tier cascade:

```mermaid
flowchart TD
    Start["getMachineId()"] --> Step1["1. Primary: reg.exe query HKLM\\SOFTWARE\\Microsoft\\Cryptography /v MachineGuid"]
    Step1 -->|Success (<5ms)| Normalise["Normalise (Uppercase, strip braces/whitespace)"]
    Step1 -->|Fail| Step2["2. Secondary: PowerShell Get-ItemProperty MachineGuid"]
    Step2 -->|Success| Normalise
    Step2 -->|Fail| Step3["3. Fallback: PowerShell WMI (Win32_ComputerSystemProduct).UUID"]
    Step3 -->|Success| Normalise
    Step3 -->|Fail| Error["Return null (Throws error)"]
```

### Normalization Standard
All machine IDs are normalized before comparison or persistence:
```javascript
function normalise(raw) {
  if (!raw) return "";
  return raw
    .replace(/\r/g, "")
    .replace(/\n/g, "")
    .trim()
    .replace(/^\{/, "")
    .replace(/\}$/, "")
    .toUpperCase();
}
```

---

## 3. Storage Hierarchy for License Files (`license-file.js`)

To ensure license files are writable even when Dream Dental is installed in restricted directories (e.g. `C:\Program Files\DreamDental`), candidate paths are prioritized:

### Active License Code (`license.txt`) Candidate Priority
1. `%APPDATA%\DreamDental\license.txt` (e.g. `C:\Users\<User>\AppData\Roaming\DreamDental\license.txt`)
2. `%USERPROFILE%\.dreamdental\license.txt`
3. `../license.txt` (Parent folder relative to `apps/web`)
4. `license.txt` (Current working directory root)
5. `apps/license.txt`

When `writeLicenseCode(code)` is called, it creates directory structures as needed and writes to the primary user directory while performing best-effort writes to secondary paths.

---

## 4. Cryptographic Offline Grace Cache (`license_cache.json`)

To prevent clinic downtime during internet outages, verified license checks create a signed cache file (`license_cache.json`).

### Signature Algorithm
- **Salt**: `DREAM_DENTAL_OFFLINE_LICENSE_V1`
- **Hash Function**: SHA-256 (Node `crypto.createHash('sha256')`)
- **Payload**: `${code}|${machineId}|${verifiedAt}|${clinicName}|${CACHE_SALT}`

```javascript
function computeCacheSignature(code, machineId, verifiedAt, clinicName) {
  const payload = `${code}|${machineId}|${verifiedAt}|${clinicName || ""}|${CACHE_SALT}`;
  return crypto.createHash("sha256").update(payload).digest("hex");
}
```

### Cache Structure (`license_cache.json`)
```json
{
  "code": "DREAM-ABCD-1234-EFGH",
  "machineId": "4A1B2C3D-E4F5-6789-0123-456789ABCDEF",
  "clinicName": "Bright Smiles Dental",
  "verifiedAt": 1723812000000,
  "signature": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
```

### Validation Rules (`readLicenseVerificationCache`)
- Signature must match calculated hash.
- Cached `machineId` must match current machine's `MachineGuid`.
- Age (`Date.now() - verifiedAt`) must not exceed **7 days** (`604,800,000 ms`).
- If valid and internet is down, `/api/license/check` returns HTTP 200 with `{ valid: true, offline: false, grace_period: true, grace_days_remaining: X }`.

---

## 5. Atomic First-Time Activation (`POST /api/license/activate`)

Activation prevents race conditions and license sharing through conditional SQL execution:

```sql
UPDATE licenses
SET is_activated = true,
    machine_id   = ${machineId},
    clinic_name  = ${clinic_name || null},
    activated_at = NOW()
WHERE id = ${license.id} AND is_activated = false
RETURNING id, machine_id, is_activated;
```

If `updateResult.length === 0`, the server re-queries the license to check if it was bound to another machine. If another machine claimed the license, the local `license.txt` is deleted via `removeLicenseCode()`, and HTTP 400 is returned.

---

## 6. Client Heartbeat Hook (`useLicenseHeartbeat.js`)

The React frontend maintains continuous license monitoring:
- **Interval**: Heartbeat ping every **5 minutes** (`POST /api/license/check`).
- **Network Resilience**: Requires **3 consecutive failed pings** (`MAX_CONSECUTIVE_FAILURES = 3`) before declaring an offline state.
- **Debounced Lockout**: If 3 pings fail and no offline cache is valid, a **30-second debounce timer** runs before displaying `LicenseLockModal`.
- **Visibility Re-Check**: When the clinic tab gains focus (`document.visibilitychange`), it immediately refreshes the license status.
