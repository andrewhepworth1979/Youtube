@echo off
setlocal
cd /d "%~dp0"
title ADI Communications Studio

rem Fallback launcher: runs the studio with the bundled Node runtime.
rem Use this if "ADI Studio.exe" does nothing (for example, antivirus blocked it).

if not exist "runtime\node.exe" (
  echo Missing runtime\node.exe.
  echo Extract the whole zip folder first, then run this file again.
  pause
  exit /b 1
)
if not exist "app\index.js" (
  echo Missing app\index.js.
  echo Extract the whole zip folder first, then run this file again.
  pause
  exit /b 1
)
if not exist "launcher.js" (
  echo Missing launcher.js.
  echo Keep the whole folder together.
  pause
  exit /b 1
)

echo Starting ADI Communications Studio...
"runtime\node.exe" "launcher.js"

echo.
echo The studio stopped. Read any messages above.
pause
