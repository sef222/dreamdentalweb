# Installation & Setup Guide

This guide explains how to install, configure, and set up the Dream Dental project for your environment.

## Prerequisites
*   **Windows OS** (if using C# launchers/setup utilities).
*   **Bun** or **Node.js** (Bun is heavily used in scripts and the backend).
*   **PostgreSQL Database** (e.g., hosted on Neon).

## Database Configuration

Before starting any application or setup tool, you must configure your database connection string.

1. Locate the environment template file: `apps/web/.env.example`.
2. Copy this file to create your local environment file:
   ```bash
   cp apps/web/.env.example apps/web/.env
   ```
3. Open `apps/web/.env` and update the `DATABASE_URL` with your PostgreSQL connection string.

## Option A: Automatic Setup (Windows Recommended)

If you are setting up the project on a new Windows PC using the compiled Release:

1. Run the `DreamDentalInstaller.exe` installer file.
2. Follow the installation wizard. It places files into Program Files and creates desktop shortcuts.
3. Upon completion, the **Dream Dental Setup** utility will pop up.
4. Enter your Database URL when prompted and click **Run Full Setup**.

**Background Actions of Automatic Setup:**
*   Silently downloads and installs **Bun** via PowerShell if missing.
*   Installs native dependencies for the `web` application.
*   Saves the provided database URL and runs `bun run db:init` to build database tables.

## Option B: Manual Command-Line Setup

If you prefer command-line installation or are not on Windows:

1. Install Bun manually.
2. Navigate to the web folder and install dependencies:
   ```bash
   cd apps/web
   bun install
   ```
3. Initialize the database schema:
   ```bash
   bun run db:init
   ```

## Running the Application

### Using Windows Launchers (Automatic)
*   **Start**: Double-click the **DreamDental** shortcut on your desktop. This launches the backend and opens `http://localhost:4000` in your default browser.
*   **Stop**: Run `StopDreamDental.exe` in the installation folder to securely terminate background `bun.exe` servers.

### Using Command Line (Manual)
To start the React Router + Hono web application developer server manually:
```bash
cd apps/web
bun run dev
```
The application will be accessible at `http://localhost:4000`.

## Firewall Configuration

To allow other devices on your local network (e.g., mobile devices) to access the web app, run this command in an **Administrator PowerShell**:

```powershell
netsh advfirewall firewall add rule name="Vite Port 4000" dir=in action=allow protocol=TCP localport=4000
```
