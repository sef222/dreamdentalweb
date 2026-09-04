# File & Radiograph (X-Ray) Storage System

This document specifies the local filesystem storage architecture for patient clinical documents, radiographs, and DICOM imaging files in Dream Dental.

---

## 1. Storage Architecture Overview

Dream Dental stores patient media on the **local clinic host server filesystem** under the root directory `DreamDentalData/`.

```mermaid
graph TD
    subgraph Host_Filesystem ["Clinic Host PC Storage (DreamDentalData/)"]
        Root["DreamDentalData/"]
        PatientsDir["Patients/"]
        Patient1["1/"]
        Patient2["2/"]
        XrayFolder1["xrays/"]
        XrayFolder2["xrays/"]
        File1["1723812000000_panoramic.jpg"]
        File2["1723812050000_periapical.png"]
        File3["1723812100000_cbct.dcm"]
    end

    Root --> PatientsDir
    PatientsDir --> Patient1
    PatientsDir --> Patient2
    Patient1 --> XrayFolder1
    Patient2 --> XrayFolder2
    XrayFolder1 --> File1
    XrayFolder1 --> File2
    XrayFolder2 --> File3
```

---

## 2. Directory & Path Conventions

### Root Data Directory
- **Location**: `path.resolve(process.cwd(), "DreamDentalData")`
- **Auto-Initialization**: Checked and created recursively (`fs.mkdirSync(DATA_DIR, { recursive: true })`) on server boot and before file writes.

### Patient X-Ray Directory
- **Path Format**: `DreamDentalData/Patients/<patientId>/xrays/`
- **Relative Path in Database (`relative_path`)**: `Patients/<patientId>/xrays/<filename>`

### File Naming Convention
- **Format**: `${timestamp}_${safeType}${extension}`
- **Example**: `1723812000000_panoramic.jpg`
- **Type Sanitization**: Form input is forced lowercase and stripped of special characters (`replace(/[^a-z0-9_-]/g, "")`).

---

## 3. Upload Validation & Security Controls

All uploads undergo strict validation in `POST /api/patients/:id/xrays`:

### 1. Allowed File Types & Extensions
| Extension | MIME Type | Description |
|---|---|---|
| `.jpg`, `.jpeg` | `image/jpeg` | Standard intraoral & extraoral photographs |
| `.png` | `image/png` | High-resolution sensor radiographs |
| `.webp` | `image/webp` | Compressed web radiographs |
| `.dcm` | `application/dicom`, `application/octet-stream` | Medical/Dental DICOM standard files |
| `.pdf` | `application/pdf` | Diagnostic radiologist reports |

### 2. Maximum File Size
- **Limit**: **50 MB** (`50 * 1024 * 1024 bytes`).
- Requests exceeding this size are rejected with HTTP 400 `{ error: "File exceeds 50MB size limit" }`.

### 3. Path Traversal & Injection Prevention
Both the upload controller and the file streaming endpoint (`GET /api/files`) implement directory traversal checks:
```javascript
const sanitizedRelative = filePath.replace(/\\/g, "/").replace(/\.\.+/g, "");
const absolutePath = path.resolve(DATA_DIR, sanitizedRelative);
const dataDirWithSep = DATA_DIR.endsWith(path.sep) ? DATA_DIR : DATA_DIR + path.sep;

if (!absolutePath.startsWith(dataDirWithSep) && absolutePath !== DATA_DIR) {
  return new Response("Forbidden", { status: 403 });
}
```

---

## 4. File Delivery & Streaming (`GET /api/files`)

Files are served securely through the API gateway rather than direct static web exposure:
- **Authentication**: Requires a valid Bearer token in `Authorization` header or a query parameter `?token=...`.
- **Cache Headers**: `Cache-Control: private, max-age=31536000, immutable` for high performance when rendering thumbnails and full-size radiographs.
- **Content Type Mapping**: Sets appropriate MIME headers based on extension (`image/jpeg`, `image/png`, `application/dicom`, `application/pdf`).

---

## 5. Deletion & Orphan Management

- **Endpoint**: `DELETE /api/files/xrays/:id`
- **Actions**:
  1. Deletes metadata record from `dental_patient_xrays`.
  2. Resolves absolute path from `relative_path` and unlinks the file via `fs.unlinkSync()`.
  3. Records `DELETE_XRAY` audit log in `dental_audit_logs`.
