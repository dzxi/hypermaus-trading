@echo off
setlocal
cd /d "%~dp0"
title HyperMaus Trading - OpenMausBot team
if "%~1"=="--web-preview" chcp 65001 >nul
if "%~1"=="--web-install" chcp 65001 >nul
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo The team installer needs Node.js 24.2 or later from https://nodejs.org/download/
  goto failed
)
set "cli=%LOCALAPPDATA%\Programs\openmausbot\resources\server\openmausbot.js"
if not exist "%cli%" (
  echo Install OpenMausBot Desktop from https://www.openmausbot.com/download and start it first.
  goto failed
)
if "%~1"=="--web-install" goto install
if not exist "node_modules\hypergrok-trading-desk" (
  call npm.cmd ci --ignore-scripts || goto failed
)
node team.mjs || goto failed
node "%cli%" team apply hypermaus.local.json --dry-run || goto failed
if "%~1"=="--web-preview" exit /b 0
echo Review the plan above. Existing bots with matching names may be updated.
choice /c YN /n /m "Sign in to OpenMausBot and apply this plan? [Y/N] "
if errorlevel 2 goto done
if not errorlevel 1 goto done
:install
node "%cli%" login || goto failed
node "%cli%" team apply hypermaus.local.json
if errorlevel 1 goto failed
echo The desk team is ready. Open HyperMaus Trading Floor in OpenMausBot.
if "%~1"=="--web-install" exit /b 0
goto done
:failed
if not "%~1"=="" exit /b 1
:done
pause
