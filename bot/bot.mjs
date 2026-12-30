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
 * Переменные окружения:
 *   BOT_TOKEN   — токен от @BotFather (обязательно)
 *   WEBAPP_URL  — адрес сайта с цветком, например https://lilies.example.ru
 *   GIFTS_FILE  — где хранить подарки (по умолчанию bot/data/gifts.json)
 *
 * Запуск:  BOT_TOKEN=... WEBAPP_URL=... npm run bot
 */
import { Bot, InlineKeyboard } from "grammy";
import { createGiftStore } from "./store.mjs";

const escapeHtml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const DEFAULT_WISH = "Нежность в каждом символе.";

/**
 * Собирает бота. Вынесено в функцию, чтобы можно было тестировать
 * без сети: достаточно подменить transport у bot.api.
 */
export function createBot({ token, webAppUrl, store }) {
  const bot = new Bot(token);
  const base = String(webAppUrl || "").replace(/\/+$/, "");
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
const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;

if (isMain) {
  const token = process.env.BOT_TOKEN;
  if (!token) {
    console.error(
      "Нет BOT_TOKEN. Получи токен у @BotFather и запусти:\n" +
        "  BOT_TOKEN=123:abc WEBAPP_URL=https://твой-сайт npm run bot",
    );
    process.exit(1);
  }

  const webAppUrl = (process.env.WEBAPP_URL || "").replace(/\/+$/, "");
  if (!webAppUrl) {
    console.warn(
      "WEBAPP_URL не задан: ссылки будут вида /?g=... без домена. " +
        "Укажи WEBAPP_URL, чтобы кнопка вела на сайт.",
    );
  }

  const store = createGiftStore(process.env.GIFTS_FILE || undefined);
  const bot = createBot({ token, webAppUrl, store });

  bot.start({
    onStart: (me) => {
      console.log(`Бот @${me.username} запущен`);
      if (webAppUrl) console.log(`Подарки будут вести на ${webAppUrl}/?g=<id>`);
    },
  });
}
