@echo off
setlocal
cd /d "%~dp0"
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
 echo Node.js 24+ with node:sqlite is required for team mode.
 pause
 exit /b 1
)
node mobile/phone.cjs --open
pause
endlocal
