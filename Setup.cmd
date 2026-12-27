@echo off
setlocal
cd /d "%~dp0"
title HyperMaus Trading Setup

node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major > 24 || (major === 24 && minor >= 2) ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto prerequisites
where.exe npm.cmd >nul 2>&1
if errorlevel 1 goto prerequisites

:menu
echo.
echo HyperMaus Trading
echo   1. Start the trading dashboard
echo   2. Install the seven MausBot desk roles
echo   3. Exit
choice /c 123 /n /m "Choose [1/2/3] "
if errorlevel 3 exit /b
if errorlevel 2 goto team
if not errorlevel 1 exit /b
call "%~dp0Start HyperMaus.cmd"
goto menu

:team
call "%~dp0Set up MausBot.cmd"
goto menu

:prerequisites
echo Install Node.js 24.2 or later with npm from https://nodejs.org/download/
echo Then reopen Setup.cmd.
pause
exit /b 1
