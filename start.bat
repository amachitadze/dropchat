@echo off
rem drop launcher. It runs in the background without a console window: the first call restarts itself hidden through drop.vbs.
if not defined DROP_BG ( wscript.exe //nologo "%~dp0drop.vbs" %* & exit /b )
title drop
cd /d "%~dp0"
where node >nul 2>nul || ( powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).Popup('Node.js is not installed. Run install.ps1 or install it from https://nodejs.org',0,'drop',16)" >nul & exit /b 1 )
if not exist node_modules call npm.cmd install --omit=dev
rem other devices can only reach this PC if Windows Firewall allows it: ask once (one Yes click), never again.
rem rules: the web port (3000-3010), computer discovery (UDP 41234) and encrypted computer-to-computer transfer (TCP 41235-41244)
netsh advfirewall firewall show rule name=drop-nearby-tcp >nul 2>nul || powershell -NoProfile -Command "Start-Process cmd -Verb RunAs -WindowStyle Hidden -ArgumentList '/c netsh advfirewall firewall delete rule name=drop & netsh advfirewall firewall add rule name=drop dir=in action=allow protocol=TCP localport=3000-3010 profile=any & netsh advfirewall firewall add rule name=drop-nearby dir=in action=allow protocol=UDP localport=41234 profile=any & netsh advfirewall firewall add rule name=drop-nearby-tcp dir=in action=allow protocol=TCP localport=41235-41244 profile=any'" >nul 2>nul
set FRESH=
rem get the newest version first (silently skipped when offline); if it changed, restart this file so the new copy is used
if "%1"=="" ( powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update.ps1" & if errorlevel 10 ( start "" /min "%~f0" updated & exit /b ) )
if "%1"=="updated" set FRESH=1
if not defined DROP_PORT set DROP_PORT=3000
set PORT=%DROP_PORT%
:check
curl.exe -s --max-time 2 http://127.0.0.1:%PORT%/healthz 2>nul | findstr /B "ok" >nul && goto running
rem some other program owns the port: try the next one
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul && (set /a PORT+=1 & goto check)
goto start
:running
rem a drop is already running here. After an update it is the OLD one: ask it to quit, then start the new one
if defined FRESH (
  curl.exe -s --max-time 2 -X POST -H "X-Drop: quit" http://127.0.0.1:%PORT%/api/quit >nul 2>nul
  ping -n 3 127.0.0.1 >nul
  set FRESH=
  goto check
)
call "%~dp0open-app.bat" %PORT%
exit /b 0
:start
start "" /b cmd /c ""%~dp0open-app.bat" %PORT%"
set PORT=%PORT%
node server.js > "%~dp0drop.log" 2>&1
if errorlevel 1 powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).Popup('drop could not start. Details are in drop.log next to the program.',0,'drop',16)" >nul
