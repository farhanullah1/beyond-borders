# Beyond Borders - stops the server, website and AI assistant (ports 4000, 5173, 8000).
$stopped = 0
foreach ($port in 4000, 5173, 8000) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        try { Stop-Process -Id $c.OwningProcess -Force -ErrorAction Stop; $stopped++ } catch { }
    }
}
# Close the helper windows opened by start.ps1.
Get-Process powershell -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like "BB *keep this window open*" } | ForEach-Object { Stop-Process -Id $_.Id -Force }
if ($stopped -gt 0) { Write-Host "Beyond Borders stopped." -ForegroundColor Green } else { Write-Host "Nothing was running." }
Start-Sleep -Seconds 3
