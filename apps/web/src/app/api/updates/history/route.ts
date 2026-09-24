import { UpdateManager } from '@/updater/updateManager';

export async function GET() {
  try {
    const manager = UpdateManager.getInstance();
    const history = manager.getHistory();
    return Response.json({
      history,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}
