# Production Deployment & Installation Guide

This document provides the complete deployment guide for installing and configuring Dream Dental on a fresh Windows clinic computer.

---

## 1. Pre-Deployment Preparation

### System Requirements for Clinic Host PC
- **Operating System**: Windows 10 (64-bit) or Windows 11 (Version 21H2 or later).
- **RAM**: Minimum 8 GB (16 GB recommended for clinics with high-resolution X-ray viewing).
- **Disk Space**: 20 GB free storage on SSD (allows space for local radiograph archive).
- **Network**: Clinic Local Area Network (Wi-Fi or Ethernet router with IPv4 support).
- **Administrator Rights**: Windows User Account with Local Administrator privileges.

---

## 2. Option A: Automated Windows Installer Deployment (Recommended)

### Step 1: Compiling the Installer (Vendor Build)
On the build machine:
1. Build web production bundle:
   ```bash
   cd apps/web
   bun install
   bun run build
   ```
2. Open Inno Setup Compiler (`ISCC.exe`) and build `apps/dreamdental launcher.iss`:
   ```cmd
   "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" "apps\dreamdental launcher.iss"
   ```
   This generates `Output/DreamDentalInstaller.exe`.

### Step 2: Running the Installer on the Clinic PC
1. Copy `DreamDentalInstaller.exe` to the clinic computer.
2. Right-click `DreamDentalInstaller.exe` and select **Run as administrator**.
3. Follow the wizard. The installer places files into `C:\Program Files\DreamDental\apps` and creates desktop shortcuts.
4. The installer automatically configures:
   - IP Helper service (`iphlpsvc`).
   - Windows Firewall inbound rules for ports 80 and 4000.
   - Portproxy forwarding port 80 to port 4000.

### Step 3: Database Configuration via Setup GUI
Upon installation completion, `DreamDentalSetup.exe` pops up:
1. Enter your PostgreSQL connection string (e.g. Neon connection string):
   ```
   postgresql://user:password@ep-sample-12345.eu-central-1.aws.neon.tech/dreamdental?sslmode=require
   ```
2. Click **Run Full Setup**.
3. The utility automatically:
   - Downloads and installs Bun silently.
   - Installs web dependencies.
   - Saves credentials to `data/database.json`.
   - Runs `bun run db:init` to build all 42 tables and seed defaults.

---

## 3. Option B: Manual Command-Line Deployment

If deploying without the Inno Setup installer:

1. **Install Bun**:
   In Administrator PowerShell:
   ```powershell
   irm bun.sh/install.ps1 | iex
   ```
2. **Clone / Copy Files**: Place the project in `C:\DreamDental`.
3. **Configure Environment**:
   Create `C:\DreamDental\apps\web\.env`:
   ```env
   DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
   NODE_ENV=production
   PORT=4000
   ```
4. **Build Production Bundle**:
   ```powershell
   cd C:\DreamDental\apps\web
   bun install
   bun run build
   bun run db:init
   ```
5. **Configure Firewall & Port Proxy**:
   ```powershell
   netsh.exe advfirewall firewall add rule name="Dream Dental (Web & API)" dir=in action=allow protocol=TCP localport=80,4000
   netsh.exe interface portproxy add v4tov4 listenport=80 listenaddress=0.0.0.0 connectport=4000 connectaddress=127.0.0.1
   ```
6. **Start Application**:
   ```powershell
   cd C:\DreamDental\apps\web
   bun run build/server/index.js
   ```

---

## 4. Post-Deployment Clinic Configuration

### 1. Initial Administrator Provisioning
1. Open `http://localhost:4000` in Google Chrome or Microsoft Edge.
2. If this is a fresh database, the setup screen appears automatically (`/login`).
3. Enter the Administrator's Name, Email, and a secure Password (minimum 8 characters).
4. Click **Complete Setup** to create the root Administrator account.

### 2. License Activation
1. The `LicenseActivationModal` will appear.
2. Enter the clinic's assigned license code (`DREAM-XXXX-XXXX-XXXX`) and Clinic Name.
3. Click **Activate License**. The key is bound to the host PC's `MachineGuid` and cached locally.

### 3. Connecting LAN Devices (Tablets, Reception PC, Mobile)
1. In the top navigation header, click the **Connect Devices** icon (Smartphone/Tablet icon).
2. The modal displays:
   - **QR Code**: Scan using iPhone / iPad Camera or Android QR scanner.
   - **Direct LAN URL**: e.g., `http://192.168.1.150:4000` or `http://192.168.1.150`.
   - **mDNS Hostname**: e.g., `http://dreamdental.local` (supported by Apple Safari and modern Windows Edge).
3. On the connected device, log in with the appropriate staff credentials (e.g. Dentist or Assistant).

---

## 5. Verification Checklist

- [ ] `DreamDental.exe` starts and automatically launches browser at `http://localhost:4000`.
- [ ] Health probe returns HTTP 200 at `http://localhost:4000/api/health`.
- [ ] Inbound firewall rule `"Dream Dental (Web & API)"` is visible in Windows Defender Firewall.
- [ ] Tablet on same Wi-Fi can open `http://<Host-IP>:4000` and `http://dreamdental.local`.
- [ ] Test patient creation, dental chart update, and test invoice generation.
- [ ] Test X-ray upload and verify file is written to `DreamDentalData/Patients/1/xrays/`.
- [ ] Run `StopDreamDental.exe` and confirm all `bun.exe` processes terminate cleanly.
