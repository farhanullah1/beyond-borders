# Beyond Borders - Module 1 one-step setup (Windows PowerShell)
# Run from the beyond_borders_v2 folder:  powershell -ExecutionPolicy Bypass -File .\setup.ps1
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

Write-Host "`n== Checking Node.js ==" -ForegroundColor Cyan
node -v; npm -v

$server = Join-Path $root "server"
$envFile = Join-Path $server ".env"

if (-not (Test-Path $envFile)) {
    Write-Host "`n== Creating server\.env ==" -ForegroundColor Cyan
    $pgUser = Read-Host "PostgreSQL user (press Enter for 'postgres')"
    if (-not $pgUser) { $pgUser = "postgres" }
    $pgPass = Read-Host "PostgreSQL password (the one you use in pgAdmin)" -AsSecureString
    $pgPassPlain = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgPass))
    $pgPassEnc = [Uri]::EscapeDataString($pgPassPlain)
    $demo = Read-Host "Choose a password for the demo student ali.khan@example.com"
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $secret = [Convert]::ToBase64String($bytes)
    @"
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://${pgUser}:${pgPassEnc}@localhost:5432/beyond_borders
SECRET_KEY=$secret
CLIENT_ORIGIN=http://localhost:5173
DEMO_STUDENT_PASSWORD=$demo
"@ | Set-Content -Path $envFile -Encoding ascii
    Write-Host "Created server\.env (keep this file private)."
} else {
    Write-Host "`nserver\.env already exists - keeping it." -ForegroundColor Yellow
}

Set-Location $server
Write-Host "`n== Installing server packages ==" -ForegroundColor Cyan
npm install
Write-Host "`n== Creating database tables (creates the beyond_borders database if missing) ==" -ForegroundColor Cyan
npx prisma migrate dev --name init_module1
Write-Host "`n== Adding demo student ==" -ForegroundColor Cyan
npm run seed
Write-Host "`n== Running tests ==" -ForegroundColor Cyan
npm test

Set-Location (Join-Path $root "client")
Write-Host "`n== Installing client packages ==" -ForegroundColor Cyan
npm install

Write-Host "`n== Starting server and client in two new windows ==" -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$server'; npm run dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$(Join-Path $root 'client')'; npm run dev"
Start-Sleep -Seconds 6
Start-Process "http://localhost:5173"
Write-Host "`nDone. The app should open at http://localhost:5173" -ForegroundColor Green
