@echo off
setlocal
cd /d "%~dp0"
title HyperMaus Trading
if not exist "node_modules\vite" (
  call npm.cmd ci --ignore-scripts || goto failed
)
call npm.cmd run build || goto failed
node server.mjs --open
if not errorlevel 1 exit /b 0
:failed
echo HyperMaus Trading could not start. Review the error above.
pause
exit /b 1
