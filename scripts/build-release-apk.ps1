<#
.SYNOPSIS
  Builds and verifies a signed Production Release APK without affecting the live dev workflow.

.EXAMPLE
  .\scripts\build-release-apk.ps1
  .\scripts\build-release-apk.ps1 -ApiBaseUrl https://arrival-row-scale-par.trycloudflare.com
  .\scripts\build-release-apk.ps1 -ApiBaseUrl http://192.168.100.200:4000
#>
param(
  [string]$ApiBaseUrl = "https://arrival-row-scale-par.trycloudflare.com"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$appDir = Join-Path $repoRoot "android-app"
$flutter = "C:\src\flutter\bin\flutter.bat"
if (-not (Test-Path $flutter)) {
  $flutterCmd = Get-Command flutter -ErrorAction SilentlyContinue
  if ($flutterCmd) { $flutter = $flutterCmd.Source }
}

if (-not $env:JAVA_HOME -and (Test-Path "C:\Program Files\Android\Android Studio\jbr")) {
  $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
}

$pubspec = Get-Content (Join-Path $appDir "pubspec.yaml") -Raw
$verMatch = [regex]::Match($pubspec, 'version:\s*([0-9]+\.[0-9]+\.[0-9]+)')
$version = if ($verMatch.Success) { $verMatch.Groups[1].Value } else { "release" }

Write-Host ""
Write-Host "=== Building Signed Production Release APK (v$version) ===" -ForegroundColor Cyan
Write-Host "Environment : production" -ForegroundColor Gray
Write-Host "API Base URL: $ApiBaseUrl" -ForegroundColor Green
Write-Host ""

Set-Location $appDir
& $flutter analyze
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& $flutter test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& $flutter build apk --release "--dart-define=APP_ENV=production" "--dart-define=API_BASE_URL=$ApiBaseUrl"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$apkSrc = Join-Path $appDir "build\app\outputs\flutter-apk\app-release.apk"
$apkOut = Join-Path $appDir "build\app\outputs\flutter-apk\ProcuSure-v$version.apk"
Copy-Item $apkSrc $apkOut -Force

$apksigner = Get-ChildItem "$env:LOCALAPPDATA\Android\Sdk\build-tools\*\apksigner.bat" -ErrorAction SilentlyContinue |
  Sort-Object FullName -Descending |
  Select-Object -First 1

if ($apksigner) {
  Write-Host "Verifying APK cryptographic signature..." -ForegroundColor Yellow
  & $apksigner.FullName verify $apkOut
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$sizeMb = [math]::Round((Get-Item $apkOut).Length / 1MB, 1)
Write-Host ""
Write-Host "SUCCESS: Production APK ready ($sizeMb MB):" -ForegroundColor Green
Write-Host "  $apkOut" -ForegroundColor White
