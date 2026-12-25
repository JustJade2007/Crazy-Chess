@echo off
setlocal
cd /d "%~dp0"

echo [Crazy Chess] Running TypeScript check...
call npm run typecheck
if errorlevel 1 (
  echo Typecheck failed.
  pause
  exit /b 1
)

echo [Crazy Chess] Running all unit and local website integration tests...
call npm test
if errorlevel 1 (
  echo Tests failed.
  pause
  exit /b 1
)

echo [Crazy Chess] Building production bundle...
call npm run build
if errorlevel 1 (
  echo Build failed.
  pause
  exit /b 1
)

echo [Crazy Chess] All local checks passed!
pause
