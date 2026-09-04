import os from "os";

export async function GET() {
  const interfaces = os.networkInterfaces();
  let lanIp = "127.0.0.1";
  
  // Helper to filter out virtual, loopback, or VPN interfaces
  const isVirtualOrVpn = (name) => {
    const lowerName = name.toLowerCase();
    return lowerName.includes('virtual') || 
           lowerName.includes('vmware') || 
           lowerName.includes('vbox') || 
           lowerName.includes('docker') || 
           lowerName.includes('wsl') || 
           lowerName.includes('tailscale') || 
           lowerName.includes('vpn') || 
           lowerName.includes('hyper-v') || 
           lowerName.includes('pseudo');
  };

  // Find a 192.168.x.x, 10.x.x.x, or 172.16-31.x.x IPv4 address
  for (const name of Object.keys(interfaces)) {
    if (isVirtualOrVpn(name)) continue;

    for (const iface of interfaces[name]) {
      if (iface.family === "IPv4" && !iface.internal) {
        if (iface.address.startsWith("192.168.") || iface.address.startsWith("10.") || iface.address.startsWith("172.")) {
          lanIp = iface.address;
          break;
        }
      }
    }
    if (lanIp !== "127.0.0.1") break;
  }

  // Fallback if no 192/10/172 address is found (grab first valid external IPv4)
  if (lanIp === "127.0.0.1") {
    for (const name of Object.keys(interfaces)) {
      if (isVirtualOrVpn(name)) continue;
      for (const iface of interfaces[name]) {
        if (iface.family === "IPv4" && !iface.internal) {
          lanIp = iface.address;
          break;
        }
      }
      if (lanIp !== "127.0.0.1") break;
    }
  }
  
  const port = process.env.PORT || "4000";
  
  return Response.json({
    lanUrl: `http://${lanIp}:${port}`,
    mdnsUrl: `http://dreamdental.local:${port}`
  });
}
