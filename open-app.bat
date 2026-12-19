@echo off
rem Opens drop as a program window (no address bar, no tabs): Edge or Chrome in "app" mode. Falls back to the normal browser.
if defined DROP_NOOPEN exit /b 0
set "URL=http://localhost:%1/app"
rem wait until the server answers (up to ~20 s)
set N=0
:wait
curl.exe -s --max-time 1 http://127.0.0.1:%1/healthz 2>nul | findstr /B "ok" >nul && goto go
set /a N+=1
if %N% lss 20 ( ping -n 2 127.0.0.1 >nul & goto wait )
:go
set "BR="
for %%P in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe") do if exist %%P if not defined BR set "BR=%%~P"
if defined BR ( start "" "%BR%" --app=%URL% --window-size=1180,800 ) else ( start "" %URL% )
