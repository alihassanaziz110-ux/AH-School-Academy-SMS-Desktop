$ErrorActionPreference = "Stop"

Write-Host "Building backend-api..." -ForegroundColor Cyan
Set-Location "$PSScriptRoot\backend-api"
npm run build

Write-Host "Building client-web-mobile..." -ForegroundColor Cyan
Set-Location "$PSScriptRoot\client-web-mobile"
npm run build

Write-Host "Building Windows .exe installer..." -ForegroundColor Cyan
Set-Location "$PSScriptRoot\desktop-shell"
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
npm run build:win

Copy-Item "$PSScriptRoot\desktop-shell\dist-exe\AH School & Academy SMS Setup 1.0.0.exe" "$PSScriptRoot\AH School & Academy SMS Setup 1.0.0.exe" -Force
Write-Host "Done! Updated installer copied to: $PSScriptRoot\AH School & Academy SMS Setup 1.0.0.exe" -ForegroundColor Green
