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

# make Explorer notice the new shortcuts right away (otherwise they can stay invisible until F5)
try {
  Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[System.Runtime.InteropServices.DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, System.IntPtr a, System.IntPtr b);'
  [Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
} catch {}

if (-not $env:DROP_NOFIREWALL -and -not $env:DROP_SHORTCUT_ONLY) {
  Step 'Windows Firewall'
  Write-Host 'Phones and other computers can only reach drop if Windows Firewall allows it on your home (Private) network.'
  $ans = Read-Host 'Allow it now? Windows will ask for administrator approval once. [Y/n]'
  if ($ans -eq '' -or $ans -match '^[yY]') {
    try {
      Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-Command','netsh advfirewall firewall delete rule name="drop" | Out-Null; netsh advfirewall firewall add rule name="drop" dir=in action=allow protocol=TCP localport=3000 profile=private,domain | Out-Null'
      Write-Host '  firewall rule added (TCP 3000, private networks)'
    } catch { Write-Host '  skipped (administrator approval was not given)' -ForegroundColor Yellow }
  }
}

Write-Host "`nDone." -ForegroundColor Green
Write-Host 'Next time: open "drop" from the Start menu or the desktop icon. (Right-click it to pin it to Start or the taskbar.)'
Write-Host 'If your Wi-Fi is marked "Public" in Windows (Settings > Network > Wi-Fi > your network), switch it to "Private", or phones cannot connect.'
if (-not $env:DROP_NOSTART) {
  $desk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'drop.lnk'
  if (Test-Path $desk) { Start-Process explorer.exe -ArgumentList "/select,`"$desk`"" } Start-Process -FilePath (Join-Path $dir 'start.bat') -WorkingDirectory $dir }
