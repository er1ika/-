#!/usr/bin/env node
/**
 * Собирает сайт «Сияющие лилии» в ОДИН файл docs/index.html.
 *
 * Зачем: на GitHub Pages раздача идёт из папки docs/, и если положить туда
 * обычный index.html со ссылками на ../styles.css и ../src/*.js, они не откроются
 * (страница не может выйти выше своей папки). Поэтому стили и скрипты
 * вшиваются прямо в файл — один html, ноль внешних запросов.
 *
 *   node docs-bundle.mjs        → docs/index.html
 *   npm run site:build          то же самое
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));

function bundleJs() {
  let lilies = readFileSync(join(root, "src/lilies.js"), "utf8");
  let app = readFileSync(join(root, "src/app.js"), "utf8");
  app = app.replace('import { createFlowerRenderer, CARD, clamp } from "./lilies.js";', "");
  let js = lilies + "\n\n" + app;
  js = js.replace(/^export\s+(?=(const|let|var|function|class|async))/gm, "");
  return js;
}

function build() {
  let html = readFileSync(join(root, "index.html"), "utf8");
  const css = readFileSync(join(root, "styles.css"), "utf8");
  const js = bundleJs();

  html = html.replace(
    /<link rel="stylesheet" href="\.\/styles\.css"\s*\/>/,
    `<style>\n${css}\n</style>`,
  );
  html = html.replace(
    /<script type="module" src="\.\/src\/app\.js"><\/script>/,
    `<script type="module">\n${js}\n</script>`,
  );
  // canonical больше не нужен — страница самодостаточна
  html = html.replace(/\s*<link rel="canonical"[^>]*>/, "");

  mkdirSync(join(root, "docs"), { recursive: true });
  writeFileSync(join(root, "docs/index.html"), html, "utf8");
  copyFileSync(join(root, "lilies-gift-example.jpg"), join(root, "docs/preview.jpg"));
  const kb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(0);
  console.log(`docs/index.html готов — ${kb} КБ, всё внутри одного файла.`);
}

build();
