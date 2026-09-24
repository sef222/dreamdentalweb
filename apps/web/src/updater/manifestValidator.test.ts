import { describe, it, expect } from 'vitest';
import {
  validateChannelIndex,
  validateReleaseManifest,
  ManifestValidationError,
} from './manifestValidator';

describe('Manifest Validator', () => {
  const validManifest = {
    version: '1.4.0',
    channel: 'stable',
    mandatory: false,
    minimumVersion: '1.3.0',
    releaseDate: '2026-09-22',
    downloadUrl: 'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip',
    sha256: 'a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef',
    size: 12345678,
    releaseNotes: {
      new: ['Treatment planning enhancements.'],
      improved: ['Charting responsiveness.'],
      fixed: ['Resolved sync timeout.'],
      security: ['Strict file traversal guard.'],
    },
  };

  it('validates a complete, compliant release manifest', () => {
    const validated = validateReleaseManifest(validManifest);
    expect(validated.version).toBe('1.4.0');
    expect(validated.channel).toBe('stable');
    expect(validated.mandatory).toBe(false);
    expect(validated.minimumVersion).toBe('1.3.0');
    expect(validated.sha256).toBe(validManifest.sha256.toLowerCase());
    expect(validated.releaseNotes.new).toHaveLength(1);
  });

  it('rejects manifest with non-HTTPS downloadUrl', () => {
    const invalid = { ...validManifest, downloadUrl: 'http://insecure.com/package.zip' };
    expect(() => validateReleaseManifest(invalid)).toThrowError(ManifestValidationError);
    expect(() => validateReleaseManifest(invalid)).toThrow(/HTTPS is required|must use HTTPS/);
  });

  it('rejects manifest with invalid channel', () => {
    const invalid = { ...validManifest, channel: 'canary' };
    expect(() => validateReleaseManifest(invalid)).toThrowError(ManifestValidationError);
    expect(() => validateReleaseManifest(invalid)).toThrow(/channel must be "stable" or "beta"/);
  });

  it('rejects manifest with invalid SHA-256 string', () => {
    // Too short
    expect(() =>
      validateReleaseManifest({ ...validManifest, sha256: 'abcdef123' })
    ).toThrowError(ManifestValidationError);

    // Non-hex characters
    expect(() =>
      validateReleaseManifest({
        ...validManifest,
        sha256: 'g1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef',
      })
    ).toThrowError(ManifestValidationError);
  });

  it('rejects manifest with invalid size', () => {
    expect(() => validateReleaseManifest({ ...validManifest, size: -100 })).toThrowError(
      ManifestValidationError
    );
    expect(() => validateReleaseManifest({ ...validManifest, size: 0 })).toThrowError(
      ManifestValidationError
    );
    expect(() => validateReleaseManifest({ ...validManifest, size: 'large' })).toThrowError(
      ManifestValidationError
    );
  });

  it('rejects manifest with missing or invalid version', () => {
    expect(() => validateReleaseManifest({ ...validManifest, version: 'abc' })).toThrowError(
      ManifestValidationError
    );
    const missing = { ...validManifest };
    delete (missing as any).version;
    expect(() => validateReleaseManifest(missing)).toThrowError(ManifestValidationError);
  });

  it('validates channel index correctly', () => {
    const validIndex = {
      version: '1.4.0',
      manifestUrl: 'https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/1.4.0.json',
    };
    const validated = validateChannelIndex(validIndex);
    expect(validated.version).toBe('1.4.0');
    expect(validated.manifestUrl).toBe(validIndex.manifestUrl);
  });

  it('rejects channel index with insecure URL', () => {
    const invalidIndex = {
      version: '1.4.0',
      manifestUrl: 'http://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/1.4.0.json',
    };
    expect(() => validateChannelIndex(invalidIndex)).toThrowError(ManifestValidationError);
  });
});
