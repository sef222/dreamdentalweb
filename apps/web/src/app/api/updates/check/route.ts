import { UpdateManager } from '@/updater/updateManager';
import { getAuthUser, requirePermission } from '../../utils/auth-helper.js';

import { sanitizePublicUpdateStatus } from '../status/route.js';

export async function POST(request: Request) {
  const user = await getAuthUser(request);
  const isPrivileged =
    user &&
    (user.role_name === 'Administrator' ||
      (Array.isArray(user.permissions) && user.permissions.includes('settings_access')));

  try {
    let force = false;
    if (isPrivileged) {
      try {
        const body = await request.json();
        if (body && body.force === true) force = true;
      } catch {
        // Body is optional
      }
    }

    const manager = UpdateManager.getInstance();
    const update = await manager.checkForUpdates(force);
    const rawStatus = manager.getStatus();

    if (isPrivileged) {
      return Response.json({
        status: rawStatus,
        update,
      });
    }

    const publicUpdate = update
      ? {
          version: update.version,
          releaseDate: update.releaseDate,
          critical: update.critical,
          notes: update.notes,
          channel: update.channel,
        }
      : null;

    return Response.json({
      status: sanitizePublicUpdateStatus(rawStatus),
      update: publicUpdate,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: message, status: sanitizePublicUpdateStatus(UpdateManager.getInstance().getStatus()) },
      { status: 500 }
    );
  }
}
