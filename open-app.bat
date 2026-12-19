@echo off
rem Opens drop as a program window (no address bar, no tabs): Edge or Chrome in "app" mode. Falls back to the normal browser.
set "URL=http://localhost:%1/app"
set "BR="
for %%P in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe") do if exist %%P if not defined BR set "BR=%%~P"
if defined BR ( start "" "%BR%" --app=%URL% --window-size=1180,800 ) else ( start "" %URL% )
