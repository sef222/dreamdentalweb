import { isValidSemver } from './semver';
import type { ChannelIndex, ReleaseManifest, UpdateChannel } from './types';

export class ManifestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManifestValidationError';
  }
}

export function validateChannelIndex(data: unknown): ChannelIndex {
  if (!data || typeof data !== 'object') {
    throw new ManifestValidationError('Channel index must be a non-null object.');
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.version !== 'string' || !isValidSemver(obj.version)) {
    throw new ManifestValidationError(
      `Channel index version must be a valid SemVer string. Received: ${String(obj.version)}`
    );
  }

  if (typeof obj.manifestUrl !== 'string') {
    throw new ManifestValidationError('Channel index manifestUrl must be a string.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(obj.manifestUrl);
  } catch {
    throw new ManifestValidationError(`Invalid manifestUrl format: ${obj.manifestUrl}`);
  }

  if (parsedUrl.protocol !== 'https:') {
    throw new ManifestValidationError(
      `Manifest URL must use HTTPS. Received protocol: ${parsedUrl.protocol}`
    );
  }

  const ALLOWED_MANIFEST_HOSTS = ['raw.githubusercontent.com', 'github.com', 'api.github.com'];
  if (!ALLOWED_MANIFEST_HOSTS.includes(parsedUrl.hostname)) {
    throw new ManifestValidationError(
      `Manifest URL domain is not allowed: ${parsedUrl.hostname}. Must be hosted on GitHub.`
    );
  }

  return {
    version: obj.version.trim(),
    manifestUrl: obj.manifestUrl.trim(),
  };
}

export function validateReleaseManifest(data: unknown): ReleaseManifest {
  if (!data || typeof data !== 'object') {
    throw new ManifestValidationError('Release manifest must be a non-null object.');
  }

  const obj = data as Record<string, unknown>;

  // 1. Version
  if (typeof obj.version !== 'string' || !isValidSemver(obj.version)) {
    throw new ManifestValidationError(
      `Manifest version must be a valid SemVer string. Received: ${String(obj.version)}`
    );
  }

  // 2. Channel
  if (obj.channel !== 'stable' && obj.channel !== 'beta') {
    throw new ManifestValidationError(
      `Manifest channel must be "stable" or "beta". Received: ${String(obj.channel)}`
    );
  }

  // 3. Mandatory
  if (typeof obj.mandatory !== 'boolean') {
    throw new ManifestValidationError(
      `Manifest mandatory field must be a boolean. Received: ${String(obj.mandatory)}`
    );
  }

  // 4. Minimum Version (optional)
  let minimumVersion: string | undefined;
  if (obj.minimumVersion !== undefined && obj.minimumVersion !== null) {
    if (typeof obj.minimumVersion !== 'string' || !isValidSemver(obj.minimumVersion)) {
      throw new ManifestValidationError(
        `Manifest minimumVersion must be a valid SemVer string when provided. Received: ${String(obj.minimumVersion)}`
      );
    }
    minimumVersion = obj.minimumVersion.trim();
  }

  // 5. Release Date
  if (typeof obj.releaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(obj.releaseDate)) {
    throw new ManifestValidationError(
      `Manifest releaseDate must follow YYYY-MM-DD format. Received: ${String(obj.releaseDate)}`
    );
  }

  // 6. Download URL
  if (typeof obj.downloadUrl !== 'string') {
    throw new ManifestValidationError('Manifest downloadUrl must be a string.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(obj.downloadUrl);
  } catch {
    throw new ManifestValidationError(`Invalid downloadUrl format: ${obj.downloadUrl}`);
  }

  if (parsedUrl.protocol !== 'https:') {
    throw new ManifestValidationError(
      `Download URL must use HTTPS. Received protocol: ${parsedUrl.protocol}`
    );
  }

  const ALLOWED_DOWNLOAD_HOSTS = ['github.com', 'objects.githubusercontent.com', 'raw.githubusercontent.com'];
  if (!ALLOWED_DOWNLOAD_HOSTS.includes(parsedUrl.hostname)) {
    throw new ManifestValidationError(
      `Download URL domain is not allowed: ${parsedUrl.hostname}. Must be hosted on GitHub Releases.`
    );
  }

  // 7. SHA-256 (64 hex chars)
  if (typeof obj.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(obj.sha256)) {
    throw new ManifestValidationError(
      `Manifest sha256 must be a 64-character hexadecimal string. Received: ${String(obj.sha256)}`
    );
  }

  // 8. Size
  if (typeof obj.size !== 'number' || !Number.isInteger(obj.size) || obj.size <= 0) {
    throw new ManifestValidationError(
      `Manifest size must be a positive integer in bytes. Received: ${String(obj.size)}`
    );
  }

  // 9. Release Notes
  const releaseNotes: ReleaseManifest['releaseNotes'] = {};
  if (obj.releaseNotes && typeof obj.releaseNotes === 'object') {
    const notesObj = obj.releaseNotes as Record<string, unknown>;
    for (const key of ['new', 'improved', 'fixed', 'security'] as const) {
      if (Array.isArray(notesObj[key])) {
        releaseNotes[key] = (notesObj[key] as unknown[])
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim());
      }
    }
  }

  return {
    version: obj.version.trim(),
    channel: obj.channel as UpdateChannel,
    mandatory: obj.mandatory,
    minimumVersion,
    releaseDate: obj.releaseDate.trim(),
    downloadUrl: obj.downloadUrl.trim(),
    sha256: obj.sha256.toLowerCase().trim(),
    size: obj.size,
    releaseNotes,
  };
}
