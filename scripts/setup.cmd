@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>&1 || goto nodeerror
where npm.cmd >nul 2>&1 || goto nodeerror
if exist ".venv\Scripts\python.exe" goto dependencies
py -3.11 -V >nul 2>&1 && goto py311
py -3.12 -V >nul 2>&1 && goto py312
python -c "import sys; sys.exit(0 if sys.version_info[:2] in [(3,11),(3,12)] else 1)" || goto pythonerror
python -m venv .venv || exit /b 1
goto dependencies
:py311
py -3.11 -m venv .venv || exit /b 1
goto dependencies
:py312
py -3.12 -m venv .venv || exit /b 1
:dependencies
".venv\Scripts\python.exe" -m pip install --upgrade pip || exit /b 1
".venv\Scripts\python.exe" -m pip install -r requirements.txt || exit /b 1
".venv\Scripts\python.exe" -m alembic upgrade head || exit /b 1
cd frontend
call npm.cmd ci || exit /b 1
call npm.cmd run build || exit /b 1
echo AeroTwin setup complete.
exit /b 0
:nodeerror
echo Install Node.js LTS with npm, then reopen the terminal.
exit /b 1
:pythonerror
echo Install 64-bit Python 3.11 or 3.12 with the Python launcher.
exit /b 1
