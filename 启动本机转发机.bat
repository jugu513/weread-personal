@echo off
chcp 65001 >nul
title WeRead Relay (AI 8794)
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
echo Starting relay in a NEW VISIBLE window.
echo To STOP the relay, just close that window. No stop script needed.
echo.
start "WeRead Relay - close this window to stop" cmd /k node relay.js
timeout /t 2 >nul
echo.
echo Now open: http://127.0.0.1:8794/health
echo It should return: weread-relay ok port 8794
echo.
pause
