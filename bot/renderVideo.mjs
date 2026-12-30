/**
 * Видео-версия подарка: тот же цветок, но запечённый в mp4.
 *
 * Зачем: видео можно отправить прямо в чат Telegram — не нужен ни хостинг,
 * ни HTTPS, ни сайт. Получательница просто нажимает «play».
 *
 *   import { renderGiftVideo } from "./renderVideo.mjs";
 *   const file = await renderGiftVideo({ to: "Аня", wish: "...", out: "/tmp/gift.mp4" });
 */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { createCanvas } from "@napi-rs/canvas";
import { createFlowerRenderer, clamp, smoothstep } from "../src/lilies.js";

const require = createRequire(import.meta.url);

/** Путь к ffmpeg: из пакета @ffmpeg-installer, иначе системный. */
export function findFfmpeg() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    return require("@ffmpeg-installer/ffmpeg").path;
  } catch {
    return "ffmpeg";
  }
}

export const VIDEO = {
  width: 480,
  height: 854,
  fps: 20,
  duration: 16.5,
  // моменты сценария, секунды видео
  captionIn: 3.2,
  captionOut: 7.4,
  scatterStart: 7.6,
  scatterEnd: 10.9,
  cardAt: 11.1,
  fadeOut: 15.8,
};

const DEFAULT_WISH = "Нежность в каждом символе.";

/** Разбить текст на строки по ширине кадра (никаких обрезанных краёв). */
export function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawLines(ctx, lines, x, y, lineHeight, align = "center") {
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => ctx.fillText(line, x, startY + i * lineHeight));
}

function drawCaption(ctx, w, h, text, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `300 24px Georgia, "Times New Roman", "DejaVu Serif", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255, 244, 232, 0.94)";
  ctx.shadowColor = "rgba(255, 210, 190, 0.55)";
  ctx.shadowBlur = 26;
  const lines = wrapText(ctx, text, w - 72);
  drawLines(ctx, lines, w / 2, h - Math.round(h * 0.13), 32);
  ctx.restore();
}

function drawCard(ctx, w, h, { title, wish, to, from }, alpha) {
  if (alpha <= 0.01) return;
  const cy = h * 0.46;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // мягкое свечение под карточкой
  const glow = ctx.createRadialGradient(w / 2, cy, 10, w / 2, cy, w * 0.6);
  glow.addColorStop(0, "rgba(255, 205, 190, 0.22)");
  glow.addColorStop(1, "rgba(255, 205, 190, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, cy - w * 0.6, w, w * 1.2);

  ctx.fillStyle = "rgba(255, 246, 236, 0.96)";
  ctx.font = `400 36px Georgia, "Times New Roman", "DejaVu Serif", serif`;
  ctx.shadowColor = "rgba(255, 220, 200, 0.4)";
  ctx.shadowBlur = 24;
  ctx.fillText(title, w / 2, cy - 46);

  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(255, 232, 219, 0.88)";
  ctx.font = `italic 400 20px Georgia, "Times New Roman", "DejaVu Serif", serif`;
  const wishLines = wrapText(ctx, wish, w - 96);
  drawLines(ctx, wishLines, w / 2, cy + 8, 27);

  let noteY = cy + 8 + (wishLines.length * 27) / 2 + 26;
  if (to) {
    ctx.fillStyle = "rgba(185, 220, 198, 0.9)";
    ctx.font = `400 17px Georgia, "Times New Roman", "DejaVu Serif", serif`;
    const toLines = wrapText(ctx, `${to}, это тебе`, w - 96);
    drawLines(ctx, toLines, w / 2, noteY, 23);
    noteY += toLines.length * 23 + 20;
  }
  if (from) {
    ctx.fillStyle = "rgba(255, 232, 219, 0.62)";
    ctx.font = `400 15px Georgia, "Times New Roman", "DejaVu Serif", serif`;
    drawLines(ctx, wrapText(ctx, `— ${from}`, w - 96), w / 2, noteY, 20);
  }
  ctx.restore();
}

/** Нарисовать один кадр в уже готовый контекст (используется и для превью). */
export function drawVideoFrame(renderer, ctx, time, gift) {
  const { width: w, height: h } = renderer.canvas;
  const V = VIDEO;

  const scatter = clamp((time - V.scatterStart) / (V.scatterEnd - V.scatterStart));
  const cardAlpha = smoothstep(V.cardAt, V.cardAt + 1.1, time);
  const dim = 1 - 0.66 * cardAlpha;

  renderer.draw(time, { scatter, dim, background: true });

  // подпись под цветком
  const capAlpha =
    Math.min(
      smoothstep(V.captionIn, V.captionIn + 0.8, time),
      1 - smoothstep(V.captionOut, V.captionOut + 0.7, time),
    ) * (1 - cardAlpha);
  drawCaption(ctx, w, h, gift.wish || DEFAULT_WISH, capAlpha);

  // финальная карточка
  drawCard(
    ctx,
    w,
    h,
    { title: "Сияющие лилии", wish: gift.wish || DEFAULT_WISH, to: gift.to, from: gift.from },
    cardAlpha,
  );

  // плавно в чёрный в самом конце
  const out = smoothstep(V.fadeOut, V.duration, time);
  if (out > 0.001) {
    ctx.save();
    ctx.fillStyle = `rgba(4, 5, 10, ${out.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

/**
 * Обложка для чата: распустившийся цветок. Telegram показывает её до нажатия,
 * иначе вместо видео виден почти чёрный первый кадр.
 * Вызывается на уже готовом renderer — дёшево (один кадр).
 */
export function renderCover(renderer, gift = {}) {
  const { width: w, height: h } = renderer.canvas;
  const ctx = renderer.ctx;

  // цветок уже распущен, чуть повёрнут и смотрит на зрителя
  renderer.draw(6.4, { scatter: 0, dim: 1, background: true });

  // лёгкая виньетка, чтобы буквы не липли к краям превью
  const grad = ctx.createRadialGradient(w / 2, h * 0.46, w * 0.25, w / 2, h * 0.46, w * 0.95);
  grad.addColorStop(0, "rgba(4,5,10,0)");
  grad.addColorStop(1, "rgba(4,5,10,0.7)");
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  return { ctx, w, h };
}

/**
 * Собрать mp4 с подарком.
 * @param {{to?: string, wish?: string, from?: string, out?: string, cover?: string, withCover?: boolean, onProgress?: (p: number) => void}} options
 * @returns {Promise<string>} путь к mp4
 */
export async function renderGiftVideo(options = {}) {
  const V = VIDEO;
  const gift = { to: options.to || "", wish: options.wish || "", from: options.from || "" };
  const out =
    options.out ||
    `${tmpdir()}/lilies-${randomBytes(4).toString("hex")}.mp4`;

  await mkdir(dirname(out), { recursive: true });

  const canvas = createCanvas(V.width, V.height);
  const ctx = canvas.getContext("2d");
  const renderer = createFlowerRenderer(canvas);
  renderer.resize(V.width, V.height, 1);

  // Обложка = тот же цветок, только распустившийся. Пишем отдельным jpeg,
  // чтобы Telegram показывал её в чате вместо чёрного первого кадра.
  let cover = options.cover || null;
  if (options.withCover !== false) {
    renderCover(renderer, gift);
    cover = cover || `${out.replace(/\.mp4$/i, "")}.jpg`;
    await mkdir(dirname(cover), { recursive: true });
    const jpg = await canvas.encode("jpeg", 88);
    const { writeFile } = await import("node:fs/promises");
    await writeFile(cover, jpg);
  }

  const totalFrames = Math.ceil(V.duration * V.fps);
  const ffmpeg = findFfmpeg();

  // Если обложка есть и ffmpeg её понимает — приклеиваем как attached_pic
  const inputArgs = ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba",
    "-s", `${V.width}x${V.height}`, "-r", String(V.fps), "-i", "-"];
  if (cover && existsSync(cover)) inputArgs.push("-i", cover);

  const mapArgs = cover && existsSync(cover)
    ? [
        "-map", "0:v:0",
        "-map", "1:v:0",
        "-c:v:0", "libx264",
        "-preset", "veryfast",
        "-crf", "26",
        "-pix_fmt:v:0", "yuv420p",
        "-c:v:1", "mjpeg",
        "-disposition:v:1", "attached_pic",
      ]
    : [
        "-map", "0:v:0",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "26",
        "-pix_fmt", "yuv420p",
      ];

  const proc = spawn(
    ffmpeg,
    [...inputArgs, ...mapArgs, "-an", "-movflags", "+faststart", out],
    { stdio: ["pipe", "inherit", "inherit"] },
  );

  const done = new Promise((resolve, reject) => {
    proc.on("error", (err) =>
      reject(
        new Error(
          `Не удалось запустить ffmpeg (${ffmpeg}): ${err.message}. ` +
            "Поставь ffmpeg (apt install ffmpeg / brew install ffmpeg) или задай FFMPEG_PATH.",
        ),
      ),
    );
    proc.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`ffmpeg завершился с кодом ${code}`)),
    );
  });

  for (let i = 0; i < totalFrames; i++) {
    const time = i / V.fps;
    drawVideoFrame(renderer, ctx, time, gift);

    const data = ctx.getImageData(0, 0, V.width, V.height).data;
    const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);

    if (!proc.stdin.write(buf)) {
      await new Promise((r) => proc.stdin.once("drain", r));
    }

    if (options.onProgress && i % 24 === 0) options.onProgress(i / totalFrames);
  }

  proc.stdin.end();
  await done;
  return { file: out, cover: cover || null };
}
