# Called by start.bat on every launch: if GitHub has a newer version, download it over this folder.
# Exit code 10 = updated, 0 = nothing to do (also when offline).
$ErrorActionPreference = 'Stop'
$dir = $PSScriptRoot
try {
  $rev = ("" + (Invoke-RestMethod -Uri 'https://api.github.com/repos/amachitadze/dropchat/commits/main' -Headers @{ Accept = 'application/vnd.github.sha'; 'User-Agent' = 'drop-updater' } -TimeoutSec 6)).Trim()
} catch { exit 0 }
if ($rev.Length -ne 40) { exit 0 }
$f = Join-Path $dir '.rev'
$old = if (Test-Path $f) { (Get-Content $f -Raw).Trim() } else { '' }
if ($rev -eq $old) { exit 0 }
Write-Host 'drop: new version found, updating...'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('drop-upd-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  Invoke-WebRequest -Uri 'https://github.com/amachitadze/dropchat/archive/refs/heads/main.zip' -OutFile (Join-Path $tmp 'drop.zip') -UseBasicParsing -TimeoutSec 120
  Expand-Archive -Path (Join-Path $tmp 'drop.zip') -DestinationPath (Join-Path $tmp 'x')
  $src = Get-ChildItem (Join-Path $tmp 'x') -Directory | Select-Object -First 1
  Get-ChildItem $src.FullName -Force | ForEach-Object { Copy-Item $_.FullName -Destination $dir -Recurse -Force }
  Set-Content -Path $f -Value $rev
  Push-Location $dir
  try { & npm.cmd install --omit=dev --no-audit --no-fund 2>&1 | Out-Null } catch {} finally { Pop-Location }
} catch { Write-Host "drop: update failed ($($_.Exception.Message)), using the current version"; exit 0 }
finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
exit 10
