import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, writeFileSync, unlinkSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { downloadPackage, cleanDownloadFiles } from './downloader';
import { UpdateManager } from './updateManager';
import { UpdateStateMachine } from './updateStateMachine';

describe('True Background OTA Updates', () => {
  const testDir = path.resolve(process.cwd(), 'temp_test_background_ota');
  const tempDownloadDir = path.join(testDir, 'temp');
  const stagedDir = path.join(testDir, 'staged');
  const testFileName = 'DreamDental-v1.5.0.zip';

  beforeEach(() => {
    if (!existsSync(testDir)) {
      mkdirSync(testDir, { recursive: true });
    }
    if (!existsSync(tempDownloadDir)) {
      mkdirSync(tempDownloadDir, { recursive: true });
    }
    if (!existsSync(stagedDir)) {
      mkdirSync(stagedDir, { recursive: true });
    }
  });

  afterEach(() => {
    if (existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
    vi.restoreAllMocks();
  });

  describe('Resumable HTTP Range Downloader', () => {
    it('sends Range header when partial .download file already exists', async () => {
      const partialFile = path.join(tempDownloadDir, `${testFileName}.download`);
      // Create partial file of 100 bytes
      writeFileSync(partialFile, Buffer.alloc(100, 0xaa));

      let capturedHeaders: Record<string, string> = {};

      const mockFetch = vi.fn().mockImplementation((url, options) => {
        capturedHeaders = options.headers || {};
        return Promise.resolve(
          new Response(new Uint8Array(200), {
            status: 206,
            headers: {
              'Content-Range': 'bytes 100-299/300',
              'Content-Length': '200',
            },
          })
        );
      });

      globalThis.fetch = mockFetch;

      const resultPath = await downloadPackage(
        'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.5.0/DreamDental-v1.5.0.zip',
        testFileName,
        {
          tempDir: tempDownloadDir,
          resume: true,
        }
      );

      expect(capturedHeaders['Range']).toBe('bytes=100-');
      expect(existsSync(resultPath)).toBe(true);
      // Total size: 100 existing + 200 appended = 300 bytes
      const finalBuffer = readFileSync(resultPath);
      expect(finalBuffer.length).toBe(300);
    });

    it('handles server returning 200 OK by restarting download cleanly', async () => {
      const partialFile = path.join(tempDownloadDir, `${testFileName}.download`);
      writeFileSync(partialFile, Buffer.alloc(50, 0xbb));

      const mockFetch = vi.fn().mockImplementation(() => {
        return Promise.resolve(
          new Response(new Uint8Array(150), {
            status: 200,
            headers: {
              'Content-Length': '150',
            },
          })
        );
      });

      globalThis.fetch = mockFetch;

      const resultPath = await downloadPackage(
        'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.5.0/DreamDental-v1.5.0.zip',
        testFileName,
        {
          tempDir: tempDownloadDir,
          resume: true,
        }
      );

      const finalBuffer = readFileSync(resultPath);
      expect(finalBuffer.length).toBe(150);
    });

    it('handles 416 Range Not Satisfiable by removing invalid partial file and restarting', async () => {
      const partialFile = path.join(tempDownloadDir, `${testFileName}.download`);
      writeFileSync(partialFile, Buffer.alloc(500, 0xcc));

      let callCount = 0;
      const mockFetch = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          // First attempt returns 416
          return Promise.resolve(new Response(null, { status: 416 }));
        }
        // Second attempt returns fresh 200
        return Promise.resolve(
          new Response(new Uint8Array(80), {
            status: 200,
            headers: { 'Content-Length': '80' },
          })
        );
      });

      globalThis.fetch = mockFetch;

      const resultPath = await downloadPackage(
        'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.5.0/DreamDental-v1.5.0.zip',
        testFileName,
        {
          tempDir: tempDownloadDir,
          resume: true,
        }
      );

      expect(callCount).toBe(2);
      expect(readFileSync(resultPath).length).toBe(80);
    });

    it('preserves partial .download file when download is aborted/paused', async () => {
      const abortController = new AbortController();

      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(64));
          controller.enqueue(new Uint8Array(64));
        },
      });

      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(mockStream, {
          status: 200,
          headers: { 'Content-Length': '200' },
        })
      );

      await expect(
        downloadPackage(
          'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.5.0/DreamDental-v1.5.0.zip',
          testFileName,
          {
            tempDir: tempDownloadDir,
            signal: abortController.signal,
            resume: true,
            onProgress: () => {
              abortController.abort();
            },
          }
        )
      ).rejects.toThrow();

      // The partial file must still exist so the download can resume
      const partialFile = path.join(tempDownloadDir, `${testFileName}.download`);
      expect(existsSync(partialFile)).toBe(true);
    });

    it('cleanDownloadFiles cleans up both completed and partial files', () => {
      const partialFile = path.join(tempDownloadDir, `${testFileName}.download`);
      const completeFile = path.join(tempDownloadDir, testFileName);
      writeFileSync(partialFile, 'partial');
      writeFileSync(completeFile, 'complete');

      cleanDownloadFiles(tempDownloadDir, testFileName);

      expect(existsSync(partialFile)).toBe(false);
      expect(existsSync(completeFile)).toBe(false);
    });
  });

  describe('Staging & Install Deferral (installOnRestart)', () => {
    it('manages 16-state transitions for pausing, resuming, staging, and deferral', () => {
      const sm = new UpdateStateMachine('idle');

      sm.transitionTo('checking');
      sm.transitionTo('available');
      sm.transitionTo('downloading');

      // Pause & Resume flow
      expect(sm.canTransitionTo('download_paused')).toBe(true);
      sm.transitionTo('download_paused');
      expect(sm.getState()).toBe('download_paused');

      expect(sm.canTransitionTo('downloading')).toBe(true);
      sm.transitionTo('downloading');
      expect(sm.getState()).toBe('downloading');

      // Verification & Staging
      sm.transitionTo('verifying');
      sm.transitionTo('verified');
      sm.transitionTo('staged');
      expect(sm.getState()).toBe('staged');

      // Deferral to restart
      expect(sm.canTransitionTo('waiting_for_install')).toBe(true);
      sm.transitionTo('waiting_for_install');
      expect(sm.getState()).toBe('waiting_for_install');

      // Direct installation trigger
      expect(sm.canTransitionTo('preparing')).toBe(true);
      sm.transitionTo('preparing');
      sm.transitionTo('installing');
      sm.transitionTo('health_check');
      sm.transitionTo('completed');
      expect(sm.getState()).toBe('completed');
    });

    it('enforces that deferral requires an active staged update', () => {
      const manager = UpdateManager.getInstance();

      // Calling setInstallOnRestart without a staged update throws descriptive error
      expect(() => manager.setInstallOnRestart(true)).toThrow(
        /No staged update available to schedule for restart/
      );
    });
  });
});
