# DreamDental OTA Testing & Verification Guide

This document details the test strategy, automated test matrix, execution commands, and validation steps for the DreamDental OTA update system.

---

## 1. Test Architecture Overview

The OTA test suite spans five distinct layers:
1. Core SemVer & Parsing: Semantic versioning, pre-release ordering, and minimum-version enforcement.
2. Manifest Integrity & Security: Strict validation of channel indices, HTTPS download URLs, SHA-256 strings, and malformed structures.
3. Update State Machine: Guarded transitions across all 15 states, skip transitions, rollback transitions, and invalid transition handling.
4. Process Lifecycle & Job Object Breakaway: Native Win32 C# test proving that `DreamDentalUpdater.exe` survives `DreamDental.exe` shutdown.
5. Invariant Protected Data & Rollback: Filesystem simulations ensuring patient files (`DreamDentalData/`), radiographs, database configs, and licenses are never overwritten or deleted during update or rollback.

---

## 2. Test Matrix & Automated Coverage

| Test Category | Target File | Behaviors Covered |
|---|---|---|
| **Semantic Versioning** | `src/updater/semver.test.ts` | Major/minor/patch parsing, identical version equality, newer version detection, older version detection, pre-release/beta ordering, minimum version checks |
| **Manifest Validation** | `src/updater/manifestValidator.test.ts` | Valid manifest acceptance, non-HTTPS URL rejection, invalid channel rejection, malformed SHA-256 rejection, invalid size rejection, channel index validation |
| **State Machine** | `src/updater/updateStateMachine.test.ts` | Initial state, happy-path sequence (15 states), skip flow, rollback flow, illegal transition rejection (`InvalidStateTransitionError`), event listener notifications |
| **SHA-256 Verifier** | `src/updater/verifier.test.ts` | Streaming hash calculation, matching hash acceptance, case-insensitivity, corrupted hash rejection (`HashVerificationError`) |
| **Protected Data Invariants** | `src/updater/installer.test.ts` | Detection of all protected data patterns (`DreamDentalData`, `Patients`, `xrays`, `database.json`, `.env`, `license.txt`), directory traversal rejection (`..`), backup generation skipping protected data, rollback restore without overwriting protected files |
| **Channels & Skip Logic** | `src/updater/channelsAndSkip.test.ts` | Channel switching (`stable` vs `beta`), optional update skipping, mandatory update skip blocking, minimum version skip blocking |
| **UI Components** | `src/components/UpdateModal.test.jsx` | Dialog rendering, version badges, changelog display, `onUpdate` trigger, `onSkip` trigger, mandatory badge display, download progress bar |
| **Win32 Job Object Breakaway** | `test/test-job-breakaway.mjs` | Spawns child in Job Object (`KillOnJobClose`), spawns updater in breakaway mode, terminates launcher; proves child is killed while updater survives |

---

## 3. Test Execution Commands

### 3.1 Run Complete Vitest Suite
```bash
cd apps/web
bun run test
```
Expected output: 10 test files passed (70 tests).

### 3.2 Run Win32 Job Object Breakaway Verification
```bash
cd apps/web
node test/test-job-breakaway.mjs
```
Expected output:
```text
[BreakawayTest] Starting C# Native Win32 Job Object Breakaway test...
[BreakawayTest] Spawned Child A (PID ...), assigned to Job: True
[BreakawayTest] Spawned Child B (DreamDentalUpdater PID ...)
[BreakawayTest] Closing Job Handle (triggering JobObjectLimitKillOnJobClose)...
[BreakawayTest] PASS: Child A was terminated by Job Object on close.
[BreakawayTest] Waiting for Child B to finish writing verification token...
[BreakawayTest] Token read successfully: BREAKAWAY_SUCCESS_PID_...
[BreakawayTest] PASS: DreamDentalUpdater successfully broke away, survived launcher termination, and finished!
```

### 3.3 Verify Zero Emojis Across Entire Codebase
```bash
cd apps/web
node -e "
const fs = require('fs');
const emojiRegex = /[\u{1F300}-\u{1F5FF}\u{1F900}-\u{1F9FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F191}-\u{1F251}\u{1F004}\u{1F0CF}\u{1F170}-\u{1F171}\u{1F17E}-\u{1F17F}\u{1F18E}\u{3030}\u{2B50}\u{2B55}\u{2934}-\u{2935}\u{2B05}-\u{2B07}\u{2B1B}-\u{2B1C}\u{3297}\u{3299}\u{303D}\u{00A9}\u{00AE}\u{2122}\u{23F3}\u{24C2}\u{23E9}-\u{23EF}\u{25B6}\u{23F8}-\u{23FA}]+/gu;

const files = [
  'src/components/UpdateModal.jsx',
  'src/components/UpdateModal.test.jsx',
  'src/hooks/useUpdateStatus.js',
  'src/app/settings/page.jsx',
  'src/components/AppLayout.jsx',
  'src/config/version.ts',
  'src/updater/semver.ts',
  'src/updater/semver.test.ts',
  'src/updater/manifestValidator.ts',
  'src/updater/manifestValidator.test.ts',
  'src/updater/updateStateMachine.ts',
  'src/updater/updateStateMachine.test.ts',
  'src/updater/verifier.ts',
  'src/updater/verifier.test.ts',
  'src/updater/installer.ts',
  'src/updater/installer.test.ts',
  'src/updater/updateManager.ts',
  'src/updater/channelsAndSkip.test.ts',
  '../../docs/OTA_ARCHITECTURE.md',
  '../../docs/OTA_RELEASES.md',
  '../../docs/OTA_TESTING.md'
];

let found = false;
for (const f of files) {
  if (fs.existsSync(f)) {
    const content = fs.readFileSync(f, 'utf8');
    const matches = content.match(emojiRegex);
    if (matches && matches.length > 0) {
      console.error('EMOJI FOUND in ' + f + ': ' + matches.join(', '));
      found = true;
    }
  }
}
if (!found) console.log('PASS: Exactly 0 emojis found across all OTA files and documentation.');
"
```

### 3.4 Run Production Build Verification
```bash
cd apps/web
bun run build
```
Confirms all server and client routes, Hono server, and update endpoints compile into `build/server` and `build/client`.

### 3.5 Run C# Windows Executable Compilation
```bash
dotnet publish apps/launcher/DreamDental.csproj -c Release -r win-x64 --self-contained true -o apps
dotnet publish apps/launcher/DreamDentalUpdater.csproj -c Release -r win-x64 --self-contained true -o apps
```
Confirms both executables build with 0 errors.

---

## 4. End-to-End Simulation Testing

### Simulating a Clean Update
1. Create a mock release package using `node scripts/package-release.mjs 1.4.0 --channel stable`.
2. Inspect `dist/releases/stable/1.4.0/` for the generated ZIP and manifest.
3. Run `apps/DreamDentalUpdater.exe`:
   ```powershell
   .\apps\DreamDentalUpdater.exe --package dist\releases\stable\1.4.0\DreamDental-v1.4.0.zip --silent
   ```
4. Verify `updater.log` records process shutdown, backup, extraction (with protected data preserved), startup, and health check.

### Simulating an Automatic Rollback
1. Supply a corrupted or unstartable package to `DreamDentalUpdater.exe`.
2. Observe `updater.log` reporting health check failure.
3. Verify that `DreamDentalUpdater.exe` restores the previous files from `DreamDentalBackup/` and exits with code 2.
4. Verify protected patient records and database settings remain unaltered.
