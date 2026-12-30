#!/usr/bin/env node
/**
 * Telegram-бот «Сияющие лилии».
 *
 * Как работает:
 *   1. Человек пишет боту /start → бот спрашивает имя получательницы,
 *      пожелание и подпись.
 *   2. Бот сохраняет подарок и присылает сообщение с кнопкой-ссылкой
 *      https://<WEBAPP_URL>/?g=<id> — это сообщение можно переслать.
 *   3. Получательница открывает ссылку: тот же сайт с цветком, а имя и
 *      пожелание подставляются из ?g=<id>.
 *
 * Два режима:
 *   • ВИДЕО (по умолчанию, если WEBAPP_URL не задан) — бот сам рисует mp4
 *     и присылает файлом. Ни хостинга, ни HTTPS не нужно, только BOT_TOKEN.
 *   • ССЫЛКА (если задан WEBAPP_URL) — бот присылает кнопку на сайт с цветком.
 *
 * Переменные окружения:
 *   BOT_TOKEN   — токен от @BotFather (обязательно)
 *   WEBAPP_URL  — адрес сайта с цветком; не задан → режим видео
 *   GIFTS_FILE  — где хранить подарки (по умолчанию bot/data/gifts.json)
 *   VIDEO_OUT   — куда складывать временные mp4 (по умолчанию tmpdir)
 *
 * Запуск:  BOT_TOKEN=... npm run bot
 */
import { Bot, InlineKeyboard, InputFile } from "grammy";
import { unlink } from "node:fs/promises";
import { createGiftStore } from "./store.mjs";
import { loadEnv, saveEnvValue } from "./env.mjs";
import { createInterface } from "node:readline/promises";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Токен можно положить в файл .env рядом с проектом — тогда не нужны
// переменные в командной строке (удобно на Windows).
loadEnv();

const escapeHtml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const DEFAULT_WISH = "Нежность в каждом символе.";

/**
 * Собирает бота. Вынесено в функцию, чтобы можно было тестировать
 * без сети: достаточно подменить transport у bot.api.
 */
export function createBot({ token, webAppUrl, store, renderVideo }) {
  const bot = new Bot(token);
  const base = String(webAppUrl || "").replace(/\/+$/, "");
  const videoMode = !base; // без адреса сайта — печём видео
  const drafts = new Map();

  const draftOf = (userId) => {
    let d = drafts.get(userId);
    if (!d) {
      d = { step: "to", to: "", wish: "", from: "" };
      drafts.set(userId, d);
    }
    return d;
  };

  const linkFor = (id) => `${base}/?g=${id}`;

  /** Сообщение с подарком: кнопка-ссылка + текст для копирования. */
  function giftMessage(gift, id) {
    const link = linkFor(id);
    const wish = gift.wish || DEFAULT_WISH;
    const lines = [
      "Подарок готов ✨",
      "",
      `Кому: ${escapeHtml(gift.to)}`,
      `Пожелание: ${escapeHtml(wish)}`,
      `От: ${escapeHtml(gift.from || "—")}`,
      "",
      "Перешли это сообщение получательнице — кнопка останется.",
      `Или скопируй ссылку: ${link}`,
    ];
    return { text: lines.join("\n"), link };
  }

  // ————— /start —————
  bot.command("start", async (ctx) => {
    const payload = (ctx.match || "").trim();

    // Пришли по ссылке-подарку (/start <id>) — сразу показываем кнопку
    if (payload && payload !== "new") {
      const gift = await store.get(payload);
      if (gift) {
        const kb = new InlineKeyboard().url("🎁 Открыть подарок", linkFor(payload));
        await ctx.reply(
          `Тебе подарок${gift.from ? ` от ${escapeHtml(gift.from)}` : ""}.\nОткрой — он живой.`,
          { reply_markup: kb },
        );
        return;
      }
      await ctx.reply("Такого подарка не нашлось — возможно, ссылка устарела.");
      return;
    }

    drafts.set(ctx.from.id, { step: "to", to: "", wish: "", from: "" });
    await ctx.reply(
      "Привет! Я собираю подарки-открытки: цветок из светящихся букв, который крутится.\n\n" +
        "Шаг 1 из 3. Как зовут получательницу?",
    );
    void videoMode;
  });

  bot.command("cancel", async (ctx) => {
    drafts.delete(ctx.from.id);
    await ctx.reply("Ок, отменил. Напиши /start, чтобы начать заново.");
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(
      "/start — собрать новый подарок\n" +
        "/cancel — отменить\n\n" +
        "Готовый подарок — это сообщение с кнопкой. Перешли его получательнице: " +
        "она нажмёт кнопку, увидит, как распускается цветок, и в конце — пожелание с её именем.",
    );
  });

  // ————— Шаги диалога —————
  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();

    // Незнакомая команда не должна становиться именем: /help, /start и т.п.
    // уже обработаны выше, а сюда долетают только «чужие» команды.
    if (text.startsWith("/") && text !== "/skip") {
      await ctx.reply("Не понял команду. Напиши /start, чтобы собрать подарок, или /cancel.");
      return;
    }

    const d = drafts.get(ctx.from.id);
    if (!d) {
      await ctx.reply("Напиши /start, чтобы собрать подарок.");
      return;
    }

    if (d.step === "to") {
      if (!text) {
        await ctx.reply("Нужно имя — напиши его одним словом.");
        return;
      }
      d.to = text.slice(0, 48);
      d.step = "wish";
      await ctx.reply(
        `Записал: ${escapeHtml(d.to)}.\n\n` +
          "Шаг 2 из 3. Пожелание — одна-две фразы, которые она увидит в конце.\n" +
          `Или напиши /skip, чтобы взять «${DEFAULT_WISH}»`,
      );
      return;
    }

    if (d.step === "wish") {
      d.wish = text === "/skip" ? "" : text.slice(0, 240);
      d.step = "from";
      await ctx.reply(
        "Шаг 3 из 3. Подписать твоим именем? Напиши имя или /skip.",
      );
      return;
    }

    if (d.step === "from") {
      d.from = text === "/skip" ? "" : text.slice(0, 48);
      drafts.delete(ctx.from.id);

      const gift = { to: d.to, wish: d.wish, from: d.from };

      // ————— Режим видео: ничего не хостим, просто печём mp4 —————
      if (videoMode) {
        const status = await ctx.reply(
          "Собираю видео… это займёт секунд 20. Не закрывай чат 🌸",
        );

        let file;
        let cover = null;
        let lastReport = 0;
        try {
          // в тестах подменяется, в бою — настоящий рендер через ffmpeg
          const render =
            renderVideo || (await import("./renderVideo.mjs")).renderGiftVideo;
          const rendered = await render({
            to: gift.to,
            wish: gift.wish,
            from: gift.from,
            out: process.env.VIDEO_OUT || undefined,
            onProgress: (p) => {
              // не чаще, чем раз в ~5 секунд, чтобы не упереться в лимиты Telegram
              if (p - lastReport >= 0.35) {
                lastReport = p;
                ctx.api
                  .editMessageText(ctx.chat.id, status.message_id, `Собираю видео… ${Math.round(p * 100)}%`)
                  .catch(() => {});
              }
            },
          });
          // рендер возвращает { file, cover } — но умеет и просто строку
          file = typeof rendered === "string" ? rendered : rendered.file;
          cover = typeof rendered === "string" ? null : rendered.cover || null;
        } catch (err) {
          console.error("Видео не собралось:", err);
          const reason = String(err && err.message ? err.message : err).slice(0, 300);
          await ctx.reply(
            "Не смог собрать видео.\n" +
              `Причина: ${reason}\n\n` +
              "Обычно лечится так: поставить ffmpeg (apt install ffmpeg / brew install ffmpeg) " +
              "или задать FFMPEG_PATH. Ещё вариант — выключить видео-режим и дать боту WEBAPP_URL.",
          );
          return;
        }

        const caption =
          `Подарок для ${gift.to} 🌸\n` +
          (gift.wish ? `«${gift.wish}»\n` : "") +
          (gift.from ? `— ${gift.from}` : "");

        try {
          await ctx.replyWithVideo(new InputFile(file), {
            caption: caption.trim().slice(0, 1024),
            supports_streaming: true,
            width: 480,
            height: 854,
            duration: 17,
            // обложка для чата: видно распустившийся цветок ещё до нажатия play
            ...(cover ? { thumbnail: new InputFile(cover) } : {}),
          });
        } finally {
          // чистим временные файлы
          await unlink(file).catch(() => {});
          if (cover) await unlink(cover).catch(() => {});
          // убираем «Собираю видео…»
          await ctx.api.deleteMessage(ctx.chat.id, status.message_id).catch(() => {});
        }
        return;
      }

      // ————— Режим ссылки: сохраняем подарок и даём кнопку —————
      const id = await store.save(gift);
      const { text: body, link } = giftMessage(gift, id);

      const kb = new InlineKeyboard().url("🎁 Открыть подарок", link);
      await ctx.reply(body, { reply_markup: kb, disable_web_page_preview: true });
    }
  });

  bot.catch((err) => {
    console.error("Ошибка бота:", err.error || err);
  });

  return bot;
}

// ————— Запуск как отдельного процесса —————
// Сравнивать надо пути, а не строки: `file://C:\...` (Windows) и `file:///C:/...`
// никогда не совпадут, и бот молча выходил с «Бот остановился».
const isMain =
  process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;

if (isMain && process.argv.includes("--selftest")) {
  // Быстрая диагностика: помогает понять, почему бот не стартует
  console.log("Диагностика бота «Сияющие лилии»");
  console.log("  платформа : " + process.platform);
  console.log("  node      : " + process.version);
  console.log("  папка     : " + process.cwd());
  console.log("  файл      : " + process.argv[1]);
  console.log("  isMain    : " + isMain);
  console.log("  токен     : " + (process.env.BOT_TOKEN ? "найден" : "НЕ найден"));
  console.log("  webAppUrl : " + (process.env.WEBAPP_URL || "— (режим видео)"));
  process.exit(0);
}

if (isMain) {
  // Токен ищем в переменных окружения и .env; если нет — просто спросим один раз,
  // запомним в .env и больше спрашивать не будем.
  if (!process.env.BOT_TOKEN) {
    console.log(
      "Токен бота не найден.\n" +
        "Возьми его у @BotFather (команда /newbot или /token) и вставь сюда — сохраню в .env.\n",
    );
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const typed = (await rl.question("BOT_TOKEN: ")).trim();
    rl.close();
    if (!typed) {
      console.error("Токен пустой — без него никак. Попробуй ещё раз: npm run bot");
      process.exit(1);
    }
    saveEnvValue("BOT_TOKEN", typed);
    console.log("Сохранил в .env — больше спрашивать не буду.\n");
  }
  const token = process.env.BOT_TOKEN;

  const webAppUrl = (process.env.WEBAPP_URL || "").replace(/\/+$/, "");

  const store = createGiftStore(process.env.GIFTS_FILE || undefined);
  const bot = createBot({ token, webAppUrl, store });

  console.log("Подключаюсь к Telegram…");

  // Покажем, что процесс жив, даже если Telegram молчит
  const startedAt = Date.now();
  const pulse = setInterval(() => {
    const sec = Math.round((Date.now() - startedAt) / 1000);
    console.log(`  …всё ещё подключаюсь (${sec} с). Если долго — проверь интернет или токен.`);
  }, 15000);

  // Проверка токена: если он кривой, скажем сразу и внятно
  try {
    const me = await bot.api.getMe();
    console.log(`Токен принят: @${me.username}`);
  } catch (err) {
    clearInterval(pulse);
    console.error("");
    console.error("Telegram не принял запрос:", err && err.message ? err.message : err);
    console.error(
      "Если в тексте есть «Unauthorized» или «401» — токен неверный: возьми актуальный у @BotFather.\n" +
        "Если «fetch failed» / «ETIMEDOUT» / «ENOTFOUND» — нет связи с api.telegram.org:\n" +
        "  • проверь интернет;\n" +
        "  • если ты в России или за корпоративной сетью — api.telegram.org может быть заблокирован,\n" +
        "    тогда включи VPN (или прокси: HTTPS_PROXY=http://хост:порт npm run bot).",
    );
    process.exit(1);
  }

  bot
    .start({
      onStart: (me) => {
        console.log(`Бот @${me.username} запущен`);
        if (webAppUrl) {
          console.log(`Режим ссылки: подарки ведут на ${webAppUrl}/?g=<id>`);
        } else {
          console.log("Режим видео: бот сам нарисует mp4 и пришлёт файлом (хостинг не нужен)");
        }
        console.log("Напиши боту /start в Telegram. Чтобы остановить — Ctrl+C.");
        clearInterval(pulse);
      },
    })
    .catch((err) => {
      clearInterval(pulse);
      console.error("");
      console.error("Не смог подключиться к Telegram:", err && err.message ? err.message : err);
      console.error(
        "Чаще всего это: неверный токен, нет интернета или блокировка api.telegram.org.\n" +
          "Проверь токен командой: npm run bot:check",
      );
      process.exit(1);
    });
}
