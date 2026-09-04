import net from "node:net";

export async function GET() {
  const isOnline = await new Promise((resolve) => {
    let resolved = false;

    // Check Cloudflare DNS (1.1.1.1:53) and Google DNS (8.8.8.8:53)
    const socket = net.createConnection({ host: "1.1.1.1", port: 53, timeout: 1200 }, () => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve(true);
      }
    });

    socket.on("error", () => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        // Fallback check Google DNS
        const backupSocket = net.createConnection({ host: "8.8.8.8", port: 53, timeout: 1200 }, () => {
          backupSocket.destroy();
          resolve(true);
        });
        backupSocket.on("error", () => {
          backupSocket.destroy();
          resolve(false);
        });
        backupSocket.on("timeout", () => {
          backupSocket.destroy();
          resolve(false);
        });
      }
    });

    socket.on("timeout", () => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve(false);
      }
    });
  });

  return Response.json(
    { online: isOnline, timestamp: Date.now() },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
