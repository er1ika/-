/*
 * Сияющие лилии — «Нежность в каждом символе»
 *
 * Ядро подарка. Рисует на обычном 2D-холсте (canvas 2D), без DOM —
 * поэтому один и тот же код работает и на сайте, и в офлайн-рендере кадров.
 *
 * Мир: x — вправо, y — вниз, z — от зрителя вглубь (−z — к зрителю).
 * Цветок «смотрит» на зрителя и медленно вращается вокруг вертикальной оси,
 * как монетка. Каждая точка цветка — буква.
 */

// ————————————————————————————————————————————————
// 1. Слова.
// ————————————————————————————————————————————————
export const LETTERS = [..."СИЯЮЩИЕ ЛИЛИИ"];
export const WORDS = ["НЕЖНОСТЬ", "В КАЖДОМ СИМВОЛЕ"];
const WORD_STREAM = WORDS.join("");

export const CARD = {
  title: "Сияющие лилии",
  wish: "Нежность в каждом символе.",
};

// ————————————————————————————————————————————————
// 2. Математика.
// ————————————————————————————————————————————————
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-9), 0, 1);
  return t * t * (3 - 2 * t);
};

export const mix = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Детерминированный ГПСЧ (mulberry32): подарок одинаков при каждом запуске. */
export const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
};

export const rotateY = (p, a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};

export const rotateX = (p, a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
};

// ————————————————————————————————————————————————
// 3. Палитра: кремовое тепло сверху, лунная мята и зелень снизу.
// ————————————————————————————————————————————————
export const PALETTE = {
  petalCream: [255, 246, 234],
  petalPeach: [255, 229, 209],
  petalRose: [247, 205, 197],
  petalMint: [216, 234, 219],
  core: [232, 244, 220],
  coreDeep: [150, 190, 152],
  leaf: [132, 186, 146],
  leafDeep: [78, 124, 94],
  stem: [126, 176, 136],
  stemDeep: [70, 112, 86],
};

const STOPS = [
  { at: 0.0, c: PALETTE.petalCream },
  { at: 0.3, c: PALETTE.petalPeach },
  { at: 0.58, c: PALETTE.petalRose },
  { at: 0.8, c: PALETTE.petalMint },
  { at: 1.0, c: PALETTE.stemDeep },
];

export function paletteAt(tc) {
  const t = clamp(tc);
  let i = 0;
  while (i < STOPS.length - 2 && t > STOPS[i + 1].at) i++;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  return mix3(a.c, b.c, clamp((t - a.at) / (b.at - a.at || 1e-9)));
}

/**
 * Свет на букве: ярче всего, когда нормаль смотрит на зрителя и чуть вверх.
 * normal — нормаль точки в мире; color — цвет «краски».
 */
export function illuminate(normal, color) {
  const n = v3.norm(normal);
  // Свет двусторонний: цветок светится сам, поэтому и «изнанка» читается,
  // но лицевая сторона (нормаль к зрителю) — ярче.
  const light = v3.norm([-0.28, -0.5, -1]);
  const face = Math.abs(v3.dot(n, light));
  const lit = 0.5 + 0.5 * Math.pow(face, 0.8);
  return [color[0] * lit, color[1] * lit, color[2] * lit];
}

// ————————————————————————————————————————————————
// 4. Геометрия.
// ————————————————————————————————————————————————
export const CONFIG = {
  head: { cx: 0, cy: -2.05 },
  stem: { top: -1.72, bottom: 4.7, width: 0.15, bands: 46, sway: 0.12, count: 330 },
  petals: {
    count: 6,
    each: 430,
    length: 3.0,
    width: 1.92,
    base: 0.1,
    cup: 0.3,
  },
  sepal: { count: 3, each: 130, length: 2.1, width: 0.62 },
  leaves: [
    { at: 0.3, dir: 1, size: 1.3, count: 150 },
    { at: 0.52, dir: -1, size: 1.08, count: 120 },
    { at: 0.73, dir: 1, size: 0.88, count: 90 },
  ],
  core: { count: 110, radius: 0.52 },
  burst: 1.5,
};

/** Полуширина лепестка в долях от максимума: «ложка» с округлым кончиком. */
const PETAL_PROFILE = [
  [0, 0.34],
  [0.12, 0.52],
  [0.28, 0.8],
  [0.48, 0.97],
  [0.7, 1.0],
  [0.87, 0.85],
  [0.96, 0.52],
  [1, 0.1],
];

function profileAt(u) {
  for (let i = 0; i < PETAL_PROFILE.length - 1; i++) {
    const [u0, w0] = PETAL_PROFILE[i];
    const [u1, w1] = PETAL_PROFILE[i + 1];
    if (u >= u0 && u <= u1) {
      const k = (u - u0) / (u1 - u0 || 1e-9);
      return w0 + (w1 - w0) * (k * k * (3 - 2 * k));
    }
  }
  return 0.06;
}

export function buildBouquet() {
  const r = rng(20261231);
  const C = CONFIG;
  const head = C.head;
  const points = [];

  let cursor = 0;
  const nextLetter = () => WORD_STREAM[cursor++ % WORD_STREAM.length];

  // —— 4.1 Лепестки — главный объём. Случайная выборка внутри силуэта:
  // так буквы лежат «облаком», а не строчками.
  for (let p = 0; p < C.petals.count; p++) {
    const phi = (p / C.petals.count) * Math.PI * 2 + 0.18;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);

    const petalPoints = [];
    for (let i = 0; i < C.petals.each; i++) {
      let u, v;
      do {
        u = r();
        v = r() * 2 - 1;
      } while (Math.abs(v) > profileAt(u));

      const half = 0.5 * C.petals.width * profileAt(u);
      const along = C.petals.base + u * C.petals.length + (r() - 0.5) * 0.1;
      const across = v * half;

      // «лодочка»: края лепестка уходят вглубь, кончик чуть загибается
      const lz = C.petals.cup * v * v * (0.6 + u) + Math.pow(u, 4) * 0.34 + (r() - 0.5) * 0.05;

      // небольшая «насечка» на кончике лилии
      const notch = Math.pow(u, 6) * 0.16 * (0.6 - Math.abs(v));

      const rx = along - notch;
      const anchor = [head.cx + rx * cp - across * sp, head.cy + rx * sp + across * cp, lz];

      // раскрытие начинается из плотного бутона в серединке
      const start = [
        head.cx + (r() - 0.5) * 0.26,
        head.cy + 0.15 + (r() - 0.5) * 0.34,
        -0.3 + (r() - 0.5) * 0.3,
      ];

      // нормаль: от центра наружу, слегка навстречу зрителю
      const nLocal = v3.norm([0.3 + lz * 0.7, v * 0.85, -0.9]);
      const normal = [nLocal[0] * cp - nLocal[1] * sp, nLocal[0] * sp + nLocal[1] * cp, nLocal[2]];

      // цвет: сердцевина холоднее и глубже, кончики — тепло-кремовые
      const warmT = clamp(0.06 + Math.pow(u, 0.8) * 0.6 + (1 - Math.abs(v)) * 0.05 + (r() - 0.5) * 0.08);
      const down = Math.max(0, sp); // лепестки, смотрящие вниз, — зеленее
      const color = paletteAt(clamp(0.92 - warmT * 0.86 + down * 0.22 + (r() - 0.5) * 0.06));

      const seed = r();
      petalPoints.push({
        kind: "petal",
        anchor,
        start,
        position: anchor,
        velocity: [
          (rx * cp - across * sp) * 0.2 + (r() - 0.5) * 0.45,
          (rx * sp + across * cp) * 0.2 - 0.55 + (r() - 0.5) * 0.35,
          (r() - 0.5) * 0.5,
        ],
        normal,
        color,
        seed,
        letter: nextLetter(),
        growAt: 0.07 + u * 0.4,
        size: mix(0.74, 1.16, r()) * mix(1.08, 0.88, u),
      });
    }

    // Буквы на лепестке идут по порядку — от сердцевины к кончику,
    // поэтому вдоль лепестка читается фраза.
    petalPoints.sort((a, b) => a.anchor[0] - b.anchor[0] || a.anchor[1] - b.anchor[1]);
    for (let i = 0; i < petalPoints.length; i++) {
      petalPoints[i].letter = WORD_STREAM[(cursor + i) % WORD_STREAM.length];
    }
    cursor += petalPoints.length;
    for (const pp of petalPoints) points.push(pp);
  }

  // —— 4.2 Чашелистики: три узких паруса под цветком.
  for (let s = 0; s < C.sepal.count; s++) {
    const phi = Math.PI / 2 + (s - (C.sepal.count - 1) / 2) * 0.68;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    for (let i = 0; i < C.sepal.each; i++) {
      let u, v;
      do {
        u = r();
        v = r() * 2 - 1;
      } while (Math.abs(v) > Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.8));
      const half = 0.5 * C.sepal.width * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.8);
      const along = 0.04 + u * C.sepal.length;
      const across = v * half;
      const anchor = [head.cx + along * cp - across * sp, head.cy + along * sp + across * cp, 0.18 * u * u];
      points.push({
        kind: "sepal",
        anchor,
        start: anchor,
        position: anchor,
        velocity: [along * cp * 0.35, along * sp * 0.35 + 0.25, (r() - 0.5) * 0.3],
        normal: v3.norm([0.1, v * 0.4, -1]),
        color: paletteAt(clamp(0.82 + r() * 0.18)),
        seed: r(),
        letter: nextLetter(),
        growAt: 0.28 + u * 0.24,
        size: 0.78 + r() * 0.2,
      });
    }
  }

  // —— 4.3 Сердцевина: светлое «дыхание» в центре чашечки.
  for (let i = 0; i < C.core.count; i++) {
    const a = r() * Math.PI * 2;
    const rr = Math.pow(r(), 0.65) * C.core.radius;
    const anchor = [head.cx + Math.cos(a) * rr, head.cy + Math.sin(a) * rr * 0.95, -0.5 + (r() - 0.5) * 0.3];
    points.push({
      kind: "core",
      anchor,
      start: anchor,
      position: anchor,
      velocity: [Math.cos(a) * 0.55, Math.sin(a) * 0.55, -0.35 * r()],
      normal: v3.norm([Math.cos(a) * 0.35, Math.sin(a) * 0.35, -1]),
      color: mix3(PALETTE.core, PALETTE.coreDeep, Math.pow(r(), 1.8) * 0.9),
      seed: r(),
      letter: nextLetter(),
      growAt: 0.04,
      size: 0.7 + r() * 0.3,
    });
  }

  // —— 4.4 Стебель: лёгкая дуга, буквы «рассыпаны» по толщине.
  {
    const { top, bottom, width, bands, sway, count } = C.stem;
    for (let i = 0; i < count; i++) {
      const t = Math.pow(r(), 1.05);
      const y = mix(top, bottom, t);
      const curveX = Math.sin(t * 2.4) * sway * t;
      const a = r() * Math.PI * 2;
      const rad = width * Math.pow(r(), 0.6) * (0.5 + 0.7 * t);
      const anchor = [curveX + Math.cos(a) * rad, y, 0.35 + Math.sin(a) * rad * 0.8];
      points.push({
        kind: "stem",
        anchor,
        start: anchor,
        position: anchor,
        velocity: [Math.cos(a) * 0.4 + curveX * 0.12, 0.3 + r() * 0.45, Math.sin(a) * 0.35],
        normal: v3.norm([Math.cos(a), Math.sin(a) * 0.3, -Math.abs(Math.sin(a)) - 0.3]),
        color: mix3(PALETTE.stem, PALETTE.stemDeep, clamp(t * 0.75 + r() * 0.3)),
        seed: r(),
        letter: nextLetter(),
        growAt: t * 0.3,
        size: mix(0.66, 1.0, t),
      });
    }
  }

  // —— 4.5 Листья: по одному на каждом ярусе.
  {
    const { top, bottom } = C.stem;
    for (const leaf of C.leaves) {
      const y0 = mix(top, bottom, leaf.at);
      const dir = leaf.dir;
      for (let i = 0; i < leaf.count; i++) {
        let u, v;
        do {
          u = r();
          v = r() * 2 - 1;
        } while (Math.abs(v) > Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.75));
        const half = leaf.size * 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.75);
        const x = dir * (0.03 + u * leaf.size * 0.95) + v * half * 0.5;
        const y = y0 - u * leaf.size * 0.62 - Math.abs(v) * half * 0.3;
        const anchor = [x, y, 0.1 * Math.sin(u * 3.1)];
        points.push({
          kind: "leaf",
          anchor,
          start: anchor,
          position: anchor,
          velocity: [dir * (0.4 + r() * 0.35), 0.1 + r() * 0.35, (r() - 0.5) * 0.3],
          normal: v3.norm([dir * 0.4, -0.65, -0.65]),
          color: mix3(PALETTE.leaf, PALETTE.leafDeep, clamp(u * 0.45 + r() * 0.4)),
          seed: r(),
          letter: nextLetter(),
          growAt: 0.15 + leaf.at * 0.28 + u * 0.12,
          size: 0.74 + r() * 0.26,
        });
      }
    }
  }

  return { points, time: 0 };
}

// ————————————————————————————————————————————————
// 5. Анимация.
// ————————————————————————————————————————————————

/** Раскрытие: точка едет из бутона на своё место на лепестке. */
export function openPetal(point, t) {
  const e = smoothstep(0, 1, clamp(t));
  const p = v3.mix(point.start, point.anchor, e);
  return [p[0], p[1] - Math.sin(Math.PI * e) * 0.12, p[2]];
}

/** Рассеивание: после задержки точка улетает по своему вектору. */
export function scatter(point, t) {
  const delay = 1.6 * point.seed;
  const fade = smoothstep(delay, delay + 1.58, t);
  return v3.add(point.position, v3.scale(point.velocity, fade));
}

/** Позиция точки в мире в момент времени t (секунды с начала). */
export function pointAt(point, t) {
  const growth = smoothstep(0, 3.5, t);
  if (point.kind === "petal" || point.kind === "sepal") {
    return openPetal(point, (growth - point.growAt) / 0.5);
  }
  return point.anchor;
}

// ————————————————————————————————————————————————
// 6. Камера и кадр.
// ————————————————————————————————————————————————
export const CAMERA = {
  distance: 14,
  pitch: 0.16,
  fov: 3.1,
  unitRatio: 0.62,
  spin: 0.3, // рад/сек — один оборот примерно за 21 секунду
  bloomAt: 3.5, // к этому моменту цветок раскрыт и смотрит на зрителя
};

const TINT_LEVELS = 9;
const TINT_STEP = 255 / (TINT_LEVELS - 1);

/** Квантовать цвет в 6 уровней на канал — под спрайтовые палитры. */
function pointTintKey(c) {
  const q = (v) => Math.max(0, Math.min(TINT_LEVELS - 1, Math.round(v / TINT_STEP)));
  return [q(c[0]), q(c[1]), q(c[2])];
}

/** Создать служебный canvas: OffscreenCanvas в браузере, canvas из @napi-rs в Node. */
function makeCanvas(w, h, like) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  // Node: тот же класс, что у основного холста (createCanvas из @napi-rs/canvas)
  if (like && like.constructor) {
    try {
      return new like.constructor(w, h);
    } catch {
      /* ниже попробуем ещё раз через getContext */
    }
  }
  throw new Error("Нет способа создать служебный canvas");
}

export function createFlowerRenderer(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const bouquet = buildBouquet();
  const points = bouquet.points;
  const N = points.length;
  const SERIF = 'Georgia, "Times New Roman", "PT Serif", serif';

  let dpr = 1;
  let width = 0;
  let height = 0;

  function resize(w, h, ratio = 1) {
    dpr = ratio;
    width = w;
    height = h;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    if (canvas.style) {
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
    }
  }

  // ————— Глифы —————
  // Раньше каждая из ~3770 букв рисовалась через fillText каждый кадр: на телефоне
  // это десятки тысяч вызовов в секунду и просадка до 10–15 fps. Теперь буквы один
  // раз растеризуются в спрайты (клетка 64×64 на букву, в атласе 4×4), а кадр —
  // это drawImage с прозрачностью. Спрайты красятся в нужный оттенок отдельным
  // атласом: букв всего 15, оттенков — несколько десятков, и в кадре не нужно
  // трогать fillStyle на каждую букву.
  const GLYPH_PX = 64;
  const CELLS_PER_ROW = 4; // 4×4 — хватает на 16 букв; если букв больше, сетка растёт
  const glyphPositions = new Map(); // буква → {sx, sy}
  const tintAtlases = new Map(); // key → canvas
  let glyphSide = 0;

  function glyphGrid() {
    if (glyphSide) return glyphSide;
    const unique = [...new Set(points.map((p) => p.letter))];
    if (unique.length > CELLS_PER_ROW * CELLS_PER_ROW) {
      glyphSide = Math.ceil(Math.sqrt(unique.length));
    } else {
      glyphSide = CELLS_PER_ROW;
    }
    unique.forEach((letter, i) => {
      glyphPositions.set(letter, {
        sx: (i % glyphSide) * GLYPH_PX,
        sy: Math.floor(i / glyphSide) * GLYPH_PX,
      });
    });
    return glyphSide;
  }

  /** Атлас букв одного цвета: белые глифы, закрашенные нужным оттенком. */
  function tintAtlas(r, g, b) {
    const key = (r * TINT_LEVELS + g) * TINT_LEVELS + b;
    let cv = tintAtlases.get(key);
    if (cv) {
      tintAtlasesFlat[key] = cv;
      return cv;
    }
    const side = glyphGrid();
    const size = side * GLYPH_PX;
    cv = makeCanvas(size, size, canvas);
    const c = cv.getContext("2d");
    c.clearRect(0, 0, size, size);
    c.fillStyle = `rgb(${Math.round(r * TINT_STEP)},${Math.round(g * TINT_STEP)},${Math.round(b * TINT_STEP)})`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `${GLYPH_PX}px ${SERIF}`;
    for (const [letter, pos] of glyphPositions) {
      const gx = pos.sx + GLYPH_PX / 2;
      const gy = pos.sy + GLYPH_PX / 2;
      c.fillText(letter, gx, gy);
    }
    tintAtlases.set(key, cv);
    tintAtlasesFlat[key] = cv;
    return cv;
  }

  // Все спрайты-палитры лежат в плоском массиве: 9×9×9 = 729 ячеек.
  // В кадре это одно обращение по индексу вместо Map.get по строке.
  const tintAtlasesFlat = new Array(TINT_LEVELS * TINT_LEVELS * TINT_LEVELS);

  function warmTintAtlases() {
    const seen = new Set();
    for (const p of points) {
      const key = pointTintKey(p.color);
      const idx = (key[0] * TINT_LEVELS + key[1]) * TINT_LEVELS + key[2];
      if (!seen.has(idx)) {
        seen.add(idx);
        tintAtlasesFlat[idx] = tintAtlas(key[0], key[1], key[2]);
      }
    }
  }

  // Заранее разложить по точкам их спрайт-ячейки — чтобы в кадре не искать букву в Map.
  const glyphSx = new Int16Array(N);
  const glyphSy = new Int16Array(N);
  function mapGlyphs() {
    glyphGrid();
    for (let i = 0; i < N; i++) {
      const pos = glyphPositions.get(points[i].letter);
      if (!pos) continue;
      glyphSx[i] = pos.sx;
      glyphSy[i] = pos.sy;
    }
  }

  // Пулы массивов — чтобы не аллоцировать 3700 объектов каждый кадр.
  const ppx = new Float32Array(N);
  const ppy = new Float32Array(N);
  const pz = new Float32Array(N);
  const psize = new Float32Array(N);
  const pr = new Float32Array(N);
  const pg = new Float32Array(N);
  const pb = new Float32Array(N);
  const palpha = new Float32Array(N);
  const order = new Int32Array(N);
  const active = new Uint8Array(N);

  // Маска глубины: 256 корзин вместо полной сортировки 3700 точек на кадр.
  // Порядок внутри корзины не важен для полупрозрачных букв, а ошибка по z
  // при такой глубине сцены незаметна.
  const BUCKETS = 256;
  const bucketCount = new Int32Array(BUCKETS + 1);

  function draw(time, options = {}) {
    const w = width || canvas.width || 800;
    const h = height || canvas.height || 600;
    const scatterAmount = clamp(options.scatter ?? 0);
    const dim = clamp(options.dim ?? 1);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (options.background !== false) {
      ctx.fillStyle = "#04050a";
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    const unit = Math.min(w, h) * CAMERA.unitRatio;
    const growth = smoothstep(0, 3.5, time);
    const turning = Math.max(0, time - CAMERA.bloomAt);
    const angle = CAMERA.spin * turning + Math.sin(time * 0.6) * 0.14;
    const pitch = CAMERA.pitch + Math.sin(time * 0.17) * 0.015;

    const ca = Math.cos(angle),
      sa = Math.sin(angle);
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const lightX = -0.28,
      lightY = -0.5,
      lightZ = -1;
    const lightLen = Math.hypot(lightX, lightY, lightZ);
    const lx = lightX / lightLen,
      ly = lightY / lightLen,
      lz = lightZ / lightLen;

    const halfW = w / 2;
    const halfH = h / 2;
    const sc = scatterAmount * 2.6;
    const kScatter = clamp(scatterAmount * 1.1);
    const unitScale = unit;
    const fov = CAMERA.fov;
    const dist = CAMERA.distance;

    let visible = 0;

    for (let i = 0; i < N; i++) {
      const point = points[i];
      const g = clamp((growth - point.growAt) / 0.3);
      if (g <= 0) {
        active[i] = 0;
        continue;
      }
      const growScale = smoothstep(0, 1, g);

      let x, y, z;
      const kind = point.kind;
      if (kind === "petal" || kind === "sepal") {
        // openPetal, развёрнутый инлайн
        const e = smoothstep(0, 1, clamp((growth - point.growAt) / 0.5));
        const st = point.start;
        const an = point.anchor;
        x = st[0] + (an[0] - st[0]) * e;
        y = st[1] + (an[1] - st[1]) * e - Math.sin(Math.PI * e) * 0.12;
        z = st[2] + (an[2] - st[2]) * e;
      } else {
        const an = point.anchor;
        x = an[0];
        y = an[1];
        z = an[2];
      }

      if (kind === "stem" || kind === "leaf") {
        const sway = Math.sin(time * 1.15 + point.seed * 6.2831) * 0.035;
        x = x + sway * Math.max(0, y + 1.4) * 0.28;
      }

      // rotateY
      let wx = x * ca + z * sa;
      let wy = y;
      let wz = -x * sa + z * ca;

      if (scatterAmount > 0) {
        const sd = point.seed;
        const delay = 1.6 * sd;
        const fade = smoothstep(delay, delay + 1.58, sc);
        if (fade > 0) {
          const pos = point.position;
          const vel = point.velocity;
          const sx2 = pos[0] + vel[0] * fade;
          const sy2 = pos[1] + vel[1] * fade;
          const sz2 = pos[2] + vel[2] * fade;
          wx = wx + (sx2 - wx) * kScatter;
          wy = wy + (sy2 - wy) * kScatter;
          wz = wz + (sz2 - wz) * kScatter;
        }
      }

      // rotateX
      const vy = wy * cp - wz * sp;
      const vz = wy * sp + wz * cp;
      const dz = vz + dist;
      const scale = fov / Math.max(0.6, dz);

      const sxp = halfW + wx * scale * unitScale;
      const syp = halfH + vy * scale * unitScale;

      // Освещение: нормаль через rotateY + normalize + dot
      const nrm = point.normal;
      let nx = nrm[0] * ca + nrm[2] * sa;
      let ny = nrm[1];
      let nz = -nrm[0] * sa + nrm[2] * ca;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      let face = Math.abs(nx * lx + ny * ly + nz * lz);
      face = face > 1 ? 1 : face;
      const lit = 0.5 + 0.5 * Math.pow(face, 0.8);
      const col = point.color;

      const glyphSize = Math.max(5.5, 0.14 * point.size * scale * unitScale);
      // За пределами экрана букву не рисуем: во время разлёта это экономит
      // до четверти всех вызовов, а на заставке и в карточке — тем более.
      const margin = glyphSize * 0.6;
      if (sxp < -margin || sxp > w + margin || syp < -margin || syp > h + margin) {
        active[i] = 0;
        continue;
      }
      ppx[i] = sxp;
      ppy[i] = syp;
      pz[i] = dz;
      psize[i] = glyphSize;
      pr[i] = col[0] * lit;
      pg[i] = col[1] * lit;
      pb[i] = col[2] * lit;
      palpha[i] =
        (0.08 + 0.92 * smoothstep(0.02, 0.75, growScale)) * dim;
      active[i] = 1;
      visible++;
    }

    if (!visible) return { count: 0, time };

    // ————— Раскладываем по корзинам глубины (дальние раньше) —————
    let zMin = Infinity,
      zMax = -Infinity;
    for (let i = 0; i < N; i++) {
      if (!active[i]) continue;
      const z = pz[i];
      if (z < zMin) zMin = z;
      if (z > zMax) zMax = z;
    }
    if (!isFinite(zMin)) return { count: 0, time };
    const zSpan = Math.max(1e-6, zMax - zMin);
    bucketCount.fill(0);
    for (let i = 0; i < N; i++) {
      if (!active[i]) continue;
      const b = Math.min(BUCKETS - 1, ((pz[i] - zMin) / zSpan) * (BUCKETS - 1)) | 0;
      bucketCount[b + 1]++;
    }
    for (let b = 0; b < BUCKETS; b++) bucketCount[b + 1] += bucketCount[b];
    {
      // обратный проход, чтобы внутри корзины сохранить исходный порядок
      for (let i = N - 1; i >= 0; i--) {
        if (!active[i]) continue;
        const b = Math.min(BUCKETS - 1, ((pz[i] - zMin) / zSpan) * (BUCKETS - 1)) | 0;
        order[--bucketCount[b + 1]] = i;
      }
    }

    // ————— Рисуем спрайты —————
    ctx.imageSmoothingEnabled = true;

    const invTint = (TINT_LEVELS - 1) / 255;
    for (let k = 0; k < visible; k++) {
      const i = order[k];
      const size = psize[i];
      // квантование цвета без аллокаций
      let rq = (pr[i] * invTint + 0.5) | 0;
      let gq = (pg[i] * invTint + 0.5) | 0;
      let bq = (pb[i] * invTint + 0.5) | 0;
      if (rq > TINT_LEVELS - 1) rq = TINT_LEVELS - 1;
      if (gq > TINT_LEVELS - 1) gq = TINT_LEVELS - 1;
      if (bq > TINT_LEVELS - 1) bq = TINT_LEVELS - 1;
      if (rq < 0) rq = 0;
      if (gq < 0) gq = 0;
      if (bq < 0) bq = 0;
      // оттенок считается по освещению, поэтому спрайт под него может понадобиться
      // впервые прямо в кадре — соберём и запомним
      const atlas = tintAtlasesFlat[(rq * TINT_LEVELS + gq) * TINT_LEVELS + bq] ||
        tintAtlas(rq, gq, bq);
      ctx.globalAlpha = palpha[i];
      ctx.drawImage(
        atlas,
        glyphSx[i],
        glyphSy[i],
        GLYPH_PX,
        GLYPH_PX,
        ppx[i] - size * 0.5,
        ppy[i] - size * 0.5,
        size,
        size,
      );
    }
    ctx.globalAlpha = 1;

    return { count: visible, time };
  }

  mapGlyphs();
  warmTintAtlases();

  return { canvas, ctx, bouquet, resize, draw };
}
