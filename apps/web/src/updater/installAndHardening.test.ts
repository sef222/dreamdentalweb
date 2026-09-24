import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, writeFileSync, unlinkSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { UpdateManager } from './updateManager';
import { validateChannelIndex, validateReleaseManifest, ManifestValidationError } from './manifestValidator';

describe('OTA Hardening and Installation Lifecycle', () => {
  const tempDir = path.resolve(process.cwd(), 'temp_test_hardening');
  const tempPackage = path.join(tempDir, 'DreamDental-v1.4.0.zip');

  beforeEach(() => {
    if (!existsSync(tempDir)) {
      mkdirSync(tempDir, { recursive: true });
    }
  });

  afterEach(() => {
    if (existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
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

  describe('UpdateManager.applyUpdate validation', () => {
    it('rejects applyUpdate if state is not preparing', () => {
      const manager = UpdateManager.getInstance();
      expect(() => manager.applyUpdate()).toThrow(
        /Cannot apply update from state.*Package must be downloaded and verified first/
      );
    });
  });
});
