@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing Rabei, one moment...
  call npm install || (echo. & echo Node.js is required: https://nodejs.org & pause & exit /b 1)
)
start "" /b cmd /c "npx electron ."
