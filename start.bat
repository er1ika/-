@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo === Сияющие лилии: запускаю бота ===
echo.

rem --- ищем node.exe: сначала в PATH, потом в стандартных местах установки ---
set "NODE_EXE="
for %%I in (node.exe) do if not defined NODE_EXE set "NODE_EXE=%%~$PATH:I"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"

if not defined NODE_EXE (
  echo Не нашёл Node.js.
  echo Поставь его отсюда: https://nodejs.org  ^(кнопка LTS^), потом запусти этот файл снова.
  echo.
  pause
  exit /b 1
)

for %%I in ("%NODE_EXE%") do set "NODE_DIR=%%~dpI"
set "PATH=%NODE_DIR%;%PATH%"
set "NPM_CMD=%NODE_DIR%npm.cmd"
if not exist "%NPM_CMD%" set "NPM_CMD=npm"

echo Node: %NODE_EXE%
echo.

if not exist node_modules (
  echo Ставлю зависимости, это один раз и ненадолго...
  call "%NPM_CMD%" install
  if errorlevel 1 (
    echo.
    echo Не смог поставить зависимости.
    echo Проверь интернет и что Node.js установлен (https://nodejs.org, кнопка LTS^).
    pause
    exit /b 1
  )
)

"%NODE_EXE%" bot\bot.mjs
set "EXITCODE=%ERRORLEVEL%"
echo.
if not "%EXITCODE%"=="0" echo Бот завершился с кодом %EXITCODE%. Если это неожиданно — напиши, что выше.
echo Бот остановился. Нажми любую клавишу, чтобы закрыть.
pause >nul
