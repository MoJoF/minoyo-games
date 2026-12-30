// --- ИГРОКИ У ОДНОГО ЭКРАНА (локальный мультиплеер) ---
// Первый игрок — клавиатура и мышь (и любой свободный геймпад), ещё до трёх — каждый на своём геймпаде.
// Экран общий: камера держит в кадре всех своих (render.js), разъехаться дальше кадра нельзя (leash ниже).
// В бою такие танки — обычные «люди» (actor.human), как друзья по сети, только пульт — свой геймпад:
// actor.local = номер игрока (2…4). Гость сетевой игры тоже может привести своих: хост ведёт их танки
// (actor.remote + actor.remoteSub), гость шлёт их пульты вместе со своим (js/netplay.js).
import { game } from "./state.js";
import { HULLS } from "./config.js";
import { WEAPONS, weaponOf } from "./weapons.js";
import { MODULES } from "./modules.js";
import { connectedPads, lastPadPress, padState, rumble, setPadOwnership } from "./gamepad.js";
import { orderPointAhead, touchAimAssist } from "./input.js";
import { autoAim } from "./autoaim.js";
import { inSideView } from "./side.js";
import { TEXT } from "./texts.js";

export const COUCH_MAX = 3; // кроме первого игрока
// Людей в одном свободном бою (у всех экранов вместе, с игроками по сети). Столько же мест в комнате на сервере
// (server/capture/src/hub.rs, MAX_PLAYERS). В кампании — до MAX_PARTY: коридоры миссий больше не вмещают.
export const MAX_HUMANS = 20;
export const MAX_PARTY = 8;
export const humanCap = (campaign) => (campaign ? MAX_PARTY : MAX_HUMANS);
// Цвет игрока у экрана: метка под танком и имя (первый — прежний светло-жёлтый).
export const PLAYER_COLORS = ["#fff6c8", "#5ad1ff", "#ff8ad8", "#9dff7a"];

const KEY = "capture.couch";
// Имена по умолчанию для игроков у экрана (не «Игрок 2»); 🎲 в меню берёт следующее, можно вписать своё.
export const COUCH_NAMES = [TEXT.couch["COUCH_NAMES[0]"], TEXT.couch["COUCH_NAMES[1]"], TEXT.couch["COUCH_NAMES[2]"], TEXT.couch["COUCH_NAMES[3]"], TEXT.couch["COUCH_NAMES[4]"], TEXT.couch["COUCH_NAMES[5]"], TEXT.couch["COUCH_NAMES[6]"], TEXT.couch["COUCH_NAMES[7]"], TEXT.couch["COUCH_NAMES[8]"], TEXT.couch["COUCH_NAMES[9]"], TEXT.couch["COUCH_NAMES[10]"], TEXT.couch["COUCH_NAMES[11]"]];

export function cleanCouchName(value) {
  return String(value || "").replace(/[\u0000-\u001f\u007f<>:]/g, "").trim().slice(0, 16);
}

// Свободное имя из списка: не занятое другими у экрана; after — от какого имени идти дальше (🎲)
export function nextCouchName(after = null) {
  const taken = new Set(couch.players.map((player) => player.name));
  const start = after ? COUCH_NAMES.indexOf(after) + 1 : 0;
  for (let step = 0; step < COUCH_NAMES.length; step += 1) {
    const name = COUCH_NAMES[(start + step) % COUCH_NAMES.length];
    if (!taken.has(name)) return name;
  }
  return COUCH_NAMES[start % COUCH_NAMES.length];
}
// players: [{ number: 2…4, name, pad: номер геймпада | null, hull, weapon, module, team }]
export const couch = { players: [], waiting: false };
let changeListener = () => {};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved || !Array.isArray(saved.players)) return;
    couch.players = saved.players.slice(0, COUCH_MAX).map((player, index) => ({
      number: index + 2,
      name: cleanCouchName(player.name) || COUCH_NAMES[index],
      pad: Number.isInteger(player.pad) ? player.pad : null,
      // Здесь HULLS/WEAPONS ещё могут быть не готовы (модули грузятся по кругу) — проверяем при старте боя.
      hull: String(player.hull || "medium"),
      weapon: String(player.weapon || "smoke"),
      module: String(player.module || "dash"),
      team: player.team === 1 ? 1 : 0
    }));
  } catch (error) {
    couch.players = [];
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ players: couch.players }));
  } catch (error) {
    // без хранилища — только до перезагрузки
  }
}

function changed() {
  couch.players.forEach((player, index) => {
    player.number = index + 2;
  });
  save();
  changeListener();
}

export function onCouchChange(handler) {
  changeListener = handler;
}

const LOADOUTS = [["light", "tweens", "dash"], ["heavy", "mortar", "shield"], ["medium", "tesla", "repair"]];

// Новый игрок у экрана: геймпад — тот, что нажал кнопку (или null — возьмёт первый свободный, нажав A).
export function addCouchPlayer(padIndex = null) {
  if (couch.players.length >= COUCH_MAX) return null;
  const [hull, weapon, module] = LOADOUTS[couch.players.length % LOADOUTS.length];
  const player = { number: 0, name: nextCouchName(), pad: padIndex !== null && !padTaken(padIndex) ? padIndex : null, hull, weapon, module, team: 0 };
  couch.players.push(player);
  changed();
  return player;
}

export function removeCouchPlayer(player) {
  couch.players = couch.players.filter((candidate) => candidate !== player);
  changed();
}

export function updateCouchPlayer(player, patch) {
  Object.assign(player, patch);
  changed();
}

function padTaken(index) {
  return couch.players.some((player) => player.pad === index);
}

const lacksPad = (player) => player.pad === null || !connectedPads().includes(player.pad);

// Кнопка «+ Игрок с геймпадом»: новая строка, которая ждёт A на геймпаде нового игрока. Каждое нажатие — ещё игрок.
// Нажали геймпадом, и он один свободный — он и есть новый игрок (первый — на клавиатуре). Свободны и другие —
// ждём: «+» мог нажать первый игрок со своего геймпада, а новый возьмёт в руки другой.
export function joinFromMenu(byPad) {
  const index = byPad ? lastPadPress() : null;
  const free = connectedPads().filter((pad) => !padTaken(pad));
  if (index !== null && free.length === 1 && free[0] === index) {
    addCouchPlayer(index);
    return;
  }
  if (!addCouchPlayer(null)) return;
  couch.waiting = true;
  changeListener();
}

// Меню: A на геймпаде. Есть игрок без геймпада — свободный геймпад становится его. navigating — этим геймпадом сейчас
// водят по меню (первый игрок): его A — обычное нажатие, если только нового игрока не ждём прямо сейчас.
// Все с геймпадами — A на чужом для меню геймпаде сразу добавляет нового игрока.
export function claimPad(index, navigating = false) {
  if (padTaken(index) || (navigating && !couch.waiting)) return false;
  const player = couch.players.find(lacksPad);
  if (!player) {
    couch.waiting = false;
    // Друг взял свой геймпад и нажал A — сразу новый игрок, без кнопки «Игрок с геймпадом»
    return Boolean(addCouchPlayer(index));
  }
  player.pad = index;
  couch.waiting = couch.waiting && couch.players.some(lacksPad);
  changed();
  return true;
}

// Выбор геймпада в строке игрока (null — ждать A). Занятый другим игроком — меняются.
export function assignPad(player, index) {
  const owner = index === null ? null : couch.players.find((candidate) => candidate !== player && candidate.pad === index);
  if (owner) owner.pad = player.pad;
  player.pad = index;
  couch.waiting = couch.players.some(lacksPad);
  changed();
}

// Свободный геймпад ведёт первого игрока; занятый — своего.
setPadOwnership(padTaken);

// Для старта боя: кто играет у этого экрана, кроме первого.
export function couchHumans() {
  return couch.players.map((player) => ({
    local: player.number, name: player.name || TEXT.couch["fn.name"](player.number), pad: player.pad,
    hull: HULLS[player.hull] ? player.hull : "medium", weapon: WEAPONS[player.weapon] ? player.weapon : "smoke",
    module: MODULES[player.module] ? player.module : "dash", team: player.team
  }));
}

// --- В бою ---
export function isViewer(actor) {
  return Boolean(actor) && (actor === game.player || Boolean(actor.local));
}

// Свои танки у этого экрана: камера держит их в кадре.
export function viewers() {
  const list = game.locals.filter((actor) => actor !== game.player);
  return game.player ? [game.player, ...list] : list;
}

export function playerColor(actor) {
  return PLAYER_COLORS[actor && actor.local ? (actor.local - 1) % PLAYER_COLORS.length : 0];
}

// Несколько своих танков — подписываем личные сообщения именем.
export function viewerPrefix(actor) {
  return game.locals.length && actor ? actor.name + ": " : "";
}

// Пульт танка игрока у экрана — с его геймпада (как геймпад первого игрока в input.js).
export function localControls(actor) {
  const state = padState(actor.padIndex);
  const controls = { moveX: 0, moveY: 0, aimX: actor.x + actor.aimX * 100, aimY: actor.y + actor.aimY * 100, fire: false, reload: false, module: false };
  if (!state) return controls;
  controls.moveX = state.move.x;
  controls.moveY = state.jump && inSideView(actor) ? -1 : state.move.y; // B — прыжок в виде сбоку
  if (state.aimActive) {
    const target = touchAimAssist(actor, state.aim.x, state.aim.y);
    const weapon = weaponOf(actor);
    const reach = weapon.lob ? weapon.range * Math.max(0.25, Math.min(1, Math.hypot(state.aim.x, state.aim.y))) : 100;
    controls.aimX = target ? target.x : actor.x + state.aim.x * reach;
    controls.aimY = target ? target.y : actor.y + state.aim.y * reach;
  } else if (state.fire) {
    const target = touchAimAssist(actor, actor.aimX, actor.aimY);
    if (target) {
      controls.aimX = target.x;
      controls.aimY = target.y;
    }
  }
  const auto = autoAim(actor, state.aimActive ? { x: actor.x + state.aim.x * 100, y: actor.y + state.aim.y * 100 } : null);
  if (auto) {
    controls.aimX = auto.x;
    controls.aimY = auto.y;
  }
  controls.fire = state.fire;
  controls.reload = state.reloadRequested;
  controls.module = state.moduleRequested;
  // Приказ ботам (Y + крестовина): без мыши — точка у танка или впереди по башне
  controls.order = state.orderRequested || null;
  controls.orderPoint = controls.order ? orderPointAhead(actor, controls.order) : null;
  controls.orderPick = Boolean(state.orderPickRequested);
  state.reloadRequested = false;
  state.moduleRequested = false;
  state.orderRequested = null;
  state.orderPickRequested = false;
  return controls;
}

export function rumbleFor(actor, strength, duration) {
  if (actor === game.player) rumble(strength, duration);
  else if (actor && actor.local && actor.padIndex !== null && actor.padIndex !== undefined) rumble(strength, duration, actor.padIndex);
}

// --- Поводок: свои танки не разъезжаются дальше, чем влезает в кадр при самом мелком масштабе ---
// group — танки одного экрана (у хоста: свои; у каждого гостя — его). span — сколько влезает (render.js).
export function keepTogether(groups, span, before) {
  for (const group of groups) {
    const alive = group.filter((actor) => actor.alive);
    if (alive.length < 2) continue;
    for (const axis of ["x", "y"]) {
      const limit = axis === "x" ? span.width : span.height;
      const values = alive.map((actor) => actor[axis]);
      if (Math.max(...values) - Math.min(...values) <= limit) continue;
      // Откатываем тех, кто только что отъехал наружу (вдоль этой оси), — стены их не пускали и раньше.
      for (const actor of alive) {
        const previous = before.get(actor);
        if (!previous) continue;
        const others = alive.filter((other) => other !== actor).map((other) => other[axis]);
        const low = Math.max(...others) - limit;
        const high = Math.min(...others) + limit;
        if ((actor[axis] < low && actor[axis] < previous[axis]) || (actor[axis] > high && actor[axis] > previous[axis])) {
          actor[axis] = previous[axis];
        }
      }
    }
  }
}

// Танки по экранам: свои (первый игрок и его гости у экрана) и у каждого сетевого друга — его.
export function screenGroups() {
  const groups = new Map();
  for (const actor of game.actors) {
    if (!actor.human || actor.kind !== "tank") continue;
    const key = actor.remote ? "net-" + actor.remote : "me";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(actor);
  }
  return [...groups.values()];
}

// Воскрешение рядом со своими: иначе камера разорвётся между точкой возрождения и отрядом.
// Только в кампании: в свободном бою своя точка возрождения у команды.
export function buddyOf(actor) {
  if (!actor.human || !game.mission) return null;
  const key = actor.remote || "me";
  return game.actors.find((other) => other !== actor && other.alive && other.human && other.kind === "tank" && other.team === actor.team &&
    (other.remote || "me") === key) || null;
}

load();
