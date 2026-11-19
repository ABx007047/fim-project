@echo off
title FIM System Launcher
color 0A

echo ========================================================
echo    FILE INTEGRITY MONITOR (FIM) - ONE-CLICK LAUNCHER
echo ========================================================
echo.

cd /d "%~dp0"

echo [1/4] Starting Python Security Watcher Engine...
start "FIM - Python Security Core" /D "%~dp0fim-backend" cmd /k python monitor.py

echo [2/4] Starting Node.js Web Bridge API...
start "FIM - Node.js API Server" /D "%~dp0fim-backend" cmd /k node server.js

echo [3/4] Starting React Vite Dashboard...
start "FIM - React Frontend" /D "%~dp0fim-frontend" cmd /k npm.cmd run dev

echo [4/4] Waiting 4 seconds for servers to initialize...
timeout /t 4 /nobreak > nul

echo Opening Dashboard in your default browser...
start "" "http://localhost:5173"

echo.
echo ========================================================
echo    ALL SYSTEMS ACTIVE! Keep the 3 terminal windows
echo    open/minimized while using the dashboard.
echo ========================================================
timeout /t 3 /nobreak > nul
exit
