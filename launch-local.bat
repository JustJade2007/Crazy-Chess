@echo off
setlocal
cd /d "%~dp0"

echo [Crazy Chess] Checking dependencies...
if not exist "node_modules" (
  call npm install
  if errorlevel 1 (
    echo Failed to install dependencies.
    pause
    exit /b 1
  )
)

echo [Crazy Chess] Building application...
call npm run build
if errorlevel 1 (
  echo Build failed.
  pause
  exit /b 1
)

if "%USE_MEMORY_STORE%"=="" set USE_MEMORY_STORE=true
if "%PORT%"=="" set PORT=8080
if "%BUILD_CHANNEL%"=="" set BUILD_CHANNEL=release

echo [Crazy Chess] Starting server on http://localhost:%PORT% ...
start "" http://localhost:%PORT%
node dist/server/server/index.js
pause
