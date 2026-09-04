# Troubleshooting & Diagnostic Guide

This document provides step-by-step diagnostic workflows, error codes, root cause explanations, and remediation steps for Dream Dental.

---

## 1. Automated Diagnostic Script (`Run-Diagnostics.ps1`)

To rapidly diagnose network, database, port, and licensing issues on a Windows clinic PC, run the bundled PowerShell diagnostic script:

```powershell
# Open Administrator PowerShell in the repository or installation directory
powershell.exe -ExecutionPolicy Bypass -File .\Run-Diagnostics.ps1
```

The script evaluates:
- **Port 4000 & Port 80** binding status and process ownership.
- **Node / Bun runtime versions** in `%PATH%`.
- **Database connectivity** to `DATABASE_URL` via Node test runner.
- **Windows Firewall rules** for incoming HTTP traffic.
- **mDNS Multicast Service** on UDP port 5353.
- **MachineGuid extraction** and validity of `%APPDATA%\DreamDental\license.txt`.

---

## 2. Common Issues & Resolution Matrix

### Issue 1: Port 4000 Already in Use (Server Fails to Start)
- **Symptom**: `DreamDentalLauncher` outputs `Error: listen EADDRINUSE: address already in use 0.0.0.0:4000`.
- **Root Cause**: An orphaned `bun.exe` or `node.exe` process from a previous session is still holding port 4000.
- **Resolution**:
  1. Double-click `KillPort4000.exe` or `StopDreamDental.exe` in the application folder.
  2. Alternatively, run the following command in PowerShell:
     ```powershell
     $pid_num = (netstat -ano -p tcp | Select-String ":4000\s+.*LISTENING\s+(\d+)").Matches.Groups[1].Value
     if ($pid_num) { taskkill /F /T /PID $pid_num }
     ```
  3. Re-launch `DreamDental.exe`.

---

### Issue 2: Database Connection Error (`DATABASE_URL` Failure)
- **Symptom**: Server crashes on boot or API returns `No database connection string was provided to neon()`.
- **Root Cause**: Missing or malformed database credentials in `apps/web/data/database.json` or `apps/web/.env`.
- **Resolution**:
  1. Launch `DreamDentalSetup.exe` as Administrator.
  2. Paste your PostgreSQL connection URL:
     ```
     postgresql://username:password@ep-sample.eu-central-1.aws.neon.tech/dreamdental?sslmode=require
     ```
  3. Click **"Run Full Setup"** to verify connection, write `database.json`, and run migrations.

---

### Issue 3: License Activation Failed / Machine Mismatch
- **Symptom**: `LicenseActivationModal` displays `"License is already activated on another computer"`.
- **Root Cause**: The entered license code was previously bound to another physical machine's `MachineGuid` in the central `licenses` table.
- **Resolution**:
  1. Verify the license code was not reused from another operatory.
  2. If transferring a license to a replacement computer, contact clinic IT or vendor support to reset the license record:
     ```sql
     UPDATE licenses SET is_activated = false, machine_id = NULL WHERE code = 'DREAM-XXXX-XXXX-XXXX';
     ```
  3. Re-enter the code in the Dream Dental activation dialog.

---

### Issue 4: Tablets / Mobile Devices Cannot Open `http://dreamdental.local`
- **Symptom**: Mobile browser shows "Server not found" when navigating to `http://dreamdental.local`.
- **Root Cause**: The mobile device router blocks mDNS multicast (UDP 5353), or Apple Bonjour service is disabled on the host.
- **Resolution**:
  1. Ensure the tablet is connected to the **exact same clinic Wi-Fi network** (not guest Wi-Fi or cellular).
  2. In the Dream Dental desktop header, click the **Connect Devices** button to view the numeric LAN IP (e.g. `http://192.168.1.150:4000`).
  3. Scan the QR code with the tablet camera to open the direct LAN IP.
  4. Verify the Windows Firewall rule exists:
     ```powershell
     netsh.exe advfirewall firewall add rule name="Dream Dental (Web & API)" dir=in action=allow protocol=TCP localport=80,4000
     ```

---

### Issue 5: License Lock Modal Displayed (Offline Grace Expired)
- **Symptom**: Full-screen overlay `LicenseLockModal` locks the UI with `"License Verification Required"`.
- **Root Cause**: The clinic host server has been completely disconnected from the internet for more than **7 consecutive days**, and the local signed cache (`license_cache.json`) has expired.
- **Resolution**:
  1. Reconnect the clinic host computer to the internet (Ethernet or Wi-Fi hotspot).
  2. Click **"Verify Online Now"** in the lock modal.
  3. The server pings `/api/license/check`, re-validates the license in the cloud database, refreshes `license_cache.json` with a new 7-day cryptographic signature, and unlocks the interface immediately.
