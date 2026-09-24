import { UpdateManager } from '@/updater/updateManager';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { version } = body;

    if (!version || typeof version !== 'string') {
      return Response.json({ error: 'Version string is required.' }, { status: 400 });
    }

    const manager = UpdateManager.getInstance();
    manager.skipVersion(version);

    return Response.json({
      status: manager.getStatus(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 400 });
  }
}
