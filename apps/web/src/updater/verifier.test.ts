import { describe, it, expect, afterEach } from 'vitest';
import { writeFileSync, unlinkSync, existsSync } from 'node:fs';
import path from 'node:path';
import { calculateFileSha256, verifyFileSha256, HashVerificationError } from './verifier';

describe('SHA-256 Verifier', () => {
  const testFilePath = path.resolve(process.cwd(), 'temp_test_hash.bin');

  afterEach(() => {
    if (existsSync(testFilePath)) {
      unlinkSync(testFilePath);
    }
  });

  it('calculates the exact SHA-256 hash of a file', async () => {
    // String "Hello DreamDental OTA" in UTF-8
    const content = 'Hello DreamDental OTA';
    writeFileSync(testFilePath, content, 'utf8');

    // Expected sha256 for "Hello DreamDental OTA":
    // echo -n "Hello DreamDental OTA" | shasum -a 256
    const expectedHash = '8b31cb8db179216eb244fd81b32f571e00a92387e85797337286b39d84097154';
    const calculated = await calculateFileSha256(testFilePath);

    expect(calculated).toBe(expectedHash);
  });

  it('successfully verifies a matching hash (case insensitive)', async () => {
    const content = 'Hello DreamDental OTA';
    writeFileSync(testFilePath, content, 'utf8');

    const upperHash = '8B31CB8DB179216EB244FD81B32F571E00A92387E85797337286B39D84097154';
    const result = await verifyFileSha256(testFilePath, upperHash);
    expect(result).toBe(true);
  });

  it('rejects a mismatched or corrupted hash', async () => {
    const content = 'Hello DreamDental OTA';
    writeFileSync(testFilePath, content, 'utf8');

    const wrongHash = '0000000000000000000000000000000000000000000000000000000000000000';
    await expect(verifyFileSha256(testFilePath, wrongHash)).rejects.toThrowError(
      HashVerificationError
    );
  });
});
