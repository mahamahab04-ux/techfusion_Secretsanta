@echo off
title AutoScan AI - Zero-Setup Launcher
color 0E
cd /d "%~dp0"

echo ========================================================
echo   AUTOSCAN AI - Zero-Setup Hackathon Launcher
echo   No API Key Required! Runs on any Windows laptop.
echo ========================================================
echo.

where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Node.js is not installed on this laptop.
  echo Please install Node.js LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] Installing dependencies (first time only)...
  call npm install
  if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] npm install failed. Check your internet connection and retry.
    pause
    exit /b 1
  )
) else (
  echo [1/2] Dependencies ready!
)

echo [2/2] Starting AutoScan AI on http://127.0.0.1:5178/ ...
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://127.0.0.1:5178/"
call npm run dev
pause
