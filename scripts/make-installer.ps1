# Build the Windows installer (Everline-Setup.exe) with Inno Setup.
# Run `node scripts/package.mjs --platform=win32 --arch=x64` first.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

$pkg = Get-Content package.json -Raw | ConvertFrom-Json
$stage = if ($pkg.beta) { 'Beta' } else { '' }

if (-not (Test-Path 'release\Everline-win32-x64\Everline.exe')) {
  throw 'Missing release\Everline-win32-x64\Everline.exe. Run scripts/package.mjs for win32 x64 first.'
}

$candidates = @(
  'C:\Program Files (x86)\Inno Setup 6\ISCC.exe',
  'C:\Program Files\Inno Setup 6\ISCC.exe'
)
$iscc = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) {
  $cmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue
  if ($cmd) { $iscc = $cmd.Source }
}
if (-not $iscc) { throw 'Inno Setup (ISCC.exe) was not found on this machine.' }

New-Item -ItemType Directory -Force -Path artifacts | Out-Null
& $iscc "/DAppVersion=$($pkg.version)" "/DAppStage=$stage" 'build\installer.iss'
if ($LASTEXITCODE -ne 0) { throw "ISCC failed with exit code $LASTEXITCODE" }
Get-Item artifacts\Everline-Setup.exe | Select-Object Name, Length
