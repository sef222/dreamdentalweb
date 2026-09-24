# DreamDental Release Manager

DreamDental Release Manager is a standalone internal Windows desktop application built in C# / .NET 10. It is located in `tools/ReleaseManager/` and compiles to `DreamDentalReleaseManager.exe`.

This tool is designed strictly for developers and release maintainers. It is NOT bundled into the clinic-facing DreamDental installer.

Its purpose is to automate and safeguard the **local preparation** phase of the DreamDental Over-The-Air (OTA) release pipeline while preserving the developer's manual GitHub release publishing workflow.

---

## 1. Locked OTA Release Workflow

The DreamDental OTA update system uses a hybrid model:
1. **Local Preparation (Automated by Release Manager)**:
   - Environment preflight checks
   - Automated unit tests (`bun run test`) and TypeScript typecheck (`bun run typecheck`)
   - Production web application build (`bun run build`)
   - Native C# launchers compilation (`dotnet publish win-x64`)
   - Clean staging directory creation
   - Protected clinic data isolation and security audit
   - Inno Setup unneeded file exclusions
   - Streaming SHA-256 calculation
   - Version manifest (`<version>.json`) and channel index (`latest.json`) generation
   - Comprehensive release summary report (`release-summary.txt`)

2. **Public Publication (Manual by Developer)**:
   - Developer opens the public OTA repository: `https://github.com/sef222/dreamdental-releases-ota`
   - Creates a new release tagged `vX.Y.Z` targeting `main`
   - Uploads `DreamDental-vX.Y.Z.zip` as the binary release asset
   - Copies generated `<version>.json` and updates `latest.json` in the OTA repository clone
   - Commits and pushes the manifest changes to GitHub

---

## 2. Solution Architecture

The solution `tools/ReleaseManager/DreamDentalReleaseManager.slnx` contains three projects:

```
tools/ReleaseManager/
├── DreamDentalReleaseManager.slnx
├── DreamDental.ReleaseCore/           # Core domain logic & services (.NET 10)
│   ├── Models/
│   │   ├── AppSettings.cs            # Persistent application settings
│   │   ├── CommandResult.cs          # Process execution result
│   │   ├── PreflightResult.cs        # Environment audit checklist
│   │   ├── ReleaseChannel.cs         # Stable and Beta channels
│   │   ├── ReleaseManifest.cs        # Version and channel index models
│   │   ├── ReleaseNotes.cs           # Categorized changelog entries
│   │   ├── ReleaseSummary.cs         # Audit summary and report generator
│   │   └── ReleaseType.cs            # Optional or Mandatory update
│   └── Services/
│       ├── HashCalculator.cs         # Streaming SHA-256 computation
│       ├── ManifestGenerator.cs      # Manifest authoring & schema validation
│       ├── PackagerService.cs        # Whitelist copy, blacklist audit & zip
│       ├── PreflightChecker.cs       # Tooling, Git, SemVer & disk checks
│       ├── ProcessRunner.cs          # Asynchronous CLI runner with streaming logs
│       ├── ProjectDetector.cs        # Repository discovery and git status
│       ├── SemVersion.cs             # SemVer 2.0 parser & increment logic
│       ├── SettingsService.cs        # Config persistence (%APPDATA%)
│       └── WorkspaceManager.cs       # Staging layout (dist/releases/<channel>/<version>)
├── DreamDental.ReleaseManager/        # Windows Forms GUI (.NET 10 Windows)
│   ├── MainForm.cs                   # Shell with left navigation rail & top bar
│   ├── Program.cs                    # High-DPI entry point
│   ├── UITheme.cs                    # Slate/teal design system and components
│   └── Views/
│       ├── OverviewControl.cs        # Project info, Git status, environment audit
│       ├── BuildReleaseControl.cs    # Versioning, changelog, build & terminal logs
│       ├── ManifestControl.cs        # Manifest viewer and schema validator
│       ├── ReleaseGuideControl.cs    # Step-by-step manual guide & copy helpers
│       ├── ChecklistSummaryControl.cs# Automated gates and manual verification
│       └── SettingsControl.cs        # Paths, default channels, safety preferences
└── DreamDental.ReleaseCore.Tests/     # Automated xUnit test suite
    ├── HashCalculatorTests.cs
    ├── ManifestGeneratorTests.cs
    ├── PackagerSecurityTests.cs
    ├── PreflightCheckerTests.cs
    ├── ProjectDetectorTests.cs
    ├── SemVersionTests.cs
    ├── SettingsServiceTests.cs
    └── WorkspaceManagerTests.cs
```

---

## 3. Security & Data Protection Invariants

The Release Manager strictly enforces clinic data isolation:

1. **Dual-Layer Packaging Protection**:
   - **Layer 1 (Whitelist Copying)**: Only approved native executables and production web files are copied from `apps/` and `apps/web/`.
   - **Layer 2 (Recursive Blacklist Scan)**: Every staged file is evaluated against forbidden patterns before compression. Packaging is immediately aborted with a `SecurityViolationException` if any match is found:
     - `database.json`
     - `dreamdentaldata/`
     - `.env`
     - `license.txt`, `license_cache.json`
     - `patients/`, `xrays/`
     - `.git/`, `node_modules/`
     - `*.pdb`, `*.bak`, `*.log`, `*.tmp`, `updater.log`
     - `thumbs.db`, `.ds_store`, `.vitest`

2. **Inno Setup Unneeded Files Exclusion**:
   - `apps/dreamdental launcher.iss` excludes `*.pdb`, `*.bak`, `*.log`, `*.tmp`, `Thumbs.db`, `.DS_Store`, and `.vite*`.
   - `[InstallDelete]` and `CurStepChanged` in `[Code]` automatically purge debug symbols, backup files, and temporary update directories during installation.

3. **Zero-Emoji Policy**:
   - Strictly zero emoji characters in UI, code, notifications, error dialogs, logs, summaries, or documentation.
   - Standard badges used: `[PASS]`, `[FAIL]`, `[WARN]`, `[INFO]`, `[AUTO]`, `[MANUAL]`.

---

## 4. How to Run and Use Release Manager

### Launching the Application

**Option 1: Double-click or run `run.bat`**

From repository root or Windows Explorer:
```cmd
run.bat
```
Or from `tools/ReleaseManager/`:
```cmd
tools\ReleaseManager\run.bat
```

**Option 2: From PowerShell using dotnet CLI**

```powershell
dotnet run --project tools/ReleaseManager/DreamDental.ReleaseManager/DreamDental.ReleaseManager.csproj
```

**Option 3: Direct binary execution**

```powershell
.\tools\ReleaseManager\bin\DreamDentalReleaseManager.exe
```

### Preparing a Release

1. **Overview Tab**:
   - Verify that Bun, Node.js, .NET SDK, and Git CLI show `[PASS]`.
   - Verify that your working tree is clean.

2. **Build Release Tab**:
   - Select your target SemVer (the tool suggests `+Patch` based on `version.ts`).
   - Select the release channel (`Stable` or `Beta`).
   - Select update type (`Optional` or `Mandatory`).
   - Enter categorized release notes (New Features, Improvements, Bug Fixes, Security).
   - Click **Run Preflight** to test environment readiness.
   - Click **Run Tests** to verify Vitest and TypeScript.
   - Click **Build Release** to execute the pipeline.

3. **Manifest Viewer Tab**:
   - Inspect the generated `<version>.json` and `latest.json`.
   - Click **Validate Schema** to guarantee compliance with the DreamDental OTA contract.
   - Use **Copy JSON** to copy manifest content to your clipboard.

4. **Release Guide Tab**:
   - Follow the 13 locked steps.
   - Use the **Copy** helper buttons for Version Tag (`vX.Y.Z`), Release Title, Asset Filename, and SHA-256.
   - Click **Open GitHub Releases** to draft the release.
   - Copy and run the generated Git commands to publish manifests to your local clone of `dreamdental-releases-ota`.

5. **Checklist & Summary Tab**:
   - Verify that all automated quality gates display `[PASS]`.
   - Review and check off the manual verification checkboxes.
   - Copy or save the `release-summary.txt` report for your internal release records.

---

## 5. Running Automated Tests

All domain logic, security checks, and manifest authoring routines are covered by xUnit tests:

```powershell
dotnet test tools/ReleaseManager/DreamDentalReleaseManager.slnx
```

Current test status: **33 passed, 0 failed, 0 skipped**.
