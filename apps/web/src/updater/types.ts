export type UpdateChannel = 'stable' | 'beta';

export type UpdateState =
  | 'idle'
  | 'no_update'
  | 'checking'
  | 'available'
  | 'skipped'
  | 'downloading'
  | 'download_paused'
  | 'download_failed'
  | 'verifying'
  | 'verified'
  | 'preparing'
  | 'staged'
  | 'waiting_for_install'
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
  installOnRestart: boolean;
  releaseNotes?: ReleaseNotes;
}

export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  channel: UpdateChannel;
  availableUpdate: ReleaseManifest | null;
  stagedUpdate?: StagedUpdateInfo | null;
  progress: DownloadProgress;
  error: string | null;
  lastChecked: number | null;
  skippedVersion: string | null;
  packagePath?: string | null;
  previousVersion?: string | null;
}

export interface UpdaterConfig {
  channel: UpdateChannel;
  skippedVersion: string | null;
  lastChecked: number | null;
  lastCheckResult?: ReleaseManifest | null;
  stagedUpdate?: StagedUpdateInfo | null;
}
