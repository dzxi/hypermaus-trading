@echo off
setlocal
cd /d "%~dp0"
title HyperMaus Trading - OpenMausBot team
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo The team installer needs Node.js 24.2 or later from https://nodejs.org/download/
  goto done
)
set "cli=%LOCALAPPDATA%\Programs\openmausbot\resources\server\openmausbot.js"
if not exist "%cli%" (
  echo Install OpenMausBot Desktop from https://www.openmausbot.com/download and start it first.
  goto done
)
if not exist "node_modules\hypergrok-trading-desk" (
  call npm.cmd ci --ignore-scripts || goto done
)
node team.mjs || goto done
node "%cli%" team apply hypermaus.local.json --dry-run || goto done
echo Review the plan above. Existing bots with matching names may be updated.
choice /c YN /n /m "Sign in to OpenMausBot and apply this plan? [Y/N] "
if errorlevel 2 goto done
if not errorlevel 1 goto done
node "%cli%" login || goto done
node "%cli%" team apply hypermaus.local.json
if errorlevel 1 goto done
echo The desk team is ready. Open HyperMaus Trading Floor in OpenMausBot.
:done
pause
