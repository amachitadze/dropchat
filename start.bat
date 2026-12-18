@echo off
title drop
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Run install.ps1 or install it from https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm.cmd install --omit=dev
rem phones can only reach this PC if Windows Firewall allows it: ask once (one Yes click), never again
netsh advfirewall firewall show rule name=drop >nul 2>nul || powershell -NoProfile -Command "Start-Process netsh -Verb RunAs -WindowStyle Hidden -ArgumentList 'advfirewall firewall add rule name=drop dir=in action=allow protocol=TCP localport=3000-3010 profile=any'" >nul 2>nul
set PORT=3000
:check
rem a drop that is already running on this port: just open it
curl.exe -s --max-time 2 http://127.0.0.1:%PORT%/healthz 2>nul | findstr /B "ok" >nul && (start "" http://localhost:%PORT%/chat & exit /b 0)
rem some other program owns the port: try the next one
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul && (set /a PORT+=1 & goto check)
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/chat"
echo drop is running on port %PORT%. Keep this window open; close it to stop.
node server.js
pause
