import { UpdateManager } from '@/updater/updateManager';

export async function GET() {
  try {
    const status = UpdateManager.getInstance().getStatus();
    return Response.json(status);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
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

