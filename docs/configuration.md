# Configuration & Environment Variables

This document provides the complete catalog of all environment variables, local configuration files, and runtime settings used across Dream Dental.

---

## 1. Environment Variables Catalog

| Variable Name | Purpose | Required | Scope | Environments | Default / Example |
|---|---|:---:|:---:|:---:|---|
| `DATABASE_URL` | PostgreSQL connection string for the clinic database | **Yes** | Server Only | Dev & Prod | `postgresql://user:pass@host/dbname?sslmode=require` |
| `LICENSE_DATABASE_URL` | PostgreSQL connection string for central license database | Optional | Server Only | Dev & Prod | `postgresql://license_user:pass@host/licenses_db` (Falls back to `DATABASE_URL` if omitted) |
| `PORT` | HTTP port for the Hono application server | Optional | Server Only | Dev & Prod | `4000` |
| `AUTH_SECRET` | Secret key used by Auth.js / JWT token encryption | Optional | Server Only | Dev & Prod | `e.g. 32-character random string` |
| `AUTH_URL` | Canonical URL of the application for Auth.js callbacks | Optional | Server Only | Dev & Prod | `http://localhost:4000` |
| `CORS_ORIGINS` | Comma-separated allowed external CORS origins | Optional | Server Only | Production | `http://localhost:4000,http://dreamdental.local` |
| `NODE_ENV` | Runtime environment mode (`development` or `production`) | Optional | Server Only | Dev & Prod | `development` (set to `production` in build runs) |
| `ANYTHING_PROJECT_TOKEN` | Project integration token (external services) | Optional | Server Only | Dev & Prod | `None` |
| `NEXT_PUBLIC_CREATE_ENV` | Development environment flag for social sign-in shims | Optional | Client Safe | Development | `DEVELOPMENT` |
| `NEXT_PUBLIC_CREATE_BASE_URL`| Base URL for external integration proxies | Optional | Client Safe | Development | `https://www.create.xyz` |

> [!WARNING]
> **Client-Safe vs. Server-Only Secrets**  
> Variables prefixed with `NEXT_PUBLIC_` are embedded into client JavaScript bundles at build time. Never store database credentials, private cryptographic keys, or sensitive API secrets in `NEXT_PUBLIC_` variables.

---

## 2. Server Configuration Files

### 1. `apps/web/data/database.json`
- **Purpose**: Persists runtime database connection string configured through the `DreamDentalSetup.exe` GUI or `/api/settings/database` without requiring server file editing or environment variable recompilation.
- **Format**:
```json
{
  "databaseUrl": "postgresql://user:password@ep-sample-12345.eu-central-1.aws.neon.tech/dreamdental?sslmode=require",
  "updatedAt": "2026-08-16T12:00:00.000Z"
}
```

---

### 2. Active License File (`license.txt`)
- **Primary Location**: `%APPDATA%\DreamDental\license.txt`
- **Fallback Locations**: `%USERPROFILE%\.dreamdental\license.txt`, `apps/license.txt`, `license.txt`
- **Format**: Plaintext license key string (e.g. `DREAM-ABCD-1234-EFGH`).

---

### 3. Cryptographic Offline Cache (`license_cache.json`)
- **Primary Location**: `%APPDATA%\DreamDental\license_cache.json`
- **Format**:
```json
{
  "code": "DREAM-ABCD-1234-EFGH",
  "machineId": "4A1B2C3D-E4F5-6789-0123-456789ABCDEF",
  "clinicName": "Bright Smiles Dental",
  "verifiedAt": 1723812000000,
  "signature": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}
```

---

## 3. Database Clinic Settings (`dental_clinic_settings`)

Stored in the PostgreSQL `dental_clinic_settings` table and queried dynamically at runtime:

| Setting Key | Category | Default Value | Description |
|---|---|---|---|
| `clinic_name` | `general` | `Dental Clinic` | Official clinic display name printed on invoices and header |
| `currency` | `financial` | `SAR` | Currency code used across billing and financial summaries |
| `default_tax_rate` | `financial` | `15` | Default Value Added Tax (VAT) percentage applied to invoices |
| `appointment_duration_minutes` | `appointments` | `30` | Default appointment slot duration in calendar UI |
