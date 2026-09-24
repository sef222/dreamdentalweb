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
