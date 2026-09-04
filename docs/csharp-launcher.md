# C# Windows Desktop Infrastructure & Launchers

This document specifies the C# .NET desktop launcher applications, Windows process management lifecycle, Win32 Job Objects, network port cleanup, and Inno Setup packaging.

---

## 1. Desktop Infrastructure Overview

Dream Dental provides native Windows executables (`apps/launcher`) to automate background server management, database setup, and process supervision on Windows 10/11 clinic PCs.

```mermaid
graph TD
    subgraph Windows_Shell ["Windows Desktop / Start Menu"]
        Shortcut["DreamDental Shortcut"]
        SetupShortcut["Dream Dental Setup Shortcut"]
    end

    subgraph Launchers ["C# Windows Executables"]
        LauncherExe["DreamDental.exe (DreamDentalLauncher.cs)"]
        SetupExe["DreamDentalSetup.exe (DreamDentalSetup.cs)"]
        StopExe["StopDreamDental.exe (StopDreamDental.cs)"]
        KillExe["KillPort4000.exe (KillPort4000.cs)"]
    end

    subgraph OS_Kernel ["Windows OS Kernel & Netstat"]
        JobObject["Win32 Job Object (JobObjectLimitKillOnJobClose)"]
        Netstat["Netstat Port 4000 Owner Detection"]
        Taskkill["taskkill /F /T /PID"]
    end

    subgraph Runtime_Processes ["Node / Bun Processes"]
        BunExe["bun.exe / node.exe (Port 4000 Server)"]
        ProxyProcess["Port 80 Reverse Proxy"]
        DefaultBrowser["Default Browser (http://localhost:4000)"]
    end

    Shortcut --> LauncherExe
    SetupShortcut --> SetupExe

    LauncherExe -->|Clean up port 4000| Netstat
    Netstat --> Taskkill
    LauncherExe -->|Create Job Object| JobObject
    LauncherExe -->|Start Background Process| BunExe
    LauncherExe -->|Assign Process to Job| JobObject
    LauncherExe -->|Poll Health API :4000/api/health| BunExe
    LauncherExe -->|Open Browser| DefaultBrowser

    StopExe -->|Terminate Process Trees| Taskkill
    KillExe -->|Terminate Port 4000| Taskkill
```

---

## 2. Component Specifications

### 1. `DreamDentalLauncher.cs` (`DreamDental.exe`)
- **Primary Function**: Main launcher responsible for starting the background server and opening the browser.
- **Process Supervision via Win32 Job Objects**:
  Creates a kernel Job Object using `CreateJobObject` and sets `JobObjectLimitKillOnJobClose` (`0x00002000`). When the launcher process terminates (by window close, crash, or `Ctrl+C`), Windows kernel automatically kills all associated child processes (`bun.exe`, `node.exe`).
- **Console Control Handlers**:
  Registers `SetConsoleCtrlHandler` capturing `CTRL_C_EVENT`, `CTRL_CLOSE_EVENT`, `CTRL_LOGOFF_EVENT`, and `CTRL_SHUTDOWN_EVENT` to execute graceful cleanup before exiting.
- **Port Conflict Resolution (`KillPort4000Owner`)**:
  Executes `netstat -ano -p tcp`, scans for `:4000\s+.*\s+(\d+)`, extracts the listening PID, and executes `taskkill /F /T /PID <pid>`.
- **Runtime Discovery (`FindBun`)**:
  Searches for `bun.exe` in:
  1. Beside the launcher executable.
  2. System `%PATH%` (Machine and User targets).
  3. `%USERPROFILE%\.bun\bin\bun.exe`.
  4. `%LOCALAPPDATA%\bun\bun.exe`.
  5. WinGet packages folder (`%LOCALAPPDATA%\Microsoft\WinGet\Packages`).
- **Production vs. Development Detection**:
  Checks for the existence of `web/build/server/index.js`. If found, runs `bun run build/server/index.js` with `NODE_ENV=production`; otherwise runs `bun run dev`.
- **Readiness Polling (`WaitForServer`)**:
  Polls `http://127.0.0.1:4000/api/health` every 1 second (up to 90 seconds timeout) before launching the default browser at `http://localhost:4000`.

---

### 2. `DreamDentalSetup.cs` (`DreamDentalSetup.exe`)
- **Primary Function**: Windows Forms setup utility for first-time installation and database configuration.
- **Features**:
  - Prompts administrator for PostgreSQL connection string (`DATABASE_URL`).
  - Saves the connection URL to both `apps/web/.env` and `apps/web/data/database.json`.
  - Silently downloads and installs Bun via PowerShell if missing (`irm bun.sh/install.ps1 | iex`).
  - Copies `bun.exe` into the installation directory.
  - Installs web dependencies via `bun install`.
  - Runs database table initialization via `bun run db:init`.
  - Configures Windows Firewall rule `"Dream Dental (Web & API)"` for ports `80` and `4000`.
  - Configures Windows portproxy forwarding port `80` to `127.0.0.1:4000`.

---

### 3. `StopDreamDental.cs` (`StopDreamDental.exe`)
- **Primary Function**: Clean termination utility for all background Dream Dental processes.
- **Execution Flow**:
  1. Identifies and terminates all PIDs listening on port 4000 via `netstat`.
  2. Uses WMI (`Win32_Process`) to query all running instances of `bun.exe` and `node.exe` whose command line contains `apps\web`, `react-router dev`, or `DreamDental`.
  3. Kills each matching process tree via `proc.Kill()`.
  4. Displays a Windows MessageBox confirming the number of stopped server instances.

---

### 4. `KillPort4000.cs` (`KillPort4000.exe`)
- Standalone minimal utility dedicated solely to clearing port 4000 via `netstat` and `taskkill`.

---

## 3. Inno Setup Packaging (`dreamdental launcher.iss`)

- **Output Executable**: `DreamDentalInstaller.exe`
- **Application ID**: `{{7D0E40E0-60E9-4B5A-88A5-289BA271A27A}`
- **Version**: `1.1.5`
- **Installation Directory**: `{autopf}\DreamDental` (e.g. `C:\Program Files\DreamDental`)
- **Bundled Assets**:
  - `DreamDental.exe`, `DreamDentalSetup.exe`, `StopDreamDental.exe`, `KillPort4000.exe`
  - `web/package.json`, `web/bun.lock`, `web/build/**`, `web/public/**`, `web/db/schema.sql`, `web/scripts/init-db.mjs`
- **Post-Install Run Actions**:
  - Enables and starts `iphlpsvc` (IP Helper Service).
  - Adds inbound firewall rule for TCP ports 80 and 4000.
  - Adds portproxy rule forwarding port 80 to 4000.
  - Automatically executes `DreamDentalSetup.exe` to configure database and initialize tables.
