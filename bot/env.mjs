/**
 * Крошечный загрузчик .env без зависимостей.
 *
 * Зачем: на Windows/в cmd нельзя написать `BOT_TOKEN=... npm run bot`.
 * Проще положить токен в файл .env рядом и запускать просто `npm run bot`.
 *
 * Формат:
 *   BOT_TOKEN=123456:AA...
 *   WEBAPP_URL=https://example.ru   # необязательно
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

/** Разобрать содержимое .env в объект. */
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    // убрать кавычки и комментарий в конце строки
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      const hash = value.indexOf(" #");
      if (hash !== -1) value = value.slice(0, hash).trim();
    }
    if (key) out[key] = value;
  }
  return out;
}

/** Записать/обновить одну переменную в .env (создаст файл, если его нет). */
export function saveEnvValue(key, value, file = join(process.cwd(), ".env")) {
  let text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const line = `${key}=${value}`;
  const re = new RegExp(`^\s*${key}\s*=.*$`, "m");
  if (re.test(text)) text = text.replace(re, line);
  else text = (text.replace(/\s*$/, "\n") || "") + line + "\n";
  writeFileSync(file, text, "utf8");
  process.env[key] = value;
  return file;
}

/** Подхватить .env из текущей папки или из корня проекта. Не перетирает уже заданные переменные. */
export function loadEnv(paths = [".env", join(process.cwd(), ".env")]) {
  const candidates = [...new Set(paths.map((p) => resolve(p)))];
  const loaded = [];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const parsed = parseEnv(readFileSync(file, "utf8"));
    for (const [k, v] of Object.entries(parsed)) {
      if (process.env[k] === undefined) process.env[k] = v;
    }
    loaded.push(file);
  }
  return loaded;
}
