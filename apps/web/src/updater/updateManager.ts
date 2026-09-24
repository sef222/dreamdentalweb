import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  unlinkSync,
  renameSync,
} from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { CURRENT_VERSION, DEFAULT_UPDATE_CHANNEL, OTA_BASE_RAW_URL } from '../config/version';
import { cleanDownloadFiles, downloadPackage } from './downloader';
import { validateChannelIndex, validateReleaseManifest } from './manifestValidator';
import { isNewerVersion, isVersionBelowMinimum } from './semver';
import type {
  DownloadProgress,
  ReleaseManifest,
  StagedUpdateInfo,
  UpdateChannel,
  UpdaterConfig,
  UpdateState,
  UpdateStatus,
} from './types';
import { UpdateStateMachine } from './updateStateMachine';
import { verifyFileSha256 } from './verifier';

const CONFIG_PATH = path.resolve(process.cwd(), 'data', 'updater-config.json');
const TEMP_DOWNLOAD_DIR = path.resolve(process.cwd(), 'data', 'updates', 'temp');
const STAGED_DIR = path.resolve(process.cwd(), 'data', 'updates', 'staged');
const THROTTLE_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

export class UpdateManager {
  private static instance: UpdateManager;
  private stateMachine: UpdateStateMachine;
  private config: UpdaterConfig;
  private availableUpdate: ReleaseManifest | null = null;
  private progress: DownloadProgress = { bytesDownloaded: 0, totalBytes: 0, percentage: 0 };
  private error: string | null = null;
  private downloadedPackagePath: string | null = null;
  private abortController: AbortController | null = null;

  private constructor() {
    this.stateMachine = new UpdateStateMachine('idle');
    this.config = this.loadConfig();

    // Check if there is an existing staged update verified from a previous session
    if (
      this.config.stagedUpdate &&
      this.config.stagedUpdate.packagePath &&
      existsSync(this.config.stagedUpdate.packagePath)
    ) {
      if (!isNewerVersion(CURRENT_VERSION, this.config.stagedUpdate.version)) {
        // The update was installed; clean up staged file and reset configuration
        try {
          unlinkSync(this.config.stagedUpdate.packagePath);
        } catch {
          // Ignore
        }
        this.config.stagedUpdate = null;
        this.saveConfig();
      } else {
        this.downloadedPackagePath = this.config.stagedUpdate.packagePath;
        if (this.config.stagedUpdate.installOnRestart) {
          this.stateMachine.reset('waiting_for_install');
        } else {
          this.stateMachine.reset('staged');
        }
      }
    } else if (this.config.lastCheckResult) {
      this.availableUpdate = this.config.lastCheckResult;
      if (this.availableUpdate && isNewerVersion(CURRENT_VERSION, this.availableUpdate.version)) {
        if (
          this.config.skippedVersion !== this.availableUpdate.version ||
          this.availableUpdate.mandatory
        ) {
          this.stateMachine.reset('available');
        } else {
          this.stateMachine.reset('skipped');
        }
      }
    }
  }

  public static getInstance(): UpdateManager {
    if (!UpdateManager.instance) {
      UpdateManager.instance = new UpdateManager();
    }
    return UpdateManager.instance;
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

  public getStatus(): UpdateStatus {
    return {
      state: this.stateMachine.getState(),
      currentVersion: CURRENT_VERSION,
      channel: this.config.channel,
      availableUpdate: this.availableUpdate,
      stagedUpdate: this.config.stagedUpdate,
      progress: this.progress,
      error: this.error,
      lastChecked: this.config.lastChecked,
      skippedVersion: this.config.skippedVersion,
      packagePath: this.config.stagedUpdate?.packagePath || this.downloadedPackagePath,
    };
  }

  public setChannel(channel: UpdateChannel): void {
    if (channel !== 'stable' && channel !== 'beta') return;
    this.config.channel = channel;
    this.config.lastChecked = null;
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
      isVersionBelowMinimum(CURRENT_VERSION, this.availableUpdate.minimumVersion)
    ) {
      throw new Error('Updates enforcing a higher minimum version cannot be skipped.');
    }

    this.config.skippedVersion = version;
    this.saveConfig();

    if (this.stateMachine.canTransitionTo('skipped')) {
      this.stateMachine.transitionTo('skipped');
    }
  }

  public async checkForUpdates(force: boolean = false): Promise<ReleaseManifest | null> {
    const now = Date.now();
    if (!force && this.config.lastChecked && now - this.config.lastChecked < THROTTLE_INTERVAL_MS) {
      return this.availableUpdate;
    }

    if (!this.stateMachine.canTransitionTo('checking')) {
      // If currently downloading or installing, do not interrupt
      return this.availableUpdate;
    }

    this.stateMachine.transitionTo('checking');
    this.error = null;

    try {
      const channelIndexUrl = `${OTA_BASE_RAW_URL}/${this.config.channel}/latest.json?t=${now}`;
      const indexRes = await fetch(channelIndexUrl, {
        headers: { 'User-Agent': 'DreamDental-OTA-Updater' },
      });

      if (!indexRes.ok) {
        throw new Error(`Failed to fetch latest.json: HTTP ${indexRes.status}`);
      }

      const rawIndex = await indexRes.json();
      const index = validateChannelIndex(rawIndex);

      // Fetch immutable version manifest
      const manifestRes = await fetch(`${index.manifestUrl}?t=${now}`, {
        headers: { 'User-Agent': 'DreamDental-OTA-Updater' },
      });

      if (!manifestRes.ok) {
        throw new Error(`Failed to fetch version manifest: HTTP ${manifestRes.status}`);
      }

      const rawManifest = await manifestRes.json();
      const manifest = validateReleaseManifest(rawManifest);

      // Check if minimumVersion triggers mandatory upgrade
      if (
        manifest.minimumVersion &&
        isVersionBelowMinimum(CURRENT_VERSION, manifest.minimumVersion)
      ) {
        manifest.mandatory = true;
      }

      this.config.lastChecked = now;
      this.config.lastCheckResult = manifest;
      this.saveConfig();

      if (isNewerVersion(CURRENT_VERSION, manifest.version)) {
        this.availableUpdate = manifest;
        if (this.config.skippedVersion === manifest.version && !manifest.mandatory) {
          this.stateMachine.transitionTo('skipped');
        } else {
          this.stateMachine.transitionTo('available');
        }
        return manifest;
      } else {
        this.availableUpdate = null;
        this.stateMachine.transitionTo('idle');
        return null;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.error = message;
      this.stateMachine.transitionTo('failed', { error: message });
      throw err;
    }
  }

  public async startDownload(): Promise<string> {
    if (!this.availableUpdate) {
      throw new Error('No available update to download.');
    }

    if (!this.stateMachine.canTransitionTo('downloading')) {
      throw new Error(`Cannot start download from state: ${this.stateMachine.getState()}`);
    }

    this.stateMachine.transitionTo('downloading');
    this.error = null;
    this.progress = {
      bytesDownloaded: 0,
      totalBytes: this.availableUpdate.size,
      percentage: 0,
      isPaused: false,
    };
    this.abortController = new AbortController();

    const fileName = `DreamDental-v${this.availableUpdate.version}.zip`;

    try {
      const packagePath = await downloadPackage(this.availableUpdate.downloadUrl, fileName, {
        tempDir: TEMP_DOWNLOAD_DIR,
        signal: this.abortController.signal,
        resume: true,
        onProgress: (p) => {
          this.progress = p;
        },
      });

      this.downloadedPackagePath = packagePath;
      this.stateMachine.transitionTo('verifying');

      // Immediate cryptographic hash verification
      const verified = await verifyFileSha256(packagePath, this.availableUpdate.sha256);
      if (verified) {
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
          installOnRestart: false,
          releaseNotes: this.availableUpdate.releaseNotes,
        };

        this.config.stagedUpdate = stagedInfo;
        this.saveConfig();

        if (this.stateMachine.canTransitionTo('staged')) {
          this.stateMachine.transitionTo('staged');
        } else if (this.stateMachine.canTransitionTo('preparing')) {
          this.stateMachine.transitionTo('preparing');
        }

        return stagedPackagePath;
      } else {
        throw new Error('SHA-256 verification failed.');
      }
    } catch (err: unknown) {
      if (this.abortController?.signal.aborted && this.progress.isPaused) {
        // Paused state, do not delete partial download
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
      const message = err instanceof Error ? err.message : String(err);
      this.error = message;
      this.stateMachine.transitionTo('failed', { error: message });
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
      }
    }
  }

  public resumeDownload(): Promise<string> {
    return this.startDownload();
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
    }
  }

  public setInstallOnRestart(installOnRestart: boolean = true): void {
    if (!this.config.stagedUpdate) {
      throw new Error('No staged update available to schedule for restart.');
    }
    this.config.stagedUpdate.installOnRestart = installOnRestart;
    this.saveConfig();

    if (installOnRestart && this.stateMachine.canTransitionTo('waiting_for_install')) {
      this.stateMachine.transitionTo('waiting_for_install');
    } else if (!installOnRestart && this.stateMachine.canTransitionTo('staged')) {
      this.stateMachine.transitionTo('staged');
    }
  }

  public applyUpdate(): { success: boolean; message?: string } {
    const currentState = this.stateMachine.getState();
    const canApply =
      currentState === 'staged' ||
      currentState === 'waiting_for_install' ||
      currentState === 'preparing';

    if (!canApply) {
      throw new Error(
        `Cannot apply update from state "${currentState}". Package must be downloaded and verified first.`
      );
    }

    const packageToInstall =
      this.config.stagedUpdate?.packagePath || this.downloadedPackagePath;

    if (!packageToInstall || !existsSync(packageToInstall)) {
      throw new Error('Verified staged package not found on disk.');
    }

    const versionToInstall =
      this.config.stagedUpdate?.version || this.availableUpdate?.version;

    if (!versionToInstall) {
      throw new Error('No update version found to install.');
    }

    // Resolve path to DreamDentalUpdater.exe
    const candidateDirs = [
      path.resolve(process.cwd(), '..'),
      path.resolve(process.cwd()),
      path.resolve(process.cwd(), 'apps'),
    ];

    let updaterPath: string | null = null;
    let targetAppDir: string | null = null;

    for (const dir of candidateDirs) {
      const candidateExe = path.join(dir, 'DreamDentalUpdater.exe');
      if (existsSync(candidateExe)) {
        updaterPath = candidateExe;
        targetAppDir = dir;
        break;
      }
    }

    if (!updaterPath || !targetAppDir) {
      throw new Error('DreamDentalUpdater.exe could not be found.');
    }

    const backupDir = path.join(path.dirname(targetAppDir), 'DreamDentalBackup');

    // Spawn detached updater process outside Job Object
    const child = spawn(
      updaterPath,
      [
        '--package',
        packageToInstall,
        '--target-dir',
        targetAppDir,
        '--backup-dir',
        backupDir,
        '--expected-version',
        versionToInstall,
        '--health-url',
        'http://127.0.0.1:4000/api/health',
      ],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      }
    );

    child.unref();

    this.stateMachine.transitionTo('restarting');
    return { success: true, message: 'Updater process spawned successfully.' };
  }

  public getHistory(): Array<{ version: string; releaseDate: string; mandatory: boolean }> {
    return [
      {
        version: CURRENT_VERSION,
        releaseDate: '2026-09-20',
        mandatory: false,
      },
      {
        version: '1.1.5',
        releaseDate: '2026-08-15',
        mandatory: false,
      },
      {
        version: '1.1.0',
        releaseDate: '2026-07-01',
        mandatory: false,
      },
    ];
  }
}
