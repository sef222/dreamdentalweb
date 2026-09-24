import { UpdateManager } from '@/updater/updateManager';

export async function POST() {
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
