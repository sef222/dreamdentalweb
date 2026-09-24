import { UpdateManager } from '@/updater/updateManager';

export async function POST(request: Request) {
  try {
    let force = false;
    try {
      const body = await request.json();
      if (body && body.force === true) force = true;
    } catch {
      // Body is optional
    }

    const manager = UpdateManager.getInstance();
    const update = await manager.checkForUpdates(force);
    return Response.json({
      status: manager.getStatus(),
      update,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message, status: UpdateManager.getInstance().getStatus() }, { status: 500 });
  }
}
