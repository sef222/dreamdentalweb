import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { UpdateManager } from './updateManager';

describe('Update Channels & Skipping Logic', () => {
  const configPath = path.resolve(process.cwd(), 'data', 'updater-config.json');

  beforeEach(() => {
    if (existsSync(configPath)) {
      try {
        unlinkSync(configPath);
      } catch {}
    }
  });

  afterEach(() => {
    if (existsSync(configPath)) {
      try {
        unlinkSync(configPath);
      } catch {}
    }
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
});
