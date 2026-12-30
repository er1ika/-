/*
 * Сияющие лилии — «оркестровка» подарка.
 * Здесь только время и экраны; считает и рисует — lilies.js.
 */
import { createFlowerRenderer, CARD, clamp } from "./lilies.js";

const $ = (id) => document.getElementById(id);

const canvas = $("scene");
const intro = $("intro");
const openBtn = $("open-gift");
const caption = $("caption");
const card = $("card");
const cardTitle = $("card-title");
const cardWish = $("card-wish");
const cardSign = $("card-sign");
const cardEyebrow = $("card-eyebrow");
const againBtn = $("again");

// ————— Сценарий, секунды с нажатия «Открыть подарок» —————
const TIMELINE = {
  captionAt: 2.8, // подпись под цветком
  scatterStart: 8.2, // лепестки начинают разлетаться
  scatterEnd: 11.6, // разлёт закончен
};

/** Персонализация через адрес: ?to=Аня&wish=... */
const params = new URLSearchParams(window.location.search);
const to = (params.get("to") || "").trim().slice(0, 24);
const wish = (params.get("wish") || CARD.wish).trim().slice(0, 160) || CARD.wish;
const from = (params.get("from") || "").trim().slice(0, 24);

const renderer = createFlowerRenderer(canvas);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let phase = "intro"; // intro | bloom | scatter | card
let elapsed = 0; // секунды с начала цветения
let lastFrame = 0;
let rafId = 0;
let started = false;
let introTimer = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.resize(window.innerWidth, window.innerHeight, dpr);
}

function frameState() {
  const scatter = clamp(
    (elapsed - TIMELINE.scatterStart) / (TIMELINE.scatterEnd - TIMELINE.scatterStart),
  );
  return { scatter, dim: phase === "card" ? 0.34 : 1 };
}

/** Тихий кадр заставки: призрак цветка в темноте. */
function drawIdle(dim = 0.13) {
  renderer.draw(3.6, { scatter: 0, dim, background: true });
}

/** «Дыхание» заставки. */
function idleLoop(now) {
  if (phase !== "intro") return;
  const breath = 0.11 + 0.05 * (0.5 + 0.5 * Math.sin(now / 3200));
  drawIdle(breath);
  rafId = requestAnimationFrame(idleLoop);
}

function loop(now) {
  if (!lastFrame) lastFrame = now;
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  elapsed += dt;

  const { scatter, dim } = frameState();
  renderer.draw(elapsed, { scatter, dim, background: true });

  if (phase === "bloom") {
    if (elapsed >= TIMELINE.captionAt) caption.classList.add("is-visible");
    if (elapsed >= TIMELINE.scatterStart) phase = "scatter";
  } else if (phase === "scatter") {
    if (elapsed >= TIMELINE.scatterEnd) {
      phase = "card";
      showCard();
    }
  }

  rafId = requestAnimationFrame(loop);
}

function showCard() {
  cardTitle.textContent = CARD.title;
  cardWish.textContent = wish;
  cardEyebrow.textContent = "для тебя";

  // Имя вставляется как есть, без падежей: «Аня, это тебе» / «— Артём».
  const lines = [];
  if (to) lines.push(`${to}, это тебе`);
  if (from) lines.push(`— ${from}`);
  cardSign.textContent = lines.join("\n");
  cardSign.style.whiteSpace = lines.length > 1 ? "pre-line" : "normal";

  card.hidden = false;
  // дать браузеру применить hidden → false, иначе transition не сыграет
  requestAnimationFrame(() => card.classList.add("is-visible"));
}

function start() {
  if (started) return;
  started = true;
  phase = "bloom";
  elapsed = 0;
  lastFrame = 0;

  caption.textContent = wish;
  caption.classList.remove("is-visible");

  intro.classList.add("is-leaving");
  clearTimeout(introTimer);
  introTimer = setTimeout(() => {
    intro.hidden = true;
  }, 900);

  if (reduceMotion) {
    // без анимации: распустившийся цветок и карточка сразу
    elapsed = TIMELINE.scatterEnd;
    phase = "card";
    const { scatter, dim } = frameState();
    renderer.draw(elapsed, { scatter, dim, background: true });
    caption.classList.add("is-visible");
    showCard();
    return;
  }

  rafId = requestAnimationFrame(loop);
}

function restart() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  started = false;
  phase = "intro";
  elapsed = 0;
  lastFrame = 0;

  card.classList.remove("is-visible");
  card.hidden = true;
  caption.classList.remove("is-visible");

  clearTimeout(introTimer);
  intro.hidden = false;
  void intro.offsetWidth; // принудительный reflow для повторного transition
  intro.classList.remove("is-leaving");

  resize();
  drawIdle();
  if (!reduceMotion) rafId = requestAnimationFrame(idleLoop);
}

// ————— Запуск —————
function boot() {
  resize();
  drawIdle();
  if (!reduceMotion) rafId = requestAnimationFrame(idleLoop);
}

window.addEventListener("resize", () => {
  resize();
  if (phase === "intro") drawIdle();
});

openBtn.addEventListener("click", () => {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  start();
});

window.addEventListener("keydown", (event) => {
  if (phase !== "intro") return;
  if (event.key !== "Enter" && event.key !== " ") return;
  if (event.target === openBtn || event.target === againBtn) return;
  event.preventDefault();
  openBtn.click();
});

againBtn.addEventListener("click", restart);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  } else if (!rafId) {
    lastFrame = 0;
    rafId = requestAnimationFrame(phase === "intro" ? idleLoop : loop);
  }
});

boot();
