import { UpdateManager } from '@/updater/updateManager';
import { getAuthUser, requirePermission } from '../../utils/auth-helper.js';

export async function POST(req: Request) {
  const user = await getAuthUser(req);
  const denied = requirePermission(user, 'settings_access');
  if (denied) return denied;

  const manager = UpdateManager.getInstance();
  try {
    let wait = false;
    let autoInstall = false;
    let mode: 'background' | 'immediate' | undefined = undefined;
    try {
      const body = await req.json();
      wait = Boolean(body?.wait);
      autoInstall = Boolean(body?.autoInstall);
      if (body?.mode === 'immediate' || body?.mode === 'background') {
        mode = body.mode;
      }
    } catch {
      // Default to background non-blocking
    }

    if (wait) {
      const packagePath = await manager.startDownload({ autoInstall, mode });
      return Response.json({
        status: manager.getStatus(),
        packagePath,
      });
    }

    // Trigger asynchronous download in background
    const downloadPromise = manager.startDownload({ autoInstall, mode });
    downloadPromise.catch((err) => {
      console.error('[OTA Background Download Error]:', err);
    });

    return Response.json({
      status: manager.getStatus(),
      started: true,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: message, status: manager.getStatus() },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const user = await getAuthUser(req);
  const denied = requirePermission(user, 'settings_access');
  if (denied) return denied;

  const manager = UpdateManager.getInstance();
  try {
    const body = await req.json();
    const action = body?.action;

    if (action === 'pause') {
      manager.pauseDownload();
      return Response.json({
        status: manager.getStatus(),
        action: 'paused',
      });
    } else if (action === 'resume') {
      const resumePromise = manager.resumeDownload();
      resumePromise.catch((err) => {
        console.error('[OTA Resume Download Error]:', err);
      });
      return Response.json({
        status: manager.getStatus(),
        action: 'resumed',
      });
    }

    return Response.json(
      { error: 'Invalid action. Supported actions are "pause" and "resume".' },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: message, status: manager.getStatus() },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const user = await getAuthUser(req);
  const denied = requirePermission(user, 'settings_access');
  if (denied) return denied;

  const manager = UpdateManager.getInstance();
  manager.cancel();
  return Response.json({
    status: manager.getStatus(),
  });
}
