@echo off
rem Kiln for Windows: starts Kiln on this computer only and opens it in the browser.
rem Everything it needs is in this folder: its own Node.js (runtime\) and the app (app\).
rem Nothing is installed, and no other computer on the network can reach it.
setlocal
cd /d "%~dp0"
title Kiln

if not exist "%~dp0runtime\node.exe" goto broken
if not exist "%~dp0app\apps\web\server.js" goto broken

rem Is Kiln already running? 0 = Kiln answers on port 3000, 2 = another program holds it, 1 = free.
powershell -NoProfile -Command "try { if ((New-Object Net.WebClient).DownloadString('http://127.0.0.1:3000/manifest.webmanifest') -match 'kiln') { exit 0 } else { exit 2 } } catch { try { (New-Object Net.Sockets.TcpClient('127.0.0.1', 3000)).Close(); exit 2 } catch { exit 1 } }"
if errorlevel 2 (
  echo Port 3000 is taken by another program, so Kiln cannot start there.
  echo Close that program and start Kiln again.
  pause
  exit /b 1
)
if not errorlevel 1 (
  echo Kiln is already running - opening it in the browser.
  start "" "http://127.0.0.1:3000/"
  exit /b 0
)

rem KILN_DESKTOP with HOSTNAME on the loopback address is what lets the AI connection and the
rem chat run in this production build; on any other address they stay off.
set "NODE_ENV=production"
set "KILN_DESKTOP=1"
set "HOSTNAME=127.0.0.1"
set "PORT=3000"
set "NEXT_TELEMETRY_DISABLED=1"
start "Kiln - close this window to quit Kiln" /min "%~dp0runtime\node.exe" "%~dp0app\apps\web\server.js"

echo Starting Kiln...
powershell -NoProfile -Command "for ($i = 0; $i -lt 60; $i++) { try { (New-Object Net.Sockets.TcpClient('127.0.0.1', 3000)).Close(); exit 0 } catch { Start-Sleep -Milliseconds 500 } }; exit 1"
if errorlevel 1 (
  echo.
  echo Kiln did not start within 30 seconds. Open the "Kiln" window in the taskbar to see why.
  pause
  exit /b 1
)
start "" "http://127.0.0.1:3000/"
exit /b 0

:broken
echo This Kiln folder is incomplete. Unzip the whole download again, then start Kiln from the new folder.
pause
exit /b 1
