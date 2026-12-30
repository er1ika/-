/**
 * Хранилище подарков для Telegram-бота.
 *
 * Telegram разрешает в start-ссылке только латиницу, цифры, «_» и «-»
 * (до 64 символов), поэтому русское имя в ссылку не влезает.
 * Решение: генерируем короткий id, а само пожелание складываем в JSON-файл.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";

const DEFAULT_FILE = resolve(process.cwd(), "bot/data/gifts.json");

/** Создать хранилище. Файл читается один раз и пишется на каждое изменение. */
export function createGiftStore(file = DEFAULT_FILE) {
  let data = null;

  async function load() {
    if (data) return data;
    try {
      data = JSON.parse(await readFile(file, "utf8"));
    } catch {
      data = {};
    }
    return data;
  }

  async function persist() {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data, null, 2), "utf8");
  }

  return {
    file,
    /** Сохранить подарок, вернуть его id. */
    async save(gift) {
      await load();
      let id;
      do {
        id = randomBytes(4).toString("hex"); // 8 hex-символов
      } while (data[id]);
      data[id] = {
        to: String(gift.to || "").slice(0, 48),
        wish: String(gift.wish || "").slice(0, 240),
        from: String(gift.from || "").slice(0, 48),
        createdAt: new Date().toISOString(),
      };
      await persist();
      return id;
    },

    /** Достать подарок по id (или null). */
    async get(id) {
      await load();
      return data[String(id)] || null;
    },
  };
}
