import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, writeFileSync, unlinkSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { UpdateManager } from './updateManager';
import { pollHealthCheck } from './installer';
import { GET as getHealth } from '../app/api/health/route.js';
import { validateChannelIndex, validateReleaseManifest, ManifestValidationError } from './manifestValidator';

describe('OTA Hardening and Installation Lifecycle', () => {
  const tempDir = path.resolve(process.cwd(), 'temp_test_hardening');
  const tempPackage = path.join(tempDir, 'DreamDental-v1.1.8.zip');
  const configPath = path.resolve(process.cwd(), 'data', 'updater-config.json');
  const resultPath = path.resolve(process.cwd(), 'data', 'updater-result.json');

  beforeEach(() => {
    if (!existsSync(tempDir)) {
      mkdirSync(tempDir, { recursive: true });
    }
    for (const p of [configPath, resultPath]) {
      if (existsSync(p)) {
        try {
          unlinkSync(p);
        } catch {}
      }
    }
    const manager = UpdateManager.getInstance();
    manager.resetForTests('1.1.6');
  });

  afterEach(() => {
    if (existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
    for (const p of [configPath, resultPath]) {
      if (existsSync(p)) {
        try {
          unlinkSync(p);
        } catch {}
      }
    }
    vi.restoreAllMocks();
  });

  describe('Manifest Domain Restrictions', () => {
    it('rejects manifest URLs from unauthorized domains', () => {
      expect(() =>
        validateChannelIndex({
          version: '1.4.0',
          manifestUrl: 'https://evil-untrusted-server.com/stable/1.4.0.json',
        })
      ).toThrowError(ManifestValidationError);
    });

    it('rejects download URLs from unauthorized domains', () => {
      const untrustedManifest = {
        version: '1.4.0',
        channel: 'stable',
        mandatory: false,
        releaseDate: '2026-09-23',
        downloadUrl: 'https://malicious-downloads.org/DreamDental.zip',
        sha256: 'a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef',
        size: 10000000,
        releaseNotes: { new: ['Notes'] },
      };

      expect(() => validateReleaseManifest(untrustedManifest)).toThrowError(
        ManifestValidationError
      );
    });
  });

  describe('Channel Switching & Cache Invalidation', () => {
    it('invalidates cached update results and resets state machine upon channel switch', () => {
      const manager = UpdateManager.getInstance();

      // Switch to stable
      manager.setChannel('stable');
      let status = manager.getStatus();
      expect(status.channel).toBe('stable');
      expect(status.lastChecked).toBeNull();
      expect(status.availableUpdate).toBeNull();

      // Switch to beta
      manager.setChannel('beta');
      status = manager.getStatus();
      expect(status.channel).toBe('beta');
      expect(status.lastChecked).toBeNull();
      expect(status.availableUpdate).toBeNull();

      // Clean up back to stable
      manager.setChannel('stable');
    });
  });

  describe('Health Check Endpoint & Version Verification', () => {
    it('/api/health returns status ok, CURRENT_VERSION, and pid', async () => {
      const res = await getHealth();
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.status).toBe('ok');
      expect(typeof data.version).toBe('string');
      expect(data.version.length).toBeGreaterThan(0);
      expect(typeof data.pid).toBe('number');
    });

    it('pollHealthCheck passes when expected version matches running version', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'ok', version: '1.1.8', pid: 4321 }), {
          status: 200,
        })
      );

      const res = await pollHealthCheck('http://127.0.0.1:4000/api/health', {
        expectedVersion: '1.1.8',
        timeoutMs: 2000,
        intervalMs: 100,
      });

      expect(res.healthy).toBe(true);
      expect(res.detectedVersion).toBe('1.1.8');
      expect(res.logs).toContain('Expected: 1.1.8');
      expect(res.logs).toContain('Detected running version: 1.1.8');
      expect(res.logs).toContain('Health check: PASS');
    });

    it('pollHealthCheck fails with bounded timeout when wrong version or missing version is reported', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'ok', version: '1.1.6' }), {
          status: 200,
        })
      );

      const res = await pollHealthCheck('http://127.0.0.1:4000/api/health', {
        expectedVersion: '1.1.8',
        timeoutMs: 300,
        intervalMs: 100,
      });

      expect(res.healthy).toBe(false);
      expect(res.detectedVersion).toBe('1.1.6');
      expect(res.logs).toContain('Health check: FAILED');
      expect(res.logs).toContain('Expected version: 1.1.8');
      expect(res.logs).toContain('Detected version: 1.1.6');
    });

    it('verifyInstallationHealth transitions to failed (retryable) on health-check timeout and logs expected vs detected version', async () => {
      writeFileSync(tempPackage, 'VALID_ZIP_CONTENT_118', 'utf8');
      writeFileSync(
        configPath,
        JSON.stringify({
          channel: 'stable',
          skippedVersion: null,
          lastChecked: Date.now(),
          stagedUpdate: {
            version: '1.1.8',
            packagePath: tempPackage,
            sha256: 'f4d16991b807',
            releaseDate: '2026-09-24',
            mandatory: false,
            stagedAt: Date.now(),
            installOnRestart: false,
          },
        }),
        'utf8'
      );

      const manager = UpdateManager.getInstance();
      manager.resetForTests('1.1.6');
      expect(manager.getStatus().state).toBe('staged');

      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'ok', version: '1.1.6' }), {
          status: 200,
        })
      );

      const report = await manager.verifyInstallationHealth('1.1.8', {
        timeoutMs: 250,
        intervalMs: 80,
        packagePath: tempPackage,
      });

      expect(report.outcome).toBe('FAILED_HEALTH_CHECK');
      const status = manager.getStatus();
      expect(status.state).toBe('failed');
      expect(status.errorDetails?.updaterOutcome).toBe('FAILED_HEALTH_CHECK');
      expect(status.errorDetails?.expected).toBe('1.1.8');
      expect(status.errorDetails?.received).toBe('1.1.6');
      // Staged package is preserved so user can retry without re-downloading
      expect(status.stagedUpdate?.packagePath).toBe(tempPackage);

      const logMessages = (status.logs || []).map((l) => l.message);
      expect(logMessages).toContain('Health check: FAILED');
      expect(logMessages).toContain('Expected version: 1.1.8');
      expect(logMessages).toContain('Detected version: 1.1.6');
    });
  });

  describe('Updater Handoff, Interrupted Installation, Result Reporting & Startup Reconciliation', () => {
    it('rejects applyUpdate if state is idle without a staged package', () => {
      const manager = UpdateManager.getInstance();
      expect(() => manager.applyUpdate()).toThrow(
        /Cannot apply update from state.*Package must be downloaded and verified first/
      );
    });

    it('detects TARGET_ALREADY_INSTALLED when applyUpdate is called and installed version matches target', () => {
      writeFileSync(tempPackage, 'VALID_ZIP_CONTENT_118', 'utf8');
      writeFileSync(
        configPath,
        JSON.stringify({
          channel: 'stable',
          skippedVersion: null,
          lastChecked: Date.now(),
          stagedUpdate: {
            version: '1.1.8',
            packagePath: tempPackage,
            sha256: 'f4d16991b807',
            releaseDate: '2026-09-24',
            mandatory: false,
            stagedAt: Date.now(),
            installOnRestart: false,
          },
        }),
        'utf8'
      );

      const manager = UpdateManager.getInstance();
      manager.resetForTests('1.1.6');
      expect(manager.getStatus().state).toBe('staged');

      // Simulate version already being 1.1.8 when applyUpdate is invoked
      manager.setCurrentVersionForTests('1.1.8');
      const result = manager.applyUpdate({ noExit: true });
      expect(result.success).toBe(true);
      expect(result.outcome).toBe('TARGET_ALREADY_INSTALLED');
      expect(manager.getStatus().state).toBe('completed');
      expect(manager.getStatus().stagedUpdate).toBeNull();
    });

    it('handles interrupted installation on startup by recovering to retryable failed state with FAILED_INSTALL', () => {
      writeFileSync(tempPackage, 'VALID_ZIP_CONTENT_118', 'utf8');
      writeFileSync(
        configPath,
        JSON.stringify({
          channel: 'stable',
          skippedVersion: null,
          lastChecked: Date.now(),
          persistedState: 'restarting',
          stagedUpdate: {
            version: '1.1.8',
            packagePath: tempPackage,
            sha256: 'f4d16991b807',
            releaseDate: '2026-09-24',
            mandatory: false,
            stagedAt: Date.now() - 10000,
            installOnRestart: false,
          },
          pendingInstall: {
            version: '1.1.8',
            previousVersion: '1.1.6',
            packagePath: tempPackage,
            updaterPid: 999999, // Dead PID
            parentPid: 888888,
            startedAt: Date.now() - 10000,
            state: 'restarting',
          },
        }),
        'utf8'
      );

      const manager = UpdateManager.getInstance();
      manager.setProcessRunningCheckerForTests(() => false);
      manager.reconcileState('1.1.6');

      const status = manager.getStatus();
      // Must NOT stay stuck in 'restarting' or 'installing'
      expect(status.state).toBe('failed');
      expect(status.pendingInstall).toBeNull();
      expect(status.lastInstallResult?.outcome).toBe('FAILED_INSTALL');
      expect(status.errorDetails?.updaterOutcome).toBe('FAILED_INSTALL');
      // Preserves stagedUpdate so user can retry immediately without re-downloading
      expect(status.stagedUpdate?.version).toBe('1.1.8');
      expect(status.stagedUpdate?.packagePath).toBe(tempPackage);
    });

    it('reconciles successful installation on startup when updater-result.json or currentVersion is 1.1.8', () => {
      writeFileSync(tempPackage, 'VALID_ZIP_CONTENT_118', 'utf8');
      writeFileSync(
        configPath,
        JSON.stringify({
          channel: 'stable',
          skippedVersion: '1.1.7',
          lastChecked: Date.now(),
          persistedState: 'restarting',
          stagedUpdate: {
            version: '1.1.8',
            packagePath: tempPackage,
            sha256: 'f4d16991b807',
            releaseDate: '2026-09-24',
            mandatory: false,
            stagedAt: Date.now() - 5000,
            installOnRestart: false,
          },
          pendingInstall: {
            version: '1.1.8',
            previousVersion: '1.1.6',
            packagePath: tempPackage,
            updaterPid: 54321,
            parentPid: 12345,
            startedAt: Date.now() - 5000,
            state: 'restarting',
          },
        }),
        'utf8'
      );

      writeFileSync(
        resultPath,
        JSON.stringify({
          outcome: 'SUCCESS',
          currentInstalledVersion: '1.1.6',
          targetVersion: '1.1.8',
          packagePath: tempPackage,
          updaterPath: 'C:\\DreamDental\\DreamDentalUpdater.exe',
          parentPid: 12345,
          updaterPid: 54321,
          startedAt: new Date(Date.now() - 5000).toISOString(),
          completedAt: new Date().toISOString(),
          replacementResult: 'SUCCESS (15 files replaced)',
          launchedAppPid: 67890,
          detectedVersion: '1.1.8',
          healthCheckResult: 'PASS',
          rolledBack: false,
        }),
        'utf8'
      );

      const manager = UpdateManager.getInstance();
      manager.reconcileState('1.1.8');

      const status = manager.getStatus();
      expect(status.state).toBe('completed');
      expect(status.currentVersion).toBe('1.1.8');
      expect(status.stagedUpdate).toBeNull();
      expect(status.pendingInstall).toBeNull();
      expect(status.skippedVersion).toBeNull();
      expect(existsSync(tempPackage)).toBe(false);
      expect(existsSync(resultPath)).toBe(false);

      const logMessages = (status.logs || []).map((l) => l.message);
      expect(logMessages).toContain('Expected: 1.1.8');
      expect(logMessages).toContain('Detected running version: 1.1.8');
      expect(logMessages).toContain('Health check: PASS');
    });

    it('supports failed installation recovery and direct retry via applyUpdate without manual cleanup', () => {
      writeFileSync(tempPackage, 'VALID_ZIP_CONTENT_118', 'utf8');
      const mockUpdaterExe = path.join(tempDir, 'DreamDentalUpdater.exe');
      // Use a benign system executable (node/cmd) to simulate updater spawn in test
      writeFileSync(mockUpdaterExe, 'MOCK_UPDATER_BINARY', 'utf8');

      writeFileSync(
        configPath,
        JSON.stringify({
          channel: 'stable',
          skippedVersion: null,
          lastChecked: Date.now(),
          stagedUpdate: {
            version: '1.1.8',
            packagePath: tempPackage,
            sha256: 'f4d16991b807',
            releaseDate: '2026-09-24',
            mandatory: false,
            stagedAt: Date.now(),
            installOnRestart: false,
          },
        }),
        'utf8'
      );

      const manager = UpdateManager.getInstance();
      manager.resetForTests('1.1.6');

      // 1. Simulate first installation failing and rolling back
      manager.handleUpdaterResult({
        outcome: 'ROLLED_BACK',
        currentInstalledVersion: '1.1.6',
        targetVersion: '1.1.8',
        packagePath: tempPackage,
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        replacementResult: 'ROLLED_BACK',
        detectedVersion: '1.1.6',
        healthCheckResult: 'FAILED',
        error: 'Locked file during first attempt',
        rolledBack: true,
      });

      expect(manager.getStatus().state).toBe('failed');
      expect(manager.getStatus().stagedUpdate?.packagePath).toBe(tempPackage);

      // 2. Retry installation directly from 'failed' state using node.exe as mock updater executable
      const retryResult = manager.applyUpdate({
        noExit: true,
        updaterPathOverride: process.execPath,
        targetDirOverride: tempDir,
      });

      expect(retryResult.success).toBe(true);
      expect(manager.getStatus().state).toBe('installing');
      expect(manager.getStatus().pendingInstall?.version).toBe('1.1.8');
      expect(manager.getStatus().pendingInstall?.updaterPid).toBeGreaterThan(0);
    });

    it('reconciles persisted stale transient states (downloading, verifying, health_check) after application restart', () => {
      for (const staleState of ['downloading', 'verifying', 'installing', 'restarting', 'health_check'] as const) {
        writeFileSync(
          configPath,
          JSON.stringify({
            channel: 'stable',
            skippedVersion: null,
            lastChecked: Date.now(),
            persistedState: staleState,
            stagedUpdate: null,
            pendingInstall: null,
          }),
          'utf8'
        );

        const manager = UpdateManager.getInstance();
        manager.resetForTests('1.1.6');
        expect(manager.getStatus().state).toBe('idle');
      }
    });

    it(
      'executes real DreamDentalUpdater.exe binary (including self-overwrite of running DreamDentalUpdater.exe) and reconciles updater-result.json',
      () => {
        const realUpdaterExe = path.resolve(process.cwd(), '..', 'DreamDentalUpdater.exe');
        if (!existsSync(realUpdaterExe)) {
          return;
        }

        const installTargetDir = path.join(tempDir, 'live_app');
        const installBackupDir = path.join(tempDir, 'live_backup');
        const zipPayloadDir = path.join(tempDir, 'zip_payload');
        const zipFilePath = path.join(tempDir, 'DreamDental-v1.1.8-real.zip');
        const otaLogPath = path.join(tempDir, 'ota_updater.log');

        mkdirSync(installTargetDir, { recursive: true });
        mkdirSync(zipPayloadDir, { recursive: true });

        // Copy the real DreamDentalUpdater.exe into installTargetDir so it runs IN-PLACE from installTargetDir!
        const inPlaceUpdaterExe = path.join(installTargetDir, 'DreamDentalUpdater.exe');
        const { cpSync, readFileSync } = require('node:fs');
        const childProc = require('node:child_process');
        cpSync(realUpdaterExe, inPlaceUpdaterExe, { force: true });
        writeFileSync(path.join(installTargetDir, 'version.txt'), '1.1.6', 'utf8');

        // Put a new DreamDentalUpdater.exe AND updated version.txt inside the ZIP archive
        // so the running inPlaceUpdaterExe must replace ITS OWN executable on Windows!
        writeFileSync(path.join(zipPayloadDir, 'DreamDentalUpdater.exe'), 'NEW_UPDATER_BINARY_118', 'utf8');
        writeFileSync(path.join(zipPayloadDir, 'version.txt'), '1.1.8', 'utf8');

        childProc.execFileSync('powershell.exe', [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${zipPayloadDir}', '${zipFilePath}')`,
        ]);

        childProc.execFileSync(
          inPlaceUpdaterExe,
          [
            '--package',
            zipFilePath,
            '--target-dir',
            installTargetDir,
            '--backup-dir',
            installBackupDir,
            '--expected-version',
            '1.1.8',
            '--current-version',
            '1.1.6',
            '--health-url',
            'http://127.0.0.1:49999/api/health',
            '--result-file',
            resultPath,
            '--ota-log-file',
            otaLogPath,
            '--no-launch',
            '--silent',
          ],
          { timeout: 25000 }
        );

        // 1. Verify version.txt and DreamDentalUpdater.exe in installTargetDir were replaced with 1.1.8 content!
        expect(readFileSync(path.join(installTargetDir, 'version.txt'), 'utf8')).toBe('1.1.8');
        expect(readFileSync(path.join(installTargetDir, 'DreamDentalUpdater.exe'), 'utf8')).toBe('NEW_UPDATER_BINARY_118');

        // 2. Verify updater-result.json was deterministically written with SUCCESS
        expect(existsSync(resultPath)).toBe(true);
        const parsedResult = JSON.parse(readFileSync(resultPath, 'utf8'));
        expect(parsedResult.outcome).toBe('SUCCESS');
        expect(parsedResult.targetVersion).toBe('1.1.8');
        expect(parsedResult.currentInstalledVersion).toBe('1.1.6');

        // 3. Verify UpdateManager reconciles updater-result.json into completed state
        const manager = UpdateManager.getInstance();
        manager.reconcileState('1.1.8');
        expect(manager.getStatus().state).toBe('completed');
        expect(manager.getStatus().currentVersion).toBe('1.1.8');
        expect(manager.getStatus().lastInstallResult?.outcome).toBe('SUCCESS');
      },
      30000
    );
  });
});

