@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo === Сияющие лилии: запускаю бота ===
if not exist node_modules (
  echo Ставлю зависимости, это один раз и ненадолго...
  call npm install
)

node bot/bot.mjs
echo.
echo Бот остановился. Нажми любую клавишу, чтобы закрыть.
pause >nul
