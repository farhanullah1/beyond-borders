# Beyond Borders - one-step setup and update (Windows PowerShell)
# Run from the beyond_borders_v2 folder:  powershell -ExecutionPolicy Bypass -File .\setup.ps1
# Safe to run again after an update: existing settings are kept, only new ones are added.
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$server = Join-Path $root "server"
$client = Join-Path $root "client"
$ai = Join-Path $root "ai-assistant"
$envFile = Join-Path $server ".env"

function New-Secret([int]$bytes = 48) {
    $b = New-Object byte[] $bytes
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    return [Convert]::ToBase64String($b).Replace("+", "-").Replace("/", "_").TrimEnd("=")
}

function Get-EnvValue([string]$file, [string]$key) {
    if (-not (Test-Path $file)) { return $null }
    $line = Get-Content $file | Where-Object { $_ -match "^\s*$key\s*=" } | Select-Object -First 1
    if ($line) { return ($line -split "=", 2)[1].Trim() } else { return $null }
}

function Set-EnvValue([string]$file, [string]$key, [string]$value) {
    # Adds the key if missing; replaces it only if it is currently empty.
    $lines = @()
    if (Test-Path $file) { $lines = @(Get-Content $file) }
    $found = $false
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match "^\s*$key\s*=") {
            $found = $true
            if ((($lines[$i] -split "=", 2)[1]).Trim() -eq "") { $lines[$i] = "$key=$value" }
        }
    }
    if (-not $found) { $lines += "$key=$value" }
    Set-Content -Path $file -Value $lines -Encoding ascii
}

Write-Host "`n== Checking Node.js ==" -ForegroundColor Cyan
node -v; npm -v

# ---------------------------------------------------------------- server settings
if (-not (Test-Path $envFile)) {
    Write-Host "`n== Creating server\.env ==" -ForegroundColor Cyan
    $pgUser = Read-Host "PostgreSQL user (press Enter for 'postgres')"
    if (-not $pgUser) { $pgUser = "postgres" }
    $pgPass = Read-Host "PostgreSQL password (the one you use in pgAdmin)" -AsSecureString
    $pgPassPlain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgPass))
    $pgPassEnc = [Uri]::EscapeDataString($pgPassPlain)
    $demo = Read-Host "Choose a password for the demo student ali.khan@example.com"
    @(
        "NODE_ENV=development",
        "PORT=4000",
        "DATABASE_URL=postgresql://${pgUser}:${pgPassEnc}@localhost:5432/beyond_borders",
        "SECRET_KEY=$(New-Secret)",
        "CLIENT_ORIGIN=http://localhost:5173",
        "DEMO_STUDENT_PASSWORD=$demo"
    ) | Set-Content -Path $envFile -Encoding ascii
    Write-Host "Created server\.env (keep this file private)."
} else {
    Write-Host "`nserver\.env already exists - keeping your settings." -ForegroundColor Yellow
}
# Settings added by later modules (only filled in if missing).
Set-EnvValue $envFile "MODERATOR_EMAILS" ""
Set-EnvValue $envFile "SEED_DEMO_DATA" "true"
Set-EnvValue $envFile "AI_SERVICE_URL" ""
Set-EnvValue $envFile "AI_SERVICE_TOKEN" ""

# Admin console: the email typed here becomes the first admin when that account logs in.
if (-not (Get-EnvValue $envFile "ADMIN_EMAILS")) {
    $adminEmail = Read-Host "`nEmail for the first ADMIN account (the one you sign up with). Press Enter to skip"
    Set-EnvValue $envFile "ADMIN_EMAILS" $adminEmail.Trim().ToLower()
}

# ---------------------------------------------------------------- server
Set-Location $server
Write-Host "`n== Installing server packages ==" -ForegroundColor Cyan
npm install
Write-Host "`n== Updating database tables ==" -ForegroundColor Cyan
# "db push" adds new tables and columns and keeps existing data. It never resets the database;
# if a change would lose data it stops and says so instead.
npx prisma db push
if ($LASTEXITCODE -ne 0) {
    Write-Host "Database update stopped. Nothing was deleted. Send a screenshot of the message above." -ForegroundColor Red
    Read-Host "Press Enter to close"
    exit 1
}
Write-Host "`n== Loading data (countries, universities, scholarships, guides, visas, community) ==" -ForegroundColor Cyan
npm run seed
Write-Host "`n== Running server tests ==" -ForegroundColor Cyan
npm test

# ---------------------------------------------------------------- client
Set-Location $client
Write-Host "`n== Installing client packages ==" -ForegroundColor Cyan
npm install

# ---------------------------------------------------------------- AI assistant (optional)
$startAi = $false
$answer = Read-Host "`nSet up the AI assistant too? It needs Python 3.11 or newer. (y/N)"
if ($answer -match "^[yY]") {
    # Windows has a fake "python" shortcut that only opens the Microsoft Store, so check that
    # Python actually runs and reports a version, instead of just checking the name exists.
    $pythonOk = $false
    try {
        $ver = (& python --version 2>&1) | Out-String
        if ($LASTEXITCODE -eq 0 -and $ver -match "Python 3\.(\d+)" -and [int]$Matches[1] -ge 11) { $pythonOk = $true }
    } catch { $pythonOk = $false }
    if (-not $pythonOk) {
        Write-Host "Python 3.11 or newer wasn't found, so the AI assistant is skipped for now." -ForegroundColor Yellow
        Write-Host "To add it later: install Python from python.org (tick 'Add python.exe to PATH'), then run this script again." -ForegroundColor Yellow
    } else {
        Set-Location $ai
        if (-not (Test-Path ".venv")) { python -m venv .venv }
        Write-Host "`n== Installing AI assistant packages ==" -ForegroundColor Cyan
        .\.venv\Scripts\pip install -r requirements-dev.txt

        $aiEnv = Join-Path $ai ".env"
        $token = Get-EnvValue $envFile "AI_SERVICE_TOKEN"
        if (-not $token) { $token = New-Secret 32 }
        Set-EnvValue $aiEnv "DATABASE_URL" (Get-EnvValue $envFile "DATABASE_URL")
        Set-EnvValue $aiEnv "AI_SERVICE_TOKEN" $token
        Set-EnvValue $aiEnv "XAI_BASE_URL" "https://api.x.ai/v1"
        if (-not (Get-EnvValue $aiEnv "XAI_API_KEY")) {
            $key = Read-Host "Grok (xAI) API key - press Enter to skip and run without AI writing" -AsSecureString
            $keyPlain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($key))
            Set-EnvValue $aiEnv "XAI_API_KEY" $keyPlain
            if ($keyPlain) {
                $model = Read-Host "Grok model id (copy one from console.x.ai, e.g. the latest grok model)"
                Set-EnvValue $aiEnv "XAI_MODEL" $model
            } else {
                Set-EnvValue $aiEnv "XAI_MODEL" ""
            }
        }
        Set-EnvValue $envFile "AI_SERVICE_URL" "http://localhost:8000"
        Set-EnvValue $envFile "AI_SERVICE_TOKEN" $token

        Write-Host "`n== Running AI assistant tests (including the real database) ==" -ForegroundColor Cyan
        $env:TEST_DATABASE_URL = Get-EnvValue $aiEnv "DATABASE_URL"
        .\.venv\Scripts\python -m pytest -q
        Remove-Item Env:\TEST_DATABASE_URL
        $startAi = $true
    }
}

# ---------------------------------------------------------------- start everything
# Stop anything from an earlier run first, so setup never leaves duplicate servers behind.
Write-Host "`n== Starting the app ==" -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "stop.ps1")
& (Join-Path $PSScriptRoot "start.ps1")
Write-Host "`nSetup finished. From now on, just double-click 'Start Beyond Borders' to run the app," -ForegroundColor Green
Write-Host "and 'Stop Beyond Borders' when you're done. You only need setup again after an update." -ForegroundColor Green
