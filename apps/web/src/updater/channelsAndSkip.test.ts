import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, unlinkSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { UpdateManager } from './updateManager';
import type { ReleaseManifest } from './types';

function createMockManifest(version: string, payloadBytes: Buffer): ReleaseManifest {
  const sha256 = createHash('sha256').update(payloadBytes).digest('hex').toLowerCase();
  return {
    version,
    channel: 'stable',
    mandatory: false,
    releaseDate: '2026-09-24',
    downloadUrl: `https://github.com/sef222/dreamdental-releases-ota/releases/download/v${version}/DreamDental-v${version}.zip`,
    sha256,
    size: payloadBytes.length,
    releaseNotes: { new: [`Release ${version}`] },
  };
}

describe('Update Channels & Skipping Logic', () => {
  const configPath = path.resolve(process.cwd(), 'data', 'updater-config.json');
  const resultPath = path.resolve(process.cwd(), 'data', 'updater-result.json');
  const stagedDir = path.resolve(process.cwd(), 'data', 'updates', 'staged');

  beforeEach(() => {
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
    for (const p of [configPath, resultPath]) {
      if (existsSync(p)) {
        try {
          unlinkSync(p);
        } catch {}
      }
    }
    if (existsSync(stagedDir)) {
      try {
        rmSync(stagedDir, { recursive: true, force: true });
      } catch {}
    }
    vi.restoreAllMocks();
  });

  it('manages channel switching between stable and beta', () => {
    const manager = UpdateManager.getInstance();
    manager.setChannel('beta');
    expect(manager.getStatus().channel).toBe('beta');

    manager.setChannel('stable');
    expect(manager.getStatus().channel).toBe('stable');
  });

  it('allows skipping optional updates and prevents skipping mandatory updates', () => {
    const manager = UpdateManager.getInstance();

    // Set mock available update as mandatory
    (manager as any).availableUpdate = {
      version: '1.5.0',
      channel: 'stable',
      mandatory: true,
      releaseDate: '2026-09-22',
      downloadUrl: 'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.5.0/DreamDental-v1.5.0.zip',
      sha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      size: 1000,
      releaseNotes: {},
    };

    expect(() => manager.skipVersion('1.5.0')).toThrow(/Mandatory updates cannot be skipped/);

    // Make it optional
    (manager as any).availableUpdate.mandatory = false;
    manager.skipVersion('1.5.0');
    expect(manager.getStatus().skippedVersion).toBe('1.5.0');
    expect(manager.getStatus().state).toBe('skipped');
  });

  it('blocks skipping if current version is below minimum required version', () => {
    const manager = UpdateManager.getInstance();

    (manager as any).availableUpdate = {
      version: '2.0.0',
      channel: 'stable',
      mandatory: false,
      minimumVersion: '2.0.0', // current version is 1.1.6, so current < minimumVersion
      releaseDate: '2026-09-22',
      downloadUrl: 'https://github.com/sef222/dreamdental-releases-ota/releases/download/v2.0.0/DreamDental-v2.0.0.zip',
      sha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      size: 1000,
      releaseNotes: {},
    };

    expect(() => manager.skipVersion('2.0.0')).toThrow(/minimum version cannot be skipped/);
  });

  it('Regression: 1.1.6 → skip 1.1.7 → offer 1.1.8 → download/install 1.1.8', async () => {
    const manager = UpdateManager.getInstance();
    manager.resetForTests('1.1.6');

    const payload117 = Buffer.from('MOCK_PACKAGE_1_1_7');
    const payload118 = Buffer.from('MOCK_PACKAGE_1_1_8');
    const manifest117 = createMockManifest('1.1.7', payload117);
    const manifest118 = createMockManifest('1.1.8', payload118);

    // 1. Offer 1.1.7 and skip it
    manager.offerUpdate(manifest117);
    expect(manager.getStatus().state).toBe('available');
    manager.skipVersion('1.1.7');
    expect(manager.getStatus().state).toBe('skipped');
    expect(manager.getStatus().skippedVersion).toBe('1.1.7');

    // 2. Offer 1.1.8 -> must transition out of skipped to available and clear stale skippedVersion
    manager.offerUpdate(manifest118);
    expect(manager.getStatus().state).toBe('available');
    expect(manager.getStatus().skippedVersion).toBeNull();
    expect(manager.getStatus().availableUpdate?.version).toBe('1.1.8');

    // 3. Download and stage 1.1.8
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(new Uint8Array(payload118), {
        status: 200,
        headers: { 'Content-Length': String(payload118.length) },
      })
    );

    const stagedPath = await manager.startDownload({ mode: 'background' });
    expect(existsSync(stagedPath)).toBe(true);
    expect(manager.getStatus().state).toBe('staged');
    expect(manager.getStatus().stagedUpdate?.version).toBe('1.1.8');

    // 4. Simulate updater completion for 1.1.8
    manager.handleUpdaterResult({
      outcome: 'SUCCESS',
      currentInstalledVersion: '1.1.6',
      targetVersion: '1.1.8',
      packagePath: stagedPath,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      replacementResult: 'SUCCESS',
      detectedVersion: '1.1.8',
      healthCheckResult: 'PASS',
    });

    expect(manager.getStatus().state).toBe('completed');
    expect(manager.getStatus().currentVersion).toBe('1.1.8');
  });

  it('Regression: 1.1.6 → skip 1.1.7 → offer 1.1.9 → download/install 1.1.9', async () => {
    const manager = UpdateManager.getInstance();
    manager.resetForTests('1.1.6');

    const payload117 = Buffer.from('MOCK_PACKAGE_1_1_7');
    const payload119 = Buffer.from('MOCK_PACKAGE_1_1_9');
    const manifest117 = createMockManifest('1.1.7', payload117);
    const manifest119 = createMockManifest('1.1.9', payload119);

    // 1. Offer 1.1.7 and skip it
    manager.offerUpdate(manifest117);
    manager.skipVersion('1.1.7');
    expect(manager.getStatus().state).toBe('skipped');
    expect(manager.getStatus().skippedVersion).toBe('1.1.7');

    // 2. Offer 1.1.9 -> must transition out of skipped to available
    manager.offerUpdate(manifest119);
    expect(manager.getStatus().state).toBe('available');
    expect(manager.getStatus().skippedVersion).toBeNull();
    expect(manager.getStatus().availableUpdate?.version).toBe('1.1.9');

    // 3. Download and stage 1.1.9
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(new Uint8Array(payload119), {
        status: 200,
        headers: { 'Content-Length': String(payload119.length) },
      })
    );

    const stagedPath = await manager.startDownload({ mode: 'background' });
    expect(existsSync(stagedPath)).toBe(true);
    expect(manager.getStatus().state).toBe('staged');
    expect(manager.getStatus().stagedUpdate?.version).toBe('1.1.9');

    // 4. Complete installation of 1.1.9
    manager.handleUpdaterResult({
      outcome: 'SUCCESS',
      currentInstalledVersion: '1.1.6',
      targetVersion: '1.1.9',
      packagePath: stagedPath,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      replacementResult: 'SUCCESS',
      detectedVersion: '1.1.9',
      healthCheckResult: 'PASS',
    });

    expect(manager.getStatus().state).toBe('completed');
    expect(manager.getStatus().currentVersion).toBe('1.1.9');
  });

  it('Regression: skip current update → newer update appears via checkForUpdates', async () => {
    const manager = UpdateManager.getInstance();
    manager.resetForTests('1.1.6');

    const payload117 = Buffer.from('MOCK_PACKAGE_1_1_7');
    const payload118 = Buffer.from('MOCK_PACKAGE_1_1_8');
    const manifest117 = createMockManifest('1.1.7', payload117);
    const manifest118 = createMockManifest('1.1.8', payload118);

    manager.offerUpdate(manifest117);
    manager.skipVersion('1.1.7');
    expect(manager.getStatus().state).toBe('skipped');

    // Mock checkForUpdates fetching 1.1.8 from remote
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('latest.json')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              version: '1.1.8',
              manifestUrl: 'https://raw.githubusercontent.com/sef222/dreamdental-releases-ota/main/stable/1.1.8.json',
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify(manifest118), { status: 200 }));
    });

    const found = await manager.checkForUpdates(true);
    expect(found?.version).toBe('1.1.8');
    expect(manager.getStatus().state).toBe('available');
    expect(manager.getStatus().skippedVersion).toBeNull();
  });

  it('Regression: restart app after skipping → newer update still works and user can also explicitly download from skipped state', async () => {
    const manager = UpdateManager.getInstance();
    manager.resetForTests('1.1.6');

    const payload117 = Buffer.from('MOCK_PACKAGE_1_1_7');
    const payload118 = Buffer.from('MOCK_PACKAGE_1_1_8');
    const manifest117 = createMockManifest('1.1.7', payload117);
    const manifest118 = createMockManifest('1.1.8', payload118);

    // 1. User skips 1.1.7 and closes app
    manager.offerUpdate(manifest117);
    manager.skipVersion('1.1.7');
    expect(manager.getStatus().state).toBe('skipped');

    // 2. App restarts with persisted config (1.1.7 skipped)
    manager.resetForTests('1.1.6');
    expect(manager.getStatus().state).toBe('skipped');
    expect(manager.getStatus().skippedVersion).toBe('1.1.7');

    // 3. Newer update 1.1.8 is persisted in config or offered after restart -> reconciles to available
    writeFileSync(
      configPath,
      JSON.stringify({
        channel: 'stable',
        skippedVersion: '1.1.7',
        lastChecked: Date.now(),
        lastCheckResult: manifest118,
        stagedUpdate: null,
      }),
      'utf8'
    );
    manager.resetForTests('1.1.6');
    expect(manager.getStatus().state).toBe('available');
    expect(manager.getStatus().skippedVersion).toBeNull();

    // 4. Also verify that even if state is 'skipped' (e.g. user skipped 1.1.8 then clicked Download in background),
    // startDownload transitions cleanly out of 'skipped' into 'downloading' -> 'staged' without throwing "Cannot start download from state: skipped"
    manager.skipVersion('1.1.8');
    expect(manager.getStatus().state).toBe('skipped');

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(new Uint8Array(payload118), {
        status: 200,
        headers: { 'Content-Length': String(payload118.length) },
      })
    );

    const stagedPath = await manager.startDownload({ mode: 'background' });
    expect(existsSync(stagedPath)).toBe(true);
    expect(manager.getStatus().state).toBe('staged');
    expect(manager.getStatus().error).toBeNull();
  });
});

