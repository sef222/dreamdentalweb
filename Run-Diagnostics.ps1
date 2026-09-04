param(
    [switch]$Fix
)

Write-Host "--- Dream Dental Network Diagnostics ---" -ForegroundColor Cyan

# 1. Check if ports 80 and 4000 are blocked or in use by another PID
Write-Host "`n1. Port Availability (80 & 4000):" -ForegroundColor Yellow
$port80 = Get-NetTCPConnection -LocalPort 80 -ErrorAction SilentlyContinue
$port4000 = Get-NetTCPConnection -LocalPort 4000 -ErrorAction SilentlyContinue

if ($port80) { 
    $pids = $port80.OwningProcess -join ', '
    Write-Host "WARNING: Port 80 is currently in use by PID(s): $pids" -ForegroundColor Red
    if ($pids -contains 4) {
        Write-Host "NOTE: PID 4 is 'System'. This usually means IIS (W3SVC), SQL Reporting Services, or another Windows http.sys listener is hogging the port." -ForegroundColor Red
    }
} else { 
    Write-Host "OK: Port 80 is available/listening via portproxy or internal proxy." -ForegroundColor Green 
}

if ($port4000) { 
    Write-Host "OK: Port 4000 is in use by PID(s): $($port4000.OwningProcess -join ', ')" -ForegroundColor Green 
} else { 
    Write-Host "WARNING: Nothing is listening on Port 4000 (Is the Node server running?)" -ForegroundColor Red 
}

# 2. Check Portproxy Rules
Write-Host "`n2. Portproxy Rules Registration:" -ForegroundColor Yellow
$proxy = netsh interface portproxy show v4tov4 | Out-String
if ($proxy -match "80.*4000") { 
    Write-Host "OK: Portproxy rule (80 -> 4000) is registered." -ForegroundColor Green 
} else { 
    Write-Host "WARNING: No valid portproxy rule found." -ForegroundColor Red 
}

# 3. Check mDNS Resolution
Write-Host "`n3. Local mDNS Resolution (dreamdental.local):" -ForegroundColor Yellow
try {
    $ip = [System.Net.Dns]::GetHostAddresses("dreamdental.local") | Select-Object -First 1
    Write-Host "OK: dreamdental.local resolves to IP: $($ip.IPAddressToString)" -ForegroundColor Green
} catch {
    Write-Host "WARNING: Could not resolve dreamdental.local. Ensure the server is running and multicast-dns is broadcasting." -ForegroundColor Red
}

# 4. Automated Fix
if ($Fix) {
    Write-Host "`n--- Applying Fixes ---" -ForegroundColor Magenta
    
    Write-Host "1. Restarting IP Helper Service (iphlpsvc)..." -ForegroundColor Cyan
    sc.exe config iphlpsvc start=auto | Out-Null
    Stop-Service -Name iphlpsvc -Force -ErrorAction SilentlyContinue
    Start-Service -Name iphlpsvc -ErrorAction SilentlyContinue

    Write-Host "2. Flushing existing portproxy rules..." -ForegroundColor Cyan
    netsh interface portproxy reset

    Write-Host "3. Re-applying Port 80 -> Port 4000 proxy rule..." -ForegroundColor Cyan
    netsh interface portproxy add v4tov4 listenport=80 listenaddress=0.0.0.0 connectport=4000 connectaddress=127.0.0.1
    
    Write-Host "Fix applied. Please check if the site is now accessible." -ForegroundColor Green
} else {
    Write-Host "`nTip: Run this script with the '-Fix' flag to attempt automatic remediation of proxy issues." -ForegroundColor DarkGray
}

Write-Host "`nDiagnostics Complete." -ForegroundColor Cyan
