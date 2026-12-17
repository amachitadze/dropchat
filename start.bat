@echo off
title drop
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Run install.ps1 or install it from https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install --omit=dev
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000/chat"
echo drop is running. Keep this window open; close it to stop.
node server.js
pause
