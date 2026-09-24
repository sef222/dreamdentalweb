# DreamDental Manual OTA Release Guide

This document defines the manual, local publishing workflow for releasing new DreamDental versions to the public OTA repository `sef222/dreamdental-releases-ota`.

---

## IMPORTANT: Local Compilation & Release Rule

**No GitHub Actions build pipeline is used for DreamDental releases.**

The developer compiles and packages DreamDental **locally** on their development workstation. 

Do not commit application ZIP packages to the Git repository itself. Release ZIPs are uploaded directly as **GitHub Release assets** on GitHub.

The public OTA repository contains **no DreamDental source code, no database credentials, and no patient data**.

---

## 1. Locked 16-Step Release Workflow

Follow these steps sequentially to publish a new release:

```text
1. Finish development
        ↓
2. Run all tests
        ↓
3. Run lint / build verification
        ↓
4. Compile DreamDental locally (Web + C# Launchers)
        ↓
5. Create complete application payload (DreamDental-vX.Y.Z.zip)
        ↓
6. Verify protected data is NOT included
        ↓
7. Calculate SHA-256 hash
        ↓
8. Create GitHub Release "vX.Y.Z" in dreamdental-releases-ota
        ↓
9. Upload DreamDental-vX.Y.Z.zip as the Release Asset
        ↓
10. Create version manifest: channel/X.Y.Z.json
        ↓
11. Update channel index: channel/latest.json
        ↓
12. Verify manifest schema and HTTPS URL
        ↓
13. Verify release asset availability
        ↓
14. Test update from an older installed version
        ↓
15. Test rollback resilience
        ↓
16. Confirm release availability to clinics
```

---

## 2. Step-by-Step Execution Guide

### Step 1: Finish Development
Verify all feature code, UI components, and bug fixes are completed and adhere to DreamDental styling with Lucide icons (no emojis).

### Step 2: Run All Tests
Execute the automated test suite from the repository root:
```bash
cd apps/web
bun run test
```
All tests must pass with zero failures.

### Step 3: Run Production Build
Verify that React Router and Hono compile the client and server assets without errors:
```bash
cd apps/web
bun run build
```

### Step 4 & 5: Compile and Package Locally
Use the automated developer packager script to compile binaries, package the clean payload, and calculate the SHA-256 digest:

#### For Stable Channel:
```bash
node scripts/package-release.mjs 1.4.0 --channel stable
```

#### For Beta Channel:
```bash
node scripts/package-release.mjs 1.5.0-beta.1 --channel beta
```

#### For Mandatory Releases:
```bash
node scripts/package-release.mjs 1.4.0 --channel stable --mandatory
```

### Step 6: Verify Protected Data Is NOT Included
The packager automatically audits the payload before compression. Verify that none of the following paths exist inside `dist/releases/<channel>/<version>/DreamDental-vX.Y.Z.zip`:
- `DreamDentalData/`
- `data/database.json`
- `.env`
- `license.txt`
- `license_cache.json`
- `Patients/` or `xrays/`

### Step 7: Record SHA-256 Hash
The packager outputs the computed 64-character SHA-256 hash. Example:
```text
[Package] SHA-256: 4a5b6c7d8e9f0123456789abcdef0123456789abcdef0123456789abcdef0123
```

### Step 8 & 9: Create GitHub Release in Public OTA Repository
1. Navigate in your browser to:
   `https://github.com/sef222/dreamdental-releases-ota/releases/new`
2. Create tag: `vX.Y.Z` (e.g. `v1.4.0`).
3. Set Release title: `DreamDental v1.4.0`.
4. Upload Release Asset: Attach the local ZIP file:
   `dist/releases/<channel>/<version>/DreamDental-vX.Y.Z.zip`
5. Click **Publish release**.

### Step 10 & 11: Commit Manifests to Public OTA Repository
The packager generated two files in `dist/releases/<channel>/<version>/`:
1. Version Manifest: `<version>.json` (e.g. `1.4.0.json`)
2. Channel Index: `latest.json`

Copy these files into your local clone of `dreamdental-releases-ota`:
```bash
# In dreamdental-releases-ota:
cp dist/releases/stable/1.4.0/1.4.0.json stable/1.4.0.json
cp dist/releases/stable/1.4.0/latest.json stable/latest.json

git add stable/1.4.0.json stable/latest.json
git commit -m "Release v1.4.0 (stable)"
git push origin main
```

### Step 12: Verify Manifest Online
Test that the public manifest is accessible over HTTPS:
```bash
curl -I https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/latest.json
curl -I https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/1.4.0.json
```
Both URLs must return HTTP 200.

### Step 13: Verify Release Asset Download
Verify the GitHub Release asset URL returns HTTP 302/200:
```bash
curl -I -L https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip
```

### Step 14: Test Clinic Update
On a test workstation running version 1.1.6:
1. Open **Settings -> Updates**.
2. Click **Check for updates**.
3. Verify version 1.4.0 appears with changelog and size.
4. Click **Download and install**.
5. Verify download progress bar, SHA-256 verification, and automatic restart.

### Step 15: Test Rollback
To test rollback resilience:
1. Temporarily point health check to a failing condition or test port.
2. Confirm the updater detects the health check failure, restores the pre-update backup, and restarts the previous version.

### Step 16: Confirm Availability
The release is now live and available to clinics without any central server or recurring cloud costs.
