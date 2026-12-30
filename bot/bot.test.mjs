#!/usr/bin/env node
/**
 * Проверка бота без сети: подменяем transport у grammy и «проигрываем»
 * диалоги в обоих режимах — со ссылкой (нужен сайт) и с видео (сайт не нужен).
 *
 *   node bot/bot.test.mjs
 */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createBot } from "./bot.mjs";

const dir = await mkdtemp(join(tmpdir(), "lilies-bot-"));

/** Мок Telegram: собирает всё, что бот «отправил», и умеет отвечать ok. */
function mockTelegram(bot) {
  const sent = [];
  bot.botInfo = { id: 1, is_bot: true, first_name: "Lilies", username: "lilies_gift_bot" };
  bot.api.config.use(async (_prev, method, payload) => {
    sent.push({ method, payload });
    if (method === "sendMessage") {
      return {
        ok: true,
        result: {
          message_id: sent.length,
          date: 0,
          chat: { id: payload.chat_id, type: "private" },
          text: payload.text,
        },
      };
    }
    if (method === "sendVideo") return { ok: true, result: { message_id: 999, date: 0 } };
    return { ok: true, result: true };
  });
  return sent;
}

const USER = { id: 555, is_bot: false, first_name: "Тест" };

/** Изображает апдейт «человек написал text», как это делает Telegram. */
function updateFor(text) {
  const cmd = text.match(/^\/[a-z_]+/);
  return {
    update_id: Math.floor(Math.random() * 1e9),
    message: {
      message_id: 1,
      date: 0,
      chat: { id: USER.id, type: "private" },
      from: USER,
      text,
      ...(cmd ? { entities: [{ offset: 0, length: cmd[0].length, type: "bot_command" }] } : {}),
    },
  };
}

async function say(bot, sent, text) {
  sent.length = 0;
  await bot.handleUpdate(updateFor(text));
  return sent.map((s) => s.payload);
}

// ————————————————————————————————————————————
// Режим 1: ссылка на сайт (нужен WEBAPP_URL и хостинг)
// ————————————————————————————————————————————
{
  const { createGiftStore } = await import("./store.mjs");
  const store = createGiftStore(join(dir, "gifts.json"));
  const bot = createBot({ token: "123:TEST", webAppUrl: "https://lilies.example.ru", store });
  const sent = mockTelegram(bot);

  let out = await say(bot, sent, "/start");
  assert.match(out[0].text, /Шаг 1 из 3/);
  console.log("1. /start →", out[0].text.split("\n").pop());

  out = await say(bot, sent, "Аня");
  assert.match(out[0].text, /Аня/);
  console.log("2. имя →", out[0].text.split("\n")[0]);

  out = await say(bot, sent, "Пусть сегодняшний день станет чуть теплее.");
  assert.match(out[0].text, /Шаг 3 из 3/);
  console.log("3. пожелание →", out[0].text);

  out = await say(bot, sent, "Артём");
  const msg = out[0];
  assert.match(msg.text, /Подарок готов/);
  assert.match(msg.text, /Кому: Аня/);
  assert.match(msg.text, /От: Артём/);
  const link = msg.reply_markup.inline_keyboard[0][0].url;
  assert.match(link, /^https:\/\/lilies\.example\.ru\/\?g=[0-9a-f]{8}$/);
  console.log("4. подарок →", link);

  const id = link.split("?g=")[1];
  const gift = await store.get(id);
  assert.equal(gift.to, "Аня");
  assert.equal(gift.from, "Артём");
  console.log("5. хранилище →", JSON.stringify(gift));

  out = await say(bot, sent, `/start ${id}`);
  assert.match(out[0].text, /Тебе подарок от Артём/);
  assert.equal(out[0].reply_markup.inline_keyboard[0][0].url, link);
  console.log("6. /start <id> →", out[0].text.split("\n")[0]);

  await say(bot, sent, "/start");
  out = await say(bot, sent, "/cancel");
  assert.match(out[0].text, /отменил/i);
  out = await say(bot, sent, "привет");
  assert.match(out[0].text, /Напиши \/start/);
  console.log("7. /cancel →", out[0].text);

  await say(bot, sent, "/start");
  out = await say(bot, sent, "/whatever");
  assert.match(out[0].text, /Не понял команду/);
  console.log("7b. чужая команда →", out[0].text);

  await say(bot, sent, "/start");
  await say(bot, sent, "Катя");
  await say(bot, sent, "/skip");
  out = await say(bot, sent, "/skip");
  assert.match(out[0].text, /Нежность в каждом символе\./);
  console.log("8. /skip →", out[0].text.split("\n").find((l) => l.startsWith("Пожелание")));
}

// ————————————————————————————————————————————
// Режим 2: видео (хостинг не нужен — только BOT_TOKEN)
// ————————————————————————————————————————————
{
  const { createGiftStore } = await import("./store.mjs");
  const store = createGiftStore(join(dir, "gifts-video.json"));
  let renderCalls = 0;

  const bot = createBot({
    token: "123:TEST",
    webAppUrl: "", // сайта нет
    store,
    renderVideo: async (opts) => {
      renderCalls++;
      assert.equal(opts.to, "Аня");
      assert.equal(opts.wish, "Тёплого вечера");
      return { file: "/tmp/fake-gift.mp4", cover: "/tmp/fake-gift.jpg" };
    },
  });
  const sent = mockTelegram(bot);

  await say(bot, sent, "/start");
  await say(bot, sent, "Аня");
  await say(bot, sent, "Тёплого вечера");

  sent.length = 0;
  await bot.handleUpdate(updateFor("Артём"));

  // сначала «Собираю видео…», потом файл
  const methods = sent.map((s) => s.method);
  assert.ok(methods.includes("sendVideo"), `ожидали sendVideo, получили: ${methods}`);
  assert.equal(renderCalls, 1);

  const video = sent.find((s) => s.method === "sendVideo").payload;
  assert.equal(video.supports_streaming, true);
  // обложка едет вместе с видео, иначе в чате виден чёрный первый кадр
  assert.ok(video.thumbnail, "ожидали thumbnail (обложку) у видео");
  console.log("   обложка:", typeof video.thumbnail === "object" ? "приложена" : video.thumbnail);
  assert.match(video.caption, /Подарок для Аня/);
  assert.match(video.caption, /Тёплого вечера/);
  assert.match(video.caption, /— Артём/);

  console.log("9. режим видео →", methods.join(" → "));
  console.log("   caption:", video.caption.replace(/\n/g, " | "));
}

console.log("\nВсе проверки бота прошли ✓");
