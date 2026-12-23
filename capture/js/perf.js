// --- СЧЁТЧИК КАДРОВ (?debug=perf) ---
// Ищем просадки FPS у игрока: поверх поля — график длительности кадров и сводка, журнал провалов (что в этот кадр
// заняло время) и кнопка «Скопировать отчёт» (JSON — прислать разработчику). Без ?debug=perf всё здесь молчит:
// perfMark и perfFrame сразу выходят.
//
// Кадр делится на части метками perfMark(часть): время от прошлой метки идёт в эту часть (main.js — расчёт и прочее,
// render.js — рисование мира по слоям). «Вне игры» — промежуток между кадрами минус наш JS: сборка мусора, раскладка
// страницы, ожидание видеокарты, чужие таймеры. Провал — кадр дольше 25 мс и в 1.8 раза дольше обычного.
// Если браузер умеет long-animation-frame (Chrome), к провалу прикладываются чужие скрипты этого кадра.
// Флажки «выключить» на панели убирают тяжёлые для видеокарты слои (ночь, огоньки, гирлянды, эффекты, свечение
// shadowBlur, мини-карту, землю — картинку всей карты, стены и укрытия, пунктирное кольцо замедления у задетых Шокером,
// тряску экрана, танки с лучами и снарядами): пропали провалы с каким-то флажком — виноват этот слой. Время видеокарты из страницы не
// измерить, поэтому так. Выключенное записывается в каждый провал (off).
// Панель сворачивается кнопкой в заголовке (запоминается): остаётся сводка — FPS, танки, объекты уровня и всего.
import { game } from "./state.js";
import { TEXT } from "./texts.js";
import { isSoundEnabled } from "./sound.js";

export const perf = { on: new URLSearchParams(location.search).get("debug") === "perf" };

const HISTORY = 300; // кадров на графике (~5 с)
const MAX_SPIKES = 40;
const OFF = ["night", "bulbs", "garlands", "effects", "shadows", "minimap", "ground", "walls", "rings", "shake", "units"];
const off = new Set();
const counts = {}; // за кадр: сколько источников света во тьме, огоньков (render.js, perfCount)
// Всё, что посчитано в «всего объектов» (objectCounts), кроме танков и препятствий. Новый список предметов — дописать сюда.
// Живое: появляется и исчезает в бою (game)
const LIVE = ["bullets", "beams", "mines", "gadgets", "effects", "pickups", "flags", "points", "sideItems", "zones", "fires",
  "debris", "trains", "wastesHits", "flares", "lasers", "teleports", "glitchTiles", "helpDrones", "derricks", "oreWrecks",
  "avalanches", "deer", "villagers", "iceFx"];
// Обстановка карты без столкновений (game.map); стены, укрытия и ворота уже есть среди препятствий
const SCENERY = ["decor", "roads", "rivers", "streams", "cliffs", "bridges", "fords", "caves", "ice", "drifts", "beacons", "lamps",
  "garlands", "ladles", "conveyors", "presses", "slides", "lifts", "ledges", "islands", "arches", "carts"];
const FOLD_KEY = "capture.perfFolded";
const PARTS = ["update", "misc", "ground", "walls", "units", "canopy", "effects", "night", "bulbs", "labels"];

const frames = []; // { gap, js, parts }
const spikes = [];
let parts = {};
let lastMark = 0;
let frameStart = 0;
let previous = 0;
let panel = null;
let graph = null;
let text = null;
let summary = null;
let folded = loadFolded();
let panelTimer = 0;
let recentFrom = performance.now(); // с какого момента считать провалы «с этими флажками»
const startedAt = performance.now();

function loadFolded() {
  try {
    return localStorage.getItem(FOLD_KEY) === "on";
  } catch {
    return false;
  }
}

export function perfMark(part) {
  if (!perf.on) return;
  const now = performance.now();
  parts[part] = (parts[part] || 0) + now - lastMark;
  lastMark = now;
}

// Слой выключен флажком на панели (render.js)
export function perfOff(layer) {
  return perf.on && off.has(layer);
}

export function perfCount(name, value) {
  if (perf.on) counts[name] = value;
}

// Свечение shadowBlur у главного холста: выключено — свойство на самом контексте всегда 0 (как у «8 бит», render.js)
function setShadows(enabled) {
  const canvas = document.querySelector("#battlefield");
  const context = canvas && canvas.getContext("2d");
  if (!context) return;
  if (enabled) delete context.shadowBlur;
  else Object.defineProperty(context, "shadowBlur", { configurable: true, get: () => 0, set: () => {} });
}

// Начало кадра (main.js, frame): timestamp — время rAF
export function perfFrameStart(timestamp) {
  if (!perf.on) return;
  if (!panel) buildPanel();
  frameStart = performance.now();
  lastMark = frameStart;
  parts = {};
  perfFrameStart.timestamp = timestamp;
}

// Конец кадра: записать, решить, провал ли, раз в 0.2 с обновить панель
export function perfFrameEnd() {
  if (!perf.on) return;
  const timestamp = perfFrameStart.timestamp;
  const gap = previous ? timestamp - previous : 16.7;
  previous = timestamp;
  const js = performance.now() - frameStart;
  const frame = { gap, js, parts };
  frames.push(frame);
  if (frames.length > HISTORY) frames.shift();
  const usual = median(frames.slice(-120).map((item) => item.gap));
  if (frames.length > 30 && gap > 25 && gap > usual * 1.8) recordSpike(frame, timestamp);
  if (timestamp - panelTimer > 200) {
    panelTimer = timestamp;
    drawPanel();
  }
}

function median(list) {
  if (!list.length) return 0;
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}

const round = (value) => Math.round(value * 10) / 10;

function recordSpike(frame, timestamp) {
  const top = Object.entries(frame.parts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([part, ms]) => [part, round(ms)]);
  spikes.push({
    ts: Math.round(timestamp),
    at: round((timestamp - startedAt) / 1000),
    mission: game.mission ? round(game.mission.time) : null,
    map: game.map ? game.map.id : null,
    gap: round(frame.gap),
    js: round(frame.js),
    outside: round(frame.gap - frame.js),
    top,
    layout: 0,
    scripts: [],
    off: [...off],
    sound: isSoundEnabled(), // звук включён (кнопка «Звук», M) — проверить, не он ли даёт провалы
    counts: objectCounts()
  });
  if (spikes.length > MAX_SPIKES) spikes.shift();
}

function buildPanel() {
  const wrap = document.querySelector(".canvas-wrap") || document.body;
  panel = document.createElement("div");
  panel.className = "perf-panel";
  const title = document.createElement("b");
  title.textContent = TEXT.perf.title;
  graph = document.createElement("canvas");
  graph.width = HISTORY;
  graph.height = 60;
  text = document.createElement("pre");
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = TEXT.perf.copy;
  copy.addEventListener("click", async () => {
    const report = JSON.stringify(perfReport());
    try {
      await navigator.clipboard.writeText(report);
      copy.textContent = TEXT.perf.copied;
    } catch {
      copy.textContent = TEXT.perf.copyFailed;
    }
    console.log(report);
    setTimeout(() => { copy.textContent = TEXT.perf.copy; }, 2000);
  });
  const head = document.createElement("div");
  head.className = "perf-head";
  const fold = document.createElement("button");
  fold.type = "button";
  const showFold = () => {
    panel.classList.toggle("folded", folded);
    fold.textContent = folded ? TEXT.perf.unfold : TEXT.perf.fold;
    fold.setAttribute("aria-expanded", String(!folded));
  };
  fold.addEventListener("click", () => {
    folded = !folded;
    try {
      localStorage.setItem(FOLD_KEY, folded ? "on" : "off");
    } catch {
      // Без памяти браузера — до конца сеанса
    }
    showFold();
    drawPanel();
    fold.blur(); // иначе Пробел (модуль) сворачивал бы панель
  });
  showFold();
  head.append(title, copy, fold);
  summary = document.createElement("pre");
  summary.className = "perf-summary";
  // Флажки «выключить слой»
  const toggles = document.createElement("div");
  toggles.className = "perf-off";
  toggles.append(TEXT.perf.offTitle);
  for (const layer of OFF) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", () => {
      if (box.checked) off.add(layer);
      else off.delete(layer);
      if (layer === "shadows") setShadows(!box.checked);
      recentFrom = performance.now();
      box.blur(); // иначе Пробел (модуль) переключал бы флажок
    });
    label.append(box, " " + TEXT.perf.off[layer]);
    toggles.append(label);
  }
  panel.append(head, summary, graph, toggles, text);
  wrap.append(panel);
  window.perfReport = perfReport; // из консоли: copy(JSON.stringify(perfReport()))
  if (window.PerformanceObserver && PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.includes("long-animation-frame")) {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) attachLoaf(entry);
    }).observe({ type: "long-animation-frame", buffered: false });
  }
}

// Запись long-animation-frame приходит от браузера с опозданием (десятки мс) — прикладываем её к провалу,
// который кончился рядом: чужие скрипты (таймеры, события; не наш кадр rAF) и раскладка страницы
function attachLoaf(entry) {
  const end = entry.startTime + entry.duration;
  const spike = spikes.find((candidate) => end > candidate.ts - candidate.gap - 20 && end < candidate.ts + 60);
  if (!spike) return;
  for (const script of entry.scripts || []) {
    if (script.invoker === "FrameRequestCallback" || spike.scripts.length >= 4) continue;
    spike.scripts.push([script.invoker || script.invokerType || "?", (script.sourceURL || "").split("/").pop() + ":" + (script.sourceFunctionName || ""), round(script.duration)]);
  }
  if (entry.styleAndLayoutStart) spike.layout = round(spike.layout + end - entry.styleAndLayoutStart);
}

// Средние по частям кадра за график, мс
function averages() {
  const sums = {};
  for (const frame of frames) for (const part in frame.parts) sums[part] = (sums[part] || 0) + frame.parts[part];
  const result = {};
  for (const part of PARTS) if (sums[part]) result[part] = round(sums[part] / frames.length);
  return result;
}

// Через сколько секунд повторяются провалы (медиана промежутков между последними)
function spikePeriod() {
  if (spikes.length < 3) return null;
  const gaps = [];
  for (let index = 1; index < spikes.length; index += 1) gaps.push(spikes[index].at - spikes[index - 1].at);
  return round(median(gaps.slice(-12)));
}

function pairsOf(list) {
  const result = [];
  for (let index = 0; index < list.length; index += 2) result.push(list.slice(index, index + 2));
  return result;
}

// Сколько чего в бою сейчас (и сколько на экране — счётчики из render.js)
function objectCounts() {
  const map = game.map || {};
  const sum = (from, keys) => keys.reduce((total, key) => total + (Array.isArray(from[key]) ? from[key].length : 0), 0);
  const alive = game.actors.filter((actor) => actor.alive);
  // Препятствие с owner — тело турели или постройки: она уже посчитана среди actors
  const solid = game.obstacles.filter((obstacle) => !obstacle.owner).length + (map.under ? sum(map.under, ["obstacles"]) : 0);
  const scenery = sum(map, SCENERY);
  const live = sum(game, LIVE);
  return {
    total: alive.length + solid + scenery + live, // вообще всё
    level: solid + scenery, // сам уровень: препятствия и обстановка
    tanks: alive.filter((actor) => actor.kind === "tank").length, // живые танки
    others: alive.filter((actor) => actor.kind !== "tank").length, // живые турели, постройки, дроны
    scenery, live,
    actors: game.actors.length, actorsShown: counts.actorsShown || 0,
    bullets: game.bullets.length, beams: (game.beams || []).length, effects: game.effects.length,
    obstacles: game.obstacles.length, obstaclesShown: counts.obstaclesShown || 0,
    lights: counts.lights || 0, bulbs: counts.bulbs || 0,
    fires: game.fires.length, debris: (game.debris || []).length, pickups: (game.pickups || []).length
  };
}

function drawPanel() {
  const gaps = frames.map((frame) => frame.gap);
  const fps = gaps.length ? 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length) : 0;
  const objects = objectCounts();
  summary.textContent = TEXT.perf.summary(Math.round(fps), objects);
  if (folded) return; // свёрнута — график и подробности не нужны
  const g = graph.getContext("2d");
  g.clearRect(0, 0, graph.width, graph.height);
  // Линии 16.7 и 33.3 мс (60 и 30 кадров в секунду)
  const y = (ms) => graph.height - Math.min(graph.height, ms * graph.height / 50);
  g.fillStyle = "rgba(255,255,255,.25)";
  g.fillRect(0, y(16.7), graph.width, 1);
  g.fillRect(0, y(33.3), graph.width, 1);
  frames.forEach((frame, index) => {
    const x = graph.width - frames.length + index;
    g.fillStyle = frame.gap > 33.4 ? "#ff5a4f" : frame.gap > 20 ? "#ffd15f" : "#6ee59f";
    g.fillRect(x, y(frame.gap), 1, graph.height - y(frame.gap));
    g.fillStyle = "rgba(105,197,255,.9)";
    g.fillRect(x, y(frame.js), 1, graph.height - y(frame.js));
  });
  const js = frames.map((frame) => frame.js);
  const lines = [
    TEXT.perf.fps(round(median(gaps)), round(Math.max(0, ...gaps))),
    TEXT.perf.js(round(median(js)), round(Math.max(0, ...js))),
    // Части кадра — по две в строке, чтобы панель влезала на невысокое поле
    ...pairsOf(Object.entries(averages()).map(([part, ms]) => (TEXT.perf.parts[part] + " " + ms).padEnd(25))).map((pair) => " " + pair.join("").trimEnd()),
    TEXT.perf.objects(objects),
    TEXT.perf.spikes(spikes.length, spikePeriod()),
    TEXT.perf.recent(spikes.filter((spike) => spike.ts >= recentFrom).length, Math.round((performance.now() - recentFrom) / 1000)),
    ...spikes.slice(-3).reverse().map((spike) => TEXT.perf.spike(spike.at, spike.gap, spike.js, spike.outside,
      spike.top.map(([part, ms]) => TEXT.perf.parts[part] + " " + ms).join(", ")))
  ];
  text.textContent = lines.join("\n");
}

// Отчёт для разработчика: устройство, средние, все записанные провалы
export function perfReport() {
  const canvas = document.querySelector("#battlefield");
  return {
    agent: navigator.userAgent,
    dpr: window.devicePixelRatio,
    canvas: canvas ? [canvas.width, canvas.height] : null,
    map: game.map ? game.map.id : null,
    seconds: round((performance.now() - startedAt) / 1000),
    gapMedian: round(median(frames.map((frame) => frame.gap))),
    jsMedian: round(median(frames.map((frame) => frame.js))),
    parts: averages(),
    period: spikePeriod(),
    objects: objectCounts(), // сколько объектов в момент копирования отчёта
    spikes
  };
}
