@echo off
chcp 65001 >nul
title Stop WeRead Local Service
echo.
echo To stop the service, simply CLOSE the window titled "WeRead Local Service".
echo That is the normal way and needs no forced kill.
echo.
echo Only if that window is gone but port 8794 is still busy,
echo press any key below to terminate node processes using port 8794.
pause >nul
for /f "tokens=5 delims= " %%p in ('netstat -ano ^| find "127.0.0.1:8794" ^| find "LISTENING"') do taskkill /f /pid %%p
timeout /t 2 >nul
echo Done. Check http://127.0.0.1:8794/health (should fail to connect).
timeout /t 2 >nul
exit /b 0
