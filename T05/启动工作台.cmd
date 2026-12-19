@echo off
setlocal
set "PYTHONUTF8=1"
chcp 65001 >nul
title T05 - CHIFANG
set "MODE="
if "%~1"=="--ask-key" set "MODE=--ask-key"
pushd "%~dp0"
if exist "Source\assist.py" cd /d "Source"
if not exist "assist.py" goto :bad
if not exist "T05.html" goto :bad
if exist "..\Runtime\python.exe" (
  "..\Runtime\python.exe" -B assist.py %MODE%
  goto :finish
)
if exist "%LOCALAPPDATA%\Programs\Python\Python311\python.exe" (
  "%LOCALAPPDATA%\Programs\Python\Python311\python.exe" -B assist.py %MODE%
  goto :finish
)
py -3 -B -c "import sys;sys.exit(sys.version_info[:2] < (3,10))" >nul 2>nul
if not errorlevel 1 (
  py -3 -B assist.py %MODE%
  goto :finish
)
python -B -c "import sys;sys.exit(sys.version_info[:2] < (3,10))" >nul 2>nul
if not errorlevel 1 (
  python -B assist.py %MODE%
  goto :finish
)
echo Python 3.10 or later is needed for AI. Opening offline workspace.
start "" "%CD%\T05.html"
goto :end
:bad
echo Please extract the complete ZIP before launching T05.
goto :error
:finish
if not errorlevel 1 goto :end
:error
pause
popd
exit /b 1
:end
popd
endlocal
