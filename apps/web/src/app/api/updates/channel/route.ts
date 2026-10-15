import { UpdateManager } from '@/updater/updateManager';
import { getAuthUser, requirePermission } from '../../utils/auth-helper.js';

export async function POST(request: Request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, 'settings_access');
  if (denied) return denied;

  try {
    const body = await request.json();
    const { channel } = body;

    if (channel !== 'stable' && channel !== 'beta') {
      return Response.json(
        { error: 'Invalid channel. Allowed channels: "stable", "beta"' },
        { status: 400 }
      );
    }

    const manager = UpdateManager.getInstance();
    manager.setChannel(channel);

    return Response.json({
      status: manager.getStatus(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}
