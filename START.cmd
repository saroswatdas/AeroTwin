@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" goto setup
if not exist "frontend\dist\index.html" goto setup
goto launch
:setup
call ".\scripts\setup.cmd"
if errorlevel 1 goto failed
cd /d "%~dp0"
:launch
".venv\Scripts\python.exe" "scripts\launch.py"
if errorlevel 1 goto failed
exit /b 0
:failed
echo AeroTwin could not start. Review the error above and START-HERE.md.
pause
exit /b 1
