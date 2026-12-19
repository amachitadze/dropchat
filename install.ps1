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
      $s.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'; $s.Arguments = '//nologo "' + (Join-Path $dir 'drop.vbs') + '"'; $s.WorkingDirectory = $dir; $s.Description = 'drop: send text and files between your devices'
      $s.IconLocation = "$icon,0"; $s.WindowStyle = 1  # drop runs in the background (no console window); closing its program window stops it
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

$deskDir = [Environment]::GetFolderPath('Desktop')
Write-Host "  Desktop folder: $deskDir"
if (-not $env:DROP_NOSHORTCUT -and -not (Test-Path (Join-Path $deskDir 'drop.lnk'))) {
  try { Set-Content (Join-Path $deskDir 'drop.cmd') ('@start "" wscript.exe //nologo "' + (Join-Path $dir 'drop.vbs') + '"') -Encoding ASCII; Write-Host "  fallback launcher: $(Join-Path $deskDir 'drop.cmd')" } catch {}
}

# make Explorer notice the new shortcuts right away (otherwise they can stay invisible until F5)
try {
  Add-Type -Namespace Win32 -Name Shell -MemberDefinition '[System.Runtime.InteropServices.DllImport("shell32.dll")] public static extern void SHChangeNotify(int e, int f, System.IntPtr a, System.IntPtr b);'
  [Win32.Shell]::SHChangeNotify(0x08000000, 0, [IntPtr]::Zero, [IntPtr]::Zero)
} catch {}

if (-not $env:DROP_NOFIREWALL -and -not $env:DROP_SHORTCUT_ONLY) {
  Step 'Windows Firewall'
  Write-Host 'Phones and other computers can only reach drop if Windows Firewall allows Node.js to receive connections (web ports 3000-3010, computer discovery UDP 41234, computer-to-computer transfer TCP 41235-41244).'
  Write-Host 'The rule covers Private AND Public Wi-Fi profiles, because Windows marks most home Wi-Fi as Public by default.'
  $ans = Read-Host 'Allow it now? Windows will ask for administrator approval once. [Y/n]'
  if ($ans -eq '' -or $ans -match '^[yY]') {
    try {
      Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-Command','foreach ($n in "drop","drop-nearby","drop-nearby-tcp") { netsh advfirewall firewall delete rule name=$n | Out-Null }; netsh advfirewall firewall add rule name="drop" dir=in action=allow protocol=TCP localport=3000-3010 profile=any | Out-Null; netsh advfirewall firewall add rule name="drop-nearby" dir=in action=allow protocol=UDP localport=41234 profile=any | Out-Null; netsh advfirewall firewall add rule name="drop-nearby-tcp" dir=in action=allow protocol=TCP localport=41235-41244 profile=any | Out-Null'
      Write-Host '  firewall rule added (TCP 3000-3010, UDP 41234, TCP 41235-41244)'
    } catch { Write-Host '  skipped (administrator approval was not given)' -ForegroundColor Yellow }
  }
}

Write-Host "`nDone." -ForegroundColor Green
Write-Host 'Next time: open "drop" from the Start menu or the desktop icon. (Right-click it to pin it to Start or the taskbar.)'
Write-Host 'If a phone still cannot open the address: a guest Wi-Fi or router "AP isolation" blocks devices from each other. Try the Windows Mobile hotspot.'
$desk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'drop.lnk'
if (Test-Path $desk) { Write-Host "Shortcut is here: $desk"; Start-Process explorer.exe -ArgumentList "/select,`"$desk`"" }
if (-not $env:DROP_NOSTART) {
  Start-Process -FilePath (Join-Path $env:WINDIR 'System32\wscript.exe') -ArgumentList '//nologo', ('"' + (Join-Path $dir 'drop.vbs') + '"') -WorkingDirectory $dir }
