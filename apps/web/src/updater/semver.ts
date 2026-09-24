export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<string | number>;
  raw: string;
}

const SEMVER_REGEX = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

export function parseSemver(version: string): ParsedSemver | null {
  if (typeof version !== 'string') return null;
  const trimmed = version.trim();
  const match = SEMVER_REGEX.exec(trimmed);
  if (!match) return null;

  const major = parseInt(match[1], 10);
  const minor = parseInt(match[2], 10);
  const patch = parseInt(match[3], 10);

  const prereleaseRaw = match[4];
  const prerelease: Array<string | number> = [];
  if (prereleaseRaw) {
    const parts = prereleaseRaw.split('.');
    for (const part of parts) {
      if (/^\d+$/.test(part)) {
        prerelease.push(parseInt(part, 10));
      } else {
        prerelease.push(part);
      }
    }
  }

  return {
    major,
    minor,
    patch,
    prerelease,
    raw: trimmed,
  };
}

export function isValidSemver(version: string): boolean {
  return parseSemver(version) !== null;
}

export function compareSemver(v1: string, v2: string): number {
  const parsed1 = parseSemver(v1);
  const parsed2 = parseSemver(v2);

  if (!parsed1 && !parsed2) return 0;
  if (!parsed1) return -1;
  if (!parsed2) return 1;

  if (parsed1.major !== parsed2.major) {
    return parsed1.major > parsed2.major ? 1 : -1;
  }
  if (parsed1.minor !== parsed2.minor) {
    return parsed1.minor > parsed2.minor ? 1 : -1;
  }
  if (parsed1.patch !== parsed2.patch) {
    return parsed1.patch > parsed2.patch ? 1 : -1;
  }

  // Pre-release comparison
  // A version with pre-release has lower precedence than normal version:
  // 1.0.0-alpha < 1.0.0
  const hasPre1 = parsed1.prerelease.length > 0;
  const hasPre2 = parsed2.prerelease.length > 0;

  if (hasPre1 && !hasPre2) return -1;
  if (!hasPre1 && hasPre2) return 1;
  if (!hasPre1 && !hasPre2) return 0;

  const len = Math.max(parsed1.prerelease.length, parsed2.prerelease.length);
  for (let i = 0; i < len; i++) {
    const id1 = parsed1.prerelease[i];
    const id2 = parsed2.prerelease[i];

    if (id1 === undefined) return -1;
    if (id2 === undefined) return 1;

    if (id1 === id2) continue;

    const num1 = typeof id1 === 'number';
    const num2 = typeof id2 === 'number';

    if (num1 && num2) {
      return (id1 as number) > (id2 as number) ? 1 : -1;
    }
    if (num1 && !num2) {
      return -1; // numeric has lower precedence than string
    }
    if (!num1 && num2) {
      return 1;
    }
    return String(id1) > String(id2) ? 1 : -1;
  }

  return 0;
}

export function isNewerVersion(current: string, candidate: string): boolean {
  return compareSemver(candidate, current) > 0;
}

export function isVersionBelowMinimum(current: string, minimumVersion?: string): boolean {
  if (!minimumVersion) return false;
  return compareSemver(current, minimumVersion) < 0;
}
