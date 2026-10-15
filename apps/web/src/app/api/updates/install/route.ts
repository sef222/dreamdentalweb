import { UpdateManager } from '@/updater/updateManager';
import { getAuthUser, requirePermission } from '../../utils/auth-helper.js';

export async function POST(req: Request) {
  const user = await getAuthUser(req);
  const denied = requirePermission(user, 'settings_access');
  if (denied) return denied;

  const manager = UpdateManager.getInstance();
  try {
    const result = manager.applyUpdate();
    return Response.json({
      success: true,
      status: manager.getStatus(),
      message: result.message || 'Updater started successfully.',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: message, status: manager.getStatus() },
      { status: 500 }
    );
  }
}
