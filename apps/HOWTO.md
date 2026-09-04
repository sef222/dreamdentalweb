# Dream Dental - Complete Setup & Developer Guide

This guide explains how to install, configure, run, and develop all components of the Dream Dental project.

---

## Table of Contents
1. [Overview](#1-overview)
2. [Prerequisites](#2-prerequisites)
3. [Database Configuration](#3-database-configuration)
4. [Installation & Setup](#4-installation--setup)
   - [Option A: Automatic Setup (Recommended)](#option-a-automatic-setup-recommended)
   - [Option B: Manual Command-Line Setup](#option-b-manual-command-line-setup)
5. [Running and Stopping the Web App](#5-running-and-stopping-the-web-app)
   - [Using Launchers (Automatic)](#using-launchers-automatic)
   - [Using Command Line (Manual)](#using-command-line-manual)
6. [Using the App (Daily Operations)](#6-using-the-app-daily-operations)
7. [Mobile App Development](#7-mobile-app-development)
8. [Firewall Configuration](#8-firewall-configuration)
9. [Important Project Files & Structure](#9-important-project-files--structure)

---

## 1. Overview
The Dream Dental system is composed of the following main layers:
*   **Web & Backend (`apps/web`)**: A web app built with React Router, Vite, Tailwind CSS, and a server backend utilizing PostgreSQL.
*   **Launcher (`apps/launcher`)**: Windows-specific utilities written in C# to easily start, stop, and configure the server.
*   **Shared (`shared/`)**: Shared configurations or utilities across environments.

---

## 2. Prerequisites
*   **Windows OS** (if using C# launchers/setup utilities).
*   **Bun** or **Node.js** (Bun is used by default in scripts and launcher setups).
*   **PostgreSQL Database** (e.g., hosted on [Neon](https://neon.tech/)).

---

## 3. Database Configuration
Before running any setup tools or applications, you need to configure your database connection string.

1. Locate the backend environment file: `apps/web/.env` (if it does not exist, copy `apps/web/.env.example` to `apps/web/.env`).
2. Open `apps/web/.env` and update the `DATABASE_URL` line:
   ```env
   DATABASE_URL=postgresql://your_new_neon_connection_string_here
   ```

---

## 4. Installation & Setup

### Option A: Automatic Setup (Recommended)
If you are moving the project to a new PC or setting it up for the first time using the compiled Release:
1. Run the `DreamDentalInstaller.exe` installer file.
2. Follow the installation wizard. It will place the files into your Program Files and create desktop shortcuts for you.
3. At the end of the installation, the **Dream Dental Setup** window will automatically pop up.
4. Enter your Neon Database URL and click **Run Full Setup**.


**What this setup does behind the scenes:**
*   Checks if **Bun** is installed. If not, it automatically downloads and installs it silently using PowerShell.
*   Installs all required dependencies for both the `web` and `mobile` applications natively.
*   Saves your database URL and runs `bun run db:init` to create all database tables.

---

### Option B: Manual Command-Line Setup
If you prefer not to use the `.exe` setup utility:
1. Install Bun manually (or use npm/yarn/pnpm if configured).
2. Go to the web folder and install dependencies:
   ```bash
   cd apps/web
   bun install
   ```
3. Initialize the database schema:
   ```bash
   bun run db:init
   ```

---

## 5. Running and Stopping the Web App

### Using Launchers (Automatic)
*   **Start the App**: Double-click the **DreamDental** shortcut on your desktop.
    *   This will launch the backend development server and automatically open `http://localhost:4000` in your default web browser.
*   **Stop the App**: If you need to forcibly stop it, you can run the `StopDreamDental.exe` utility in the installation folder.
    *   This will securely stop and terminate any background running `bun.exe` servers tied to the project.

### Using Command Line (Manual)
To start the React Router + Hono web application developer server manually:
```bash
cd apps/web
bun run dev
```

---

## 6. Using the App (Daily Operations)

Once the application is running (see above), open `http://localhost:4000` in your browser.
Here are the common workflows you might need:

*   **Making an Appointment**: 
    1. Navigate to the **Appointments** tab from the main sidebar.
    2. Click on the **New Appointment** button (usually in the top right).
    3. Search for or select an existing patient.
    4. Select the Dentist, the desired date and time, and the chair.
    5. Choose the Treatment Type and save. The appointment will now appear on your calendar/schedule.
*   **Managing Patients**:
    1. Navigate to the **Patients** tab.
    2. Click **Add Patient** to create a new profile with their details.
    3. Click on a patient's name to view their full history, dental charts, and treatment plans.
*   **Dental Charting & Treatment Plans**:
    1. Open a patient's profile and go to their **Dental Chart**.
    2. Select specific teeth to record conditions or planned treatments.
    3. Generate a Treatment Plan from the charting interface to give the patient a cost estimate.

---

---

## 8. Firewall Configuration
To allow other devices on your local network (e.g. mobile devices) to access the web app, run this command in an **Administrator PowerShell**:

```powershell
netsh advfirewall firewall add rule name="Vite Port 4000" dir=in action=allow protocol=TCP localport=4000
```

---

## 9. Important Project Files & Structure
Here is where you can find the primary logical files in this codebase:

*   **Database Setup Script**: [init-db.mjs](file:///c:/Users/seifs/Downloads/anything/apps/web/scripts/init-db.mjs) (Populates tables and initializes credentials/db connections).
*   **Database Schema**: [schema.sql](file:///c:/Users/seifs/Downloads/anything/apps/web/db/schema.sql) (Contains all database definitions, tables, and indices).
*   **Backend Environment Configurations**: [web/.env](file:///c:/Users/seifs/Downloads/anything/apps/web/.env) (Stores secret tokens, database credentials, and system endpoints).
*   **Desktop App Launchers**:
    *   [DreamDentalLauncher.cs](file:///c:/Users/seifs/Downloads/anything/apps/launcher/DreamDentalLauncher.cs)
    *   [DreamDentalSetup.cs](file:///c:/Users/seifs/Downloads/anything/apps/launcher/DreamDentalSetup.cs)
    *   [StopDreamDental.cs](file:///c:/Users/seifs/Downloads/anything/apps/launcher/StopDreamDental.cs)
