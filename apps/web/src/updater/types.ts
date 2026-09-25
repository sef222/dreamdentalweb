export type UpdateChannel = 'stable' | 'beta';

export type UpdateState =
  | 'idle'
  | 'no_update'
  | 'checking'
  | 'available'
  | 'skipped'
  | 'downloading'
  | 'downloaded'
  | 'download_paused'
  | 'download_failed'
  | 'verifying'
  | 'verified'
  | 'preparing'
  | 'staged'
  | 'backing_up'
  | 'installing'
  | 'restarting'
  | 'health_check'
  | 'health_checking'
  | 'completed'
  | 'rollback_required'
  | 'rolling_back'
  | 'rolled_back'
  | 'failed';

export type UpdaterOutcome =
  | 'SUCCESS'
  | 'FAILED_INSTALL'
  | 'FAILED_HEALTH_CHECK'
  | 'PACKAGE_INVALID'
  | 'TARGET_ALREADY_INSTALLED'
  | 'ROLLED_BACK';

export interface UpdaterResultReport {
  outcome: UpdaterOutcome;
  currentInstalledVersion: string;
  targetVersion: string;
  packagePath: string;
  updaterPath?: string;
  parentPid?: number;
  updaterPid?: number;
  startedAt: string;
  completedAt: string;
  replacementResult: string;
  launchedAppPid?: number | null;
  detectedVersion?: string | null;
  healthCheckResult?: 'PASS' | 'FAILED' | 'SKIPPED';
  timeoutReason?: string | null;
  error?: string | null;
  rolledBack?: boolean;
}

export interface PendingInstallInfo {
  version: string;
  previousVersion: string;
  packagePath: string;
  updaterPath?: string;
  updaterPid?: number;
  parentPid?: number;
  startedAt: number;
  operationId?: string;
  state: UpdateState;
}

export interface ReleaseNotes {
  new?: string[];
  improved?: string[];
  fixed?: string[];
  security?: string[];
}

export interface ReleaseManifest {
  version: string;
  channel: UpdateChannel;
  mandatory: boolean;
  minimumVersion?: string;
  releaseDate: string;
  downloadUrl: string;
  sha256: string;
  size: number;
  releaseNotes: ReleaseNotes;
}

export interface ChannelIndex {
  version: string;
  manifestUrl: string;
}

export interface DownloadProgress {
  bytesDownloaded: number;
  totalBytes: number;
  percentage: number;
  isPaused?: boolean;
  speedBytesPerSec?: number;
}

export interface StagedUpdateInfo {
  version: string;
  packagePath: string;
  sha256: string;
  releaseDate: string;
  mandatory: boolean;
  minimumVersion?: string;
  stagedAt: number;
  releaseNotes?: ReleaseNotes;
}

export interface UpdateLogEntry {
  timestamp: string;
  isoTime: string;
  operationId: string;
  stage: UpdateState;
  message: string;
  level: 'info' | 'warn' | 'error';
}

export interface UpdateErrorDetails {
  reason: string;
  expected?: string;
  received?: string;
  safeRunningMessage: string;
  failedStage: UpdateState;
  updaterOutcome?: UpdaterOutcome;
  timeoutReason?: string;
}

export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  channel: UpdateChannel;
  availableUpdate: ReleaseManifest | null;
  stagedUpdate?: StagedUpdateInfo | null;
  progress: DownloadProgress;
  error: string | null;
  errorDetails?: UpdateErrorDetails | null;
  lastChecked: number | null;
  skippedVersion: string | null;
  packagePath?: string | null;
  previousVersion?: string | null;
  operationId?: string | null;
  stageMessage?: string;
  mode?: 'background' | 'immediate';
  logs?: UpdateLogEntry[];
  notificationVisible?: boolean;
  lastInstallResult?: UpdaterResultReport | null;
  pendingInstall?: PendingInstallInfo | null;
}

export interface UpdaterConfig {
  channel: UpdateChannel;
  skippedVersion: string | null;
  lastChecked: number | null;
  lastCheckResult?: ReleaseManifest | null;
  stagedUpdate?: StagedUpdateInfo | null;
  pendingInstall?: PendingInstallInfo | null;
  lastInstallResult?: UpdaterResultReport | null;
  persistedState?: UpdateState | null;
}

