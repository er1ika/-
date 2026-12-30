@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo === Сияющие лилии: запускаю бота ===
echo.
if not exist node_modules (
  echo Ставлю зависимости, это один раз и ненадолго...
  call npm install
  if errorlevel 1 (
    echo Не смог поставить зависимости. Проверь, что установлен Node.js 18+
    pause
    exit /b 1
  )
)

node bot\bot.mjs
echo.
echo Бот остановился. Нажми любую клавишу, чтобы закрыть.
pause >nul
