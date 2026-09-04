import mdns from 'multicast-dns';
import os from 'os';

function getLocalIpAddress(): string | null {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const iface = interfaces[name];
    if (!iface) continue;
    for (const alias of iface) {
      if (alias.family === 'IPv4' && alias.address !== '127.0.0.1' && !alias.internal) {
        return alias.address;
      }
    }
  }
  return null;
}

export function initMdnsService(domain: string = 'dreamdental.local') {
  const localIp = getLocalIpAddress();
  if (!localIp) {
    console.warn(`[mDNS] No valid local IPv4 address found. Skipping mDNS.`);
    return null;
  }

  let m: ReturnType<typeof mdns> | null = null;

  try {
    m = mdns();
    m.on('query', (query) => {
      const isTarget = query.questions.some(q => q.name === domain && q.type === 'A');
      if (isTarget) {
        m?.respond({ answers: [{ name: domain, type: 'A', ttl: 300, data: localIp }] });
      }
    });

    m.on('error', (err: any) => {
      if (err.code === 'EADDRINUSE') {
        console.warn('[mDNS] Port 5353 is already in use by another service. mDNS discovery may be handled by the OS natively.');
      } else {
        console.error('[mDNS] Error:', err.message);
      }
    });
    
    console.log(`[mDNS] Broadcasting ${domain} at ${localIp}`);
  } catch (err) {
    console.error('[mDNS] Failed to initialize:', err);
  }

  // Return a cleanup function for graceful shutdowns
  return () => {
    if (m) {
      console.log('[mDNS] Shutting down responder...');
      m.destroy();
    }
  };
}
