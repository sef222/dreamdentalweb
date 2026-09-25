import {
  createWriteStream,
  unlinkSync,
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import type { DownloadProgress } from './types';

export interface DownloaderOptions {
  tempDir: string;
  onProgress?: (progress: DownloadProgress) => void;
  onLog?: (message: string, level?: 'info' | 'warn' | 'error') => void;
  signal?: AbortSignal;
  resume?: boolean;
  maxRetries?: number;
  timeoutMs?: number;
  expectedSize?: number;
}

export class DownloadError extends Error {
  constructor(message: string, public statusCode?: number, public isPaused: boolean = false) {
    super(message);
    this.name = 'DownloadError';
  }
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${kb.toFixed(0)} KB`;
}

export async function downloadPackage(
  url: string,
  destinationFileName: string,
  options: DownloaderOptions
): Promise<string> {
  const {
    tempDir,
    onProgress,
    onLog,
    signal,
    resume = true,
    maxRetries = 3,
    timeoutMs = 30000,
    expectedSize = 0,
  } = options;

  if (!existsSync(tempDir)) {
    mkdirSync(tempDir, { recursive: true });
  }

  const targetPath = path.resolve(tempDir, destinationFileName);
  const partPath = `${targetPath}.download`;

  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== 'https:') {
    throw new DownloadError(
      `Insecure download protocol: ${parsedUrl.protocol}. HTTPS is required.`
    );
  }

  let attempt = 0;
  let lastSpeedBytes = 0;
  let lastSpeedTime = Date.now();
  let lastLoggedMilestone = -1;

  while (attempt <= maxRetries) {
    if (signal?.aborted) {
      throw new DownloadError('Download was aborted or paused by user.', undefined, true);
    }

    try {
      let existingBytes = 0;
      if (resume && existsSync(partPath)) {
        try {
          existingBytes = statSync(partPath).size;
        } catch {
          existingBytes = 0;
        }
      }

      const headers: Record<string, string> = {
        'User-Agent': 'DreamDental-OTA-Updater',
      };

      if (existingBytes > 0) {
        headers['Range'] = `bytes=${existingBytes}-`;
        onLog?.(`Resuming partial download from ${formatBytes(existingBytes)} (Range request)...`, 'info');
      } else {
        onLog?.(`Starting download from ${parsedUrl.hostname}...`, 'info');
      }

      const connectController = new AbortController();
      const onUserAbort = () => connectController.abort();
      signal?.addEventListener('abort', onUserAbort, { once: true });
      const connectTimer = setTimeout(() => {
        connectController.abort(new Error(`Download connection timed out after ${Math.round(timeoutMs / 1000)}s.`));
      }, timeoutMs);

      try {
        let response: Response;
        try {
          response = await fetch(url, {
            method: 'GET',
            headers,
            signal: connectController.signal,
          });
        } finally {
          clearTimeout(connectTimer);
        }

        // Handle 416 Range Not Satisfiable (e.g. file already completed or corrupted range)
        if (response.status === 416) {
          if (existsSync(partPath)) {
            try {
              unlinkSync(partPath);
            } catch {
              // Ignore
            }
          }
          attempt++;
          continue;
        }

        if (!response.ok) {
          throw new DownloadError(
            `Download request failed with HTTP ${response.status}: ${response.statusText}`,
            response.status
          );
        }

        if (!response.body) {
          throw new DownloadError('Response body is empty or null.');
        }

        const isPartial = response.status === 206;
        let totalBytes = 0;

        if (isPartial) {
          const contentRange = response.headers.get('content-range');
          if (contentRange) {
            const match = /\/(\d+)$/.exec(contentRange);
            if (match) {
              totalBytes = parseInt(match[1], 10);
            }
          }
          if (!totalBytes) {
            const cl = response.headers.get('content-length');
            totalBytes = existingBytes + (cl ? parseInt(cl, 10) : 0);
          }
          onLog?.(`Server accepted Range resume (HTTP 206 Partial Content).`, 'info');
        } else {
          existingBytes = 0;
          const cl = response.headers.get('content-length');
          totalBytes = cl ? parseInt(cl, 10) : 0;
        }

        if (!totalBytes && expectedSize > 0) {
          totalBytes = expectedSize;
        }

        let bytesDownloaded = existingBytes;
        const fileStream = createWriteStream(partPath, {
          flags: isPartial && existingBytes > 0 ? 'a' : 'w',
        });

        try {
          const reader = response.body.getReader();

          while (true) {
            if (signal?.aborted) {
              await reader.cancel().catch(() => {});
              await new Promise<void>((resolve) => fileStream.end(() => resolve()));
              throw new DownloadError(
                'Download was aborted or paused by user.',
                undefined,
                true
              );
            }

            let readTimer: ReturnType<typeof setTimeout> | null = null;
            const readPromise = reader.read();
            const timeoutPromise = new Promise<never>((_, reject) => {
              readTimer = setTimeout(() => {
                reader.cancel().catch(() => {});
                reject(new DownloadError(`Download stream stalled for more than ${Math.round(timeoutMs / 1000)}s.`));
              }, timeoutMs);
            });

            let readResult: ReadableStreamReadResult<Uint8Array>;
            try {
              readResult = await Promise.race([readPromise, timeoutPromise]);
            } finally {
              if (readTimer) clearTimeout(readTimer);
            }

          const { done, value } = readResult;
          if (done) break;

          if (value) {
            bytesDownloaded += value.length;
            await new Promise<void>((resolve, reject) => {
              fileStream.write(Buffer.from(value), (err) => {
                if (err) reject(err);
                else resolve();
              });
            });

            // Calculate transfer speed
            const now = Date.now();
            const elapsed = (now - lastSpeedTime) / 1000;
            let speedBytesPerSec: number | undefined = undefined;
            if (elapsed >= 0.5) {
              speedBytesPerSec = Math.round((bytesDownloaded - lastSpeedBytes) / elapsed);
              lastSpeedBytes = bytesDownloaded;
              lastSpeedTime = now;
            }

            const percentage =
              totalBytes > 0
                ? Math.min(100, Math.round((bytesDownloaded / totalBytes) * 100))
                : 0;

            if (totalBytes > 0) {
              const milestone = Math.floor(percentage / 25) * 25;
              if (milestone > lastLoggedMilestone && milestone > 0 && milestone < 100) {
                lastLoggedMilestone = milestone;
                onLog?.(
                  `Downloading... ${milestone}% (${formatBytes(bytesDownloaded)} / ${formatBytes(totalBytes)})`,
                  'info'
                );
              }
            }

            if (onProgress) {
              onProgress({
                bytesDownloaded,
                totalBytes,
                percentage,
                speedBytesPerSec,
                isPaused: false,
              });
            }
          }

          if (signal?.aborted) {
            await new Promise<void>((resolve) => fileStream.end(() => resolve()));
            throw new DownloadError(
              'Download was aborted or paused by user.',
              undefined,
              true
            );
          }
        }

        await new Promise<void>((resolve, reject) => {
          fileStream.end((err: Error | null | undefined) => {
            if (err) reject(err);
            else resolve();
          });
        });

        // Promote completed file
        if (existsSync(targetPath)) {
          try {
            unlinkSync(targetPath);
          } catch {
            // Ignore
          }
        }
        renameSync(partPath, targetPath);

        return targetPath;
      } catch (streamError) {
        if (signal?.aborted) {
          try {
            await new Promise<void>((resolve) => fileStream.end(() => resolve()));
          } catch {
            // Ignore
          }
          if (!(streamError instanceof DownloadError && streamError.isPaused)) {
            throw new DownloadError(
              'Download was aborted or paused by user.',
              undefined,
              true
            );
          }
        } else {
          fileStream.destroy();
        }
        throw streamError;
      }
      } finally {
        signal?.removeEventListener('abort', onUserAbort);
      }
    } catch (err: unknown) {
      if (signal?.aborted) {
        if (err instanceof DownloadError && err.isPaused) {
          throw err;
        }
        throw new DownloadError('Download was aborted or paused by user.', undefined, true);
      }
      if (err instanceof DownloadError && err.isPaused) {
        throw err;
      }

      attempt++;
      if (attempt > maxRetries) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new DownloadError(
          `Download failed after ${maxRetries} retry attempts: ${msg}`
        );
      }

      // Exponential backoff before retrying
      const delayMs = Math.min(1000 * Math.pow(2, attempt - 1), 5000);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw new DownloadError(`Download failed after ${maxRetries} retry attempts.`);
}

export function cleanDownloadFiles(tempDir: string, destinationFileName: string): void {
  const targetPath = path.resolve(tempDir, destinationFileName);
  const partPath = `${targetPath}.download`;

  for (const file of [partPath, targetPath]) {
    if (existsSync(file)) {
      try {
        unlinkSync(file);
      } catch {
        // Ignore
      }
    }
  }
}
