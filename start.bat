@echo off
title drop
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Run install.ps1 or install it from https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm.cmd install --omit=dev
rem phones can only reach this PC if Windows Firewall allows it: ask once (one Yes click), never again
netsh advfirewall firewall show rule name=drop >nul 2>nul || powershell -NoProfile -Command "Start-Process netsh -Verb RunAs -WindowStyle Hidden -ArgumentList 'advfirewall firewall add rule name=drop dir=in action=allow protocol=TCP localport=3000-3010 profile=any'" >nul 2>nul
set FRESH=
rem get the newest version first (silently skipped when offline); if it changed, restart this file so the new copy is used
if "%1"=="" ( powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update.ps1" & if errorlevel 10 ( start "" /min "%~f0" updated & exit /b ) )
if "%1"=="updated" set FRESH=1
set PORT=3000
:check
curl.exe -s --max-time 2 http://127.0.0.1:%PORT%/healthz 2>nul | findstr /B "ok" >nul && goto running
rem some other program owns the port: try the next one
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul && (set /a PORT+=1 & goto check)
goto start
:running
rem a drop is already running here. After an update it is the OLD one: ask it to quit, then start the new one
if defined FRESH (
  curl.exe -s --max-time 2 -X POST -H "X-Drop: quit" http://127.0.0.1:%PORT%/api/quit >nul 2>nul
  timeout /t 2 /nobreak >nul
  set FRESH=
  goto check
)
start "" http://localhost:%PORT%/chat
exit /b 0
:start
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/chat"
echo drop is running on port %PORT%. Keep this window open; close it to stop.
node server.js
pause
