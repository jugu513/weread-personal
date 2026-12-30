@echo off
chcp 65001 >nul
title WeRead Local Service (8794)
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo [ERR] Node.js not found. Please install from nodejs.org first.
  pause
  exit /b 1
)
if not exist "relay.js" (
  echo [ERR] relay.js is not in this folder. Keep both files together.
  pause
  exit /b 1
)
echo.
echo Starting the local service in a NEW VISIBLE window:
echo   - serves the app at http://127.0.0.1:8794/
echo   - same-origin AI proxy
echo   - mirrors data to the data\ folder
echo.
echo To STOP the service, just close that new window.
echo.
start "WeRead Local Service - close this window to stop" cmd /k node relay.js --open
timeout /t 2 >nul
echo.
echo Open: http://127.0.0.1:8794/
echo Health: http://127.0.0.1:8794/health
echo.
pause
