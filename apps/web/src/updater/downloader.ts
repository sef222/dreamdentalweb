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
  signal?: AbortSignal;
  resume?: boolean;
  maxRetries?: number;
}

export class DownloadError extends Error {
  constructor(message: string, public statusCode?: number, public isPaused: boolean = false) {
    super(message);
    this.name = 'DownloadError';
  }
}

export async function downloadPackage(
  url: string,
  destinationFileName: string,
  options: DownloaderOptions
): Promise<string> {
  const { tempDir, onProgress, signal, resume = true, maxRetries = 3 } = options;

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
      }

      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal,
      });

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
      } else {
        existingBytes = 0;
        const cl = response.headers.get('content-length');
        totalBytes = cl ? parseInt(cl, 10) : 0;
      }

      let bytesDownloaded = existingBytes;
      const fileStream = createWriteStream(partPath, {
        flags: isPartial && existingBytes > 0 ? 'a' : 'w',
      });

      try {
        const reader = response.body.getReader();

        while (true) {
          const { done, value } = await reader.read();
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
        } else {
          fileStream.destroy();
        }
        throw streamError;
      }
    } catch (err: unknown) {
      if (signal?.aborted || (err instanceof DownloadError && err.isPaused)) {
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
