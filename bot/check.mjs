#!/usr/bin/env node
/**
 * «Что мне нужно для бота» — проверка за один запуск.
 *
 *   BOT_TOKEN=123:abc WEBAPP_URL=https://... npm run bot:check
 *
 * Скажет, чего не хватает, и проверит, что токен живой и сайт отвечает.
 */
const ok = (s) => console.log("  ✓ " + s);
const bad = (s) => console.log("  ✗ " + s);
const hint = (s) => console.log("    → " + s);

const token = process.env.BOT_TOKEN || "";
const webAppUrl = (process.env.WEBAPP_URL || "").replace(/\/+$/, "");

let failed = false;

console.log("\nЧто нужно для бота «Сияющие лилии»\n");

// 1. Node
const major = Number(process.versions.node.split(".")[0]);
if (major >= 18) ok(`Node ${process.versions.node}`);
else {
  failed = true;
  bad(`Node ${process.versions.node} — нужен 18 или новее`);
}

// 2. Токен
if (!token) {
  failed = true;
  bad("BOT_TOKEN не задан");
  hint("напиши @BotFather в Telegram → /newbot → придумай имя → он выдаст строку 123456:AA...");
} else if (!/^\d+:[A-Za-z0-9_-]{30,}$/.test(token)) {
  failed = true;
  bad("BOT_TOKEN не похож на токен (ждём «цифры:буквы», около 46 символов)");
  hint("скопируй строку от @BotFather целиком, без пробелов");
} else {
  ok("BOT_TOKEN по форме подходит");
}

// 3. Адрес сайта
if (!webAppUrl) {
  failed = true;
  bad("WEBAPP_URL не задан");
  hint("нужен публичный адрес сайта с цветком, например https://lilies.fly.dev");
  hint("Telegram не открывает localhost — адрес должен быть доступен из интернета");
} else if (!/^https:\/\//.test(webAppUrl)) {
  failed = true;
  bad(`WEBAPP_URL = ${webAppUrl} — нужен https://`);
  hint("на http ссылку Telegram ругается, а кнопка не работает");
} else if (/localhost|127\.0\.0\.1/.test(webAppUrl)) {
  failed = true;
  bad("WEBAPP_URL смотрит на localhost — у получательницы он не откроется");
  hint("нужен публичный адрес: Fly.io, Render, Railway или свой VPS с HTTPS");
} else {
  ok(`WEBAPP_URL = ${webAppUrl}`);
}

// 4. Живой ли токен и отвечает ли сайт (только если есть интернет)
async function ping(url, init, ms = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

if (token && /^\d+:/.test(token)) {
  try {
    const res = await ping(`https://api.telegram.org/bot${token}/getMe`);
    const data = await res.json();
    if (data.ok) ok(`токен живой: @${data.result.username}`);
    else {
      failed = true;
      bad(`Telegram отклонил токен: ${data.description || "неверный токен"}`);
      hint("выпусти новый через @BotFather → /token");
    }
  } catch {
    bad("не смог проверить токен — нет доступа к api.telegram.org");
    hint("это нормально, если запускаешь из закрытой сети; на боевом сервере доступ нужен");
  }
}

if (webAppUrl && /^https:\/\//.test(webAppUrl)) {
  try {
    const res = await ping(webAppUrl);
    if (res.ok) ok(`сайт отвечает (${res.status})`);
    else {
      failed = true;
      bad(`сайт ответил ${res.status}`);
      hint("проверь, что сервер запущен: npm start");
    }
  } catch {
    failed = true;
    bad(`сайт по адресу ${webAppUrl} не отвечает`);
    hint("запусти его на хостинге и проверь, что адрес открывается в браузере");
  }
}

console.log("");
if (failed) {
  console.log("Пока рано запускать бота — исправь отмеченное выше.\n");
  process.exit(1);
}

console.log("Всё на месте. Запускай:\n");
console.log(`  BOT_TOKEN=${token.slice(0, 8)}… WEBAPP_URL=${webAppUrl} npm run bot\n`);
