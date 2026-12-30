#!/usr/bin/env node
/**
 * Проверка бота без сети: подменяем transport у grammy и «проигрываем»
 * диалог /start → имя → пожелание → подпись → ссылка.
 *
 *   node bot/bot.test.mjs
 */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createBot } from "./bot.mjs";
import { createGiftStore } from "./store.mjs";

const dir = await mkdtemp(join(tmpdir(), "lilies-bot-"));
const store = createGiftStore(join(dir, "gifts.json"));
const sent = [];

const bot = createBot({
  token: "123:TEST",
  webAppUrl: "https://lilies.example.ru",
  store,
});

// Перехватываем всё, что бот отправляет в Telegram
bot.botInfo = { id: 1, is_bot: true, first_name: "Lilies", username: "lilies_gift_bot" };
bot.api.config.use(async (prev, method, payload) => {
  sent.push({ method, payload });
  if (method === "sendMessage") {
    return { ok: true, result: { message_id: sent.length, date: 0, chat: { id: payload.chat_id, type: "private" } } };
  }
  return { ok: true, result: true };
});

const USER = { id: 555, is_bot: false, first_name: "Тест" };

async function say(text) {
  sent.length = 0;
  // Как в настоящем Telegram: у команд есть сущность bot_command
  const cmd = text.match(/^\/[a-z_]+/);
  const update = {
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
  await bot.handleUpdate(update);
  return sent.map((s) => s.payload);
}

// 1. /start — приветствие и первый вопрос
let out = await say("/start");
assert.match(out[0].text, /Шаг 1 из 3/);
console.log("1. /start →", out[0].text.split("\n").pop());

// 2. имя
out = await say("Аня");
assert.match(out[0].text, /Аня/);
assert.match(out[0].text, /Шаг 2 из 3/);
console.log("2. имя →", out[0].text.split("\n")[0]);

// 3. пожелание
out = await say("Пусть сегодняшний день станет чуть теплее.");
assert.match(out[0].text, /Шаг 3 из 3/);
console.log("3. пожелание →", out[0].text);

// 4. подпись — готовый подарок со ссылкой и кнопкой
out = await say("Артём");
const msg = out[0];
assert.match(msg.text, /Подарок готов/);
assert.match(msg.text, /Кому: Аня/);
assert.match(msg.text, /Пусть сегодняшний день станет чуть теплее\./);
assert.match(msg.text, /От: Артём/);
const link = msg.reply_markup.inline_keyboard[0][0].url;
assert.match(link, /^https:\/\/lilies\.example\.ru\/\?g=[0-9a-f]{8}$/);
console.log("4. подарок →", link);

// 5. по этой же ссылке подарок находится в хранилище
const id = link.split("?g=")[1];
const gift = await store.get(id);
assert.equal(gift.to, "Аня");
assert.equal(gift.from, "Артём");
assert.equal(gift.wish, "Пусть сегодняшний день станет чуть теплее.");
console.log("5. хранилище →", JSON.stringify(gift));

// 6. /start <id> — переход по ссылке из бота даёт кнопку
out = await say(`/start ${id}`);
assert.match(out[0].text, /Тебе подарок от Артём/);
assert.equal(out[0].reply_markup.inline_keyboard[0][0].url, link);
console.log("6. /start <id> →", out[0].text);

// 7. /cancel посреди диалога
await say("/start");
out = await say("/cancel");
assert.match(out[0].text, /отменил/i);
out = await say("привет");
assert.match(out[0].text, /Напиши \/start/);
console.log("7. /cancel →", out[0].text);

// 7b. незнакомая команда не превращается в имя
await say("/start");
out = await say("/whatever");
assert.match(out[0].text, /Не понял команду/);
out = await say("Аня");
assert.match(out[0].text, /Записал: Аня/);
console.log("7b. чужая команда →", out[0].text.split("\n")[0]);

// 8. /skip на пожелании подставляет пожелание по умолчанию
await say("/start");
await say("Катя");
out = await say("/skip");
assert.match(out[0].text, /Шаг 3 из 3/);
out = await say("/skip");
assert.match(out[0].text, /Нежность в каждом символе\./);
console.log("8. /skip →", out[0].text.split("\n").find((l) => l.startsWith("Пожелание")));

console.log("\nВсе проверки бота прошли ✓");
