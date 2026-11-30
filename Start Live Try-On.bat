@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required to start Mirror.
  echo Install it from https://nodejs.org/, then double-click this file again.
  echo.
  pause
  exit /b 1
)
node "%~dp0serve.cjs"
if errorlevel 1 (
  echo.
  pause
)

