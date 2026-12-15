<#
.SYNOPSIS
  Connects a physical Android phone wirelessly via ADB (no USB cable required on Android 11+).

.EXAMPLE
  .\scripts\connect-android-wifi.ps1
  .\scripts\connect-android-wifi.ps1 -PairAddress 192.168.1.50:37123 -PairCode 123456 -ConnectAddress 192.168.1.50:41234
  .\scripts\connect-android-wifi.ps1 -ConnectAddress 192.168.1.50:41234
  .\scripts\connect-android-wifi.ps1 -UsbToWifi
#>
param(
  [string]$PairAddress = "",
  [string]$PairCode = "",
  [string]$ConnectAddress = "",
  [switch]$UsbToWifi
)

$ErrorActionPreference = "Stop"

$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
if (-not (Test-Path $adb)) {
  $adbCmd = Get-Command adb -ErrorAction SilentlyContinue
  if ($adbCmd) { $adb = $adbCmd.Source }
}
if (-not (Test-Path $adb)) {
  Write-Error "adb.exe was not found. Install Android SDK Platform-Tools via Android Studio."
  exit 1
}

Write-Host ""
Write-Host "=== Wireless Android Debugging Setup (ADB) ===" -ForegroundColor Cyan

if ($UsbToWifi) {
  Write-Host "Switching currently connected USB device to TCP/IP mode (port 5555)..." -ForegroundColor Yellow
  & $adb tcpip 5555
  Start-Sleep -Seconds 2
  $ipLine = & $adb shell ip -f inet addr show wlan0
  $match = [regex]::Match(($ipLine -join "`n"), 'inet (\d+\.\d+\.\d+\.\d+)')
  if (-not $match.Success) {
    Write-Error "Could not detect phone Wi-Fi IP from wlan0. Ensure the phone is connected via USB and on Wi-Fi."
    exit 1
  }
  $phoneIp = $match.Groups[1].Value
  Write-Host "Detected phone Wi-Fi IP: $phoneIp. Connecting wirelessly..." -ForegroundColor Green
  & $adb connect "${phoneIp}:5555"
  Write-Host "You can now unplug the USB cable." -ForegroundColor Green
} else {
  if (-not $PairAddress -and -not $ConnectAddress) {
    Write-Host "On your Android 11+ phone:" -ForegroundColor White
    Write-Host "  1. Settings -> Developer Options -> Enable 'Wireless debugging'" -ForegroundColor Gray
    Write-Host "  2. Tap 'Wireless debugging' to open its details screen" -ForegroundColor Gray
    Write-Host "  3. First time only: tap 'Pair device with pairing code'" -ForegroundColor Gray
    Write-Host ""
    $needPair = Read-Host "Do you need to pair first? (y/N)"
    if ($needPair -match '^[Yy]') {
      $PairAddress = Read-Host "Enter Pairing IP:PORT (e.g. 192.168.1.50:37123)"
      $PairCode = Read-Host "Enter 6-digit Wi-Fi pairing code"
    }
    $ConnectAddress = Read-Host "Enter Connection IP:PORT shown under 'IP address & Port' (e.g. 192.168.1.50:41234)"
  }

  if ($PairAddress -and $PairCode) {
    Write-Host "Pairing with $PairAddress ..." -ForegroundColor Yellow
    & $adb pair $PairAddress $PairCode
    if ($LASTEXITCODE -ne 0) {
      Write-Error "ADB pairing failed. Double-check the IP:PORT and 6-digit code (both change each time)."
      exit $LASTEXITCODE
    }
  }

  if ($ConnectAddress) {
    Write-Host "Connecting to $ConnectAddress ..." -ForegroundColor Yellow
    & $adb connect $ConnectAddress
    if ($LASTEXITCODE -ne 0) {
      Write-Error "ADB connect failed. Ensure your phone and laptop are on the same Wi-Fi network."
      exit $LASTEXITCODE
    }
  }
}

Write-Host ""
Write-Host "Connected ADB devices:" -ForegroundColor Cyan
& $adb devices -l

$flutter = "C:\src\flutter\bin\flutter.bat"
if (Test-Path $flutter) {
  Write-Host ""
  Write-Host "Flutter-visible devices:" -ForegroundColor Cyan
  & $flutter devices
}
