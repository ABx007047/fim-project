@echo off
title FIM System Shutdown
color 0C

echo Stopping all File Integrity Monitor services...

:: Stop Node.js API on Port 8000
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8000 " ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a > nul 2>&1
)

:: Stop React Vite Server on Port 5173
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5173 " ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a > nul 2>&1
)

:: Stop Python monitor.py process
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*monitor.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" > nul 2>&1

:: Close the 3 spawned terminal windows cleanly
taskkill /FI "WINDOWTITLE eq FIM - *" /T /F > nul 2>&1

echo All FIM services have been stopped cleanly!
timeout /t 2 /nobreak > nul
exit
