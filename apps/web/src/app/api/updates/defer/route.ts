import { UpdateManager } from '@/updater/updateManager';

export async function POST(req: Request) {
  const manager = UpdateManager.getInstance();
  try {
    let installOnRestart = true;
    try {
      const body = await req.json();
      if (typeof body?.installOnRestart === 'boolean') {
        installOnRestart = body.installOnRestart;
      }
    } catch {
      // Default to true
    }

    manager.setInstallOnRestart(installOnRestart);
    return Response.json({
      status: manager.getStatus(),
      installOnRestart,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json(
      { error: message, status: manager.getStatus() },
      { status: 500 }
    );
  }
}
