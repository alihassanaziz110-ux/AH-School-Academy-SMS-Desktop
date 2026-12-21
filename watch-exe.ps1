# Watches client-web-mobile/src and desktop-shell/main.js and auto-rebuilds the .exe installer on changes
$root = $PSScriptRoot
$watchPaths = @(
  "$root\client-web-mobile\src",
  "$root\desktop-shell\main.js"
)

Write-Host "Watching for changes to auto-update AH School & Academy SMS Setup 1.0.0.exe..." -ForegroundColor Green
Write-Host "Press Ctrl+C to stop." -ForegroundColor Yellow

$lastBuild = Get-Date
$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = "$root\client-web-mobile\src"
$watcher.IncludeSubdirectories = $true
$watcher.EnableRaisingEvents = $true

while ($true) {
  $result = $watcher.WaitForChanged([System.IO.WatcherChangeTypes]::All, 2000)
  if (-not $result.TimedOut) {
    $now = Get-Date
    if (($now - $lastBuild).TotalSeconds -ge 5) {
      Write-Host "Change detected ($($result.Name)). Rebuilding .exe..." -ForegroundColor Cyan
      & "$root\build-exe.ps1"
      $lastBuild = Get-Date
    }
  }
}
