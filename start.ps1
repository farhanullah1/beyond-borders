# Beyond Borders - one-click start. Opens the server, the website and (if set up) the AI assistant,
# each in its own window, then opens the browser. Run setup.ps1 once before using this.
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$server = Join-Path $root "server"
$client = Join-Path $root "client"
$ai = Join-Path $root "ai-assistant"

function Test-Port([int]$port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}
function Fail([string]$msg) {
    Write-Host "`n$msg" -ForegroundColor Red
    Read-Host "`nPress Enter to close"
    exit 1
}

Write-Host "== Beyond Borders ==" -ForegroundColor Cyan

# Right folder and setup done?
if (-not (Test-Path (Join-Path $server "package.json"))) { Fail "Can't find the server folder next to this file. Put this file in the folder that contains client, server and setup.ps1." }
if (-not (Test-Path (Join-Path $server "node_modules"))) { Fail "Setup hasn't been run yet. Run setup.ps1 first (once)." }
if (-not (Test-Path (Join-Path $client "node_modules"))) { Fail "The website packages are missing. Run setup.ps1 first (once)." }
if (-not (Test-Path (Join-Path $server ".env"))) { Fail "server\.env is missing. Run setup.ps1 first (once)." }

# PostgreSQL running?
$pg = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($pg -and $pg.Status -ne "Running") {
    Write-Host "PostgreSQL is stopped - starting it..." -ForegroundColor Yellow
    try { Start-Service $pg.Name } catch { Fail "PostgreSQL is not running and couldn't be started. Open Services (Win+R, services.msc), find $($pg.Name), right-click > Start. Then try again." }
}

# Already running? Don't start duplicates.
if ((Test-Port 4000) -or (Test-Port 5173)) {
    Write-Host "Beyond Borders already seems to be running. Opening the browser." -ForegroundColor Yellow
    Write-Host "(If it isn't working, double-click 'Stop Beyond Borders' first, then start again.)"
    Start-Process "http://localhost:5173"
    Start-Sleep -Seconds 4
    exit 0
}

function Open-Window([string]$title, [string]$dir, [string]$command) {
    $cmd = "`$Host.UI.RawUI.WindowTitle = '$title - keep this window open'; Set-Location '$dir'; $command"
    Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $cmd -WindowStyle Minimized
}

Write-Host "Starting the server..."
Open-Window "BB server" $server "npm run dev"

$python = Join-Path $ai ".venv\Scripts\python.exe"
if ((Test-Path $python) -and (Test-Path (Join-Path $ai ".env"))) {
    Write-Host "Starting the AI assistant..."
    Open-Window "BB AI assistant" $ai "& '$python' -m uvicorn app.main:app --port 8000"
} else {
    Write-Host "AI assistant not set up - skipping (the rest of the site works without it)." -ForegroundColor DarkGray
}

Write-Host "Starting the website..."
Open-Window "BB website" $client "npm run dev"

# Wait until the server and website answer, then open the browser.
$deadline = (Get-Date).AddSeconds(90)
while ((Get-Date) -lt $deadline -and -not ((Test-Port 4000) -and (Test-Port 5173))) { Start-Sleep -Seconds 1 }
if (-not (Test-Port 4000)) {
    Fail "The server didn't start. Open the minimized 'BB server' window from the taskbar to see the error, and send a screenshot."
}
Start-Process "http://localhost:5173"
Write-Host "`nBeyond Borders is running at http://localhost:5173" -ForegroundColor Green
Write-Host "The windows are minimized in the taskbar. To stop everything, double-click 'Stop Beyond Borders'."
Start-Sleep -Seconds 6
