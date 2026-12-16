@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js 24 first.& pause & exit /b 1)
if not exist "node_modules\.bin\vite.cmd" (
  call npm ci --ignore-scripts
  if errorlevel 1 goto fail
)
if not exist "dist\web\index.html" (
  call npm run build
  if errorlevel 1 goto fail
)
node scripts\play-di-lan.mjs --lan --open
if errorlevel 1 goto fail
exit /b 0
:fail
echo.
echo Local preview could not be started. See the error above.
pause
exit /b 1
