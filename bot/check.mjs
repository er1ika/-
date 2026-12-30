#!/usr/bin/env node
/**
 * «Что мне нужно для бота» — проверка за один запуск.
 *
 *   BOT_TOKEN=123:abc npm run bot:check
 *
 * Сайт нужен только для режима ссылки. Без WEBAPP_URL бот сам соберёт видео
 * и пришлёт файлом — тогда достаточно одного токена.
 */
const ok = (s) => console.log("  ✓ " + s);
const bad = (s) => console.log("  ✗ " + s);
const info = (s) => console.log("  • " + s);
const hint = (s) => console.log("    → " + s);

import { loadEnv } from "./env.mjs";
if (loadEnv().length) process.env.__ENV_FROM_FILE = "1";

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

// 2. Токен — единственное, что обязательно всегда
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

// 3. Режим работы
let mode = "video";
if (webAppUrl) {
  mode = "link";
  if (!/^https:\/\//.test(webAppUrl)) {
    failed = true;
    bad(`WEBAPP_URL = ${webAppUrl} — нужен https://`);
    hint("на http Telegram ругается, а кнопка не откроется");
    hint("или убери WEBAPP_URL совсем — тогда бот пришлёт видео, и сайт не нужен");
  } else if (/localhost|127\.0\.0\.1/.test(webAppUrl)) {
    failed = true;
    bad("WEBAPP_URL смотрит на localhost — у получательницы он не откроется");
    hint("нужен публичный адрес с HTTPS или режим без сайта (убери WEBAPP_URL)");
  } else {
    ok(`режим ссылки: WEBAPP_URL = ${webAppUrl}`);
  }
} else {
  ok("режим видео: сайт и HTTPS не нужны, бот пришлёт mp4");
}

// 4. Для режима видео нужен ffmpeg (или пакет с ним)
if (mode === "video") {
  let ffmpeg = process.env.FFMPEG_PATH || "";
  if (!ffmpeg) {
    try {
      ffmpeg = (await import("node:module")).createRequire(import.meta.url)(
        "@ffmpeg-installer/ffmpeg",
      ).path;
    } catch {
      ffmpeg = "";
    }
  }
  if (ffmpeg) ok(`ffmpeg: ${ffmpeg}`);
  else {
    info("ffmpeg не найден — поставь пакет (@ffmpeg-installer/ffmpeg) или системный ffmpeg");
    hint("npm install  — подтянет всё нужное");
  }
}

// 5. Живой ли токен и (в режиме ссылки) отвечает ли сайт
async function ping(url, ms = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal });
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
    info("не смог проверить токен — нет доступа к api.telegram.org (на сервере доступ нужен)");
  }
}

if (mode === "link" && /^https:\/\//.test(webAppUrl) && !/localhost|127\.0\.0\.1/.test(webAppUrl)) {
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
    hint("подними его на хостинге — или убери WEBAPP_URL и работай в режиме видео");
  }
}

console.log("");
if (failed) {
  console.log("Пока рано запускать бота — исправь отмеченное выше.\n");
  process.exit(1);
}

console.log("Всё на месте. Запускай:\n");
console.log(
  process.env.__ENV_FROM_FILE
    ? "  npm run bot            # токен подхватится из .env\n"
    : `  BOT_TOKEN=…${mode === "link" ? ` WEBAPP_URL=${webAppUrl}` : ""} npm run bot\n`,
);
