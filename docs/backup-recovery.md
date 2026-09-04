# Backup & Disaster Recovery Guide

This document specifies the data assets requiring backup, standard PostgreSQL backup commands, file storage synchronization, and disaster recovery procedures for Dream Dental.

---

## 1. Backup Architecture & Data Inventory

```mermaid
graph TD
    subgraph Data_Assets ["Clinic Data Assets"]
        DatabaseData["1. PostgreSQL Database (42 Tables, Users, Invoices, Charting)"]
        MediaData["2. Local Filesystem Media (DreamDentalData/Patients/X-Rays)"]
        ConfigData["3. Local Configurations (data/database.json, license.txt)"]
    end

    subgraph Backup_Strategy ["Backup Strategies"]
        CloudSnapshots["Automated Cloud DB Backups (Neon Point-in-Time Restore)"]
        PgDump["Daily pg_dump SQL Scripts"]
        FileSync["Daily Incremental Robocopy / Rclone to External NAS / Cloud"]
    end

    DatabaseData --> CloudSnapshots
    DatabaseData --> PgDump
    MediaData --> FileSync
    ConfigData --> FileSync
```

### Critical Data Assets
1. **PostgreSQL Database**: Contains all structured clinical records, patient demographics, dental chart entries, invoices, payments, and audit logs.
2. **Local File Directory (`DreamDentalData/`)**: Contains all uploaded radiographs, CT scans, intraoral photos, and lab PDF files.
3. **Host Configuration Files**: `apps/web/data/database.json` and `%APPDATA%\DreamDental\license.txt`.

---

## 2. Implementation Status

> [!IMPORTANT]
> **Backup Implementation Status**  
> - **In-App Automated Backup Engine**: **[Not Implemented]** inside the web application UI.  
> - **Recommended Clinic Backup Routine**: Must be configured at the OS / database level using the standard scripts documented below.

---

## 3. Database Backup Procedures (PostgreSQL)

### 1. Manual SQL Dump
To create an immediate snapshot of the clinic database:
```bash
# Windows PowerShell / Linux
pg_dump "postgresql://user:password@host/database?sslmode=require" > "backup_dreamdental_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"
```

### 2. Compressed Custom-Format Dump (Recommended for Large Databases)
```bash
pg_dump -Fc "postgresql://user:password@host/database?sslmode=require" -f "backup_dreamdental_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump"
```

### 3. Automated Daily Backup Script (Windows Task Scheduler)
Create a batch script `C:\DreamDental\scripts\daily_backup.bat`:
```cmd
@echo off
set TIMESTAMP=%date:~10,4%%date:~4,2%%date:~7,2%_%time:~0,2%%time:~3,2%
set TIMESTAMP=%TIMESTAMP: =0%
set BACKUP_DIR=D:\DreamDentalBackups\Database

if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

pg_dump -Fc "%DATABASE_URL%" -f "%BACKUP_DIR%\backup_%TIMESTAMP%.dump"
```

---

## 4. Local Media Backup (`DreamDentalData/`)

Patient radiographs in `DreamDentalData/` must be backed up alongside the database to maintain referential integrity.

### Automated Windows Robocopy Mirror to External Drive / NAS:
```powershell
robocopy "C:\Program Files\DreamDental\apps\web\DreamDentalData" "E:\DreamDentalBackups\Media" /MIR /R:2 /W:5 /LOG:"D:\DreamDentalBackups\media_backup.log"
```

---

## 5. Disaster Recovery Playbook

In the event of physical host PC failure, ransomware, or hardware destruction:

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Clinic Administrator / IT Engineer
    participant NewPC as New Clinic PC (Windows 11)
    participant Installer as DreamDentalInstaller.exe
    participant DB as PostgreSQL Database
    participant Storage as Local Disk (DreamDentalData)

    Admin->>NewPC: Install DreamDentalInstaller.exe
    Installer->>NewPC: Place binaries & configure firewall/portproxy
    Admin->>DB: Restore Database (psql -d $DATABASE_URL < backup.sql)
    Admin->>Storage: Restore Media Files (Copy to DreamDentalData/)
    Admin->>NewPC: Launch DreamDentalSetup.exe & Provide DATABASE_URL
    Admin->>NewPC: Launch DreamDental.exe
    Admin->>Admin: Contact Vendor Support to Transfer Node-Locked License
    Admin->>NewPC: Enter new License Code in Activation Modal
    NewPC-->>Admin: Full Clinic System Restored
```

### Restoration Commands
1. **Restore PostgreSQL Database**:
   ```bash
   psql "postgresql://user:password@host/database?sslmode=require" < backup_file.sql
   # Or for custom dump format:
   pg_restore -d "postgresql://user:password@host/database?sslmode=require" --clean --if-exists backup_file.dump
   ```
2. **Restore Media Files**:
   Copy the archived `Patients/` folder into `C:\Program Files\DreamDental\apps\web\DreamDentalData\Patients`.
3. **Verify Integrity**:
   Open a patient profile, verify existing dental chart conditions render, and confirm past X-rays display correctly.
