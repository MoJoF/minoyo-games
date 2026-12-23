// --- ОТРИСОВКА ---
// Мультяшный стиль: толстый тёмный контур, плоские яркие цвета, блик сверху.
import { VIEW_AREA, PALETTE, PICKUPS, TOON_OUTLINE, VIEW_HEIGHT, VIEW_WIDTH, COVER_MAX_HEALTH, DEER_STAGGER, GUARDIAN_HEALTH } from "./config.js";
import { game } from "./state.js";
import { weaponOf } from "./weapons.js";
import { MODULES, hiddenBySmoke } from "./modules.js";
import { CAROUSEL, carouselSeats, castRay } from "./world.js";
import { ARCH, AVALANCHE, CART, FELL, cartDistance, pointAlong, avalancheFront, avalancheHalf, laserTarget } from "./combat.js";
import { uiScale } from "./screen.js";
import { HELP_DRONES, scoutedBy } from "./helpdrones.js";
import {
  drawBelts, drawClosingWalls, drawConsole, drawFactoryDecor, drawPistons, drawFactoryWall, drawFloorDrop, drawGate, drawGorn, drawGornLasers, drawGrinderWall, drawKeyCard, drawLava, drawOffice, drawPipe,
  drawHermetic, drawPresses, drawSlagBlob, drawWorkshop, floorFall, paintConcrete
} from "./render-factory.js";
import { PAD_RADIUS } from "./teleports.js";
import { tierOf, underDeck, upperOf } from "./heights.js";
import { drawBridgeDeck, paintHeights, paintMinimapHeights } from "./render-heights.js";
import { AVALANCHE_SETTLE, OASIS_EDGE, fordAt, stormHere, streamAt, surfaceAt } from "./terrain.js";
import { drawGlitchTiles, drawSboyCore } from "./render-sim.js";
import { drawCeilingSand, drawFortPit, drawPillar, drawPillarStumps, drawRockfallAir, drawRockfallGround, drawShaftRubble, fortSink } from "./render-anvil.js";
import { drawGbWorld, GB_SHADES } from "./render-gb.js";
import { drawBigWave, drawFallBackdrop, drawFallPortal, drawHoverRings, drawMixedWalls, drawPipeFall } from "./render-fall.js";
import { drawHoloCrate, drawIslands, drawMemoryMachine, drawScreenTear, drawScrollCurtain, drawSideLedges, drawSideSpans, drawTeleports, drawSimBlock, drawSimGhosts, drawSimGlitches, drawWrench, paintSimGrid, simWallTint } from "./render-sim.js";
import { isSlideLift, liftLeft, liftTop, sideAt } from "./side.js";
import {
  drawBranches, drawDiesel, drawDreadnought, drawForestWreck, drawLairGround, drawLurker, drawLurkerLeaves, drawRideBackdrop, drawRidePlatforms, drawRideTrain, drawRideWall,
  drawRollLog, drawTraps
} from "./render-boss-forest.js";
import {
  drawDesertWreck, drawFortGate, drawGunBeam, drawMainGun, drawRoofGround, drawRoofWall, drawShaft, drawShaftBackdrop, drawShaftWall, drawSlag
} from "./render-boss-desert.js";
import {
  drawCarrier, drawDashLane, drawGorgeBackdrop, drawGorgeRims, drawLampBeams, drawLampGround, drawLampPost, drawQueenEyes, drawQueenSide, drawQueenTop,
  drawSpires, drawWinterWreck, lampLights, queenLeaving
} from "./render-boss-winter.js";
import { toonFlame } from "./toon.js";
import {
  EFFECTS_LIFT, HULL, LIFT, PLATE, TRACKS, TURRET, drawVolumeShadows, drawVolumeWorld, drum, fireLift, rect, rise, sides, volumeOn
} from "./render-volume.js";
import { vsync } from "./vsync.js";
import { SIREN_CYCLE } from "./sound.js";
import { PISTON_HEAD, pistonHeadBottom, pistonState } from "./pistons.js";
import { drawFarProduction, drawRails } from "./render-factory.js";
import { reachableHook } from "./hooks.js";
import { factoryClock } from "./factory.js";
import { BREAKER, DOME, QUAD } from "./combat.js";
import { isViewer, playerColor, viewers } from "./couch.js";
import { connectedPads, padLabel, padState } from "./gamepad.js";
import { controlsDevice } from "./input.js";
import { TEXT } from "./texts.js";
import { perf, perfCount, perfMark, perfOff } from "./perf.js";
import { STRIKE_RADIUS, strikeAim } from "./support.js";
import { drawAlerts } from "./render-alerts.js";
import { drawPassBackdrop, drawPassFoe, drawPassFront, drawSleds, drawSnow } from "./render-pass.js";
import { PASS_KINDS, tunnelAt } from "./pass.js";
import { drawBelfry, drawDepotFloor } from "./render-depot.js";
import { drawBoilerFloor, drawBoilerGarlands, drawBoilerLoco, drawHoleSnow, drawSteamVents } from "./render-boiler.js";
import { drawBlizzard, drawCandles, drawDriftStirs, drawElderTree, drawForestFloor, drawForestNight } from "./render-forest.js";
import { CAVE_RADIUS } from "./caves.js";
import { UNDER, hasUnder, inLayer, layerOf } from "./layers.js";
import { drawBarkhan, drawBarkhanTrack, drawMirror, drawTrainCar, drawTrainLoco, drawWastesHitsAir, drawWastesHitsGround } from "./render-wastes.js";

const canvas = document.getElementById("battlefield");
// Без вертикальной синхронизации (js/vsync.js) — самым коротким путём на экран
const screenCtx = canvas.getContext("2d", vsync() ? undefined : { desynchronized: true });
let ctx = screenCtx; // в «8 бит» мир рисуется в маленький холст (pixelPass), потом растягивается на экран
const phoneLandscape = window.matchMedia("(pointer: coarse) and (orientation: landscape) and (max-height: 600px)");

let viewW = VIEW_WIDTH;
let viewH = VIEW_HEIGHT;
let pixelRatio = 1;
let cssUnit = 1; // сколько единиц экрана в одном CSS-пикселе (для мини-карты и полосы босса)
let groundCache = null;
let groundKey = "";

// --- Камера ---
// Сколько карты видно — одинаково на всех экранах: площадь VIEW_AREA (config.js), форма — как у поля.
// Боковые уровни (DLC «Сбой») — по высоте: viewHeight на любом экране.
function viewArea() {
  const visibleHeight = (game.map && game.map.viewHeight) || VIEW_HEIGHT;
  return VIEW_AREA * visibleHeight / VIEW_HEIGHT;
}

// CSS-пикселей на единицу карты для поля width × height
function fieldScale(width, height) {
  const map = game.map;
  if (map && map.side) return height / (map.viewHeight || VIEW_HEIGHT);
  return Math.sqrt(width * height / viewArea());
}

// Чёткость (настройки, «Чёткость»): доля разрешения, в котором рисуется поле; браузер растягивает картинку до
// размера поля. Слабой видеокарте каждый проход по экрану (земля, тьма ночи, вывод кадра) стоит дорого —
// при 75% точек в 1,8 раза меньше, при 50% — в 4 раза.
const SHARPNESS_KEY = "capture.sharpness";
export const SHARPNESS_STEPS = [50, 75, 100];
let renderScale = sharpness() / 100;

export function sharpness() {
  try {
    const value = Number(localStorage.getItem(SHARPNESS_KEY));
    return SHARPNESS_STEPS.includes(value) ? value : 100;
  } catch (error) {
    return 100;
  }
}

export function setSharpness(percent) {
  const value = SHARPNESS_STEPS.reduce((best, step) => (Math.abs(step - percent) < Math.abs(best - percent) ? step : best));
  renderScale = value / 100;
  try {
    localStorage.setItem(SHARPNESS_KEY, String(value));
  } catch (error) {
    // Без хранилища — только до перезагрузки
  }
  resizeCanvas();
  return value;
}

export function resizeCanvas() {
  const deviceRatio = Math.min(window.devicePixelRatio || 1, 2) * renderScale;
  const wrap = canvas.parentElement;
  if (phoneLandscape.matches) {
    // Телефон боком: видимая область растягивается на всю ширину экрана.
    wrap.style.width = "";
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = fieldScale(rect.width, rect.height);
    viewH = rect.height / scale;
    viewW = rect.width / scale;
    canvas.width = Math.round(rect.width * deviceRatio);
    canvas.height = Math.round(rect.height * deviceRatio);
    pixelRatio = canvas.height / viewH;
    cssUnit = deviceRatio / pixelRatio;
    return;
  }
  const panelWidth = wrap.parentElement.clientWidth;
  const height = wrap.clientHeight;
  if (!panelWidth || !height) return;
  let width = panelWidth;
  let scale = fieldScale(panelWidth, height);
  // Карта уже кадра: поле сужается до ширины карты, масштаб тот же (на телефоне по бокам — край карты)
  if (game.map && game.map.width * scale < panelWidth) width = Math.round(game.map.width * scale);
  wrap.style.width = width + "px";
  viewW = width / scale;
  viewH = height / scale;
  canvas.width = Math.round(width * deviceRatio);
  canvas.height = Math.round(height * deviceRatio);
  pixelRatio = canvas.height / viewH;
  // На большом мониторе мини-карта и полоса босса крупнее вместе с остальным интерфейсом
  cssUnit = deviceRatio / pixelRatio * uiScale();
}

// --- «8 бит» (DLC «Сбой», миссия 5): первая версия «Тренажёра» ---
// Мир рисуется в холст в map.pixel раз меньше экрана, цвета сводятся к 16-цветной палитре (таблица 16×16×16 →
// индекс, считается один раз), и картинка растягивается без сглаживания. Надписи и интерфейс — поверх, чёткими.
const PIXEL_PALETTE = [
  "#0b0c1a", "#1d2b53", "#2a5fa8", "#29adff", "#7de8ff", "#00874f", "#3ccb5a", "#b6f07a",
  "#fff1a8", "#ffb347", "#e2502e", "#9b1d3a", "#ff6ad5", "#7e4fd0", "#8a8fa8", "#f4f4f8"
].map((hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
let pixelTable = null;
let pixelCanvas = null;
let pixelCtx = null;
let savedRatio = 1;

function pixelLookup() {
  if (pixelTable) return pixelTable;
  pixelTable = new Uint8Array(4096 * 3);
  for (let index = 0; index < 4096; index += 1) {
    const r = ((index >> 8) & 15) * 17;
    const g = ((index >> 4) & 15) * 17;
    const b = (index & 15) * 17;
    let best = 0;
    let bestDistance = Infinity;
    PIXEL_PALETTE.forEach(([pr, pg, pb], colorIndex) => {
      // Зелёный глаз различает лучше — вес побольше
      const distance = (r - pr) ** 2 * 3 + (g - pg) ** 2 * 4 + (b - pb) ** 2 * 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = colorIndex;
      }
    });
    pixelTable.set(PIXEL_PALETTE[best], index * 3);
  }
  return pixelTable;
}

function beginPixelPass(share) {
  // Крупность пикселя — от размера на экране (CSS), а не от плотности экрана: на телефоне те же «кубики»
  const cssWidth = canvas.clientWidth || canvas.width;
  const cssHeight = canvas.clientHeight || canvas.height;
  const width = Math.max(64, Math.round(cssWidth * share));
  const height = Math.max(48, Math.round(cssHeight * share));
  if (!pixelCanvas) {
    pixelCanvas = document.createElement("canvas");
    pixelCtx = pixelCanvas.getContext("2d", { willReadFrequently: true });
    // Свечение (shadowBlur) после сведения к 16 цветам расплывается кляксами — в «8 бит» его нет
    Object.defineProperty(pixelCtx, "shadowBlur", { get: () => 0, set: () => {} });
  }
  if (pixelCanvas.width !== width || pixelCanvas.height !== height) {
    pixelCanvas.width = width;
    pixelCanvas.height = height;
  }
  ctx = pixelCtx;
  savedRatio = pixelRatio;
  pixelRatio *= width / canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0b0c1a";
  ctx.fillRect(0, 0, width, height);
  return share;
}

let paletteCost = 0; // среднее время сведения к палитре, мс; слабое устройство — остаются только крупные пиксели
function endPixelPass() {
  if (paletteCost < 6) {
    const started = performance.now();
    const table = pixelLookup();
    const image = pixelCtx.getImageData(0, 0, pixelCanvas.width, pixelCanvas.height);
    const data = image.data;
    for (let at = 0; at < data.length; at += 4) {
      const index = ((data[at] >> 4) << 8 | (data[at + 1] >> 4) << 4 | data[at + 2] >> 4) * 3;
      data[at] = table[index];
      data[at + 1] = table[index + 1];
      data[at + 2] = table[index + 2];
    }
    pixelCtx.putImageData(image, 0, 0);
    paletteCost = paletteCost * 0.95 + (performance.now() - started) * 0.05;
  }
  ctx = screenCtx;
  pixelRatio = savedRatio;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pixelCanvas, 0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
}

// «Сбой»: перестановка осей — предупреждение и сама перестановка крупной надписью вверху
function drawInvertWarning() {
  // Финал «Завода»: скоро перевернётся гравитация
  if (game.gravityWarn > 0) {
    if (Math.floor(game.elapsed * 6) % 2 === 0) toonText(TEXT.render["gravityWarn"](Math.ceil(game.gravityWarn)), viewW / 2, 90 * cssUnit, 26 * cssUnit, "#7dffcf", 900);
    return;
  }
  if (game.invertWarn > 0) {
    if (Math.floor(game.elapsed * 6) % 2 === 0) toonText(TEXT.render["drawInvertWarning.1"](Math.ceil(game.invertWarn)), viewW / 2, 90 * cssUnit, 26 * cssUnit, "#ff6ad5", 900);
  } else if (game.inverted > 0) {
    toonText(TEXT.render["drawInvertWarning.2"](Math.ceil(game.inverted)), viewW / 2, 90 * cssUnit, 26 * cssUnit, "#ffcf6a", 900);
  }
}

// Строки старого кинескопа поверх «8 бит»
function drawScanlines() {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.16)";
  for (let y = 0; y < viewH; y += 3) ctx.fillRect(0, y, viewW, 1);
  ctx.restore();
}

// Бегущий экран («Конвейер»): линия завесы. У гостя она приходит из снимков раз в несколько кадров — сглаживаем.
let shownScroll = null;
function scrollLine() {
  const target = game.scrollX;
  if (shownScroll == null || Math.abs(target - shownScroll) > 400) shownScroll = target;
  else shownScroll += (target - shownScroll) * 0.2;
  return shownScroll;
}

// Общий экран: несколько своих танков (игроки у экрана) — камера держит в кадре всех и отдаляется,
// но не мельче COUCH_MIN_ZOOM; дальше разъехаться не даёт поводок (keepTogether в js/couch.js).
const COUCH_MIN_ZOOM = 0.6; // доля обычного масштаба
const COUCH_MARGIN = 170; // запас от края кадра, единиц карты
const COUCH_EDGE = 70; // на самом мелком масштабе танк не ближе этого к краю
const couchCamera = { zoom: 1 };

// Кого держать в кадре: живых своих (все погибли — всех).
function framed() {
  const list = viewers();
  const alive = list.filter((actor) => actor.alive);
  return alive.length ? alive : list;
}

function framedBox() {
  const list = framed();
  if (!list.length) return null;
  const xs = list.map((actor) => actor.x);
  const ys = list.map((actor) => actor.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { x: (left + Math.max(...xs)) / 2, y: (top + Math.max(...ys)) / 2, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

// Мельче этого не отдаляем: COUCH_MIN_ZOOM, но не дальше, чем видна вся карта (на малых картах свободного боя).
function couchMinZoom() {
  const map = game.map;
  if (!map) return COUCH_MIN_ZOOM;
  const wholeMap = Math.min(viewW / map.width, viewH / map.height);
  return Math.min(1, Math.max(COUCH_MIN_ZOOM, wholeMap));
}

// Сцена показывает точку (game.cameraFocus { x, y, r }, например спящего «Горна» в финале «Завода»): камера плавно
// переезжает и отдаляется так, чтобы в кадре были и эта точка, и все танки отряда (игроки и напарники).
// solo: true — только точка (уезжающий «Бубенчик» в «Рождестве»: отряд стоит, камера провожает сани).
const FOCUS_MIN_ZOOM = 0.45;
let cameraPan = null;
function focusBox() {
  const focus = game.cameraFocus;
  const r = focus.r || 0;
  const squad = focus.solo ? [] : game.actors.filter((actor) => actor.alive && actor.team === 0 && actor.kind === "tank");
  const xs = [focus.x - r, focus.x + r, ...squad.map((actor) => actor.x)];
  const ys = [focus.y - r, focus.y + r, ...squad.map((actor) => actor.y)];
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { x: (left + Math.max(...xs)) / 2, y: (top + Math.max(...ys)) / 2, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}
function panCamera(dt, box) {
  if (!box) {
    cameraPan = null;
    return;
  }
  const couch = viewers().length > 1 ? framedBox() : null;
  const from = cameraPan || couch || game.player || game.spectate || box;
  const k = Math.min(1, dt * 2.2);
  cameraPan = { x: from.x + (box.x - from.x) * k, y: from.y + (box.y - from.y) * k };
}

// Плавный масштаб: зовётся раз в кадр (main.js).
export function updateCamera(dt) {
  const focus = game.cameraFocus && !game.split ? focusBox() : null;
  panCamera(dt, focus);
  const box = focus || (viewers().length > 1 ? framedBox() : null);
  let target = 1;
  if (box) {
    target = Math.min(1, viewW / (box.width + COUCH_MARGIN * 2), viewH / (box.height + COUCH_MARGIN * 2));
    target = Math.max(focus ? FOCUS_MIN_ZOOM : couchMinZoom(), target);
  }
  const k = Math.min(1, dt * (target < couchCamera.zoom ? 6 : 2.5));
  couchCamera.zoom += (target - couchCamera.zoom) * k;
  if (Math.abs(target - couchCamera.zoom) < 0.002) couchCamera.zoom = target;
}

// Насколько далеко друг от друга могут быть свои танки (по осям), чтобы все были в кадре.
export function leashSpan() {
  const zoom = couchMinZoom();
  return { width: Math.max(300, viewW / zoom - COUCH_EDGE * 2), height: Math.max(300, viewH / zoom - COUCH_EDGE * 2) };
}

// Разделённый экран (game.split, туннель финала «Завода»): у каждого игрока у этого экрана своя часть —
// двое: левая и правая половины, трое-четверо: четверти. Камера части смотрит на своего игрока.
const SPLIT_ZOOM = 0.8;
let activeView = null; // часть экрана, которую сейчас рисуем: { actor, x, y, w, h } в пикселях CSS
function splitViews() {
  if (!game.split) return null;
  const list = viewers();
  if (list.length < 2) return null;
  const rows = list.length > 2 ? 2 : 1;
  const w = viewW / 2;
  const h = viewH / rows;
  return list.map((actor, index) => ({ actor, x: (index % 2) * w, y: Math.floor(index / 2) * h, w, h }));
}

export function cameraView() {
  const map = game.map || { width: VIEW_WIDTH, height: VIEW_HEIGHT };
  const zoom = activeView ? SPLIT_ZOOM : couchCamera.zoom;
  const width = (activeView ? activeView.w : viewW) / zoom;
  const height = (activeView ? activeView.h : viewH) / zoom;
  const box = !activeView && viewers().length > 1 ? framedBox() : null;
  let focus = activeView ? activeView.actor : cameraPan || box || game.player || game.spectate || { x: map.width / 2, y: map.height / 2 };
  // Перевал «Рождества»: камера стоит у левого края — санки ездят по кадру; сдвигается, только если санки
  // переднего игрока у этого экрана подъехали к правому краю (узкий экран), но так, чтобы задний не ушёл за левый
  if (game.pass && !activeView && !cameraPan) {
    const xs = viewers().filter((actor) => actor.alive).map((actor) => actor.x);
    const shift = Math.min(Math.max(0, ...xs) + 220 - width, Math.min(Infinity, ...xs) - 120);
    focus = { x: width / 2 + Math.max(0, shift), y: focus.y };
  }
  const axis = (center, view, world) => view >= world
    ? (world - view) / 2
    : Math.max(0, Math.min(world - view, center - view / 2));
  return {
    zoom, width, height, x: axis(focus.x, width, map.width), y: axis(focus.y, height, map.height),
    screenX: activeView ? activeView.x : 0, screenY: activeView ? activeView.y : 0
  };
}

export function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  // Разделённый экран: мышь целится в части экрана своего игрока
  const views = splitViews();
  activeView = (views && views.find((view) => view.actor === game.player)) || null;
  const camera = cameraView();
  activeView = null;
  const map = game.map || { width: VIEW_WIDTH, height: VIEW_HEIGHT };
  const x = camera.x + ((clientX - rect.left) * viewW / rect.width - camera.screenX) / camera.zoom;
  const y = camera.y + ((clientY - rect.top) * viewH / rect.height - camera.screenY) / camera.zoom;
  return { x: Math.max(0, Math.min(map.width, x)), y: Math.max(0, Math.min(map.height, y)) };
}

// --- Мультяшные примитивы ---
// Смесь двух цветов #rrggbb: amount 0 — первый, 1 — второй (раскалённые стволы пулемёта)
function mixColor(from, to, amount) {
  const a = parseInt(from.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const channel = (shift) => Math.round(((a >> shift) & 255) + ((((b >> shift) & 255) - ((a >> shift) & 255)) * amount));
  return "rgb(" + channel(16) + "," + channel(8) + "," + channel(0) + ")";
}

function toonPath(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function toonRect(x, y, w, h, r, fill, outline = 3) {
  toonPath(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.lineWidth = outline;
    ctx.lineJoin = "round";
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
  }
}

function toonCircle(x, y, r, fill, outline = 3) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
  }
}

function toonText(text, x, y, size, fill, weight = 800) {
  ctx.font = weight + " " + size + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size / 4);
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function toonMeter(x, y, w, h, ratio, fill, segments) {
  toonRect(x, y, w, h, h / 2, "#2a2f3d", 0);
  const value = Math.max(0, Math.min(1, ratio));
  if (value > 0) {
    ctx.save();
    toonPath(x, y, w, h, h / 2);
    ctx.clip();
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * value, h);
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.fillRect(x, y, w * value, h * 0.38);
    ctx.restore();
  }
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 1.5;
  for (let index = 1; index < segments; index += 1) {
    const lineX = x + w * index / segments;
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.lineTo(lineX, y + h);
    ctx.stroke();
  }
  toonPath(x, y, w, h, h / 2);
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

// --- Земля (рисуется один раз на матч) ---
// Без сетки: большие мягкие пятна светлой и тёмной травы, островки поменьше и штрихи травинок.
function softSpot(g, x, y, radius, color, alpha) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color.replace("ALPHA", alpha));
  gradient.addColorStop(0.6, color.replace("ALPHA", alpha * 0.6));
  gradient.addColorStop(1, color.replace("ALPHA", 0));
  g.fillStyle = gradient;
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function paintGrass(g, map, random) {
  const area = map.width * map.height;
  // Светлый тон — из темы карты (у каждой карты своя трава), альфу подставляем сами.
  const light = (map.theme.tileLight || "rgba(214,240,160,.04)").replace(/,[^,]*\)$/, ",ALPHA)");
  const dark = "rgba(10,30,10,ALPHA)";
  // Крупные пятна: лужайки посветлее и низины потемнее
  for (let index = 0; index < area / 60000; index += 1) {
    softSpot(g, random() * map.width, random() * map.height, 140 + random() * 260, random() < 0.5 ? light : dark, 0.05 + random() * 0.05);
  }
  // Островки поменьше, вытянутые
  for (let index = 0; index < area / 14000; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    g.fillStyle = random() < 0.55 ? light.replace("ALPHA", 0.045) : "rgba(0,0,0,.05)";
    g.beginPath();
    g.ellipse(x, y, 20 + random() * 45, 12 + random() * 25, random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // Травинки: короткие штрихи в разные стороны
  g.lineCap = "round";
  g.lineWidth = 1.6;
  for (let index = 0; index < area / 2200; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    g.strokeStyle = random() < 0.5 ? light.replace("ALPHA", 0.13) : "rgba(10,40,10,.16)";
    const tilt = (random() - 0.5) * 1.1;
    const length = 4 + random() * 6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(tilt) * length, y - Math.cos(tilt) * length);
    g.moveTo(x + 2.5, y);
    g.lineTo(x + 2.5 + Math.sin(tilt + 0.4) * length * 0.8, y - Math.cos(tilt + 0.4) * length * 0.8);
    g.stroke();
  }
}

// Песок: пятна светлее и темнее, рябь от ветра (волнистые штрихи в одну сторону) и россыпь песчинок.
function paintSand(g, map, random) {
  const area = map.width * map.height;
  const light = "rgba(255,232,176,ALPHA)";
  const dark = "rgba(110,70,30,ALPHA)";
  for (let index = 0; index < area / 50000; index += 1) {
    softSpot(g, random() * map.width, random() * map.height, 160 + random() * 300, random() < 0.55 ? light : dark, 0.06 + random() * 0.06);
  }
  // Дюны: длинные мягкие гребни с тенью с подветренной стороны
  for (let index = 0; index < area / 180000; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    const length = 160 + random() * 240;
    const bend = 20 + random() * 30;
    g.lineCap = "round";
    g.strokeStyle = "rgba(120,78,36,.12)";
    g.lineWidth = 16;
    g.beginPath();
    g.moveTo(x - length / 2, y + 8);
    g.quadraticCurveTo(x, y - bend + 8, x + length / 2, y + 8);
    g.stroke();
    g.strokeStyle = "rgba(255,236,190,.16)";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(x - length / 2, y);
    g.quadraticCurveTo(x, y - bend, x + length / 2, y);
    g.stroke();
  }
  // Рябь: короткие волнистые штрихи, все примерно поперёк ветра
  g.lineWidth = 1.6;
  for (let index = 0; index < area / 2600; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    const length = 10 + random() * 18;
    g.strokeStyle = random() < 0.5 ? "rgba(255,238,196,.18)" : "rgba(120,80,40,.16)";
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + length / 2, y - 3 - random() * 3, x + length, y + (random() - 0.5) * 3);
    g.stroke();
  }
}

// Снег: голубоватые тени в низинах, блестящие крупинки и следы ветра (застругами).
function paintSnow(g, map, random) {
  const area = map.width * map.height;
  const light = "rgba(255,255,255,ALPHA)";
  const shade = "rgba(120,150,190,ALPHA)";
  for (let index = 0; index < area / 50000; index += 1) {
    softSpot(g, random() * map.width, random() * map.height, 160 + random() * 300, random() < 0.5 ? light : shade, 0.08 + random() * 0.08);
  }
  // Заструги: длинные мягкие гребни, тень снизу
  g.lineCap = "round";
  for (let index = 0; index < area / 120000; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    const length = 120 + random() * 200;
    const bend = 14 + random() * 20;
    g.strokeStyle = "rgba(110,140,185,.13)";
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(x - length / 2, y + 6);
    g.quadraticCurveTo(x, y - bend + 6, x + length / 2, y + 6);
    g.stroke();
    g.strokeStyle = "rgba(255,255,255,.6)";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x - length / 2, y);
    g.quadraticCurveTo(x, y - bend, x + length / 2, y);
    g.stroke();
  }
  // Искры на снегу
  for (let index = 0; index < area / 1800; index += 1) {
    g.fillStyle = random() < 0.6 ? "rgba(255,255,255,.7)" : "rgba(150,180,220,.25)";
    g.fillRect(random() * map.width, random() * map.height, 1.5, 1.5);
  }
}

// Лёд озёр: гладкий голубой, светлые блики, трещины; по краю — намёт снега.
function iceSurface(g, outline, random, bounds) {
  g.save();
  outline();
  g.fillStyle = "#cfe6f3";
  g.fill();
  g.clip();
  for (let index = 0; index < bounds.count; index += 1) {
    const x = bounds.x + random() * bounds.w;
    const y = bounds.y + random() * bounds.h;
    blob(g, x, y, 30 + random() * 70, 10 + random() * 20, -0.4, random() < 0.5 ? "rgba(150,200,230,.45)" : "rgba(255,255,255,.45)");
  }
  g.strokeStyle = "rgba(255,255,255,.75)";
  g.lineWidth = 1.5;
  for (let index = 0; index < bounds.count * 0.7; index += 1) {
    let x = bounds.x + random() * bounds.w;
    let y = bounds.y + random() * bounds.h;
    g.beginPath();
    g.moveTo(x, y);
    for (let step = 0; step < 4; step += 1) {
      x += (random() - 0.5) * 60;
      y += (random() - 0.5) * 60;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}

function drawIce(g, map) {
  const random = seededRandom(map.width * 0.001 + 0.31);
  for (const shape of map.ice || []) {
    const outline = () => {
      g.beginPath();
      g.ellipse(shape.x, shape.y, shape.rx, shape.ry, 0, 0, Math.PI * 2);
    };
    g.fillStyle = "rgba(255,255,255,.9)";
    g.beginPath();
    g.ellipse(shape.x, shape.y, shape.rx + 14, shape.ry + 14, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(110,150,190,.5)";
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(shape.x, shape.y, shape.rx + 3, shape.ry + 3, 0, 0, Math.PI * 2);
    g.stroke();
    iceSurface(g, outline, random, { x: shape.x - shape.rx, y: shape.y - shape.ry, w: shape.rx * 2, h: shape.ry * 2, count: Math.ceil(shape.rx * shape.ry / 9000) });
  }
}

// Сугробы: белые холмы с голубой тенью внизу.
function drawDrifts(g, map) {
  for (const shape of map.drifts || []) {
    const random = seededRandom(shape.x * 0.013 + shape.y * 0.007);
    const count = Math.max(4, Math.round(shape.rx * shape.ry / 6000));
    const mounds = [];
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random());
      mounds.push({ x: shape.x + Math.cos(angle) * shape.rx * distance * 0.85, y: shape.y + Math.sin(angle) * shape.ry * distance * 0.85, r: 30 + random() * 40 });
    }
    for (const mound of mounds) blob(g, mound.x + 4, mound.y + 10, mound.r * 1.1, mound.r * 0.75, 0, "rgba(110,140,185,.22)");
    for (const mound of mounds) blob(g, mound.x, mound.y, mound.r, mound.r * 0.7, 0, "#f4f8fc");
    for (const mound of mounds) blob(g, mound.x - mound.r * 0.25, mound.y - mound.r * 0.25, mound.r * 0.45, mound.r * 0.25, -0.3, "rgba(255,255,255,.9)");
  }
}

function buildGround() {
  const map = game.map;
  const key = map.id + ":" + game.modeDef.id;
  if (groundKey === key && groundCache) return groundCache;
  groundKey = key;
  groundCache = document.createElement("canvas");
  // Очень длинная карта (сборочные цеха финала «Завода») — земля в меньшем разрешении, чтобы не съесть память телефона
  const groundScale = map.groundScale || 1;
  groundCache.width = Math.ceil(map.width * groundScale);
  groundCache.height = Math.ceil(map.height * groundScale);
  const g = groundCache.getContext("2d");
  if (groundScale !== 1) g.scale(groundScale, groundScale);
  g.fillStyle = map.theme.ground;
  g.fillRect(0, 0, map.width, map.height);
  // Пучки травы и камешки — просто для живости.
  let seed = map.width * 7 + map.height;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  if (map.theme.style === "desert") paintSand(g, map, random);
  else if (map.theme.style === "winter") paintSnow(g, map, random);
  else if (map.theme.style === "factory") paintConcrete(g, map, random);
  else if (map.theme.style === "sim") paintSimGrid(g, map, random);
  else paintGrass(g, map, random);
  for (let index = 0; index < map.width * map.height / 9000; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    g.fillStyle = random() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)";
    g.beginPath();
    g.ellipse(x, y, 3 + random() * 5, 2 + random() * 3, random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  paintCaves(g, map);
  drawIce(g, map);
  drawDrifts(g, map);
  drawRivers(g, map);
  drawRoads(g, map);
  drawSlides(g, map);
  drawStreams(g, map);
  drawFords(g, map);
  drawBridges(g, map);
  paintHeights(g, map);
  drawDecor(g, map);
  drawLampPosts(g, map);
  drawCliffs(g, map);
  const showBases = game.modeDef.teamBased || game.modeDef.id === "flags4";
  if (showBases) {
    game.usedBases.forEach((base, team) => {
      const palette = game.teams[team] ? game.teams[team].palette : null;
      if (!palette) return;
      g.fillStyle = palette.zone;
      g.fillRect(base.rect.x + 18, base.rect.y + 18, base.rect.w - 36, base.rect.h - 36);
    });
  }
  g.strokeStyle = map.theme.border;
  g.lineWidth = 3;
  g.strokeRect(6, 6, map.width - 12, map.height - 12);
  return groundCache;
}

// --- Подземелье (js/layers.js): тёмная скала, в ней ходы и залы. Кэш — в половинном разрешении (там темно) ---
let underCache = null;
let underKey = "";
const UNDER_SCALE = 0.5;

// Пол ходов и залов: толстые линии по путям и круги залов (ширина — как у прохода в map.under)
function paintUnderFloor(g, map, scale, color, extra = 0) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const tunnel of map.under.tunnels) {
    g.lineWidth = (tunnel.width + extra) * scale;
    g.beginPath();
    tunnel.path.forEach((point, index) => (index ? g.lineTo(point.x * scale, point.y * scale) : g.moveTo(point.x * scale, point.y * scale)));
    g.stroke();
  }
  for (const hall of map.under.halls) {
    g.beginPath();
    g.arc(hall.x * scale, hall.y * scale, (hall.r + extra / 2) * scale, 0, Math.PI * 2);
    g.fill();
  }
}

function buildUnderGround() {
  const map = game.map;
  if (underKey === map.id && underCache) return underCache;
  underKey = map.id;
  underCache = document.createElement("canvas");
  underCache.width = Math.ceil(map.width * UNDER_SCALE);
  underCache.height = Math.ceil(map.height * UNDER_SCALE);
  const g = underCache.getContext("2d");
  const winter = map.theme.style === "winter";
  g.fillStyle = winter ? "#1c2230" : "#211c17";
  g.fillRect(0, 0, underCache.width, underCache.height);
  // Неровная скала: пятна потемнее и посветлее
  let seed = map.width * 3 + map.height;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let index = 0; index < map.width * map.height / 9000; index += 1) {
    g.fillStyle = random() < 0.5 ? "rgba(0,0,0,.22)" : "rgba(255,240,210,.05)";
    g.beginPath();
    g.arc(random() * underCache.width, random() * underCache.height, 6 + random() * 26, 0, Math.PI * 2);
    g.fill();
  }
  // Кромка ходов, затем сам пол
  paintUnderFloor(g, map, UNDER_SCALE, winter ? "#3a4558" : "#3b3127", 26);
  paintUnderFloor(g, map, UNDER_SCALE, winter ? "#5d6a80" : "#6b5d4b");
  // Камешки на полу
  for (let index = 0; index < map.width * map.height / 7000; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    if (!underOpen(map, x, y, 10)) continue;
    g.fillStyle = random() < 0.5 ? "rgba(0,0,0,.18)" : "rgba(255,255,255,.08)";
    g.beginPath();
    g.ellipse(x * UNDER_SCALE, y * UNDER_SCALE, 2 + random() * 5, 1.5 + random() * 3, random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Кристаллы в залах
  for (const hall of map.under.halls) {
    for (let index = 0; index < 6; index += 1) {
      const angle = index * 1.05 + hall.x;
      const x = (hall.x + Math.cos(angle) * hall.r * 0.92) * UNDER_SCALE;
      const y = (hall.y + Math.sin(angle) * hall.r * 0.92) * UNDER_SCALE;
      g.fillStyle = index % 2 ? "#7ee0ff" : "#b28cff";
      g.beginPath();
      g.moveTo(x, y - 9);
      g.lineTo(x + 4, y);
      g.lineTo(x, y + 6);
      g.lineTo(x - 4, y);
      g.closePath();
      g.fill();
    }
  }
  return underCache;
}

function underOpen(map, x, y, pad) {
  return map.under.halls.some((hall) => Math.hypot(x - hall.x, y - hall.y) < hall.r - pad) ||
    map.under.tunnels.some((tunnel) => distanceToPolyline(x, y, tunnel.path) < tunnel.width / 2 - pad);
}

function distanceToPolyline(x, y, path) {
  let best = Infinity;
  for (let index = 1; index < path.length; index += 1) {
    const a = path[index - 1];
    const b = path[index];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
}

function drawUnderGround() {
  const map = game.map;
  ctx.drawImage(buildUnderGround(), 0, 0, map.width, map.height);
}

// Входы снизу: столб света сверху и лестница-съезд; подпись «Наверх»
function drawUnderMouths() {
  for (const mouth of game.map.caves || []) {
    const pulse = 0.5 + Math.sin(game.elapsed * 2 + mouth.x) * 0.15;
    ctx.fillStyle = "rgba(255,236,190," + (0.18 * pulse + 0.08) + ")";
    ctx.beginPath();
    ctx.arc(mouth.x, mouth.y, CAVE_RADIUS * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -game.elapsed * 16;
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffe7a3";
    ctx.beginPath();
    ctx.arc(mouth.x, mouth.y, CAVE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    toonText(TEXT.caves.exitLabel, mouth.x, mouth.y + 6, 15, "#fff6c8", 900);
  }
}

// Входы в подземелье (js/caves.js): каменный холмик с тёмной аркой и стрелкой вниз
function paintCaves(g, map) {
  const winter = map.theme.style === "winter";
  if (!map.under) return;
  (map.caves || []).forEach((mouth, index) => {
    const { x, y } = mouth;
    const r = CAVE_RADIUS;
    // Холмик из камня вокруг входа
    g.fillStyle = "rgba(0,0,0,.22)";
    g.beginPath();
    g.ellipse(x + 6, y + 10, r * 1.75, r * 1.35, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = winter ? "#9aa6b4" : "#8b8275";
    g.beginPath();
    g.ellipse(x, y, r * 1.7, r * 1.3, 0, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = "#2a2620";
    g.stroke();
    // Камни по краю
    for (let k = 0; k < 7; k += 1) {
      const angle = k * 0.9 + index;
      g.fillStyle = k % 2 ? (winter ? "#c3ccd6" : "#a69c8d") : (winter ? "#7d8a99" : "#6f675c");
      g.beginPath();
      g.ellipse(x + Math.cos(angle) * r * 1.3, y + Math.sin(angle) * r * 0.95, 13, 10, angle, 0, Math.PI * 2);
      g.fill();
    }
    if (winter) {
      g.fillStyle = "rgba(255,255,255,.85)";
      g.beginPath();
      g.ellipse(x - 6, y - r * 0.95, r * 1.1, r * 0.35, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Тёмный провал входа
    const hole = g.createRadialGradient(x, y + 4, 4, x, y + 4, r);
    hole.addColorStop(0, "#050506");
    hole.addColorStop(0.75, "#16130f");
    hole.addColorStop(1, "rgba(22,19,15,0)");
    g.fillStyle = hole;
    g.beginPath();
    g.ellipse(x, y + 4, r * 0.95, r * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    // Стрелка вниз над входом
    g.font = "900 24px system-ui, sans-serif";
    g.textAlign = "center";
    g.lineWidth = 5;
    g.strokeStyle = "#151722";
    g.fillStyle = "#ffe7a3";
    g.strokeText("⬇", x, y - r * 1.02);
    g.fillText("⬇", x, y - r * 1.02);
  });
}

// --- Дороги и реки ---
// Путь уже плавный (сплайн в missions.js). Здесь он рисуется лентой с неровными краями, а покрытие собирается
// из мелких деталей вдоль линии: так ни дорога, ни река не выглядят набором одинаковых кусков.

// Точки вдоль пути через каждые step пикселей: координаты, нормаль (nx, ny), угол и пройденная длина s.
function walkPath(path, step) {
  const points = [];
  let carry = 0;
  let total = 0;
  for (let index = 1; index < path.length; index += 1) {
    const a = path[index - 1];
    const b = path[index];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    let distance = carry;
    while (distance <= length) {
      const t = length ? distance / length : 0;
      points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: total + distance });
      distance += step;
    }
    carry = distance - length;
    total += length;
  }
  const last = path[path.length - 1];
  points.push({ x: last.x, y: last.y, s: total });
  points.forEach((point, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    point.nx = -dy / length;
    point.ny = dx / length;
    point.angle = Math.atan2(dy, dx);
  });
  return points;
}

// Плавная «волна» вдоль пути от -1 до 1: края и колеи гуляют, но без резких скачков.
function wave(s, seed) {
  return Math.sin(s * 0.011 + seed) * 0.5 + Math.sin(s * 0.027 + seed * 1.7) * 0.32 + Math.sin(s * 0.067 + seed * 3.1) * 0.18;
}

function seededRandom(seed) {
  let value = (Math.floor(seed * 9973) >>> 0) || 1;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

// Лента вдоль пути: left(point) и right(point) — расстояние до края с каждой стороны. Концы скруглены.
function fillRibbon(g, points, left, right) {
  g.beginPath();
  points.forEach((point, index) => {
    const x = point.x + point.nx * left(point);
    const y = point.y + point.ny * left(point);
    if (index) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  for (let index = points.length - 1; index >= 0; index -= 1) {
    const point = points[index];
    g.lineTo(point.x - point.nx * right(point), point.y - point.ny * right(point));
  }
  g.closePath();
  g.fill();
  for (const point of [points[0], points[points.length - 1]]) {
    g.beginPath();
    g.arc(point.x, point.y, Math.max(0, (left(point) + right(point)) / 2), 0, Math.PI * 2); // у колеи полосы бывают уже нуля
    g.fill();
  }
}

// Контур ленты без заливки — для обрезки (лёд замёрзшей реки).
function ribbonPath(g, points, left, right) {
  points.forEach((point, index) => {
    const x = point.x + point.nx * left(point);
    const y = point.y + point.ny * left(point);
    if (index) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  for (let index = points.length - 1; index >= 0; index -= 1) {
    const point = points[index];
    g.lineTo(point.x - point.nx * right(point), point.y - point.ny * right(point));
  }
  g.closePath();
}

// Линия вдоль пути со сдвигом offset(point) от середины.
function strokeAlong(g, points, offset, from = 0, to = points.length) {
  g.beginPath();
  for (let index = from; index < to; index += 1) {
    const point = points[index];
    const x = point.x + point.nx * offset(point);
    const y = point.y + point.ny * offset(point);
    if (index === from) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
}

// Пятно, повёрнутое вдоль дороги.
function blob(g, x, y, rx, ry, angle, color) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  g.fill();
}

// Покрытия дорог. Каждое — своя палитра и свои детали (см. paintRoad).
const ROAD_KINDS = {
  dirt: { shoulder: "#6c5b3c", base: "#8a7650", light: "rgba(176,152,104,.35)", dark: "rgba(84,66,40,.3)" },
  gravel: { shoulder: "#66655c", base: "#8e8a7d", light: "rgba(196,192,178,.35)", dark: "rgba(70,68,60,.32)" },
  track: { shoulder: "#5e5236", base: "#7f6c48", light: "rgba(160,138,94,.3)", dark: "rgba(74,58,36,.32)", grass: "#46753d" },
  cobble: { shoulder: "#56534b", base: "#6c675c", light: "rgba(170,165,150,.3)", dark: "rgba(52,50,44,.35)" },
  // Пустыня: укатанный песок и рельсы рудника на щебёночной насыпи
  sand: { shoulder: "#a5804c", base: "#b8935a", light: "rgba(236,204,150,.35)", dark: "rgba(120,88,50,.28)" },
  rail: { shoulder: "#7a6a55", base: "#8c7c66", light: "rgba(190,176,156,.3)", dark: "rgba(70,60,48,.3)" },
  // Зима: укатанный снег с колеёй
  snow: { shoulder: "#c9d5e2", base: "#d3dde8", light: "rgba(255,255,255,.45)", dark: "rgba(140,160,190,.25)" },
  // Завод: асфальт проездов с жёлтой разметкой
  asphalt: { shoulder: "#5d5b56", base: "#4a4b4e", light: "rgba(120,120,124,.25)", dark: "rgba(20,20,22,.3)" }
};

function roadHalf(road) {
  return road.width / 2 - 15;
}

function paintRoad(g, road, points, other) {
  const kind = ROAD_KINDS[road.kind] || ROAD_KINDS.dirt;
  const half = roadHalf(road);
  const seed = road.seed || 1;
  const random = seededRandom(seed + 0.5);
  const edgeLeft = (point) => half + wave(point.s, seed) * 5;
  const edgeRight = (point) => half + wave(point.s, seed + 11) * 5;
  // Основа и пятна: светлые и тёмные проплешины, вытянутые вдоль дороги.
  g.fillStyle = kind.base;
  fillRibbon(g, points, edgeLeft, edgeRight);
  for (const point of points) {
    if (random() > 0.55) continue;
    const across = (random() * 2 - 1) * half * 0.8;
    const size = 8 + random() * 20;
    blob(g, point.x + point.nx * across, point.y + point.ny * across, size, size * (0.35 + random() * 0.35), point.angle,
      random() < 0.5 ? kind.light : kind.dark);
  }

  if (road.kind === "gravel") {
    // Щебёнка: светлая наезженная середина и россыпь камешков.
    g.fillStyle = "rgba(205,200,186,.16)";
    fillRibbon(g, points, (point) => half * 0.42 + wave(point.s, seed + 3) * 6, (point) => half * 0.42 + wave(point.s, seed + 5) * 6);
    for (const point of points) {
      for (let k = 0; k < half / 6; k += 1) {
        const across = (random() * 2 - 1) * (half - 2);
        const along = (random() - 0.5) * 22;
        const x = point.x + point.nx * across + Math.cos(point.angle) * along;
        const y = point.y + point.ny * across + Math.sin(point.angle) * along;
        const shade = 100 + Math.floor(random() * 110);
        g.fillStyle = "rgba(" + shade + "," + (shade - 4) + "," + (shade - 14) + ",.55)";
        g.fillRect(x, y, 1.5 + random() * 2.5, 1.5 + random() * 2);
      }
      if (random() < 0.12) {
        const across = (random() * 2 - 1) * half * 0.9;
        blob(g, point.x + point.nx * across, point.y + point.ny * across, 3 + random() * 3, 2.5 + random() * 2, random() * 3,
          "rgba(150,146,134,.9)");
      }
    }
  } else if (road.kind === "cobble") {
    // Брусчатка: ряды камней поперёк дороги, вдоль поворота ряды поворачивают вместе с ней.
    let row = 0;
    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      if (point.s < row * 14) continue;
      const shift = row % 2 ? 7 : 0;
      row += 1;
      for (let across = -half + 6 + shift; across < half - 5; across += 14) {
        const limit = across < 0 ? edgeLeft(point) : edgeRight(point);
        if (Math.abs(across) > limit - 6) continue;
        const x = point.x + point.nx * across;
        const y = point.y + point.ny * across;
        const tone = random();
        g.save();
        g.translate(x, y);
        g.rotate(point.angle + (random() - 0.5) * 0.25);
        g.fillStyle = tone < 0.33 ? "#8f8a7d" : tone < 0.66 ? "#a29d8f" : "#7e796d";
        g.beginPath();
        g.roundRect(-5.5, -5.5, 11, 11, 3);
        g.fill();
        g.fillStyle = "rgba(255,255,255,.14)";
        g.fillRect(-4, -4.5, 7, 2);
        g.restore();
      }
    }
    // Бордюр из камней покрупнее
    g.strokeStyle = "rgba(60,58,52,.7)";
    g.lineWidth = 5;
    g.setLineDash([12, 4]);
    strokeAlong(g, points, (point) => edgeLeft(point) - 2);
    strokeAlong(g, points, (point) => -edgeRight(point) + 2);
    g.setLineDash([]);
  } else if (road.kind === "rail") {
    // Рельсы: шпалы поперёк пути через каждые 18 пикс., два стальных рельса.
    let sleeper = 0;
    for (const point of points) {
      if (point.s < sleeper * 18) continue;
      sleeper += 1;
      g.save();
      g.translate(point.x, point.y);
      g.rotate(point.angle);
      g.fillStyle = "rgba(0,0,0,.22)";
      g.fillRect(-4, -half * 0.72 + 2, 9, half * 1.44);
      g.fillStyle = random() < 0.5 ? "#6e5138" : "#7d5d40";
      g.fillRect(-5, -half * 0.72, 9, half * 1.44);
      g.restore();
    }
    for (const side of [-1, 1]) {
      g.lineCap = "round";
      g.strokeStyle = "#4b4f57";
      g.lineWidth = 5;
      strokeAlong(g, points, () => side * half * 0.42);
      g.strokeStyle = "rgba(220,228,236,.7)";
      g.lineWidth = 1.6;
      strokeAlong(g, points, () => side * half * 0.42 - 1);
    }
  } else if (road.kind === "asphalt") {
    // Асфальт: сплошные жёлтые линии по краям и пунктир посередине, заплатки.
    g.lineCap = "butt";
    g.strokeStyle = "rgba(232,190,50,.8)";
    g.lineWidth = 4;
    for (const side of [-1, 1]) strokeAlong(g, points, () => side * (half - 8));
    g.strokeStyle = "rgba(240,236,220,.6)";
    g.setLineDash([26, 22]);
    strokeAlong(g, points, () => 0);
    g.setLineDash([]);
    for (const point of points) {
      if (random() > 0.04) continue;
      const across = (random() * 2 - 1) * half * 0.6;
      g.save();
      g.translate(point.x + point.nx * across, point.y + point.ny * across);
      g.rotate(point.angle);
      g.fillStyle = "rgba(30,30,33,.45)";
      g.fillRect(-14 - random() * 10, -8 - random() * 6, 28 + random() * 16, 16 + random() * 8);
      g.restore();
    }
  } else if (road.kind === "snow") {
    // Укатанный снег: две колеи с тенью и рисунок протектора.
    g.lineCap = "round";
    for (const side of [-1, 1]) {
      g.strokeStyle = "rgba(130,155,190,.35)";
      g.lineWidth = 14;
      strokeAlong(g, points, (point) => side * half * 0.42 + wave(point.s, seed + side * 4) * 5);
      g.strokeStyle = "rgba(255,255,255,.55)";
      g.lineWidth = 2;
      g.setLineDash([4, 6]);
      strokeAlong(g, points, (point) => side * half * 0.42 + wave(point.s, seed + side * 4) * 5);
      g.setLineDash([]);
    }
  } else if (road.kind === "sand") {
    // Укатанный песок: следы шин и рябь по краям.
    g.lineCap = "round";
    for (const side of [-1, 1]) {
      g.strokeStyle = "rgba(120,84,44,.22)";
      g.lineWidth = 10;
      strokeAlong(g, points, (point) => side * half * 0.4 + wave(point.s, seed + side * 4) * 6);
      g.strokeStyle = "rgba(90,62,30,.2)";
      g.lineWidth = 1.4;
      g.setLineDash([3, 5]);
      strokeAlong(g, points, (point) => side * half * 0.4 + wave(point.s, seed + side * 4) * 6);
      g.setLineDash([]);
    }
    for (const point of points) {
      if (random() > 0.3) continue;
      const across = (random() * 2 - 1) * half * 0.9;
      blob(g, point.x + point.nx * across, point.y + point.ny * across, 1.5 + random() * 2.5, 1.2 + random() * 1.5, random() * 3,
        random() < 0.5 ? "rgba(120,90,56,.5)" : "rgba(240,214,164,.5)");
    }
  } else if (road.kind === "track") {
    // Лесная колея: две полосы земли, между ними трава.
    g.fillStyle = kind.grass;
    fillRibbon(g, points, (point) => half * 0.2 + wave(point.s, seed + 2) * 5 + 3, (point) => half * 0.2 - wave(point.s, seed + 2) * 5 + 3);
    g.fillStyle = kind.grass;
    fillRibbon(g, points, (point) => -half * 0.88 + wave(point.s, seed + 6) * 6, (point) => half * 1.02);
    fillRibbon(g, points, (point) => half * 1.02, (point) => -half * 0.88 - wave(point.s, seed + 8) * 6);
    for (const point of points) {
      if (random() < 0.5) {
        const across = (random() - 0.5) * half * 0.35;
        blob(g, point.x + point.nx * across, point.y + point.ny * across, 4 + random() * 6, 3 + random() * 3, random() * 3,
          random() < 0.5 ? "rgba(98,150,80,.7)" : "rgba(40,82,40,.55)");
      }
    }
    g.lineCap = "round";
    g.strokeStyle = "rgba(60,44,24,.35)";
    g.lineWidth = 5;
    for (const side of [-1, 1]) strokeAlong(g, points, (point) => side * half * 0.55 + wave(point.s, seed + side * 4) * 4);
  } else {
    // Грунтовка: две колеи, бугорок между ними, лужи и камешки.
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const side of [-1, 1]) {
      const offset = (point) => side * half * 0.38 + wave(point.s, seed + side * 4) * 7;
      g.strokeStyle = "rgba(66,50,28,.32)";
      g.lineWidth = 9;
      strokeAlong(g, points, offset);
      g.strokeStyle = "rgba(190,166,118,.25)";
      g.lineWidth = 2;
      strokeAlong(g, points, (point) => offset(point) + side * 6);
    }
    for (const point of points) {
      if (random() < 0.03) {
        const across = side3(random) * half * 0.38;
        const x = point.x + point.nx * across;
        const y = point.y + point.ny * across;
        const size = 12 + random() * 14;
        blob(g, x, y, size, size * 0.5, point.angle, "rgba(70,62,52,.55)");
        blob(g, x - 2, y - 1, size * 0.7, size * 0.32, point.angle, "rgba(110,150,170,.45)");
        blob(g, x - size * 0.3, y - 2, size * 0.25, size * 0.1, point.angle, "rgba(230,245,255,.4)");
      }
      for (let k = 0; k < 2; k += 1) {
        if (random() > 0.35) continue;
        const across = (random() * 2 - 1) * half * 0.95;
        blob(g, point.x + point.nx * across, point.y + point.ny * across, 1.5 + random() * 2.5, 1.2 + random() * 1.6, random() * 3,
          random() < 0.5 ? "rgba(70,58,40,.6)" : "rgba(196,178,140,.6)");
      }
    }
  }

  // Трава наползает на край дороги — край не выглядит отрезанным по линейке.
  for (const point of points) {
    for (const side of [-1, 1]) {
      if (random() > 0.45) continue;
      const edge = side < 0 ? -edgeRight(point) : edgeLeft(point);
      const along = (random() - 0.5) * 20;
      const x = point.x + point.nx * (edge + side * (random() * 4 - 6)) + Math.cos(point.angle) * along;
      const y = point.y + point.ny * (edge + side * (random() * 4 - 6)) + Math.sin(point.angle) * along;
      if (other.some((entry) => entry.road !== road && nearPath(entry.points, x, y, roadHalf(entry.road) + 4))) continue;
      const edgeColors = game.map.theme.edge || ["rgba(58,110,52,.95)", "rgba(78,134,64,.9)"];
      blob(g, x, y, 4 + random() * 6, 3 + random() * 4, random() * 3, random() < 0.6 ? edgeColors[0] : edgeColors[1]);
    }
  }
}

function side3(random) {
  return random() < 0.5 ? -1 : 1;
}

function nearPath(points, x, y, distance) {
  for (let index = 0; index < points.length; index += 2) {
    const point = points[index];
    if (Math.abs(point.x - x) < distance && Math.abs(point.y - y) < distance &&
        Math.hypot(point.x - x, point.y - y) < distance) return true;
  }
  return false;
}

function drawRoads(g, map) {
  if (!map.roads || !map.roads.length) return;
  const entries = map.roads.map((road) => ({ road, points: walkPath(road.path, 8) }));
  // Сначала обочины всех дорог, потом покрытие: на развилках обочина не ложится поперёк соседней дороги.
  for (const { road, points } of entries) {
    const kind = ROAD_KINDS[road.kind] || ROAD_KINDS.dirt;
    const half = roadHalf(road);
    const seed = road.seed || 1;
    const style = game.map.theme.style;
    g.fillStyle = style === "desert" ? "rgba(90,60,28,.16)" : style === "winter" ? "rgba(110,140,185,.18)" : style === "factory" ? "rgba(20,20,22,.18)" : "rgba(40,52,28,.22)";
    fillRibbon(g, points, (point) => half + 13 + wave(point.s, seed + 21) * 6, (point) => half + 13 + wave(point.s, seed + 23) * 6);
    g.fillStyle = kind.shoulder;
    fillRibbon(g, points, (point) => half + 6 + wave(point.s, seed + 31) * 5, (point) => half + 6 + wave(point.s, seed + 33) * 5);
  }
  for (const entry of entries) paintRoad(g, entry.road, entry.points, entries);
}

// Реки: берег, отмель, вода с глубиной посередине, рябь по течению, камыш и камни у берега.
// Танки по воде не ездят, снаряды перелетают.
function drawRivers(g, map) {
  if (!map.rivers) return;
  for (const river of map.rivers) {
    if (river.frozen) {
      drawFrozenRiver(g, river);
      continue;
    }
    if (river.slag) {
      drawSlagRiver(g, river);
      continue;
    }
    const points = walkPath(river.path, 8);
    const half = river.width / 2;
    const seed = river.seed || 3;
    const random = seededRandom(seed + 0.25);
    const bank = (shift) => (point) => half + 16 + wave(point.s, seed + shift) * 8;
    const sand = (shift) => (point) => half + 7 + wave(point.s, seed + shift) * 4;
    const water = (shift) => (point) => half + wave(point.s, seed + shift) * 3;
    g.fillStyle = "#5f4e32";
    fillRibbon(g, points, bank(1), bank(2));
    g.fillStyle = "#9b8a5e";
    fillRibbon(g, points, sand(3), sand(4));
    g.fillStyle = "#2f7aa6";
    fillRibbon(g, points, water(5), water(6));
    // Глубина: середина темнее, а ближе к краям — светлая отмель.
    g.fillStyle = "rgba(23,82,128,.55)";
    fillRibbon(g, points, (point) => half * 0.62 + wave(point.s, seed + 7) * 10, (point) => half * 0.62 + wave(point.s, seed + 8) * 10);
    g.fillStyle = "rgba(16,64,104,.45)";
    fillRibbon(g, points, (point) => half * 0.28 + wave(point.s, seed + 9) * 8, (point) => half * 0.28 + wave(point.s, seed + 10) * 8);
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "rgba(150,214,240,.45)";
    g.lineWidth = 5;
    strokeAlong(g, points, (point) => water(5)(point) - 4);
    strokeAlong(g, points, (point) => -water(6)(point) + 4);
    // Пена у самой кромки
    g.strokeStyle = "rgba(235,248,255,.5)";
    g.lineWidth = 2;
    g.setLineDash([10, 14, 4, 18]);
    strokeAlong(g, points, (point) => water(5)(point) - 1);
    strokeAlong(g, points, (point) => -water(6)(point) + 1);
    g.setLineDash([]);
    // Рябь: короткие штрихи, которые изгибаются вместе с руслом.
    for (let index = 0; index < points.length - 8; index += 1) {
      if (random() > 0.16) continue;
      const across = (random() * 2 - 1) * half * 0.72;
      const length = 3 + Math.floor(random() * 6);
      const bend = (random() - 0.5) * 10;
      g.strokeStyle = random() < 0.6 ? "rgba(220,242,255,.32)" : "rgba(150,210,240,.3)";
      g.lineWidth = 1.5 + random() * 1.5;
      strokeAlong(g, points, (point) => across + Math.sin((point.s - points[index].s) / (length * 8) * Math.PI) * bend, index, index + length);
    }
    // Камни на берегу и камыш
    for (const point of points) {
      for (const side of [-1, 1]) {
        const edge = side * (half + 8 + random() * 8);
        const x = point.x + point.nx * edge;
        const y = point.y + point.ny * edge;
        const roll = random();
        if (roll < 0.035) {
          blob(g, x, y, 4 + random() * 5, 3 + random() * 3, random() * 3, "rgba(140,138,128,.95)");
          blob(g, x - 1, y - 1.5, 2.5, 1.2, 0, "rgba(255,255,255,.3)");
        } else if (roll < 0.09) {
          g.strokeStyle = random() < 0.5 ? "#4f8a3e" : "#6b9b45";
          g.lineWidth = 2;
          for (let blade = 0; blade < 4; blade += 1) {
            const tilt = (random() - 0.5) * 1.2;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + Math.sin(tilt) * 10, y - Math.cos(tilt) * (8 + random() * 8));
            g.stroke();
          }
        }
      }
    }
  }
}

// Мелкий ручей (B3, «Обоз»: Старый брод): светлая вода поверх дороги, сквозь неё видно галечное дно; по краям —
// песок и камыш. Проезжий — танки только поднимают брызги (drawWading)
function drawStreams(g, map) {
  if (!map.streams) return;
  for (const stream of map.streams) {
    const points = walkPath(stream.path, 8);
    const half = stream.width / 2;
    const seed = stream.seed || 5;
    const random = seededRandom(seed + 0.5);
    g.fillStyle = "rgba(155,138,94,.75)";
    fillRibbon(g, points, (point) => half + 8 + wave(point.s, seed + 1) * 5, (point) => half + 8 + wave(point.s, seed + 2) * 5);
    // Вода мелкая и прозрачная — сквозь неё видно дно (и колею дороги на броде)
    g.fillStyle = "rgba(86,168,206,.72)";
    fillRibbon(g, points, (point) => half + wave(point.s, seed + 3) * 3, (point) => half + wave(point.s, seed + 4) * 3);
    // Галька на дне
    for (const point of points) {
      if (random() > 0.7) continue;
      const across = (random() * 2 - 1) * half * 0.85;
      blob(g, point.x + point.nx * across, point.y + point.ny * across, 3 + random() * 5, 2 + random() * 3, random() * 3, random() < 0.5 ? "rgba(190,200,190,.45)" : "rgba(120,140,140,.4)");
    }
    g.fillStyle = "rgba(40,110,150,.22)";
    fillRibbon(g, points, (point) => half * 0.35 + wave(point.s, seed + 5) * 6, (point) => half * 0.35 + wave(point.s, seed + 6) * 6);
    g.lineCap = "round";
    g.strokeStyle = "rgba(235,248,255,.5)";
    g.lineWidth = 2;
    g.setLineDash([12, 12, 4, 16]);
    strokeAlong(g, points, (point) => half - 2);
    strokeAlong(g, points, (point) => -half + 2);
    g.setLineDash([]);
    for (let index = 0; index < points.length - 6; index += 1) {
      if (random() > 0.22) continue;
      const across = (random() * 2 - 1) * half * 0.7;
      g.strokeStyle = "rgba(220,242,255,.4)";
      g.lineWidth = 1.5;
      strokeAlong(g, points, () => across, index, index + 3 + Math.floor(random() * 4));
    }
    for (const point of points) {
      for (const side of [-1, 1]) {
        if (random() > 0.06) continue;
        const edge = side * (half + 6 + random() * 6);
        const x = point.x + point.nx * edge;
        const y = point.y + point.ny * edge;
        g.strokeStyle = random() < 0.5 ? "#4f8a3e" : "#6b9b45";
        g.lineWidth = 2;
        for (let blade = 0; blade < 4; blade += 1) {
          const tilt = (random() - 0.5) * 1.2;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.sin(tilt) * 9, y - Math.cos(tilt) * (7 + random() * 7));
          g.stroke();
        }
      }
    }
  }
}

// Брызги в ручье (B3): кто едет по воде — за ним расходятся круги и летят капли. Считается у каждого сам (по
// движению машин) — у гостя тоже, без снимков
const wading = { ripples: [], last: new Map(), next: new Map() };
function drawWading() {
  const now = game.elapsed;
  for (const actor of game.actors) {
    if (!actor.alive || (actor.kind !== "tank" && actor.kind !== "truck")) continue;
    const last = wading.last.get(actor);
    wading.last.set(actor, { x: actor.x, y: actor.y });
    if (!last || Math.hypot(actor.x - last.x, actor.y - last.y) < 0.4) continue;
    if ((wading.next.get(actor) || 0) > now || !(streamAt(actor.x, actor.y) || fordAt(actor.x, actor.y))) continue;
    wading.next.set(actor, now + 0.12);
    const big = actor.kind === "truck" ? 1.4 : 1;
    wading.ripples.push({ x: actor.x, y: actor.y, at: now, size: (actor.radius || 18) * big, seed: Math.random() * 6 });
  }
  wading.ripples = wading.ripples.filter((ripple) => now - ripple.at < 0.9);
  for (const ripple of wading.ripples) {
    const t = (now - ripple.at) / 0.9;
    ctx.strokeStyle = "rgba(235,248,255," + (0.55 * (1 - t)).toFixed(3) + ")";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(ripple.x, ripple.y, ripple.size * (0.8 + t * 1.2), ripple.size * (0.6 + t * 0.9), 0, 0, Math.PI * 2);
    ctx.stroke();
    if (t < 0.45) {
      ctx.fillStyle = "rgba(245,252,255," + (0.8 * (1 - t / 0.45)).toFixed(3) + ")";
      for (let index = 0; index < 5; index += 1) {
        const angle = ripple.seed + index * 1.26;
        const reach = ripple.size * (0.9 + t * 1.6);
        ctx.beginPath();
        ctx.arc(ripple.x + Math.cos(angle) * reach, ripple.y + Math.sin(angle) * reach * 0.8 - t * 14, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// Мост: настил из досок поперёк реки и перила по краям.
// Брод (T2, «Крепость на холме»): мелкое место поперёк реки — песчаное дно, светлая вода, галька, буруны по краям,
// где брод обрывается в глубину. Поверх дороги: колея тропы уходит под воду
function drawFords(g, map) {
  if (!map.fords) return;
  for (const ford of map.fords) {
    const half = ford.length / 2;
    const side = ford.span / 2;
    const random = seededRandom(ford.x * 0.013 + ford.y * 0.007);
    g.save();
    g.translate(ford.x, ford.y);
    g.rotate(ford.angle);
    g.fillStyle = "rgba(160,140,96,.82)";
    g.beginPath();
    g.ellipse(0, 0, half + 4, side, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(96,176,210,.5)";
    g.beginPath();
    g.ellipse(0, 0, half - 8, side - 12, 0, 0, Math.PI * 2);
    g.fill();
    for (let index = 0; index < 46; index += 1) {
      const x = (random() * 2 - 1) * half;
      const y = (random() * 2 - 1) * side;
      const size = 3 + random() * 6;
      const tilt = random() * 3;
      const tone = random();
      if ((x / half) ** 2 + (y / side) ** 2 > 0.8) continue;
      blob(g, x, y, size, size * 0.6, tilt, tone < 0.5 ? "rgba(204,210,198,.62)" : "rgba(118,128,122,.55)");
    }
    g.strokeStyle = "rgba(235,248,255,.65)";
    g.lineWidth = 2.5;
    g.lineCap = "round";
    for (const edge of [-1, 1]) {
      for (let index = 0; index < 5; index += 1) {
        const x = -half * 0.72 + index * half * 0.36;
        g.beginPath();
        g.moveTo(x - 11, edge * (side - 8));
        g.quadraticCurveTo(x, edge * (side - 1), x + 11, edge * (side - 8));
        g.stroke();
      }
    }
    g.restore();
  }
}

function drawBridges(g, map) {
  if (!map.bridges) return;
  for (const bridge of map.bridges) {
    const half = bridge.length / 2;
    const side = bridge.span / 2;
    g.save();
    g.translate(bridge.x, bridge.y);
    g.rotate(bridge.angle);
    g.fillStyle = "rgba(0,0,0,.3)";
    g.fillRect(-half + 6, -side + 8, bridge.length, bridge.span);
    if (map.theme.style === "factory") {
      // Заводской мост: стальной рифлёный настил и жёлтые перила
      g.fillStyle = "#70757c";
      g.fillRect(-half, -side, bridge.length, bridge.span);
      g.strokeStyle = "rgba(0,0,0,.25)";
      g.lineWidth = 2;
      for (let x = -half + 10; x < half; x += 10) {
        g.beginPath();
        g.moveTo(x, -side);
        g.lineTo(x + 6, side);
        g.stroke();
      }
      for (const y of [-side, side - 8]) {
        g.fillStyle = "#e0b532";
        g.fillRect(-half, y, bridge.length, 8);
        g.fillStyle = "rgba(0,0,0,.35)";
        for (let x = -half + 6; x < half; x += 28) g.fillRect(x, y, 6, 8);
      }
      g.strokeStyle = TOON_OUTLINE;
      g.lineWidth = 3;
      g.strokeRect(-half, -side, bridge.length, bridge.span);
      g.restore();
      continue;
    }
    g.fillStyle = "#a57a48";
    g.fillRect(-half, -side, bridge.length, bridge.span);
    g.strokeStyle = "rgba(70,44,20,.55)";
    g.lineWidth = 2;
    for (let x = -half + 14; x < half; x += 14) {
      g.beginPath();
      g.moveTo(x, -side);
      g.lineTo(x, side);
      g.stroke();
    }
    for (const y of [-side, side - 10]) {
      g.fillStyle = "#6b4a2a";
      g.fillRect(-half, y, bridge.length, 10);
      g.fillStyle = "rgba(255,220,170,.3)";
      g.fillRect(-half, y, bridge.length, 3);
      for (let x = -half; x <= half - 12; x += 36) {
        g.fillStyle = "#4e3520";
        g.fillRect(x, y - 3, 12, 16);
      }
    }
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 3;
    g.strokeRect(-half, -side, bridge.length, bridge.span);
    g.restore();
  }
}

// Шлаковый канал завода: бетонные борта, тёмная корка по краям, раскалённый оранжевый шлак с жилами.
function drawSlagRiver(g, river) {
  const points = walkPath(river.path, 8);
  const half = river.width / 2;
  const seed = river.seed || 5;
  const random = seededRandom(seed + 0.7);
  g.fillStyle = "#5b5953";
  fillRibbon(g, points, () => half + 16, () => half + 16);
  g.fillStyle = "#3a3936";
  fillRibbon(g, points, () => half + 6, () => half + 6);
  g.fillStyle = "#2a1a14";
  fillRibbon(g, points, () => half, () => half);
  g.fillStyle = "#c4421a";
  fillRibbon(g, points, (point) => half * 0.82 + wave(point.s, seed + 1) * 6, (point) => half * 0.82 + wave(point.s, seed + 2) * 6);
  g.fillStyle = "#f07a1e";
  fillRibbon(g, points, (point) => half * 0.5 + wave(point.s, seed + 3) * 8, (point) => half * 0.5 + wave(point.s, seed + 4) * 8);
  g.fillStyle = "rgba(255,214,90,.8)";
  fillRibbon(g, points, (point) => half * 0.18 + wave(point.s, seed + 5) * 6, (point) => half * 0.18 + wave(point.s, seed + 6) * 6);
  // Остывшие корки, плывущие по шлаку
  for (const point of points) {
    if (random() > 0.12) continue;
    const across = (random() * 2 - 1) * half * 0.6;
    const size = 6 + random() * 12;
    blob(g, point.x + point.nx * across, point.y + point.ny * across, size, size * 0.6, point.angle + random(), "rgba(50,26,18,.75)");
    blob(g, point.x + point.nx * across - 2, point.y + point.ny * across - 2, size * 0.5, size * 0.25, point.angle, "rgba(255,170,80,.35)");
  }
  // Зебра на бортах
  g.strokeStyle = "rgba(232,190,50,.7)";
  g.lineWidth = 4;
  g.setLineDash([16, 16]);
  for (const side of [-1, 1]) strokeAlong(g, points, () => side * (half + 12));
  g.setLineDash([]);
}

// Замёрзшая река: снежные берега и лента льда — по ней можно ехать.
function drawFrozenRiver(g, river) {
  const points = walkPath(river.path, 8);
  const half = river.width / 2;
  const seed = river.seed || 3;
  const random = seededRandom(seed + 0.4);
  g.fillStyle = "rgba(255,255,255,.95)";
  fillRibbon(g, points, (point) => half + 14 + wave(point.s, seed + 1) * 6, (point) => half + 14 + wave(point.s, seed + 2) * 6);
  g.fillStyle = "rgba(110,150,190,.5)";
  fillRibbon(g, points, (point) => half + 3 + wave(point.s, seed + 3) * 3, (point) => half + 3 + wave(point.s, seed + 4) * 3);
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const bounds = { x: Math.min(...xs) - half, y: Math.min(...ys) - half, w: Math.max(...xs) - Math.min(...xs) + half * 2, h: Math.max(...ys) - Math.min(...ys) + half * 2 };
  iceSurface(g, () => {
    g.beginPath();
    ribbonPath(g, points, (point) => half + wave(point.s, seed + 5) * 3, (point) => half + wave(point.s, seed + 6) * 3);
  }, random, { ...bounds, count: Math.ceil(points.length / 3) });
}

function drawDecor(g, map) {
  if (!map.decor) return;
  for (const item of map.decor) {
    if (map.theme.style === "factory" && drawFactoryDecor(g, item)) continue;
    if (item.kind === "snowman" || item.kind === "gifts") {
      drawFestiveDecor(g, item);
      continue;
    }
    if (item.kind === "snowBush") {
      // Куст под снегом: тёмные ветки торчат из белой шапки
      blob(g, item.x + 3, item.y + 5, item.size, item.size * 0.6, 0, "rgba(100,130,170,.22)");
      g.fillStyle = map.theme.bush[Math.floor(item.tone * map.theme.bush.length)];
      for (const [ox, oy, scale] of [[-0.45, 0.1, 0.55], [0.45, 0.1, 0.55], [0, -0.15, 0.65]]) {
        g.beginPath();
        g.arc(item.x + ox * item.size, item.y + oy * item.size, item.size * scale, 0, Math.PI * 2);
        g.fill();
      }
      blob(g, item.x - item.size * 0.1, item.y - item.size * 0.3, item.size * 0.75, item.size * 0.38, 0, "#ffffff");
      continue;
    }
    if (item.kind === "twigs") {
      g.strokeStyle = "rgba(90,70,55,.75)";
      g.lineWidth = 1.6;
      g.lineCap = "round";
      for (let index = 0; index < 4; index += 1) {
        const angle = item.tone * 6 + index * 1.4;
        g.beginPath();
        g.moveTo(item.x, item.y);
        g.lineTo(item.x + Math.cos(angle) * item.size, item.y + Math.sin(angle) * item.size);
        g.stroke();
      }
      continue;
    }
    if (item.kind === "snowStones") {
      for (let index = 0; index < 3; index += 1) {
        const angle = index * 2.1 + item.tone * 6;
        const x = item.x + Math.cos(angle) * item.size * 0.6;
        const y = item.y + Math.sin(angle) * item.size * 0.6;
        const size = item.size * (0.3 + 0.15 * index);
        blob(g, x + 2, y + 3, size, size * 0.7, angle, "rgba(80,110,150,.2)");
        blob(g, x, y, size, size * 0.7, angle, index % 2 ? "#7d8794" : "#96a0ad");
        blob(g, x - size * 0.15, y - size * 0.3, size * 0.7, size * 0.35, angle, "#ffffff");
      }
      continue;
    }
    if (item.kind === "dryBush") {
      // Перекати-поле: клубок сухих веток
      g.fillStyle = "rgba(0,0,0,.12)";
      g.beginPath();
      g.ellipse(item.x + 3, item.y + 4, item.size, item.size * 0.7, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = map.theme.bush[Math.floor(item.tone * map.theme.bush.length)];
      g.lineWidth = 1.5;
      for (let index = 0; index < 9; index += 1) {
        const angle = index * 0.7 + item.tone * 5;
        g.beginPath();
        g.moveTo(item.x, item.y);
        g.quadraticCurveTo(item.x + Math.cos(angle + 0.6) * item.size * 0.7, item.y + Math.sin(angle + 0.6) * item.size * 0.7,
          item.x + Math.cos(angle) * item.size, item.y + Math.sin(angle) * item.size);
        g.stroke();
      }
      continue;
    }
    if (item.kind === "stones") {
      for (let index = 0; index < 3; index += 1) {
        const angle = index * 2.1 + item.tone * 6;
        const x = item.x + Math.cos(angle) * item.size * 0.6;
        const y = item.y + Math.sin(angle) * item.size * 0.6;
        const size = item.size * (0.3 + 0.15 * index);
        blob(g, x + 2, y + 3, size, size * 0.7, angle, "rgba(0,0,0,.15)");
        blob(g, x, y, size, size * 0.7, angle, index % 2 ? "#9a7a5a" : "#b08d66");
        blob(g, x - size * 0.3, y - size * 0.3, size * 0.4, size * 0.2, angle, "rgba(255,240,210,.35)");
      }
      continue;
    }
    if (item.kind === "bones") {
      // Выбеленный солнцем череп и пара костей
      g.save();
      g.translate(item.x, item.y);
      g.rotate(item.tone * 6);
      g.fillStyle = "rgba(0,0,0,.14)";
      g.fillRect(-9, 2, 20, 5);
      g.fillStyle = "#eee4cc";
      g.beginPath();
      g.ellipse(0, 0, 6, 5, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(-12, -1.5, 8, 3);
      g.fillRect(5, 3, 9, 2.5);
      g.fillStyle = "rgba(80,60,40,.6)";
      g.fillRect(-2.5, -1.5, 1.8, 1.8);
      g.fillRect(1, -1.5, 1.8, 1.8);
      g.restore();
      continue;
    }
    if (item.kind === "bush") {
      const color = map.theme.bush[Math.floor(item.tone * map.theme.bush.length)];
      g.fillStyle = "rgba(0,0,0,.14)";
      g.beginPath();
      g.ellipse(item.x + 3, item.y + 4, item.size, item.size * 0.7, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = color;
      for (const [ox, oy, scale] of [[-0.45, 0.1, 0.65], [0.45, 0.1, 0.65], [0, -0.2, 0.75]]) {
        g.beginPath();
        g.arc(item.x + ox * item.size, item.y + oy * item.size, item.size * scale, 0, Math.PI * 2);
        g.fill();
      }
    } else {
      const color = map.theme.flowers[Math.floor(item.tone * map.theme.flowers.length)];
      g.fillStyle = color;
      for (let index = 0; index < 5; index += 1) {
        const angle = index * 1.3 + item.tone * 6;
        g.beginPath();
        g.arc(item.x + Math.cos(angle) * item.size * 0.6, item.y + Math.sin(angle) * item.size * 0.6, 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

// Скалы каньона: тень, обрыв с южной стороны, плоская вершина со слоями породы и валунами.
const CANYON_COLORS = {
  shadow: "rgba(70,36,12,.32)", outline: "#3a2214", face: "#7c4528", top: "#b86f43", top2: "#c98552",
  strata: ["rgba(140,74,40,.35)", "rgba(232,170,110,.3)"], rim: "rgba(255,214,160,.55)",
  boulder: ["#a8633a", "#d29462"], boulderShadow: "rgba(80,40,16,.3)", scree: "rgba(150,92,52,.8)"
};

function drawCliffs(g, map) {
  if (!map.cliffs) return;
  const entries = map.cliffs.map((cliff) => ({ cliff, points: walkPath(cliff.path, 8) }));
  // Цвета скал из темы: рыжие каньоны пустыни по умолчанию, у зимы — серый камень в снегу.
  const look = map.theme.cliff || CANYON_COLORS;
  for (const { cliff, points } of entries) {
    const half = cliff.width * 0.46;
    const seed = cliff.seed || 5;
    const edge = (shift, extra = 0) => (point) => half + extra + wave(point.s, seed + shift) * 9;
    g.save();
    g.translate(10, 16);
    g.fillStyle = look.shadow;
    fillRibbon(g, points, edge(1, 6), edge(2, 6));
    g.restore();
  }
  for (const { cliff, points } of entries) {
    const half = cliff.width * 0.46;
    const seed = cliff.seed || 5;
    const edge = (shift, extra = 0) => (point) => half + extra + wave(point.s, seed + shift) * 9;
    g.save();
    g.translate(0, 14);
    g.fillStyle = look.outline;
    fillRibbon(g, points, edge(1, 3), edge(2, 3));
    g.fillStyle = look.face;
    fillRibbon(g, points, edge(1), edge(2));
    g.restore();
    g.fillStyle = look.outline;
    fillRibbon(g, points, edge(1, 3), edge(2, 3));
  }
  for (const { cliff, points } of entries) {
    const half = cliff.width * 0.46;
    const seed = cliff.seed || 5;
    const random = seededRandom(seed + 0.75);
    const edge = (shift, extra = 0) => (point) => half + extra + wave(point.s, seed + shift) * 9;
    g.fillStyle = look.top;
    fillRibbon(g, points, edge(1), edge(2));
    g.fillStyle = look.top2;
    fillRibbon(g, points, edge(1, -14), edge(2, -14));
    // Слои породы вдоль гряды
    g.lineCap = "round";
    for (const [offset, color] of [[0.55, look.strata[0]], [0.15, look.strata[1]], [-0.3, look.strata[0]], [-0.62, look.strata[1]]]) {
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.setLineDash([30 + random() * 40, 10 + random() * 20]);
      strokeAlong(g, points, (point) => offset * half + wave(point.s, seed + offset * 10) * 8);
    }
    g.setLineDash([]);
    // Светлая кромка с северной стороны (откуда свет)
    g.strokeStyle = look.rim;
    g.lineWidth = 4;
    strokeAlong(g, points, (point) => -edge(2, -3)(point));
    // Валуны и трещины на вершине
    for (const point of points) {
      if (random() > 0.07) continue;
      const across = (random() * 2 - 1) * half * 0.7;
      const size = 6 + random() * 12;
      const x = point.x + point.nx * across;
      const y = point.y + point.ny * across;
      blob(g, x + 3, y + 4, size, size * 0.7, random() * 3, look.boulderShadow);
      blob(g, x, y, size, size * 0.7, random() * 3, random() < 0.5 ? look.boulder[0] : look.boulder[1]);
      blob(g, x - size * 0.3, y - size * 0.3, size * 0.4, size * 0.22, 0, "rgba(255,230,190,.4)");
    }
    // Осыпь у подножия
    for (const point of points) {
      if (random() > 0.18) continue;
      const side = random() < 0.65 ? -1 : 1;
      const out = side * (edge(side < 0 ? 2 : 1)(point) + 6 + random() * 14) + (side > 0 ? 14 : 0);
      blob(g, point.x - point.nx * out, point.y - point.ny * out, 2 + random() * 4, 2 + random() * 3, random() * 3, look.scree);
    }
  }
}

function drawZones() {
  for (const zone of game.zones) {
    ctx.beginPath();
    ctx.arc(zone.x, zone.y, zone.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.07)";
    ctx.fill();
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -game.elapsed * 20;
    ctx.lineWidth = 5;
    ctx.strokeStyle = zone.color;
    ctx.stroke();
    ctx.setLineDash([]);
    // top — подпись у верхнего края круга (лагерь наёмника: в центре стоит он сам)
    // above — над кругом (обучение: в центре стоит ящик)
    toonText(zone.label, zone.x, zone.above ? zone.y - zone.r - 9 : zone.top ? zone.y - zone.r + 28 : zone.y + 7, 20, "#ffffff", 900);
  }
}

// Куда бот поехал по приказу игрока (js/orders.js): пунктирный кружок цвета бота и его имя.
// «За мной» точки не имеет. Видит только тот, кто приказал (и все у этого экрана).
const ORDER_ICONS = { hold: "⛨", attack: "⚔", scout: "👁" };
function drawOrderPoints() {
  for (const actor of game.actors) {
    const order = actor.botOrder;
    if (!actor.alive || !order || !ORDER_ICONS[order.kind] || !order.leader || order.leader.remote) continue;
    const { x, y } = order.point;
    ctx.beginPath();
    ctx.arc(x, y, 46, 0, Math.PI * 2);
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -game.elapsed * 14;
    ctx.lineWidth = 3;
    ctx.strokeStyle = actor.palette.color;
    ctx.stroke();
    ctx.setLineDash([]);
    toonText(ORDER_ICONS[order.kind] + " " + actor.name, x, y + 6, 15, "#ffffff", 800);
  }
}

function drawGround() {
  const map = game.map;
  // Счётчик кадров (?debug=perf): земля выключена — вместо картинки всей карты просто цвет
  if (perfOff("ground")) {
    ctx.fillStyle = map.theme.ground;
    ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
  } else if (map.groundScale && map.groundScale !== 1) ctx.drawImage(buildGround(), 0, 0, map.width, map.height);
  else ctx.drawImage(buildGround(), 0, 0);
  drawDebris();
  for (const effect of game.effects) {
    if (effect.type !== "scorch" || !onView(effect.x, effect.y, effect.size * 2)) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, effect.life / 4) * 0.55;
    ctx.translate(effect.x, effect.y);
    ctx.rotate(effect.rotation);
    ctx.fillStyle = "#0d0f0c";
    ctx.beginPath();
    ctx.ellipse(0, 0, effect.size, effect.size * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// --- Разрушаемые дома, деревья, ящики (js/breakables.js) ---
// Случайное, но одно и то же для одного места: трещины и обломки не прыгают от кадра к кадру.
function breakRandom(x, y, k) {
  const value = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

// Обломки на земле: у дома — груда камней и доски, у дерева — пень и листва, у ящика — щепки.
function drawDebris() {
  if (game.activeLayer === UNDER || !game.debris.length) return; // обломки — на поверхности
  const style = game.map.theme.style;
  for (const piece of game.debris) {
    const { x, y, w, h } = piece;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rand = (k) => breakRandom(x, y, k);
    ctx.save();
    if (piece.kind === "house") {
      ctx.fillStyle = "rgba(20,16,12,.35)";
      ctx.beginPath();
      ctx.ellipse(cx + 4, cy + 6, w * 0.52, h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const stones = style === "desert" ? ["#c9a777", "#a98a5f"] : style === "winter" ? ["#8a6a4c", "#6e5139"] : ["#a08f7c", "#7d6e5f"];
      const count = Math.round(Math.min(26, w * h / 700));
      for (let index = 0; index < count; index += 1) {
        const px = x + w * (0.1 + rand(index) * 0.8);
        const py = y + h * (0.1 + rand(index + 50) * 0.8);
        toonCircle(px, py, 5 + rand(index + 100) * 9, stones[index % 2], 2);
      }
      for (let index = 0; index < 4; index += 1) {
        ctx.save();
        ctx.translate(x + w * (0.2 + rand(index + 200) * 0.6), y + h * (0.2 + rand(index + 300) * 0.6));
        ctx.rotate(rand(index + 400) * Math.PI);
        toonRect(-w * 0.18, -3, w * 0.36, 6, 2, "#7a5432", 2);
        ctx.restore();
      }
    } else if (piece.kind === "tree" || piece.kind === "palm") {
      const leaf = style === "winter" ? "rgba(44,90,67,.7)" : style === "desert" ? "rgba(120,150,70,.7)" : "rgba(70,140,70,.7)";
      ctx.fillStyle = leaf;
      for (let index = 0; index < 12; index += 1) {
        const angle = rand(index) * Math.PI * 2;
        const distance = w * (0.15 + rand(index + 20) * 0.6);
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance, 4, 2.5, angle, 0, Math.PI * 2);
        ctx.fill();
      }
      toonCircle(cx, cy, Math.max(5, w * 0.16), "#6b4a2c", 2);
      ctx.strokeStyle = "rgba(240,210,160,.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, w * 0.08), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      for (let index = 0; index < 5; index += 1) {
        ctx.save();
        ctx.translate(x + w * (0.1 + rand(index) * 0.8), y + h * (0.1 + rand(index + 10) * 0.8));
        ctx.rotate(rand(index + 20) * Math.PI);
        toonRect(-w * 0.2, -2.5, w * 0.4, 5, 1.5, "#b98a50", 1.5);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

// Побитый разрушаемый: дом и ящик темнеют и трескаются, крона дерева обугливается.
function drawWear(obstacle) {
  if (!obstacle.breakable || obstacle.health >= obstacle.maxHealth) return;
  const wear = 1 - obstacle.health / obstacle.maxHealth;
  const { x, y, w, h } = obstacle;
  ctx.save();
  if (obstacle.kind === "tree" || obstacle.kind === "palm") {
    ctx.globalAlpha = wear * 0.5;
    ctx.fillStyle = "#1d150c";
    for (let index = 0; index < 3; index += 1) {
      ctx.beginPath();
      ctx.arc(x + w * (0.25 + breakRandom(x, y, index) * 0.5), y + h * (0.25 + breakRandom(x, y, index + 9) * 0.5), w * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = "rgba(25,15,8," + (wear * 0.35).toFixed(3) + ")";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(20,10,6,.8)";
    ctx.lineWidth = 2;
    const cracks = Math.ceil(wear * 4);
    for (let index = 0; index < cracks; index += 1) {
      let px = x + w * breakRandom(x, y, index);
      let py = y + h * breakRandom(x, y, index + 30);
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let step = 0; step < 3; step += 1) {
        px += (breakRandom(x, y, index * 7 + step) - 0.5) * w * 0.4;
        py += (breakRandom(x, y, index * 7 + step + 60) - 0.5) * h * 0.4;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Попали — вздрагивает 0.2 с; потом износ поверх
// lift, alpha — вид с объёмом (js/render-volume.js): трещины — на поднятом верхе, у побледневшего их не видно
function drawBreakable(obstacle, draw, lift = 0, alpha = 1) {
  const shaking = obstacle.hitAt !== undefined && game.elapsed - obstacle.hitAt < 0.2;
  if (shaking) {
    ctx.save();
    ctx.translate(Math.sin(game.elapsed * 90) * 2, Math.cos(game.elapsed * 70) * 1.5);
  }
  draw(obstacle);
  if (lift) ctx.translate(0, -lift);
  if (alpha === 1) drawWear(obstacle);
  if (lift) ctx.translate(0, lift);
  if (shaking) ctx.restore();
}

// Баррикада из брёвен (UPDATE.md, U2): брёвна поперёк прохода, торцы с кольцами, верёвки и колья по краям
function drawBarricade(obstacle) {
  const { x, y, w, h } = obstacle;
  const long = w >= h;
  const span = long ? w : h;
  const thick = long ? h : w;
  const logs = Math.max(2, Math.round(thick / 16));
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 4, y + 6, w, h);
  for (let index = 0; index < logs; index += 1) {
    const offset = thick * index / logs;
    const size = thick / logs;
    const bx = long ? x : x + offset;
    const by = long ? y + offset : y;
    toonRect(bx, by, long ? span : size, long ? size : span, size / 2, index % 2 ? "#8a5a2e" : "#9c6a38", 2);
    // Торец бревна с кольцами
    const ex = long ? x + span - size / 2 : bx + size / 2;
    const ey = long ? by + size / 2 : y + span - size / 2;
    toonCircle(ex, ey, size * 0.42, "#d8b27a", 1.5);
    ctx.strokeStyle = "rgba(120,80,40,.7)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Верёвки поперёк брёвен
  ctx.strokeStyle = "#d9c28a";
  ctx.lineWidth = 2.5;
  for (const t of [0.22, 0.7]) {
    ctx.beginPath();
    if (long) {
      ctx.moveTo(x + w * t, y - 1);
      ctx.lineTo(x + w * t + 4, y + h + 1);
    } else {
      ctx.moveTo(x - 1, y + h * t);
      ctx.lineTo(x + w + 1, y + h * t + 4);
    }
    ctx.stroke();
  }
}

// Огонь для красоты (UPDATE.md, U2): языки пламени дрожат, искры и дым поднимаются (без урона)
// Поезд (UPDATE.md, P1): тепловоз впереди (на юг), за ним цистерны, крытые вагоны и полувагоны с рудой.
// У гостя голова поезда между снимками едет сама (front + speed · время)
const TRAIN_CARS = ["tank", "box", "ore", "box", "tank", "ore", "box", "ore"];
function drawTrains() {
  for (const train of game.trains) {
    const front = train.front + train.speed * Math.max(0, game.elapsed - train.at);
    const width = 56;
    const x = train.x - width / 2;
    for (let index = 0; index < train.cars; index += 1) {
      const top = front - (index + 1) * train.carLength + 4;
      const length = train.carLength - 8;
      if (top > game.map.height + 20 || top + length < -20) continue;
      ctx.fillStyle = "rgba(0,0,0,.3)";
      ctx.fillRect(x + 5, top + 7, width, length);
      // Сцепка с соседним вагоном
      ctx.fillStyle = "#3a3f4b";
      ctx.fillRect(train.x - 3, top - 8, 6, 9);
      if (index === 0) {
        // Тепловоз: тёмно-зелёный, жёлтая полоса, кабина спереди, фара
        toonRect(x, top, width, length, 10, "#3f6b4f", 3);
        ctx.fillStyle = "#ffd15f";
        ctx.fillRect(x + 4, top + length * 0.55, width - 8, 7);
        toonRect(x + 8, top + length - 30, width - 16, 22, 5, "#2c4c38", 2.5);
        ctx.fillStyle = "#a9d8ff";
        ctx.fillRect(x + 12, top + length - 26, width - 24, 8);
        for (const vent of [0.18, 0.32]) {
          ctx.fillStyle = "rgba(0,0,0,.35)";
          ctx.fillRect(x + 12, top + length * vent, width - 24, 5);
        }
        const glow = ctx.createRadialGradient(train.x, top + length + 10, 2, train.x, top + length + 10, 60);
        glow.addColorStop(0, "rgba(255,240,180,.55)");
        glow.addColorStop(1, "rgba(255,240,180,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(train.x - 60, top + length - 50, 120, 120);
        toonCircle(train.x, top + length - 3, 5, "#fff6c8", 2);
        continue;
      }
      const kind = TRAIN_CARS[(index - 1) % TRAIN_CARS.length];
      if (kind === "tank") {
        // Цистерна: серый цилиндр с люком и красной полосой «огнеопасно»
        toonRect(x + 4, top, width - 8, length, (width - 8) / 2, "#9aa3ad", 3);
        ctx.fillStyle = "rgba(255,255,255,.3)";
        ctx.fillRect(x + 12, top + 10, 6, length - 20);
        ctx.fillStyle = "#c8402f";
        ctx.fillRect(x + 4, top + length / 2 - 4, width - 8, 8);
        toonCircle(train.x, top + length * 0.3, 7, "#6c7580", 2);
      } else if (kind === "ore") {
        // Полувагон с рудой: борта и горка камней
        toonRect(x, top, width, length, 5, "#7a5236", 3);
        ctx.fillStyle = "#5b3d28";
        ctx.fillRect(x + 6, top + 6, width - 12, length - 12);
        for (let stone = 0; stone < 9; stone += 1) {
          const sx = x + 12 + ((stone * 17) % (width - 24));
          const sy = top + 12 + ((stone * 29) % (length - 24));
          toonCircle(sx, sy, 6 + (stone % 3), stone % 2 ? "#b87a4b" : "#9a6a45", 1.5);
        }
      } else {
        // Крытый вагон: коричневый, крыша с рёбрами, раздвижная дверь
        toonRect(x, top, width, length, 6, "#9c5a3a", 3);
        ctx.strokeStyle = "rgba(60,30,18,.5)";
        ctx.lineWidth = 2;
        for (let rib = 12; rib < length - 6; rib += 14) {
          ctx.beginPath();
          ctx.moveTo(x + 4, top + rib);
          ctx.lineTo(x + width - 4, top + rib);
          ctx.stroke();
        }
      }
    }
    // Пыль из-под колёс — за тепловозом по обе стороны
    for (let puff = 0; puff < 6; puff += 1) {
      const t = (game.elapsed * 3 + puff / 6) % 1;
      const py = front - 30 - t * train.cars * train.carLength * 0.5;
      ctx.fillStyle = "rgba(214,180,130," + (0.35 * (1 - t)).toFixed(2) + ")";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(train.x + side * (width / 2 + 8 + t * 20), py, 8 + t * 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawFires() {
  const time = game.elapsed;
  for (const fire of game.fires) {
    if (!onView(fire.x, fire.y, fire.r * 3)) continue;
    const { x, r } = fire;
    const y = fire.y - fireLift(fire);
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.2);
    glow.addColorStop(0, "rgba(255,160,60,.45)");
    glow.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    for (let index = 0; index < 7; index += 1) {
      const seed = index * 1.7 + x * 0.01;
      const fx = x + Math.sin(seed * 3.1) * r * 0.65;
      const fy = y + Math.cos(seed * 2.3) * r * 0.45;
      const height = r * (1 + 0.4 * Math.sin(time * 9 + seed * 5));
      const width = r * 0.34;
      // Округлые языки (js/toon.js): большой рыжий, внутри — светлый
      toonFlame(ctx, fx, fy, width * 2.5, height, time * 0.8 + seed, index % 2 ? "#ff8a3d" : "#ff5d3c");
      if (index % 2) toonFlame(ctx, fx, fy, width * 1.3, height * 0.6, time * 0.8 + seed + 1, "#ffd15f");
    }
    // Дым и искры уходят вверх по кругу времени
    for (let index = 0; index < 5; index += 1) {
      const phase = (time * 0.6 + index / 5) % 1;
      const sx = x + Math.sin(index * 2.4 + time) * r * 0.5;
      const sy = y - r * 0.6 - phase * r * 2.6;
      ctx.fillStyle = "rgba(60,56,52," + (0.35 * (1 - phase)).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(sx, sy, r * (0.25 + phase * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,200,90," + (0.9 * (1 - phase)).toFixed(2) + ")";
      ctx.fillRect(sx + Math.cos(index * 5 + time * 3) * r * 0.4, y - phase * r * 2, 2, 2);
    }
    ctx.restore();
  }
}

// Бочка с топливом (UPDATE.md, U1): красная бочка сверху — обод, крышка с пробкой, жёлтый знак огня.
// Побитая — с вмятиной и каплями топлива; мерцает, чтобы её замечали
function drawFuelBarrel(obstacle) {
  const cx = obstacle.x + obstacle.w / 2;
  const cy = obstacle.y + obstacle.h / 2;
  const r = obstacle.w / 2;
  ctx.fillStyle = "rgba(0,0,0,.32)";
  ctx.beginPath();
  ctx.ellipse(cx + 3, cy + 5, r, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  toonCircle(cx, cy, r, "#c8402f", 3);
  ctx.strokeStyle = "#8a2a20";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
  ctx.stroke();
  // Знак огня — жёлтый треугольник
  ctx.fillStyle = "#ffd15f";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.42);
  ctx.lineTo(cx + r * 0.4, cy + r * 0.3);
  ctx.lineTo(cx - r * 0.4, cy + r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#8a2a20";
  ctx.fillRect(cx - 1.5, cy - r * 0.18, 3, r * 0.28);
  toonCircle(cx + r * 0.42, cy - r * 0.42, 3, "#3a3f4b", 1.5);
  if (obstacle.health < 2) {
    ctx.fillStyle = "rgba(40,24,10,.55)";
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy + r * 0.2, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,170,60,.8)";
    ctx.beginPath();
    ctx.arc(cx - r * 0.55, cy + r * 0.85 + (game.elapsed * 30) % 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Мерцающий блик — бочку видно издалека
  const glow = 0.25 + 0.2 * Math.sin(game.elapsed * 4 + cx);
  ctx.fillStyle = "rgba(255,220,160," + glow.toFixed(2) + ")";
  ctx.beginPath();
  ctx.arc(cx - r * 0.35, cy - r * 0.4, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

// Снежный вал (уровень «Снежки»): сугроб-стенка — бугристый белый бортик с голубой тенью и снежками сверху
function drawSnowWall(obstacle) {
  const { x, y, w, h } = obstacle;
  const horizontal = w >= h;
  const length = horizontal ? w : h;
  const lumps = Math.max(2, Math.round(length / 18));
  ctx.fillStyle = "rgba(20,30,60,.28)";
  ctx.beginPath();
  ctx.ellipse(x + w / 2 + 3, y + h / 2 + 5, w / 2 + 5, h / 2 + 5, 0, 0, Math.PI * 2);
  ctx.fill();
  toonRect(x - 2, y - 2, w + 4, h + 4, Math.min(w, h) / 2, "#dcebf7", 3);
  // Бугры по длине вала
  for (let index = 0; index < lumps; index += 1) {
    const t = (index + 0.5) / lumps;
    const cx = horizontal ? x + w * t : x + w / 2;
    const cy = horizontal ? y + h / 2 : y + h * t;
    const r = Math.min(w, h) * (0.5 + ((index * 37) % 10) / 40);
    ctx.fillStyle = "#b9d3ea";
    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4faff";
    ctx.beginPath();
    ctx.arc(cx - 1, cy - 1.5, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
  }
  // Голубая тень снизу и пара снежков на гребне
  ctx.fillStyle = "rgba(120,170,220,.35)";
  if (horizontal) ctx.fillRect(x + 4, y + h - 5, w - 8, 3);
  else ctx.fillRect(x + w - 5, y + 4, 3, h - 8);
  toonCircle(horizontal ? x + w * 0.3 : x + w / 2, horizontal ? y + h / 2 - 2 : y + h * 0.3, 3.5, "#ffffff", 1.5);
  toonCircle(horizontal ? x + w * 0.38 : x + w / 2 + 3, horizontal ? y + h / 2 + 2 : y + h * 0.38, 3.5, "#ffffff", 1.5);
}

// Ель в снегу сверху: звезда из ярусов хвои, на кончиках снег.
function drawFir(obstacle) {
  const cx = obstacle.x + obstacle.w / 2;
  const cy = obstacle.y + obstacle.h / 2;
  const r = obstacle.w * 0.85;
  const tone = obstacle.tone || 0;
  const base = tone < 0.5 ? "#2c5a43" : "#2f6650";
  ctx.fillStyle = "rgba(60,90,130,.25)";
  ctx.beginPath();
  ctx.ellipse(cx + 7, cy + 10, r, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  const star = (radius, points, turn, fill, outline) => {
    ctx.beginPath();
    for (let index = 0; index < points * 2; index += 1) {
      const angle = turn + index * Math.PI / points;
      const length = index % 2 ? radius * 0.55 : radius;
      ctx.lineTo(cx + Math.cos(angle) * length, cy + Math.sin(angle) * length);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
    }
  };
  star(r, 8, tone * 2, base, true);
  star(r * 0.86, 8, tone * 2, "#f2f7fc");
  star(r * 0.72, 7, tone * 2 + 0.3, base);
  star(r * 0.55, 7, tone * 2 + 0.3, "#e6eef7");
  star(r * 0.42, 6, tone * 2 + 0.6, "#3a7a5c");
  toonCircle(cx, cy, r * 0.16, "#ffffff", 2);
  if (festive()) decorateFir(cx, cy, r, tone);
}

function drawTree(obstacle) {
  if (game.map.theme.style === "winter") {
    drawFir(obstacle);
    return;
  }
  const cx = obstacle.x + obstacle.w / 2;
  const cy = obstacle.y + obstacle.h / 2;
  const r = obstacle.w * 0.78;
  const tone = obstacle.tone || 0;
  const base = tone < 0.33 ? "#2f7d3f" : tone < 0.66 ? "#3b8f45" : "#2b6e45";
  const light = tone < 0.33 ? "#58b05a" : tone < 0.66 ? "#69c063" : "#4f9e63";
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.ellipse(cx + 6, cy + 9, r, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  toonCircle(cx, cy, r, base, 3);
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(cx - r * 0.25, cy - r * 0.28, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.22)";
  ctx.beginPath();
  ctx.arc(cx - r * 0.38, cy - r * 0.42, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

// Кактус сверху: колонна с рёбрами и две «руки», на макушке цветок.
function drawCactus(obstacle) {
  const cx = obstacle.x + obstacle.w / 2;
  const cy = obstacle.y + obstacle.h / 2;
  const r = obstacle.w * 0.5;
  const tone = obstacle.tone || 0;
  const base = tone < 0.5 ? "#4f8a4a" : "#5d9a52";
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.beginPath();
  ctx.ellipse(cx + 5, cy + 8, r * 1.4, r, 0, 0, Math.PI * 2);
  ctx.fill();
  const arm = tone * Math.PI * 2;
  for (const side of [-1, 1]) {
    const ax = cx + Math.cos(arm) * side * r * 1.05;
    const ay = cy + Math.sin(arm) * side * r * 1.05;
    toonCircle(ax, ay, r * 0.55, base, 2.5);
  }
  toonCircle(cx, cy, r, base, 3);
  ctx.strokeStyle = "rgba(30,70,34,.55)";
  ctx.lineWidth = 1.5;
  for (let index = 0; index < 6; index += 1) {
    const angle = index * Math.PI / 3 + tone;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r * 0.25, cy + Math.sin(angle) * r * 0.25);
    ctx.lineTo(cx + Math.cos(angle) * r * 0.85, cy + Math.sin(angle) * r * 0.85);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,.25)";
  ctx.beginPath();
  ctx.arc(cx - r * 0.3, cy - r * 0.35, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  if (tone > 0.6) toonCircle(cx, cy, 3.5, tone > 0.8 ? "#ff8fb1" : "#ffd15f", 1.5);
}

// Пальма: веер длинных листьев над стволом (рисуется поверх танков, как крона дерева).
function drawPalm(obstacle) {
  const cx = obstacle.x + obstacle.w / 2;
  const cy = obstacle.y + obstacle.h / 2;
  const r = obstacle.w * 1.25;
  const tone = obstacle.tone || 0;
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.beginPath();
  ctx.ellipse(cx + 8, cy + 12, r * 0.9, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let index = 0; index < 7; index += 1) {
    const angle = index / 7 * Math.PI * 2 + tone * 3;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.28, r, 0);
    ctx.quadraticCurveTo(r * 0.5, r * 0.2, 0, 0);
    ctx.fillStyle = index % 2 ? "#3f8f45" : "#4fa34f";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    ctx.strokeStyle = "rgba(200,240,150,.5)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(r * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  }
  toonCircle(cx, cy, 6, "#8a6a3a", 2.5);
  for (const [ox, oy] of [[4, -3], [-3, 4]]) toonCircle(cx + ox, cy + oy, 3, "#6b4a22", 1.5);
}

function drawRock(obstacle) {
  const { x, y, w, h } = obstacle;
  // Тень той же скруглённой формы, что и камень
  ctx.fillStyle = "rgba(0,0,0,.3)";
  toonPath(x + 5, y + 7, w, h, Math.min(w, h) * 0.38);
  ctx.fill();
  toonRect(x, y, w, h, Math.min(w, h) * 0.38, game.map.theme.rock || "#8d9298");
  ctx.save();
  toonPath(x, y, w, h, Math.min(w, h) * 0.38);
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.28)";
  ctx.beginPath();
  ctx.ellipse(x + w * 0.35, y + h * 0.25, w * 0.32, h * 0.18, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.16)";
  ctx.fillRect(x, y + h * 0.72, w, h * 0.28);
  if (game.map.theme.style === "winter") {
    // Снеговая шапка
    ctx.fillStyle = "#f6f9fd";
    ctx.beginPath();
    ctx.ellipse(x + w * 0.45, y + h * 0.3, w * 0.42, h * 0.3, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Ларёк с фейерверками (UPDATE.md, Y1): деревянный прилавок под полосатым навесом, из ящика торчат ракеты с
// цветными колпачками; колпачки мерцают, чтобы ларёк замечали. Побитый — навес порван, одна ракета упала
function drawFireworkStall(obstacle) {
  const { x, y, w, h } = obstacle;
  const hurt = obstacle.health < 2;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 4, y + 6, w, h);
  toonRect(x, y + h * 0.35, w, h * 0.65, 4, "#a86a3a", 2.5);
  // Ракеты в ящике
  const colors = ["#ff5a4f", "#5fd3ff", "#ffd15f", "#8cff7a"];
  for (let index = 0; index < 4; index += 1) {
    if (hurt && index === 2) continue;
    const rx = x + 8 + index * (w - 16) / 3;
    ctx.fillStyle = "#e8e2d4";
    ctx.fillRect(rx - 2, y + h * 0.25, 4, h * 0.45);
    const blink = 0.6 + 0.4 * Math.sin(game.elapsed * 5 + index * 1.7);
    ctx.globalAlpha = blink;
    toonCircle(rx, y + h * 0.22, 4, colors[index], 1.5);
    ctx.globalAlpha = 1;
  }
  // Полосатый навес
  const stripes = 5;
  for (let index = 0; index < stripes; index += 1) {
    ctx.fillStyle = index % 2 ? "#ffffff" : "#e0453a";
    ctx.fillRect(x + index * w / stripes, y, w / stripes, h * 0.2);
  }
  ctx.strokeStyle = "#5b2a20";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h * 0.2);
  if (hurt) {
    ctx.fillStyle = "rgba(40,24,10,.55)";
    ctx.fillRect(x + w * 0.55, y, w * 0.2, h * 0.2);
  }
}

// Карусель (UPDATE.md, Y3): квадратный помост, на нём круглый настил с досками, кружащиеся лошадки
// (они и ловят снаряды — world.js, carouselHit), полосатый столб в середине и лампочки по краю настила
const CAROUSEL_HORSES = ["#f4efe6", "#e0a85a", "#69a8e0"];
function drawCarousel(obstacle) {
  const { x, y, w, h, cx, cy } = obstacle;
  const seats = carouselSeats(obstacle);
  const turn = seats[0].angle;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 4, y + 6, w, h);
  toonRect(x, y, w, h, 18, "#7a5232", 3);
  const deck = w / 2 - 6;
  toonCircle(cx, cy, deck, "#c08a52", 3);
  // Доски настила кружатся вместе с лошадками
  ctx.strokeStyle = "rgba(90,52,24,.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let index = 0; index < 12; index += 1) {
    const angle = turn + index * Math.PI / 6;
    ctx.moveTo(cx + Math.cos(angle) * (CAROUSEL.pole + 4), cy + Math.sin(angle) * (CAROUSEL.pole + 4));
    ctx.lineTo(cx + Math.cos(angle) * (deck - 3), cy + Math.sin(angle) * (deck - 3));
  }
  ctx.stroke();
  // Лошадки: туловище поперёк радиуса (по ходу вращения), голова впереди, золотой шест
  seats.forEach((seat, index) => {
    ctx.save();
    ctx.translate(seat.x, seat.y);
    ctx.rotate(seat.angle + Math.PI / 2);
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(2, 3, CAROUSEL.seat, CAROUSEL.seat * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = CAROUSEL_HORSES[index % CAROUSEL_HORSES.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, CAROUSEL.seat, CAROUSEL.seat * 0.55, 0, 0, Math.PI * 2);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    toonCircle(CAROUSEL.seat - 1, -3, 5.5, body, 2);
    ctx.fillStyle = "#c8423a";
    ctx.fillRect(-4, -CAROUSEL.seat * 0.55, 8, CAROUSEL.seat * 1.1);
    toonCircle(0, 0, 2.6, "#ffd15f", 1.5);
    ctx.restore();
  });
  // Столб с полосатой маковкой
  toonCircle(cx, cy, CAROUSEL.pole, "#ffffff", 3);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, CAROUSEL.pole - 1.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#e0453a";
  for (let index = 0; index < 4; index += 1) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, CAROUSEL.pole, turn + index * Math.PI / 2, turn + index * Math.PI / 2 + Math.PI / 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  toonCircle(cx, cy, 3.5, "#ffd15f", 1.5);
  for (let index = 0; index < 16; index += 1) {
    const angle = turn + index * Math.PI / 8;
    bulb(cx + Math.cos(angle) * (deck - 2), cy + Math.sin(angle) * (deck - 2), index, 0.6);
  }
}

// Штабель брёвен (UPDATE.md, L2): два ряда брёвен поперёк направления, куда они покатятся, кол-упор с той
// стороны и красная тряпка на нём — «стреляй сюда». Побитый — кол накренился
function drawLogPile(obstacle) {
  const { x, y, w, h } = obstacle;
  const { dx = 0, dy = 0 } = obstacle.roll || {};
  const across = dx !== 0; // катятся по x → брёвна лежат вдоль y
  const size = (across ? w : h) / 3;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 4, y + 6, w, h);
  const log = (offset, inset) => across
    ? drawLog({ x: x + offset, y: y + inset, w: size, h: h - inset * 2 })
    : drawLog({ x: x + inset, y: y + offset, w: w - inset * 2, h: size });
  for (let index = 0; index < 3; index += 1) log(size * index, 0);
  for (let index = 0; index < 2; index += 1) log(size * (index + 0.5), 5);
  // Кол-упор и тряпка — на стороне, куда покатится штабель
  const tilt = obstacle.health < 2 ? 0.35 : 0;
  const px = x + w / 2 + dx * (w / 2 + 4);
  const py = y + h / 2 + dy * (h / 2 + 4);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(tilt * (dx || dy || 1));
  toonRect(-4, -4, 8, 8, 2, "#5b3a1e", 2);
  ctx.fillStyle = "#e0453a";
  ctx.beginPath();
  ctx.moveTo(2, -2);
  ctx.lineTo(13, -6 + Math.sin(game.elapsed * 6) * 2);
  ctx.lineTo(11, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Поваленное дерево «Обоза» (UPDATE.md, B1): до падения у дороги стоит старая ель (вид сверху — звезда кроны,
// поверх танков); враг её валит — за FELL.fall с ускорением ложится поперёк дороги (проекция кроны вытягивается
// от комля); лёжа — под танками: комель с корнями, ствол и ярусы лап к макушке. Попадание — вздрагивает и белеет
const FELL_GREEN = ["#2f6650", "#3a7a5c", "#58a66a"];
function fellState(spec) {
  const tree = game.fellTrees.find((candidate) => candidate.id === spec.id);
  if (!tree) return { stage: "stand", stretch: 0 };
  if (tree.health <= 0) return { stage: "gone" };
  const progress = Math.min(1, (game.elapsed - tree.at) / FELL.fall);
  if (progress >= 1) return { stage: "lying", stretch: 1, tree };
  return { stage: "falling", stretch: Math.sin(progress * progress * Math.PI / 2), tree };
}
function drawStandingFir(x, y, r, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 11, r, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  const star = (radius, points, turn, fill, outline) => {
    ctx.beginPath();
    for (let index = 0; index < points * 2; index += 1) {
      const angle = turn + index * Math.PI / points;
      const length = index % 2 ? radius * 0.6 : radius;
      ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
    }
  };
  star(r, 9, 0.2, FELL_GREEN[0], true);
  star(r * 0.74, 8, 0.5, FELL_GREEN[1]);
  star(r * 0.5, 7, 0.8, FELL_GREEN[2]);
  toonCircle(x, y, r * 0.12, "#6b4a2e", 2);
  ctx.restore();
}
function drawLyingFir(spec, stretch, tree) {
  const length = spec.length;
  const flash = tree && game.elapsed - tree.hitAt < 0.12;
  const shake = tree && game.elapsed - tree.hitAt < 0.2 ? Math.sin(game.elapsed * 90) * 2.5 : 0;
  const tiers = (offsetX, offsetY, shadow) => {
    ctx.save();
    ctx.translate(spec.x + offsetX, spec.y + offsetY + shake);
    ctx.rotate(spec.angle);
    ctx.scale(Math.max(0.02, stretch), 1);
    const fill = (color) => (shadow ? "rgba(0,0,0,.28)" : flash ? "#f4f8f2" : color);
    const outline = () => {
      if (shadow) return;
      ctx.lineWidth = 3 / Math.max(0.35, stretch);
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
    };
    // Ствол от комля к середине и корни
    ctx.beginPath();
    ctx.rect(0, -9, length * 0.5, 18);
    ctx.fillStyle = fill("#7a5230");
    ctx.fill();
    outline();
    for (let index = 4; index >= 0; index -= 1) {
      const from = length * (0.26 + index * 0.14);
      const apex = from + length * 0.23;
      const half = 50 - index * 7;
      ctx.beginPath();
      ctx.moveTo(from, -half);
      ctx.lineTo(apex, 0);
      ctx.lineTo(from, half);
      ctx.quadraticCurveTo(from - 10, 0, from, -half);
      ctx.closePath();
      ctx.fillStyle = fill(FELL_GREEN[index % 2]);
      ctx.fill();
      outline();
      if (!shadow && !flash) {
        ctx.beginPath();
        ctx.moveTo(from + 4, -half * 0.55);
        ctx.lineTo(apex - 8, -2);
        ctx.lineTo(from + 8, -half * 0.2);
        ctx.closePath();
        ctx.fillStyle = FELL_GREEN[2];
        ctx.fill();
      }
    }
    ctx.restore();
  };
  tiers(7, 10, true);
  tiers(0, 0, false);
  // Комель с корнями — не вытягивается
  if (!flash) {
    ctx.save();
    ctx.translate(spec.x, spec.y + shake);
    ctx.rotate(spec.angle);
    ctx.strokeStyle = "#5a3a22";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    for (const turn of [-2.4, -1.9, 1.9, 2.4, Math.PI]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(turn) * 26, Math.sin(turn) * 26);
      ctx.stroke();
    }
    ctx.restore();
  }
  toonCircle(spec.x, spec.y + shake, 15, flash ? "#f4f8f2" : "#e2b878", 2.5);
  ctx.strokeStyle = "rgba(120,72,30,.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(spec.x, spec.y + shake, 7, 0, Math.PI * 2);
  ctx.stroke();
}
// Жители Сосновки (B2): человечки сверху — голова в платке или шапке, плечи, руки. Ремонтники бегут от дверей к
// грузовику (VILLAGER_WALK с), латают его (руки с молотком ходят, искры — от хоста) и уходят обратно; машущие
// выходят на шаг из двери и машут отряду обеими руками. game.villagers — снимок vl у гостя
const VILLAGER_WALK = 1.6; // = VILLAGER_WALK в campaign.js
const VILLAGER_LOOKS = [["#d9503f", "#f2d16b"], ["#3f7fd9", "#c9b79a"], ["#8a5ac4", "#e0453a"], ["#4f9e63", "#f2f4f6"], ["#e08a3d", "#6b4a2e"]];
function drawVillager(x, y, facing, look, pose, time) {
  const [shirt, hat] = VILLAGER_LOOKS[look % VILLAGER_LOOKS.length];
  const bob = pose === "walk" ? Math.sin(time * 16) * 1.5 : 0;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(1.7, 1.7);
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.beginPath();
  ctx.ellipse(3, 5, 10, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(facing);
  // Руки: машут над головой, стучат молотком перед собой или ходят в такт шагам
  const swing = pose === "wave" ? Math.sin(time * 9) * 0.7 : pose === "mend" ? Math.abs(Math.sin(time * 11)) * 0.9 : Math.sin(time * 16) * 0.4;
  for (const side of [-1, 1]) {
    const reach = pose === "wave" ? 15 : 12;
    const angle = pose === "wave" ? side * (1.1 + swing * side) : pose === "mend" ? side * (0.5 - (side > 0 ? swing : 0)) : side * Math.PI / 2 + swing * side;
    const hx = Math.cos(angle) * reach + (pose === "wave" ? 0 : 3);
    const hy = Math.sin(angle) * reach;
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, side * 6);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    toonCircle(hx, hy, 2.6, "#f1c7a0", 1.5);
    if (pose === "mend" && side > 0) {
      ctx.fillStyle = "#5b5f66";
      ctx.fillRect(hx, hy - 2, 7, 4);
    }
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = shirt;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  toonCircle(0, 0, 5.5, "#f1c7a0", 2);
  ctx.fillStyle = hat;
  ctx.beginPath();
  ctx.arc(-1, 0, 5.5, Math.PI * 0.5, Math.PI * 1.5);
  ctx.fill();
  ctx.restore();
}
function drawVillagers() {
  const time = game.elapsed;
  for (const group of game.villagers) {
    const age = time - group.at;
    if (age < 0 || age > group.time + 3) continue;
    group.menders.forEach((door, index) => {
      const spot = { x: group.x + (index ? 44 : -44), y: group.y + (index ? 26 : -26) };
      const back = group.time - VILLAGER_WALK;
      if (age > group.time) return;
      const out = Math.min(1, age / VILLAGER_WALK);
      const home = age > back ? Math.min(1, (age - back) / VILLAGER_WALK) : 0;
      const t = home > 0 ? 1 - home : out;
      const x = door.x + (spot.x - door.x) * t;
      const y = door.y + (spot.y - door.y) * t;
      const walking = out < 1 || home > 0;
      const facing = walking ? Math.atan2((spot.y - door.y) * (home > 0 ? -1 : 1), (spot.x - door.x) * (home > 0 ? -1 : 1)) : Math.atan2(group.y - y, group.x - x);
      drawVillager(x, y, facing, index * 2, walking ? "walk" : "mend", time + index);
    });
    group.wavers.forEach((door, index) => {
      const life = group.time + 2;
      if (age > life) return;
      const t = Math.min(1, age / 0.8, (life - age) / 0.8);
      const x = door.x;
      const y = door.y + 34 * t;
      drawVillager(x, y, Math.atan2(group.y - y, group.x - x), index + 1, t < 1 ? "walk" : "wave", time + index * 0.7);
    });
  }
}

// layer "ground" — лежащее дерево (под танками); "canopy" — стоящее и падающее (поверх танков)
function drawFells(camera, layer) {
  for (const spec of game.map.fells) {
    if (spec.x + spec.length + 80 < camera.x || spec.x - spec.length - 80 > camera.x + camera.width) continue;
    if (spec.y + spec.length + 80 < camera.y || spec.y - spec.length - 80 > camera.y + camera.height) continue;
    const state = fellState(spec);
    if (state.stage === "gone") continue;
    if (layer === "ground" && state.stage === "lying") drawLyingFir(spec, 1, state.tree);
    if (layer !== "canopy") continue;
    if (state.stage === "stand") drawStandingFir(spec.x, spec.y, 54, 1);
    else if (state.stage === "falling") {
      drawLyingFir(spec, state.stretch, state.tree);
      drawStandingFir(spec.x, spec.y, 54 * (1 - state.stretch * 0.6), 1 - state.stretch * 2);
    }
  }
}

// «Рудник Глубокий» (UPDATE.md, раздел 22). Вагонетка (G2): ржавый короб с рудой на четырёх колёсах; стоит —
// препятствие cart, катится — по времени от толчка (cartDistance), сошла — лежит на боку, руда рассыпана
function drawCartBody(x, y, angle, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + tilt * 0.7);
  const w = CART.w;
  const h = CART.h;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(-w / 2 + 5, -h / 2 + 7, w, h);
  for (const [wx, wy] of [[-w * 0.3, -h / 2], [w * 0.3, -h / 2], [-w * 0.3, h / 2], [w * 0.3, h / 2]]) toonCircle(wx, wy, 6, "#3a3d42", 2);
  toonRect(-w / 2, -h / 2, w, h, 5, tilt ? "#6e4a32" : "#8a5a3a", 3);
  ctx.strokeStyle = "rgba(40,20,10,.5)";
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10);
  if (!tilt) {
    for (const [ox, oy, r, color] of [[-10, -4, 9, "#9a8a7a"], [6, 3, 10, "#b39a72"], [12, -7, 7, "#c9a06a"], [-4, 8, 7, "#857565"]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
function drawCarts() {
  for (const spec of game.map.carts) {
    const cart = game.carts.find((candidate) => candidate.id === spec.id);
    if (!cart) continue;
    if (cart.crashed) {
      const end = spec.path[spec.path.length - 1];
      const before = spec.path[spec.path.length - 2];
      const angle = Math.atan2(end.y - before.y, end.x - before.x);
      // Рассыпанная руда впереди и сама вагонетка на боку
      for (let index = 0; index < 9; index += 1) {
        const spread = seeded(end.x + index, end.y)();
        const ox = Math.cos(angle) * (30 + index * 7) + Math.sin(angle) * (spread - 0.5) * 50;
        const oy = Math.sin(angle) * (30 + index * 7) - Math.cos(angle) * (spread - 0.5) * 50;
        ctx.fillStyle = index % 3 ? "#9a8a7a" : "#c9a06a";
        ctx.beginPath();
        ctx.arc(end.x + ox, end.y + oy, 5 + (index % 4) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      drawCartBody(end.x + Math.sin(angle) * 18, end.y - Math.cos(angle) * 18, angle, 1);
      continue;
    }
    const spot = pointAlong(spec.path, cartDistance(game.elapsed - cart.at));
    drawCartBody(spot.x, spot.y, spot.angle, 0);
    // Искры из-под колёс
    if (Math.random() < 0.6) {
      ctx.fillStyle = "#ffd27a";
      ctx.beginPath();
      ctx.arc(spot.x - Math.cos(spot.angle) * 30 + (Math.random() - 0.5) * 20, spot.y - Math.sin(spot.angle) * 30 + (Math.random() - 0.5) * 20, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
// Вход в шахту (G1): тёмный проём в скале с крепью из брёвен, рельсы уходят внутрь; обвал — проём завален глыбами
function drawMine(mine) {
  const { x, y } = mine;
  const age = game.mineCollapsedAt == null ? -1 : game.elapsed - game.mineCollapsedAt;
  ctx.fillStyle = "#1a1410";
  ctx.beginPath();
  ctx.moveTo(x - 52, y);
  ctx.lineTo(x - 52, y - 34);
  ctx.quadraticCurveTo(x, y - 74, x + 52, y - 34);
  ctx.lineTo(x + 52, y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(160,150,140,.55)";
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * 16, y + 30);
    ctx.lineTo(x + side * 12, y - 34);
    ctx.stroke();
  }
  // Крепь: два столба и перекладина
  for (const side of [-1, 1]) toonRect(x + side * 52 - 8, y - 44, 16, 50, 3, "#8a5a36", 2.5);
  toonRect(x - 64, y - 54, 128, 16, 3, "#9a6a3d", 2.5);
  if (age < 0) return;
  // Завал: глыбы закрывают проём, первые секунды — пыль
  const appear = Math.min(1, age / 0.6);
  const random = seeded(x, y);
  for (let index = 0; index < 9; index += 1) {
    const bx = x - 48 + random() * 96;
    const by = y - 40 + random() * 50 - (1 - appear) * 60;
    const r = 14 + random() * 12;
    toonCircle(bx, by, r, random() < 0.5 ? "#a8784a" : "#c48a52", 2.5);
  }
  if (age < 3) {
    ctx.fillStyle = "rgba(201,160,106," + (0.5 * (1 - age / 3)).toFixed(3) + ")";
    for (let index = 0; index < 5; index += 1) {
      ctx.beginPath();
      ctx.arc(x + (index - 2) * 34, y - 10 + age * 10, 30 + age * 25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
// Буровая вышка (G3): решётчатая ферма валится набок за 0.8 с и лежит; пыль при ударе
// Тревога в крепости (T1, «Крепость на холме»): колокол на перекладине в цитадели и жаровни на стенах. До кражи
// знамени жаровни холодные; потом колокол раскачивается и бьёт, жаровни разгораются по очереди — от колокола к стенам.
// game.alarmAt — у гостя из снимка (al)
const ALARM_RING = 4.4;
function drawAlarm(alarm) {
  const age = game.alarmAt == null ? -1 : game.elapsed - game.alarmAt;
  const time = game.elapsed;
  const { bell } = alarm;
  alarm.fires.forEach((fire, index) => {
    if (!onView(fire.x, fire.y, 90)) return;
    const lit = age >= 0 && age > 0.4 + Math.hypot(fire.x - bell.x, fire.y - bell.y) / 700;
    if (lit) softGlow(fire.x, fire.y - 4, 50 * (1 + 0.12 * Math.sin(time * 11 + index * 2.3)), "#ff9a3c");
    toonCircle(fire.x, fire.y, 10, "#3d3a36", 2.5);
    ctx.fillStyle = lit ? "#5a2a14" : "#24201c";
    ctx.beginPath();
    ctx.arc(fire.x, fire.y, 6, 0, Math.PI * 2);
    ctx.fill();
    if (!lit) return;
    for (let flame = 0; flame < 3; flame += 1) {
      const seed = index * 1.3 + flame * 2.1;
      const fx = fire.x + (flame - 1) * 4;
      const height = 15 * (1 + 0.35 * Math.sin(time * 12 + seed * 4));
      ctx.fillStyle = flame === 1 ? "#ffd15f" : "#ff7a3c";
      ctx.beginPath();
      ctx.moveTo(fx - 4, fire.y);
      ctx.quadraticCurveTo(fx - 3, fire.y - height * 0.6, fx + Math.sin(time * 8 + seed) * 2.5, fire.y - height);
      ctx.quadraticCurveTo(fx + 3, fire.y - height * 0.6, fx + 4, fire.y);
      ctx.closePath();
      ctx.fill();
    }
  });
  if (!onView(bell.x, bell.y, 90)) return;
  const ringing = age >= 0 && age < ALARM_RING;
  // Звон расходится кольцами — с каждым ударом
  if (ringing) {
    const stroke = (age % 0.62) / 0.62;
    ctx.strokeStyle = "rgba(255,226,150," + (0.7 * (1 - stroke)).toFixed(3) + ")";
    ctx.lineWidth = 3;
    for (const ring of [0, 0.35]) {
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, 16 + (stroke + ring) * 46, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Перекладина на двух столбах
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.fillRect(bell.x - 26, bell.y - 18, 56, 10);
  toonRect(bell.x - 30, bell.y - 24, 60, 9, 3, "#7a5230", 2.5);
  toonCircle(bell.x - 26, bell.y - 20, 6, "#5e3e22", 2.5);
  toonCircle(bell.x + 26, bell.y - 20, 6, "#5e3e22", 2.5);
  // Колокол качается, пока бьёт
  const swing = ringing ? Math.sin(age * Math.PI / 0.31) * 0.55 * (1 - age / ALARM_RING) : 0;
  ctx.save();
  ctx.translate(bell.x, bell.y - 18);
  ctx.rotate(swing);
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.quadraticCurveTo(-8, 18, -15, 24);
  ctx.lineTo(15, 24);
  ctx.quadraticCurveTo(8, 18, 7, 4);
  ctx.closePath();
  ctx.fillStyle = "#c9953a";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,240,190,.55)";
  ctx.fillRect(-5, 7, 3, 13);
  toonCircle(0, 26, 3.5, "#6b4a22", 1.5);
  ctx.restore();
}

// Фонари станции «Полюс» (A2): столб, прожектор с жёлтым светом и красный огонь сверху (мигает). Антенна группы
// взорвана — фонарь мигает 1.2 с и гаснет, на месте лампы — дымок. game.beaconsOff — у гостя из снимка (bo)
function drawBeacons(beacons) {
  const time = game.elapsed;
  beacons.forEach((beacon, index) => {
    if (!onView(beacon.x, beacon.y, 80)) return;
    const off = game.beaconsOff.find((item) => item.group === beacon.group);
    const age = off ? time - off.at : -1;
    const dying = off && age < 1.2;
    const lit = !off || (dying && Math.sin(age * 40 + index) > 0);
    ctx.fillStyle = "rgba(40,60,90,.25)";
    ctx.beginPath();
    ctx.ellipse(beacon.x + 6, beacon.y + 8, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (lit) softGlow(beacon.x, beacon.y, 58, "#ffe7a0");
    toonCircle(beacon.x, beacon.y, 9, "#59606b", 2.5);
    toonCircle(beacon.x, beacon.y, 5.5, lit ? "#fff6cf" : "#3a3f48", 1.5);
    // Красный огонь: мигает раз в 1.2 с
    const red = lit && (time * 0.83 + index * 0.37) % 1 < 0.35;
    if (red) softGlow(beacon.x + 8, beacon.y - 10, 20, "#ff3a3a");
    toonCircle(beacon.x + 8, beacon.y - 10, 3, red ? "#ff5a5a" : "#5a2a2a", 1.5);
    if (off && age > 1.2 && age < 4) {
      const puff = (age - 1.2) / 2.8;
      ctx.fillStyle = "rgba(120,126,136," + (0.5 * (1 - puff)).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(beacon.x + puff * 10, beacon.y - puff * 30, 5 + puff * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Щиток с рубильником (F1, «Проходная»): жёлто-чёрная рамка, рубильник вверх (готов, зелёная лампа) или вниз
// (прессы стоят — красная лампа и кольцо обратного отсчёта; после запуска — жёлтая, ждёт BREAKER.cooldown)
function drawBreaker(obstacle) {
  const { x, y, w, h } = obstacle;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const time = factoryClock();
  const pause = game.pressPause;
  const active = pause && time >= pause.at && time < pause.until;
  const cooling = pause && !active && time < pause.until + BREAKER.cooldown;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 4, y + 6, w, h);
  toonRect(x, y, w, h, 4, "#e0b532", 2.5);
  ctx.fillStyle = "#2a2d33";
  for (let index = 0; index < 4; index += 1) ctx.fillRect(x + 2 + index * 8, y + 1, 4, 3);
  toonRect(x + 5, y + 5, w - 10, h - 10, 3, "#5d636c", 2);
  // Рубильник: ручка вверх или вниз
  const down = active;
  toonRect(cx - 3, down ? cy - 2 : cy - 12, 6, 14, 2, "#c9ced6", 1.5);
  toonRect(cx - 7, down ? cy + 9 : cy - 15, 14, 5, 2, "#d9453c", 1.5);
  const lamp = active ? "#ff4a4a" : cooling ? "#ffc94a" : "#5ad36a";
  softGlow(x + w - 4, y + 4, 14, lamp);
  toonCircle(x + w - 4, y + 4, 4, lamp, 1.5);
  if (active) {
    const left = (pause.until - time) / BREAKER.time;
    ctx.strokeStyle = "rgba(20,30,40,.4)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = left < 0.3 && Math.sin(time * 14) > 0 ? "#ff6a4a" : "#7fe0a0";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    ctx.stroke();
  }
}

// Шлаковый ковш на кране (F2, «Проходная»): балка поперёк канала на двух опорах, ковш на цепях. Опрокинули —
// за 0.8 с наклоняется, ~3.5 с льётся струя расплава с искрами и свечением, потом встаёт обратно. Урона нет.
// game.ladlePours — у гостя из снимка (lp)
const LADLE = { tip: 0.8, pour: 3.5, back: 1 };
function drawLadles(ladles) {
  const time = game.elapsed;
  ladles.forEach((ladle, index) => {
    if (!onView(ladle.x, ladle.y, 260)) return;
    const pour = game.ladlePours.find((item) => item.index === index);
    const age = pour ? time - pour.at : -1;
    let tilt = 0;
    if (age >= 0) {
      if (age < LADLE.tip) tilt = age / LADLE.tip;
      else if (age < LADLE.tip + LADLE.pour) tilt = 1;
      else tilt = Math.max(0, 1 - (age - LADLE.tip - LADLE.pour) / LADLE.back);
    }
    const pouring = age >= LADLE.tip && age < LADLE.tip + LADLE.pour;
    const { x, y } = ladle;
    // Опоры на берегах и балка
    toonRect(x - 130, y - 14, 22, 22, 3, "#6b7078", 2.5);
    toonRect(x + 108, y - 14, 22, 22, 3, "#6b7078", 2.5);
    toonRect(x - 124, y - 9, 248, 12, 2, "#e0b532", 2.5);
    ctx.fillStyle = "#2a2d33";
    for (let stripe = -118; stripe < 118; stripe += 20) ctx.fillRect(x + stripe, y - 7, 8, 8);
    // Струя расплава: из носика вниз по экрану, в канал
    if (pouring) {
      const flow = Math.min(1, (age - LADLE.tip) / 0.3) * Math.min(1, (LADLE.tip + LADLE.pour - age) / 0.4);
      softGlow(x + 14, y + 70, 150 * flow, "#ffb04a");
      // Всплеск: светлое кольцо на поверхности шлака
      const ring = (time * 1.8) % 1;
      ctx.strokeStyle = "rgba(255,245,200," + ((1 - ring) * flow * 0.8).toFixed(3) + ")";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x + 16, y + 92, 14 + ring * 40, 8 + ring * 22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.lineWidth = 17;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x + 18, y + 18);
      ctx.quadraticCurveTo(x + 24 + Math.sin(time * 9) * 2, y + 50, x + 16, y + 86);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,170,60," + flow.toFixed(3) + ")";
      ctx.lineWidth = 12;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x + 18, y + 18);
      ctx.quadraticCurveTo(x + 24 + Math.sin(time * 9) * 2, y + 50, x + 16, y + 86);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,250,215," + flow.toFixed(3) + ")";
      ctx.lineWidth = 5;
      ctx.stroke();
      // Фонтан искр у места падения
      for (let spark = 0; spark < 20; spark += 1) {
        const phase = (time * 1.6 + spark / 20) % 1;
        const angle = -Math.PI / 2 + (spark / 19 - 0.5) * 2.8;
        const reach = phase * (60 + (spark * 7 % 40));
        ctx.fillStyle = "rgba(255," + (200 - spark * 6) + ",80," + ((1 - phase) * flow).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(x + 16 + Math.cos(angle) * reach, y + 86 + Math.sin(angle) * reach + phase * phase * 40, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Ковш: висит под балкой, наклоняется носиком к каналу
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt * 0.9);
    ctx.strokeStyle = "#3a3d42";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-10, 6);
    ctx.moveTo(14, -6);
    ctx.lineTo(10, 6);
    ctx.stroke();
    toonCircle(0, 16, 27, "#4a4e55", 3);
    toonCircle(0, 16, 18, tilt > 0.3 ? "#3a2a22" : "#ff9a3c", 2);
    if (tilt <= 0.3) softGlow(0, 16, 34, "#ff8a2a");
    toonRect(20, 8, 14, 12, 3, "#4a4e55", 2);
    ctx.restore();
  });
}

// Рычаг стрелки (D2, «Рудная колонна»): столбик с рычагом и указатель — зелёная стрелка вдоль главного пути или
// красная в тупик. Перья стрелки на развилке тоже переложены. У конца тупика — упор. game.railSwitch — снимок rs
function drawRailSwitch(obstacle) {
  const siding = game.map.siding;
  const thrown = Boolean(game.railSwitch) && game.railSwitch.usedAt == null;
  const cx = obstacle.x + obstacle.w / 2;
  const cy = obstacle.y + obstacle.h / 2;
  if (siding) {
    const { junction, path } = siding;
    // Перья: короткий отрезок рельса от развилки к главному пути или в тупик
    const toward = thrown ? path[0] : game.map.roads[0].path.find((point) => point.x > junction.x + 40) || path[0];
    const angle = Math.atan2(toward.y - junction.y, toward.x - junction.x);
    ctx.strokeStyle = thrown ? "#ffcf5a" : "#cfd5dc";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(junction.x, junction.y);
    ctx.lineTo(junction.x + Math.cos(angle) * 70, junction.y + Math.sin(angle) * 70);
    ctx.stroke();
    // Упор в конце тупика: красно-белый брус
    const end = path[path.length - 1];
    const before = path[path.length - 2] || junction;
    const across = Math.atan2(end.y - before.y, end.x - before.x) + Math.PI / 2;
    ctx.save();
    ctx.translate(end.x, end.y);
    ctx.rotate(across);
    toonRect(-30, -8, 60, 16, 3, "#d9453c", 2.5);
    ctx.fillStyle = "#f4f1ea";
    for (let index = -2; index <= 1; index += 2) ctx.fillRect(index * 12 + 2, -6, 10, 12);
    ctx.restore();
  }
  // Столбик и рычаг
  toonRect(cx - 9, cy - 9, 18, 18, 4, "#6b5a46", 2.5);
  const tilt = thrown ? 0.8 : -0.8;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.sin(tilt) * 22, cy - Math.cos(tilt) * 22);
  ctx.stroke();
  ctx.strokeStyle = "#c9ced6";
  ctx.lineWidth = 3;
  ctx.stroke();
  toonCircle(cx + Math.sin(tilt) * 22, cy - Math.cos(tilt) * 22, 5, thrown ? "#ff5a4a" : "#5ad36a", 2);
}

// Опрокинутый рудовоз (D1): лежит набок у путей — днище с колёсами, кабина, веер руды; пыль первые 2 с, дымок до 8 с
function drawOreWrecks() {
  const color = PALETTE[1].color;
  for (const wreck of game.oreWrecks) {
    if (!onView(wreck.x, wreck.y, 120)) continue;
    const age = game.elapsed - wreck.at;
    const tip = Math.min(1, age / 0.5);
    ctx.save();
    ctx.translate(wreck.x, wreck.y);
    ctx.rotate(wreck.angle);
    // Руда рассыпана веером в сторону от путей
    for (let index = 0; index < 14; index += 1) {
      const spread = (index / 13 - 0.5) * 1.6;
      const reach = (30 + (index * 37 % 30)) * tip;
      const size = 4 + (index * 13 % 5);
      toonCircle(-8 + Math.sin(spread) * reach, 18 + Math.cos(spread) * reach * 0.8, size,
        ["#8a5a3a", "#a46b42", "#6f7680", "#c48a54", "#9b9fa6"][index % 5], 1.5);
    }
    ctx.scale(1.3, 1.3);
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.fillRect(-30, -10, 64, 30);
    // Днище с осями и колёсами кверху
    toonRect(-30, -14, 44, 26, 5, "#3e4249");
    ctx.strokeStyle = "#23262c";
    ctx.lineWidth = 3;
    for (const axleX of [-20, 4]) {
      ctx.beginPath();
      ctx.moveTo(axleX, -12);
      ctx.lineTo(axleX, 10);
      ctx.stroke();
      toonCircle(axleX, -12, 6, "#2e3342", 2);
      toonCircle(axleX, 10, 6, "#2e3342", 2);
    }
    // Кабина — помятая, набок
    toonRect(14, -12, 18, 24, 5, color);
    toonRect(22, -8, 6, 16, 2, "#5b6670", 2);
    ctx.restore();
    if (age < 2) {
      const dust = age / 2;
      ctx.fillStyle = "rgba(201,160,106," + (0.5 * (1 - dust)).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(wreck.x, wreck.y, 40 + dust * 50, 0, Math.PI * 2);
      ctx.fill();
    }
    if (age < 8) {
      for (let index = 0; index < 3; index += 1) {
        const puff = (game.elapsed * 0.4 + index / 3) % 1;
        ctx.fillStyle = "rgba(70,66,62," + (0.45 * (1 - puff) * (1 - age / 8)).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(wreck.x + puff * 24, wreck.y - puff * 50, 8 + puff * 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// Вертолёт «Северянина» (L3, «Охота на «Северянина»»): площадка с буквой H, на ней вертолёт; винты крутятся
// со скоростью game.heliSpin (плавно у каждого клиента), на больших оборотах — снег вихрем от площадки.
// Командир ушёл (game.heliGoneAt) — вертолёт поднимается, растёт («ближе к камере») и улетает на северо-восток
const heliView = { angle: 0, spin: 0, at: 0 };

function drawHelipad(heli) {
  ctx.save();
  ctx.translate(heli.x, heli.y);
  ctx.fillStyle = "rgba(90,100,115,.45)";
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,90,.85)";
  ctx.lineWidth = 6;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(255,255,255,.8)";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-24, -32);
  ctx.lineTo(-24, 32);
  ctx.moveTo(24, -32);
  ctx.lineTo(24, 32);
  ctx.moveTo(-24, 0);
  ctx.lineTo(24, 0);
  ctx.stroke();
  ctx.restore();
}

function drawHelicopter(heli) {
  const now = game.elapsed;
  const dt = Math.min(0.1, Math.max(0, now - heliView.at));
  heliView.at = now;
  const gone = game.heliGoneAt == null ? -1 : now - game.heliGoneAt;
  const target = gone >= 0 ? 1.15 : 0.12 + game.heliSpin * 0.88;
  heliView.spin += (target - heliView.spin) * Math.min(1, dt * 0.8);
  heliView.angle += dt * (2 + heliView.spin * 34);
  const spin = heliView.spin;
  // Взлёт: 1 с висит, потом уходит вверх-вправо
  const lift = gone < 0 ? 0 : Math.min(1, gone / 1.2);
  const away = gone < 1 ? 0 : (gone - 1) ** 2 * 110;
  const scale = 1 + lift * 0.35 + Math.max(0, gone - 1) * 0.08;
  const x = heli.x + away * 0.7;
  const y = heli.y - away * 0.7 - lift * 30;
  const alpha = gone < 3 ? 1 : Math.max(0, 1 - (gone - 3) / 1.5);
  if (alpha <= 0) return;
  // Снег вихрем от площадки
  if (spin > 0.45) {
    const power = Math.min(1, (spin - 0.45) / 0.5) * (gone < 0 ? 1 : Math.max(0, 1 - gone / 3));
    ctx.fillStyle = "#ffffff";
    for (let index = 0; index < 30; index += 1) {
      const phase = (now * 0.9 + index * 0.173) % 1;
      const angle = index * 2.39 + now * 1.6;
      const radius = 70 + phase * 150;
      ctx.globalAlpha = power * (1 - phase) * 0.7;
      ctx.beginPath();
      ctx.arc(heli.x + Math.cos(angle) * radius, heli.y + Math.sin(angle) * radius * 0.85, 4 + phase * 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  // Тень отрывается от вертолёта при взлёте
  ctx.fillStyle = "rgba(20,40,70," + (0.28 * (1 - lift * 0.5)).toFixed(3) + ")";
  ctx.beginPath();
  ctx.ellipse(heli.x + away * 0.7 + 10 + lift * 40, heli.y - away * 0.7 + 14 + lift * 50, 62, 30, heli.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(heli.angle);
  // Полозья
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-34, side * 26);
    ctx.lineTo(30, side * 26);
    ctx.stroke();
  }
  // Хвостовая балка и хвостовой винт
  toonRect(-96, -6, 70, 12, 5, "#5d6b4f", 2.5);
  toonRect(-104, -16, 16, 32, 5, "#5d6b4f", 2.5);
  ctx.save();
  ctx.translate(-96, 20);
  ctx.rotate(heliView.angle * 1.7);
  ctx.strokeStyle = "#2a2f36";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(11, 0);
  ctx.stroke();
  ctx.restore();
  // Корпус, красная полоса, кабина
  ctx.beginPath();
  ctx.ellipse(0, 0, 46, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#6b7a5a";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  ctx.fillStyle = "#c64a3a";
  ctx.fillRect(-20, -22, 9, 44);
  ctx.fillStyle = "rgba(255,255,255,.7)";
  ctx.beginPath();
  ctx.ellipse(-6, -8, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(28, 0, 16, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#8fd0ee";
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.beginPath();
  ctx.ellipse(31, -6, 7, 4, -0.4, 0, Math.PI * 2);
  ctx.fill();
  // Снег на крыше, пока винты еле крутятся
  if (spin < 0.5) {
    ctx.fillStyle = "rgba(255,255,255," + (0.9 * (1 - spin * 2)).toFixed(3) + ")";
    ctx.beginPath();
    ctx.ellipse(-4, 4, 20, 9, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Несущий винт: на оборотах — размытый диск, лопасти бледнеют
  ctx.rotate(-heli.angle);
  if (spin > 0.3) {
    ctx.fillStyle = "rgba(40,48,58," + (0.22 * Math.min(1, (spin - 0.3) * 2)).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(34,38,46," + (1 - Math.min(0.65, spin * 0.65)).toFixed(3) + ")";
  ctx.lineWidth = 7;
  for (let index = 0; index < 4; index += 1) {
    const angle = heliView.angle + index * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * 92, Math.sin(angle) * 92);
    ctx.stroke();
  }
  toonCircle(0, 0, 7, "#3a4048", 2.5);
  ctx.restore();
}

// Дерево, поваленное Дредноутом (L1): за 0.7 с ложится от машины — ствол и крона на земле, при ударе — облако
// листвы (или снега). Лежит до конца боя, ездить не мешает
function drawFallenTree(tower) {
  const age = game.elapsed - tower.at;
  const t = Math.min(1, age / 0.7);
  const fall = Math.sin(t * t * Math.PI / 2);
  const winter = game.map.theme.style === "winter";
  const length = 62 * Math.max(0.08, fall);
  const r = 17 + 7 * fall;
  ctx.save();
  ctx.translate(tower.x, tower.y);
  ctx.rotate(tower.angle);
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.beginPath();
  ctx.ellipse(length * 0.6 + 6, 9, length * 0.6 + r, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  toonRect(0, -7, length + 4, 14, 6, "#7a4e2c", 2.5);
  ctx.fillStyle = "rgba(255,230,190,.35)";
  ctx.fillRect(4, -4, length - 4, 3);
  for (const [along, side] of [[0.45, -1], [0.7, 1]]) {
    ctx.strokeStyle = "#5a3a22";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(length * along, 0);
    ctx.lineTo(length * along + 10, side * 13);
    ctx.stroke();
  }
  toonCircle(length + r * 0.55, 0, r, winter ? "#2f5d4a" : "#3b8f45", 3);
  ctx.fillStyle = winter ? "rgba(255,255,255,.8)" : "#69c063";
  ctx.beginPath();
  ctx.arc(length + r * 0.35, -r * 0.3, r * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (age > 0.6 && age < 2.4) {
    const puff = (age - 0.6) / 1.8;
    const tipX = tower.x + Math.cos(tower.angle) * (62 + r * 0.55);
    const tipY = tower.y + Math.sin(tower.angle) * (62 + r * 0.55);
    ctx.fillStyle = (winter ? "rgba(240,246,252," : "rgba(150,200,110,") + (0.5 * (1 - puff)).toFixed(3) + ")";
    for (let index = 0; index < 5; index += 1) {
      const angle = tower.angle + index * 1.26;
      ctx.beginPath();
      ctx.arc(tipX + Math.cos(angle) * puff * 34, tipY + Math.sin(angle) * puff * 34, 8 + puff * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawDerricks() {
  for (const tower of game.derricks) {
    if (tower.kind === "tree") {
      drawFallenTree(tower);
      continue;
    }
    const age = game.elapsed - tower.at;
    const t = Math.min(1, age / 0.8);
    const stretch = Math.sin(t * t * Math.PI / 2);
    const length = 150 * Math.max(0.05, stretch);
    ctx.save();
    ctx.translate(tower.x, tower.y);
    ctx.rotate(tower.angle);
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.moveTo(6, -18 + 8);
    ctx.lineTo(length + 6, -7 + 8);
    ctx.lineTo(length + 6, 7 + 8);
    ctx.lineTo(6, 18 + 8);
    ctx.fill();
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    const rails = () => {
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(length, -7);
      ctx.moveTo(0, 18);
      ctx.lineTo(length, 7);
      for (let index = 0; index < 5; index += 1) {
        const a = length * index / 5;
        const b = length * (index + 1) / 5;
        const wa = 18 - 11 * index / 5;
        const wb = 18 - 11 * (index + 1) / 5;
        ctx.moveTo(a, -wa);
        ctx.lineTo(b, wb);
        ctx.moveTo(a, wa);
        ctx.lineTo(b, -wb);
      }
      ctx.stroke();
    };
    rails();
    ctx.strokeStyle = "#9da0a6";
    ctx.lineWidth = 3;
    rails();
    const mast = tower.kind === "mast";
    if (mast) {
      // Мачта антенны (A1): на конце — тарелка и погасший красный огонь
      ctx.fillStyle = "#c9ced6";
      ctx.beginPath();
      ctx.ellipse(length, 0, 9, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
      toonCircle(length + 6, 0, 3.5, "#6a2a2a", 1.5);
    } else toonRect(length - 12, -12, 24, 24, 4, "#6f6a66", 2.5);
    ctx.restore();
    // Искры на конце упавшей мачты: короткие ломаные разряды, всё реже
    if (mast && age > 0.8 && age < 5) {
      const tipX = tower.x + Math.cos(tower.angle) * 150;
      const tipY = tower.y + Math.sin(tower.angle) * 150;
      const chance = 1 - (age - 0.8) / 4.2;
      if (Math.sin(game.elapsed * 37) * 0.5 + 0.5 < chance) {
        softGlow(tipX, tipY, 34, "#8fd8ff");
        ctx.strokeStyle = "#e8f8ff";
        ctx.lineWidth = 2;
        for (let bolt = 0; bolt < 3; bolt += 1) {
          const angle = game.elapsed * 11 + bolt * 2.1;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX + Math.cos(angle) * 12 + 5, tipY + Math.sin(angle) * 12 - 4);
          ctx.lineTo(tipX + Math.cos(angle) * 24, tipY + Math.sin(angle) * 24);
          ctx.stroke();
        }
      }
    }
    if (age > 0.8 && age < 2.8) {
      const dust = (age - 0.8) / 2;
      ctx.fillStyle = (mast ? "rgba(240,246,252," : "rgba(201,160,106,") + (0.45 * (1 - dust)).toFixed(3) + ")";
      for (let index = 1; index <= 4; index += 1) {
        const along = 150 * index / 4;
        ctx.beginPath();
        ctx.arc(tower.x + Math.cos(tower.angle) * along, tower.y + Math.sin(tower.angle) * along, 22 + dust * 30, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// Раскатанные брёвна (UPDATE.md, L2): за 0.7 с выкатываются из штабеля, лежат поперёк дороги, в последнюю
// секунду тают — их «растащили»
function drawLogJam(jam) {
  const across = jam.dx !== 0;
  const span = across ? jam.w : jam.h;
  const thick = across ? jam.h : jam.w;
  const count = Math.max(3, Math.floor(span / 22));
  const size = span / count;
  const progress = Math.min(1, (game.elapsed - jam.rolledAt) / 0.7);
  const eased = 1 - (1 - progress) ** 3;
  const left = jam.until - game.elapsed;
  ctx.save();
  if (left < 1) ctx.globalAlpha = Math.max(0, left);
  const forward = across ? jam.dx : jam.dy;
  for (let index = 0; index < count; index += 1) {
    // Все брёвна выкатываются из штабеля (начала полосы) и разбегаются по своим местам
    const final = forward > 0 ? size * index : span - size * (index + 1);
    const from = forward > 0 ? 0 : span - size;
    const offset = from + (final - from) * eased;
    const wobble = ((index * 37) % 7) - 3;
    if (across) drawLog({ x: jam.x + offset, y: jam.y + 2 + wobble, w: size - 2, h: thick - 4 });
    else drawLog({ x: jam.x + 2 + wobble, y: jam.y + offset, w: thick - 4, h: size - 2 });
  }
  ctx.restore();
}

function drawLog(obstacle) {
  const { x, y, w, h } = obstacle;
  const horizontal = w >= h;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 4, y + 6, w, h);
  toonRect(x, y, w, h, Math.min(w, h) / 2, "#9a6a3d");
  ctx.save();
  toonPath(x, y, w, h, Math.min(w, h) / 2);
  ctx.clip();
  ctx.fillStyle = "rgba(255,220,170,.25)";
  if (horizontal) ctx.fillRect(x, y + 3, w, h * 0.25);
  else ctx.fillRect(x + 3, y, w * 0.25, h);
  ctx.restore();
  const endX = horizontal ? x + w - h / 2 : x + w / 2;
  const endY = horizontal ? y + h / 2 : y + h - w / 2;
  toonCircle(endX, endY, Math.min(w, h) / 2 - 2, "#e2b878", 2.5);
  ctx.strokeStyle = "rgba(120,72,30,.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(endX, endY, Math.min(w, h) / 4, 0, Math.PI * 2);
  ctx.stroke();
}

// Зимовье: бревенчатые стены, крыша под толстым снегом, дымок из трубы.
function drawCabin(obstacle) {
  const { x, y, w, h } = obstacle;
  ctx.fillStyle = "rgba(50,80,120,.3)";
  ctx.fillRect(x + 7, y + 10, w, h);
  toonRect(x, y, w, h, 4, "#8a5a36");
  ctx.strokeStyle = "rgba(60,36,20,.55)";
  ctx.lineWidth = 2;
  for (let offset = 6; offset < h; offset += 8) {
    ctx.beginPath();
    ctx.moveTo(x + 2, y + offset);
    ctx.lineTo(x + w - 2, y + offset);
    ctx.stroke();
  }
  // Снег на крыше: белая подушка с волнистым краем
  const inset = 4;
  toonRect(x + inset, y + inset, w - inset * 2, h - inset * 2 - 4, 8, "#f4f8fc", 2.5);
  ctx.fillStyle = "rgba(140,170,205,.45)";
  const horizontal = w >= h;
  if (horizontal) ctx.fillRect(x + inset + 3, y + h / 2, w - inset * 2 - 6, 3);
  else ctx.fillRect(x + w / 2, y + inset + 3, 3, h - inset * 2 - 10);
  toonRect(x + w * 0.7, y + h * 0.18, 10, 10, 2, "#6a6e78", 2);
  if (obstacle.lodge) {
    drawLodge(obstacle);
  } else {
    const puff = (game.elapsed * 0.5 + x * 0.01) % 1;
    ctx.fillStyle = "rgba(200,210,225," + (0.6 * (1 - puff)) + ")";
    ctx.beginPath();
    ctx.arc(x + w * 0.7 + 5 + puff * 10, y + h * 0.18 - puff * 26, 5 + puff * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  if (festive()) {
    // Гирлянда по краю крыши (в погашенном городе — загорается вместе с окнами, S1)
    const level = townLit(x + w / 2, y + h / 2);
    const step = 16;
    let index = 0;
    for (let ox = 6; ox <= w - 6; ox += step) {
      bulb(x + ox, y + 3, index++, x * 0.001, level);
      bulb(x + ox, y + h - 3, index++, x * 0.001, level);
    }
    for (let oy = 6 + step; oy <= h - 6 - step; oy += step) {
      bulb(x + 3, y + oy, index++, x * 0.001, level);
      bulb(x + w - 3, y + oy, index++, x * 0.001, level);
    }
  }
}

// Изба «Зимовья» (N1): пока печь не затоплена — ни дыма, ни света. Потом: свет из окон ложится на снег (южная и
// боковые стены), из трубы — густой дым и искры. game.lodgeLitAt — у гостя из снимка (lg)
function lodgeLevel() {
  if (game.lodgeLitAt == null) return 0;
  return Math.min(1, (game.elapsed - game.lodgeLitAt) / 1.5);
}
function drawLodge(obstacle) {
  const level = lodgeLevel();
  if (level <= 0) return;
  const { x, y, w, h } = obstacle;
  const time = game.elapsed;
  const flicker = 0.85 + 0.15 * Math.sin(time * 9) * Math.sin(time * 5.3);
  // Окна: два на южной стене, по одному на боковых — свет пятном на снегу
  const windows = [[x + w * 0.28, y + h + 4, 0, 1], [x + w * 0.72, y + h + 4, 0, 1], [x - 4, y + h * 0.5, -1, 0], [x + w + 4, y + h * 0.5, 1, 0]];
  for (const [wx, wy, dx, dy] of windows) {
    softGlow(wx + dx * 22, wy + dy * 22, 48 * level * flicker, "#ffb347");
    ctx.fillStyle = "rgba(255,214,120," + (0.95 * level).toFixed(3) + ")";
    if (dy) ctx.fillRect(wx - 9, wy - 6, 18, 5);
    else ctx.fillRect(wx + (dx < 0 ? 0 : -5), wy - 9, 5, 18);
  }
  // Дым: клубы поднимаются из трубы и сносятся ветром, редкие искры
  const cx = x + w * 0.7 + 5;
  const cy = y + h * 0.18 + 5;
  for (let index = 0; index < 6; index += 1) {
    const puff = (time * 0.35 + index / 6) % 1;
    ctx.fillStyle = "rgba(190,198,212," + (0.7 * (1 - puff) * level).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(cx + puff * 46 + Math.sin(time + index) * 4, cy - puff * 70, 6 + puff * 16, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let index = 0; index < 3; index += 1) {
    const spark = (time * 0.9 + index / 3) % 1;
    ctx.fillStyle = "rgba(255,190,90," + (1 - spark).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(cx + spark * 20 + Math.sin(time * 3 + index * 2) * 5, cy - spark * 44, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Сигнальная ракета (N2, «Зимовье»): первые FLARE_RISE с — взлёт от from со следом, потом висит над x, y на парашюте,
// качается и медленно сносится ветром; ярче всего в середине, к концу гаснет. Свет — в nightLights и drawNight
const FLARE_RISE = 0.9;
function flareLevel(flare) {
  const age = game.elapsed - flare.at;
  if (age < FLARE_RISE || age > FLARE_RISE + flare.time) return 0;
  const hang = age - FLARE_RISE;
  return Math.min(1, hang / 0.4, (flare.time - hang) / 1.5);
}
function flarePosition(flare) {
  const age = game.elapsed - flare.at;
  if (age < FLARE_RISE) {
    const t = age / FLARE_RISE;
    return { x: flare.from.x + (flare.x - flare.from.x) * t, y: flare.from.y + (flare.y - flare.from.y) * t, rising: true };
  }
  const hang = age - FLARE_RISE;
  return { x: flare.x + hang * 9 + Math.sin(hang * 1.7) * 14, y: flare.y + hang * 4, rising: false };
}
function flaresLight() {
  let level = 0;
  for (const flare of game.flares) level = Math.max(level, flareLevel(flare));
  return level;
}
function drawFlares() {
  for (const flare of game.flares) {
    const age = game.elapsed - flare.at;
    if (age > FLARE_RISE + flare.time + 0.5) continue;
    const spot = flarePosition(flare);
    if (spot.rising) {
      // След взлёта: искры и дымная полоса
      const t = age / FLARE_RISE;
      ctx.strokeStyle = "rgba(230,235,245,.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(flare.from.x + (flare.x - flare.from.x) * Math.max(0, t - 0.35), flare.from.y + (flare.y - flare.from.y) * Math.max(0, t - 0.35));
      ctx.lineTo(spot.x, spot.y);
      ctx.stroke();
      softGlow(spot.x, spot.y, 26, "#ff6a4a");
      toonCircle(spot.x, spot.y, 4, "#fff2e0", 0);
      continue;
    }
    const level = flareLevel(flare);
    if (level <= 0) continue;
    const pulse = 1 + 0.08 * Math.sin(game.elapsed * 23);
    // Купол парашюта и стропы
    ctx.fillStyle = "rgba(240,244,250," + (0.9 * level).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(spot.x, spot.y - 26, 15, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(60,70,90," + (0.7 * level).toFixed(3) + ")";
    ctx.lineWidth = 1.2;
    for (const side of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(spot.x + side * 14, spot.y - 26);
      ctx.lineTo(spot.x, spot.y - 3);
      ctx.stroke();
    }
    ctx.globalAlpha = level;
    softGlow(spot.x, spot.y, 120 * pulse, "#ff5a3c");
    softGlow(spot.x, spot.y, 50 * pulse, "#fff0d0");
    toonCircle(spot.x, spot.y, 5, "#ffffff", 0);
    // Капли огня падают вниз
    for (let index = 0; index < 4; index += 1) {
      const drop = (game.elapsed * 1.4 + index / 4) % 1;
      ctx.fillStyle = "rgba(255,170,110," + (1 - drop).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(spot.x + Math.sin(index * 2.3) * 6, spot.y + drop * 40, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// Деревенский дом: стены, двускатная крыша с коньком и труба.
function drawHouse(obstacle) {
  if (game.map.theme.style === "desert") {
    drawAdobe(obstacle);
    return;
  }
  if (game.map.theme.style === "winter") {
    drawCabin(obstacle);
    return;
  }
  const { x, y, w, h } = obstacle;
  const tone = obstacle.tone || 0;
  const roof = tone < 0.34 ? "#b5523f" : tone < 0.67 ? "#5d7396" : "#7c6a4a";
  const roofDark = tone < 0.34 ? "#8e3d30" : tone < 0.67 ? "#465a78" : "#5f5036";
  ctx.fillStyle = "rgba(0,0,0,.32)";
  ctx.fillRect(x + 7, y + 10, w, h);
  toonRect(x, y, w, h, 4, "#d8c49a");
  const inset = 5;
  const horizontal = w >= h;
  ctx.fillStyle = roof;
  ctx.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  ctx.fillStyle = roofDark;
  if (horizontal) ctx.fillRect(x + inset, y + h / 2, w - inset * 2, h / 2 - inset);
  else ctx.fillRect(x + w / 2, y + inset, w / 2 - inset, h - inset * 2);
  ctx.strokeStyle = "rgba(0,0,0,.25)";
  ctx.lineWidth = 1.5;
  const length = horizontal ? h : w;
  for (let offset = inset + 9; offset < length - inset; offset += 9) {
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(x + inset, y + offset);
      ctx.lineTo(x + w - inset, y + offset);
    } else {
      ctx.moveTo(x + offset, y + inset);
      ctx.lineTo(x + offset, y + h - inset);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = "#f1e3c4";
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (horizontal) {
    ctx.moveTo(x + inset, y + h / 2);
    ctx.lineTo(x + w - inset, y + h / 2);
  } else {
    ctx.moveTo(x + w / 2, y + inset);
    ctx.lineTo(x + w / 2, y + h - inset);
  }
  ctx.stroke();
  toonRect(x + w * 0.72, y + h * 0.16, 12, 12, 2, "#8b8f96", 2.5);
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 3;
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
}

// Глинобитный дом пустыни: плоская крыша с бортиком, люк и бочка с водой.
function drawAdobe(obstacle) {
  const { x, y, w, h } = obstacle;
  const tone = obstacle.tone || 0;
  const wall = tone < 0.5 ? "#d9a86c" : "#cf9a62";
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 7, y + 10, w, h);
  toonRect(x, y, w, h, 6, wall);
  ctx.fillStyle = "rgba(120,70,30,.25)";
  ctx.fillRect(x + 7, y + 7, w - 14, h - 14);
  ctx.fillStyle = tone < 0.5 ? "#e8bf86" : "#e0b47c";
  ctx.fillRect(x + 9, y + 9, w - 18, h - 18);
  toonRect(x + w * 0.18, y + h * 0.22, 16, 14, 2, "#8a5a32", 2);
  toonCircle(x + w * 0.75, y + h * 0.66, 7, "#6c8fa8", 2.5);
  ctx.fillStyle = "rgba(255,255,255,.3)";
  ctx.fillRect(x + 4, y + 3, w - 8, 3);
  if (tone > 0.3) {
    // Навес из ткани
    ctx.fillStyle = tone > 0.65 ? "#c8504a" : "#4a7ea8";
    ctx.fillRect(x + w * 0.45, y + h - 6, w * 0.4, 10);
    ctx.fillStyle = "rgba(255,255,255,.25)";
    for (let stripe = 0; stripe < 4; stripe += 1) ctx.fillRect(x + w * 0.45 + stripe * w * 0.1, y + h - 6, w * 0.05, 10);
  }
}

function drawCrate(obstacle) {
  const { x, y, w, h } = obstacle;
  const ratio = obstacle.health / (obstacle.breakable ? obstacle.maxHealth : COVER_MAX_HEALTH);
  const fill = ratio > 2 / 3 ? "#c8924f" : ratio > 1 / 3 ? "#a87a42" : "#86603a";
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 4, y + 6, w, h);
  toonRect(x, y, w, h, 3, fill);
  ctx.save();
  toonPath(x, y, w, h, 3);
  ctx.clip();
  ctx.fillStyle = "rgba(255,236,200,.3)";
  ctx.fillRect(x, y, w, 4);
  ctx.strokeStyle = "rgba(70,40,16,.6)";
  ctx.lineWidth = 2;
  const horizontal = w >= h;
  const length = horizontal ? w : h;
  const step = Math.min(w, h);
  for (let offset = 0; offset < length - 1; offset += step) {
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(x + offset + 3, y + 3);
      ctx.lineTo(x + Math.min(offset + step, w) - 3, y + h - 3);
    } else {
      ctx.moveTo(x + 3, y + offset + 3);
      ctx.lineTo(x + w - 3, y + Math.min(offset + step, h) - 3);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawWalls(camera) {
  const margin = 60;
  const left = camera.x - margin;
  const top = camera.y - margin;
  const right = camera.x + camera.width + margin;
  const bottom = camera.y + camera.height + margin;
  const trees = [];
  let shown = 0; // сколько препятствий на экране — для счётчика кадров (?debug=perf)
  for (const obstacle of game.obstacles) {
    if (obstacle.x > right || obstacle.y > bottom || obstacle.x + obstacle.w < left || obstacle.y + obstacle.h < top) continue;
    shown += 1;
    if (obstacle.owner || obstacle.kind === "water" || obstacle.kind === "cliff" || obstacle.kind === "void" || obstacle.kind === "caveRock" || obstacle.kind === "passBed") continue; // насыпь перевала рисует render-pass.js
    if (game.map.ride && drawRideWall(ctx, obstacle, factoryClock())) continue; // состав лесовозов (js/render-boss-forest.js)
    if (game.map.shaft && drawShaftWall(ctx, obstacle)) continue; // шахта «Наковальни» (js/render-boss-desert.js)
    if (game.map.roof && drawRoofWall(ctx, obstacle, factoryClock())) continue;
    if (obstacle.kind === "gorgeRim") continue; // края ущелья рисует drawGorgeRims
    if (obstacle.lamp != null && game.map.lampPosts) {
      drawLampPost(ctx, game.map, game.bossFx, game.boss, factoryClock(), obstacle); // прожектор «Метели» (js/render-boss-winter.js)
      continue;
    }
    if (obstacle.kind === "cactus") {
      drawCactus(obstacle);
      continue;
    }
    if (obstacle.kind === "palm") {
      trees.push(obstacle);
      continue;
    }
    if (game.map.theme.style === "sim" && (obstacle.kind === "house" || obstacle.kind === "wall") && !obstacle.destructible) {
      drawSimBlock(ctx, obstacle, game.elapsed, Boolean(game.map.pixel), game.map.ghosts ? simWallTint(obstacle, factoryClock()) : 0);
      continue;
    }
    if (obstacle.kind === "house") {
      drawBreakable(obstacle, (house) => {
        if (game.map.theme.style === "factory") drawWorkshop(ctx, house);
        else drawHouse(house);
      });
      continue;
    }
    if (obstacle.kind === "elderTree") {
      // Старшая ёлка ночного леса: пока погасшая (огни зажигаются в конце сцены — этап R11)
      // Огни ёлки: вспыхивают после последнего выстрела (последний элемент game.puzzle, js/boiler.js)
      const flare = game.puzzle && game.puzzle.length > game.map.forest.candles.length + 1 ? game.puzzle[game.puzzle.length - 1] : 0;
      drawElderTree(ctx, obstacle, game.map.forest.tree, flare, game.elapsed);
      continue;
    }
    if (obstacle.kind === "belfry") {
      const me = game.player;
      drawBelfry(ctx, obstacle, game.elapsed, Boolean(me && me.moduleId === "groupBell" && !(me.moduleCooldown > 0)));
      continue;
    }
    if (obstacle.kind === "pipe") {
      drawPipe(ctx, obstacle);
      continue;
    }
    if (obstacle.kind === "lava") {
      drawLava(ctx, obstacle, camera, factoryClock());
      continue;
    }
    if (obstacle.kind === "gate") {
      if (game.map.theme.festive) drawFestiveGate(obstacle);
      else drawGate(ctx, obstacle);
      continue;
    }
    if (obstacle.kind === "wall" && !obstacle.destructible && game.map.theme.style === "factory") {
      drawFactoryWall(ctx, obstacle);
      continue;
    }
    if (obstacle.kind === "dome") {
      drawDome(obstacle);
      continue;
    }
    if (obstacle.kind === "xmasTree") {
      // Ёлка карты тоже зажигается на победе (C4: хутор Ольховка)
      drawBigTree(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, obstacle.w, false, 0, treeLit());
      continue;
    }
    if (obstacle.kind === "tree") {
      trees.push(obstacle);
      continue;
    }
    if (obstacle.kind === "rock") {
      drawRock(obstacle);
      continue;
    }
    if (obstacle.kind === "log") {
      drawLog(obstacle);
      continue;
    }
    if (obstacle.kind === "snowWall") {
      drawSnowWall(obstacle);
      continue;
    }
    if (obstacle.kind === "barrel") {
      drawBreakable(obstacle, drawFuelBarrel);
      continue;
    }
    if (obstacle.kind === "barricade") {
      drawBreakable(obstacle, drawBarricade);
      continue;
    }
    if (obstacle.kind === "fireworks") {
      drawBreakable(obstacle, drawFireworkStall);
      continue;
    }
    if (obstacle.kind === "logPile") {
      drawBreakable(obstacle, drawLogPile);
      continue;
    }
    if (obstacle.kind === "logJam") {
      drawLogJam(obstacle);
      continue;
    }
    if (obstacle.kind === "shutter") {
      drawShutter(obstacle);
      continue;
    }
    if (obstacle.kind === "rubble") {
      drawRubble(obstacle);
      continue;
    }
    // Куски поваленного дерева (B1) — невидимые: само дерево рисует drawFells
    if (obstacle.kind === "fellTree") continue;
    // Вагонетка на рельсах (G2) — ещё стоит
    if (obstacle.kind === "cart") {
      const spec = (game.map.carts || []).find((candidate) => candidate.id === obstacle.cart || "cart-" + candidate.id === obstacle.id);
      const angle = spec ? Math.atan2(spec.path[1].y - spec.path[0].y, spec.path[1].x - spec.path[0].x) : 0;
      drawCartBody(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, angle, 0);
      continue;
    }
    if (obstacle.kind === "breaker") {
      drawBreaker(obstacle);
      continue;
    }
    if (obstacle.kind === "railSwitch") {
      drawRailSwitch(obstacle);
      continue;
    }
    if (obstacle.kind === "cornice") {
      drawBreakable(obstacle, drawCornice);
      continue;
    }
    if (obstacle.kind === "carousel") {
      drawCarousel(obstacle);
      continue;
    }
    // Переезд под поездом (P1): препятствие невидимое — сам состав рисует drawTrains
    if (obstacle.kind === "trainBlock") continue;
    if (obstacle.kind === "crate") {
      if (game.map.theme.style === "sim") drawHoloCrate(ctx, obstacle, game.elapsed, (obstacle.health ?? COVER_MAX_HEALTH) / COVER_MAX_HEALTH);
      else drawBreakable(obstacle, drawCrate);
      continue;
    }
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.fillRect(obstacle.x + 4, obstacle.y + 6, obstacle.w, obstacle.h);
    if (obstacle.destructible) {
      const ratio = obstacle.health / COVER_MAX_HEALTH;
      const fill = ratio > 2 / 3 ? "#c0634a" : ratio > 1 / 3 ? "#9c4e3c" : "#7a3d32";
      toonRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 3, fill);
      ctx.save();
      toonPath(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 3);
      ctx.clip();
      ctx.fillStyle = "rgba(255,214,180,.28)";
      ctx.fillRect(obstacle.x, obstacle.y, obstacle.w, 4);
      ctx.strokeStyle = "rgba(40,16,12,.55)";
      ctx.lineWidth = 1.5;
      const horizontal = obstacle.w >= obstacle.h;
      const length = horizontal ? obstacle.w : obstacle.h;
      for (let offset = 13; offset < length; offset += 13) {
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(obstacle.x + offset, obstacle.y);
          ctx.lineTo(obstacle.x + offset, obstacle.y + obstacle.h);
        } else {
          ctx.moveTo(obstacle.x, obstacle.y + offset);
          ctx.lineTo(obstacle.x + obstacle.w, obstacle.y + offset);
        }
        ctx.stroke();
      }
      if (ratio <= 2 / 3) {
        ctx.strokeStyle = "rgba(20,8,6,.75)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(obstacle.x + obstacle.w * 0.3, obstacle.y);
        ctx.lineTo(obstacle.x + obstacle.w * 0.45, obstacle.y + obstacle.h * 0.6);
        ctx.lineTo(obstacle.x + obstacle.w * 0.6, obstacle.y + obstacle.h);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      toonRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 4, "#8a95a0");
      ctx.save();
      toonPath(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 4);
      ctx.clip();
      ctx.fillStyle = "rgba(235,242,248,.35)";
      ctx.fillRect(obstacle.x, obstacle.y, obstacle.w, 5);
      ctx.fillStyle = "rgba(0,0,0,.14)";
      ctx.fillRect(obstacle.x, obstacle.y + obstacle.h - 5, obstacle.w, 5);
      ctx.restore();
    }
  }
  perfCount("obstaclesShown", shown);
  return trees;
}

// Потайной ход в изгороди (js/arenas.js): только кроны — препятствием не считаются, танк под ними скрыт
function visibleSecretTrees(camera) {
  return game.map.secretTrees.filter((tree) => tree.x + tree.w > camera.x - 60 && tree.x < camera.x + camera.width + 60 &&
    tree.y + tree.h > camera.y - 60 && tree.y < camera.y + camera.height + 60);
}

function drawTrees(trees) {
  for (const tree of trees) drawBreakable(tree, tree.kind === "palm" ? drawPalm : drawTree);
}

// --- Флаги, точки, бонусы ---
function drawFlagBase(flag) {
  if (game.map.torch) return; // «Звёзды на холмах»: огонь берут у костра или у звезды, круга базы нет
  const palette = game.teams[flag.team].palette;
  ctx.fillStyle = "rgba(12,21,18,.75)";
  ctx.beginPath();
  ctx.arc(flag.home.x, flag.home.y + 8, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = palette.flag;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawFlagShape(x, y, palette, scale = 1.5, wave = 0) {
  // На заводе крадут не знамя, а ключ-перфокарту
  if (game.map && game.map.theme.style === "factory") {
    drawKeyCard(ctx, x, y, scale / 1.5, game.elapsed);
    return;
  }
  if (game.map && game.map.torch) {
    drawTorch(x, y, scale);
    return;
  }
  const groundY = y + 8;
  const poleTop = groundY - 29 * scale;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath();
  ctx.ellipse(x + 3, groundY + 2, 10 * scale, 4 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = "round";
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 3 * scale + 3;
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.lineTo(x, poleTop);
  ctx.stroke();
  ctx.strokeStyle = "#e7eceb";
  ctx.lineWidth = 3 * scale;
  ctx.stroke();
  ctx.lineCap = "butt";
  const flutter = Math.sin(game.elapsed * 6 + wave) * 2 * scale;
  ctx.beginPath();
  ctx.moveTo(x + scale, poleTop);
  ctx.quadraticCurveTo(x + 10 * scale, poleTop + 2 * scale + flutter, x + 20 * scale, poleTop + 6 * scale);
  ctx.quadraticCurveTo(x + 10 * scale, poleTop + 10 * scale + flutter, x + scale, poleTop + 13 * scale);
  ctx.closePath();
  ctx.fillStyle = palette.flag;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
}

// Огонь для звёзд («Звёзды на холмах», js/frames.js): факел на древке, пламя колышется
function drawTorch(x, y, scale = 1.5) {
  const top = y - 14 * scale;
  softGlow(x, top - 6 * scale, 34 * scale, "#ff9f43");
  ctx.lineCap = "round";
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 4 * scale + 3;
  ctx.beginPath();
  ctx.moveTo(x, y + 8);
  ctx.lineTo(x, top);
  ctx.stroke();
  ctx.strokeStyle = "#9a6a3c";
  ctx.lineWidth = 4 * scale;
  ctx.stroke();
  ctx.lineCap = "butt";
  for (const [size, color] of [[1, "#ff5d3c"], [0.72, "#ff9f43"], [0.42, "#fff1a8"]]) {
    const height = 20 * scale * size * (1 + 0.15 * Math.sin(game.elapsed * 13 + size * 5));
    const width = 8 * scale * size;
    const sway = Math.sin(game.elapsed * 8) * 3 * scale;
    ctx.beginPath();
    ctx.moveTo(x - width, top);
    ctx.quadraticCurveTo(x - width, top - height * 0.6, x + sway, top - height);
    ctx.quadraticCurveTo(x + width, top - height * 0.6, x + width, top);
    ctx.quadraticCurveTo(x, top + width * 0.9, x - width, top);
    ctx.fillStyle = color;
    ctx.fill();
    if (size === 1) {
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
    }
  }
}

// Сигнальная звезда на холме: тёмная — серая, зажжённая — золотая, мерцает
function drawHillStar(point) {
  const lit = point.owner === 0;
  if (lit) softGlow(point.x, point.y, 95 + Math.sin(game.elapsed * 3 + point.x) * 10, "#ffd15f");
  ctx.beginPath();
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + index * Math.PI / 5;
    const r = index % 2 ? 15 : 34;
    ctx.lineTo(point.x + Math.cos(angle) * r, point.y + Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.fillStyle = lit ? "#ffd15f" : "#7f8a9c";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
}

function drawPoints() {
  for (const point of game.points) {
    const owner = point.owner >= 0 ? game.teams[point.owner].palette : null;
    const capturing = point.capturingTeam >= 0 ? game.teams[point.capturingTeam].palette : null;
    ctx.beginPath();
    ctx.arc(point.x, point.y, point.radius, 0, Math.PI * 2);
    ctx.fillStyle = owner ? owner.zone.replace(/[\d.]+\)$/, ".22)") : "rgba(255,255,255,.06)";
    ctx.fill();
    ctx.setLineDash(point.contested ? [4, 6] : [12, 8]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = owner ? owner.color : "rgba(255,255,255,.4)";
    ctx.stroke();
    ctx.setLineDash([]);
    if (capturing && point.progress > 0 && point.progress < 1) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.radius - 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * point.progress);
      ctx.lineWidth = 7;
      ctx.strokeStyle = capturing.color;
      ctx.stroke();
    }
    if (game.map.torch) drawHillStar(point);
    else toonCircle(point.x, point.y, 20, owner ? owner.color : "#d9e2e0");
    toonText(point.id, point.x, point.y + 8, 22, "#ffffff", 900);
  }
}

function drawPickups() {
  for (const pickup of game.pickups) {
    if (!pickup.active) continue;
    // Выпавший бонус (×4): перед тем как пропасть, мигает
    if (pickup.drop && pickup.expires - game.elapsed < QUAD.blink && Math.sin(game.elapsed * 18) < 0) continue;
    const info = PICKUPS[pickup.type];
    const bob = Math.sin(game.elapsed * 3 + pickup.x) * 3;
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(pickup.x + 2, pickup.y + 14, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    softGlow(pickup.x, pickup.y + bob, 29, info.color);
    toonRect(pickup.x - 15, pickup.y - 15 + bob, 30, 30, 8, info.color);
    toonRect(pickup.x - 11, pickup.y - 12 + bob, 22, 6, 3, "rgba(255,255,255,.45)", 0);
    toonText(info.short, pickup.x, pickup.y + 7 + bob, 17, "#ffffff", 900);
  }
}

// --- Дроны-помощники (js/helpdrones.js): летают над всем, видны и ночью ---
function drawHelpDrones() {
  if (!game.helpDrones.length && !game.beams.some((beam) => beam.heal)) return;
  ctx.save();
  // Лучи лечения: зелёный пунктир с бегущими штрихами
  ctx.lineCap = "round";
  for (const beam of game.beams) {
    if (!beam.heal) continue;
    const alpha = Math.max(0, beam.life / beam.maxLife);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = beam.color || "#7dffb0";
    ctx.globalAlpha = alpha * 0.35;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(beam.startX, beam.startY);
    ctx.lineTo(beam.endX, beam.endY);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#f4fff8";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -game.elapsed * 80;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  for (const drone of game.helpDrones) drawHelpDrone(drone);
  ctx.restore();
}

function drawHelpDrone(drone) {
  const spec = HELP_DRONES[drone.kind];
  const waiting = !drone.owner.alive;
  const bob = Math.sin(game.elapsed * 4 + drone.slot * 1.7) * 2.5;
  const x = drone.x;
  const y = drone.y + bob;
  ctx.save();
  ctx.globalAlpha = waiting ? 0.45 : 1;
  // Тень на земле
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.beginPath();
  ctx.ellipse(x + 6, drone.y + 20, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Четыре винта на лучах
  const spin = game.elapsed * 40;
  for (let arm = 0; arm < 4; arm += 1) {
    const angle = Math.PI / 4 + arm * Math.PI / 2;
    const rx = x + Math.cos(angle) * 12;
    const ry = y + Math.sin(angle) * 12;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(rx, ry);
    ctx.stroke();
    ctx.fillStyle = "rgba(230,240,250,.35)";
    ctx.beginPath();
    ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const blade = spin + arm;
    ctx.moveTo(rx - Math.cos(blade) * 6, ry - Math.sin(blade) * 6);
    ctx.lineTo(rx + Math.cos(blade) * 6, ry + Math.sin(blade) * 6);
    ctx.stroke();
  }
  // Корпус цвета хозяина с полосой вида дрона
  toonCircle(x, y, 8.5, drone.owner.palette ? drone.owner.palette.color : "#59baff", 2.5);
  if (drone.kind === "medic") {
    toonRect(x - 1.6, y - 5, 3.2, 10, 1, "#ffffff", 0);
    toonRect(x - 5, y - 1.6, 10, 3.2, 1, "#ffffff", 0);
  } else if (drone.kind === "scout") {
    // Сыч: два больших глаза
    toonCircle(x - 3.4, y - 0.5, 3.4, "#fff6c8", 1.5);
    toonCircle(x + 3.4, y - 0.5, 3.4, "#fff6c8", 1.5);
    toonCircle(x - 3.4, y - 0.5, 1.4, "#151722", 0);
    toonCircle(x + 3.4, y - 0.5, 1.4, "#151722", 0);
  } else if (drone.kind === "interceptor") {
    // Сбиватель: красная линза-излучатель
    toonCircle(x, y, 4.6, "#2a2f3c", 0);
    toonCircle(x, y, 2.8, spec.color, 0);
  } else if (drone.kind === "shield") {
    // Щитоносец: голубое кольцо
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, 4.6, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Пушечка смотрит туда, куда стрелял
    toonRect(x - 2, y - 2, 4, 4, 1.5, "#2a2f3c", 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(drone.aimY, drone.aimX));
    toonRect(3, -1.8, 9, 3.6, 1.2, "#4a5162", 1.5);
    ctx.restore();
  }
  // Огонёк: мигает при выстреле или лечении
  softGlow(x, y - 9, drone.blink > 0 ? 18 : 10, spec.color);
  toonCircle(x, y - 9, drone.blink > 0 ? 3.2 : 2.2, spec.color, 0);
  ctx.restore();
}

// --- Танки ---
function drawTankTracks(phase) {
  for (const top of [-23, 12]) {
    toonRect(-24, top, 48, 11, 4, "#2e3342");
    ctx.save();
    toonPath(-22, top + 2, 44, 7, 3);
    ctx.clip();
    ctx.strokeStyle = "#4e566c";
    ctx.lineWidth = 2;
    const offset = ((phase % 7) + 7) % 7;
    for (let x = -29 + offset; x < 26; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, top + 1);
      ctx.lineTo(x, top + 10);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawTankBarrel(actor, bodyColor) {
  const recoil = actor.recoil * 4;
  if (actor.weaponId === "tweens") {
    [-9, 3].forEach((y, index) => {
      const kick = (actor.barrelSide === (index === 0 ? -1 : 1)) ? recoil : 0;
      toonRect(3 - kick, y, 29, 6, 2.5, bodyColor);
      toonRect(26 - kick, y - 1.5, 8, 9, 2.5, TOON_OUTLINE, 0);
    });
  } else if (actor.weaponId === "scatter") {
    // Короткий толстый ствол с раструбом
    toonRect(3 - recoil, -7, 22, 14, 3.5, bodyColor);
    toonRect(22 - recoil, -10, 9, 20, 3, TOON_OUTLINE, 0);
    toonRect(23 - recoil, -8, 6, 16, 2, "#4a4f5e", 0);
  } else if (actor.weaponId === "mortar") {
    // Мортира: широкая короткая труба на станине
    toonRect(-2, -10, 14, 20, 4, "#3a4052");
    toonRect(6 - recoil, -9, 20, 18, 6, bodyColor);
    toonCircle(24 - recoil, 0, 8, TOON_OUTLINE, 0);
    toonCircle(24 - recoil, 0, 5.5, "#2a2f3c", 0);
  } else if (actor.weaponId === "torch") {
    // Баллон и сопло
    toonRect(-4, -12, 16, 8, 3.5, "#c8553d");
    toonRect(3 - recoil, -4, 27, 8, 3, "#5a606e");
    toonRect(27 - recoil, -6, 7, 12, 2.5, "#ffb347");
    if (actor.controls && actor.controls.fire && actor.ammo > 0 && actor.reloadTimer === 0) {
      toonCircle(37 - recoil, 0, 4 + Math.random() * 2, "#ffd36b", 0);
    }
  } else if (actor.weaponId === "bouncer") {
    toonRect(3 - recoil, -5, 31, 10, 4, bodyColor);
    for (const x of [12, 20, 28]) toonRect(x - recoil, -6.5, 3, 13, 1.5, "#ffd15f", 2);
  } else if (actor.weaponId === "hornet") {
    // Две ракетные кассеты
    for (const y of [-11, 2]) {
      toonRect(1 - recoil, y, 26, 9, 2.5, "#4a5162");
      toonCircle(27 - recoil, y + 4.5, 3.5, actor.ammo > 0 ? "#ff6a4d" : "#3a3f4c", 2);
    }
  } else if (actor.weaponId === "tesla") {
    toonRect(3 - recoil, -4, 26, 8, 3, "#3a4052");
    softGlow(14 - recoil, 0, 17, "#7fe0ff");
    softGlow(31 - recoil, 0, 16, "#7fe0ff");
    toonCircle(14 - recoil, 0, 6, "#5fc8ff", 2);
    toonCircle(31 - recoil, 0, 5 + Math.sin(game.elapsed * 30) * 0.8, "#d6f6ff", 2);
  } else if (actor.weaponId === "shredder") {
    // Пулемёт Гатлинга: шесть стволов по кругу; сверху видно, как они проворачиваются вокруг оси
    const spin = actor.spin || 0;
    const now = game.elapsed;
    actor.barrelPhase = ((actor.barrelPhase || 0) + spin * Math.max(0, now - (actor.barrelTime ?? now)) * 34) % (Math.PI * 2);
    actor.barrelTime = now;
    const kick = recoil * 0.3;
    toonRect(-1, -9, 15, 18, 4, "#3a4052");
    const barrels = [];
    for (let index = 0; index < 6; index += 1) {
      const angle = actor.barrelPhase + index * Math.PI / 3;
      barrels.push({ y: Math.sin(angle) * 5.5, depth: Math.cos(angle) });
    }
    barrels.sort((a, b) => a.depth - b.depth);
    // Нагрев: стволы краснеют от 40% и раскаляются к 100%
    const glow = Math.max(0, Math.min(1, ((actor.heat || 0) - 0.4) / 0.6));
    for (const barrel of barrels) {
      const shade = barrel.depth > 0.3 ? "#8a93a6" : barrel.depth > -0.3 ? "#6a7286" : "#4b5263";
      toonRect(10 - kick, barrel.y - 1.8, 26, 3.6, 1.6, glow > 0 ? mixColor(shade, "#ff5a2e", glow * 0.85) : shade, 1.5);
    }
    toonRect(12 - kick, -8, 4, 16, 1.5, "#2a2f3c", 0);
    toonRect(29 - kick, -8, 4, 16, 1.5, "#2a2f3c", 0);
    if (spin > 0.6) {
      ctx.save();
      ctx.globalAlpha = (spin - 0.6) * 1.2;
      toonRect(14 - kick, -6.5, 20, 13, 3, "rgba(200,210,230,.35)", 0);
      ctx.restore();
    }
  } else if (actor.weaponId === "mender") {
    // Ремонтный луч: белый ствол-излучатель с зелёным крестом и светящимся наконечником
    toonRect(3 - recoil, -5, 27, 10, 4, "#eef3f6");
    toonRect(12 - recoil, -1.5, 9, 3, 0, "#3fcf86", 0);
    toonRect(15 - recoil, -4.5, 3, 9, 0, "#3fcf86", 0);
    softGlow(31 - recoil, 0, 15, "#7dffb0");
    toonCircle(31 - recoil, 0, 4.5 + Math.sin(game.elapsed * 8) * 0.6, "#b8ffd6", 2);
  } else if (actor.weaponId === "railgun") {
    toonRect(2 - recoil, -4.5, 40, 9, 3, "#3a4052");
    for (const x of [15, 23, 31]) softGlow(x + 2 - recoil, 0, 14, "#49eaff");
    softGlow(41.5 - recoil, 0, 12, "#49eaff");
    for (const x of [15, 23, 31]) toonRect(x - recoil, -6.5, 4, 13, 1.5, "#69e9ff", 2);
    toonRect(38 - recoil, -3.5, 7, 7, 2, "#c8faff", 2);
  } else {
    toonRect(3 - recoil, -5.5, 31, 11, 3.5, bodyColor);
    toonRect(26 - recoil, -7, 10, 14, 3, TOON_OUTLINE, 0);
  }
}

// Лазер наведения Ракетницы: красный луч до цели (или стены), на цели — кольцо захвата, заполняется по мере
// наведения; почти готово — мигает. Видят все: цель должна успеть уйти.
function drawLockLaser(actor) {
  const weapon = weaponOf(actor);
  if (!weapon.lockOn || !actor.lockActive) return;
  const lock = weapon.lockOn;
  const progress = actor.lockProgress || 0;
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + actor.aimX * tip;
  const originY = actor.y + actor.aimY * tip;
  const target = laserTarget(actor, lock.range);
  const length = target
    ? Math.max(0, (target.x - originX) * actor.aimX + (target.y - originY) * actor.aimY)
    : castRay(originX, originY, actor.aimX, actor.aimY, lock.range, tierOf(actor)).distance;
  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.lineTo(originX + actor.aimX * length, originY + actor.aimY * length);
  ctx.strokeStyle = "#ff2a2a";
  ctx.globalAlpha = (0.55 + progress * 0.4) * 0.3;
  ctx.lineWidth = 7 + progress * 1.5;
  ctx.stroke();
  ctx.strokeStyle = "#ff4d4d";
  ctx.globalAlpha = 0.55 + progress * 0.4;
  ctx.lineWidth = 1.5 + progress * 1.5;
  ctx.stroke();
  if (target) {
    const ring = target.radius + 14;
    const blink = progress > 0.75 && Math.floor(game.elapsed * 8) % 2 === 0;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(target.x, target.y, ring, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = blink ? 0.5 : 1;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(target.x, target.y, ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.stroke();
    // Уголки прицела сходятся к цели по мере наведения
    const corner = ring + 14 - progress * 10;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2.5;
    for (let index = 0; index < 4; index += 1) {
      const angle = Math.PI / 4 + index * Math.PI / 2 + game.elapsed * 1.5;
      const cx = target.x + Math.cos(angle) * corner;
      const cy = target.y + Math.sin(angle) * corner;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, angle + Math.PI - 0.7, angle + Math.PI + 0.7);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = "#ff8080";
    ctx.beginPath();
    ctx.arc(originX + actor.aimX * length, originY + actor.aimY * length, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLaserSight(actor) {
  drawLockLaser(actor);
  if (actor.chargeTimer <= 0) return;
  const weapon = weaponOf(actor);
  const progress = 1 - actor.chargeTimer / weapon.charge;
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + actor.aimX * tip;
  const originY = actor.y + actor.aimY * tip;
  const ray = castRay(originX, originY, actor.aimX, actor.aimY, weapon.range, tierOf(actor));
  ctx.save();
  ctx.globalAlpha = 0.25 + progress * 0.55;
  ctx.strokeStyle = actor.palette.light;
  ctx.lineWidth = 1.5 + progress * 2;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -game.elapsed * 60;
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.lineTo(originX + actor.aimX * ray.distance, originY + actor.aimY * ray.distance);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.5 + progress * 0.5;
  ctx.fillStyle = "#e8fdff";
  softGlow(originX + actor.aimX * 6, originY + actor.aimY * 6, 11 + progress * 19, "#4beaff");
  ctx.beginPath();
  ctx.arc(originX + actor.aimX * 6, originY + actor.aimY * 6, 3 + progress * 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Мортира у своего игрока: круг дальности (и мёртвая зона вблизи) и точка, куда упадёт мина.
function drawMortarRange(actor) {
  if (!actor.alive || !actor.controls) return;
  const weapon = weaponOf(actor);
  if (!weapon.lob) return;
  const reach = weapon.range * (actor.anchored ? MODULES.anchor.reach : 1);
  const dx = actor.controls.aimX - actor.x;
  const dy = actor.controls.aimY - actor.y;
  const aim = Math.hypot(dx, dy) || 1;
  const distance = Math.max(weapon.minRange, Math.min(reach, aim));
  const landX = actor.x + dx / aim * distance;
  const landY = actor.y + dy / aim * distance;
  ctx.save();
  ctx.strokeStyle = actor.palette.light;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.28;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(actor.x, actor.y, reach, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.16;
  ctx.setLineDash([5, 8]);
  ctx.beginPath();
  ctx.arc(actor.x, actor.y, weapon.minRange, 0, Math.PI * 2);
  ctx.stroke();
  // Куда упадёт: перекрестье и круг взрыва
  ctx.setLineDash([]);
  ctx.globalAlpha = actor.reloadTimer > 0 ? 0.25 : 0.55;
  ctx.beginPath();
  ctx.arc(landX, landY, weapon.splash, 0, Math.PI * 2);
  ctx.moveTo(landX - 10, landY);
  ctx.lineTo(landX + 10, landY);
  ctx.moveTo(landX, landY - 10);
  ctx.lineTo(landX, landY + 10);
  ctx.stroke();
  ctx.restore();
}

// Невидимка (ассасин команды, js/minibosses.js): врагу не рисуем, своим — полупрозрачный
function drawActor(actor) {
  if (!actor.alive) return;
  // Провал пола (финал «Завода»): танк отряда над ямой мельчает, темнеет и исчезает
  const fall = actor.team === 0 && actor.kind === "tank" ? floorFall(game.floorDrop, actor.x, actor.y) : null;
  if (fall !== null) {
    if (fall >= 1) return;
    const size = 1 - fall * 0.85;
    ctx.save();
    ctx.globalAlpha = 1 - fall * 0.6;
    ctx.translate(actor.x, actor.y);
    ctx.rotate(fall * 1.4);
    ctx.scale(size, size);
    ctx.translate(-actor.x, -actor.y);
    drawActorBody(actor);
    ctx.restore();
    return;
  }
  // Полынья (I2): танк уходит под лёд — мельчает, синеет и пропадает (у гостя — по sinkId полыньи)
  const hole = sinkHole(actor);
  if (hole) {
    const sinking = Math.min(1, Math.max(0, (game.elapsed - hole.at) / SINK_SECONDS));
    if (sinking >= 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - sinking * 0.8;
    // Тонет посреди полыньи (у гостя снимок может отставать — ставим в центр проруби)
    ctx.translate(hole.x, hole.y);
    ctx.rotate(Math.sin(game.elapsed * 10) * 0.12 * (1 - sinking));
    ctx.scale(1 - sinking * 0.6, 1 - sinking * 0.6);
    ctx.translate(-actor.x, -actor.y);
    drawActorBody(actor);
    ctx.restore();
    return;
  }
  if (actor.stunned) {
    drawActorBody(actor);
    drawStunStars(actor);
    return;
  }
  // Уровень «Снежки»: замёрзший танк — во льду, пока не оттает
  if (actor.frozen > 0) {
    drawActorBody(actor);
    drawIceBlock(actor);
    return;
  }
  if (!actor.cloaked) return drawActorBody(actor);
  if (hiddenFromMe(actor)) return;
  ctx.save();
  ctx.globalAlpha = 0.4;
  drawActorBody(actor);
  ctx.restore();
}

// Башня поверх вагона или паровоза бронепоезда: рисуем как турель, не крупнее обычной
function turretOverlay(actor) {
  const { kind, scale } = actor;
  actor.kind = "turret";
  actor.scale = Math.min(scale, 1.1);
  drawActorBody(actor);
  actor.kind = kind;
  actor.scale = scale;
}

function drawActorBody(actor) {
  if (actor.kind === "keep") {
    drawKeep(actor);
    return;
  }
  if (actor.kind === "depot") {
    drawDepot(actor);
    return;
  }
  if (actor.kind === "console") {
    drawConsole(ctx, actor, game.elapsed);
    return;
  }
  if (actor.kind === "truck" || actor.kind === "oreTruck") {
    drawTruck(actor);
    return;
  }
  if (actor.kind === "drill") {
    drawDrill(actor);
    return;
  }
  if (actor.kind === "generator") {
    drawGenerator(actor);
    return;
  }
  // «Лесной Дредноут» (js/render-boss-forest.js): он сам, дизели и брёвна его состава
  if (actor.kind === "boss") {
    const mode = actor.bossState ? actor.bossState.mode : "";
    if (mode === "hidden") drawLurker(ctx, actor, game.elapsed);
    else drawDreadnought(ctx, actor, game.elapsed, mode);
    if (actor.burnTimer > 0) drawBurning(actor);
    return;
  }
  if (actor.kind === "mainGun") {
    drawMainGun(ctx, actor, game.elapsed, actor.bossState ? actor.bossState.mode : "");
    return;
  }
  if (actor.kind === "diesel") {
    drawDiesel(ctx, actor, factoryClock());
    return;
  }
  if (actor.kind === "rollLog") {
    drawRollLog(ctx, actor);
    return;
  }
  if (actor.kind === "sboy") {
    drawSboyCore(ctx, actor, game.elapsed, actor.hitFlash > 0);
    return;
  }
  if (actor.kind === "memory") {
    drawMemoryMachine(ctx, actor, game.elapsed);
    return;
  }
  if (actor.kind === "radio") {
    drawRadio(actor);
    return;
  }
  if (actor.kind === "drone") {
    drawDrone(actor);
    return;
  }
  if (actor.kind === "queen") {
    // Поднимается из купола (L2): сначала маленькая и прозрачная — «далеко внизу», потом во весь рост
    const rise = queenRise();
    if (rise <= 0) return;
    const leaving = queenLeaving(game.bossFx, factoryClock());
    if (leaving > 0) {
      // Конец сцены 1 «Метели»: уходит вверх и тает в снегу
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - leaving * 1.1);
      ctx.translate(actor.x + leaving * 260, actor.y - leaving * leaving * 620);
      ctx.scale(1 + leaving * 0.9, 1 + leaving * 0.9);
      ctx.translate(-actor.x, -actor.y);
      drawQueen(actor);
      ctx.restore();
    } else if (rise >= 1) drawQueen(actor);
    else {
      const scale = 0.3 + 0.7 * rise;
      ctx.save();
      ctx.globalAlpha = Math.min(1, rise * 2.5);
      ctx.translate(actor.x, actor.y);
      ctx.scale(scale, scale);
      ctx.translate(-actor.x, -actor.y);
      drawQueen(actor);
      ctx.restore();
    }
    return;
  }
  if (actor.kind === "fort") {
    // Туннели (N3, js/anvil.js): форт оседает в провал — меньше, ниже, дрожит и тает
    const sink = fortSink(game.anvil, game.elapsed);
    if (sink > 0) {
      const scale = 1 - sink * 0.55;
      ctx.save();
      ctx.globalAlpha = 1 - sink * 0.7;
      ctx.translate(actor.x + Math.sin(game.elapsed * 43) * 4 * (1 - sink * 0.5), actor.y + sink * 34);
      ctx.scale(scale, scale);
      ctx.translate(-actor.x, -actor.y);
      drawFort(actor);
      ctx.restore();
      return;
    }
    drawFort(actor);
    return;
  }
  if (actor.kind === "pillar") {
    drawPillar(ctx, actor, game.elapsed);
    return;
  }
  if (actor.kind === "forge") {
    drawGorn(ctx, actor, game.elapsed);
    return;
  }
  if (actor.kind === "snowman") {
    drawSnowman(actor);
    return;
  }
  if (actor.kind === "sleigh") {
    drawSleigh(actor);
    return;
  }
  if (actor.kind === "boiler") {
    // Жар котла гаснет вместе с гирляндами (сцена 4 «Рождества») или огнями леса (сцена 5: game.puzzle[0] из lights)
    const total = game.map.boiler ? game.map.boiler.garlands.length : game.map.forest ? game.map.forest.lights : 1;
    const lit = game.puzzle ? game.puzzle[0] : total;
    drawBoilerLoco(ctx, actor, game.elapsed, Math.max(0.1, lit / total));
    if (actor.domed) {
      // Ледяной щит снеговиков (сцена 5): урон не проходит, пока они живы
      ctx.save();
      ctx.strokeStyle = "rgba(127,216,255," + (0.5 + Math.sin(game.elapsed * 6) * 0.2) + ")";
      ctx.fillStyle = "rgba(127,216,255,.12)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(actor.x, actor.y, actor.radius + 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    return;
  }
  if (actor.kind === "wagon") {
    drawWagon(actor);
    return;
  }
  if (PASS_KINDS.has(actor.kind)) {
    const targets = game.actors.filter((other) => other.alive && other.team === 0 && other.kind === "tank");
    const armored = game.actors.some((other) => other.alive && other.kind === "passWagon");
    drawPassFoe(ctx, actor, game.elapsed, { targets, speed: game.pass ? game.pass.speed : 0, armored, lights: game.pass ? game.pass.lights : true });
    return;
  }
  // DLC «Защитница Пустошей» (js/render-wastes.js): бронепоезд, «Бархан», зеркала-ловушки
  if (actor.kind === "trainCar") {
    drawTrainCar(ctx, actor, turretOverlay);
    return;
  }
  if (actor.kind === "trainLoco") {
    drawTrainLoco(ctx, actor, game.elapsed, turretOverlay);
    return;
  }
  if (actor.kind === "barkhan") {
    drawBarkhan(ctx, actor, game.elapsed);
    return;
  }
  if (actor.kind === "barkhanTrack") {
    drawBarkhanTrack(ctx, actor, game.elapsed);
    return;
  }
  if (actor.kind === "mirror") {
    drawMirror(ctx, actor, game.elapsed, game.wastesHits);
    return;
  }
  if (actor.kind === "fuel") {
    drawFuelTank(actor);
    return;
  }
  if (actor.kind === "ammo") {
    drawAmmoStack(actor);
    return;
  }
  if (actor.kind === "tank" && game.map.air) {
    // Погоня за «Метелью» (js/boss-winter.js): танк висит под грузовым дроном
    drawCarrier(ctx, actor, factoryClock());
    drawSideTank(actor);
    if (actor.burnTimer > 0) drawBurning(actor);
    drawModuleState(actor);
    return;
  }
  if ((actor.kind === "tank" || actor.kind === "turret") && sideAt(actor.x)) {
    // Гравитация вверх (финал «Завода»): танк стоит на потолке — рисуем вверх ногами
    if (game.gravityDir === -1 && actor.kind === "tank" && !actor.flying) {
      ctx.save();
      ctx.translate(actor.x, actor.y);
      ctx.scale(1, -1);
      ctx.translate(-actor.x, -actor.y);
      drawSideTank(actor);
      ctx.restore();
    } else drawSideTank(actor);
    if (actor.burnTimer > 0) drawBurning(actor);
    drawModuleState(actor);
    return;
  }
  const palette = actor.palette;
  const flashing = actor.hitFlash > 0;
  const bodyColor = flashing ? "#ffffff" : palette.color;

  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.scale(actor.scale, actor.scale);

  const solid = volumeOn(); // вид с объёмом (?view=volume): под верхом танка — боковые грани
  const deck = solid ? (actor.kind === "turret" ? PLATE : TRACKS + HULL) : 0;
  ctx.save();
  ctx.translate(solid ? 9 : 3, solid ? 5 : 7);
  ctx.rotate(actor.hullAngle);
  toonPath(-25, -24, 50, 48, 10);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fill();
  ctx.restore();
  // Прыжок: танк поднимается над своей тенью и чуть растёт
  const lift = actor.jumpLift || 0;
  if (lift > 0) {
    ctx.translate(0, -lift * 26);
    ctx.scale(1 + lift * 0.22, 1 + lift * 0.22);
  }

  if (actor.invulnerable > 0 && Math.floor(game.elapsed * 10) % 2 === 0) {
    ctx.strokeStyle = "rgba(245,248,255,.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (actor.slowTimer > 0 && !perfOff("rings")) {
    // Замедлен теслой — голубое кольцо с искрами (perfOff — выключено флажком счётчика кадров ?debug=perf)
    ctx.save();
    ctx.globalAlpha = Math.min(1, actor.slowTimer * 2) * 0.8;
    ctx.strokeStyle = "#8fe6ff";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = game.elapsed * 40;
    ctx.beginPath();
    ctx.arc(0, 0, 33, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (actor.buffs.quad > 0 || actor.buffs.damage > 0 || actor.buffs.speed > 0) {
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(game.elapsed * 10) * 0.15;
    ctx.strokeStyle = actor.buffs.quad > 0 ? PICKUPS.quad.color : actor.buffs.damage > 0 ? PICKUPS.damage.color : PICKUPS.speed.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.rotate(actor.hullAngle);
  if (actor.kind === "turret") {
    // Турель: бетонная восьмиугольная плита вместо гусениц.
    if (solid) {
      const plate = Array.from({ length: 8 }, (_, index) => {
        const angle = index * Math.PI / 4 + Math.PI / 8;
        return [Math.cos(angle) * 26, Math.sin(angle) * 26];
      });
      sides(ctx, plate, actor.hullAngle, PLATE, "#7c858f");
      rise(ctx, actor.hullAngle, PLATE);
    }
    ctx.beginPath();
    for (let index = 0; index < 8; index += 1) {
      const angle = index * Math.PI / 4 + Math.PI / 8;
      const x = Math.cos(angle) * 26;
      const y = Math.sin(angle) * 26;
      if (index) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = "#7c858f";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    toonCircle(0, 0, 18, bodyColor);
  } else {
    if (solid) {
      for (const top of [-23, 12]) sides(ctx, rect(-24, top, 48, 11), actor.hullAngle, TRACKS, "#3a4154", true);
      rise(ctx, actor.hullAngle, TRACKS);
    }
    drawTankTracks(actor.trackPhase);
    if (solid) {
      sides(ctx, rect(-24, -13, 48, 26), actor.hullAngle, HULL, bodyColor);
      rise(ctx, actor.hullAngle, HULL);
    }
    const longer = solid ? 5 : 0; // в виде с объёмом корпус — во всю длину гусениц (48)
    toonRect(-19 - longer, -14, 38 + longer * 2, 28, 7, bodyColor);
    if (actor.hullId === "ultralight" && !flashing) {
      // Сверхлёгкий: гоночная полоса вдоль корпуса и антикрыло сзади
      toonRect(-17 - longer, -3, 34 + longer * 2, 6, 2, "#fff3c4", 0);
      toonRect(-26 - longer, -16, 6, 32, 2.5, palette.dark, 2.5);
    }
    if (!flashing) {
      toonRect(-15 - longer, -11, 30 + longer * 2, 6, 3, palette.light, 0);
      toonRect(-15 - longer, 6, 30 + longer * 2, 4, 2, palette.dark, 0);
      toonRect(14 + longer, -10, 3.5, 5, 1.5, "#fff3c4", 0);
      toonRect(14 + longer, 5, 3.5, 5, 1.5, "#fff3c4", 0);
    }
    if (actor.kind === "boss" && !flashing) {
      // Броневые листы с заклёпками.
      toonRect(-17, -15, 12, 30, 3, palette.dark, 2.5);
      for (const y of [-9, 0, 9]) toonCircle(-11, y, 1.8, "#e8e2ff", 0);
    }
    if (actor.badge === "ram") {
      // Таран: вилы погрузчика впереди и жёлто-чёрная полоса
      toonRect(18 + longer, -13, 17, 5, 1.5, "#8a93a0", 2.5);
      toonRect(18 + longer, 8, 17, 5, 1.5, "#8a93a0", 2.5);
      toonRect(15 + longer, -15, 5, 30, 2, "#ffd36b", 2.5);
      for (const y of [-11, -3, 5]) toonRect(15.5 + longer, y, 4, 4, 0, "#2a2f3c", 0);
    } else if (actor.badge === "repair") {
      // Ремонтник: оранжевая мигалка сзади
      const blink = Math.floor(game.elapsed * 4) % 2 === 0;
      toonCircle(-14 - longer, 0, 5, blink ? "#ffb347" : "#8a5a1e", 2);
    }
  }
  ctx.restore();

  if (solid) drum(ctx, 0, -deck, 12.5, TURRET, bodyColor);
  ctx.save();
  if (solid) ctx.translate(0, -deck - 2);
  ctx.rotate(Math.atan2(actor.aimY, actor.aimX));
  if (actor.kind === "boss") {
    const recoil = actor.recoil * 4;
    for (const y of [-11, -2.5, 6]) toonRect(3 - recoil, y, 33, 6, 2.5, bodyColor);
    toonRect(30 - recoil, -13, 9, 25, 3, TOON_OUTLINE, 0);
  } else {
    drawTankBarrel(actor, bodyColor);
  }
  ctx.restore();
  if (solid) ctx.translate(0, -deck - TURRET);
  toonCircle(0, 0, 12.5, bodyColor);
  if (!flashing) {
    toonCircle(-3.5, -4, 5, palette.light, 0);
    toonCircle(0, 0, 3.4, palette.dark, 0);
  }
  ctx.restore();

  if (actor.carrying) {
    drawFlagShape(actor.x - 8, actor.y - 4, game.teams[actor.carrying.team].palette, 1.1, actor.x);
  }
  if (actor.burnTimer > 0) drawBurning(actor);
  drawModuleState(actor);
}

// --- Танк в виде сбоку («Шахта», DLC «Сбой»): гусеница с катками, корпус-трапеция, башня-купол, ствол — по прицелу.
// Корпус смотрит туда, куда целится танк.
function drawSideTank(actor) {
  const palette = actor.palette;
  const flashing = actor.hitFlash > 0;
  const bodyColor = flashing ? "#ffffff" : palette.color;
  const facing = actor.aimX < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.scale(actor.scale, actor.scale);
  if (actor.invulnerable > 0 && Math.floor(game.elapsed * 10) % 2 === 0) {
    ctx.strokeStyle = "rgba(245,248,255,.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (actor.buffs.quad > 0 || actor.buffs.damage > 0 || actor.buffs.speed > 0) {
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(game.elapsed * 10) * 0.15;
    ctx.strokeStyle = actor.buffs.quad > 0 ? PICKUPS.quad.color : actor.buffs.damage > 0 ? PICKUPS.damage.color : PICKUPS.speed.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.scale(facing, 1);
  if (actor.kind === "turret") {
    // Турель: бетонный постамент на полке
    toonRect(-24, 2, 48, 18, 5, "#7c858f");
    toonRect(-17, -6, 34, 11, 4, bodyColor);
  } else {
    toonRect(-25, 5, 50, 15, 7, "#2e3342");
    const roll = (actor.trackPhase || 0) / 4.6 * facing;
    for (const x of [-16, -5.5, 5, 15.5]) {
      toonCircle(x, 12.5, 4.6, "#5d667c", 2);
      ctx.strokeStyle = "#2e3342";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(roll) * 3.4, 12.5 - Math.sin(roll) * 3.4);
      ctx.lineTo(x + Math.cos(roll) * 3.4, 12.5 + Math.sin(roll) * 3.4);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.lineTo(-19, -7);
    ctx.lineTo(15, -7);
    ctx.lineTo(23, 0);
    ctx.lineTo(22, 6);
    ctx.closePath();
    ctx.fillStyle = bodyColor;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    if (!flashing) {
      toonRect(-17, -5, 29, 4, 2, palette.light, 0);
      toonRect(-20, 2, 40, 3, 1.5, palette.dark, 0);
      toonRect(18.5, -3, 4, 4, 1.5, "#fff3c4", 0);
      if (actor.hullId === "ultralight") {
        toonRect(-27, -14, 5, 9, 2, palette.dark, 2.5);
        toonRect(-15, -2, 28, 3, 1.5, "#fff3c4", 0);
      }
    }
  }
  ctx.restore();
  ctx.save();
  ctx.translate(0, -9);
  ctx.rotate(Math.atan2(actor.aimY, actor.aimX));
  drawTankBarrel(actor, bodyColor);
  ctx.restore();
  toonCircle(0, -9, 11, bodyColor);
  if (!flashing) {
    toonCircle(-3 * facing, -12, 4, palette.light, 0);
    toonCircle(0, -9, 3, palette.dark, 0);
  }
  ctx.restore();
}

// --- Модули на танке: купол щита, след рывка, ремонт ---
function drawModuleState(actor) {
  if (actor.shieldTimer > 0) {
    const r = actor.radius + 16;
    const fading = actor.shieldTimer < 0.6 && Math.floor(game.elapsed * 12) % 2 === 0;
    ctx.save();
    ctx.globalAlpha = fading ? 0.35 : 0.75;
    const gradient = ctx.createRadialGradient(actor.x, actor.y, r * 0.5, actor.x, actor.y, r);
    gradient.addColorStop(0, "rgba(120,210,255,0)");
    gradient.addColorStop(0.85, "rgba(120,210,255,.28)");
    gradient.addColorStop(1, "rgba(190,240,255,.55)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#bff0ff";
    ctx.lineWidth = 2.5;
    // Чем меньше запас щита, тем короче дуга
    const left = Math.max(0.15, (actor.shieldHp || 0) / 3);
    const spin = game.elapsed * 2;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, r, spin, spin + Math.PI * 2 * left);
    ctx.stroke();
    ctx.restore();
  }
  if (actor.dashTimer > 0) {
    // След: полупрозрачные копии корпуса позади
    ctx.save();
    for (let index = 1; index <= 3; index += 1) {
      ctx.globalAlpha = 0.25 - index * 0.06;
      toonCircle(actor.x - actor.dashX * index * 16, actor.y - actor.dashY * index * 16, actor.radius * 0.9, actor.palette.light, 0);
    }
    ctx.restore();
  }
  if (actor.anchored) {
    // Якорь: упоры в землю по диагоналям и пунктирный круг
    ctx.save();
    ctx.strokeStyle = "rgba(201,180,138,.75)";
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, actor.radius + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let index = 0; index < 4; index += 1) {
      const angle = Math.PI / 4 + index * Math.PI / 2;
      ctx.save();
      ctx.translate(actor.x + Math.cos(angle) * (actor.radius + 9), actor.y + Math.sin(angle) * (actor.radius + 9));
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-4, -6);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fillStyle = "#5b6170";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  if (actor.overdriveTimer > 0) {
    // Форсаж: горячее пульсирующее кольцо
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(game.elapsed * 18) * 0.2;
    ctx.strokeStyle = "#ff8a3d";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, actor.radius + 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (actor.overheatTimer > 0) {
    // Остывает: серый дымок над стволом
    ctx.save();
    for (let index = 0; index < 3; index += 1) {
      const t = (game.elapsed * 1.2 + index / 3) % 1;
      ctx.globalAlpha = (1 - t) * 0.6;
      ctx.fillStyle = "#9aa2ab";
      ctx.beginPath();
      ctx.arc(actor.x + actor.aimX * 22 + Math.sin(t * 6 + index) * 4, actor.y + actor.aimY * 22 - t * 30, 5 + t * 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (actor.repairTimer > 0) {
    ctx.save();
    for (let index = 0; index < 3; index += 1) {
      const t = (game.elapsed * 1.4 + index / 3) % 1;
      ctx.globalAlpha = 1 - t;
      toonText("+", actor.x + (index - 1) * 14, actor.y - actor.radius - t * 26, 14, "#6ee59f");
    }
    ctx.restore();
  }
}

// --- Устройства модулей: турель, приманка, трос гарпуна (под танками) и дым (поверх) ---
function drawGadgets() {
  for (const gadget of game.gadgets) {
    if (gadget.type === "turret") drawTurretGadget(gadget);
    else if (gadget.type === "hook") drawHook(gadget);
  }
}

function drawDecoys() {
  for (const decoy of game.gadgets) if (decoy.type === "decoy") drawDecoy(decoy);
}

function drawDecoy(decoy) {
  const moved = Math.hypot(decoy.x - (decoy.lastX ?? decoy.x), decoy.y - (decoy.lastY ?? decoy.y));
  decoy.lastX = decoy.x;
  decoy.lastY = decoy.y;
  if (moved < 40) decoy.trackPhase = (decoy.trackPhase || 0) + moved;
  if (Math.hypot(decoy.vx, decoy.vy) > 1) decoy.hullAngle = Math.atan2(decoy.vy, decoy.vx);
  // Голограмма иногда мерцает — внимательный игрок её распознает
  const glitch = (game.elapsed * 1.3 + decoy.id * 0.37) % 1 < 0.1;
  ctx.save();
  ctx.globalAlpha = (glitch ? 0.35 : 0.9) * Math.min(1, decoy.life / 0.4);
  if (glitch) ctx.translate(4, 0);
  drawActor(decoy);
  ctx.restore();
}

function drawTurretGadget(turret) {
  const flash = turret.hitFlash > 0;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath();
  ctx.ellipse(turret.x + 3, turret.y + 5, 19, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  for (let index = 0; index < 6; index += 1) {
    const angle = index * Math.PI / 3;
    const x = turret.x + Math.cos(angle) * 17;
    const y = turret.y + Math.sin(angle) * 17;
    if (index) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = "#6f7782";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  ctx.translate(turret.x, turret.y);
  ctx.rotate(turret.angle);
  toonRect(0, -3.5, 22, 7, 2.5, flash ? "#ffffff" : turret.palette.color);
  ctx.restore();
  toonCircle(turret.x, turret.y, 9, flash ? "#ffffff" : turret.palette.color);
  // Сколько ещё простоит — дуга вокруг
  ctx.save();
  ctx.strokeStyle = turret.palette.light;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(turret.x, turret.y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, turret.life / turret.maxLife));
  ctx.stroke();
  ctx.restore();
  toonMeter(turret.x - 16, turret.y - 33, 32, 6, Math.max(0, turret.health / turret.maxHealth), "#6ee59f", turret.maxHealth);
}

function drawHook(hook) {
  const owner = hook.owner;
  if (!owner || !owner.alive) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(owner.x, owner.y);
  ctx.lineTo(hook.x, hook.y);
  ctx.stroke();
  ctx.strokeStyle = "#d9e2e0";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.lineDashOffset = -game.elapsed * 60;
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(hook.x, hook.y);
  ctx.rotate(Math.atan2(hook.y - owner.y, hook.x - owner.x));
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-4, -7);
  ctx.lineTo(-1, 0);
  ctx.lineTo(-4, 7);
  ctx.closePath();
  ctx.fillStyle = "#e6edf5";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function drawSmoke() {
  for (const cloud of game.gadgets) {
    if (cloud.type !== "smoke") continue;
    const age = Math.max(0, cloud.maxLife - cloud.life);
    const fade = Math.max(0, Math.min(1, cloud.life / 0.8, 0.3 + age / 0.25));
    ctx.save();
    for (let index = 0; index < 11; index += 1) {
      const angle = index * 2.4 + cloud.id + game.elapsed * 0.25 * (index % 2 ? 1 : -1);
      const spread = index === 0 ? 0 : cloud.radius * (0.35 + (index * 37 % 10) / 22);
      const size = cloud.radius * (index === 0 ? 0.75 : 0.42 + (index % 3) * 0.06) * (0.85 + Math.min(1, age / 0.4) * 0.15);
      ctx.globalAlpha = fade * (index === 0 ? 0.95 : 0.8);
      ctx.fillStyle = index % 2 ? "#a9b0b8" : "#c4c9cf";
      ctx.beginPath();
      ctx.arc(cloud.x + Math.cos(angle) * spread, cloud.y + Math.sin(angle) * spread, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Танк врага в чужом дыму: метки, полоски и точки на мини-карте не показываем.
function hiddenFromMe(actor) {
  const me = game.player;
  return Boolean(me && actor.team !== me.team && !isViewer(actor) && hiddenBySmoke(actor, me));
}

// Мины на земле: свои видно чётко, чужие — бледнее, но заметно (опасное видно заранее).
function drawMines(skip = null, only = null) {
  for (const mine of only || game.mines) {
    if (skip && skip.has(mine)) continue;
    const mine0 = game.player && mine.team !== game.player.team;
    const armed = mine.arm <= 0;
    ctx.save();
    ctx.globalAlpha = mine0 ? 0.7 : 1;
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath();
    ctx.ellipse(mine.x + 2, mine.y + 3, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    toonCircle(mine.x, mine.y, 11, "#4a4f5e", 2.5);
    toonCircle(mine.x, mine.y, 6, mine.palette.color, 2);
    const blink = armed && Math.floor(game.elapsed * (mine0 ? 3 : 2)) % 2 === 0;
    toonCircle(mine.x, mine.y, 2.5, armed ? (blink ? "#ff5d4d" : "#7a2a24") : "#ffd36b", 0);
    if (armed && mine0) {
      ctx.strokeStyle = "rgba(255,93,77,.35)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(mine.x, mine.y, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

// Оглушённая машина (общий модуль «Оглушение», финал «Завода»): над ней кружат звёздочки
// Ледяная глыба на замёрзшем танке (уровень «Снежки»): голубой полупрозрачный кубик с бликами;
// последние полсекунды тает — бледнеет
function drawIceBlock(actor) {
  const size = actor.radius * 1.35;
  const melt = Math.min(1, actor.frozen / 0.5);
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.4 * melt;
  ctx.translate(actor.x, actor.y);
  ctx.rotate(0.12);
  toonRect(-size, -size, size * 2, size * 2, 8, "rgba(170,220,255,.55)", 3);
  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.beginPath();
  ctx.moveTo(-size + 6, -size + 8);
  ctx.lineTo(-size + 16, -size + 8);
  ctx.lineTo(-size + 6, -size + 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(size - 12, size - 20, 4, 12);
  ctx.restore();
  toonText(Math.ceil(actor.frozen) + "", actor.x, actor.y + 6, 18, "#ffffff", 900);
}

function drawStunStars(actor) {
  const top = actor.y - actor.radius - 14;
  for (let index = 0; index < 3; index += 1) {
    const angle = game.elapsed * 3 + index * (Math.PI * 2 / 3);
    toonText("✦", actor.x + Math.cos(angle) * actor.radius * 0.8, top + Math.sin(angle) * 6, 15, "#ffe14a", 900);
  }
}

// Значок модуля под своим танком: заполняется по кругу, пока модуль перезаряжается.
// Общий модуль (module.group, «Оглушение») — крупный и с пульсирующим кольцом: его надо заметить.
function drawModuleBadge(actor) {
  const module = MODULES[actor.moduleId];
  if (!module) return;
  if (module.group) {
    const x = actor.x + 40;
    const y = actor.y + actor.radius + 18;
    // Заряжается — значок заполняется по кругу, как у обычных модулей; заряжен — мигает жёлтое кольцо
    const charge = 1 - Math.min(1, (actor.moduleCooldown || 0) / module.cooldown);
    if (charge < 1) {
      toonCircle(x, y, 16, "#2a2f3c", 3);
      ctx.fillStyle = "rgba(89,186,255,.75)";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      ctx.closePath();
      ctx.fill();
      toonText(module.icon, x, y + 7, 21, "#e6edf5", 900);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(game.elapsed * 6);
    ctx.save();
    ctx.globalAlpha = 0.5 + pulse * 0.5;
    ctx.strokeStyle = "#ffe14a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 19 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    toonCircle(x, y, 16, "#9fdcff", 3);
    toonText(module.icon, x, y + 7, 21, "#151722", 900);
    return;
  }
  const x = actor.x + 34;
  const y = actor.y + actor.radius + 13;
  const ready = 1 - Math.min(1, (actor.moduleCooldown || 0) / module.cooldown);
  toonCircle(x, y, 10, ready >= 1 ? "#9fdcff" : "#2a2f3c", 2);
  if (ready < 1) {
    ctx.fillStyle = "rgba(89,186,255,.7)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ready);
    ctx.closePath();
    ctx.fill();
  }
  toonText(module.icon, x, y + 5, 13, ready >= 1 ? "#151722" : "#e6edf5");
}

// Горит после огнемёта: три языка пламени над танком
function drawBurning(actor) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, actor.burnTimer * 1.5);
  for (let index = 0; index < 3; index += 1) {
    const phase = game.elapsed * 9 + index * 2.1;
    const x = actor.x + (index - 1) * 10 * actor.scale;
    const y = actor.y - 6 - Math.abs(Math.sin(phase)) * 6;
    const size = (7 + Math.sin(phase * 1.3) * 2) * actor.scale;
    ctx.fillStyle = "#ff7a2e";
    ctx.beginPath();
    ctx.ellipse(x, y, size * 0.6, size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe08a";
    ctx.beginPath();
    ctx.ellipse(x, y + size * 0.3, size * 0.3, size * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Склад: деревянный амбар с крышей.
function depotStyle(actor) {
  if (actor.style) return actor.style;
  const depot = game.mission && game.mission.def.objective && game.mission.def.objective.depot;
  return depot && depot.style ? depot.style : "depot";
}

// Насос у оазиса: будка из жести, колесо с лопастями и труба к воде.
function drawPump(actor) {
  const w = actor.width;
  const h = actor.height;
  const x = actor.x - w / 2;
  const y = actor.y - h / 2;
  const flashing = actor.hitFlash > 0;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 6, y + 9, w, h);
  toonRect(actor.x - 10, y - 70, 20, 74, 4, flashing ? "#ffffff" : "#7f8c96", 3);
  toonRect(x, y, w, h, 6, flashing ? "#ffffff" : "#8fa3ad", 4);
  ctx.save();
  toonPath(x, y, w, h, 6);
  ctx.clip();
  ctx.strokeStyle = "rgba(40,60,70,.35)";
  ctx.lineWidth = 2;
  for (let offset = 10; offset < h; offset += 10) {
    ctx.beginPath();
    ctx.moveTo(x, y + offset);
    ctx.lineTo(x + w, y + offset);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,.25)";
  ctx.fillRect(x, y, w, 5);
  ctx.restore();
  // Колесо крутится, пока насос цел
  const wheelX = x + w * 0.28;
  const wheelY = actor.y;
  toonCircle(wheelX, wheelY, 20, flashing ? "#ffffff" : "#c8924f", 3);
  ctx.strokeStyle = "#6b4423";
  ctx.lineWidth = 3;
  for (let index = 0; index < 4; index += 1) {
    const angle = game.elapsed * 2 + index * Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(wheelX - Math.cos(angle) * 17, wheelY - Math.sin(angle) * 17);
    ctx.lineTo(wheelX + Math.cos(angle) * 17, wheelY + Math.sin(angle) * 17);
    ctx.stroke();
  }
  toonCircle(wheelX, wheelY, 5, "#4b4f57", 2);
  toonRect(x + w * 0.58, y + h * 0.25, w * 0.3, h * 0.5, 4, "#6c8fa8", 2.5);
}

function drawDepot(actor) {
  if (depotStyle(actor) === "terminal") {
    // Пульт отладчика («Отладка», DLC «Сбой»): машина памяти, всегда «на связи», полоса — прочность
    actor.fixed = true;
    drawMemoryMachine(ctx, actor, game.elapsed);
    return;
  }
  if (depotStyle(actor) === "office") {
    drawOffice(ctx, actor);
    return;
  }
  if (depotStyle(actor) === "pump") {
    drawPump(actor);
    return;
  }
  if (depotStyle(actor) === "xmasTree") {
    drawXmasDepot(actor);
    return;
  }
  const w = actor.width;
  const h = actor.height;
  const x = actor.x - w / 2;
  const y = actor.y - h / 2;
  const flashing = actor.hitFlash > 0;
  const damage = 1 - actor.health / actor.maxHealth;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 6, y + 9, w, h);
  toonRect(x, y, w, h, 6, flashing ? "#ffffff" : "#b5773f", 4);
  ctx.save();
  toonPath(x, y, w, h, 6);
  ctx.clip();
  ctx.strokeStyle = "rgba(70,38,14,.45)";
  ctx.lineWidth = 2;
  for (let offset = 12; offset < w; offset += 14) {
    ctx.beginPath();
    ctx.moveTo(x + offset, y);
    ctx.lineTo(x + offset, y + h);
    ctx.stroke();
  }
  // Крыша: два ската.
  ctx.fillStyle = flashing ? "#ffffff" : "#d0534a";
  ctx.fillRect(x, y, w, h * 0.5);
  ctx.fillStyle = flashing ? "#ffffff" : "#a83d37";
  ctx.fillRect(x, y + h * 0.5, w, h * 0.12);
  ctx.fillStyle = "rgba(255,255,255,.25)";
  ctx.fillRect(x, y, w, 5);
  if (damage > 0.3) {
    ctx.strokeStyle = "rgba(20,8,6,.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.2, y);
    ctx.lineTo(x + w * 0.35, y + h * 0.4);
    ctx.lineTo(x + w * 0.3, y + h);
    ctx.stroke();
  }
  if (damage > 0.6) {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.8, y + h);
    ctx.lineTo(x + w * 0.65, y + h * 0.5);
    ctx.lineTo(x + w * 0.75, y);
    ctx.stroke();
  }
  ctx.restore();
  toonRect(actor.x - 14, y + h * 0.66, 28, h * 0.34 - 2, 3, "#6b4423", 2.5);
}

// Буровая вышка: квадратное основание, решётчатая башня и вращающийся бур в центре.
function drawDrill(actor) {
  const w = actor.width;
  const h = actor.height;
  const x = actor.x - w / 2;
  const y = actor.y - h / 2;
  const flashing = actor.hitFlash > 0;
  const metal = flashing ? "#ffffff" : "#6f6a66";
  ctx.fillStyle = "rgba(0,0,0,.32)";
  ctx.fillRect(x + 8, y + 12, w, h);
  toonRect(x, y, w, h, 5, metal, 4);
  ctx.strokeStyle = flashing ? "#ffffff" : "#d9c38a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + 6);
  ctx.lineTo(x + w - 6, y + h - 6);
  ctx.moveTo(x + w - 6, y + 6);
  ctx.lineTo(x + 6, y + h - 6);
  ctx.stroke();
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  // Полосы «осторожно» по краю
  ctx.save();
  toonPath(x, y, w, h, 5);
  ctx.clip();
  ctx.fillStyle = "#e8b83c";
  for (let offset = -h; offset < w; offset += 14) {
    ctx.beginPath();
    ctx.moveTo(x + offset, y + h);
    ctx.lineTo(x + offset + 7, y + h);
    ctx.lineTo(x + offset + 7 + 6, y + h - 6);
    ctx.lineTo(x + offset + 6, y + h - 6);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(game.elapsed * 4);
  toonCircle(0, 0, 13, flashing ? "#ffffff" : actor.palette.color, 3);
  for (let index = 0; index < 3; index += 1) {
    ctx.rotate(Math.PI * 2 / 3);
    toonRect(4, -3, 12, 6, 2, "#c9ccd2", 2);
  }
  ctx.restore();
  toonCircle(actor.x, actor.y, 4, TOON_OUTLINE, 0);
}

// Генератор купола: бочка с катушкой, светится и пускает луч к форту.
function drawGenerator(actor) {
  const flashing = actor.hitFlash > 0;
  const pulse = 0.5 + Math.sin(game.elapsed * 6 + actor.x) * 0.5;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath();
  ctx.ellipse(actor.x + 6, actor.y + 9, 30, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  toonRect(actor.x - 26, actor.y - 26, 52, 52, 10, flashing ? "#ffffff" : "#4d5562", 4);
  toonCircle(actor.x, actor.y, 17, flashing ? "#ffffff" : "#2f3640", 3);
  ctx.fillStyle = "rgba(120,220,255," + (0.5 + pulse * 0.5) + ")";
  ctx.beginPath();
  ctx.arc(actor.x, actor.y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffd15f";
  ctx.lineWidth = 2.5;
  for (let ring = 0; ring < 3; ring += 1) {
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, 6 + ring * 4, ring + game.elapsed * 3, ring + game.elapsed * 3 + Math.PI);
    ctx.stroke();
  }
  for (const [cx, cy] of [[-19, -19], [19, -19], [-19, 19], [19, 19]]) toonCircle(actor.x + cx, actor.y + cy, 3.5, actor.palette.color, 2);
}

// Лучи от генераторов к форту: пока они горят, форт под куполом.
function drawDomeLinks() {
  const fort = game.boss;
  if (!fort || !fort.alive || fort.kind !== "fort") return;
  ctx.save();
  ctx.lineCap = "round";
  for (const actor of game.actors) {
    if (!actor.alive || actor.kind !== "generator") continue;
    const dx = fort.x - actor.x;
    const dy = fort.y - actor.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    ctx.strokeStyle = "rgba(120,220,255,.25)";
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(actor.x, actor.y);
    ctx.lineTo(fort.x, fort.y);
    ctx.stroke();
    // Ломаная «молния» вдоль луча
    ctx.strokeStyle = "rgba(200,245,255,.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(actor.x, actor.y);
    const steps = Math.max(4, Math.floor(length / 40));
    const seed = Math.floor(game.elapsed * 14);
    for (let step = 1; step < steps; step += 1) {
      const t = step / steps;
      const jitter = Math.sin(seed * 12.9898 + step * 78.233) * 9;
      ctx.lineTo(actor.x + dx * t + nx * jitter, actor.y + dy * t + ny * jitter);
    }
    ctx.lineTo(fort.x, fort.y);
    ctx.stroke();
  }
  ctx.restore();
}

// Форт «Наковальня»: восьмиугольный бастион, большая башня со спаренными стволами, люки миномётов.
// Крепость команды («Защита крепости», js/fortress.js): каменный квадрат с зубцами, башни по углам,
// флаг команды и миномёт в центре
function drawKeep(actor) {
  const r = actor.radius;
  const flashing = actor.hitFlash > 0;
  const palette = actor.palette;
  const stone = flashing ? "#ffffff" : "#9a9184";
  const half = r * 0.95;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(actor.x - half + 9, actor.y - half + 12, half * 2, half * 2);
  toonRect(actor.x - half, actor.y - half, half * 2, half * 2, 6, stone, 4);
  // Двор в цвете команды
  toonRect(actor.x - half * 0.62, actor.y - half * 0.62, half * 1.24, half * 1.24, 4, flashing ? "#ffffff" : palette.dark, 2.5);
  // Зубцы по стене
  for (let index = 0; index < 4; index += 1) {
    const t = -half * 0.55 + index * half * 0.37;
    for (const [x, y] of [[t, -half], [t, half], [-half, t], [half, t]]) {
      toonRect(actor.x + x - 5, actor.y + y - 5, 10, 10, 2, flashing ? "#ffffff" : "#b8afa1", 2);
    }
  }
  // Башни по углам
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    toonCircle(actor.x + sx * half, actor.y + sy * half, r * 0.3, flashing ? "#ffffff" : "#867d70", 3);
    toonCircle(actor.x + sx * half, actor.y + sy * half, r * 0.15, flashing ? "#ffffff" : palette.color, 2);
  }
  // Миномёт в центре
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(Math.atan2(actor.aimY, actor.aimX));
  const recoil = (actor.recoil || 0) * 5;
  toonRect(6 - recoil, -7, r * 0.6, 14, 3, flashing ? "#ffffff" : "#4b4f57");
  toonCircle(0, 0, r * 0.32, flashing ? "#ffffff" : palette.color, 3);
  ctx.restore();
  // Флаг на северо-западной башне
  const fx = actor.x - half;
  const fy = actor.y - half;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(fx, fy - 34);
  ctx.stroke();
  const wave = Math.sin(game.elapsed * 5) * 3;
  ctx.fillStyle = palette.flag;
  ctx.beginPath();
  ctx.moveTo(fx, fy - 34);
  ctx.lineTo(fx + 24, fy - 28 + wave);
  ctx.lineTo(fx, fy - 20);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawFort(actor) {
  drawFortBody(actor);
  // Конец сцены 1 «Наковальни»: ворота открыты (js/boss-common.js, leave.how "gate")
  const leave = game.bossFx && game.bossFx.leave;
  if (leave && leave[0] === "gate") drawFortGate(ctx, actor, factoryClock() - leave[1]);
}

function drawFortBody(actor) {
  const r = actor.radius;
  const flashing = actor.hitFlash > 0;
  const palette = actor.palette;
  const state = actor.bossState || {};
  const octagon = (radius) => {
    ctx.beginPath();
    for (let index = 0; index < 8; index += 1) {
      const angle = Math.PI / 8 + index * Math.PI / 4;
      const px = actor.x + Math.cos(angle) * radius;
      const py = actor.y + Math.sin(angle) * radius;
      if (index) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(8, 12);
  octagon(r * 1.12);
  ctx.fillStyle = "rgba(0,0,0,.32)";
  ctx.fill();
  ctx.restore();
  octagon(r * 1.12);
  ctx.fillStyle = flashing ? "#ffffff" : "#8c6a4c";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  octagon(r * 0.92);
  ctx.fillStyle = flashing ? "#ffffff" : "#a88360";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Люки миномётов по кругу
  for (let index = 0; index < 4; index += 1) {
    const angle = Math.PI / 4 + index * Math.PI / 2;
    const hx = actor.x + Math.cos(angle) * r * 0.68;
    const hy = actor.y + Math.sin(angle) * r * 0.68;
    toonCircle(hx, hy, 9, "#4b4f57", 2.5);
    toonCircle(hx, hy, 4.5, state.mode === "barrage" ? "#ff8a4f" : "#2a2e36", 0);
  }
  // Заряд кольца: светится перед выстрелом
  if (state.mode === "ringCharge" || state.mode === "ring") {
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(game.elapsed * 30) * 0.2;
    ctx.strokeStyle = "#ff3b4e";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, r * 1.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Башня
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(Math.atan2(actor.aimY, actor.aimX));
  const recoil = (actor.recoil || 0) * 6;
  for (const y of [-12, 6]) toonRect(10 - recoil, y, r * 0.95, 8, 3, flashing ? "#ffffff" : palette.dark);
  toonRect(r * 0.85 - recoil, -15, 10, 31, 3, TOON_OUTLINE, 0);
  toonCircle(0, 0, r * 0.45, flashing ? "#ffffff" : palette.color, 4);
  if (!flashing) {
    toonCircle(-r * 0.12, -r * 0.12, r * 0.18, palette.light, 0);
    toonCircle(0, 0, r * 0.12, palette.dark, 0);
  }
  ctx.restore();
  // Купол
  if (actor.domed) {
    const pulse = 0.5 + Math.sin(game.elapsed * 4) * 0.5;
    ctx.save();
    const gradient = ctx.createRadialGradient(actor.x, actor.y, r * 0.6, actor.x, actor.y, r * 1.45);
    gradient.addColorStop(0, "rgba(120,220,255,0)");
    gradient.addColorStop(0.8, "rgba(120,220,255," + (0.18 + pulse * 0.08) + ")");
    gradient.addColorStop(1, "rgba(180,240,255,.45)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, r * 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(200,245,255,.8)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = "rgba(200,245,255,.3)";
    ctx.lineWidth = 1.5;
    for (let index = 0; index < 6; index += 1) {
      const angle = index * Math.PI / 3 + game.elapsed * 0.3;
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y, r * 1.45, r * 0.5, angle, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// «Ледяное озеро» (I1–I2): трещины и полыньи на льду (game.iceFx). Трещина растёт за 0.6 с — ломаная от (x, y)
// до (x2, y2) с отростками; полынья — тёмная вода с ломаным краем и льдинками, через 9 с затягивается тонким льдом
const SINK_SECONDS = 1.4;
function sinkHole(actor) {
  for (const fx of game.iceFx) {
    if (fx.kind === "hole" && (fx.actor === actor || (fx.sinkId != null && fx.sinkId === actor.netId))) return fx;
  }
  return null;
}

// Каменная арка над ущельем (W2, «Каньон Ветров»): пролёт из песчаника от скалы до скалы, поверх танков (они
// проезжают под ней), с тенью на земле. Ветер её валит (game.archFalls): пролёт ломается на куски, они падают
// (тень сходится к ним), поднимается пыль, на земле остаются глыбы (drawRubble)
const ARCH_COLORS = { stone: "#c98a52", top: "#e2aa6c", joint: "rgba(90,50,24,.55)" };
function archPoint(arch, t, bow) {
  const dx = arch.x2 - arch.x1;
  const dy = arch.y2 - arch.y1;
  const length = Math.hypot(dx, dy);
  const lift = Math.sin(t * Math.PI) * bow;
  return { x: arch.x1 + dx * t + dy / length * lift, y: arch.y1 + dy * t - dx / length * lift };
}
function drawArches(camera) {
  for (const arch of game.map.arches) {
    if (Math.max(arch.x1, arch.x2) + 200 < camera.x || Math.min(arch.x1, arch.x2) - 200 > camera.x + camera.width) continue;
    if (Math.max(arch.y1, arch.y2) + 200 < camera.y || Math.min(arch.y1, arch.y2) - 200 > camera.y + camera.height) continue;
    const fall = game.archFalls.find((candidate) => candidate.id === arch.id);
    const age = fall ? game.elapsed - fall.at : -1;
    if (fall && age > ARCH.fall + 1.6) continue;
    const bow = 26;
    const length = Math.hypot(arch.x2 - arch.x1, arch.y2 - arch.y1);
    const angle = Math.atan2(arch.y2 - arch.y1, arch.x2 - arch.x1);
    ctx.save();
    if (!fall) {
      // Тень на земле, потом сам пролёт: контур, камень, светлый верх и швы кладки
      const path = (ox, oy) => {
        ctx.beginPath();
        for (let step = 0; step <= 24; step += 1) {
          const point = archPoint(arch, step / 24, bow);
          if (step) ctx.lineTo(point.x + ox, point.y + oy);
          else ctx.moveTo(point.x + ox, point.y + oy);
        }
      };
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(0,0,0,.22)";
      ctx.lineWidth = 58;
      path(22, 34);
      ctx.stroke();
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.lineWidth = 64;
      path(0, 0);
      ctx.stroke();
      ctx.strokeStyle = ARCH_COLORS.stone;
      ctx.lineWidth = 57;
      path(0, 0);
      ctx.stroke();
      ctx.strokeStyle = ARCH_COLORS.top;
      ctx.lineWidth = 20;
      path(-4, -9);
      ctx.stroke();
      ctx.strokeStyle = ARCH_COLORS.joint;
      ctx.lineWidth = 2.5;
      const joints = Math.round(length / 46);
      for (let index = 1; index < joints; index += 1) {
        const point = archPoint(arch, index / joints, bow);
        ctx.save();
        ctx.translate(point.x, point.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, -26);
        ctx.lineTo(index % 2 ? 4 : -4, 26);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const t = Math.min(1, age / ARCH.fall);
      if (t < 1) {
        // Куски пролёта падают: тень сходится к куску, кусок чуть уменьшается и поворачивается
        const pieces = Math.max(6, Math.round(length / 55));
        const random = seeded(arch.x1, arch.y1);
        for (let index = 0; index < pieces; index += 1) {
          const point = archPoint(arch, (index + 0.5) / pieces, bow * (1 - t));
          const delay = random() * 0.25;
          const k = Math.max(0, Math.min(1, (t - delay) / (1 - delay)));
          const fallK = k * k;
          const size = length / pieces * (1 - fallK * 0.22);
          const spin = (random() - 0.5) * 0.9 * fallK;
          ctx.fillStyle = "rgba(0,0,0," + (0.22 + fallK * 0.18) + ")";
          ctx.beginPath();
          ctx.ellipse(point.x + 22 * (1 - fallK), point.y + 34 * (1 - fallK), size * 0.55, 24, angle, 0, Math.PI * 2);
          ctx.fill();
          ctx.save();
          ctx.translate(point.x, point.y);
          ctx.rotate(angle + spin);
          toonRect(-size / 2, -27 * (1 - fallK * 0.2), size, 54 * (1 - fallK * 0.2), 9, index % 2 ? ARCH_COLORS.stone : "#bf7f48", 3);
          ctx.restore();
        }
      }
      // Пыль по всей длине: клубы растут и тают
      const dust = Math.max(0, Math.min(1, (age - ARCH.fall * 0.6) / 1.6));
      if (dust > 0 && dust < 1) {
        const random = seeded(arch.x2, arch.y2);
        ctx.fillStyle = "rgba(226,190,140," + (0.5 * (1 - dust)) + ")";
        for (let index = 0; index < 14; index += 1) {
          const point = archPoint(arch, random(), 0);
          ctx.beginPath();
          ctx.arc(point.x + (random() - 0.5) * 90, point.y + (random() - 0.5) * 90, 30 + dust * 60 * (0.6 + random() * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

// Глыбы упавшей арки (W2): 4–5 камней в своём квадрате; появляются, когда куски долетели; побитые — с трещинами
function drawRubble(obstacle) {
  const age = game.elapsed - (obstacle.rolledAt ?? -10);
  const appear = Math.max(0, Math.min(1, (age - ARCH.fall * 0.7) / (ARCH.fall * 0.3)));
  if (appear <= 0) return;
  const { x, y, w, h } = obstacle;
  const random = seeded(x, y);
  const shaking = obstacle.hitAt !== undefined && game.elapsed - obstacle.hitAt < 0.2;
  ctx.save();
  ctx.globalAlpha = appear;
  if (shaking) ctx.translate(Math.sin(game.elapsed * 90) * 2, Math.cos(game.elapsed * 70) * 1.5);
  const stones = [];
  for (let index = 0; index < 5; index += 1) {
    stones.push({ x: x + w * (0.22 + random() * 0.56), y: y + h * (0.22 + random() * 0.56), r: 20 + random() * 16, tone: random() });
  }
  stones.sort((a, b) => a.y - b.y);
  for (const stone of stones) {
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(stone.x + 5, stone.y + 8, stone.r, stone.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const stone of stones) {
    toonRect(stone.x - stone.r, stone.y - stone.r * 0.8, stone.r * 2, stone.r * 1.6, stone.r * 0.6, stone.tone < 0.5 ? ARCH_COLORS.stone : "#b3773f", 3);
    ctx.fillStyle = "rgba(255,230,190,.35)";
    ctx.beginPath();
    ctx.ellipse(stone.x - stone.r * 0.25, stone.y - stone.r * 0.35, stone.r * 0.45, stone.r * 0.22, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (obstacle.maxHealth && obstacle.health < obstacle.maxHealth) {
    ctx.strokeStyle = "rgba(60,30,12,.7)";
    ctx.lineWidth = 2.5;
    const cracks = Math.ceil((1 - obstacle.health / obstacle.maxHealth) * 4);
    for (let index = 0; index < cracks; index += 1) {
      const stone = stones[index % stones.length];
      ctx.beginPath();
      ctx.moveTo(stone.x - stone.r * 0.6, stone.y - stone.r * 0.2);
      ctx.lineTo(stone.x, stone.y + stone.r * 0.1);
      ctx.lineTo(stone.x + stone.r * 0.5, stone.y - stone.r * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Стальной заслон Кронверка (K2): рифлёная штора с жёлто-чёрными полосами по краям; падает за SHUTTER.drop с
function drawShutter(obstacle) {
  const { x, y, w, h } = obstacle;
  const tall = h >= w;
  const drop = Math.min(1, (game.elapsed - (obstacle.rolledAt ?? -10)) / 0.5);
  const span = (tall ? h : w) * (1 - (1 - drop) ** 3);
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.35)";
  ctx.fillRect(x + 5, y + 7, tall ? w : span, tall ? span : h);
  const bw = tall ? w : span;
  const bh = tall ? span : h;
  toonRect(x, y, bw, bh, 3, "#8d96a3", 3);
  ctx.beginPath();
  ctx.rect(x, y, bw, bh);
  ctx.clip();
  // Рифление поперёк
  ctx.strokeStyle = "rgba(40,48,58,.45)";
  ctx.lineWidth = 2;
  for (let offset = 8; offset < (tall ? bh : bw); offset += 9) {
    ctx.beginPath();
    if (tall) {
      ctx.moveTo(x, y + offset);
      ctx.lineTo(x + w, y + offset);
    } else {
      ctx.moveTo(x + offset, y);
      ctx.lineTo(x + offset, y + h);
    }
    ctx.stroke();
  }
  // Полосы опасности на торцах
  for (const end of [0, 1]) {
    const ex = tall ? x : x + (end ? bw - 14 : 0);
    const ey = tall ? y + (end ? bh - 14 : 0) : y;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ex, ey, tall ? w : 14, tall ? 14 : h);
    ctx.clip();
    for (let k = -2; k < 6; k += 1) {
      ctx.fillStyle = k % 2 ? "#1d2128" : "#ffcf3a";
      ctx.beginPath();
      ctx.moveTo(ex + k * 8, ey);
      ctx.lineTo(ex + k * 8 + 8, ey);
      ctx.lineTo(ex + k * 8 - 6, ey + 14 + w);
      ctx.lineTo(ex + k * 8 - 14, ey + 14 + w);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// Снежный козырёк над обрывом (V1, «Перевал»): нависший пласт снега с сосульками; с него сыплется снежок.
// Подбитый — трещина поперёк и снег сыплется гуще
function drawCornice(obstacle) {
  const { x, y, w, h } = obstacle;
  const random = seeded(x, y);
  const hurt = obstacle.health < 2;
  ctx.save();
  ctx.fillStyle = "rgba(60,90,130,.28)";
  ctx.beginPath();
  ctx.ellipse(x + w / 2 + 4, y + h + 6, w * 0.52, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Пласт: ровный верх у скалы, волнистый нависший край снизу
  const edge = [];
  for (let index = 0; index <= 8; index += 1) edge.push([x + w * index / 8, y + h - 6 + random() * 10]);
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 6);
  ctx.quadraticCurveTo(x + w / 2, y - 12, x + w + 6, y + 6);
  for (let index = edge.length - 1; index >= 0; index -= 1) ctx.lineTo(edge[index][0], edge[index][1]);
  ctx.closePath();
  ctx.fillStyle = "#f6fafe";
  ctx.fill();
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Голубая тень под гребнем и блик сверху
  ctx.fillStyle = "rgba(150,185,225,.45)";
  ctx.beginPath();
  ctx.moveTo(edge[0][0], edge[0][1] - 9);
  for (const [px, py] of edge) ctx.lineTo(px, py - 9);
  for (let index = edge.length - 1; index >= 0; index -= 1) ctx.lineTo(edge[index][0], edge[index][1]);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.95)";
  ctx.beginPath();
  ctx.ellipse(x + w * 0.4, y + 4, w * 0.28, 4, -0.05, 0, Math.PI * 2);
  ctx.fill();
  // Сосульки
  ctx.fillStyle = "#cfe8fb";
  ctx.strokeStyle = "rgba(40,70,110,.6)";
  ctx.lineWidth = 1.2;
  for (let index = 1; index < edge.length - 1; index += 1) {
    const [px, py] = edge[index];
    const length = 8 + random() * 12;
    ctx.beginPath();
    ctx.moveTo(px - 4, py - 1);
    ctx.lineTo(px, py + length);
    ctx.lineTo(px + 4, py - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (hurt) {
    ctx.strokeStyle = "rgba(40,70,110,.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.12, y + 6);
    ctx.lineTo(x + w * 0.3, y + h * 0.5);
    ctx.lineTo(x + w * 0.46, y + h * 0.3);
    ctx.lineTo(x + w * 0.62, y + h * 0.62);
    ctx.lineTo(x + w * 0.8, y + h * 0.4);
    ctx.stroke();
  }
  // Снежок сыплется с края
  ctx.fillStyle = "rgba(255,255,255,.9)";
  const flakes = hurt ? 9 : 4;
  for (let index = 0; index < flakes; index += 1) {
    const fall = (game.elapsed * 0.7 + index * 0.37 + random()) % 1;
    const fx = x + w * (0.1 + 0.8 * ((index * 0.618 + random() * 0.2) % 1));
    ctx.globalAlpha = 1 - fall;
    ctx.beginPath();
    ctx.arc(fx + Math.sin(fall * 6 + index) * 3, y + h + fall * 46, 2 + random() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Лавина (V1): след схода и сугроб — на земле (под танками); сам вал снега и снежная пыль — поверх танков
function avalancheBand(avalanche, bottom) {
  const top = avalanche.y0;
  const halfTop = avalancheHalf(avalanche, top);
  const halfBottom = avalancheHalf(avalanche, bottom);
  ctx.beginPath();
  ctx.moveTo(avalanche.cx - halfTop, top);
  ctx.lineTo(avalanche.cx + halfTop, top);
  ctx.lineTo(avalanche.cx + halfBottom, bottom);
  ctx.lineTo(avalanche.cx - halfBottom, bottom);
  ctx.closePath();
}

function drawAvalancheGround() {
  ctx.save();
  for (const avalanche of game.avalanches) {
    const age = game.elapsed - avalanche.at;
    // След: бледная полоса и комья снега по ней — остаются до конца боя
    const front = avalancheFront(avalanche, game.elapsed);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#f7fafd";
    avalancheBand(avalanche, front);
    ctx.fill();
    ctx.globalAlpha = 1;
    const clods = seeded(avalanche.cx + 7, avalanche.y2);
    for (let index = 0; index < 46; index += 1) {
      const y = avalanche.y0 + 30 + clods() * (avalanche.y2 - avalanche.y0 - 30);
      const x = avalanche.cx + (clods() * 2 - 1) * avalancheHalf(avalanche, y) * 0.9;
      const r = 5 + clods() * 11;
      if (y > front) continue;
      blob(ctx, x + 2, y + 4, r * 1.1, r * 0.7, 0, "rgba(110,140,185,.25)");
      blob(ctx, x, y, r, r * 0.72, 0, "#fbfdff");
    }
    // Сугроб ложится к концу схода
    const settle = Math.max(0, Math.min(1, (age - AVALANCHE_SETTLE + 0.4) / 0.6));
    if (!settle) continue;
    const { pile } = avalanche;
    const random = seeded(pile.x, pile.y);
    const mounds = [];
    const count = Math.max(8, Math.round(pile.rx * pile.ry / 1400));
    for (let index = 0; index < count; index += 1) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random());
      mounds.push({ x: pile.x + Math.cos(angle) * pile.rx * distance * 0.85, y: pile.y + Math.sin(angle) * pile.ry * distance * 0.8, r: (28 + random() * 34) * (0.6 + 0.4 * settle) });
    }
    ctx.globalAlpha = settle;
    for (const mound of mounds) blob(ctx, mound.x + 4, mound.y + 9, mound.r * 1.1, mound.r * 0.72, 0, "rgba(110,140,185,.24)");
    for (const mound of mounds) blob(ctx, mound.x, mound.y, mound.r, mound.r * 0.68, 0, "#f6fafd");
    for (const mound of mounds) blob(ctx, mound.x - mound.r * 0.25, mound.y - mound.r * 0.25, mound.r * 0.45, mound.r * 0.24, -0.3, "rgba(255,255,255,.95)");
  }
  ctx.restore();
}

function drawAvalancheFront() {
  ctx.save();
  for (const avalanche of game.avalanches) {
    const age = game.elapsed - avalanche.at;
    const dust = AVALANCHE.time + 1.6;
    if (age > dust) continue;
    const front = avalancheFront(avalanche, game.elapsed);
    const half = avalancheHalf(avalanche, front);
    const random = seeded(avalanche.cx, avalanche.y0);
    const moving = age < AVALANCHE.time;
    // Вал снега: тело полосы и клубы по фронту
    if (moving) {
      const body = ctx.createLinearGradient(0, avalanche.y0, 0, front);
      body.addColorStop(0, "rgba(255,255,255,.1)");
      body.addColorStop(0.6, "rgba(255,255,255,.55)");
      body.addColorStop(1, "rgba(255,255,255,.95)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = body;
      avalancheBand(avalanche, front);
      ctx.fill();
    }
    const fade = moving ? 1 : 1 - (age - AVALANCHE.time) / (dust - AVALANCHE.time);
    const clumps = 11;
    for (let index = 0; index < clumps; index += 1) {
      const across = (index / (clumps - 1)) * 2 - 1;
      const wobble = Math.sin(game.elapsed * 9 + index * 1.7) * 6;
      const cx = avalanche.cx + across * half * 0.95;
      const cy = front + wobble - (1 - Math.abs(across)) * 14;
      const r = 24 + random() * 20;
      const rise = moving ? 0 : (age - AVALANCHE.time) * 30;
      ctx.globalAlpha = 0.85 * fade;
      blob(ctx, cx + 4, cy + 8 - rise, r, r * 0.75, 0, "rgba(120,150,195,.35)");
      blob(ctx, cx, cy - rise, r, r * 0.8, 0, "#ffffff");
      // Снежная пыль — шире и прозрачнее
      ctx.globalAlpha = 0.35 * fade;
      blob(ctx, cx + wobble * 2, cy - r * 0.8 - rise * 1.5, r * 1.6, r * 1.1, 0, "#ffffff");
    }
  }
  ctx.restore();
}

// Оазис (O1): радиус круга растёт за 2 с от прежнего; зелень вокруг пруда, влажный песок по краю круга
function oasisRadius(oasis) {
  const t = Math.min(1, (game.elapsed - oasis.at) / 2);
  return oasis.from + (oasis.r - oasis.from) * (1 - (1 - t) ** 2);
}

function drawOasisGround() {
  const oasis = game.oasis;
  const r = oasisRadius(oasis);
  ctx.save();
  // Влажный песок: тёмное кольцо по краю круга — граница, где буря стихает
  const ring = ctx.createRadialGradient(oasis.x, oasis.y, Math.max(0, r - OASIS_EDGE), oasis.x, oasis.y, r);
  ring.addColorStop(0, "rgba(120,86,48,0)");
  ring.addColorStop(0.75, "rgba(120,86,48,.16)");
  ring.addColorStop(1, "rgba(120,86,48,0)");
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(oasis.x, oasis.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Зелень: пучки травы, гуще у воды, с каждой ступенью — дальше; на воде пруда — нет
  const random = seeded(oasis.x, oasis.y);
  const reach = r * 0.85;
  const pond = (game.map.rivers || [])[0];
  const onWater = (x, y) => pond && pond.path.some((a, index) => {
    const b = pond.path[index + 1];
    if (!b) return false;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - a.x - dx * t, y - a.y - dy * t) < pond.width / 2 + 6;
  });
  for (let index = 0; index < 240; index += 1) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * 640;
    const size = 8 + random() * 12;
    const tone = random();
    if (distance > reach) continue;
    const grow = Math.min(1, (reach - distance) / 60);
    const gx = oasis.x + Math.cos(angle) * distance;
    const gy = oasis.y + Math.sin(angle) * distance * 0.8;
    if (onWater(gx, gy)) continue;
    const color = tone < 0.4 ? "#5e9a3e" : tone < 0.75 ? "#77b34a" : "#9acb58";
    blob(ctx, gx + 2, gy + 3, size * grow, size * 0.6 * grow, 0, "rgba(60,80,30,.25)");
    blob(ctx, gx, gy, size * grow, size * 0.65 * grow, tone * 3, color);
    if (tone > 0.85 && grow >= 1) {
      // Цветок
      ctx.fillStyle = tone > 0.93 ? "#ffd15f" : "#ff8fa8";
      ctx.beginPath();
      ctx.arc(gx + 2, gy - 2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Блики на воде пруда
  if (pond) {
    for (let index = 0; index < 10 + oasis.stage * 6; index += 1) {
      const t = (index * 0.618) % 1;
      const segment = Math.min(pond.path.length - 2, Math.floor(t * (pond.path.length - 1)));
      const a = pond.path[segment];
      const b = pond.path[segment + 1];
      const local = t * (pond.path.length - 1) - segment;
      const across = ((index * 0.37) % 1 - 0.5) * pond.width * 0.6;
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const sx = a.x + (b.x - a.x) * local - (b.y - a.y) / length * across;
      const sy = a.y + (b.y - a.y) * local + (b.x - a.x) / length * across;
      const twinkle = Math.max(0, Math.sin(game.elapsed * 3 + index * 1.9));
      if (twinkle < 0.3) continue;
      ctx.fillStyle = "rgba(255,255,255," + (0.85 * twinkle) + ")";
      ctx.beginPath();
      ctx.moveTo(sx - 6 * twinkle, sy);
      ctx.lineTo(sx, sy - 2);
      ctx.lineTo(sx + 6 * twinkle, sy);
      ctx.lineTo(sx, sy + 2);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// Фонтан из трубы насоса (O1): брызги дугами, выше с каждой ступенью; рисуется поверх танков
function drawOasisFountain() {
  const oasis = game.oasis;
  const pump = game.actors.find((actor) => actor.kind === "depot" && actor.alive && depotStyle(actor) === "pump");
  if (!pump) return;
  const top = pump.y - pump.height / 2 - 70;
  const height = 40 + oasis.stage * 26;
  const count = 16 + oasis.stage * 8;
  ctx.save();
  for (let index = 0; index < count; index += 1) {
    const life = (game.elapsed * 0.8 + index / count) % 1;
    const side = index % 2 ? 1 : -1;
    const spread = (14 + (index * 7) % 26) * side;
    const x = pump.x + spread * life * 2;
    const y = top - height * 4 * life * (1 - life) + life * 40;
    ctx.globalAlpha = 0.9 * (1 - life * 0.5);
    ctx.fillStyle = TOON_OUTLINE;
    ctx.beginPath();
    ctx.arc(x, y, 5 - life * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = index % 3 ? "#7fd0ff" : "#e6f7ff";
    ctx.beginPath();
    ctx.arc(x, y, 3.6 - life * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.7;
  blob(ctx, pump.x, top, 9, 5, 0, "#cdeeff");
  ctx.restore();
}

function seeded(x, y) {
  let seed = (Math.round(x) * 73856093) ^ (Math.round(y) * 19349663);
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

function drawIceFx() {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const fx of game.iceFx) {
    const age = game.elapsed - fx.at;
    const random = seeded(fx.x, fx.y);
    if (fx.kind === "crack") {
      const grow = Math.min(1, age / 0.6);
      const dx = fx.x2 - fx.x;
      const dy = fx.y2 - fx.y;
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length;
      const ny = dx / length;
      const steps = Math.max(4, Math.round(length / 22));
      const points = [];
      for (let index = 0; index <= steps; index += 1) {
        const t = index / steps;
        if (t > grow) break;
        const wobble = index === 0 || index === steps ? 0 : (random() - 0.5) * 26;
        points.push([fx.x + dx * t + nx * wobble, fx.y + dy * t + ny * wobble]);
      }
      const branches = [];
      for (let index = 1; index < points.length - 1; index += 1) {
        if (random() < 0.55) {
          const side = random() < 0.5 ? -1 : 1;
          const reach = 18 + random() * 26;
          const [px, py] = points[index];
          branches.push([px, py, px + nx * side * reach + dx / length * (random() - 0.5) * 20, py + ny * side * reach + dy / length * (random() - 0.5) * 20]);
        }
      }
      for (const [color, width] of [["rgba(120,190,235,.35)", 16], ["rgba(25,60,100,.75)", 8], ["rgba(240,250,255,1)", 3.2]]) {
        ctx.beginPath();
        points.forEach(([px, py], index) => (index ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        for (const [ax, ay, bx, by] of branches) {
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    } else if (fx.kind === "hole") {
      const open = Math.min(1, age / 0.3);
      const freeze = Math.min(1, Math.max(0, (age - 9) / 3));
      const r = fx.r * open;
      ctx.beginPath();
      const corners = 11;
      for (let index = 0; index < corners; index += 1) {
        const angle = (index / corners) * Math.PI * 2;
        const rr = r * (0.82 + random() * 0.3);
        const px = fx.x + Math.cos(angle) * rr;
        const py = fx.y + Math.sin(angle) * rr * 0.85;
        if (index) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = freeze >= 1 ? "rgba(150,195,225,.7)" : "rgb(" + Math.round(22 + 110 * freeze) + "," + Math.round(58 + 120 * freeze) + "," + Math.round(96 + 110 * freeze) + ")";
      ctx.fill();
      ctx.strokeStyle = "rgba(240,250,255,.95)";
      ctx.lineWidth = 3;
      ctx.stroke();
      // Рябь и льдинки, пока вода открыта
      if (freeze < 1) {
        ctx.globalAlpha = 1 - freeze;
        ctx.strokeStyle = "rgba(180,225,255,.55)";
        ctx.lineWidth = 2;
        const ripple = (age * 0.9) % 1;
        ctx.beginPath();
        ctx.ellipse(fx.x, fx.y, r * 0.3 + r * 0.5 * ripple, (r * 0.3 + r * 0.5 * ripple) * 0.85, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let index = 0; index < 4; index += 1) {
          const angle = random() * Math.PI * 2 + age * 0.3;
          const distance = r * (0.35 + random() * 0.4);
          const size = 6 + random() * 6;
          ctx.save();
          ctx.translate(fx.x + Math.cos(angle) * distance, fx.y + Math.sin(angle) * distance * 0.85);
          ctx.rotate(angle);
          ctx.fillStyle = "#e6f4ff";
          ctx.fillRect(-size / 2, -size / 3, size, size * 0.66);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
    }
  }
  ctx.restore();
}

// Северное сияние (I3): кадр гаснет до сумерек, по небу (поверх всего мира, ниже подписей) колышутся зелёные и
// фиолетовые ленты. Плавно появляется и гаснет за 2 с. Камера — в мировых координатах
function drawAurora(camera) {
  const age = game.elapsed - game.aurora.at;
  const level = Math.max(0, Math.min(1, age / 2, (game.aurora.time - age) / 2));
  if (level <= 0) return;
  const { x, y, width, height } = camera;
  ctx.save();
  ctx.fillStyle = "rgba(10,18,52," + (0.55 * level) + ")";
  ctx.fillRect(x, y, width, height);
  ctx.globalCompositeOperation = "lighter";
  const ribbons = [["74,255,170", 0.18, 0], ["120,255,200", 0.34, 1.7], ["190,120,255", 0.5, 3.1]];
  for (const [rgb, place, phase] of ribbons) {
    const base = y + height * place;
    const band = height * 0.11;
    const gradient = ctx.createLinearGradient(0, base - band, 0, base + band);
    gradient.addColorStop(0, "rgba(" + rgb + ",0)");
    gradient.addColorStop(0.5, "rgba(" + rgb + "," + (0.24 * level) + ")");
    gradient.addColorStop(1, "rgba(" + rgb + ",0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    const steps = 24;
    for (let index = 0; index <= steps; index += 1) {
      const px = x + (width * index) / steps;
      const wave = Math.sin(px * 0.004 + game.elapsed * 0.7 + phase) * band * 0.45 + Math.sin(px * 0.011 - game.elapsed * 0.5 + phase) * band * 0.15;
      if (index) ctx.lineTo(px, base - band + wave);
      else ctx.moveTo(px, base - band + wave);
    }
    for (let index = steps; index >= 0; index -= 1) {
      const px = x + (width * index) / steps;
      const wave = Math.sin(px * 0.004 + game.elapsed * 0.7 + phase + 0.6) * band * 0.45;
      ctx.lineTo(px, base + band + wave);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Олени («Санный путь», C2): стадо бежит из (x0, y0) в (x1, y1) скачками, друг за другом через DEER_STAGGER с,
// каждый чуть в стороне от общей линии. Сверху: бурое тело, светлое брюшко и хвостик, рога веточками, ноги в беге.
// Последний — оленёнок, поменьше и без рогов. Позиция считается по времени — у гостя бегут так же
const DEER_SIDE = [0, -34, 30, -14, 18, -40, 40];
function drawDeer() {
  for (const herd of game.deer) {
    const dx = herd.x1 - herd.x0;
    const dy = herd.y1 - herd.y0;
    const length = Math.hypot(dx, dy) || 1;
    const angle = Math.atan2(dy, dx);
    for (let index = 0; index < herd.count; index += 1) {
      const t = (game.elapsed - herd.at - index * DEER_STAGGER) / herd.time;
      if (t <= 0 || t >= 1) continue;
      const side = DEER_SIDE[index % DEER_SIDE.length];
      const x = herd.x0 + dx * t - dy / length * side;
      const y = herd.y0 + dy * t + dx / length * side;
      const phase = (game.elapsed - herd.at) * 9 + index * 1.7;
      const fawn = index === herd.count - 1 && herd.count > 2;
      drawOneDeer(x, y, angle, phase, fawn ? 0.85 : 1.2, !fawn);
      // Снег из-под копыт
      ctx.fillStyle = "rgba(255,255,255,.55)";
      for (let k = 1; k <= 3; k += 1) {
        const back = 14 + k * 9;
        const puff = 5 - k + Math.abs(Math.sin(phase + k)) * 3;
        ctx.beginPath();
        ctx.arc(x - Math.cos(angle) * back, y - Math.sin(angle) * back, puff, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawOneDeer(x, y, angle, phase, size, antlers) {
  const hop = Math.abs(Math.sin(phase)) * 3;
  const stride = Math.sin(phase) * 6;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.beginPath();
  ctx.ellipse(2, 5, 20, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, -hop * 0.5);
  // Ноги: передние и задние пары шагают навстречу друг другу
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const [lx, ly, dir] of [[9, -7, 1], [9, 7, -1], [-10, -7, -1], [-10, 7, 1]]) {
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + stride * dir, ly + Math.sign(ly) * 4);
  }
  ctx.stroke();
  // Тело, брюшко, хвостик
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 8.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#9b6a43";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "#c99a6b";
  ctx.beginPath();
  ctx.ellipse(-1, 2.5, 11, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  toonCircle(-17, 0, 3.6, "#f4ead8", 2);
  // Шея и голова с ушами
  ctx.fillStyle = "#9b6a43";
  ctx.beginPath();
  ctx.ellipse(15, 0, 6, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  toonCircle(21, 0, 6, "#a87449", 2.5);
  toonCircle(26, 0, 2.2, "#3a2418", 0);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(18, side * 6.5, 3.2, 1.8, side * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = "#7d5133";
    ctx.fill();
  }
  if (antlers) {
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.lineWidth = 4.5;
    const branch = () => {
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(19, side * 3);
        ctx.lineTo(12, side * 13);
        ctx.moveTo(15, side * 9);
        ctx.lineTo(20, side * 14);
        ctx.moveTo(13, side * 11.5);
        ctx.lineTo(7, side * 14);
      }
      ctx.stroke();
    };
    branch();
    ctx.strokeStyle = "#ecdcb8";
    ctx.lineWidth = 2;
    branch();
  }
  ctx.restore();
}

// Сани с подарками («Санный путь», C1; карта с map.sleighs): деревянный короб на полозьях, мешок и коробки с
// подарками, впереди дуга с бубенчиком и фонарик, на облучке — скамейка цвета команды. Нос — по ходу (+x).
function drawGiftSleigh(actor) {
  const flashing = actor.hitFlash > 0;
  const white = (color) => (flashing ? "#ffffff" : color);
  const swing = Math.sin(game.elapsed * 9) * (actor.waiting ? 0.4 : 1.6);
  // На льду (C3) сани виляют — скользят
  const skid = surfaceAt(actor.x, actor.y) === "ice" ? Math.sin(game.elapsed * 7) * 0.22 : 0;
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(actor.hullAngle + skid);
  ctx.scale(1.2, 1.2);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  toonPath(-30, -14, 66, 36, 10);
  ctx.fill();
  // Полозья: длинные планки по бокам, спереди загнуты кольцом
  for (const side of [-1, 1]) {
    toonRect(-34, side * 17 - 3, 60, 6, 3, white("#c9d3de"), 2.5);
    ctx.beginPath();
    ctx.arc(28, side * 17 - side * 4, 5, side > 0 ? -Math.PI / 2 : Math.PI / 2, side > 0 ? Math.PI : -Math.PI, side < 0);
    ctx.lineWidth = 6;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = white("#c9d3de");
    ctx.stroke();
  }
  // Короб из досок с красной каймой
  toonRect(-30, -15, 44, 30, 6, white("#9a5b34"));
  if (!flashing) {
    ctx.strokeStyle = "rgba(60,30,14,.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const y of [-5, 5]) {
      ctx.moveTo(-28, y);
      ctx.lineTo(12, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "#d0443a";
    ctx.lineWidth = 2.5;
    toonPath(-27.5, -12.5, 39, 25, 4);
    ctx.stroke();
  }
  // Мешок с подарками и коробки с лентами
  toonCircle(-17, -2, 10.5, white("#c9a46a"), 2.5);
  if (!flashing) {
    toonCircle(-9, -4, 3, "#e0453a", 1.5);
    ctx.strokeStyle = "rgba(90,60,24,.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-22, -8);
    ctx.lineTo(-14, 4);
    ctx.stroke();
  }
  for (const [bx, by, size, color, ribbon] of [[-4, 4, 11, "#d0534a", "#ffd15f"], [-1, -10, 9, "#3fa56b", "#fff6c8"], [-27, 6, 8, "#4f8de0", "#ffd15f"]]) {
    toonRect(bx - size / 2, by - size / 2, size, size, 2, white(color), 2);
    if (!flashing) {
      ctx.fillStyle = ribbon;
      ctx.fillRect(bx - 1, by - size / 2 + 1, 2, size - 2);
      ctx.fillRect(bx - size / 2 + 1, by - 1, size - 2, 2);
    }
  }
  // Облучок цвета команды
  toonRect(13, -12, 9, 24, 3, white(actor.palette.color), 2.5);
  // Дуга с бубенчиком и фонарик на углу
  ctx.beginPath();
  ctx.arc(19, 0, 15, -Math.PI / 2.4, Math.PI / 2.4);
  ctx.lineWidth = 6;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = white("#d0443a");
  ctx.stroke();
  toonCircle(34 + swing * 0.4, swing, 4.5, white("#f2c14e"), 2);
  toonCircle(16, -15, 3.5, white("#fff1a8"), 2);
  ctx.restore();
}

// След полозьев за санями (C1): точки пути, по которым сани уже проехали. Ведётся здесь, по кадрам, — у гостя
// сани приходят снимками, так след одинаковый у всех. Новая карта — новый след
// Трещины на льду (C3): где след саней прошёл по льду — паутинка трещин, остаётся до конца боя
let sleighTrail = [];
let sleighTrailMap = null;
let iceCracks = [];
function drawSleighTrail() {
  if (sleighTrailMap !== game.map) {
    sleighTrailMap = game.map;
    sleighTrail = [];
    iceCracks = [];
  }
  const sleigh = game.actors.find((actor) => actor.kind === "truck" && actor.alive);
  if (sleigh) {
    const last = sleighTrail[sleighTrail.length - 1];
    if (!last || Math.hypot(sleigh.x - last.x, sleigh.y - last.y) > 14) {
      if (last && Math.hypot(sleigh.x - last.x, sleigh.y - last.y) > 200) sleighTrail.push(null); // прыжок — разрыв следа
      sleighTrail.push({ x: sleigh.x, y: sleigh.y });
      const lastCrack = iceCracks[iceCracks.length - 1];
      if (surfaceAt(sleigh.x, sleigh.y) === "ice" && (!lastCrack || Math.hypot(sleigh.x - lastCrack.x, sleigh.y - lastCrack.y) > 46)) {
        iceCracks.push(makeCrack(sleigh.x, sleigh.y));
      }
    }
  }
  if (iceCracks.length) drawIceCracks();
  if (sleighTrail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [offset, color, width] of [[0, "rgba(120,150,190,.14)", 34], [-19, "rgba(80,110,160,.5)", 3.5], [19, "rgba(80,110,160,.5)", 3.5]]) {
    ctx.beginPath();
    let pen = false;
    for (let index = 0; index < sleighTrail.length; index += 1) {
      const point = sleighTrail[index];
      const next = sleighTrail[index + 1] || point;
      const prev = sleighTrail[index - 1] || point;
      if (!point) {
        pen = false;
        continue;
      }
      const dx = (next || point).x - (prev || point).x;
      const dy = (next || point).y - (prev || point).y;
      const length = Math.hypot(dx, dy) || 1;
      const x = point.x - dy / length * offset;
      const y = point.y + dx / length * offset;
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}

// Трещина: 4–6 ломаных лучей из точки, с отростками; форма — от координат (у всех одинаковая)
function makeCrack(x, y) {
  let seed = (Math.round(x) * 73856093) ^ (Math.round(y) * 19349663);
  const random = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const rays = [];
  const count = 3 + Math.floor(random() * 2);
  for (let index = 0; index < count; index += 1) {
    let angle = (index / count) * Math.PI * 2 + random() * 0.8;
    let px = x;
    let py = y;
    const points = [[px, py]];
    const steps = 2 + Math.floor(random() * 3);
    for (let step = 0; step < steps; step += 1) {
      angle += (random() - 0.5) * 0.9;
      const length = 10 + random() * 16;
      px += Math.cos(angle) * length;
      py += Math.sin(angle) * length;
      points.push([px, py]);
      if (random() < 0.3) rays.push([[px, py], [px + Math.cos(angle + 1) * 9, py + Math.sin(angle + 1) * 9]]);
    }
    rays.push(points);
  }
  return { x, y, rays };
}

function drawIceCracks() {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [color, width] of [["rgba(60,100,140,.45)", 3.2], ["rgba(240,250,255,.95)", 1.4]]) {
    ctx.beginPath();
    for (const crack of iceCracks) {
      for (const ray of crack.rays) {
        ctx.moveTo(ray[0][0], ray[0][1]);
        for (let index = 1; index < ray.length; index += 1) ctx.lineTo(ray[index][0], ray[index][1]);
      }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.restore();
}

// Грузовик: кабина и кузов с бочками, поворачивается по ходу движения.
function drawTruck(actor) {
  if (actor.kind === "truck" && game.map.sleighs) {
    drawGiftSleigh(actor);
    return;
  }
  const flashing = actor.hitFlash > 0;
  const palette = actor.palette;
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(actor.hullAngle);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  toonPath(-30, -16, 64, 38, 8);
  ctx.fill();
  for (const wheelX of [-20, 16]) {
    toonRect(wheelX - 7, -20, 14, 8, 3, "#2e3342", 2.5);
    toonRect(wheelX - 7, 12, 14, 8, 3, "#2e3342", 2.5);
  }
  if (actor.kind === "oreTruck") {
    // Вагонетка с рудой: серо-рыжие глыбы горкой
    toonRect(-30, -15, 42, 30, 5, flashing ? "#ffffff" : "#5d6168");
    if (!flashing) {
      for (const [bx, by, size, color] of [[-21, -6, 6, "#8a5a3a"], [-11, 5, 7, "#a46b42"], [-4, -5, 6, "#6f7680"], [-20, 7, 5, "#c48a54"], [-11, -4, 5, "#9b9fa6"]]) {
        toonCircle(bx, by, size, color, 2);
      }
    }
  } else if (actor.jamCharge !== undefined) {
    // Глушилка Гайки (W1): серый короб, тарелка антенны и голубой огонёк заряда
    toonRect(-30, -15, 42, 30, 5, flashing ? "#ffffff" : "#6b7480");
    if (!flashing) {
      toonRect(-26, -11, 10, 22, 2, "#4a525c", 2);
      toonCircle(-6, 0, 11, "#d9e2ea", 2.5);
      toonCircle(-6, 0, 4, actor.jamCharge >= 1 ? "#6fd3ff" : "#8a96a3", 2);
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-21, -8);
      ctx.lineTo(-21, -22);
      ctx.stroke();
      toonCircle(-21, -22, 3, actor.jamCharge >= 1 ? "#bff0ff" : "#d0534a", 1.5);
    }
  } else {
    toonRect(-30, -15, 42, 30, 5, flashing ? "#ffffff" : "#8a6a44");
    for (const [bx, by] of [[-20, -6], [-20, 6], [-6, -6], [-6, 6]]) toonCircle(bx, by, 5.5, flashing ? "#ffffff" : "#d0534a", 2);
  }
  toonRect(13, -14, 20, 28, 6, flashing ? "#ffffff" : palette.color);
  if (!flashing) {
    toonRect(23, -10, 7, 20, 2, "#bfeaff", 2);
    toonRect(15, -11, 6, 22, 2, palette.light, 0);
  }
  ctx.restore();
  if (actor.jamCharge !== undefined && actor.alive) drawJamCharge(actor);
}

// Заряд глушилки (W1): кольцо вокруг грузовика заполняется; заряженное — пульсирует голубым
function drawJamCharge(actor) {
  const charge = actor.jamCharge;
  const radius = 46;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(20,30,40,.35)";
  ctx.beginPath();
  ctx.arc(actor.x, actor.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  if (charge >= 1) {
    const pulse = 0.55 + Math.sin(game.elapsed * 6) * 0.3;
    ctx.strokeStyle = "rgba(111,211,255," + pulse + ")";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(191,240,255," + pulse * 0.5 + ")";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, radius + 7 + Math.sin(game.elapsed * 6) * 2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (charge > 0) {
    ctx.strokeStyle = "#6fd3ff";
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    ctx.stroke();
  }
  ctx.restore();
}

// --- Доп. задания: вещи на земле, подбитый союзник, радиовышка ---
function drawSideItems() {
  if (game.catRun) drawCatRun();
  for (const [kind, x, y] of game.sideItems) {
    if (kind.startsWith("relic-")) {
      drawRelic(kind, x, y);
      continue;
    }
    if (kind === "giftSack" || kind === "catSack") {
      drawGiftSack(x, y, kind === "catSack");
      continue;
    }
    const bob = Math.sin(game.elapsed * 3 + x) * 2;
    // Мягкое оранжевое свечение, чтобы вещь было видно среди травы и песка
    const glow = 0.25 + Math.sin(game.elapsed * 4 + y) * 0.1;
    ctx.fillStyle = "rgba(255,179,71," + glow + ")";
    ctx.beginPath();
    ctx.arc(x, y, kind === "wreck" ? 58 : 40, 0, Math.PI * 2);
    ctx.fill();
    // Расходящееся кольцо — видно издалека
    const ring = (game.elapsed * 0.7 + x * 0.001) % 1;
    ctx.strokeStyle = "rgba(255,179,71," + (0.7 * (1 - ring)) + ")";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 30 + ring * 50, 0, Math.PI * 2);
    ctx.stroke();
    if (kind === "wreck") {
      drawWreck(x, y);
      continue;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.4, 1.4);
    ctx.translate(-x, -y);
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 15, 17, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (kind === "lantern") {
      drawLanternItem(x, y, bob);
    } else if (kind === "barrel" || kind === "canister") {
      const body = kind === "barrel" ? "#c8423a" : "#3f8fd0";
      toonRect(x - 11, y - 16 + bob, 22, 30, 6, body);
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.fillRect(x - 7, y - 12 + bob, 4, 22);
      toonRect(x - 11, y - 6 + bob, 22, 4, 1, "#2a2f3a", 0);
      toonRect(x - 4, y - 21 + bob, 8, 6, 2, "#d9dde4", 2);
      if (kind === "canister") toonText("~", x + 2, y + 10 + bob, 13, "#ffffff", 900);
    } else if (kind === "wrench") {
      drawWrench(ctx, x, y + bob);
    } else if (kind === "floppy") {
      // Дискета: синий корпус, металлическая шторка, белая наклейка
      toonRect(x - 13, y - 13 + bob, 26, 26, 3, "#3b5ca8");
      toonRect(x - 7, y - 13 + bob, 14, 9, 1, "#cfd8e6", 2);
      toonRect(x - 2, y - 11 + bob, 4, 5, 0, "#3b5ca8", 0);
      toonRect(x - 9, y + 1 + bob, 18, 10, 2, "#f4f1e6", 2);
    } else if (kind === "parts") {
      toonRect(x - 15, y - 12 + bob, 30, 24, 5, "#7a828c");
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.rotate(game.elapsed);
      toonCircle(0, 0, 8, "#e8b83c", 2.5);
      for (let index = 0; index < 6; index += 1) {
        ctx.rotate(Math.PI / 3);
        toonRect(6, -2.5, 6, 5, 1, "#e8b83c", 2);
      }
      ctx.restore();
      toonCircle(x, y + bob, 3, TOON_OUTLINE, 0);
    } else {
      // Ящик тайника (cache) или патронный ящик (crate)
      const big = kind === "cache";
      const w = big ? 40 : 30;
      const h = big ? 30 : 24;
      toonRect(x - w / 2, y - h / 2 + bob, w, h, 4, big ? "#8a5a2c" : "#6d7a44");
      toonRect(x - w / 2, y - h / 2 + bob, w, 8, 3, big ? "#a8733c" : "#86955a", 2);
      toonRect(x - 4, y - h / 2 + 3 + bob, 8, 10, 2, "#e8c35a", 2);
      if (!big) toonText("•••", x, y + 9 + bob, 12, "#e8c35a", 900);
    }
    ctx.restore();
    toonText("◆", x, y - 36 + bob * 2, 20, "#ffb347", 900);
  }
}

// Дрон: квадрокоптер с четырьмя винтами. Летит — тень далеко внизу. Вплотную к танку мигает красным перед ударом.
function drawDrone(actor) {
  const flashing = actor.hitFlash > 0;
  let near = Infinity;
  for (const other of game.actors) {
    if (other.alive && other.team !== actor.team && other.kind === "tank") near = Math.min(near, Math.hypot(other.x - actor.x, other.y - actor.y));
  }
  const lost = game.dronesLostUntil != null && game.elapsed < game.dronesLostUntil && actor.team === 1;
  const diving = near < 170 && !lost;
  const lift = diving ? 8 : 16;
  if (!game.map.air) {
    ctx.fillStyle = "rgba(30,50,80,.22)";
    ctx.beginPath();
    ctx.ellipse(actor.x + lift * 0.6, actor.y + lift, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(Math.atan2(actor.aimY, actor.aimX));
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.lineTo(10, 10);
  ctx.moveTo(10, -10);
  ctx.lineTo(-10, 10);
  ctx.stroke();
  for (const [rx, ry] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) {
    ctx.fillStyle = "rgba(220,235,250,.55)";
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(40,50,70,.7)";
    ctx.lineWidth = 1.5;
    const spin = game.elapsed * 40 + rx;
    ctx.beginPath();
    ctx.moveTo(rx + Math.cos(spin) * 7, ry + Math.sin(spin) * 7);
    ctx.lineTo(rx - Math.cos(spin) * 7, ry - Math.sin(spin) * 7);
    ctx.stroke();
  }
  toonCircle(0, 0, 8, flashing ? "#ffffff" : actor.palette.color, 2.5);
  const blink = diving && Math.sin(game.elapsed * 30) > 0;
  toonCircle(4, 0, 3, lost ? "#59606b" : blink ? "#ff3344" : "#ffe08a", 1.5);
  ctx.restore();
  if (lost) drawNoSignal(actor.x, actor.y - 26);
}

// Значок «нет сигнала» над дроном без связи (A3): три полоски-деления и красная черта поперёк, мигает
function drawNoSignal(x, y) {
  if (Math.sin(game.elapsed * 7) < -0.6) return;
  for (let index = 0; index < 3; index += 1) {
    const h = 5 + index * 4;
    toonRect(x - 9 + index * 7, y + 6 - h, 5, h, 1, "#d8e2ee", 1.5);
  }
  ctx.strokeStyle = "#ff4a4a";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 7);
  ctx.lineTo(x + 11, y - 9);
  ctx.stroke();
}

// «Метель»: большая шестивинтовая матка роя с ледяным ядром. Перед роем ядро светится белым, перед кольцом — красным.
// Купол станции «Полюс» (L2, «Метель»): бетонное кольцо и шесть стальных лепестков под снегом. Раскрылся
// (game.domeOpenAt) — лепестки уходят к ободу с поворотом (как заслонки «Горна»), внутри шахта с синим светом,
// туда вихрем сыплется снег. «Метель» поднимается из шахты (queenRise)
function domeOpenness() {
  if (game.domeOpenAt == null) return 0;
  const k = Math.min(1, Math.max(0, (game.elapsed - game.domeOpenAt) / DOME.open));
  return k * k * (3 - 2 * k);
}

function queenRise() {
  if (game.domeOpenAt == null) return game.map.walls.some((wall) => wall.kind === "dome") ? 0 : 1;
  const k = Math.min(1, Math.max(0, (game.elapsed - game.domeOpenAt - DOME.rise[0]) / (DOME.rise[1] - DOME.rise[0])));
  return 1 - (1 - k) ** 3;
}

function drawDome(obstacle) {
  const x = obstacle.x + obstacle.w / 2;
  const y = obstacle.y + obstacle.h / 2;
  const R = obstacle.w * 0.7;
  const open = domeOpenness();
  const time = game.elapsed;
  ctx.fillStyle = "rgba(20,40,70,.3)";
  ctx.beginPath();
  ctx.ellipse(x + 12, y + 16, R * 1.04, R * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();
  // Бетонное кольцо с полосами и снегом
  toonCircle(x, y, R, "#9aa6b2", 4);
  ctx.save();
  ctx.lineWidth = 6;
  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = "rgba(240,196,40,.75)";
  ctx.beginPath();
  ctx.arc(x, y, R * 0.93, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for (let index = 0; index < 9; index += 1) {
    const angle = -2.6 + index * 0.26;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * R * 0.95, y + Math.sin(angle) * R * 0.95, 7 + (index % 3) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Шахта: темно, со дна — синий свет роя
  const inner = R * 0.84;
  if (open > 0) {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, inner);
    glow.addColorStop(0, "rgba(150,230,255," + (0.35 + open * 0.5 + Math.sin(time * 4) * 0.08) + ")");
    glow.addColorStop(0.45, "#1d3550");
    glow.addColorStop(1, "#0b1424");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, inner, 0, Math.PI * 2);
    ctx.fill();
    // Снег вихрем сыплется внутрь
    ctx.fillStyle = "#ffffff";
    for (let index = 0; index < 26; index += 1) {
      const phase = (time * 0.45 + index * 0.137) % 1;
      const angle = index * 2.4 + time * 0.8 + phase * 2;
      const radius = inner * (1.15 - phase) * open;
      ctx.globalAlpha = Math.min(1, (1 - phase) * 1.6) * 0.85;
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 1.2 + 2.6 * (1 - phase), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Лепестки: от hole до обода; свет слева сверху
  const hole = inner * 0.72 * open;
  for (let index = 0; index < 6; index += 1) {
    const from = index * Math.PI / 3 + 0.02 + open * 0.45;
    const to = from + Math.PI / 3 - 0.04 - open * 0.12;
    const light = 0.5 + 0.5 * Math.cos((from + to) / 2 + Math.PI * 0.75);
    ctx.beginPath();
    ctx.arc(x, y, inner, from, to);
    if (hole > 1) ctx.arc(x, y, hole, to, from, true);
    else ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = "rgb(" + Math.round(150 + light * 80) + "," + Math.round(166 + light * 74) + "," + Math.round(184 + light * 62) + ")";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    // Шапка снега на лепестке — пока закрыт, потом осыпается
    if (open < 1) {
      const mid = (from + to) / 2;
      const along = hole + (inner - hole) * 0.55;
      ctx.fillStyle = "rgba(255,255,255," + (0.85 * (1 - open)).toFixed(3) + ")";
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(mid) * along, y + Math.sin(mid) * along, (inner - hole) * 0.22 + 4, (inner - hole) * 0.12 + 3, mid, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Красный огонь на ободе мигает; открылся — синий
  for (const angle of [-Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6]) {
    const lx = x + Math.cos(angle) * R * 0.93;
    const ly = y + Math.sin(angle) * R * 0.93;
    const on = Math.sin(time * 5 + angle) > 0;
    if (on) softGlow(lx, ly, 26, open > 0 ? "#8fd8ff" : "#ff5a4a");
    toonCircle(lx, ly, 5, on ? (open > 0 ? "#bff0ff" : "#ff7a6a") : "#5a4a4a", 2);
  }
}

function drawQueen(actor) {
  // «Метель» — своя, округлая (js/render-boss-winter.js); матка пустошей — ниже, как была
  if (String(game.map.id).startsWith("winter-6")) {
    const state = actor.bossState ? actor.bossState.mode : "idle";
    (game.map.air ? drawQueenSide : drawQueenTop)(ctx, actor, game.elapsed, state, actor.swarmed);
    return;
  }
  const flashing = actor.hitFlash > 0;
  const mode = actor.bossState ? actor.bossState.mode : "idle";
  const r = actor.radius;
  ctx.fillStyle = "rgba(30,50,80,.25)";
  ctx.beginPath();
  ctx.ellipse(actor.x + 22, actor.y + 34, r * 0.9, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (actor.swarmed) {
    ctx.strokeStyle = "rgba(127,216,255," + (0.45 + Math.sin(game.elapsed * 6) * 0.2) + ")";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(actor.x, actor.y, r + 30, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(game.elapsed * 0.6);
  for (let index = 0; index < 6; index += 1) {
    const angle = index * Math.PI / 3;
    const ax = Math.cos(angle) * r * 1.15;
    const ay = Math.sin(angle) * r * 1.15;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = "rgba(220,235,250,.5)";
    ctx.beginPath();
    ctx.arc(ax, ay, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(40,50,70,.7)";
    ctx.lineWidth = 2.5;
    const spin = game.elapsed * 30 + index;
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(spin) * r * 0.4, ay + Math.sin(spin) * r * 0.4);
    ctx.lineTo(ax - Math.cos(spin) * r * 0.4, ay - Math.sin(spin) * r * 0.4);
    ctx.stroke();
  }
  ctx.restore();
  // Корпус-шестигранник
  ctx.beginPath();
  for (let index = 0; index < 6; index += 1) {
    const angle = index * Math.PI / 3 + Math.PI / 6;
    ctx.lineTo(actor.x + Math.cos(angle) * r * 0.85, actor.y + Math.sin(angle) * r * 0.85);
  }
  ctx.closePath();
  ctx.fillStyle = flashing ? "#ffffff" : "#5a6b86";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  const charging = mode === "call" || mode === "ringCharge";
  const glow = charging ? 0.6 + Math.sin(game.elapsed * 20) * 0.4 : 0.5 + Math.sin(game.elapsed * 3) * 0.2;
  const core = mode === "ringCharge" ? "255,90,100" : charging ? "255,255,255" : "127,216,255";
  ctx.fillStyle = "rgba(" + core + "," + (glow * 0.35) + ")";
  ctx.beginPath();
  ctx.arc(actor.x, actor.y, r * (charging ? 1.1 : 0.7), 0, Math.PI * 2);
  ctx.fill();
  toonCircle(actor.x, actor.y, r * 0.4, flashing ? "#ffffff" : "rgb(" + core + ")", 3);
  // Снежинка в ядре
  ctx.strokeStyle = "rgba(255,255,255,.9)";
  ctx.lineWidth = 2;
  for (let index = 0; index < 3; index += 1) {
    const angle = index * Math.PI / 3 + game.elapsed;
    ctx.beginPath();
    ctx.moveTo(actor.x - Math.cos(angle) * r * 0.3, actor.y - Math.sin(angle) * r * 0.3);
    ctx.lineTo(actor.x + Math.cos(angle) * r * 0.3, actor.y + Math.sin(angle) * r * 0.3);
    ctx.stroke();
  }
}

// Подбитый танк союзника: стоит наискосок, дымит и просит помощи.
function drawWreck(x, y) {
  const palette = PALETTE[0];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.2, 1.2);
  ctx.rotate(-0.5);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  toonPath(-22, -14, 50, 34, 8);
  ctx.fill();
  toonRect(-26, -20, 52, 10, 4, "#2e3342", 2.5);
  toonRect(-26, 10, 52, 10, 4, "#2e3342", 2.5);
  toonRect(-24, -14, 48, 28, 7, "#5d6470");
  toonRect(-18, -10, 30, 20, 5, palette.color, 2.5);
  toonCircle(-2, 0, 10, palette.dark, 2.5);
  toonRect(6, -3, 22, 6, 2, "#5d6470", 2.5);
  ctx.restore();
  // Дымок
  for (let index = 0; index < 3; index += 1) {
    const phase = (game.elapsed * 0.6 + index / 3) % 1;
    ctx.fillStyle = "rgba(70,70,76," + (0.45 * (1 - phase)) + ")";
    ctx.beginPath();
    ctx.arc(x - 4 + Math.sin(phase * 6 + index) * 6, y - 10 - phase * 46, 7 + phase * 10, 0, Math.PI * 2);
    ctx.fill();
  }
  const pulse = 1 + Math.sin(game.elapsed * 5) * 0.08;
  toonRect(x - 22 * pulse, y - 58, 44 * pulse, 20, 8, "#ffb347", 3);
  toonText("SOS", x, y - 43, 14, "#ffffff", 900);
}

// Радиовышка врага: решётчатая мачта на бетонной плите, мигает огонёк.
function drawRadio(actor) {
  const w = actor.width;
  const h = actor.height;
  const flashing = actor.hitFlash > 0;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(actor.x - w / 2 + 8, actor.y - h / 2 + 10, w, h);
  toonRect(actor.x - w / 2, actor.y - h / 2, w, h, 6, flashing ? "#ffffff" : "#6a6e78", 4);
  ctx.strokeStyle = flashing ? "#ffffff" : "#3d4450";
  ctx.lineWidth = 3.5;
  const top = actor.y - h / 2 - 34;
  ctx.beginPath();
  ctx.moveTo(actor.x - 16, actor.y + 12);
  ctx.lineTo(actor.x, top);
  ctx.lineTo(actor.x + 16, actor.y + 12);
  for (let step = 0; step < 4; step += 1) {
    const ty = actor.y + 12 - (step + 1) * (actor.y + 12 - top) / 5;
    const half = 16 * (1 - (step + 1) / 5);
    ctx.moveTo(actor.x - half, ty);
    ctx.lineTo(actor.x + half, ty + 8);
  }
  ctx.stroke();
  ctx.strokeStyle = flashing ? "#ffffff" : "#c9ccd2";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Волны радиосигнала
  const wave = (game.elapsed * 0.9) % 1;
  ctx.strokeStyle = "rgba(255,120,120," + (1 - wave) + ")";
  ctx.lineWidth = 2.5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(actor.x, top, 10 + wave * 22, side < 0 ? Math.PI * 0.75 : -Math.PI * 0.25, side < 0 ? Math.PI * 1.25 : Math.PI * 0.25);
    ctx.stroke();
  }
  toonCircle(actor.x, top, 5, Math.sin(game.elapsed * 6) > 0 ? "#ff5d6a" : "#7a2a30", 2);
}

// Полоски здоровья и имена рисуются поверх крон деревьев.
function drawActorLabels() {
  // Приманка подписана как её хозяин — иначе её сразу видно
  for (const decoy of game.gadgets) {
    if (decoy.type !== "decoy" || hiddenFromMe(decoy)) continue;
    const owner = decoy.owner;
    const top = decoy.y - decoy.radius - (volumeOn() ? LIFT : 0);
    toonMeter(decoy.x - 23, top - 21, 46, 8, owner.health / owner.maxHealth,
      owner.health / owner.maxHealth <= 0.25 ? "#ff5d6a" : "#6ee59f", Math.min(owner.maxHealth, 10));
    toonText(owner.name, decoy.x, top - 28, 15, isViewer(owner) ? playerColor(owner) : "#ffffff");
  }
  for (const actor of game.actors) {
    if (!actor.alive || actor.kind === "drone" || actor.kind === "rollLog" || hiddenFromMe(actor) || !actorOnView(actor)) continue;
    // «Дредноут» прячется в чаще или уже гибнет — без подписи
    if (actor === game.boss && actor.bossState && (actor.bossState.mode === "hidden" || actor.bossState.mode === "dying")) continue;
    // Перевал: в тёмном туннеле поезд «Бубенчика» не подписан — видно только по выстрелам
    if (game.pass && PASS_KINDS.has(actor.kind) && tunnelAt(game.map.pass.route, game.pass.dist + actor.x)) continue;
    // У депо «Бубенчик» уезжает за стену — без подписи
    if (game.pass && actor.kind === "passLoco" && game.pass.depot != null) continue;
    if (actor.kind === "queen" && queenLeaving(game.bossFx, factoryClock()) > 0) continue; // «Метель» улетает
    const building = actor.kind === "depot" || actor.kind === "drill" || actor.kind === "radio" || actor.kind === "console" || actor.kind === "pillar" || actor.kind === "diesel";
    const big = actor.kind === "boss" || actor.kind === "mainGun" || actor.kind === "fort" || actor.kind === "queen" || actor.kind === "forge" || actor.kind === "keep" || actor.kind === "passLoco" || actor.kind === "boiler";
    const top = building ? actor.y - actor.height / 2 : actor.kind === "keep" ? actor.y - actor.radius * 1.5 : actor.kind === "fort" || actor.kind === "forge" ? actor.y - actor.radius * 1.2
      : actor.kind === "queen" ? actor.y - actor.radius - 30 : game.map.air && actor.kind === "tank" ? actor.y - 72 : actor.y - actor.radius - (volumeOn() ? LIFT : 0);
    const segments = Math.min(actor.maxHealth, 10);
    const width = actor.kind === "keep" ? 110 : big ? 0 : building || actor.kind === "truck" || actor.kind === "oreTruck" ? 70 : actor.kind === "generator" ? 56 : 46;
    if (width) {
      toonMeter(actor.x - width / 2, top - 21, width, 8, actor.health / actor.maxHealth,
        actor.health / actor.maxHealth <= 0.25 ? "#ff5d6a" : "#6ee59f", segments);
    }
    // Игрок у экрана без геймпада (отключили или не тот номер) — так и пишем, чтобы было понятно, почему стоит.
    const noPad = actor.local && !padState(actor.padIndex) ? TEXT.render["drawActorLabels.1"] : "";
    const label = actor.name + noPad + (actor.buffs.quad > 0 ? " ×4" : actor.buffs.damage > 0 ? " ×2" : "") + (actor.buffs.speed > 0 ? " »" : "");
    toonText(label, actor.x, top - (width ? 28 : 12), big ? 20 : 15,
      isViewer(actor) ? playerColor(actor) : big ? "#e3d4ff" : actor.ace ? "#ffb347" : "#ffffff");
    if (isViewer(actor)) {
      const weapon = weaponOf(actor);
      if (weapon.heat) {
        // Пулемёт: шкала нагрева — жёлтая, к 70% оранжевая, раскалённый — красный
        const heat = actor.heat || 0;
        toonMeter(actor.x - 22, actor.y + actor.radius + 10, 44, 7, heat,
          heat >= 1 ? "#ff3b4e" : heat >= 0.7 ? "#ff8a3d" : "#ffc879", 1);
        if (heat >= 1) toonText("🔥", actor.x - 32, actor.y + actor.radius + 18, 13, "#ffffff");
      } else {
        const reloading = actor.reloadTimer > 0;
        const progress = reloading ? 1 - actor.reloadTimer / weapon.reload : actor.ammo / weapon.magazine;
        toonMeter(actor.x - 22, actor.y + actor.radius + 10, 44, 7, progress,
          reloading ? "#ffc879" : actor.palette.flag, reloading ? 1 : Math.min(weapon.magazine, 12));
      }
      drawModuleBadge(actor);
    }
  }
}

// Босс целится для тарана: красная полоса на земле.
// Таран целится: полоса разгона на земле (мигает), в разгоне — яркая
function drawRamTelegraphs() {
  for (const actor of game.actors) {
    const aim = actor.ramAim;
    if (!aim || !actor.alive) continue;
    const length = 420;
    ctx.save();
    ctx.globalAlpha = aim.charging ? 0.5 : 0.25 + Math.sin(game.elapsed * 22) * 0.12;
    ctx.strokeStyle = "#ff3b4e";
    ctx.lineCap = "round";
    ctx.lineWidth = actor.radius * 2;
    ctx.beginPath();
    ctx.moveTo(actor.x, actor.y);
    ctx.lineTo(actor.x + aim.x * length, actor.y + aim.y * length);
    ctx.stroke();
    ctx.globalAlpha = 0.85;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -game.elapsed * 140;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffd1d6";
    ctx.stroke();
    ctx.restore();
  }
}

function drawBossTelegraph() {
  drawRamTelegraphs();
  const boss = game.boss;
  if (!boss || !boss.alive || boss.bossState.mode !== "aim") return;
  const state = boss.bossState;
  const length = game.map.lair ? 1700 : 620; // в овраге Дредноут таранит через всю поляну (js/boss-forest.js)
  ctx.save();
  ctx.globalAlpha = 0.35 + Math.sin(game.elapsed * 25) * 0.15;
  ctx.strokeStyle = "#ff3b4e";
  ctx.lineCap = "round";
  ctx.lineWidth = boss.radius * 2;
  ctx.beginPath();
  ctx.moveTo(boss.x, boss.y);
  ctx.lineTo(boss.x + state.chargeX * length, boss.y + state.chargeY * length);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.setLineDash([16, 12]);
  ctx.lineDashOffset = -game.elapsed * 120;
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#ffd1d6";
  ctx.stroke();
  ctx.restore();
}

// Полоса здоровья босса внизу экрана.
function drawBossBar() {
  const boss = game.boss;
  if (!boss || !boss.alive) return;
  // Мирный «Бубенчик» на площади (calm/leave/gone, campaign.js) — ещё не бой; режим приходит и гостю
  if (boss.bossState && ["calm", "leave", "gone", "dying"].includes(boss.bossState.mode)) return;
  const width = Math.min(viewW * 0.6, 420 * cssUnit);
  const height = 14 * cssUnit;
  const x = viewW / 2 - width / 2;
  const y = viewH - 34 * cssUnit;
  // Главный калибр «Наковальни»: казённик открыт только после выстрела (js/boss-desert.js)
  const shut = boss.kind === "mainGun" && boss.bossState && boss.bossState.mode !== "open";
  // «Метель» ночью: пока её не сбили с неба лучом, урон почти не проходит (js/boss-winter.js)
  const inDark = Boolean(game.map.lampPosts) && boss.bossState && boss.bossState.mode !== "down";
  const shielded = boss.domed || boss.swarmed || shut || inDark;
  toonMeter(x, y, width, height, boss.health / boss.maxHealth, shielded ? "#7fd8ff" : "#b28cff", 10);
  toonText(boss.name.toUpperCase() + (shut ? TEXT.render["drawBossBar.shut"] : inDark ? TEXT.render["drawBossBar.dark"] : boss.domed ? (boss.kind === "boss" ? TEXT.render["drawBossBar.hidden"] : boss.kind === "forge" ? TEXT.render["drawBossBar.1"] : TEXT.render["drawBossBar.2"]) : boss.swarmed ? (boss.kind === "sleigh" ? TEXT.render["drawBossBar.3"] : TEXT.render["drawBossBar.4"]) : ""), viewW / 2, y - 7 * cssUnit, 16 * cssUnit, shielded ? "#bfefff" : "#e3d4ff", 900);
}

// Котёл «Бубенчика» (сцены 4 и 5 «Рождества»): вверху большая полоска его здоровья, мало — мигает
function drawBoilerBar() {
  const target = game.actors.find((actor) => actor.alive && actor.kind === "boiler");
  if (!target) return;
  const width = Math.min(viewW * 0.7, 640 * cssUnit);
  const height = 18 * cssUnit;
  const x = viewW / 2 - width / 2;
  const y = 104 * cssUnit;
  const ratio = Math.max(0, Math.min(1, target.health / target.maxHealth));
  const blink = ratio < 0.2 && Math.floor(game.elapsed * 5) % 2 === 0;
  toonMeter(x, y, width, height, ratio, target.domed ? "#7fd8ff" : blink ? "#ffd15f" : "#ff6a2a", 12);
  toonText(TEXT["xmas-6"]["boiler.bar"] + (target.domed ? TEXT["xmas-6"]["boiler.barGuard"] : ""), viewW / 2, y + height + 20 * cssUnit, 16 * cssUnit, "#ffd7b0", 900);
}

// Перевал «Рождества»: у каждого свои санки — вперёд-назад по колее, башня, модуль. Подсказка в левом верхнем углу первые 12 с сцены.
// Рисуется у каждого экрана своя (гостю — под его устройство)
const PASS_HINT_START = 12;
let passHint = null; // { map, since }
function drawPassHint() {
  const pass = game.pass;
  if (!pass) {
    passHint = null;
    return;
  }
  if (!passHint || passHint.map !== game.map) passHint = { map: game.map, since: game.elapsed };
  if (game.controlsLocked && game.elapsed - passHint.since < 1) passHint.since = game.elapsed; // заставка перед стартом — отсчёт ещё не идёт
  if (game.phase !== "running" || game.controlsLocked || pass.hook) return; // у моста своя подсказка — «Жми модуль»
  const left = passHint.since + PASS_HINT_START - game.elapsed;
  if (left <= 0) return;
  const texts = TEXT["xmas-6"];
  const device = controlsDevice();
  const padLines = () => texts["pass.controls.pad"](padLabel("RT"), padLabel("A"));
  const lines = device === "pad" ? padLines() : [...texts["pass.controls." + device]];
  // У одного экрана с геймпадами — ещё строки для геймпада
  if (device !== "pad" && viewers().length > 1 && connectedPads().length) lines.push(...padLines());
  // В левом верхнем углу, по левому краю: посередине вверху — окно реплик, справа — поезд «Бубенчика», внизу — санки
  const size = 15 * cssUnit;
  const small = 13 * cssUnit;
  const pad = 12 * cssUnit;
  ctx.save();
  ctx.globalAlpha = Math.min(1, left / 0.5);
  ctx.font = "900 " + size + "px system-ui, sans-serif";
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width), 0);
  ctx.font = "800 " + small + "px system-ui, sans-serif";
  const width = Math.max(widest, ctx.measureText(texts["pass.controls.ride"]).width) + pad * 2;
  const height = lines.length * size * 1.4 + small * 1.6 + pad * 1.4;
  const x = 14 * cssUnit;
  const y = 14 * cssUnit;
  toonRect(x, y, width, height, 12 * cssUnit, "rgba(16, 24, 44, 0.82)");
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size / 4);
  ctx.strokeStyle = TOON_OUTLINE;
  const line = (text, top, font, color) => {
    ctx.font = font;
    ctx.strokeText(text, x + pad, top);
    ctx.fillStyle = color;
    ctx.fillText(text, x + pad, top);
  };
  lines.forEach((text, index) => line(text, y + pad * 0.6 + size * (index * 1.4 + 1), "900 " + size + "px system-ui, sans-serif", "#ffd15f"));
  line(texts["pass.controls.ride"], y + height - pad * 0.8, "800 " + small + "px system-ui, sans-serif", "#cfe6ff");
  ctx.restore();
}

// «Карманный» мир финала (map.gb): последняя консоль собрана — вверху большая пиксельная полоска её здоровья
function drawConsoleBar() {
  if (game.pass) return drawPassHint();
  if (game.map.boiler || game.map.forest) return drawBoilerBar();
  if (!game.map.gb) return;
  const target = game.actors.find((actor) => actor.alive && actor.kind === "console");
  if (!target) return;
  const width = Math.min(viewW * 0.78, 760 * cssUnit);
  const height = 22 * cssUnit;
  const x = Math.round(viewW / 2 - width / 2);
  const y = Math.round(104 * cssUnit);
  const unit = Math.max(2, Math.round(3 * cssUnit));
  const ratio = Math.max(0, Math.min(1, target.health / target.maxHealth));
  ctx.save();
  // Рамка в два пикселя и подложка — четыре оттенка, как у мира
  ctx.fillStyle = GB_SHADES[0];
  ctx.fillRect(x - unit * 2, y - unit * 2, width + unit * 4, height + unit * 4);
  ctx.fillStyle = GB_SHADES[3];
  ctx.fillRect(x - unit, y - unit, width + unit * 2, height + unit * 2);
  ctx.fillStyle = GB_SHADES[2];
  ctx.fillRect(x, y, width, height);
  // Заполнение — блоками; мигает, когда мало
  const blocks = 40;
  const step = width / blocks;
  const full = Math.ceil(ratio * blocks);
  const blink = ratio < 0.25 && Math.floor(game.elapsed * 6) % 2 === 0;
  ctx.fillStyle = blink ? GB_SHADES[1] : GB_SHADES[0];
  for (let index = 0; index < full; index += 1) ctx.fillRect(Math.round(x + index * step + unit / 2), y + unit, Math.max(1, Math.round(step - unit)), height - unit * 2);
  ctx.restore();
  // Подпись — под полоской (над ней — окно реплик)
  toonText(target.name.toUpperCase(), viewW / 2, y + height + 22 * cssUnit, 17 * cssUnit, GB_SHADES[3], 900);
}

// --- Мини-карта: только если карта не помещается на экран ---
let minimapCache = null;
let minimapKey = "";

function minimapBase(map, width, height) {
  const key = map.id + ":" + Math.round(width) + ":" + game.obstacleVersion + ":" + (game.activeLayer || 0);
  if (game.activeLayer === UNDER) {
    if (minimapKey === key && minimapCache) return minimapCache;
    minimapKey = key;
    minimapCache = document.createElement("canvas");
    const pixels = Math.min(2, window.devicePixelRatio || 1);
    minimapCache.width = Math.round(width / cssUnit * pixels);
    minimapCache.height = Math.round(height / cssUnit * pixels);
    const g = minimapCache.getContext("2d");
    const scale = minimapCache.width / map.width;
    g.fillStyle = "#14110e";
    g.fillRect(0, 0, minimapCache.width, minimapCache.height);
    paintUnderFloor(g, map, scale, "#6b5d4b");
    g.fillStyle = "#ffe7a3";
    for (const mouth of map.caves || []) g.fillRect(mouth.x * scale - 3, mouth.y * scale - 3, 6, 6);
    return minimapCache;
  }
  if (minimapKey === key && minimapCache) return minimapCache;
  minimapKey = key;
  minimapCache = document.createElement("canvas");
  const pixels = Math.min(2, window.devicePixelRatio || 1);
  minimapCache.width = Math.round(width / cssUnit * pixels);
  minimapCache.height = Math.round(height / cssUnit * pixels);
  const g = minimapCache.getContext("2d");
  const scale = minimapCache.width / map.width;
  g.fillStyle = map.theme.ground;
  g.fillRect(0, 0, minimapCache.width, minimapCache.height);
  if (map.roads) {
    g.strokeStyle = map.theme.road;
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const road of map.roads) {
      g.lineWidth = Math.max(2, road.width * scale * 0.7);
      g.beginPath();
      road.path.forEach((point, index) => (index ? g.lineTo(point.x * scale, point.y * scale) : g.moveTo(point.x * scale, point.y * scale)));
      g.stroke();
    }
  }
  for (const shape of map.ice || []) {
    g.fillStyle = "#a9d3ea";
    g.beginPath();
    g.ellipse(shape.x * scale, shape.y * scale, shape.rx * scale, shape.ry * scale, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (map.rivers) {
    for (const river of map.rivers) {
      g.strokeStyle = river.frozen ? "#a9d3ea" : river.slag ? "#e0621e" : "#3f86b8";
      g.lineWidth = Math.max(2, river.width * scale);
      g.beginPath();
      river.path.forEach((point, index) => (index ? g.lineTo(point.x * scale, point.y * scale) : g.moveTo(point.x * scale, point.y * scale)));
      g.stroke();
    }
  }
  if (map.bridges) {
    g.fillStyle = "#c9a26a";
    for (const bridge of map.bridges) g.fillRect((bridge.x - 50) * scale, (bridge.y - 50) * scale, Math.max(3, 100 * scale), Math.max(3, 100 * scale));
  }
  paintMinimapHeights(g, map, scale);
  for (const obstacle of game.obstacles) {
    if (obstacle.kind === "water") continue;
    g.fillStyle = obstacle.kind === "void" ? "#02040a" : obstacle.kind === "tree" || obstacle.kind === "palm" ? (map.theme.style === "winter" ? "#2f5d4a" : "#1f4a27") : obstacle.kind === "cactus" ? "#4f7a44"
      : obstacle.kind === "cliff" ? (map.theme.style === "winter" ? "#6f7a88" : "#8a5030") : obstacle.kind === "house" ? (map.theme.style === "factory" ? "#7d838a" : map.theme.style === "sim" ? "#3f86b8" : "#c47a58") : obstacle.kind === "pipe" ? "#b0623a" : obstacle.kind === "lava" ? "#e0501a" : obstacle.kind === "gate" ? "#e0b532" : obstacle.kind === "xmasTree" ? "#ffd15f" : obstacle.destructible ? "#a87a42"
        : obstacle.owner ? "#d0534a" : "#9aa3ad";
    g.fillRect(obstacle.x * scale, obstacle.y * scale, Math.max(1.5, obstacle.w * scale), Math.max(1.5, obstacle.h * scale));
  }
  // Потайные ходы на мини-карте — как обычные деревья
  g.fillStyle = map.theme.style === "winter" ? "#2f5d4a" : "#1f4a27";
  for (const tree of map.secretTrees || []) g.fillRect(tree.x * scale, tree.y * scale, Math.max(1.5, tree.w * scale), Math.max(1.5, tree.h * scale));
  return minimapCache;
}

// Мини-карта стоит слева вверху; если игрок заехал к ней под край экрана или под ней своя крепость
// («Защита крепости») — уезжает вправо вверх, если там свободнее
// (на телефоне — левее кнопок ♪ ⛶ II, ниже стоят кнопки модуля и перезарядки) и возвращается, когда он отъедет.
const minimapDock = { right: false, slide: 0, at: 0, buttonsAt: 0, buttonsLeft: 0 };

function touchButtonsLeft() {
  const now = performance.now();
  if (now - minimapDock.buttonsAt < 500) return minimapDock.buttonsLeft;
  minimapDock.buttonsAt = now;
  minimapDock.buttonsLeft = 0;
  const box = document.querySelector(".touch-buttons");
  const rect = canvas.getBoundingClientRect();
  if (box && rect.width && box.offsetParent) {
    const buttons = box.getBoundingClientRect();
    if (buttons.width) minimapDock.buttonsLeft = Math.max(0, buttons.left - rect.left) * viewW / rect.width;
  }
  return minimapDock.buttonsLeft;
}

function updateMinimapDock(camera, width, height) {
  const margin = 10 * cssUnit;
  const buttonsLeft = touchButtonsLeft();
  const rightX = Math.max(margin, (buttonsLeft ? buttonsLeft - 8 * cssUnit : viewW - margin) - width);
  // Что карте нельзя закрывать: свой танк (вес 2) и свою крепость в «Защите крепости» (вес 1)
  const guarded = viewers().filter((actor) => actor.alive).map((actor) => ({ actor, radius: 0, weight: 2 }));
  const keep = game.fortress && game.fortress.keeps[game.player.team];
  if (keep && keep.alive) guarded.push({ actor: keep, radius: keep.radius, weight: 1 });
  // Сколько «весит» закрытое картой в положении left (px) с запасом pad
  const covered = (left, pad) => guarded.reduce((sum, { actor, radius, weight }) => {
    const sx = (actor.x - camera.x) * camera.zoom;
    const sy = (actor.y - camera.y) * camera.zoom;
    const r = radius * camera.zoom;
    const hit = sx + r > left - pad && sx - r < left + width + pad && sy - r < margin + height + pad && sy + r > 0;
    return sum + (hit ? weight : 0);
  }, 0);
  // Петля гистерезиса: уезжаем, когда закрыли бы что-то в 30 px от карты, а другое место свободно с запасом 90;
  // возвращаемся влево, когда там с запасом 90 не хуже, чем справа
  const near = 30 * cssUnit;
  const far = 90 * cssUnit;
  if (!minimapDock.right && covered(margin, near) > covered(rightX, far)) minimapDock.right = true;
  else if (minimapDock.right && covered(margin, far) <= covered(rightX, near)) minimapDock.right = false;
  const now = performance.now();
  const dt = Math.min(0.1, (now - (minimapDock.at || now)) / 1000);
  minimapDock.at = now;
  const target = minimapDock.right ? 1 : 0;
  minimapDock.slide += Math.sign(target - minimapDock.slide) * Math.min(Math.abs(target - minimapDock.slide), dt * 5);
  const t = minimapDock.slide * minimapDock.slide * (3 - 2 * minimapDock.slide);
  return { x: margin + (rightX - margin) * t, y: margin };
}

// Кого из танков видно на мини-карте — и о ком подсказывают стрелки у края экрана
function knownEnemies() {
  const me = game.player;
  // Награда «Разведданные» (доп. задание кампании): все враги на мини-карте до конца миссии — и в буре, и в дыму
  if (!me || (game.mission && game.mission.intel)) return () => true;
  // В буре враги на мини-карте видны только рядом — или возле «Сыча» отряда
  const stormSight = stormHere(me.x, me.y) > 0.4 ? 420 : Infinity;
  const scouted = scoutedBy(me.team);
  return (actor) => (actor.team === me.team || Math.hypot(actor.x - me.x, actor.y - me.y) <= stormSight || Boolean(scouted && scouted(actor))) &&
    !hiddenFromMe(actor);
}

function drawMinimap(camera) {
  const map = game.map;
  if (map.width <= camera.width + 1 && map.height <= camera.height + 1) return;
  // На телефоне боком экран низкий: карта меньше и не выше четверти экрана
  const phone = phoneLandscape.matches;
  let maxWidth = Math.min((phone ? 110 : 190) * cssUnit, viewW * (phone ? 0.14 : 0.2));
  if (phone) maxWidth = Math.min(maxWidth, viewH * 0.26 * map.width / map.height);
  const scale = maxWidth / map.width;
  const width = maxWidth;
  const height = map.height * scale;
  const { x, y } = updateMinimapDock(camera, width, height);
  ctx.save();
  // Подложка и сама карта полупрозрачные — сквозь них видно поле; точки танков и флагов чёткие
  ctx.globalAlpha = 0.55;
  toonRect(x - 3 * cssUnit, y - 3 * cssUnit, width + 6 * cssUnit, height + 6 * cssUnit, 8 * cssUnit, "#151722", 0);
  ctx.globalAlpha = 0.62;
  ctx.drawImage(minimapBase(map, width, height), x, y, width, height);
  ctx.globalAlpha = 1;
  const dot = (worldX, worldY, radius, color) => {
    ctx.beginPath();
    ctx.arc(x + worldX * scale, y + worldY * scale, radius * cssUnit, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (const zone of game.zones) dot(zone.x, zone.y, 5, "#fff6c8");
  // Доп. задания — оранжевые ромбики; «▶ Сюда» (следующий участок миссии) — жёлтый
  for (const marker of game.markers) {
    if (!marker.side && !marker.goal) continue;
    const mx = x + marker.x * scale;
    const my = y + marker.y * scale;
    const r = 4.5 * cssUnit;
    ctx.beginPath();
    ctx.moveTo(mx, my - r);
    ctx.lineTo(mx + r, my);
    ctx.lineTo(mx, my + r);
    ctx.lineTo(mx - r, my);
    ctx.closePath();
    ctx.fillStyle = marker.color;
    ctx.fill();
    ctx.lineWidth = 1.5 * cssUnit;
    ctx.strokeStyle = "#151722";
    ctx.stroke();
  }
  for (const point of game.points) dot(point.x, point.y, 5, point.owner >= 0 ? game.teams[point.owner].palette.color : "#d9e2e0");
  for (const flag of game.flags) {
    const position = flag.state === "carried" && flag.carrier ? flag.carrier : flag;
    dot(position.x, position.y, 4.5, game.teams[flag.team].palette.flag);
  }
  const known = knownEnemies();
  for (const actor of game.actors) {
    if (!actor.alive || isViewer(actor) || !known(actor)) continue;
    const size = actor.kind === "fort" || actor.kind === "forge" || actor.kind === "keep" ? 6 : actor.kind === "boss" || actor.kind === "queen" || actor.kind === "sleigh" ? 5 : actor.kind === "drone" ? 2 : actor.kind === "tank" || actor.kind === "turret" || actor.kind === "snowman" ? 3 : 4.5;
    dot(actor.x, actor.y, size, actor.palette.color);
  }
  for (const decoy of game.gadgets) {
    if (decoy.type === "decoy" && decoy.team !== game.player.team && !hiddenFromMe(decoy)) dot(decoy.x, decoy.y, 3, decoy.palette.color);
  }
  for (const actor of viewers()) {
    if (!actor.alive) continue;
    dot(actor.x, actor.y, 4.5, "#151722");
    dot(actor.x, actor.y, 3, playerColor(actor));
  }
  ctx.strokeStyle = "rgba(255,255,255,.7)";
  ctx.lineWidth = 1.5 * cssUnit;
  ctx.strokeRect(x + camera.x * scale, y + camera.y * scale, Math.min(camera.width, map.width) * scale, Math.min(camera.height, map.height) * scale);
  ctx.restore();
}

// --- Страж, кристалл, помощник ---
function drawGuardian() {
  const guardian = game.guardian;
  if (!guardian || !guardian.alive) return;
  ctx.save();
  ctx.translate(guardian.x, guardian.y);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath();
  ctx.ellipse(4, 10, guardian.radius, guardian.radius * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(Math.atan2(guardian.aimY, guardian.aimX) + Math.PI / 2);
  const r = guardian.radius;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.1);
  ctx.lineTo(r, r * 0.8);
  ctx.lineTo(-r, r * 0.8);
  ctx.closePath();
  ctx.fillStyle = guardian.hitFlash > 0 ? "#ffffff" : "#9c55d8";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  toonCircle(0, 0, 7, "#f0d7ff", 3);
  toonCircle(0, 0, 3, TOON_OUTLINE, 0);
  ctx.restore();
  toonMeter(guardian.x - 36, guardian.y - r - 22, 72, 9, guardian.health / GUARDIAN_HEALTH, "#c17cff", 4);
  toonText(TEXT.render["drawGuardian.1"], guardian.x, guardian.y - r - 29, 15, "#edddff");
}

function drawDiamond() {
  const diamond = game.diamond;
  if (!diamond) return;
  const pulse = 1 + Math.sin(game.elapsed * 5) * 0.1;
  const size = diamond.radius * pulse;
  ctx.save();
  ctx.translate(diamond.x, diamond.y);
  ctx.rotate(Math.PI / 4);
  softGlow(0, 0, size * 0.9 + 16, "#c38aff");
  toonRect(-size * 0.72, -size * 0.72, size * 1.44, size * 1.44, 3, "#a85cff");
  toonRect(-size * 0.5, -size * 0.5, size * 0.5, size * 0.5, 2, "#e4c8ff", 0);
  ctx.restore();
}

function drawCompanion() {
  const companion = game.companion;
  if (!companion) return;
  ctx.save();
  ctx.translate(companion.x, companion.y);
  ctx.rotate(Math.atan2(companion.aimY, companion.aimX));
  toonRect(-9, -9, 18, 18, 6, "#ff9d38");
  toonRect(6, -3, 9, 6, 2, TOON_OUTLINE, 0);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = "#ffe0a6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const spin = game.elapsed * 30;
  ctx.moveTo(companion.x + Math.cos(spin) * 13, companion.y - 12 + Math.sin(spin) * 3);
  ctx.lineTo(companion.x - Math.cos(spin) * 13, companion.y - 12 - Math.sin(spin) * 3);
  ctx.stroke();
  ctx.restore();
}

// --- Снаряды и лучи ---
function drawShell(bullet) {
  const t = Math.min(1, bullet.age / bullet.flight);
  // Метка падения: круг взрыва мигает всё чаще
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.35 * Math.abs(Math.sin(game.elapsed * (6 + t * 14)));
  ctx.strokeStyle = "#ff6a4d";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(bullet.targetX, bullet.targetY, bullet.splash, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255,106,77,.12)";
  ctx.fill();
  // Круг заливается от середины: дошёл до края — взрыв
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = "#ff6a4d";
  ctx.beginPath();
  ctx.arc(bullet.targetX, bullet.targetY, bullet.splash * t, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Тень на земле и мина в воздухе (по дуге)
  const height = Math.sin(t * Math.PI) * 120;
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.ellipse(bullet.x, bullet.y, 7 + (1 - height / 120) * 3, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Салют (вагоны «Бубенчика»): цветной шар с искрами вместо мины
  if (bullet.firework) {
    const colors = ["#ff5a4f", "#ffd15f", "#7dffb0", "#69c5ff"];
    const color = colors[Math.floor(game.elapsed * 12) % colors.length];
    softGlow(bullet.x, bullet.y - height, bullet.radius + 15, color);
    toonCircle(bullet.x, bullet.y - height, bullet.radius + 1, color, 2);
    return;
  }
  toonCircle(bullet.x, bullet.y - height, bullet.radius + height / 40, "#4a4f5e", 2.5);
  toonCircle(bullet.x - 2, bullet.y - height - 2, 2, "#9aa3b2", 0);
}

function drawRocket(bullet) {
  const angle = Math.atan2(bullet.vy, bullet.vx);
  ctx.save();
  ctx.translate(bullet.x, bullet.y);
  ctx.rotate(angle);
  ctx.fillStyle = Math.random() < 0.5 ? "#ffd36b" : "#ff7a2e";
  ctx.beginPath();
  ctx.moveTo(-8, -3);
  ctx.lineTo(-17 - Math.random() * 8, 0);
  ctx.lineTo(-8, 3);
  ctx.fill();
  toonRect(-9, -3.5, 16, 7, 3, "#e9edf3", 2);
  toonRect(4, -3.5, 5, 7, 3, bullet.seekTarget ? "#ff4d4d" : bullet.palette.color, 2);
  ctx.restore();
  if (Math.random() < 0.5) game.effects.push({ type: "spark", x: bullet.x, y: bullet.y, vx: 0, vy: 0, life: 0.4, maxLife: 0.4, color: "rgba(200,200,200,.6)", size: 4 });
}

function drawBullets(skip = null, only = null) {
  for (const bullet of only || game.bullets) {
    if (skip && skip.has(bullet)) continue;
    if (!onView(bullet.x, bullet.y, 120)) continue;
    if (bullet.kind === "shell") {
      drawShell(bullet);
      continue;
    }
    if (bullet.kind === "rocket") {
      drawRocket(bullet);
      continue;
    }
    if (bullet.kind === "slag") {
      drawSlagBlob(ctx, bullet, game.elapsed);
      continue;
    }
    if (bullet.kind === "bouncer") {
      softGlow(bullet.x, bullet.y, bullet.radius + (bullet.bounced ? 14 : 6), "#ffd15f");
      toonCircle(bullet.x, bullet.y, bullet.radius, bullet.bounced ? "#fff1b8" : "#ffd15f", 2);
      continue;
    }
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    if (bullet.kind === "snow") {
      // Снежок (уровень «Снежки»): белый комок с голубой тенью и снежной пылью позади
      const back = bullet.radius * 2.6;
      ctx.fillStyle = "rgba(220,240,255,.35)";
      ctx.beginPath();
      ctx.arc(bullet.x - bullet.vx / speed * back, bullet.y - bullet.vy / speed * back, bullet.radius * 0.7, 0, Math.PI * 2);
      ctx.fill();
      toonCircle(bullet.x, bullet.y, bullet.radius, "#ffffff", 2);
      ctx.fillStyle = "#cfe3f7";
      ctx.beginPath();
      ctx.arc(bullet.x + bullet.radius * 0.3, bullet.y + bullet.radius * 0.3, bullet.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (bullet.kind === "tracer") {
      // Трассер пулемёта: тонкая длинная светящаяся черта
      const tail = 22;
      ctx.lineCap = "round";
      ctx.strokeStyle = bullet.boosted ? "rgba(255,138,92,.5)" : "rgba(255,214,120,.45)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(bullet.x - bullet.vx / speed * tail, bullet.y - bullet.vy / speed * tail);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();
      ctx.strokeStyle = bullet.boosted ? "#ffd2bd" : "#fff4cf";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bullet.x - bullet.vx / speed * tail * 0.6, bullet.y - bullet.vy / speed * tail * 0.6);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();
      ctx.lineCap = "butt";
      continue;
    }
    const tailX = bullet.x - bullet.vx / speed * bullet.radius * 3;
    const tailY = bullet.y - bullet.vy / speed * bullet.radius * 3;
    ctx.lineCap = "round";
    ctx.strokeStyle = bullet.boosted ? "rgba(255,138,92,.55)" : "rgba(255,255,255,.35)";
    ctx.lineWidth = bullet.radius * 1.6;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
    ctx.lineCap = "butt";
    toonCircle(bullet.x, bullet.y, bullet.radius, bullet.boosted ? "#ffb08a" : bullet.palette.light, 2);
  }
}

function drawBeams() {
  ctx.save();
  ctx.lineCap = "round";
  for (const beam of game.beams) {
    if (beam.heal) continue; // луч лечения рисуется вместе с дронами, поверх всего
    const alpha = Math.max(0, beam.life / beam.maxLife);
    ctx.globalAlpha = alpha;
    if (beam.points) {
      // Молния теслы: ломаная, голубая
      ctx.lineJoin = "round";
      ctx.beginPath();
      beam.points.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
      ctx.strokeStyle = "rgba(80,200,255,.45)";
      ctx.lineWidth = 10 * alpha + 3;
      ctx.stroke();
      ctx.strokeStyle = "#bff4ff";
      ctx.lineWidth = 3.5 * alpha + 1;
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      continue;
    }
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.lineWidth = 14 * alpha + 4;
    ctx.beginPath();
    ctx.moveTo(beam.startX, beam.startY);
    ctx.lineTo(beam.endX, beam.endY);
    ctx.stroke();
    ctx.strokeStyle = beam.palette.color;
    ctx.lineWidth = 12 * alpha + 2;
    ctx.stroke();
    ctx.strokeStyle = "#f3feff";
    ctx.lineWidth = 4 * alpha + 1;
    ctx.stroke();
  }
  ctx.restore();
}

// --- Эффекты ---
function drawEffects() {
  for (const effect of game.effects) {
    if (!onView(effect.x, effect.y, 300 + (effect.radius || effect.size || 0) * 2)) continue;
    const t = effect.life / effect.maxLife;
    if (effect.type === "spark") {
      ctx.globalAlpha = t;
      ctx.fillStyle = effect.color;
      ctx.fillRect(effect.x - effect.size / 2, effect.y - effect.size / 2, effect.size, effect.size);
    } else if (effect.type === "debris") {
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.rotation);
      toonRect(-effect.size / 2, -effect.size / 2, effect.size, effect.size, 1.5, effect.color, 2);
      ctx.restore();
    } else if (effect.type === "ring") {
      ctx.globalAlpha = t;
      ctx.strokeStyle = effect.color;
      ctx.lineWidth = (effect.width || 5) * t + 1;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, effect.size * (1 - t * 0.85), 0, Math.PI * 2);
      ctx.stroke();
    } else if (effect.type === "beam") {
      // Луч телепортации: столб света с неба (вверх за край кадра), дрожит и сужается к концу
      const width = effect.size * (0.55 + 0.45 * Math.sin(Math.min(1, (1 - t) * 4) * Math.PI / 2)) * (0.85 + 0.15 * Math.sin(game.elapsed * 40));
      const top = effect.y - 2400;
      const column = ctx.createLinearGradient(effect.x - width, 0, effect.x + width, 0);
      column.addColorStop(0, "rgba(140,220,255,0)");
      column.addColorStop(0.3, "rgba(160,230,255,.55)");
      column.addColorStop(0.5, "rgba(255,255,255,.95)");
      column.addColorStop(0.7, "rgba(160,230,255,.55)");
      column.addColorStop(1, "rgba(140,220,255,0)");
      ctx.globalAlpha = Math.min(1, t * 2.5);
      ctx.fillStyle = column;
      ctx.fillRect(effect.x - width, top, width * 2, effect.y - top);
      ctx.fillStyle = "rgba(220,248,255,.6)";
      ctx.beginPath();
      ctx.ellipse(effect.x, effect.y, width * 1.3, width * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (effect.type === "blast") {
      ctx.globalAlpha = t;
      toonCircle(effect.x, effect.y, effect.size * (1.2 - t * 0.5), t > 0.6 ? "#fff3c4" : "#ff9d38", 4);
    } else if (effect.type === "flash") {
      ctx.save();
      ctx.globalAlpha = t;
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.angle);
      ctx.fillStyle = "#fff3c4";
      ctx.beginPath();
      ctx.ellipse(6 * effect.size, 0, 11 * effect.size, 6 * effect.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.ellipse(4 * effect.size, 0, 6 * effect.size, 3.5 * effect.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (effect.type === "flame") {
      const age = 1 - t;
      ctx.globalAlpha = Math.min(1, t * 1.6) * 0.85;
      ctx.fillStyle = age < 0.3 ? "#fff1a8" : age < 0.6 ? "#ffb347" : "#e0522f";
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, effect.size * (0.6 + age * 1.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (effect.type === "text") {
      ctx.globalAlpha = Math.min(1, t * 2);
      toonText(effect.text, effect.x, effect.y, 16, effect.color, 900);
    }
  }
  ctx.globalAlpha = 1;
}

// --- Подсказки по краям экрана: где флаги ---
function offscreenTargets() {
  const targets = [];
  const player = game.player;
  if (!player) return targets;
  for (const flag of game.flags) {
    const palette = game.teams[flag.team].palette;
    const position = flag.state === "carried" && flag.carrier ? flag.carrier : flag;
    if (flag.team === player.team && flag.state === "home") continue;
    targets.push({ x: position.x, y: position.y, color: palette.flag, label: flag.team === player.team ? "!" : "⚑" });
  }
  for (const point of game.points) {
    const owner = point.owner >= 0 ? game.teams[point.owner].palette.color : "#d9e2e0";
    targets.push({ x: point.x, y: point.y, color: owner, label: point.id });
  }
  for (const marker of game.markers) targets.push(marker);
  return targets;
}

function drawOffscreenIndicators(camera) {
  const margin = 34;
  for (const target of offscreenTargets()) {
    const sx = (target.x - camera.x) * camera.zoom;
    const sy = (target.y - camera.y) * camera.zoom;
    if (sx >= 0 && sy >= 0 && sx <= viewW && sy <= viewH) continue;
    const cx = viewW / 2;
    const cy = viewH / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const scale = Math.min((cx - margin) / Math.abs(dx || 1), (cy - margin) / Math.abs(dy || 1));
    const x = cx + dx * scale;
    const y = cy + dy * scale;
    const angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(14, -11);
    ctx.lineTo(14, 11);
    ctx.closePath();
    ctx.fillStyle = target.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    ctx.restore();
    toonCircle(x, y, 17, target.color);
    toonText(target.label, x, y + 6, 17, "#ffffff", 900);
  }
}

function drawRespawnCountdown() {
  const player = game.player;
  const centerX = viewW / 2;
  const centerY = viewH / 2;
  toonRect(centerX - 196, centerY - 150, 392, 300, 28, "rgba(17,22,34,.88)", 5);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.font = "900 140px system-ui, sans-serif";
  ctx.lineWidth = 10;
  ctx.strokeStyle = TOON_OUTLINE;
  const seconds = String(Math.max(0, Math.ceil(player.respawnTimer)));
  ctx.strokeText(seconds, centerX, centerY + 40);
  ctx.fillStyle = "#fff6c8";
  ctx.fillText(seconds, centerX, centerY + 40);
  toonText(TEXT.render["drawRespawnCountdown.1"], centerX, centerY + 100, 26, "#a9d8ff");
}

// «Сыч» в буре или ночью: враги возле разведчика — красные прицельные рамки поверх мглы, сам «Сыч» — значок.
function drawScoutMarks(camera) {
  const murky = (game.storm || 0) > 0.2 || (game.map && game.map.theme && game.map.theme.night);
  if (!murky || !game.player) return;
  const scouted = scoutedBy(game.player.team);
  if (!scouted) return;
  const screen = (x, y) => [(x - camera.x) * camera.zoom, (y - camera.y) * camera.zoom];
  ctx.save();
  ctx.lineWidth = 2 * cssUnit;
  const pulse = 1 + Math.sin(game.elapsed * 6) * 0.08;
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === game.player.team || !scouted(actor)) continue;
    const [x, y] = screen(actor.x, actor.y);
    if (x < -40 || y < -40 || x > viewW + 40 || y > viewH + 40) continue;
    const r = ((actor.radius || 18) * camera.zoom + 6 * cssUnit) * pulse;
    const corner = r * 0.45;
    ctx.strokeStyle = "rgba(255,90,90,.9)";
    ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.moveTo(x + sx * r, y + sy * (r - corner));
      ctx.lineTo(x + sx * r, y + sy * r);
      ctx.lineTo(x + sx * (r - corner), y + sy * r);
    }
    ctx.stroke();
  }
  for (const drone of game.helpDrones) {
    if (drone.kind !== "scout" || !drone.owner.alive || drone.owner.team !== game.player.team) continue;
    const [x, y] = screen(drone.x, drone.y);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = HELP_DRONES.scout.color;
    ctx.strokeStyle = "#151722";
    ctx.beginPath();
    ctx.arc(x, y, 5 * cssUnit, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// Песчаная буря: рыжая мгла, чистый круг вокруг своего танка и летящий песок.
function drawStorm(camera) {
  if ((game.storm || 0) <= 0.01) return;
  // Несколько своих у экрана — круг вокруг середины, шире на их разброс.
  const box = framedBox() || { x: camera.x + camera.width / 2, y: camera.y + camera.height / 2, width: 0, height: 0 };
  // У воды оазиса (O2) — ясный круг вокруг пруда, а буря стоит стеной по его краю
  const full = game.storm;
  const calm = game.oasis && stormHere(box.x, box.y) < full;
  const storm = calm ? full : stormHere(box.x, box.y);
  if (storm <= 0.01) return;
  const spread = Math.hypot(box.width, box.height) / 2;
  const center = calm ? game.oasis : box;
  const px = (center.x - camera.x) * camera.zoom;
  const py = (center.y - camera.y) * camera.zoom;
  const inner = (calm ? Math.max(0, oasisRadius(game.oasis) - OASIS_EDGE) : 250 + spread) * camera.zoom;
  const outer = (calm ? oasisRadius(game.oasis) + 40 : 560 - storm * 120 + spread) * camera.zoom;
  const gradient = ctx.createRadialGradient(px, py, inner, px, py, outer);
  // Зимой — белая метель со снежинками, в пустыне — рыжая мгла с песком
  const snow = game.map.theme.style === "winter";
  const smog = game.map.theme.style === "factory";
  gradient.addColorStop(0, (snow ? "rgba(225,235,248," : smog ? "rgba(92,88,82," : "rgba(198,140,78,") + (0.12 * storm) + ")");
  gradient.addColorStop(1, (snow ? "rgba(214,226,242," : smog ? "rgba(62,60,58," : "rgba(176,118,62,") + (0.94 * storm) + ")");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, viewW, viewH);
  // Летящий песок: штрихи слева направо, чуть вниз
  ctx.save();
  ctx.lineCap = "round";
  const count = 90;
  for (let index = 0; index < count; index += 1) {
    const speed = 500 + (index * 37 % 100) * 6;
    const span = viewW + 300;
    const x = ((index * 211.7 + game.elapsed * speed) % span) - 150;
    const y = ((index * 97.3 + game.elapsed * speed * 0.18) % (viewH + 100)) - 50;
    const length = (30 + index % 5 * 14) * cssUnit;
    if (snow) {
      ctx.fillStyle = "rgba(255,255,255," + (0.5 + (index % 3) * 0.15) * storm + ")";
      ctx.beginPath();
      ctx.arc(x, y + Math.sin(game.elapsed * 3 + index) * 8 * cssUnit, (1.5 + index % 3) * cssUnit, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.strokeStyle = (smog ? "rgba(40,38,36," : "rgba(255,226,180,") + (0.18 + (index % 3) * 0.08) * storm + ")";
    ctx.lineWidth = (1 + index % 3) * cssUnit;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + length, y + length * 0.18);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLowHealth() {
  if (!viewers().some((actor) => actor.alive && actor.health <= 1)) return;
  const pulse = 0.35 + Math.sin(game.elapsed * 6) * 0.12;
  const gradient = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.35, viewW / 2, viewH / 2, viewH * 0.8);
  gradient.addColorStop(0, "rgba(255,40,60,0)");
  gradient.addColorStop(1, "rgba(255,40,60," + pulse + ")");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, viewW, viewH);
}

// --- Рождество: ночь, фонари, гирлянды, ёлки, снеговики, «Бубенчик» ---
// Огоньки (гирлянды, лампочки на ёлках, крыши изб) собираются за кадр в bulbs и рисуются после ночной тьмы,
// поэтому горят ярко. Тьма — отдельный холст: залит тёмно-синим, а вокруг источников света вырезаны «дыры».
const BULB_COLORS = ["#ff5d6c", "#ffd15f", "#6ee59f", "#69c5ff", "#d2a2ff"];
let bulbs = [];

function bulb(x, y, index, phase = 0, level = 1) {
  if (level <= 0) return;
  // Мигают по очереди: каждая третья лампочка гаснет на треть секунды
  const blink = Math.floor(game.elapsed * 2.2 + phase * 7) % 3 === index % 3 ? 0.35 : 1;
  bulbs.push({ x, y, color: BULB_COLORS[(index + Math.floor(phase * 5)) % BULB_COLORS.length], a: blink * level });
}

// Погашенный город (S1, «Сочельник», map.darkTown): насколько горит огонь в точке, 0…1. Огни (game.townLights)
// расходятся волной TOWN_LIGHT_SPEED от точки; загораясь, мигают 0.4 с. Гирлянды — только от огней с garlands
const TOWN_LIGHT_SPEED = 700;
function townLit(x, y, garland = false) {
  if (!game.map.darkTown) return 1;
  let level = 0;
  for (const light of game.townLights) {
    if (garland && !light.garlands) continue;
    const distance = Math.hypot(x - light.x, y - light.y);
    if (light.r && distance > light.r) continue;
    const t = game.elapsed - light.at - distance / TOWN_LIGHT_SPEED;
    if (t <= 0) continue;
    level = Math.max(level, t >= 0.4 ? 1 : (Math.floor(t * 25) % 2 ? 0.25 : 0.8));
    if (level >= 1) break;
  }
  return level;
}

function festive() {
  return Boolean(game.map && game.map.theme.festive);
}

// Фонарный столб на земле (в холсте земли): тень, столб, плафон. Свет — в ночном слое.
function drawLampPosts(g, map) {
  for (const lamp of map.lamps || []) {
    g.fillStyle = "rgba(30,40,70,.28)";
    g.beginPath();
    g.ellipse(lamp.x + 6, lamp.y + 8, 10, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = TOON_OUTLINE;
    g.beginPath();
    g.arc(lamp.x, lamp.y, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3d4450";
    g.beginPath();
    g.arc(lamp.x, lamp.y, 5, 0, Math.PI * 2);
    g.fill();
  }
}

// Снеговик и горка подарков — украшения на земле.
function drawFestiveDecor(g, item) {
  if (item.kind === "snowman") {
    const { x, y } = item;
    blob(g, x + 5, y + 8, 20, 12, 0, "rgba(90,120,170,.25)");
    for (const [oy, r] of [[8, 16], [-6, 12], [-18, 8.5]]) {
      g.fillStyle = TOON_OUTLINE;
      g.beginPath();
      g.arc(x, y + oy, r + 2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f7fbff";
      g.beginPath();
      g.arc(x, y + oy, r, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#ff8a3c";
    g.beginPath();
    g.moveTo(x + 2, y - 18);
    g.lineTo(x + 13, y - 16);
    g.lineTo(x + 2, y - 15);
    g.fill();
    g.fillStyle = "#c8423a";
    g.fillRect(x - 10, y - 9, 20, 4);
    return;
  }
  if (item.kind === "gifts") {
    const colors = ["#c8423a", "#3f8fd0", "#4caf6a", "#e8b83c"];
    for (let index = 0; index < 3; index += 1) {
      const ox = (index - 1) * 13 + (item.tone - 0.5) * 6;
      const oy = index === 1 ? -6 : 2;
      const size = index === 1 ? 14 : 11;
      g.fillStyle = TOON_OUTLINE;
      g.fillRect(item.x + ox - size / 2 - 1.5, item.y + oy - size / 2 - 1.5, size + 3, size + 3);
      g.fillStyle = colors[(index + Math.floor(item.tone * 4)) % colors.length];
      g.fillRect(item.x + ox - size / 2, item.y + oy - size / 2, size, size);
      g.fillStyle = "#fff3c4";
      g.fillRect(item.x + ox - 1.5, item.y + oy - size / 2, 3, size);
      g.fillRect(item.x + ox - size / 2, item.y + oy - 1.5, size, 3);
    }
  }
}

// Ёлка в огнях поверх обычной ели (каждая третья ель в праздничном мире).
function decorateFir(cx, cy, r, tone) {
  if (tone > 0.34) return;
  for (let index = 0; index < 8; index += 1) {
    const angle = tone * 9 + index * Math.PI / 4;
    const radius = r * (index % 2 ? 0.48 : 0.72);
    bulb(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, index, tone);
  }
}

// Большая ёлка на площади: ярусы хвои, шары, гирлянда спиралью и звезда на макушке.
// Ворота площади Звонца (новый финал «Рождества»): столбы со снежными шапками, красные доски, венок с бантом,
// гирлянда поверху (огоньки мигают)
function drawFestiveGate(obstacle) {
  const { x, y, w, h } = obstacle;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x + 5, y + 8, w, h);
  const post = 22;
  toonRect(x + post - 4, y + 6, w - post * 2 + 8, h - 12, 3, "#b8383f");
  ctx.strokeStyle = "rgba(60,10,14,.55)";
  ctx.lineWidth = 2;
  for (let px = x + post + 16; px < x + w - post - 4; px += 18) {
    ctx.beginPath();
    ctx.moveTo(px, y + 8);
    ctx.lineTo(px, y + h - 8);
    ctx.stroke();
  }
  for (const px of [x, x + w - post]) {
    toonRect(px, y - 4, post, h + 8, 4, "#7a4a2a");
    toonRect(px - 2, y - 8, post + 4, 9, 4, "#f4f8ff", 2);
  }
  // Гирлянда поверху: провисает между столбами
  const bulbs = ["#ff5a4f", "#ffd15f", "#7dffb0", "#69c5ff"];
  for (let index = 0; index <= 8; index += 1) {
    const t = index / 8;
    const bx = x + post / 2 + (w - post) * t;
    const by = y + 2 + Math.sin(Math.PI * t) * 8;
    const on = Math.floor(game.elapsed * 3 + index) % 3 !== 0;
    ctx.fillStyle = on ? bulbs[index % 4] : "#3a3f49";
    ctx.beginPath();
    ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Венок с бантом посередине
  toonCircle(x + w / 2, y + h / 2, 12, "#2f8a4a", 3);
  toonCircle(x + w / 2, y + h / 2, 5, "#b8383f", 0);
  toonRect(x + w / 2 - 7, y + h / 2 + 7, 14, 6, 2, "#ff5a4f", 2);
}

function drawBigTree(x, y, size, flashing = false, damage = 0, lit = 0) {
  const r = size * 0.95;
  // Зажжённая ёлка: тёплое сияние вокруг (под ёлкой)
  if (lit > 0) {
    const pulse = 0.85 + Math.sin(game.elapsed * 3) * 0.15;
    const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 2.4);
    glow.addColorStop(0, "rgba(255,220,130," + (0.55 * lit * pulse) + ")");
    glow.addColorStop(1, "rgba(255,220,130,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(40,60,110,.3)";
  ctx.beginPath();
  ctx.ellipse(x + 12, y + 16, r, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  const star = (radius, points, turn, fill, outline) => {
    ctx.beginPath();
    for (let index = 0; index < points * 2; index += 1) {
      const angle = turn + index * Math.PI / points;
      const length = index % 2 ? radius * 0.6 : radius;
      ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
    }
  };
  const green = flashing ? "#ffffff" : damage > 0.5 ? "#3d5a3a" : "#2c6a48";
  star(r, 10, 0.1, green, true);
  star(r * 0.9, 10, 0.1, "#eef5fb");
  star(r * 0.8, 9, 0.35, green, true);
  star(r * 0.58, 8, 0.6, "#357d56", true);
  star(r * 0.36, 7, 0.9, "#3f8f62", true);
  // Шары
  const balls = ["#c8423a", "#e8b83c", "#3f8fd0", "#d2a2ff"];
  for (let index = 0; index < 12; index += 1) {
    const angle = index * 2.4;
    const radius = r * (0.3 + (index % 3) * 0.2);
    toonCircle(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, 5, balls[index % balls.length], 2);
  }
  // Гирлянда спиралью; зажжённая ёлка — вдвое больше лампочек, и все горят, не мигая
  const garland = lit > 0 ? 52 : 26;
  for (let index = 0; index < garland; index += 1) {
    const t = index / garland;
    const angle = t * Math.PI * 5;
    const radius = r * (0.85 - t * 0.7);
    if (lit > 0 && index / garland <= lit) {
      bulbs.push({ x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius, color: BULB_COLORS[index % BULB_COLORS.length], a: 1 });
    } else if (index % (garland / 26) === 0) bulb(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, index, 0.3);
  }
  // Звезда
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(game.elapsed) * 0.1);
  ctx.beginPath();
  for (let index = 0; index < 10; index += 1) {
    const angle = -Math.PI / 2 + index * Math.PI / 5;
    const length = index % 2 ? 7 : 16;
    ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
  }
  ctx.closePath();
  ctx.fillStyle = "#ffd15f";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  ctx.restore();
  bulbs.push({ x, y, color: "#ffe9a0", a: 1, big: true });
  if (lit > 0) bulbs.push({ x, y: y - 4, color: "#ffd15f", a: lit, big: true });
}

// Гирлянды висят над дорогами — поверх танков. Провод провисает, лампочки мигают.
function drawGarlands(camera) {
  const map = game.map;
  if (!map.garlands) return;
  const left = camera.x - 100;
  const top = camera.y - 100;
  const right = camera.x + camera.width + 100;
  const bottom = camera.y + camera.height + 100;
  ctx.save();
  ctx.lineCap = "round";
  for (const garland of map.garlands) {
    const { a, b } = garland;
    if (Math.max(a.x, b.x) < left || Math.min(a.x, b.x) > right || Math.max(a.y, b.y) < top || Math.min(a.y, b.y) > bottom) continue;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 + 26;
    ctx.strokeStyle = "rgba(20,24,34,.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    const count = Math.max(4, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 34));
    const level = townLit(mx, my, true);
    for (let index = 1; index < count; index += 1) {
      const t = index / count;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x;
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * my + t * t * b.y;
      if (level > 0) bulb(x, y, index, garland.seed, level);
      else {
        // Погашенная гирлянда: тёмные лампочки на проводе
        ctx.fillStyle = "rgba(60,66,80,.9)";
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Плафоны фонарей — тоже поверх (столб высокий); погашенный фонарь — без огня
  for (const lamp of map.lamps || []) {
    if (lamp.x < left || lamp.x > right || lamp.y < top || lamp.y > bottom) continue;
    const level = townLit(lamp.x, lamp.y);
    if (level <= 0) continue;
    bulbs.push({ x: lamp.x, y: lamp.y, color: "#ffe2a8", a: (0.92 + Math.sin(game.elapsed * 9 + lamp.tone * 20) * 0.08) * level, lamp: true });
  }
  ctx.restore();
}

// Неподвижный свет карты (фонари, гирлянды, окна домов, ёлки, светлячки в кронах) — считаем раз на карту,
// а не перебираем сотни препятствий каждый кадр
let staticLightCache = null;
let staticLightKey = "";
function staticLights() {
  const map = game.map;
  const key = map.id + ":" + game.obstacleVersion + ":" + (game.activeLayer || 0);
  if (staticLightKey === key && staticLightCache) return staticLightCache;
  staticLightKey = key;
  const lights = [];
  if (game.activeLayer === UNDER) {
    // Подземелье: свет падает сверху из входов, светятся кристаллы в залах
    for (const mouth of map.caves || []) lights.push([mouth.x, mouth.y, 210, 0.95]);
    for (const hall of map.under.halls || []) lights.push([hall.x, hall.y, hall.r * 0.9, 0.45]);
    staticLightCache = lights;
    return lights;
  }
  // Погашенный город (S1): фонари, гирлянды и окна светят по townLit — их считает nightLights каждый кадр
  const dark = Boolean(map.darkTown);
  if (!dark) for (const lamp of map.lamps || []) lights.push([lamp.x, lamp.y, 190, 0.9]);
  if (!dark) for (const garland of map.garlands || []) lights.push([(garland.a.x + garland.b.x) / 2, (garland.a.y + garland.b.y) / 2 + 20, 110, 0.35]);
  for (const obstacle of game.obstacles) {
    if (obstacle.kind === "house" && (dark || obstacle.lodge)) continue;
    if (obstacle.kind === "house") lights.push([obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, 130, 0.6]);
    else if (obstacle.kind === "xmasTree") lights.push([obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, 420, 1]);
    else if (obstacle.kind === "carousel") lights.push([obstacle.cx, obstacle.cy, 170, 0.75]);
    else if (obstacle.kind === "tree" && (obstacle.tone || 0) <= 0.34) lights.push([obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, 55, 0.3]);
  }
  staticLightCache = lights;
  return lights;
}

// Что светится ночью: [x, y, радиус, сила].
// Пещера чёрных песков (DLC «Защитница Пустошей», theme.blackout): свет фар — круг такого радиуса, без луча вперёд
// (свет к краю гаснет — видно примерно на 100 пикс.)
const BLACKOUT_LIGHT = 130;

function nightLights(camera) {
  const lights = [];
  const blackout = Boolean(game.map.theme.blackout);
  const left = camera.x - 400;
  const top = camera.y - 400;
  const right = camera.x + camera.width + 400;
  const bottom = camera.y + camera.height + 400;
  const add = (x, y, r, a = 1) => {
    if (x + r < left || x - r > right || y + r < top || y - r > bottom) return;
    lights.push([x, y, r, a]);
  };
  for (const [x, y, r, a] of staticLights()) add(x, y, r, a);
  if (game.map.lampPosts) lampLights(game.map, game.bossFx, game.boss, factoryClock(), add);
  if (game.map.darkTown && game.townLights.length) {
    const map = game.map;
    for (const lamp of map.lamps || []) {
      const level = townLit(lamp.x, lamp.y);
      if (level > 0) add(lamp.x, lamp.y, 190, 0.9 * level);
    }
    for (const garland of map.garlands || []) {
      const mx = (garland.a.x + garland.b.x) / 2;
      const my = (garland.a.y + garland.b.y) / 2;
      const level = townLit(mx, my + 26, true);
      if (level > 0) add(mx, my + 20, 110, 0.35 * level);
    }
    for (const obstacle of game.obstacles) {
      if (obstacle.kind !== "house") continue;
      const level = townLit(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2);
      if (level > 0) add(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, 130, 0.6 * level);
    }
  }
  // Зажжённая ёлка карты (C4: победа в Ольховке) светит шире
  if (game.treeLitAt != null) {
    for (const obstacle of game.obstacles) {
      if (obstacle.kind === "xmasTree") add(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, 420 + treeLit() * 380, 1);
    }
  }
  // Огонь для звёзд в пути («Звёзды на холмах»)
  if (game.map.torch) for (const flag of game.flags) add(flag.carrier ? flag.carrier.x : flag.x, flag.carrier ? flag.carrier.y : flag.y, 260, 0.9);
  // Огонь (горящий дом, UPDATE.md, U2) светит в темноте
  for (const fire of game.fires) add(fire.x, fire.y, fire.r * 4, 0.9);
  // Изба с затопленной печью (N1) — свет шире, чем у дома; сигнальная ракета (N2) — на всё поле
  if (game.lodgeLitAt != null) {
    const lodge = game.obstacles.find((obstacle) => obstacle.lodge);
    const level = lodgeLevel();
    if (lodge && level > 0) add(lodge.x + lodge.w / 2, lodge.y + lodge.h / 2, 330 * (0.95 + 0.05 * Math.sin(game.elapsed * 9)), level);
  }
  for (const flare of game.flares) {
    const level = flareLevel(flare);
    if (level > 0) {
      const spot = flarePosition(flare);
      add(spot.x, spot.y, 1500, level);
    }
  }
  // «Сыч» светит вокруг себя
  for (const drone of game.helpDrones) {
    if (drone.kind === "scout" && drone.owner.alive) add(drone.x, drone.y, HELP_DRONES.scout.reveal, 1);
  }
  for (const actor of game.actors) {
    if (!actor.alive) continue;
    // Свободный бой ночью (js/arenas.js): фары у всех танков; в кампании — только у своих
    // theme.allLights (снежки) — тоже у всех: там все свои, просто каждый за себя
    if ((actor.team === 0 || !game.mission || game.map.theme.allLights) && (actor.kind === "tank" || actor.kind === "truck")) {
      // Фары: круг вокруг и пятно впереди по ходу. Пещера чёрных песков (theme.blackout): свет — только вокруг танка
      if (blackout) {
        add(actor.x, actor.y, BLACKOUT_LIGHT, 1);
        continue;
      }
      add(actor.x, actor.y, isViewer(actor) ? 300 : 230, 1);
      const angle = actor.hullAngle || 0;
      add(actor.x + Math.cos(angle) * 150, actor.y + Math.sin(angle) * 150, 190, 0.9);
    } else if (actor.kind === "depot") {
      // Зажжённая ёлка (Y3) освещает всю площадь
      add(actor.x, actor.y, 420 + (depotStyle(actor) === "xmasTree" ? treeLit() * 380 : 0), 1);
    } else if (actor.kind === "sleigh") {
      add(actor.x, actor.y, 260, 1);
    } else if (actor.team === 0) {
      add(actor.x, actor.y, 180, 0.8);
    } else {
      // Враги в темноте — тусклые огоньки, их выдают выстрелы и наш свет (в пещере — еле видны)
      add(actor.x, actor.y, blackout ? 46 : actor.kind === "wagon" ? 140 : 90, blackout ? 0.45 : 0.6);
    }
  }
  let count = 0;
  for (const bullet of game.bullets) {
    if (count++ > 120) break;
    add(bullet.x, bullet.y, bullet.lob ? 70 : 45, 0.75);
  }
  for (const effect of game.effects) {
    if (effect.type === "blast" || effect.type === "flash" || effect.type === "flame") add(effect.x, effect.y, (effect.size || 10) * 4, 0.9);
  }
  for (const zone of game.zones) add(zone.x, zone.y, zone.r + 40, 0.35);
  for (const point of game.points) add(point.x, point.y, point.radius + 80, 0.7);
  for (const pickup of game.pickups || []) if (pickup.active !== false) add(pickup.x, pickup.y, 70, 0.6);
  for (const [, x, y] of game.sideItems) add(x, y, 90, 0.7);
  return lights;
}

let nightCanvas = null;
// Тьма мягкая, без мелких деталей — считаем её в половинном разрешении и растягиваем (в 4 раза меньше работы и памяти)
const NIGHT_SCALE = 0.5;

// Заготовки мягкого пятна (радиальный градиент), рисуем через drawImage: градиент на каждый огонёк каждый кадр
// грузил отрисовку и засорял память — отсюда были периодические подвисания ночью
const GLOW_SIZE = 128;
const glowSprites = new Map();
function glowSprite(color, stops) {
  const key = color + stops.join();
  let sprite = glowSprites.get(key);
  if (sprite) return sprite;
  sprite = document.createElement("canvas");
  sprite.width = GLOW_SIZE;
  sprite.height = GLOW_SIZE;
  const g = sprite.getContext("2d");
  const half = GLOW_SIZE / 2;
  const gradient = g.createRadialGradient(half, half, 0, half, half, half);
  stops.forEach(([at, alpha]) => gradient.addColorStop(at, hexAlpha(color, alpha)));
  g.fillStyle = gradient;
  g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  glowSprites.set(key, sprite);
  return sprite;
}
const LIGHT_STOPS = [[0, 1], [0.5, 0.7], [1, 0]];
// Свечение вокруг небольшой фигуры (огонёк, бонус, ствол Шокера) — вместо shadowBlur. Размытая тень у видеокарты —
// отдельный проход через временную текстуру на каждую фигуру в каждом кадре (на «Ярмарке» ~500 в секунду); пятно-
// заготовка — одна картинка. Рисуется до фигуры — как тень, под ней.
const SOFT_GLOW_STOPS = [[0, 0.9], [0.4, 0.55], [1, 0]];
function softGlow(x, y, radius, color) {
  if (ctx !== screenCtx) return; // «8 бит»: после сведения к 16 цветам свечение расплывается кляксами — там его нет
  ctx.drawImage(glowSprite(color, SOFT_GLOW_STOPS), x - radius, y - radius, radius * 2, radius * 2);
}
const BULB_STOPS = [[0, 0.55], [1, 0]];

function drawNight(camera) {
  const under = game.activeLayer === UNDER;
  if (!game.map.theme.night && !under) return;
  const dawn = under ? 0 : game.dawn || 0;
  if (dawn >= 1) return;
  if (!nightCanvas) nightCanvas = document.createElement("canvas");
  const width = Math.max(1, Math.ceil(canvas.width * NIGHT_SCALE));
  const height = Math.max(1, Math.ceil(canvas.height * NIGHT_SCALE));
  if (nightCanvas.width !== width || nightCanvas.height !== height) {
    nightCanvas.width = width;
    nightCanvas.height = height;
  }
  const night = nightCanvas.getContext("2d");
  night.setTransform(1, 0, 0, 1, 0, 0);
  night.globalCompositeOperation = "source-over";
  night.clearRect(0, 0, nightCanvas.width, nightCanvas.height);
  // На рассвете тьма редеет и светлеет к сиреневому; сигнальная ракета (N2) почти снимает тьму, с красноватым отливом
  const flare = under ? 0 : flaresLight();
  const depth = game.map.theme.blackout && !under ? 0.97 : 0.88; // пещера чёрных песков — почти полная тьма
  night.fillStyle = "rgba(" + Math.round(4 + dawn * 50 + flare * 40) + "," + Math.round(7 + dawn * 30) + "," + Math.round(26 + dawn * 44) + "," + (depth * (1 - dawn) * (1 - 0.7 * flare)) + ")";
  night.fillRect(0, 0, nightCanvas.width, nightCanvas.height);
  const scale = pixelRatio * camera.zoom * (width / canvas.width);
  night.setTransform(scale, 0, 0, scale, -scale * camera.x, -scale * camera.y);
  night.globalCompositeOperation = "destination-out";
  const light = glowSprite("#000000", LIGHT_STOPS);
  const lights = nightLights(camera);
  perfCount("lights", lights.length);
  for (const [x, y, r, a] of lights) {
    night.globalAlpha = a;
    night.drawImage(light, x - r, y - r, r * 2, r * 2);
  }
  night.globalAlpha = 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(nightCanvas, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

// Огоньки поверх тьмы: яркая точка и мягкий ореол (сложение цветов).
function drawBulbs() {
  if (!bulbs.length) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const light of bulbs) {
    const halo = light.big ? 120 : light.lamp ? 46 : 14;
    ctx.globalAlpha = Math.max(0, Math.min(1, light.a));
    ctx.drawImage(glowSprite(light.color, BULB_STOPS), light.x - halo, light.y - halo, halo * 2, halo * 2);
  }
  ctx.restore();
  for (const light of bulbs) {
    if (light.big) continue;
    ctx.fillStyle = light.lamp ? "#fff4d6" : light.color;
    ctx.globalAlpha = light.lamp ? 1 : 0.35 + light.a * 0.65;
    ctx.beginPath();
    ctx.arc(light.x, light.y, light.lamp ? 6 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  bulbs = [];
}

function hexAlpha(hex, alpha) {
  const value = parseInt(hex.slice(1), 16);
  return "rgba(" + (value >> 16) + "," + ((value >> 8) & 255) + "," + (value & 255) + "," + alpha + ")";
}

// Снеговик-турель: три снежных кома, ведро на голове, из «носа» торчит ствол.
function drawSnowman(actor) {
  const flashing = actor.hitFlash > 0;
  const { x, y } = actor;
  ctx.fillStyle = "rgba(40,60,110,.28)";
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 10, 30, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  toonCircle(x, y, 26, flashing ? "#ffffff" : "#eef4fb", 3);
  toonCircle(x, y, 17, flashing ? "#ffffff" : "#f8fbff", 2.5);
  // Пуговицы-угли по кругу
  for (let index = 0; index < 3; index += 1) {
    const angle = actor.hullAngle + Math.PI + (index - 1) * 0.5;
    toonCircle(x + Math.cos(angle) * 21, y + Math.sin(angle) * 21, 2.5, TOON_OUTLINE, 0);
  }
  const angle = Math.atan2(actor.aimY, actor.aimX);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Ствол-морковка
  ctx.beginPath();
  ctx.moveTo(8 - (actor.recoil || 0) * 4, -5);
  ctx.lineTo(34 - (actor.recoil || 0) * 6, 0);
  ctx.lineTo(8 - (actor.recoil || 0) * 4, 5);
  ctx.closePath();
  ctx.fillStyle = "#ff8a3c";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  // Голова с ведром
  toonCircle(0, 0, 11, flashing ? "#ffffff" : "#ffffff", 2.5);
  toonRect(-9, -7, 9, 14, 2, "#7a828c", 2);
  toonCircle(4, -4, 1.8, TOON_OUTLINE, 0);
  toonCircle(4, 4, 1.8, TOON_OUTLINE, 0);
  ctx.restore();
}

// Полозья саней: две длинные полосы по бокам с загнутыми носами.
function drawRunners(length, width) {
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-length / 2, side * width / 2);
    ctx.lineTo(length / 2, side * width / 2);
    ctx.quadraticCurveTo(length / 2 + 14, side * width / 2, length / 2 + 10, side * (width / 2 - 10));
    ctx.stroke();
  }
  ctx.strokeStyle = "#e8b83c";
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-length / 2, side * width / 2);
    ctx.lineTo(length / 2, side * width / 2);
    ctx.quadraticCurveTo(length / 2 + 14, side * width / 2, length / 2 + 10, side * (width / 2 - 10));
    ctx.stroke();
  }
}

// «Бубенчик»: красный бронированный паровоз на полозьях, золотой колокол, труба с дымом, фара.
function drawSleigh(actor) {
  const flashing = actor.hitFlash > 0;
  const angle = actor.trainAngle ?? Math.atan2(actor.aimY, actor.aimX);
  const mode = actor.bossState ? actor.bossState.mode : "";
  const armored = actor.swarmed;
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(30,40,80,.35)";
  ctx.fillRect(-46, -28, 100, 64);
  drawRunners(84, 56);
  // Корпус
  toonRect(-44, -24, 82, 48, 12, flashing ? "#ffffff" : "#c8323f", 3.5);
  toonRect(-44, -24, 82, 10, 6, "#e8b83c", 2.5);
  toonRect(-44, 14, 82, 10, 6, "#e8b83c", 2.5);
  // Котёл спереди
  toonRect(10, -16, 34, 32, 14, flashing ? "#ffffff" : "#3a404c", 3);
  toonCircle(38, 0, 9, "#fff3c4", 2.5);
  // Броня: синие пластины, пока целы вагоны
  if (armored) {
    ctx.strokeStyle = "rgba(127,216,255,.85)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 58, 38, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Труба и колокол
  toonCircle(22, 0, 7, "#20242c", 2.5);
  const swing = Math.sin(game.elapsed * 6) * 4;
  toonCircle(-16, swing, 13, "#ffd15f", 3);
  toonCircle(-16, swing, 4, "#a8733c", 2);
  ctx.restore();
  // Дым из трубы: гуще, когда уходит с кольца
  const puffs = mode === "leave" ? 5 : 2;
  for (let index = 0; index < puffs; index += 1) {
    const t = (game.elapsed * 0.9 + index / puffs) % 1;
    const sx = actor.x + Math.cos(angle) * 22 - Math.cos(angle) * t * 60 + Math.sin(game.elapsed * 3 + index) * 6;
    const sy = actor.y + Math.sin(angle) * 22 - Math.sin(angle) * t * 60 - t * 30;
    ctx.fillStyle = "rgba(230,236,245," + (0.65 * (1 - t)) + ")";
    ctx.beginPath();
    ctx.arc(sx, sy, 8 + t * 14, 0, Math.PI * 2);
    ctx.fill();
  }
  bulbs.push({ x: actor.x + Math.cos(angle) * 38, y: actor.y + Math.sin(angle) * 38, color: "#fff3c4", a: 1, lamp: true });
}

// Вагон «Бубенчика»: открытый короб с подарками и вращающейся пушкой.
function drawWagon(actor) {
  const flashing = actor.hitFlash > 0;
  const angle = actor.trainAngle ?? 0;
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(30,40,80,.3)";
  ctx.fillRect(-34, -22, 74, 52);
  drawRunners(62, 48);
  toonRect(-34, -22, 68, 44, 8, flashing ? "#ffffff" : "#2f7a52", 3.5);
  toonRect(-28, -16, 56, 32, 5, "#1f4f37", 2);
  const colors = ["#c8423a", "#3f8fd0", "#e8b83c"];
  for (let index = 0; index < 3; index += 1) {
    toonRect(-24 + index * 9, -12 + (index % 2) * 14, 10, 10, 2, colors[index], 2);
  }
  // Сцепка с передним вагоном
  toonRect(34, -3, 14, 6, 2, "#3a404c", 2);
  ctx.restore();
  // Пушка на крыше смотрит на цель
  const aim = Math.atan2(actor.aimY, actor.aimX);
  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.rotate(aim);
  toonRect(4 - (actor.recoil || 0) * 5, -4.5, 26, 9, 3, "#5a616c", 2.5);
  toonCircle(0, 0, 11, flashing ? "#ffffff" : "#e8b83c", 3);
  ctx.restore();
  bulbs.push({ x: actor.x, y: actor.y, color: "#ffd15f", a: 0.8 });
}

// Ёлка на ярмарке (цель обороны): та же большая ёлка, при попадании белеет, к концу — облетает.
function drawXmasDepot(actor) {
  drawBigTree(actor.x, actor.y, actor.width, actor.hitFlash > 0, 1 - actor.health / actor.maxHealth, treeLit());
}

// Ёлка зажглась на победе «Ярмарки» (Y3, campaign.js → lightTree): 0 — как обычно, 1 — горит вовсю (за 1.2 с)
function treeLit() {
  return game.treeLitAt == null ? 0 : Math.min(1, Math.max(0, (game.elapsed - game.treeLitAt) / 1.2));
}

// Цистерна (диверсия): серебристый бак на опорах с красной полосой.
function drawFuelTank(actor) {
  const flashing = actor.hitFlash > 0;
  const { x, y } = actor;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 9, 26, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  toonCircle(x, y, 22, flashing ? "#ffffff" : "#b8c0ca", 3);
  ctx.fillStyle = "#c8423a";
  ctx.fillRect(x - 21, y - 4, 42, 8);
  toonCircle(x, y, 8, "#8a929c", 2.5);
  ctx.fillStyle = "rgba(255,255,255,.4)";
  ctx.beginPath();
  ctx.arc(x - 8, y - 9, 6, 0, Math.PI * 2);
  ctx.fill();
  toonText("◆", x, y - 30, 16, "#ffb347", 900);
}

// Штабель ящиков со снарядами (диверсия).
function drawAmmoStack(actor) {
  const flashing = actor.hitFlash > 0;
  const { x, y } = actor;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fillRect(x - 20, y - 14, 46, 38);
  toonRect(x - 22, y - 18, 44, 36, 4, flashing ? "#ffffff" : "#6d7a44", 3);
  toonRect(x - 22, y - 2, 44, 4, 1, "#4f5a30", 0);
  ctx.fillStyle = "#e8c35a";
  for (const [ox, oy] of [[-12, -10], [0, -10], [12, -10], [-12, 8], [0, 8], [12, 8]]) {
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  toonText("◆", x, y - 28, 16, "#ffb347", 900);
}

// Находка мира: мерцает, но без кольца и без метки — её надо заметить.
function drawRelic(kind, x, y) {
  const twinkle = 0.5 + Math.sin(game.elapsed * 5 + x) * 0.5;
  ctx.fillStyle = "rgba(159,232,255," + (0.18 + twinkle * 0.2) + ")";
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fill();
  if (kind === "relic-sign") {
    // Резной знак: деревянная дощечка со стрелкой
    toonRect(x - 13, y - 9, 26, 18, 3, "#a8733c", 2.5);
    toonText("➶", x, y + 5, 13, "#fff3c4", 900);
  } else if (kind === "relic-shard") {
    // Черепок: глиняный осколок с синим узором
    ctx.beginPath();
    ctx.moveTo(x - 13, y - 6);
    ctx.lineTo(x + 2, y - 12);
    ctx.lineTo(x + 13, y + 2);
    ctx.lineTo(x - 2, y + 11);
    ctx.closePath();
    ctx.fillStyle = "#d08a52";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    ctx.strokeStyle = "#3f6fd0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 3);
    ctx.lineTo(x + 6, y + 2);
    ctx.stroke();
  } else if (kind === "relic-probe") {
    // Метеозонд: белый шар-зонд с коробкой
    toonCircle(x, y - 4, 10, "#f4f8fc", 2.5);
    toonRect(x - 5, y + 6, 10, 7, 2, "#e8b83c", 2);
  } else if (kind === "relic-photo") {
    // Обрывок фотографии: белая рамка, выцветший снимок (двое на фоне танка), рваный край
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.18);
    toonRect(-13, -11, 26, 22, 1, "#f4efe2", 2.5);
    ctx.fillStyle = "#b98d5c";
    ctx.fillRect(-10, -8, 20, 15);
    ctx.fillStyle = "#6b4a2c";
    ctx.fillRect(-7, -1, 6, 8);
    ctx.fillRect(2, 1, 4, 6);
    ctx.beginPath();
    ctx.arc(-4, -3, 2.5, 0, Math.PI * 2);
    ctx.arc(4, -1, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4efe2";
    ctx.beginPath();
    ctx.moveTo(13, -11);
    ctx.lineTo(7, -4);
    ctx.lineTo(11, 2);
    ctx.lineTo(6, 11);
    ctx.lineTo(14, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (kind === "relic-token") {
    // Жетон рабочего: латунная бирка с дыркой и выбитым номером
    toonCircle(x, y + 1, 12, "#d8a94a", 2.5);
    toonCircle(x, y + 1, 8.5, "#e9c46a", 0);
    toonCircle(x, y - 7, 2.5, TOON_OUTLINE, 0);
    toonText("17", x, y + 6, 9, "#7a5520", 900);
  } else {
    // Ёлочная игрушка: стеклянный шар с колпачком
    toonCircle(x, y + 2, 11, "#d2a2ff", 2.5);
    toonRect(x - 4, y - 13, 8, 6, 2, "#e8b83c", 2);
    ctx.fillStyle = "rgba(255,255,255,.6)";
    ctx.beginPath();
    ctx.arc(x - 4, y - 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Искорка
  ctx.save();
  ctx.translate(x + 12, y - 14);
  ctx.rotate(game.elapsed * 2);
  ctx.globalAlpha = twinkle;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-1, -6, 2, 12);
  ctx.fillRect(-6, -1, 12, 2);
  ctx.restore();
}

// Мешок с подарками (цель «собрать»): золотое свечение, бант.
// Кот удирает из мешка (L4): серый кот скачет к tx, ty за 1.3 с, садится, через 3 с тает
function drawCatRun() {
  const run = game.catRun;
  const age = game.elapsed - run.at;
  if (age > 4.5) return;
  const t = Math.min(1, age / 1.3);
  const ease = 1 - (1 - t) ** 2;
  const x = run.x + (run.tx - run.x) * ease;
  const y = run.y + (run.ty - run.y) * ease;
  const hop = t < 1 ? Math.abs(Math.sin(age * 14)) * 10 : 0;
  const face = run.tx < run.x ? -1 : 1;
  ctx.save();
  ctx.globalAlpha = age > 3.5 ? Math.max(0, 4.5 - age) : 1;
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(x, y - hop);
  ctx.scale(face, 1);
  // Хвост трубой, тело, голова с ушами
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-20, -6, -18, -20);
  ctx.stroke();
  ctx.strokeStyle = "#8a8f99";
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#8a8f99";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  for (const ear of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(10 + ear * 4, -12);
    ctx.lineTo(13 + ear * 6, -20);
    ctx.lineTo(16 + ear * 2, -11);
    ctx.closePath();
    ctx.fillStyle = "#8a8f99";
    ctx.fill();
    ctx.stroke();
  }
  toonCircle(13, -7, 7.5, "#8a8f99", 2.5);
  ctx.fillStyle = "#1c2230";
  ctx.beginPath();
  ctx.arc(16, -8, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffb3c4";
  ctx.beginPath();
  ctx.arc(20, -6, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Детская горка (L4): снежный скат от from (верх) к to (низ) — светлый наверху, с колеёй от санок; наверху
// площадка с перилами и красные санки, внизу — снег веером. Рисуется на земле (prerender)
function drawSlides(g, map) {
  for (const slide of map.slides || []) {
    const { from, to, width } = slide;
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    g.save();
    g.translate(from.x, from.y);
    g.rotate(angle);
    g.fillStyle = "rgba(60,90,140,.22)";
    g.beginPath();
    g.ellipse(length + 6, 10, 70, 44, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.ellipse(length, 0, 62, 40, 0, 0, Math.PI * 2);
    g.fill();
    const ramp = g.createLinearGradient(0, 0, length, 0);
    ramp.addColorStop(0, "#ffffff");
    ramp.addColorStop(1, "#cfe0f2");
    g.fillStyle = ramp;
    g.strokeStyle = "#151722";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-10, -width / 2 - 6);
    g.lineTo(length, -width / 2 + 4);
    g.lineTo(length, width / 2 - 4);
    g.lineTo(-10, width / 2 + 6);
    g.closePath();
    g.fill();
    g.stroke();
    // Колея от санок и стрелки вниз
    g.strokeStyle = "rgba(120,150,190,.55)";
    g.lineWidth = 4;
    for (const side of [-14, 14]) {
      g.beginPath();
      g.moveTo(10, side);
      g.lineTo(length + 30, side * 1.3);
      g.stroke();
    }
    g.fillStyle = "rgba(120,150,190,.45)";
    for (let along = 70; along < length - 20; along += 70) {
      g.beginPath();
      g.moveTo(along + 12, 0);
      g.lineTo(along - 6, -10);
      g.lineTo(along - 6, 10);
      g.closePath();
      g.fill();
    }
    // Площадка наверху: доски и перила
    g.fillStyle = "#a8743f";
    g.strokeStyle = "#151722";
    g.lineWidth = 3;
    g.beginPath();
    g.rect(-46, -width / 2 - 8, 40, width + 16);
    g.fill();
    g.stroke();
    g.strokeStyle = "rgba(0,0,0,.25)";
    g.lineWidth = 2;
    for (let plank = -36; plank < -8; plank += 10) {
      g.beginPath();
      g.moveTo(plank, -width / 2 - 6);
      g.lineTo(plank, width / 2 + 6);
      g.stroke();
    }
    g.strokeStyle = "#7a4e2c";
    g.lineWidth = 5;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(-46, side * (width / 2 + 8));
      g.lineTo(20, side * (width / 2 + 4));
      g.stroke();
    }
    // Красные санки у края площадки
    g.save();
    g.translate(-26, -width / 2 + 16);
    g.fillStyle = "#d8463a";
    g.strokeStyle = "#151722";
    g.lineWidth = 2.5;
    g.beginPath();
    g.rect(-12, -7, 24, 14);
    g.fill();
    g.stroke();
    g.strokeStyle = "#ffd15f";
    g.beginPath();
    g.moveTo(-14, -9);
    g.lineTo(16, -9);
    g.moveTo(-14, 9);
    g.lineTo(16, 9);
    g.stroke();
    g.restore();
    g.restore();
  }
}

function drawGiftSack(x, y, cat = false) {
  // Кот в мешке (L4): за 0.8 с после писка мешок дважды подпрыгивает, сплющиваясь, и из горловины торчат уши
  const hopAge = cat && game.catHopAt != null ? game.elapsed - game.catHopAt : 9;
  if (hopAge < 0.8) {
    const k = hopAge / 0.8;
    const lift = Math.abs(Math.sin(k * Math.PI * 2)) * 16 * (1 - k * 0.4);
    const squash = 1 + Math.sin(k * Math.PI * 4) * 0.12;
    ctx.save();
    ctx.translate(x, y + 16);
    ctx.scale(squash, 2 - squash);
    ctx.translate(-x, -y - 16 - lift);
    drawGiftSackBody(x, y);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + side * 3, y - 20);
      ctx.lineTo(x + side * 9, y - 31);
      ctx.lineTo(x + side * 12, y - 19);
      ctx.closePath();
      ctx.fillStyle = "#8a8f99";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = TOON_OUTLINE;
      ctx.stroke();
    }
    ctx.restore();
    toonText("?!", x + 24, y - 40 - lift, 16, "#ffffff", 900);
    return;
  }
  drawGiftSackBody(x, y);
}

function drawGiftSackBody(x, y) {
  const bob = Math.sin(game.elapsed * 3 + x) * 2;
  const glow = 0.3 + Math.sin(game.elapsed * 4 + y) * 0.1;
  ctx.fillStyle = "rgba(255,209,95," + glow + ")";
  ctx.beginPath();
  ctx.arc(x, y, 44, 0, Math.PI * 2);
  ctx.fill();
  const ring = (game.elapsed * 0.7 + x * 0.001) % 1;
  ctx.strokeStyle = "rgba(255,209,95," + (0.7 * (1 - ring)) + ")";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 30 + ring * 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 20, 24, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 20, y + 16 + bob);
  ctx.quadraticCurveTo(x - 26, y - 8 + bob, x - 8, y - 16 + bob);
  ctx.lineTo(x + 8, y - 16 + bob);
  ctx.quadraticCurveTo(x + 26, y - 8 + bob, x + 20, y + 16 + bob);
  ctx.closePath();
  ctx.fillStyle = "#c8323f";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  toonCircle(x - 5, y - 18 + bob, 5, "#ffd15f", 2);
  toonCircle(x + 5, y - 18 + bob, 5, "#ffd15f", 2);
  ctx.fillStyle = "rgba(255,255,255,.3)";
  ctx.beginPath();
  ctx.ellipse(x - 8, y - 2 + bob, 5, 9, 0.3, 0, Math.PI * 2);
  ctx.fill();
  toonText("★", x, y - 34 + bob * 2, 20, "#ffd15f", 900);
}

// Фонарь Тихона (вещь для доп. задания).
function drawLanternItem(x, y, bob) {
  toonRect(x - 9, y - 14 + bob, 18, 24, 4, "#3d4450", 2.5);
  toonRect(x - 6, y - 10 + bob, 12, 16, 3, "#ffe2a8", 2);
  toonRect(x - 4, y - 20 + bob, 8, 6, 2, "#3d4450", 2);
  bulbs.push({ x, y: y - 2 + bob, color: "#ffe2a8", a: 1 });
}

// --- Кадр ---
export function draw() {
  // Прошлый кадр «8 бит» оборвался ошибкой — вернуть экранный холст
  if (ctx !== screenCtx) {
    ctx = screenCtx;
    pixelRatio = savedRatio;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0b1018";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (game.map && (game.player || game.spectate)) {
    // Карта с подземельем (js/layers.js): рисуем только слой, где свой танк
    if (hasUnder()) inLayer(layerOf(game.player), drawFrame);
    else drawFrame();
  }
  drawSceneFade();
}

// Стена с измельчителем: барабаны крутятся, пока game.grinderSpin > 0 (поворот копим здесь, раз в кадр)
let grinderAngle = 0;
let grinderClock = null;
function turnGrinder() {
  const now = factoryClock();
  if (grinderClock !== null && game.grinderSpin > 0) grinderAngle += Math.min(0.1, Math.max(0, now - grinderClock)) * 7 * game.grinderSpin;
  grinderClock = now;
}

// Нижний край стены: у гостя приходит из снимков раз в несколько кадров — сглаживаем
let shownGrinder = null;
function grinderLine() {
  const target = game.scrollY;
  if (shownGrinder == null || Math.abs(target - shownGrinder) > 400) shownGrinder = target;
  else shownGrinder += (target - shownGrinder) * 0.2;
  return shownGrinder;
}

// Переход между сценами миссии: экран затухает в чёрный или белый (campaign.js, game.fade)
const FADE_COLORS = { black: "#000000", white: "#ffffff" };
function drawSceneFade() {
  if (!game.fade || game.fade.alpha <= 0) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = Math.min(1, game.fade.alpha);
  ctx.fillStyle = FADE_COLORS[game.fade.color] || FADE_COLORS.black;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
}

function drawFrame() {
  if (game.scrollY != null) turnGrinder();
  const views = splitViews();
  if (views) {
    drawSplit(views);
    return;
  }
  const camera = cameraView();
  // Тряску можно выключить флажком счётчика кадров (?debug=perf)
  const shake = perfOff("shake") ? 0 : game.shake;
  const shakeX = (Math.random() * 2 - 1) * shake;
  const shakeY = (Math.random() * 2 - 1) * shake;
  const pixel = drawWorld(camera, shakeX, shakeY);
  drawHud(camera, pixel);
}

// Разделённый экран: мир — в каждую часть, поверх — рамки цвета игроков, полоска босса и отсчёты возрождения
function drawSplit(views) {
  const shakeX = (Math.random() * 2 - 1) * game.shake;
  const shakeY = (Math.random() * 2 - 1) * game.shake;
  for (const view of views) {
    activeView = view;
    const camera = cameraView();
    ctx.save();
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.w, view.h);
    ctx.clip();
    ctx.fillStyle = "#0b1018";
    ctx.fillRect(view.x, view.y, view.w, view.h);
    drawWorld(camera, shakeX, shakeY);
    ctx.restore();
  }
  activeView = null;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  for (const view of views) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.strokeRect(view.x, view.y, view.w, view.h);
    ctx.lineWidth = 3;
    ctx.strokeStyle = playerColor(view.actor);
    ctx.strokeRect(view.x + 4, view.y + 4, view.w - 8, view.h - 8);
  }
  drawBossBar();
  drawConsoleBar();
  const waiting = viewers().filter((actor) => !actor.alive && Number.isFinite(actor.respawnTimer));
  if (game.phase === "running" && waiting.length) drawCouchRespawns(waiting);
}

// Видимая часть мира текущего кадра: танки, подписи, пули и эффекты за экраном не рисуем —
// на больших картах в боях 5 на 5 почти все они вне камеры, а рисовать их дорого (особенно слабой видеокарте)
let view = null;
function onView(x, y, reach) {
  if (!view || !Number.isFinite(x) || !Number.isFinite(y)) return true;
  return x + reach > view.left && x - reach < view.right && y + reach > view.top && y - reach < view.bottom;
}
const actorOnView = (actor) => onView(actor.x, actor.y, Math.max(160, (actor.radius || 0) * 3, actor.width || 0, actor.height || 0));

// Мосты верхнего яруса (js/heights.js): сначала всё, что под ними, потом настилы. Возвращает, что уже нарисовано
function drawUnderBridges(hideUnits) {
  const below = new Set();
  const mines = game.mines.filter((mine) => underDeck(mine, 10));
  const bullets = hideUnits ? [] : game.bullets.filter((bullet) => !bullet.lob && !bullet.high && underDeck(bullet));
  const actors = hideUnits ? [] : game.actors.filter((actor) => actor.kind !== "drone" && underDeck(actor, (actor.radius || 20) + 12) && actorOnView(actor));
  for (const item of [...mines, ...bullets, ...actors]) below.add(item);
  drawMines(null, mines);
  drawBullets(null, bullets);
  for (const actor of actors) drawActor(actor);
  const hidden = viewers().some((actor) => actor.alive && underDeck(actor, actor.radius));
  for (const bridge of game.map.upper.bridges) {
    const x = (bridge.a.x + bridge.b.x) / 2;
    const y = (bridge.a.y + bridge.b.y) / 2;
    const reach = Math.hypot(bridge.b.x - bridge.a.x, bridge.b.y - bridge.a.y) / 2 + 80;
    if (!onView(x, y, reach)) continue;
    const mine = hidden && viewers().some((actor) => actor.alive && underDeck(actor, actor.radius) && Math.hypot(actor.x - x, actor.y - y) < reach);
    drawBridgeDeck(ctx, game.map, bridge, mine);
  }
  return below;
}

// Боссы сценами (js/boss-common.js): своя земля и фон сцены — под всем остальным
function drawBossGround(camera) {
  const { map, bossFx } = game;
  if (map.ride) {
    drawRideBackdrop(ctx, map, camera, bossFx, factoryClock());
    drawRideTrain(ctx, map, camera, bossFx, factoryClock());
  }
  if (map.lair) drawLairGround(ctx, map, bossFx);
  if (map.shaft) drawShaftBackdrop(ctx, map, camera, bossFx, factoryClock());
  if (map.roof) drawRoofGround(ctx, map, camera, bossFx, factoryClock());
  if (map.air) {
    drawGorgeBackdrop(ctx, map, camera, factoryClock());
    drawSpires(ctx, map, bossFx, factoryClock());
    if (game.boss && game.boss.alive) drawDashLane(ctx, map, game.boss, bossFx, factoryClock());
  }
  if (map.lampPosts) drawLampGround(ctx, map, bossFx, factoryClock());
  if (bossFx && bossFx.wreck) {
    const [kind, x, y, angle] = bossFx.wreck;
    if (kind === "forest") drawForestWreck(ctx, x, y, angle);
    if (kind === "desert") drawDesertWreck(ctx, x, y);
    if (kind === "winter") drawWinterWreck(ctx, x, y);
  }
}
// Поверх крон: чаща, в которой прячется Дредноут
function drawBossCanopy() {
  const boss = game.boss;
  if (game.map.lair && boss && boss.alive && boss.bossState && boss.bossState.mode === "hidden") drawLurkerLeaves(ctx, boss, game.elapsed);
  if (game.map.lampPosts) drawLampBeams(ctx, game.map, game.bossFx, boss, factoryClock());
}

function drawWorld(camera, shakeX, shakeY) {
  view = { left: camera.x, top: camera.y, right: camera.x + camera.width, bottom: camera.y + camera.height };
  const under = game.activeLayer === UNDER;
  // «8 бит» (map.pixel — доля разрешения): мир — в маленький холст, потом палитра и растяжка без сглаживания
  const pixel = game.map.pixel ? beginPixelPass(game.map.pixel) : null;
  const scale = pixelRatio * camera.zoom;
  // Разделённый экран: часть сдвинута от левого верхнего угла (camera.screenX/Y)
  const offsetX = camera.screenX * pixelRatio + shakeX * pixelRatio;
  const offsetY = camera.screenY * pixelRatio + shakeY * pixelRatio;
  ctx.setTransform(scale, 0, 0, scale, offsetX - scale * camera.x, offsetY - scale * camera.y);
  // «Карманный» мир финала «Завода» (map.gb): весь мир — своим набором пиксельной графики (js/render-gb.js)
  if (game.map.gb) {
    drawGbWorld(ctx, camera, { offsetX, offsetY, scale }, factoryClock());
    return pixel;
  }

  if (under) drawUnderGround();
  else drawGround();
  drawBossGround(camera);
  if (game.map.sleighs) drawSleighTrail();
  if (game.iceFx.length) drawIceFx();
  if (game.avalanches.length) drawAvalancheGround();
  if (game.oasis) drawOasisGround();
  // Депо «Рождества» (js/depot.js): рельсы, поворотный круг, стрелки, рычаги, подсветка маршрута
  if (game.map.depot) drawDepotFloor(ctx, game.map.depot, game.puzzle, game.elapsed);
  // Тупик депо (сцена 4 «Рождества», js/boiler.js): пролом в крыше, рельс к разбитому упору, ворота
  if (game.map.boiler) drawBoilerFloor(ctx, game.map.boiler, game.elapsed);
  // Ночной лес (сцена 5 «Рождества», js/boiler.js): ночь и лунный свет на поляне
  if (game.map.forest) {
    drawForestFloor(ctx, game.map, game.map.forest);
    drawCandles(ctx, game.map.forest.candles, game.puzzle, game.elapsed);
  }
  // Перевал «Рождества» (js/pass.js): ночное небо, горы, Звонец вдали, колея «Бубенчика» и колеи отряда; санки — под танками
  if (game.map.pass) {
    const passView = { x: camera.x, y: camera.y, width: camera.width, height: camera.height };
    drawPassBackdrop(ctx, game.map, passView, game.pass, game.elapsed);
    drawSleds(ctx, game.elapsed);
  }
  // Цех сборки вдали за стеклом (финал «Завода»: цех поршней, сборочные цеха) — дальний фон, порталы — поверх
  if (game.map.backdrop) drawFarProduction(ctx, game.map.backdrop, camera, factoryClock());
  if (game.map.sideSpans) drawSideSpans(ctx, game.map, camera, factoryClock());
  // Фаза 3 финала «Завода»: пропасть с полувиртуальным цехом вдали
  if (game.map.fall) drawFallBackdrop(ctx, game.map, camera, factoryClock());
  if (game.map.conveyors) drawBelts(ctx, game.map, camera, factoryClock());
  if (game.map.theme.style === "sim") drawSimGlitches(ctx, game.map, camera, factoryClock(), game.map.glitch ?? 0.3);
  if (game.map.ghosts) drawSimGhosts(ctx, game.obstacles, camera, factoryClock());
  // Острова «Памяти»: пустота поверх пола и сбоев
  if (game.map.islands) drawIslands(ctx, game.map, camera, factoryClock());
  if (!under) drawZones();
  if (game.floorDrop) drawFloorDrop(ctx, game.floorDrop);
  drawOrderPoints();
  if (game.teleports.length && !under) drawTeleports(ctx, game.teleports, factoryClock(), PAD_RADIUS);
  if (game.glitchTiles.length) drawGlitchTiles(ctx, game.glitchTiles, factoryClock());
  if (under) drawUnderMouths();
  else {
    drawPoints();
    for (const flag of game.flags) drawFlagBase(flag);
  }
  // Туннели «Наковальни» (§29, js/anvil.js): внизу — обломки опор и камни с потолка, наверху — провал под фортом
  // и заваленная шахта
  if (game.anvil && game.map.under && game.map.under.pillars) {
    if (under) {
      drawPillarStumps(ctx, game.map.under.pillars, game.anvil.mask);
      drawRockfallGround(ctx, game.anvil.rocks, game.elapsed);
    } else if (game.anvil.fallAt != null) {
      drawFortPit(ctx, game.map.under.fort, game.anvil, game.elapsed);
      for (const mouth of game.map.caves || []) drawShaftRubble(ctx, mouth, game.elapsed - game.anvil.fallAt);
    }
  }
  // Камни землетрясения и солнечные зайчики зеркал (DLC «Защитница Пустошей», js/wastes.js)
  if (!under && game.wastesHits.length) drawWastesHitsGround(ctx, game.wastesHits, game.elapsed);
  drawPickups();
  if (!under) drawSideItems();
  perfMark("ground"); // счётчик кадров ?debug=perf: время по слоям мира (js/perf.js)
  // Вид с объёмом (?view=volume, js/render-volume.js): тут только тени, остальное — ниже, вместе с танками
  const solid = volumeOn();
  if (solid && !perfOff("walls")) perfCount("obstaclesShown", drawVolumeShadows(ctx, view));
  const trees = perfOff("walls") || solid ? [] : drawWalls(camera);
  perfMark("walls");
  if (game.map.fells) drawFells(camera, "ground");
  if (game.map.hermetic) drawHermetic(ctx, game.map.hermetic, game.hermeticAt, game.elapsed);
  if (game.map.mine) drawMine(game.map.mine);
  if (game.map.alarm) drawAlarm(game.map.alarm);
  if (game.map.beacons) drawBeacons(game.map.beacons);
  if (game.oreWrecks.length) drawOreWrecks();
  if (game.map.ladles) drawLadles(game.map.ladles);
  if (game.derricks.length) drawDerricks();
  if (game.map.helicopter) drawHelipad(game.map.helicopter);
  if (game.map.carts) drawCarts();
  if (game.villagers.length) drawVillagers();
  if (game.map.streams || game.map.fords) drawWading();
  if (game.map.fall) drawMixedWalls(ctx, game.obstacles, camera, factoryClock());
  if (game.map.ride) {
    // Состав лесовозов (js/boss-forest.js): свои мостки и кран, пилы и огонь из труб
    drawRidePlatforms(ctx, game.map, camera, factoryClock(), { liftTop, liftLeft, isSlideLift });
    drawTraps(ctx, game.map, camera, factoryClock());
  } else if (game.map.shaft) {
    drawShaft(ctx, game.map, camera, factoryClock());
  } else if ((game.map.ledges || game.map.lifts) && (game.map.side || game.map.sideSpans)) drawSideLedges(ctx, game.map, factoryClock(), camera);
  if (game.map.fall) {
    drawFallPortal(ctx, game.map.fall.portal, camera, factoryClock());
    // Падение в трубе — поверх мира, под танками, дронами и снарядами; зависание — кольца под танками
    if (game.pipe) drawPipeFall(ctx, game.map.fall.pipe, game.pipe, camera, factoryClock());
    if (game.pipe && game.pipe.hover) drawHoverRings(ctx, game.actors, factoryClock());
  }
  for (const flag of game.flags) {
    if (flag.state !== "carried" && !under) drawFlagShape(flag.x, flag.y, game.teams[flag.team].palette, 1.5, flag.team);
  }
  const hideUnits = perfOff("units"); // танки, лучи и снаряды выключены флажком счётчика кадров (?debug=perf)
  const decked = game.map.upper && !under ? drawUnderBridges(hideUnits) : null;
  const drawAimLines = () => {
    if (!hideUnits) drawBeams();
    for (const actor of game.actors) {
      if (actor.alive) drawLaserSight(actor);
    }
  };
  if (!solid) drawAimLines();
  for (const actor of viewers()) drawMortarRange(actor);
  drawMines(decked);
  drawGadgets();
  if (!hideUnits && !solid) drawBullets(decked);
  if (!under) {
    drawGuardian();
    drawDiamond();
  }
  drawBossTelegraph();
  if (game.map.roof && game.boss && game.boss.alive && game.boss.bossState && ["aim", "lock", "lockSweep", "fire", "sweep"].includes(game.boss.bossState.mode)) {
    drawGunBeam(ctx, game.boss, game.map, game.bossFx, game.elapsed, game.boss.bossState.mode);
  }
  drawDomeLinks();
  // Дроны и «Метель» летают — их рисуем поверх крон
  const flying = (actor) => actor.kind === "drone" || actor.kind === "queen";
  drawCouchRings();
  if (solid) {
    const lobbed = game.bullets.filter((bullet) => bullet.kind === "shell"); // мины летят по дуге — поверх всего
    drawVolumeWorld(ctx, {
      obstacles: !perfOff("walls"),
      actors: hideUnits ? [] : [...game.actors.filter((actor) => !flying(actor) && actorOnView(actor)), ...game.gadgets.filter((gadget) => gadget.type === "decoy")],
      bullets: hideUnits ? [] : game.bullets.filter((bullet) => bullet.kind !== "shell"),
      drawBreakable, hidden: hiddenFromMe,
      drawActor: (actor) => (actor.type === "decoy" ? drawDecoy(actor) : drawActor(actor)),
      drawBullet: (bullet) => drawBullets(null, [bullet])
    });
    ctx.save();
    ctx.translate(0, -LIFT);
    drawAimLines();
    ctx.restore();
    if (!hideUnits) drawBullets(null, lobbed);
  } else if (!hideUnits) for (const actor of game.actors) if (!flying(actor) && !(decked && decked.has(actor)) && actorOnView(actor)) drawActor(actor);
  if (perf.on) perfCount("actorsShown", game.actors.filter(actorOnView).length);
  if (!solid) drawDecoys();
  // Плиты прессов опускаются на танки — поверх них
  if (game.map.presses) drawPresses(ctx, game.map, camera, factoryClock());
  if (game.map.pistons) {
    drawPistons(ctx, game.map.pistons, camera, (piston, index) => pistonState(piston, game.pistonStarts[index]), pistonHeadBottom, PISTON_HEAD);
  }
  if (game.closingWalls > 0 && game.map.room) drawClosingWalls(ctx, game.map.room, game.closingWalls);
  // Подвесные ленты с крюками — поверх танков (трос держит танк сверху)
  if (game.map.rails) {
    const hints = viewers().filter((actor) => actor.moduleId === "railHook").map((actor) => reachableHook(actor)).filter(Boolean);
    drawRails(ctx, game.map.rails, camera, factoryClock(), game.actors, hints);
  }
  drawCompanion();
  perfMark("units");
  if (game.map.islands) {
    // Лес из воспоминаний — выцветший
    ctx.save();
    ctx.filter = "saturate(0.3) brightness(1.1)";
    ctx.globalAlpha = 0.8;
    drawTrees(trees);
    ctx.restore();
  } else drawTrees(game.map.secretTrees && !under ? [...trees, ...visibleSecretTrees(camera)] : trees);
  drawBossCanopy();
  if (game.map.helicopter) drawHelicopter(game.map.helicopter);
  if (game.trains.length) drawTrains();
  if (game.deer.length) drawDeer();
  if (game.avalanches.length) drawAvalancheFront();
  if (game.map.arches) drawArches(camera);
  if (game.map.fells) drawFells(camera, "canopy");
  if (game.oasis) drawOasisFountain();
  if (game.fires.length) drawFires();
  drawSmoke();
  if (!hideUnits) for (const actor of game.actors) if (flying(actor) && actorOnView(actor)) drawActor(actor);
  perfMark("canopy");
  if (game.map.ride) drawBranches(ctx, game.bossFx, camera, factoryClock());
  if (game.map.shaft) drawSlag(ctx, game.map, camera, game.bossFx, factoryClock());
  if (game.map.air) drawGorgeRims(ctx, game.map, camera, factoryClock());
  if (!perfOff("effects")) {
    if (solid) ctx.translate(0, -EFFECTS_LIFT);
    drawEffects();
    if (solid) ctx.translate(0, EFFECTS_LIFT);
  }
  // Обвал в ходах «Наковальни»: камни летят с потолка, сыплется песок
  if (!under && game.wastesHits.length) drawWastesHitsAir(ctx, game.wastesHits, game.elapsed);
  if (game.anvil && under) {
    drawRockfallAir(ctx, game.anvil.rocks, game.elapsed);
    if (game.anvil.collapseAt != null && game.anvil.fallAt == null) drawCeilingSand(ctx, view, game.elapsed, 0.4);
  }
  if (game.map.pass) {
    // Перевал: снег перед танками, потом свод туннеля, лавина, гарпуны, фасад депо и темнота туннеля
    const passView = { x: camera.x, y: camera.y, width: camera.width, height: camera.height };
    drawSnow(ctx, passView, game.elapsed, game.pass ? game.pass.dist : 0, 1, 45);
    drawPassFront(ctx, game.map, passView, game.pass, game.elapsed);
  }
  drawStrikeAim();
  if (game.lasers.length) {
    // Пар котла «Рождества» (steam) — свои метки, остальное — лазеры «Горна»
    // Шевелящиеся сугробы ночного леса (steam: "drift") — свои
    const steam = game.lasers.filter((laser) => laser.steam === true);
    const stirs = game.lasers.filter((laser) => laser.steam === "drift");
    if (steam.length) drawSteamVents(ctx, steam, game.elapsed, 1.2);
    if (stirs.length) drawDriftStirs(ctx, stirs, game.elapsed, 1.2);
    if (steam.length + stirs.length < game.lasers.length) drawGornLasers(ctx, game.lasers.filter((laser) => !laser.steam), factoryClock());
  }
  if (game.map.boiler) {
    // Тупик депо: снег в проломе крыши и гирлянды по стенам (горят game.puzzle[0] штук)
    drawHoleSnow(ctx, game.map.boiler, game.elapsed, drawSnow);
    drawBoilerGarlands(ctx, game.map.boiler, game.puzzle ? game.puzzle[0] : game.map.boiler.garlands.length, game.elapsed);
  }
  if (game.map.forest) {
    // Ночной лес: снег и темнота к краям кадра
    const view = { x: camera.x, y: camera.y, width: camera.width, height: camera.height };
    drawSnow(ctx, view, game.elapsed, 0, 0.7, 70);
    drawForestNight(ctx, view);
    drawBlizzard(ctx, view, game, game.elapsed);
  }
  if (game.scrollX != null) {
    // Фаза 3 финала «Завода» — огромная волна, иначе завеса сбоя
    if (game.map.fall && game.map.fall.wave) drawBigWave(ctx, scrollLine(), camera, factoryClock());
    else drawScrollCurtain(ctx, scrollLine(), camera, factoryClock());
  }
  if (game.scrollY != null) drawGrinderWall(ctx, grinderLine(), camera, grinderAngle, game.grinderSpin);
  // perfOff — слой выключен флажком счётчика кадров (?debug=perf, js/perf.js)
  if ((festive() || game.map.lamps) && !under && !perfOff("garlands")) drawGarlands(camera); // летней ночью — только плафоны фонарей
  perfMark("effects");
  if (!perfOff("night")) drawNight(camera);
  if (game.map.lampPosts && game.boss && game.boss.alive && game.boss.bossState && !["down", "dying"].includes(game.boss.bossState.mode)) {
    drawQueenEyes(ctx, game.boss, game.bossFx, game.elapsed); // «Метель» в темноте выдают огни
  }
  if (game.flares.length) drawFlares();
  if (game.aurora) drawAurora(camera);
  perfMark("night");
  perfCount("bulbs", bulbs.length);
  if (!perfOff("bulbs")) drawBulbs();
  else bulbs = [];
  perfMark("bulbs");
  drawHelpDrones();
  if (pixel) {
    endPixelPass(pixel);
    // Имена и полоски брони — уже в полном разрешении, иначе не прочесть
    const fullScale = pixelRatio * camera.zoom;
    ctx.setTransform(fullScale, 0, 0, fullScale, offsetX - fullScale * camera.x, offsetY - fullScale * camera.y);
  }
  drawActorLabels();
  if (game.alarm) drawAlarmLight(camera);
  return pixel;
}

// Прицел артудара пальцем (support.js strikeAim): пунктирное кольцо и перекрестье — куда упадёт залп
function drawStrikeAim() {
  if (!strikeAim.active) return;
  const pulse = 1 + Math.sin(game.elapsed * 8) * 0.04;
  ctx.save();
  ctx.translate(strikeAim.x, strikeAim.y);
  ctx.fillStyle = "rgba(255,159,67,.14)";
  ctx.beginPath();
  ctx.arc(0, 0, STRIKE_RADIUS * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([18, 12]);
  ctx.lineDashOffset = -game.elapsed * 40;
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#ff9f43";
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-26, 0); ctx.lineTo(26, 0);
  ctx.moveTo(0, -26); ctx.lineTo(0, 26);
  ctx.stroke();
  ctx.restore();
}

// Тревога (финал «Завода»): основной свет приглушён, всё заливает мигающий красный — в такт с сиреной (SIREN_CYCLE).
// Рисуется по видимой части мира, поэтому в разделённом экране — в каждой части.
function drawAlarmLight(camera) {
  const pulse = 0.5 - 0.5 * Math.cos((game.elapsed / SIREN_CYCLE) * Math.PI * 2);
  ctx.save();
  ctx.fillStyle = "rgba(4,6,14,.42)";
  ctx.fillRect(camera.x - 20, camera.y - 20, camera.width + 40, camera.height + 40);
  ctx.fillStyle = "rgba(255,30,24," + (0.06 + pulse * 0.2).toFixed(3) + ")";
  ctx.fillRect(camera.x - 20, camera.y - 20, camera.width + 40, camera.height + 40);
  ctx.restore();
}

// Всё поверх мира: подсказки, мини-карта, полоска босса, отсчёт возрождения
function drawHud(camera, pixel) {
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  if (pixel) drawScanlines();
  drawInvertWarning();
  if (game.map.theme.style === "sim") drawScreenTear(ctx, viewW, viewH, factoryClock(), game.map.glitch ?? 0.3);
  drawStorm(camera);
  drawScoutMarks(camera);
  drawLowHealth();
  // Подсказки боя: стрелки врагов, откуда попали, куда сейчас ударят (js/render-alerts.js)
  drawAlerts(ctx, camera, { viewW, viewH, unit: cssUnit, hidden: hiddenFromMe, known: knownEnemies() });
  drawOffscreenIndicators(camera);
  // Вид сбоку: высокая шахта на мини-карте только мешает — хватает «Подъём N%» и стрелки к выходу
  // Финал «Завода» (noMinimap у миссии) — без мини-карты во всех сценах; в ходах кампании (N1, «Наковальня») —
  // тоже нет: дорогу ищут сами
  // «Песочница» свободного боя (game.sandbox) — тоже без мини-карты: поле маленькое
  if (game.player && !game.map.side && !game.sandbox && !(game.mission && (game.mission.def.noMinimap || layerOf(game.player) === UNDER)) && !perfOff("minimap")) drawMinimap(camera);
  drawBossBar();
  drawConsoleBar();
  const waiting = viewers().filter((actor) => !actor.alive && Number.isFinite(actor.respawnTimer));
  if (game.phase === "running" && waiting.length && waiting.length === viewers().length && game.player && waiting.includes(game.player)) {
    drawRespawnCountdown();
  } else if (game.phase === "running" && waiting.length) {
    drawCouchRespawns(waiting);
  }
}

// Игроки у одного экрана: цветное кольцо под своим танком — кто где.
function drawCouchRings() {
  if (!game.locals.length) return;
  for (const actor of viewers()) {
    if (!actor.alive) continue;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = playerColor(actor);
    ctx.lineWidth = 5;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -game.elapsed * 20;
    ctx.beginPath();
    ctx.ellipse(actor.x, actor.y + 3, actor.radius + 17, (actor.radius + 17) * 0.85, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// Кто-то из своих подбит, остальные едут: таблички «Игрок 2 · 4» сверху экрана.
function drawCouchRespawns(list) {
  const unit = cssUnit;
  const width = 150 * unit;
  const gap = 10 * unit;
  const total = list.length * width + (list.length - 1) * gap;
  let x = viewW / 2 - total / 2;
  const y = 64 * unit;
  for (const actor of list) {
    toonRect(x, y, width, 34 * unit, 12 * unit, "rgba(17,22,34,.85)", 3 * unit);
    toonText(actor.name + " · " + Math.max(0, Math.ceil(actor.respawnTimer)), x + width / 2, y + 23 * unit, 16 * unit, playerColor(actor), 900);
    x += width + gap;
  }
}

// --- Только визуал: поворот корпуса по ходу, гусеницы, вибрация телефона ---
function normalizeAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function updateTankVisuals(dt) {
  for (const actor of game.actors) {
    const dx = actor.x - actor.renderX;
    const dy = actor.y - actor.renderY;
    const moved = Math.hypot(dx, dy);
    // Сани «Бубенчика» и вагоны смотрят по ходу пути
    if ((actor.kind === "sleigh" || actor.kind === "wagon") && moved > 0.05 && moved < 80) actor.trainAngle = Math.atan2(dy, dx);
    actor.renderX = actor.x;
    actor.renderY = actor.y;
    if (actor === game.player && actor.health < actor.renderHealth && navigator.vibrate) {
      navigator.vibrate(actor.health <= 0 ? 140 : 35);
    }
    actor.renderHealth = actor.health;
    if (moved > 80) {
      actor.hullAngle = Math.atan2(actor.aimY, actor.aimX);
      actor.hullTarget = actor.hullAngle;
      continue;
    }
    if (moved > 0.05) {
      const heading = Math.atan2(dy, dx);
      // Грузовик и сани задом не ездят — всегда носом по ходу
      const reverse = actor.kind !== "truck" && Math.abs(normalizeAngle(heading - actor.hullAngle)) > Math.PI / 2 + 0.2;
      actor.hullTarget = reverse ? heading + Math.PI : heading;
      actor.trackPhase += reverse ? -moved : moved;
    }
    const diff = normalizeAngle(actor.hullTarget - actor.hullAngle);
    const maxTurn = 9 * dt;
    actor.hullAngle = normalizeAngle(actor.hullAngle + Math.max(-maxTurn, Math.min(maxTurn, diff)));
  }
}
