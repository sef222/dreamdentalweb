import { describe, it, expect } from 'vitest';
import {
  parseSemver,
  isValidSemver,
  compareSemver,
  isNewerVersion,
  isVersionBelowMinimum,
} from './semver';

describe('SemVer parser and comparator', () => {
  it('parses valid semver strings correctly', () => {
    const v1 = parseSemver('1.4.0');
    expect(v1).toEqual({
      major: 1,
      minor: 4,
      patch: 0,
      prerelease: [],
      raw: '1.4.0',
    });

    const v2 = parseSemver('v2.1.3-beta.2');
    expect(v2).toEqual({
      major: 2,
      minor: 1,
      patch: 3,
      prerelease: ['beta', 2],
      raw: 'v2.1.3-beta.2',
    });
  });

  it('rejects invalid semver formats', () => {
    expect(isValidSemver('invalid')).toBe(false);
    expect(isValidSemver('1.2')).toBe(false);
    expect(isValidSemver('1.2.3.4')).toBe(false);
    expect(isValidSemver('')).toBe(false);
    expect(parseSemver('abc.def.ghi')).toBeNull();
  });

  it('compares identical versions as equal', () => {
    expect(compareSemver('1.4.0', '1.4.0')).toBe(0);
    expect(compareSemver('v1.4.0', '1.4.0')).toBe(0);
    expect(isNewerVersion('1.4.0', '1.4.0')).toBe(false);
  });

  it('detects newer major, minor, and patch versions', () => {
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver('1.4.1', '1.4.0')).toBe(1);
    expect(compareSemver('1.5.0', '1.4.9')).toBe(1);
    expect(isNewerVersion('1.3.2', '1.4.0')).toBe(true);
  });

  it('correctly handles numeric SemVer comparisons avoiding string sorting bugs', () => {
    // 1.10.0 is newer than 1.9.0 (numeric 10 > 9, whereas alphabetical '10' < '9')
    expect(compareSemver('1.10.0', '1.9.0')).toBe(1);
    expect(compareSemver('1.9.0', '1.10.0')).toBe(-1);
    expect(isNewerVersion('1.9.0', '1.10.0')).toBe(true);
    expect(isNewerVersion('1.10.0', '1.9.0')).toBe(false);

    // 1.20.0 > 1.2.0
    expect(compareSemver('1.20.0', '1.2.0')).toBe(1);
    expect(compareSemver('1.1.10', '1.1.9')).toBe(1);
    expect(compareSemver('2.0.0', '1.99.99')).toBe(1);
  });

  it('detects older versions', () => {
    expect(compareSemver('1.3.0', '1.4.0')).toBe(-1);
    expect(isNewerVersion('1.4.0', '1.3.9')).toBe(false);
  });

  it('handles pre-release and beta version ordering properly', () => {
    // 1.5.0-beta.1 < 1.5.0
    expect(compareSemver('1.5.0-beta.1', '1.5.0')).toBe(-1);
    expect(compareSemver('1.5.0', '1.5.0-beta.1')).toBe(1);

    // 1.5.0-beta.1 < 1.5.0-beta.2
    expect(compareSemver('1.5.0-beta.1', '1.5.0-beta.2')).toBe(-1);
    expect(compareSemver('1.5.0-beta.2', '1.5.0-beta.1')).toBe(1);

    // 1.4.0 < 1.5.0-beta.1
    expect(compareSemver('1.4.0', '1.5.0-beta.1')).toBe(-1);
    expect(isNewerVersion('1.4.0', '1.5.0-beta.1')).toBe(true);
  });

  it('evaluates minimum version constraints correctly', () => {
    expect(isVersionBelowMinimum('1.2.0', '1.3.0')).toBe(true);
    expect(isVersionBelowMinimum('1.3.0', '1.3.0')).toBe(false);
    expect(isVersionBelowMinimum('1.4.0', '1.3.0')).toBe(false);
    expect(isVersionBelowMinimum('1.2.0', undefined)).toBe(false);
  });
});
