#!/usr/bin/env node
/**
 * Крошечный статический сервер для «Сияющих лилий».
 * Нужен, потому что index.html использует ES-модули (src/app.js):
 * по file:// браузеры их не грузят.
 *
 *   npm start            → http://localhost:4173
 *   PORT=8080 npm start  → http://localhost:8080
 */
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createGiftStore } from "./bot/store.mjs";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "0.0.0.0";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const gifts = createGiftStore(process.env.GIFTS_FILE || undefined);

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    let pathname = decodeURIComponent(url.pathname);

    // API для Telegram-бота: отдать пожелание по короткому id
    const apiMatch = pathname.match(/^\/api\/gift\/([A-Za-z0-9_-]{1,32})$/);
    if (apiMatch) {
      const gift = await gifts.get(apiMatch[1]);
      if (!gift) {
        res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: "not_found" }));
        return;
      }
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        "access-control-allow-origin": "*",
      });
      res.end(JSON.stringify(gift));
      return;
    }

    if (pathname.endsWith("/")) pathname += "index.html";

    // защита от выхода за пределы каталога
    const target = normalize(join(root, pathname));
    if (!target.startsWith(root)) {
      res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
      res.end("403");
      return;
    }

    let file = target;
    const info = await stat(file).catch(() => null);
    if (info && info.isDirectory()) file = join(file, "index.html");

    const body = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("404 — не найдено");
  }
});

server.listen(port, host, () => {
  console.log(`Сияющие лилии → http://localhost:${port}`);
  if (host === "0.0.0.0") {
    // Печатаем адреса в локальной сети — по ним сайт откроется с телефона,
    // если он в том же Wi-Fi.
    for (const [name, addrs] of Object.entries(networkInterfaces())) {
      for (const a of addrs || []) {
        if (a.family === "IPv4" && !a.internal) console.log(`  с телефона (${name}): http://${a.address}:${port}`);
      }
    }
  }
});
