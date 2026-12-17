# drop installer for Windows. Run in PowerShell:
#   irm https://raw.githubusercontent.com/amachitadze/dropchat/main/install.ps1 | iex
# DROP_SHORTCUT_ONLY=1 only (re)creates the Start menu and desktop shortcuts for an existing install.
# It installs Node.js (if missing), downloads drop to %LOCALAPPDATA%\drop, adds a desktop shortcut and starts it.
# Everything stays on this computer. Optional env vars: DROP_DIR, DROP_NOSTART=1, DROP_NOSHORTCUT=1.
$ErrorActionPreference = 'Stop'
$dir = if ($env:DROP_DIR) { $env:DROP_DIR } else { Join-Path $env:LOCALAPPDATA 'drop' }
$zipUrl = 'https://github.com/amachitadze/dropchat/archive/refs/heads/main.zip'

function Step($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }

if (-not $env:DROP_SHORTCUT_ONLY) {
Step 'Checking Node.js'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw 'Node.js is missing and winget is not available. Install Node.js LTS from https://nodejs.org and run this again.' }
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js was installed. Close this window, open PowerShell again and re-run the command.' }
}
Write-Host ('Node ' + (node --version))

Step "Downloading drop to $dir"
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('drop-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  Invoke-WebRequest -Uri $zipUrl -OutFile (Join-Path $tmp 'drop.zip') -UseBasicParsing
  Expand-Archive -Path (Join-Path $tmp 'drop.zip') -DestinationPath (Join-Path $tmp 'x')
  $src = Get-ChildItem (Join-Path $tmp 'x') -Directory | Select-Object -First 1
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  # overwrite program files; anything else already in the folder (e.g. certs) is kept
  Get-ChildItem $src.FullName -Force | ForEach-Object { Copy-Item $_.FullName -Destination $dir -Recurse -Force }
} finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}

if (-not $env:DROP_NOSHORTCUT) {
  Step 'Adding drop to the Start menu and the desktop'
  $icon = Join-Path $dir 'public\icons\drop.ico'
  $shell = New-Object -ComObject WScript.Shell
  if (-not (Test-Path $icon)) { Write-Host "Icon file not found: $icon" -ForegroundColor Yellow }
  $places = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'), $dir)
  foreach ($place in $places) {
    try {
      $lnk = Join-Path $place 'drop.lnk'
      $s = $shell.CreateShortcut($lnk)
      $s.TargetPath = Join-Path $dir 'start.bat'; $s.WorkingDirectory = $dir; $s.Description = 'drop: send text and files between your devices'
      $s.IconLocation = "$icon,0"; $s.WindowStyle = 7  # 7 = starts minimized; closing that window stops drop
      $s.Save()
      if (Test-Path $lnk) { Write-Host "  shortcut: $lnk" } else { Write-Host "  could not create: $lnk" -ForegroundColor Yellow }
    } catch { Write-Host "  could not create a shortcut in $place ($($_.Exception.Message))" -ForegroundColor Yellow }
  }
}

if (-not $env:DROP_SHORTCUT_ONLY) {
Step 'Installing libraries (about a minute)'
Push-Location $dir
# npm.cmd, not npm: on many PCs PowerShell blocks npm.ps1 (execution policy), npm.cmd always runs
try { & npm.cmd install --omit=dev --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw 'npm install failed' } }
catch { Write-Host "Libraries were not installed ($($_.Exception.Message)). They will be installed the first time you open drop." -ForegroundColor Yellow }
finally { Pop-Location }
}

Write-Host "`nDone." -ForegroundColor Green
Write-Host 'Next time: open "drop" from the Start menu or the desktop icon. (Right-click it to pin it to Start or the taskbar.)'
Write-Host 'If Windows Firewall asks, allow Node.js on PRIVATE networks, so phones can connect.'
if (-not $env:DROP_NOSTART) { Start-Process -FilePath (Join-Path $dir 'start.bat') -WorkingDirectory $dir }
