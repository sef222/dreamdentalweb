import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

export class HashVerificationError extends Error {
  constructor(public expected: string, public actual: string) {
    super(
      `SHA-256 hash mismatch! Expected: ${expected.toLowerCase()}, Actual: ${actual.toLowerCase()}`
    );
    this.name = 'HashVerificationError';
  }
}

export async function calculateFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);

    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', (err) => reject(err));
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

export async function verifyFileSha256(filePath: string, expectedSha256: string): Promise<boolean> {
  const normalizedExpected = expectedSha256.trim().toLowerCase();
  const actual = await calculateFileSha256(filePath);

  if (actual !== normalizedExpected) {
    throw new HashVerificationError(normalizedExpected, actual);
  }

  return true;
}
