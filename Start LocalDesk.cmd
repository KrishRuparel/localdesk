@echo off
rem Copyright (c) 2026 Krish Ruparel. All rights reserved.
setlocal
title LocalDesk Setup
pushd "%~dp0" || exit /b 1
echo LocalDesk by Krish Ruparel
echo.
if not exist "scripts\launch.mjs" (
  echo Extract the entire LocalDesk ZIP before opening this launcher.
  goto failed
)
set "PATH=%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\Ollama;%PATH%"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto install_node
goto check_ollama

:install_node
where winget.exe >nul 2>&1 || goto manual_node
echo Installing Node.js. Follow any prompts that appear.
winget install --exact --id OpenJS.NodeJS.LTS --source winget
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto manual_node

:check_ollama
where ollama.exe >nul 2>&1 && goto launch
node -e "fetch('http://127.0.0.1:11434/api/version',{signal:AbortSignal.timeout(1500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >nul 2>&1
if not errorlevel 1 goto launch
where winget.exe >nul 2>&1 || goto manual_ollama
echo Installing Ollama. Follow any prompts that appear.
winget install --exact --id Ollama.Ollama --source winget
where ollama.exe >nul 2>&1 || goto manual_ollama

:launch
node scripts\launch.mjs
if errorlevel 1 goto failed
popd
exit /b 0

:manual_node
echo Install Node.js LTS from the page opening now, then double-click this launcher again.
start "" "https://nodejs.org/en/download"
goto failed

:manual_ollama
echo Install Ollama from the page opening now, then double-click this launcher again.
start "" "https://ollama.com/download/windows"

:failed
echo.
pause
popd
exit /b 1
