#!/usr/bin/env node
/**
 * Собрать видео-подарок руками, без всякого бота и хостинга.
 *
 *   node bot/makeVideo.mjs --to "Аня" --wish "Пусть сегодняшний день станет чуть теплее." --from "Артём"
 *
 * На выходе — mp4, который можно просто перетащить в чат Telegram.
 */
import { renderGiftVideo, VIDEO } from "./renderVideo.mjs";
import { loadEnv } from "./env.mjs";

loadEnv();

function arg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const to = arg("to");
const wish = arg("wish", "Нежность в каждом символе.");
const from = arg("from");
const out = arg("out", "lilies-gift.mp4");

console.log(
  `Собираю ${VIDEO.width}×${VIDEO.height}, ${VIDEO.duration} с — на это уйдёт ~15 секунд…`,
);

const t0 = Date.now();
const file = await renderGiftVideo({
  to,
  wish,
  from,
  out,
  onProgress: (p) => process.stdout.write(`\r${Math.round(p * 100)}%`),
});
console.log(`\nГотово: ${file} (${((Date.now() - t0) / 1000).toFixed(1)} с)`);
