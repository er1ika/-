#!/usr/bin/env bash
# Запуск бота на macOS/Linux: ./start.sh
set -e
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "Ставлю зависимости (один раз)..."
  npm install
fi

exec node bot/bot.mjs
