import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { UpdateManager } from './updateManager';
import { CURRENT_VERSION, OTA_BASE_RAW_URL, OTA_REPO_OWNER, OTA_REPO_NAME } from '../config/version';
import type { ReleaseManifest } from './types';

describe('Updater Manifest URL Construction & Error Handling', () => {
  let manager: UpdateManager;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    manager = UpdateManager.getInstance();
    manager.resetForTests(CURRENT_VERSION);
    manager.setChannel('stable');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe('1. Manifest URL Construction', () => {
    it('constructs correct channel index URL for stable channel', () => {
      const url = manager.getChannelIndexUrl('stable');
      expect(url).toBe(`${OTA_BASE_RAW_URL}/stable/latest.json`);
      expect(url).toContain('https://raw.githubusercontent.com');
      expect(url).toContain('/stable/latest.json');
    });

    it('constructs correct channel index URL for beta channel', () => {
      const url = manager.getChannelIndexUrl('beta');
      expect(url).toBe(`${OTA_BASE_RAW_URL}/beta/latest.json`);
      expect(url).toContain('/beta/latest.json');
    });

    it('appends cache-busting timestamp parameter when provided', () => {
      const t = 1729110000000;
      const url = manager.getChannelIndexUrl('stable', t);
      expect(url).toBe(`${OTA_BASE_RAW_URL}/stable/latest.json?t=${t}`);
    });

    it('constructs immutable version manifest URL for specific versions', () => {
      const url = manager.getManifestUrl('1.2.1', 'stable');
      expect(url).toBe(`${OTA_BASE_RAW_URL}/stable/1.2.1.json`);
    });

    it('constructs immutable version manifest URL for beta versions with timestamp', () => {
      const t = 1729110000000;
      const url = manager.getManifestUrl('1.3.0-beta.1', 'beta', t);
      expect(url).toBe(`${OTA_BASE_RAW_URL}/beta/1.3.0-beta.1.json?t=${t}`);
    });
  });

  describe('2. Successful Manifest Retrieval', () => {
    it('successfully retrieves and validates channel index and version manifest', async () => {
      const mockManifest: ReleaseManifest = {
        version: '1.2.1',
        channel: 'stable',
        mandatory: false,
        releaseDate: '2026-09-25',
        downloadUrl: 'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.2.1/DreamDental-v1.2.1.zip',
        sha256: '8f95cd4732154285f951a493b8674fcfc28172148240c73cd44797fd71916e0f',
        size: 238506403,
        releaseNotes: { new: ['Version 1.2.1'] },
      };

      globalThis.fetch = vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('latest.json')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                version: '1.2.1',
                manifestUrl: `${OTA_BASE_RAW_URL}/stable/1.2.1.json`,
              }),
              { status: 200 }
            )
          );
        }
        if (String(url).includes('1.2.1.json')) {
          return Promise.resolve(new Response(JSON.stringify(mockManifest), { status: 200 }));
        }
        return Promise.resolve(new Response('Not Found', { status: 404 }));
      });

      const update = await manager.checkForUpdates(true);
      expect(update).not.toBeNull();
      expect(update?.version).toBe('1.2.1');
      expect(manager.getStatus().state).toBe('available');
      expect(manager.getStatus().currentVersion).toBe(CURRENT_VERSION);
    });
  });

  describe('3. Missing Manifest Handling (HTTP 404)', () => {
    it('throws a descriptive error when channel latest.json returns HTTP 404 without modifying application', async () => {
      manager.setChannel('beta');

      globalThis.fetch = vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('latest.json')) {
          return Promise.resolve(new Response('Not Found', { status: 404, statusText: 'Not Found' }));
        }
        return Promise.resolve(new Response('Not Found', { status: 404 }));
      });

      const initialVersion = manager.getStatus().currentVersion;

      await expect(manager.checkForUpdates(true)).rejects.toThrow(
        /Update manifest not found for "beta" channel \(HTTP 404\)/
      );

      const status = manager.getStatus();
      expect(status.state).toBe('failed');
      expect(status.error).toContain('Update manifest not found for "beta" channel (HTTP 404)');
      // Confirm running version was not mutated
      expect(status.currentVersion).toBe(initialVersion);
      expect(status.availableUpdate).toBeNull();
    });

    it('throws a descriptive error when version manifest returns HTTP 404', async () => {
      globalThis.fetch = vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('latest.json')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                version: '1.3.0',
                manifestUrl: `${OTA_BASE_RAW_URL}/stable/1.3.0.json`,
              }),
              { status: 200 }
            )
          );
        }
        // Manifest file missing
        return Promise.resolve(new Response('Not Found', { status: 404 }));
      });

      await expect(manager.checkForUpdates(true)).rejects.toThrow(
        /Version manifest not found for v1.3.0 on "stable" channel \(HTTP 404\)/
      );

      const status = manager.getStatus();
      expect(status.state).toBe('failed');
      expect(status.error).toContain('Version manifest not found for v1.3.0 on "stable" channel (HTTP 404)');
    });
  });

  describe('4. HTTP & Network Error Handling', () => {
    it('handles server HTTP 500 error gracefully', async () => {
      globalThis.fetch = vi.fn().mockImplementation((url: string) => {
        return Promise.resolve(new Response('Internal Server Error', { status: 500 }));
      });

      await expect(manager.checkForUpdates(true)).rejects.toThrow(/HTTP 500/);
      expect(manager.getStatus().state).toBe('failed');
    });

    it('handles network disconnect or fetch rejection', async () => {
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network connection failed'));

      await expect(manager.checkForUpdates(true)).rejects.toThrow('Network connection failed');
      expect(manager.getStatus().state).toBe('failed');
      expect(manager.getStatus().error).toBe('Network connection failed');
    });

    it('preserves existing installation and allows safe retries after error', async () => {
      // Step 1: Encounter error
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('Temporary gateway timeout'));
      await expect(manager.checkForUpdates(true)).rejects.toThrow('Temporary gateway timeout');
      expect(manager.getStatus().state).toBe('failed');

      // Step 2: Retry succeeds
      const mockManifest: ReleaseManifest = {
        version: '1.2.1',
        channel: 'stable',
        mandatory: false,
        releaseDate: '2026-09-25',
        downloadUrl: 'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.2.1/DreamDental-v1.2.1.zip',
        sha256: '8f95cd4732154285f951a493b8674fcfc28172148240c73cd44797fd71916e0f',
        size: 238506403,
        releaseNotes: { new: ['Version 1.2.1'] },
      };

      globalThis.fetch = vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('latest.json')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                version: '1.2.1',
                manifestUrl: `${OTA_BASE_RAW_URL}/stable/1.2.1.json`,
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify(mockManifest), { status: 200 }));
      });

      const retryResult = await manager.checkForUpdates(true);
      expect(retryResult?.version).toBe('1.2.1');
      expect(manager.getStatus().state).toBe('available');
      expect(manager.getStatus().error).toBeNull();
    });
  });
});
