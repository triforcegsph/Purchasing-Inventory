<#
.SYNOPSIS
  Starts Flutter in Hot Reload debug mode on a connected physical Android phone (wireless or USB),
  automatically configuring the backend API URL.

.PARAMETER Target
  Which backend the phone connects to:
    - local      (default) Auto-detects this laptop's Wi-Fi IPv4 -> http://<LAPTOP-IP>:4000
    - office     Office LAN server -> http://192.168.100.200:4000
    - cloudflare Deployed Cloudflare HTTPS -> https://arrival-row-scale-par.trycloudflare.com

.PARAMETER DeviceId
  Optional Flutter/ADB device ID. If omitted, automatically selects the first connected physical Android device.

.PARAMETER StartBackend
  When using -Target local, also opens the auto-restarting backend ('npm run dev:server') in a separate PowerShell window if port 4000 is not already listening.

.EXAMPLE
  .\scripts\dev-mobile.ps1 -StartBackend
  .\scripts\dev-mobile.ps1 -Target office
  .\scripts\dev-mobile.ps1 -Target cloudflare
#>
param(
  [ValidateSet("local", "office", "cloudflare")]
  [string]$Target = "local",
  [string]$DeviceId = "",
  [switch]$StartBackend
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$appDir = Join-Path $repoRoot "android-app"
$flutter = "C:\src\flutter\bin\flutter.bat"
if (-not (Test-Path $flutter)) {
  $flutterCmd = Get-Command flutter -ErrorAction SilentlyContinue
  if ($flutterCmd) { $flutter = $flutterCmd.Source }
}
if (-not (Test-Path $flutter)) {
  Write-Error "Flutter SDK not found at C:\src\flutter\bin\flutter.bat or in PATH."
  exit 1
}

$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
if (-not (Test-Path $adb)) {
  $adbCmd = Get-Command adb -ErrorAction SilentlyContinue
  if ($adbCmd) { $adb = $adbCmd.Source }
}

if (-not $env:JAVA_HOME -and (Test-Path "C:\Program Files\Android\Android Studio\jbr")) {
  $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
}

function Get-LaptopWifiIp {
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object {
      $_.IPAddress -notlike '127.*' -and
      $_.IPAddress -notlike '169.254.*' -and
      $_.PrefixOrigin -ne 'WellKnown'
    }
  $wifi = $ips | Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Wireless|WLAN' } | Select-Object -First 1
  if ($wifi) { return $wifi.IPAddress }
  $first = $ips | Select-Object -First 1
  if ($first) { return $first.IPAddress }
  return "127.0.0.1"
}

switch ($Target) {
  "local" {
    $lanIp = Get-LaptopWifiIp
    $apiUrl = "http://${lanIp}:4000"
  }
  "office" {
    $apiUrl = "http://192.168.100.200:4000"
  }
  "cloudflare" {
    $apiUrl = "https://arrival-row-scale-par.trycloudflare.com"
  }
}

Write-Host ""
Write-Host "=== Purchasing & Inventory — Mobile Live Dev (Hot Reload) ===" -ForegroundColor Cyan
Write-Host "Environment : development (Flutter Debug + Hot Reload)" -ForegroundColor Gray
Write-Host "API Target  : $Target ($apiUrl)" -ForegroundColor Green

if ($Target -eq "local") {
  $backendUp = $false
  try {
    $h = Invoke-RestMethod -Uri "http://127.0.0.1:4000/api/health" -TimeoutSec 2
    if ($h.status -eq "ok") { $backendUp = $true }
  } catch {
    $backendUp = $false
  }

  if (-not $backendUp) {
    if ($StartBackend) {
      Write-Host "Starting auto-restarting backend (npm run dev:server) in a new terminal..." -ForegroundColor Yellow
      Start-Process powershell -WorkingDirectory $repoRoot -ArgumentList "-NoExit", "-Command", "npm run dev:server"
      Start-Sleep -Seconds 3
    } else {
      Write-Host "WARNING: Local backend is not listening on port 4000 yet." -ForegroundColor Yellow
      Write-Host "Run 'npm run dev:server' in another terminal (or pass -StartBackend)." -ForegroundColor Yellow
    }
  } else {
    Write-Host "Backend     : Running on port 4000 (reachable at $apiUrl)" -ForegroundColor Green
  }
}

# Detect physical Android device if -DeviceId not supplied
if (-not $DeviceId -and (Test-Path $adb)) {
  $adbLines = & $adb devices
  $physicalDevices = @()
  foreach ($line in $adbLines) {
    if ($line -match '^(\S+)\s+device$') {
      $id = $matches[1]
      if ($id -notlike 'emulator-*') {
        $physicalDevices += $id
      }
    }
  }
  if ($physicalDevices.Count -gt 0) {
    $DeviceId = $physicalDevices[0]
    Write-Host "Phone Found : $DeviceId" -ForegroundColor Green
  } else {
    Write-Host "No physical Android phone detected via ADB." -ForegroundColor Yellow
    Write-Host "Connect wirelessly first: .\scripts\connect-android-wifi.ps1" -ForegroundColor Yellow
    Write-Host "Or connect via USB with USB Debugging enabled." -ForegroundColor Yellow
    Write-Host ""
    & $flutter devices
    exit 1
  }
}

Write-Host ""
Write-Host "Hot Reload Controls (in this terminal):" -ForegroundColor Cyan
Write-Host "  r = Hot Reload (instant UI/code update, preserves login & screen state)" -ForegroundColor White
Write-Host "  R = Hot Restart (full app restart)" -ForegroundColor White
Write-Host "  q = Quit debug session" -ForegroundColor White
Write-Host "  (Or press F5 in VS Code for automatic Hot Reload on Ctrl+S!)" -ForegroundColor Gray
Write-Host ""

Set-Location $appDir
& $flutter run -d $DeviceId "--dart-define=APP_ENV=development" "--dart-define=API_BASE_URL=$apiUrl"
