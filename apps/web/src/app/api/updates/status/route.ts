import { UpdateManager } from '@/updater/updateManager';
import { getAuthUser, requireAuth } from '../../utils/auth-helper.js';

export function sanitizePublicUpdateStatus(status: any) {
  if (!status) return status;
  return {
    state: status.state,
    currentVersion: status.currentVersion,
    channel: status.channel,
    availableUpdate: status.availableUpdate
      ? {
          version: status.availableUpdate.version,
          releaseDate: status.availableUpdate.releaseDate,
          critical: status.availableUpdate.critical,
          notes: status.availableUpdate.notes,
          channel: status.availableUpdate.channel,
        }
      : null,
    progress: status.progress,
    error: status.error,
    lastChecked: status.lastChecked,
    skippedVersion: status.skippedVersion,
    notificationVisible: status.notificationVisible,
    stageMessage: status.stageMessage,
  };
}

export async function GET(req: Request) {
  try {
    const user = await getAuthUser(req);
    const status = UpdateManager.getInstance().getStatus();
    const isPrivileged =
      user &&
      (user.role_name === 'Administrator' ||
        (Array.isArray(user.permissions) && user.permissions.includes('settings_access')));

    if (isPrivileged) {
      return Response.json(status);
    }
    return Response.json(sanitizePublicUpdateStatus(status));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getAuthUser(req);
    const unauthorized = requireAuth(user);
    if (unauthorized) return unauthorized;

    const manager = UpdateManager.getInstance();
    const body = await req.json();
    if (typeof body?.notificationVisible === 'boolean') {
      manager.setNotificationVisible(body.notificationVisible);
    }
    return Response.json({ status: manager.getStatus() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}

