import {
  existsSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
  statSync,
  mkdirSync,
  unlinkSync,
  renameSync,
  cpSync,
} from 'node:fs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {
  CURRENT_VERSION,
  DEFAULT_UPDATE_CHANNEL,
  getInstalledVersion,
  OTA_BASE_RAW_URL,
  OTA_REPO_NAME,
  OTA_REPO_OWNER,
} from '../config/version';
import { cleanDownloadFiles, downloadPackage } from './downloader';
import { pollHealthCheck } from './installer';
import { validateChannelIndex, validateReleaseManifest } from './manifestValidator';
import { isNewerVersion, isVersionBelowMinimum } from './semver';
import type {
  ChannelIndex,
  DownloadProgress,
  PendingInstallInfo,
  ReleaseManifest,
  StagedUpdateInfo,
  UpdateChannel,
  UpdateErrorDetails,
  UpdateLogEntry,
  UpdaterConfig,
  UpdaterOutcome,
  UpdaterResultReport,
  UpdateState,
  UpdateStatus,
} from './types';
import { UpdateStateMachine } from './updateStateMachine';
import { HashVerificationError, verifyFileSha256 } from './verifier';

const CONFIG_PATH = path.resolve(process.cwd(), 'data', 'updater-config.json');
const RESULT_FILE_PATH = path.resolve(process.cwd(), 'data', 'updater-result.json');
const TEMP_DOWNLOAD_DIR = path.resolve(process.cwd(), 'data', 'updates', 'temp');
const STAGED_DIR = path.resolve(process.cwd(), 'data', 'updates', 'staged');
const LOGS_DIR = path.resolve(process.cwd(), 'data', 'updates', 'logs');
const LOG_FILE_PATH = path.resolve(LOGS_DIR, 'updater.log');
const ROTATED_LOG_FILE_PATH = path.resolve(LOGS_DIR, 'updater.1.log');
const MAX_LOG_BYTES = 2 * 1024 * 1024; // 2 MB rotation threshold
const MAX_MEMORY_LOGS = 200;
const THROTTLE_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const CHECK_TIMEOUT_MS = 15000; // 15 seconds
const MAX_UPDATER_RUN_MS = 120000; // 2 minutes max before pending install is deemed interrupted

const TRANSIENT_STATES = new Set<UpdateState>([
  'checking',
  'downloading',
  'downloaded',
  'verifying',
  'verified',
  'preparing',
  'backing_up',
  'installing',
  'restarting',
  'health_check',
  'health_checking',
  'rollback_required',
  'rolling_back',
]);

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(0)} KB`;
}

function formatTimeHHMMSS(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export class UpdateManager {
  private static instance: UpdateManager;
  private stateMachine: UpdateStateMachine;
  private config: UpdaterConfig;
  private currentVersion: string = getInstalledVersion();
  private availableUpdate: ReleaseManifest | null = null;
  private progress: DownloadProgress = { bytesDownloaded: 0, totalBytes: 0, percentage: 0 };
  private error: string | null = null;
  private errorDetails: UpdateErrorDetails | null = null;
  private downloadedPackagePath: string | null = null;
  private abortController: AbortController | null = null;
  private operationId: string | null = null;
  private stageMessage: string = 'Idle';
  private mode: 'background' | 'immediate' = 'background';
  private logs: UpdateLogEntry[] = [];
  private notificationVisible: boolean = false;
  private spawnGeneration: number = 0;
  private hasVersionOverrideForTests: boolean = false;
  private lastRuntimeCheckAt: number | null = null;
  private processRunningChecker: (pid: number) => boolean = UpdateManager.defaultIsProcessRunning;

  private constructor() {
    this.stateMachine = new UpdateStateMachine('idle');
    this.currentVersion = getInstalledVersion();
    this.config = this.loadConfig();
    this.reconcileState();
  }

  public static getInstance(): UpdateManager {
    if (!UpdateManager.instance) {
      UpdateManager.instance = new UpdateManager();
    }
    return UpdateManager.instance;
  }

  private static defaultIsProcessRunning(pid: number): boolean {
    if (!pid || pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  }

  private refreshInstalledVersion(): void {
    if (this.hasVersionOverrideForTests || process.env.VITEST) {
      return;
    }
    const latestInstalled = getInstalledVersion();
    if (latestInstalled && latestInstalled !== this.currentVersion) {
      this.currentVersion = latestInstalled;
    }
  }

  public setProcessRunningCheckerForTests(checker: (pid: number) => boolean): void {
    this.processRunningChecker = checker;
  }

  public setCurrentVersionForTests(version: string): void {
    this.hasVersionOverrideForTests = true;
    this.currentVersion = version;
  }

  public resetForTests(version: string = CURRENT_VERSION): void {
    this.spawnGeneration++;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.hasVersionOverrideForTests = true;
    this.lastRuntimeCheckAt = null;
    this.currentVersion = version;
    this.processRunningChecker = UpdateManager.defaultIsProcessRunning;
    this.availableUpdate = null;
    this.progress = { bytesDownloaded: 0, totalBytes: 0, percentage: 0 };
    this.error = null;
    this.errorDetails = null;
    this.downloadedPackagePath = null;
    this.operationId = null;
    this.stageMessage = 'Idle';
    this.mode = 'background';
    this.logs = [];
    this.notificationVisible = false;
    this.stateMachine.reset('idle');
    this.config = this.loadConfig();
    this.reconcileState(version);
  }

  private isPackageFileValid(packagePath: string | undefined | null): boolean {
    if (!packagePath || !existsSync(packagePath)) return false;
    try {
      const stat = statSync(packagePath);
      return stat.isFile() && stat.size > 0;
    } catch {
      return false;
    }
  }

  /**
   * Reconciles persisted OTA configuration and state against current runtime reality.
   * Ensures crash/restart safety and prevents stale skipped/installing/staged states from getting stuck.
   */
  public reconcileState(currentVersionOverride?: string): void {
    if (currentVersionOverride) {
      this.hasVersionOverrideForTests = true;
      this.currentVersion = currentVersionOverride;
    } else {
      this.refreshInstalledVersion();
    }

    this.config = this.loadConfig();
    let configDirty = false;

    // 1. Check if the external updater wrote a deterministic result file (updater-result.json)
    if (existsSync(RESULT_FILE_PATH)) {
      try {
        const rawResult = readFileSync(RESULT_FILE_PATH, 'utf8');
        const parsedResult = JSON.parse(rawResult) as UpdaterResultReport;
        try {
          unlinkSync(RESULT_FILE_PATH);
        } catch {
          // Ignore
        }
        this.handleUpdaterResult(parsedResult);
        return;
      } catch (err) {
        this.addLog(
          `Warning: Failed to parse updater-result.json: ${err instanceof Error ? err.message : String(err)}`,
          'warn'
        );
        try {
          unlinkSync(RESULT_FILE_PATH);
        } catch {
          // Ignore
        }
      }
    }

    // 2. Clear stale skippedVersion if installed version is already >= skippedVersion
    if (
      this.config.skippedVersion &&
      !isNewerVersion(this.currentVersion, this.config.skippedVersion)
    ) {
      this.config.skippedVersion = null;
      configDirty = true;
    }

    // 3. Reconcile any pending installation from before a restart or crash
    if (this.config.pendingInstall) {
      const pending = this.config.pendingInstall;
      const targetAlreadyInstalled = !isNewerVersion(this.currentVersion, pending.version);

      if (targetAlreadyInstalled) {
        // Installed version is now the target version!
        const completedReport: UpdaterResultReport = {
          outcome:
            pending.previousVersion === this.currentVersion
              ? 'TARGET_ALREADY_INSTALLED'
              : 'SUCCESS',
          currentInstalledVersion: this.currentVersion,
          targetVersion: pending.version,
          packagePath: pending.packagePath,
          updaterPath: pending.updaterPath,
          parentPid: pending.parentPid,
          updaterPid: pending.updaterPid,
          startedAt: new Date(pending.startedAt).toISOString(),
          completedAt: new Date().toISOString(),
          replacementResult: 'SUCCESS',
          detectedVersion: this.currentVersion,
          healthCheckResult: 'PASS',
        };
        this.handleUpdaterResult(completedReport);
        return;
      }

      // Installed version is still older than target version. Check if updater process is still active.
      const isUpdaterAlive =
        Boolean(pending.updaterPid) &&
        this.processRunningChecker(pending.updaterPid!) &&
        Date.now() - pending.startedAt < MAX_UPDATER_RUN_MS;

      if (isUpdaterAlive) {
        this.stateMachine.reset('installing');
        this.stageMessage = `Installing DreamDental ${pending.version}...`;
        return;
      }

      // Updater is NOT running and target version was NOT installed -> installation was interrupted or failed!
      const interruptedReport: UpdaterResultReport = {
        outcome: 'FAILED_INSTALL',
        currentInstalledVersion: this.currentVersion,
        targetVersion: pending.version,
        packagePath: pending.packagePath,
        updaterPath: pending.updaterPath,
        parentPid: pending.parentPid,
        updaterPid: pending.updaterPid,
        startedAt: new Date(pending.startedAt).toISOString(),
        completedAt: new Date().toISOString(),
        replacementResult: 'INTERRUPTED',
        detectedVersion: this.currentVersion,
        healthCheckResult: 'FAILED',
        timeoutReason: 'Updater process exited or was interrupted before completing installation.',
        error: `Previous installation of DreamDental v${pending.version} was interrupted.`,
      };
      this.handleUpdaterResult(interruptedReport);
      return;
    }

    // 4. Check if stagedUpdate exists on disk and whether it has already been installed
    if (this.config.stagedUpdate) {
      const staged = this.config.stagedUpdate;
      if (!isNewerVersion(this.currentVersion, staged.version)) {
        // Target version is already installed! Clean up staged package and mark completed.
        if (staged.packagePath && existsSync(staged.packagePath)) {
          try {
            unlinkSync(staged.packagePath);
          } catch {
            // Ignore
          }
        }
        this.config.stagedUpdate = null;
        this.config.persistedState = 'completed';
        if (
          this.config.lastCheckResult &&
          !isNewerVersion(this.currentVersion, this.config.lastCheckResult.version)
        ) {
          this.config.lastCheckResult = null;
        }
        this.availableUpdate = null;
        this.downloadedPackagePath = null;
        this.error = null;
        this.errorDetails = null;
        this.stateMachine.reset('completed');
        this.stageMessage = `DreamDental v${this.currentVersion} is up to date`;
        this.addLog(
          `Target version v${staged.version} is already installed. Cleaned up staged state.`,
          'info',
          'completed'
        );
        this.saveConfig();
        return;
      }

      if (this.isPackageFileValid(staged.packagePath)) {
        this.downloadedPackagePath = staged.packagePath;
        if (this.config.lastCheckResult && isNewerVersion(this.currentVersion, this.config.lastCheckResult.version)) {
          this.availableUpdate = this.config.lastCheckResult;
        }
        this.stateMachine.reset('staged');
        this.stageMessage = 'Update ready to install';
        this.config.persistedState = this.stateMachine.getState();
        this.saveConfig();
        return;
      } else {
        // Staged package is missing or corrupted on disk; clean up stale stagedUpdate metadata
        this.config.stagedUpdate = null;
        this.downloadedPackagePath = null;
        configDirty = true;
      }
    }

    // 5. Reconcile lastCheckResult and skippedVersion
    if (this.config.lastCheckResult) {
      if (isNewerVersion(this.currentVersion, this.config.lastCheckResult.version)) {
        this.availableUpdate = this.config.lastCheckResult;

        // If a previously skipped version is older than the available update, clear the stale skippedVersion
        if (
          this.config.skippedVersion &&
          this.config.skippedVersion !== this.availableUpdate.version &&
          isNewerVersion(this.config.skippedVersion, this.availableUpdate.version)
        ) {
          this.config.skippedVersion = null;
          configDirty = true;
        }

        if (
          this.config.skippedVersion !== this.availableUpdate.version ||
          this.availableUpdate.mandatory
        ) {
          this.stateMachine.reset('available');
          this.stageMessage = `Update found: v${this.availableUpdate.version}`;
        } else {
          this.stateMachine.reset('skipped');
          this.stageMessage = `Update v${this.availableUpdate.version} skipped`;
        }
        this.config.persistedState = this.stateMachine.getState();
      } else {
        // Cached lastCheckResult is no longer newer than currentVersion
        this.config.lastCheckResult = null;
        this.availableUpdate = null;
        this.stateMachine.reset('idle');
        this.stageMessage = `DreamDental v${this.currentVersion} is up to date`;
        this.config.persistedState = 'idle';
        configDirty = true;
      }
    } else if (
      this.config.persistedState &&
      TRANSIENT_STATES.has(this.config.persistedState)
    ) {
      // Recover from any persisted transient state when no staged package or available update exists
      this.stateMachine.reset('idle');
      this.stageMessage = 'Idle';
      this.config.persistedState = 'idle';
      configDirty = true;
    }

    if (configDirty) {
      this.saveConfig();
    }
  }

  /**
   * Processes a deterministic UpdaterResultReport from DreamDentalUpdater.exe or startup reconciliation.
   */
  public handleUpdaterResult(report: UpdaterResultReport): void {
    this.config.lastInstallResult = report;
    this.config.pendingInstall = null;

    this.addLog(
      `Updater diagnostic summary — Installed: v${report.currentInstalledVersion}, Target: v${report.targetVersion}, Package: ${report.packagePath}, Updater: ${report.updaterPath || 'DreamDentalUpdater.exe'}`,
      'info'
    );
    this.addLog(
      `Updater PIDs & Timestamps — Parent PID: ${report.parentPid ?? 'N/A'}, Updater PID: ${report.updaterPid ?? 'N/A'}, Launched PID: ${report.launchedAppPid ?? 'N/A'}, Started: ${report.startedAt}, Ended: ${report.completedAt}`,
      'info'
    );
    this.addLog(
      `Replacement result: ${report.replacementResult} | Health check: ${report.healthCheckResult || 'N/A'} | Detected version: ${report.detectedVersion || 'N/A'} | Final outcome: ${report.outcome}`,
      report.outcome === 'SUCCESS' || report.outcome === 'TARGET_ALREADY_INSTALLED' ? 'info' : 'error'
    );

    if (report.outcome === 'SUCCESS' || report.outcome === 'TARGET_ALREADY_INSTALLED') {
      if (!isNewerVersion(this.currentVersion, report.targetVersion)) {
        this.currentVersion = report.targetVersion;
      } else if (report.detectedVersion === report.targetVersion) {
        this.currentVersion = report.targetVersion;
      }

      const pathsToClean = new Set<string>();
      if (this.config.stagedUpdate?.packagePath) {
        pathsToClean.add(this.config.stagedUpdate.packagePath);
      }
      if (report.packagePath) {
        pathsToClean.add(report.packagePath);
      }
      for (const pkgPath of pathsToClean) {
        if (pkgPath && existsSync(pkgPath)) {
          try {
            unlinkSync(pkgPath);
          } catch {
            // Ignore
          }
        }
      }
      this.config.stagedUpdate = null;
      this.downloadedPackagePath = null;
      if (
        this.config.skippedVersion &&
        !isNewerVersion(this.currentVersion, this.config.skippedVersion)
      ) {
        this.config.skippedVersion = null;
      }
      if (
        this.config.lastCheckResult &&
        !isNewerVersion(this.currentVersion, this.config.lastCheckResult.version)
      ) {
        this.config.lastCheckResult = null;
        this.availableUpdate = null;
      }

      this.error = null;
      this.errorDetails = null;
      this.stateMachine.reset('completed');
      this.config.persistedState = 'completed';
      this.stageMessage = `Updated to DreamDental v${report.targetVersion}`;
      this.addLog(`Expected: ${report.targetVersion}`, 'info', 'completed');
      this.addLog(
        `Detected running version: ${report.detectedVersion || report.targetVersion}`,
        'info',
        'completed'
      );
      this.addLog('Health check: PASS', 'info', 'completed');
      this.addLog(
        `Updater result: ${report.outcome} — DreamDental v${report.targetVersion} is running cleanly.`,
        'info',
        'completed'
      );
      this.saveConfig();
      return;
    }

    // Failure outcomes: FAILED_INSTALL, FAILED_HEALTH_CHECK, PACKAGE_INVALID, ROLLED_BACK
    if (report.outcome === 'PACKAGE_INVALID') {
      if (report.packagePath && existsSync(report.packagePath)) {
        try {
          unlinkSync(report.packagePath);
        } catch {
          // Ignore
        }
      }
      this.config.stagedUpdate = null;
      this.downloadedPackagePath = null;
    } else if (
      this.config.stagedUpdate &&
      this.isPackageFileValid(this.config.stagedUpdate.packagePath)
    ) {
      // Preserve valid staged package so user can retry without re-downloading
      this.downloadedPackagePath = this.config.stagedUpdate.packagePath;
    }

    if (report.outcome === 'FAILED_HEALTH_CHECK' || report.healthCheckResult === 'FAILED') {
      this.addLog('Health check: FAILED', 'error', 'health_check');
      this.addLog(`Expected version: ${report.targetVersion}`, 'error', 'health_check');
      this.addLog(
        `Detected version: ${report.detectedVersion || 'unreachable'}`,
        'error',
        'health_check'
      );
      if (report.timeoutReason) {
        this.addLog(`Timeout reason: ${report.timeoutReason}`, 'error', 'health_check');
      }
    }

    const failedStage: UpdateState =
      report.outcome === 'FAILED_HEALTH_CHECK'
        ? 'health_check'
        : report.outcome === 'ROLLED_BACK'
          ? 'rolled_back'
          : 'installing';

    const reason =
      report.error ||
      report.timeoutReason ||
      `Update failed with outcome: ${report.outcome}`;

    const safeRunningMessage = `DreamDental ${this.currentVersion} is still running. The current installation was not modified.`;
    this.error = reason;
    this.errorDetails = {
      reason,
      expected: report.targetVersion,
      received: report.detectedVersion ?? undefined,
      safeRunningMessage,
      failedStage,
      updaterOutcome: report.outcome,
      timeoutReason: report.timeoutReason ?? undefined,
    };
    this.stageMessage = `Update failed: ${reason}`;
    this.notificationVisible = true;
    this.addLog(`ERROR: ${reason} (${report.outcome})`, 'error', 'failed');
    this.addLog(safeRunningMessage, 'info', 'failed');

    this.stateMachine.reset('failed');
    this.config.persistedState = 'failed';
    this.saveConfig();
  }

  /**
   * Executes bounded health check against the application health endpoint and transitions state accordingly.
   */
  public async verifyInstallationHealth(
    expectedVersion: string,
    options: {
      healthUrl?: string;
      timeoutMs?: number;
      intervalMs?: number;
      packagePath?: string;
    } = {}
  ): Promise<UpdaterResultReport> {
    const healthUrl = options.healthUrl || 'http://127.0.0.1:4000/api/health';
    const startedAt = new Date().toISOString();

    if (this.stateMachine.canTransitionTo('health_check')) {
      this.stateMachine.transitionTo('health_check');
    } else {
      this.stateMachine.reset('health_check');
    }
    this.stageMessage = `Verifying DreamDental v${expectedVersion} health...`;

    const pollResult = await pollHealthCheck(healthUrl, {
      expectedVersion,
      timeoutMs: options.timeoutMs ?? 45000,
      intervalMs: options.intervalMs ?? 1000,
    });

    const report: UpdaterResultReport = {
      outcome: pollResult.healthy ? 'SUCCESS' : 'FAILED_HEALTH_CHECK',
      currentInstalledVersion: this.currentVersion,
      targetVersion: expectedVersion,
      packagePath:
        options.packagePath ||
        this.config.stagedUpdate?.packagePath ||
        this.downloadedPackagePath ||
        '',
      parentPid: process.pid,
      startedAt,
      completedAt: new Date().toISOString(),
      replacementResult: pollResult.healthy ? 'SUCCESS' : 'ROLLED_BACK',
      launchedAppPid: pollResult.pid ?? null,
      detectedVersion: pollResult.detectedVersion ?? null,
      healthCheckResult: pollResult.healthy ? 'PASS' : 'FAILED',
      timeoutReason: pollResult.timeoutReason ?? null,
      error: pollResult.error ?? null,
      rolledBack: !pollResult.healthy,
    };

    this.handleUpdaterResult(report);
    return report;
  }

  private startNewOperation(
    mode: 'background' | 'immediate' = 'background',
    showNotification: boolean = true
  ): string {
    const now = new Date();
    const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
      now.getMinutes()
    ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    this.operationId = `ota-${datePart}-${rand}`;
    this.mode = mode;
    if (showNotification) {
      this.notificationVisible = true;
    }
    return this.operationId;
  }

  public setNotificationVisible(visible: boolean): void {
    this.notificationVisible = Boolean(visible);
  }

  public addLog(
    message: string,
    level: 'info' | 'warn' | 'error' = 'info',
    stageOverride?: UpdateState
  ): void {
    const now = new Date();
    const opId = this.operationId || this.startNewOperation(this.mode, false);
    const stage = stageOverride || this.stateMachine.getState();
    const entry: UpdateLogEntry = {
      timestamp: formatTimeHHMMSS(now),
      isoTime: now.toISOString(),
      operationId: opId,
      stage,
      message,
      level,
    };

    this.logs.push(entry);
    if (this.logs.length > MAX_MEMORY_LOGS) {
      this.logs = this.logs.slice(this.logs.length - MAX_MEMORY_LOGS);
    }

    // Persist to rotating disk log file
    try {
      if (!existsSync(LOGS_DIR)) {
        mkdirSync(LOGS_DIR, { recursive: true });
      }
      if (existsSync(LOG_FILE_PATH)) {
        const stats = statSync(LOG_FILE_PATH);
        if (stats.size > MAX_LOG_BYTES) {
          if (existsSync(ROTATED_LOG_FILE_PATH)) {
            try {
              unlinkSync(ROTATED_LOG_FILE_PATH);
            } catch {
              // Ignore
            }
          }
          renameSync(LOG_FILE_PATH, ROTATED_LOG_FILE_PATH);
        }
      }
      const logLine = `[${entry.isoTime}] [${entry.operationId}] [${entry.level.toUpperCase()}] [${entry.stage}] ${entry.message}\n`;
      appendFileSync(LOG_FILE_PATH, logLine, 'utf8');
    } catch {
      // Do not fail update operations if disk logging encounters an issue
    }
  }

  private recordFailure(
    err: unknown,
    failedStage?: UpdateState,
    showNotification: boolean = true,
    updaterOutcome?: UpdaterOutcome
  ): void {
    const stage = failedStage || this.stateMachine.getState();
    let reason = err instanceof Error ? err.message : String(err);
    let expected: string | undefined;
    let received: string | undefined;

    if (err instanceof HashVerificationError) {
      reason = 'SHA-256 checksum mismatch';
      expected = err.expected;
      received = err.actual;
      this.addLog(`Expected SHA-256: ${expected}`, 'error', stage);
      this.addLog(`Received SHA-256: ${received}`, 'error', stage);
    }

    const safeRunningMessage = `DreamDental ${this.currentVersion} is still running. The current installation was not modified.`;
    this.error = reason;
    this.errorDetails = {
      reason,
      expected,
      received,
      safeRunningMessage,
      failedStage: stage,
      updaterOutcome,
    };
    this.stageMessage = `Update failed: ${reason}`;
    if (showNotification) {
      this.notificationVisible = true;
    }
    this.addLog(`ERROR: ${reason}`, 'error', 'failed');
    this.addLog(safeRunningMessage, 'info', 'failed');

    if (this.stateMachine.canTransitionTo('failed')) {
      this.stateMachine.transitionTo('failed', { error: reason });
    } else {
      this.stateMachine.reset('failed');
    }
    this.config.persistedState = 'failed';
    this.saveConfig();
  }

  private loadConfig(): UpdaterConfig {
    try {
      if (existsSync(CONFIG_PATH)) {
        const raw = readFileSync(CONFIG_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          channel: parsed.channel === 'beta' ? 'beta' : 'stable',
          skippedVersion: typeof parsed.skippedVersion === 'string' ? parsed.skippedVersion : null,
          lastChecked: typeof parsed.lastChecked === 'number' ? parsed.lastChecked : null,
          lastCheckResult: parsed.lastCheckResult || null,
          stagedUpdate: parsed.stagedUpdate || null,
          pendingInstall: parsed.pendingInstall || null,
          lastInstallResult: parsed.lastInstallResult || null,
          persistedState: parsed.persistedState || null,
        };
      }
    } catch {
      // Fallback
    }

    return {
      channel: DEFAULT_UPDATE_CHANNEL,
      skippedVersion: null,
      lastChecked: null,
      lastCheckResult: null,
      stagedUpdate: null,
      pendingInstall: null,
      lastInstallResult: null,
      persistedState: null,
    };
  }

  private saveConfig(): void {
    try {
      const dir = path.dirname(CONFIG_PATH);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      writeFileSync(CONFIG_PATH, JSON.stringify(this.config, null, 2), 'utf8');
    } catch (err) {
      console.error('[UpdateManager] Failed to persist updater config:', err);
    }
  }

  public getChannelIndexUrl(channel?: UpdateChannel, timestamp?: number): string {
    const ch = channel || this.config.channel;
    const q = timestamp !== undefined ? `?t=${timestamp}` : '';
    return `${OTA_BASE_RAW_URL}/${ch}/latest.json${q}`;
  }

  public getManifestUrl(version: string, channel?: UpdateChannel, timestamp?: number): string {
    const ch = channel || this.config.channel;
    const q = timestamp !== undefined ? `?t=${timestamp}` : '';
    return `${OTA_BASE_RAW_URL}/${ch}/${version}.json${q}`;
  }

  public getStatus(): UpdateStatus {
    this.reconcileSkippedAndAvailableState();
    return {
      state: this.stateMachine.getState(),
      currentVersion: this.currentVersion,
      channel: this.config.channel,
      availableUpdate: this.availableUpdate,
      stagedUpdate: this.config.stagedUpdate,
      progress: this.progress,
      error: this.error,
      errorDetails: this.errorDetails,
      lastChecked: this.config.lastChecked,
      skippedVersion: this.config.skippedVersion,
      packagePath: this.config.stagedUpdate?.packagePath || this.downloadedPackagePath,
      operationId: this.operationId,
      stageMessage: this.stageMessage,
      mode: this.mode,
      logs: this.logs,
      notificationVisible: this.notificationVisible,
      lastInstallResult: this.config.lastInstallResult,
      pendingInstall: this.config.pendingInstall,
    };
  }

  /**
   * Reconciles in-memory and persisted skipped state whenever a newer version is present.
   * Ensures skipping version X only skips X and never blocks version Y > X.
   */
  private reconcileSkippedAndAvailableState(): void {
    this.refreshInstalledVersion();

    if (
      this.config.skippedVersion &&
      !isNewerVersion(this.currentVersion, this.config.skippedVersion)
    ) {
      this.config.skippedVersion = null;
      this.saveConfig();
    }

    if (!this.availableUpdate) return;

    if (!isNewerVersion(this.currentVersion, this.availableUpdate.version)) {
      return;
    }

    const isUpdateSkipped =
      this.config.skippedVersion === this.availableUpdate.version &&
      !this.availableUpdate.mandatory;

    // If a newer update Y is available than the skipped version X, clear stale skippedVersion X
    if (
      this.config.skippedVersion &&
      this.config.skippedVersion !== this.availableUpdate.version &&
      isNewerVersion(this.config.skippedVersion, this.availableUpdate.version)
    ) {
      this.config.skippedVersion = null;
      this.saveConfig();
    }

    // If state machine is in 'skipped', but availableUpdate is NOT the skipped version (or is mandatory), transition to 'available'
    if (this.stateMachine.getState() === 'skipped' && !isUpdateSkipped) {
      if (this.stateMachine.canTransitionTo('available')) {
        this.stateMachine.transitionTo('available');
      } else {
        this.stateMachine.reset('available');
      }
      this.stageMessage = `Update found: v${this.availableUpdate.version}`;
      this.config.persistedState = 'available';
      this.saveConfig();
    }
  }

  /**
   * Offers a release manifest and reconciles state (including transitioning out of `skipped` when a newer version appears).
   */
  public offerUpdate(manifest: ReleaseManifest): ReleaseManifest | null {
    this.refreshInstalledVersion();

    if (
      manifest.minimumVersion &&
      isVersionBelowMinimum(this.currentVersion, manifest.minimumVersion)
    ) {
      manifest.mandatory = true;
    }

    const checkedAt = Date.now();
    this.config.lastChecked = checkedAt;
    this.lastRuntimeCheckAt = checkedAt;
    this.config.lastCheckResult = manifest;

    if (!isNewerVersion(this.currentVersion, manifest.version)) {
      this.availableUpdate = null;
      if (this.stateMachine.canTransitionTo('idle')) {
        this.stateMachine.transitionTo('idle');
      } else {
        this.stateMachine.reset('idle');
      }
      this.stageMessage = `DreamDental v${this.currentVersion} is up to date`;
      this.config.persistedState = 'idle';
      this.saveConfig();
      return null;
    }

    this.availableUpdate = manifest;

    // If skippedVersion is older than the newly offered manifest, clear stale skippedVersion
    if (
      this.config.skippedVersion &&
      this.config.skippedVersion !== manifest.version &&
      isNewerVersion(this.config.skippedVersion, manifest.version)
    ) {
      const previousSkipped = this.config.skippedVersion;
      this.config.skippedVersion = null;
      this.addLog(
        `Newer update v${manifest.version} supersedes previously skipped version v${previousSkipped}.`,
        'info',
        'available'
      );
    }

    if (this.config.skippedVersion === manifest.version && !manifest.mandatory) {
      if (this.stateMachine.canTransitionTo('skipped')) {
        this.stateMachine.transitionTo('skipped');
      } else {
        this.stateMachine.reset('skipped');
      }
      this.stageMessage = `Update v${manifest.version} skipped`;
      this.config.persistedState = 'skipped';
      this.addLog(`Update v${manifest.version} found (marked skipped).`, 'info', 'skipped');
    } else {
      if (this.stateMachine.canTransitionTo('available')) {
        this.stateMachine.transitionTo('available');
      } else {
        this.stateMachine.reset('available');
      }
      this.stageMessage = `Update found: v${manifest.version}`;
      this.config.persistedState = 'available';
      this.addLog(
        `Update found: v${manifest.version} (${formatBytes(manifest.size)})`,
        'info',
        'available'
      );
    }

    this.saveConfig();
    return manifest;
  }

  public setChannel(channel: UpdateChannel): void {
    if (channel !== 'stable' && channel !== 'beta') return;
    this.config.channel = channel;
    this.config.lastChecked = null;
    this.lastRuntimeCheckAt = null;
    this.config.lastCheckResult = null;
    this.availableUpdate = null;
    this.saveConfig();

    const currentState = this.stateMachine.getState();
    if (currentState === 'available' || currentState === 'skipped') {
      this.stateMachine.reset('idle');
    }
  }

  public skipVersion(version: string): void {
    if (this.availableUpdate?.mandatory) {
      throw new Error('Mandatory updates cannot be skipped.');
    }
    if (
      this.availableUpdate?.minimumVersion &&
      isVersionBelowMinimum(this.currentVersion, this.availableUpdate.minimumVersion)
    ) {
      throw new Error('Updates enforcing a higher minimum version cannot be skipped.');
    }

    this.config.skippedVersion = version;

    // Only transition into 'skipped' if the skipped version matches the currently offered update (or no newer update is loaded)
    if (!this.availableUpdate || this.availableUpdate.version === version) {
      if (this.stateMachine.canTransitionTo('skipped')) {
        this.stateMachine.transitionTo('skipped');
      } else {
        this.stateMachine.reset('skipped');
      }
      this.stageMessage = `Update v${version} skipped`;
      this.config.persistedState = 'skipped';
      this.addLog(`Skipped update version v${version}.`, 'info', 'skipped');
    }
    this.saveConfig();
  }

  private async fetchUncachedChannelIndexFromGitHubApi(now: number): Promise<ChannelIndex | null> {
    if (process.env.VITEST) return null;
    const apiUrl = `https://api.github.com/repos/${OTA_REPO_OWNER}/${OTA_REPO_NAME}/contents/${this.config.channel}/latest.json?ref=main&t=${now}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'DreamDental-OTA-Updater',
          Accept: 'application/vnd.github.raw+json',
          'Cache-Control': 'no-cache, no-store, max-age=0',
          Pragma: 'no-cache',
        },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = await res.json();
      return validateChannelIndex(data);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchUncachedManifestFromGitHubApi(version: string, now: number): Promise<ReleaseManifest | null> {
    if (process.env.VITEST) return null;
    const apiUrl = `https://api.github.com/repos/${OTA_REPO_OWNER}/${OTA_REPO_NAME}/contents/${this.config.channel}/${version}.json?ref=main&t=${now}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'DreamDental-OTA-Updater',
          Accept: 'application/vnd.github.raw+json',
          'Cache-Control': 'no-cache, no-store, max-age=0',
          Pragma: 'no-cache',
        },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = await res.json();
      return validateReleaseManifest(data);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  public async checkForUpdates(force: boolean = false): Promise<ReleaseManifest | null> {
    this.reconcileSkippedAndAvailableState();

    const now = Date.now();
    if (!force && this.lastRuntimeCheckAt && now - this.lastRuntimeCheckAt < THROTTLE_INTERVAL_MS) {
      return this.availableUpdate;
    }

    if (!this.stateMachine.canTransitionTo('checking')) {
      // If currently downloading or installing, do not interrupt
      return this.availableUpdate;
    }

    if (force || !this.operationId) {
      this.startNewOperation('background', false);
    }
    this.stateMachine.transitionTo('checking');
    this.error = null;
    this.errorDetails = null;
    this.stageMessage = 'Checking for update...';
    this.addLog(`Checking for updates on ${this.config.channel} channel...`, 'info', 'checking');

    try {
      const channelIndexUrl = this.getChannelIndexUrl(this.config.channel, now);
      const indexController = new AbortController();
      const indexTimer = setTimeout(
        () => indexController.abort(new Error(`Update check timed out after ${CHECK_TIMEOUT_MS / 1000}s.`)),
        CHECK_TIMEOUT_MS
      );

      // Query uncached GitHub Contents API in parallel (when not in test environment) to bypass raw.githubusercontent.com 5-min Fastly CDN TTL
      const apiIndexPromise = this.fetchUncachedChannelIndexFromGitHubApi(now);

      let indexRes: Response | null = null;
      let rawFetchErr: unknown = null;
      try {
        indexRes = await fetch(channelIndexUrl, {
          headers: {
            'User-Agent': 'DreamDental-OTA-Updater',
            'Cache-Control': 'no-cache, no-store, max-age=0',
            Pragma: 'no-cache',
          },
          cache: 'no-store',
          signal: indexController.signal,
        });
      } catch (err) {
        rawFetchErr = err;
      } finally {
        clearTimeout(indexTimer);
      }

      let rawChannelIndex: ChannelIndex | null = null;
      if (indexRes && indexRes.ok) {
        const rawIndexData = await indexRes.json();
        rawChannelIndex = validateChannelIndex(rawIndexData);
      }

      const apiChannelIndex = await apiIndexPromise;
      let index: ChannelIndex | null = rawChannelIndex;

      if (apiChannelIndex) {
        if (!index || isNewerVersion(index.version, apiChannelIndex.version)) {
          index = apiChannelIndex;
        }
      }

      if (!index) {
        if (rawFetchErr) throw rawFetchErr;
        if (indexRes?.status === 404) {
          throw new Error(
            `Update manifest not found for "${this.config.channel}" channel (HTTP 404). No releases are currently published on this channel.`
          );
        }
        throw new Error(`Failed to fetch latest.json: HTTP ${indexRes?.status ?? 'unknown'}`);
      }

      // Fetch immutable version manifest
      const manifestController = new AbortController();
      const manifestTimer = setTimeout(
        () => manifestController.abort(new Error(`Version manifest request timed out after ${CHECK_TIMEOUT_MS / 1000}s.`)),
        CHECK_TIMEOUT_MS
      );

      let manifestRes: Response | null = null;
      let manifestFetchErr: unknown = null;
      try {
        manifestRes = await fetch(`${index.manifestUrl}?t=${now}`, {
          headers: {
            'User-Agent': 'DreamDental-OTA-Updater',
            'Cache-Control': 'no-cache, no-store, max-age=0',
            Pragma: 'no-cache',
          },
          cache: 'no-store',
          signal: manifestController.signal,
        });
      } catch (err) {
        manifestFetchErr = err;
      } finally {
        clearTimeout(manifestTimer);
      }

      let manifest: ReleaseManifest | null = null;
      if (manifestRes && manifestRes.ok) {
        const rawManifest = await manifestRes.json();
        manifest = validateReleaseManifest(rawManifest);
      } else {
        manifest = await this.fetchUncachedManifestFromGitHubApi(index.version, now);
      }

      if (!manifest) {
        if (manifestFetchErr) throw manifestFetchErr;
        if (manifestRes?.status === 404) {
          throw new Error(
            `Version manifest not found for v${index.version} on "${this.config.channel}" channel (HTTP 404).`
          );
        }
        throw new Error(`Failed to fetch version manifest: HTTP ${manifestRes?.status ?? 'unknown'}`);
      }

      return this.offerUpdate(manifest);
    } catch (err: unknown) {
      this.recordFailure(err, 'checking', false);
      throw err;
    }
  }

  public async startDownload(options?: {
    autoInstall?: boolean;
    mode?: 'background' | 'immediate';
  }): Promise<string> {
    const requestedMode = options?.mode || (options?.autoInstall ? 'immediate' : 'background');
    this.startNewOperation(requestedMode);
    this.error = null;
    this.errorDetails = null;
    this.stageMessage = 'Starting update...';
    this.addLog(
      requestedMode === 'immediate'
        ? 'Update now requested by user'
        : 'Download in background requested by user',
      'info'
    );

    // Reconcile any stale skipped state before evaluating transitions
    this.reconcileSkippedAndAvailableState();
    let currentState = this.stateMachine.getState();

    // If package is already staged and verified, and matches the target update, reuse it without re-downloading
    if (
      (currentState === 'staged' || currentState === 'preparing') &&
      this.config.stagedUpdate?.packagePath &&
      this.isPackageFileValid(this.config.stagedUpdate.packagePath) &&
      (!this.availableUpdate || this.config.stagedUpdate.version === this.availableUpdate.version)
    ) {
      if (options?.autoInstall) {
        this.stageMessage = 'Waiting for confirmation...';
        this.addLog(
          `Verified package for v${this.config.stagedUpdate.version} is already staged. Waiting for restart confirmation...`,
          'info',
          'staged'
        );
      } else {
        this.stageMessage = 'Update ready';
        this.addLog(
          `Update v${this.config.stagedUpdate.version} is already downloaded, verified, and staged.`,
          'info',
          'staged'
        );
      }
      return this.config.stagedUpdate.packagePath;
    }

    // If already downloading, update mode and let active download complete
    if (currentState === 'downloading') {
      this.mode = requestedMode;
      this.addLog(
        `Download already in progress (${this.progress.percentage}%). Mode set to ${requestedMode}.`,
        'info',
        'downloading'
      );
      return this.downloadedPackagePath || '';
    }

    // If no availableUpdate is loaded yet, or if we are in 'skipped' state and want to check if a newer version exists
    if (!this.availableUpdate) {
      try {
        await this.checkForUpdates(true);
      } catch {
        // Error already recorded by checkForUpdates
      }
    }

    if (!this.availableUpdate || !isNewerVersion(this.currentVersion, this.availableUpdate.version)) {
      const noUpdateErr = new Error('No available update to download.');
      this.recordFailure(noUpdateErr, this.stateMachine.getState());
      throw noUpdateErr;
    }

    // If currently in 'skipped' state and a valid newer version is requested for download,
    // clear any matching or older skippedVersion and transition cleanly out of 'skipped' -> 'available'
    currentState = this.stateMachine.getState();
    if (currentState === 'skipped') {
      if (
        this.config.skippedVersion === this.availableUpdate.version ||
        (this.config.skippedVersion &&
          isNewerVersion(this.config.skippedVersion, this.availableUpdate.version))
      ) {
        this.config.skippedVersion = null;
        this.saveConfig();
      }
      if (this.stateMachine.canTransitionTo('available')) {
        this.stateMachine.transitionTo('available');
      }
    }

    if (!this.stateMachine.canTransitionTo('downloading')) {
      const transErr = new Error(`Cannot start download from state: ${this.stateMachine.getState()}`);
      this.recordFailure(transErr, this.stateMachine.getState());
      throw transErr;
    }

    this.stateMachine.transitionTo('downloading');
    this.config.persistedState = 'downloading';
    this.saveConfig();
    this.stageMessage = 'Preparing download...';
    this.addLog(`Target version: ${this.availableUpdate.version}`, 'info', 'downloading');
    this.addLog('Preparing download...', 'info', 'downloading');

    this.progress = {
      bytesDownloaded: 0,
      totalBytes: this.availableUpdate.size,
      percentage: 0,
      isPaused: false,
    };
    this.abortController = new AbortController();

    const fileName = `DreamDental-v${this.availableUpdate.version}.zip`;

    try {
      this.stageMessage = 'Downloading... 0%';
      const packagePath = await downloadPackage(this.availableUpdate.downloadUrl, fileName, {
        tempDir: TEMP_DOWNLOAD_DIR,
        signal: this.abortController.signal,
        resume: true,
        expectedSize: this.availableUpdate.size,
        onProgress: (p) => {
          this.progress = p;
          this.stageMessage =
            p.totalBytes > 0
              ? `Downloading... ${p.percentage}%`
              : `Downloading... (${formatBytes(p.bytesDownloaded)} downloaded)`;
        },
        onLog: (msg, level = 'info') => {
          this.addLog(msg, level, 'downloading');
        },
      });

      this.downloadedPackagePath = packagePath;
      if (this.stateMachine.canTransitionTo('downloaded')) {
        this.stateMachine.transitionTo('downloaded');
      }
      this.stageMessage = 'Download complete';
      this.addLog(
        `Download complete (${formatBytes(this.progress.bytesDownloaded || this.availableUpdate.size)})`,
        'info',
        'downloading'
      );

      this.stateMachine.transitionTo('verifying');
      this.stageMessage =
        this.mode === 'immediate' ? 'Verifying package...' : 'Verifying SHA-256...';
      this.addLog('Verifying package SHA-256 checksum...', 'info', 'verifying');

      // Immediate cryptographic hash verification
      const verified = await verifyFileSha256(packagePath, this.availableUpdate.sha256);
      if (verified) {
        this.stageMessage =
          this.mode === 'immediate' ? 'Update verified' : 'SHA-256 verified';
        this.addLog(
          `SHA-256 verified (${this.availableUpdate.sha256.substring(0, 12)}...)`,
          'info',
          'verifying'
        );

        this.stageMessage =
          this.mode === 'immediate' ? 'Preparing installation...' : 'Staging update...';
        this.addLog('Staging update package...', 'info', 'verifying');

        // Move package from temp to staged directory
        if (!existsSync(STAGED_DIR)) {
          mkdirSync(STAGED_DIR, { recursive: true });
        }
        const stagedPackagePath = path.resolve(STAGED_DIR, fileName);
        if (existsSync(stagedPackagePath)) {
          try {
            unlinkSync(stagedPackagePath);
          } catch {
            // Ignore
          }
        }
        renameSync(packagePath, stagedPackagePath);

        this.downloadedPackagePath = stagedPackagePath;
        const stagedInfo: StagedUpdateInfo = {
          version: this.availableUpdate.version,
          packagePath: stagedPackagePath,
          sha256: this.availableUpdate.sha256,
          releaseDate: this.availableUpdate.releaseDate,
          mandatory: this.availableUpdate.mandatory,
          minimumVersion: this.availableUpdate.minimumVersion,
          stagedAt: Date.now(),
          releaseNotes: this.availableUpdate.releaseNotes,
        };

        this.config.stagedUpdate = stagedInfo;
        this.config.pendingInstall = null;

        if (this.stateMachine.canTransitionTo('staged')) {
          this.stateMachine.transitionTo('staged');
        } else if (this.stateMachine.canTransitionTo('preparing')) {
          this.stateMachine.transitionTo('preparing');
        }
        this.config.persistedState = this.stateMachine.getState();
        this.saveConfig();

        if (options?.autoInstall || this.mode === 'immediate') {
          this.stageMessage = 'Waiting for confirmation...';
          this.addLog(
            `Update v${this.availableUpdate.version} verified and staged. Waiting for confirmation...`,
            'info',
            'staged'
          );
        } else {
          this.stageMessage = 'Update ready';
          this.addLog(
            `Update staged in background: DreamDental v${this.availableUpdate.version} is ready to install.`,
            'info',
            'staged'
          );
        }

        return stagedPackagePath;
      } else {
        throw new Error('SHA-256 verification failed.');
      }
    } catch (err: unknown) {
      if (this.abortController?.signal.aborted && this.progress.isPaused) {
        // Paused state, do not delete partial download
        this.stageMessage = 'Download paused';
        this.addLog('Download paused by user.', 'info', 'download_paused');
        return '';
      }

      if (this.downloadedPackagePath && existsSync(this.downloadedPackagePath)) {
        try {
          unlinkSync(this.downloadedPackagePath);
        } catch {
          // Ignore cleanup error
        }
      }
      this.downloadedPackagePath = null;
      this.recordFailure(err, this.stateMachine.getState());
      throw err;
    } finally {
      this.abortController = null;
    }
  }

  public pauseDownload(): void {
    if (this.stateMachine.getState() === 'downloading') {
      this.progress.isPaused = true;
      if (this.abortController) {
        this.abortController.abort();
      }
      if (this.stateMachine.canTransitionTo('download_paused')) {
        this.stateMachine.transitionTo('download_paused');
        this.config.persistedState = 'download_paused';
        this.saveConfig();
        this.stageMessage = 'Download paused';
        this.addLog('Download paused.', 'info', 'download_paused');
      }
    }
  }

  public resumeDownload(): Promise<string> {
    this.addLog('Resuming download...', 'info');
    return this.startDownload({ mode: this.mode, autoInstall: this.mode === 'immediate' });
  }

  public cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
    if (this.availableUpdate) {
      cleanDownloadFiles(TEMP_DOWNLOAD_DIR, `DreamDental-v${this.availableUpdate.version}.zip`);
    }
    const state = this.stateMachine.getState();
    if (
      state === 'downloading' ||
      state === 'download_paused' ||
      state === 'download_failed'
    ) {
      this.stateMachine.transitionTo('idle');
      this.config.persistedState = 'idle';
      this.saveConfig();
      this.stageMessage = 'Download cancelled';
      this.addLog('Download cancelled by user.', 'info', 'idle');
    }
  }

  public applyUpdate(options?: {
    noExit?: boolean;
    updaterPathOverride?: string;
    targetDirOverride?: string;
    healthUrl?: string;
  }): { success: boolean; outcome?: UpdaterOutcome; message?: string } {
    const currentState = this.stateMachine.getState();
    try {
      this.notificationVisible = true;
      this.error = null;
      this.errorDetails = null;
      this.stageMessage = 'Launching DreamDentalUpdater...';
      this.addLog('Launching DreamDentalUpdater and preparing handoff...', 'info', currentState);

      const hasValidStagedRetry =
        currentState === 'failed' &&
        Boolean(this.config.stagedUpdate?.packagePath) &&
        this.isPackageFileValid(this.config.stagedUpdate?.packagePath);

      const canApply =
        currentState === 'staged' ||
        currentState === 'preparing' ||
        hasValidStagedRetry;

      if (!canApply) {
        throw new Error(
          `Cannot apply update from state "${currentState}". Package must be downloaded and verified first.`
        );
      }

      const packageToInstall =
        this.config.stagedUpdate?.packagePath || this.downloadedPackagePath;

      const versionToInstall =
        this.config.stagedUpdate?.version || this.availableUpdate?.version;

      const expectedSha256 =
        this.config.stagedUpdate?.sha256 || this.availableUpdate?.sha256 || '';

      if (!versionToInstall) {
        throw new Error('No update version found to install.');
      }

      // Check if target version is already installed
      if (!isNewerVersion(this.currentVersion, versionToInstall)) {
        const alreadyInstalledReport: UpdaterResultReport = {
          outcome: 'TARGET_ALREADY_INSTALLED',
          currentInstalledVersion: this.currentVersion,
          targetVersion: versionToInstall,
          packagePath: packageToInstall || '',
          parentPid: process.pid,
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          replacementResult: 'SKIPPED_ALREADY_INSTALLED',
          detectedVersion: this.currentVersion,
          healthCheckResult: 'PASS',
        };
        this.handleUpdaterResult(alreadyInstalledReport);
        return {
          success: true,
          outcome: 'TARGET_ALREADY_INSTALLED',
          message: `DreamDental v${versionToInstall} is already installed.`,
        };
      }

      if (!packageToInstall || !this.isPackageFileValid(packageToInstall)) {
        const invalidPkgErr = new Error('Verified staged package not found or invalid on disk.');
        this.config.stagedUpdate = null;
        this.downloadedPackagePath = null;
        this.recordFailure(invalidPkgErr, currentState, true, 'PACKAGE_INVALID');
        throw invalidPkgErr;
      }

      // Resolve path to DreamDentalUpdater.exe
      const candidateDirs = [
        path.resolve(process.cwd(), '..'),
        path.resolve(process.cwd()),
        path.resolve(process.cwd(), 'apps'),
        path.resolve(process.cwd(), '..', 'apps'),
      ];

      let updaterPath: string | null = options?.updaterPathOverride
        ? path.resolve(options.updaterPathOverride)
        : null;
      let targetAppDir: string | null = options?.targetDirOverride
        ? path.resolve(options.targetDirOverride)
        : null;

      if (!updaterPath || !existsSync(updaterPath)) {
        updaterPath = null;
        for (const dir of candidateDirs) {
          const candidateExe = path.join(dir, 'DreamDentalUpdater.exe');
          if (existsSync(candidateExe)) {
            updaterPath = candidateExe;
            if (!targetAppDir) {
              targetAppDir = dir;
            }
            break;
          }
        }
      } else if (!targetAppDir) {
        targetAppDir = path.dirname(updaterPath);
      }

      if (!updaterPath || !targetAppDir) {
        throw new Error(
          'DreamDentalUpdater.exe could not be found in the installation directory.'
        );
      }

      const absPackagePath = path.resolve(packageToInstall);
      const absTargetDir = path.resolve(targetAppDir);
      const absBackupDir = path.resolve(path.dirname(absTargetDir), 'DreamDentalBackup');
      const healthUrl = options?.healthUrl || 'http://127.0.0.1:4000/api/health';

      // Copy DreamDentalUpdater.exe (and companion .NET files if present) to OS temp directory OUTSIDE targetDir so:
      // 1) targetDir\DreamDentalUpdater.exe is never file-locked during extraction
      // 2) Any process killer scanning targetDir never kills the running updater!
      let spawnUpdaterPath = path.resolve(updaterPath);
      if (!options?.updaterPathOverride) {
        try {
          const runnerDir = path.join(os.tmpdir(), 'DreamDentalUpdaterRunner');
          if (!existsSync(runnerDir)) {
            mkdirSync(runnerDir, { recursive: true });
          }
          const srcDir = path.dirname(spawnUpdaterPath);
          for (const file of [
            'DreamDentalUpdater.exe',
            'DreamDentalUpdater.dll',
            'DreamDentalUpdater.runtimeconfig.json',
            'DreamDentalUpdater.deps.json',
          ]) {
            const srcFile = path.join(srcDir, file);
            if (existsSync(srcFile)) {
              cpSync(srcFile, path.join(runnerDir, file), { force: true });
            }
          }
          spawnUpdaterPath = path.join(runnerDir, 'DreamDentalUpdater.exe');
        } catch {
          // Fallback to original updaterPath; DreamDentalUpdater.exe also renames locked files to .old
        }
      }

      const currentGeneration = ++this.spawnGeneration;
      const startedAtMs = Date.now();
      const startedAtIso = new Date(startedAtMs).toISOString();
      const isTestEnv = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');

      // 1. Persist the installation intent/state BEFORE spawning the updater
      if (this.stateMachine.canTransitionTo('installing')) {
        this.stateMachine.transitionTo('installing');
      } else {
        this.stateMachine.reset('installing');
      }

      const pendingInfo: PendingInstallInfo = {
        version: versionToInstall,
        previousVersion: this.currentVersion,
        packagePath: absPackagePath,
        updaterPath: spawnUpdaterPath,
        parentPid: process.pid,
        startedAt: startedAtMs,
        operationId: this.operationId || undefined,
        state: 'installing',
      };
      this.config.pendingInstall = pendingInfo;
      this.config.persistedState = 'installing';
      this.saveConfig();

      this.stageMessage = `Launching DreamDentalUpdater for v${versionToInstall}...`;
      this.addLog(
        `Diagnostics — Installed: v${this.currentVersion}, Target: v${versionToInstall}, Package: ${absPackagePath}, Updater: ${spawnUpdaterPath}, Parent PID: ${process.pid}, Started: ${startedAtIso}`,
        'info',
        'installing'
      );
      this.addLog(`Starting DreamDentalUpdater.exe for v${versionToInstall}...`, 'info', 'installing');

      const updaterArgs = [
        '--package',
        absPackagePath,
        '--target-dir',
        absTargetDir,
        '--backup-dir',
        absBackupDir,
        '--expected-version',
        versionToInstall,
        '--current-version',
        this.currentVersion,
        '--parent-pid',
        String(process.pid),
        '--health-url',
        healthUrl,
        '--result-file',
        RESULT_FILE_PATH,
        '--ota-log-file',
        LOG_FILE_PATH,
      ];
      if (expectedSha256) {
        updaterArgs.push('--sha256', expectedSha256);
      }
      if (isTestEnv) {
        updaterArgs.push('--silent');
      }

      // 2. Spawn detached updater process with visible console in production
      const child = spawn(spawnUpdaterPath, updaterArgs, {
        cwd: path.dirname(spawnUpdaterPath),
        detached: true,
        stdio: 'ignore',
        windowsHide: isTestEnv,
      });

      if (!child.pid) {
        this.config.pendingInstall = null;
        this.saveConfig();
        throw new Error('Failed to spawn DreamDentalUpdater.exe process.');
      }

      this.config.pendingInstall.updaterPid = child.pid;
      this.saveConfig();

      // If the updater process errors or exits while this process is still running (e.g. in tests),
      // reconcile the updater result immediately.
      child.on('error', (spawnErr) => {
        if (this.spawnGeneration !== currentGeneration) return;
        this.config.pendingInstall = null;
        this.recordFailure(spawnErr, 'installing', true, 'FAILED_INSTALL');
      });

      child.on('exit', (exitCode) => {
        if (this.spawnGeneration !== currentGeneration) return;
        if (existsSync(RESULT_FILE_PATH)) {
          this.reconcileState();
        } else if (exitCode !== null && exitCode !== 0 && this.stateMachine.getState() === 'installing') {
          this.handleUpdaterResult({
            outcome: exitCode === 2 ? 'FAILED_HEALTH_CHECK' : exitCode === 4 ? 'PACKAGE_INVALID' : 'FAILED_INSTALL',
            currentInstalledVersion: this.currentVersion,
            targetVersion: versionToInstall,
            packagePath: absPackagePath,
            updaterPath: spawnUpdaterPath,
            parentPid: process.pid,
            updaterPid: child.pid,
            startedAt: startedAtIso,
            completedAt: new Date().toISOString(),
            replacementResult: 'FAILED',
            detectedVersion: this.currentVersion,
            healthCheckResult: 'FAILED',
            error: `DreamDentalUpdater.exe exited with code ${exitCode}.`,
          });
        }
      });

      child.unref();

      this.stageMessage = `Handing off installation of DreamDental ${versionToInstall} to Updater...`;
      this.addLog(
        `Updater process spawned (PID ${child.pid}). Closing DreamDental for update installation...`,
        'info',
        'installing'
      );

      // 3. Exit main DreamDental process immediately after flushing the HTTP response so DreamDentalUpdater.exe owns the entire installation
      if (!options?.noExit && !isTestEnv) {
        const exitTimer = setTimeout(() => {
          process.exit(0);
        }, 250);
        if (typeof exitTimer.unref === 'function') {
          exitTimer.unref();
        }
      }

      return { success: true, message: 'Updater process spawned successfully.' };
    } catch (err: unknown) {
      this.config.pendingInstall = null;
      this.recordFailure(err, currentState, true, 'FAILED_INSTALL');
      throw err;
    }
  }
}



