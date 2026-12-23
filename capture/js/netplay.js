// --- СЕТЕВОЙ БОЙ: хост ведёт симуляцию, гости рисуют снимки ---
// Хост: та же игра, что в одиночку; танки друзей управляются их «пультами» из сети (actor.remote).
//   20 раз в секунду — двоичный снимок (танки и снаряды), по изменению — JSON с остальным
//   (состав, флаги, точки, бонусы, счёт, строка миссии) и события (эффекты, звуки, сообщения).
// Гость: строит ту же карту у себя, но ничего не считает. Чужие танки плавно ведёт между снимками,
//   свой танк двигает сразу по своему пульту (предсказание) и понемногу подтягивает к позиции у хоста.
import { onBridge, settleTier, underDeck } from "./heights.js";
import { inLayer, layerOf } from "./layers.js";
import { HULLS, PALETTE, TEAM_NAMES } from "./config.js";
import { game } from "./state.js";
import * as net from "./net.js";
import { applyLoadout, createActor } from "./match.js";
import { MODULE_REWARDS, enterSceneGuest, isFullOpen, moduleLocked, placeResult, saveFullFight, saveStars } from "./campaign.js";
import { createBrain } from "./ai.js";
import { WEAPONS, weaponOf } from "./weapons.js";
import { applyHelpDroneList, helpDroneList, moveHelpDrones } from "./helpdrones.js";
import { removeGate } from "./factory.js";
import { applyRamList, ramList } from "./factory-foes.js";
import { MODULES, applyGadgetList, dashMove, gadgetList, moveGadgetsGuest, speedBonus, startJump, updateJump } from "./modules.js";
import { saveRelic, saveSideDone } from "./sidequests.js";
import { recordKills, worldQuestsDone } from "./worldquests.js";
import { WORLDS } from "./missions.js";
import { driveTank, rememberSlide } from "./terrain.js";
import { heldInAir, inSideView, leaveSide, moduleJump, pipeSway, sideDrive } from "./side.js";
import { applyTeleportState, teleportState } from "./teleports.js";
import { applyRiders, rideHook, riderList } from "./hooks.js";
import { SLED_ZONE, onSled } from "./pass.js";
import { blowWind } from "./boiler.js";
import { hurtFromHost } from "./alerts.js";
import { replayEffect, setEventRecorder, shakeScreen, updateEffects } from "./effects.js";
import { playSound, setSoundRecorder } from "./sound.js";
import { announce, playCutscene, renderScoreboard, setStatus, showMissionResult, showResult, updateHud } from "./ui.js";
import { DEFAULT_STATUS } from "./config.js";
import { rumble } from "./gamepad.js";
import { cleanCouchName, humanCap, couch, localControls } from "./couch.js";
import { TEXT } from "./texts.js";
import { applyBreakables, breakableSnapshot } from "./breakables.js";
import { setPillarWalls } from "./anvil.js";
import { syncBossWalls } from "./boss-common.js";
import { ORDER_KINDS, cycleRecipient, issueOrder } from "./orders.js";
import { STRIKE_ORDER, callStrike, strikeLeft } from "./support.js";

const SEND_EVERY = 0.05; // снимок — 20 раз в секунду
const COLD_EVERY = 0.1; // остальное — не чаще 10 раз в секунду
const CONTROLS_EVERY = 0.05;
const CONTROLS_KEEPALIVE = 1;
const INTERP_DELAY = 110; // мс: чужие танки рисуем чуть в прошлом, между двумя снимками (начальная)
const INTERP_MIN = 80; // мс: пределы, в которых задержка подстраивается под разброс сети
const INTERP_MAX = 300;
const SAMPLES_KEEP = 10; // снимков на танк: хватает, даже если сеть привезла их пачкой
const SMOOTH_TIME = 0.1; // с: за столько поправка своего танка тает на экране (вместо рывка)
const SNAP_DISTANCE = 160; // свой танк разошёлся с хостом сильнее — переносим сразу
const HISTORY_MS = 3000; // столько помним, где был свой танк, — чтобы сверяться с хостом «в тот же миг»
const CORRECT_MOVING = 0.15; // доля настоящего расхождения, которую убираем за один снимок
const CORRECT_STILL = 0.3;
const CORRECT_FAR = 0.35; // расхождение больше SNAP_DISTANCE
const TELEPORT_DISTANCE = 500;
const STALL_TIME = 2.5; // столько секунд без снимков — «нет связи с хостом»
const ACTOR_BYTES = 19; // + модуль: флаги (щит, рывок, ремонт, запас щита) и перезарядка
const BULLET_BYTES = 11;
const SHELL_EXTRA_BYTES = 5; // мина: точка падения и сколько пролетела
const ACK_BYTES = 6; // друг: номер танка, номер пульта, сколько мс хост по нему едет
// Вид снаряда в снимке: младшие 3 бита — вид, 8 — отскочил, 16 — ракета захватила цель.
const BULLET_KINDS = ["", "pellet", "shell", "rocket", "bouncer", "tracer", "slag", "snow"];
const HOT_KIND = 1;

export const session = {
  role: null, // null | "host" | "guest"
  mode: null // "campaign" | "versus"
};

export function isNetGuest() {
  return session.role === "guest";
}

export function isNetHost() {
  return session.role === "host";
}

const round = Math.round;
const round2 = (value) => Math.round(value * 100) / 100;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// ===================== ХОСТ =====================
const host = {
  loadouts: new Map(), // номер игрока → { hull, weapon }
  events: [],
  sendTimer: 0,
  coldTimer: 0,
  lastCold: "",
  lastRoster: "",
  nextNetId: 1,
  benched: [], // игроки у экрана друга, кому не хватило места (людей больше humanCap)
  benchNotice: []
};

let guestLoadoutListener = () => {};
// Хост: друг прислал снаряжение или привёл/убрал своих у экрана — меню пересчитает места в комнате.
export function onGuestLoadout(listener) {
  guestLoadoutListener = listener;
}

// Сколько своих у экрана привёл друг (или все друзья вместе).
export function guestLocals(playerId) {
  if (playerId !== undefined) return ((host.loadouts.get(playerId) || {}).locals || []).length;
  const room = net.net.room;
  if (!room) return 0;
  return room.players.filter((player) => player.id !== net.net.you).reduce((sum, player) => sum + guestLocals(player.id), 0);
}

function recordHostEvent(event) {
  if (host.events.length < 400) host.events.push(event);
}

export function rememberLoadout(playerId, loadout) {
  host.loadouts.set(playerId, loadout);
  guestLoadoutListener();
}

// Живые друзья для старта боя: всё, что о них знает хост.
export function netHumans(campaign = false) {
  const room = net.net.room;
  if (!room) return [];
  const guests = room.players.filter((player) => player.id !== net.net.you);
  const mains = guests.map((player) => {
    const { locals, ...loadout } = host.loadouts.get(player.id) || {};
    return { id: player.id, name: player.name, team: player.team, ...loadout };
  });
  // Игроки у экрана друга: хост ведёт их танки, пульты приходят от друга (поле l).
  // Людей не больше humanCap: сами друзья — всегда, их игроки у экрана — пока есть места.
  let free = humanCap(campaign) - 1 - couch.players.length - mains.length;
  host.benched = [];
  const extras = [];
  for (const player of guests) {
    const { locals = [] } = host.loadouts.get(player.id) || {};
    locals.forEach((local, index) => {
      const { name, ...loadout } = local;
      const human = { id: player.id, sub: index + 1, name: name || player.name + " " + (index + 2), team: player.team, ...loadout };
      if (free > 0) {
        extras.push(human);
        free -= 1;
      } else {
        host.benched.push(human);
      }
    });
  }
  return [...mains, ...extras];
}

const cleanLoadout = (value) => ({ hull: String(value.hull || ""), weapon: String(value.weapon || ""), module: String(value.module || "") });

export function hostBegin(mode) {
  session.role = "host";
  session.mode = mode;
  host.events = [];
  host.sendTimer = 0;
  host.coldTimer = 0;
  host.lastCold = "";
  host.lastRoster = "";
  host.online = "";
  host.benchNotice = [...host.benched, ...(game.unseated || []).filter((human) => human.sub)];
  setEventRecorder(recordHostEvent);
  setSoundRecorder(recordHostEvent);
}

// Сообщение от гостя: пульт или снаряжение.
export function hostReceive(from, data) {
  if (!data || typeof data !== "object") return;
  if (data.sync) {
    if (session.role !== "host") return;
    // Гостя нет в этом бою (вошёл, когда бой уже шёл) — пусть ждёт следующего в лобби.
    if (!game.actors.some((actor) => actor.remote === from)) {
      net.sendData({ out: 1 }, from);
      return;
    }
    // Гость только что начал бой (или вернулся после перезагрузки) — шлём ему всё заново.
    host.lastRoster = "";
    host.lastCold = "";
    return;
  }
  if (data.hello) {
    const hello = data.hello;
    const locals = Array.isArray(hello.locals) ? hello.locals.slice(0, 3).filter((local) => local && typeof local === "object")
      .map((local) => ({ ...cleanLoadout(local), name: cleanCouchName(local.name) })) : [];
    rememberLoadout(from, { ...cleanLoadout(hello), locals });
    // Гость сменил снаряжение посреди боя (пауза → «Снаряжение») — меняем его танки сразу
    if (session.role === "host" && (game.phase === "running" || game.phase === "paused")) {
      const change = (actor, loadout) => {
        const { module, ...rest } = cleanLoadout(loadout);
        if (actor && applyLoadout(actor, { ...rest, module: moduleLocked(module) ? "" : module })) host.lastRoster = "";
      };
      change(game.actors.find((actor) => actor.remote === from && !actor.remoteSub), hello);
      locals.forEach((local, index) => change(game.actors.find((actor) => actor.remote === from && actor.remoteSub === index + 1), local));
    }
    return;
  }
  // Приказы ботам от гостя и игроков у его экрана: s — номер игрока у экрана (0 — сам гость), o — приказ, p — сменить адресата
  if (Array.isArray(data.order) && session.role === "host" && game.phase === "running") {
    for (const entry of data.order.slice(0, 8)) {
      if (!entry || typeof entry !== "object") continue;
      const sub = Number(entry.s) || 0;
      const actor = game.actors.find((candidate) => candidate.remote === from && (sub ? candidate.remoteSub === sub : !candidate.remoteSub));
      if (!actor) continue;
      if (entry.p) cycleRecipient(actor);
      if (!Number.isFinite(entry.x) || !Number.isFinite(entry.y)) continue;
      if (entry.o === STRIKE_ORDER) callStrike(actor, { x: entry.x, y: entry.y }); // артудар (награда доп. задания)
      else if (ORDER_KINDS.includes(entry.o)) issueOrder(actor, entry.o, { x: entry.x, y: entry.y });
    }
    return;
  }
  if (Array.isArray(data.c) && session.role === "host") {
    const actor = game.actors.find((candidate) => candidate.remote === from && !candidate.remoteSub);
    if (!actor) return;
    applyNetControls(actor, data.c);
    // Пульты игроков у экрана друга
    if (Array.isArray(data.l)) {
      data.l.slice(0, 3).forEach((controls, index) => {
        const local = Array.isArray(controls) && game.actors.find((candidate) => candidate.remote === from && candidate.remoteSub === index + 1);
        if (local) applyNetControls(local, controls);
      });
    }
    // Номер пульта и когда он пришёл: гость по ним найдёт, где был сам, когда хост его применил.
    if (Number.isFinite(data.q)) {
      actor.ackSeq = data.q & 0xffff;
      actor.ackAt = performance.now();
    }
  }
}

function applyNetControls(actor, list) {
  const [moveX, moveY, aimX, aimY, fire, reload, module] = list.map(Number);
  const length = Math.hypot(moveX, moveY) || 1;
  actor.controls.moveX = length > 1 ? moveX / length : moveX || 0;
  actor.controls.moveY = length > 1 ? moveY / length : moveY || 0;
  if (Number.isFinite(aimX) && Number.isFinite(aimY)) {
    actor.controls.aimX = aimX;
    actor.controls.aimY = aimY;
  }
  actor.controls.fire = Boolean(fire);
  if (reload) actor.controls.reload = true;
  if (module) actor.controls.module = true;
  actor.lastControlsAt = game.elapsed;
}

// Друг пропал со связи — его танк стоит; ушёл совсем — его место занимает бот.
export function hostSyncPlayers(room) {
  if (session.role !== "host") return;
  // Кто-то вошёл или вернулся после обрыва — ему нужно всё состояние, а не только изменения.
  const online = room.players.filter((player) => !player.away).map((player) => player.id).join(",");
  if (online !== host.online) {
    host.online = online;
    host.lastRoster = "";
    host.lastCold = "";
  }
  for (const actor of game.actors) {
    if (!actor.remote) continue;
    const player = room.players.find((candidate) => candidate.id === actor.remote);
    if (!player) {
      actor.remote = null;
      actor.remoteSub = 0;
      actor.human = false;
      actor.isBot = true;
      actor.ai = createBrain(game.settings.difficulty || "normal", 1);
      actor.name += TEXT.netplay["hostSyncPlayers.1"];
    } else if (player.away) {
      Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false, reload: false });
    }
  }
}

function assignNetIds() {
  for (const actor of game.actors) if (!actor.netId) actor.netId = host.nextNetId++;
}

function rosterEntry(actor) {
  return [
    actor.netId, actor.name, actor.team, Math.max(0, PALETTE.indexOf(actor.palette)), actor.kind, actor.hullId, actor.weaponId,
    round2(actor.radius), round2(actor.maxHealth), actor.width || 0, actor.height || 0, actor.remote || (actor === game.player || actor.local ? net.net.you : 0),
    round2(actor.scale), actor.moduleId || "", actor.local ? actor.local - 1 : actor.remoteSub || 0, actor.badge || ""
  ];
}

// Координаты в горячем снимке — Uint16 с долями: × POS_SCALE. При 4 — до 16383 ед. (карты финала «Завода» до 15400
// в ширину; при прежних × 8 всё дальше 8191 упиралось в край) с точностью 0,25 ед.
const POS_SCALE = 4;

function encodeHot() {
  const actors = game.actors;
  const bullets = game.bullets.length > 600 ? game.bullets.slice(-600) : game.bullets;
  const shells = bullets.reduce((count, bullet) => count + (bullet.lob ? 1 : 0), 0);
  const acked = actors.filter((actor) => actor.remote && actor.ackAt);
  const buffer = new ArrayBuffer(1 + 4 + 2 + actors.length * ACTOR_BYTES + 2 + bullets.length * BULLET_BYTES + shells * SHELL_EXTRA_BYTES
    + 1 + acked.length * ACK_BYTES);
  const view = new DataView(buffer);
  let at = 0;
  view.setUint8(at, HOT_KIND); at += 1;
  view.setFloat32(at, game.elapsed); at += 4;
  view.setUint16(at, actors.length); at += 2;
  for (const actor of actors) {
    let flags = 0;
    if (actor.alive) flags |= 1;
    if (actor.invulnerable > 0) flags |= 2;
    if (actor.hitFlash > 0) flags |= 4;
    if (actor.buffs && actor.buffs.speed > 0) flags |= 8;
    if (actor.buffs && actor.buffs.damage > 0) flags |= 16;
    if (actor.carrying) flags |= 32;
    if (actor.burnTimer > 0) flags |= 64;
    if (actor.slowTimer > 0) flags |= 128;
    view.setUint16(at, actor.netId); at += 2;
    view.setUint16(at, clamp(round(actor.x * POS_SCALE), 0, 65535)); at += 2;
    view.setUint16(at, clamp(round(actor.y * POS_SCALE), 0, 65535)); at += 2;
    view.setInt16(at, round(Math.atan2(actor.aimY, actor.aimX) * 10000)); at += 2;
    view.setUint16(at, clamp(round(actor.health * 100), 0, 65535)); at += 2;
    view.setUint8(at, flags); at += 1;
    view.setUint8(at, clamp(round((actor.recoil || 0) * 255), 0, 255)); at += 1;
    view.setUint8(at, clamp(actor.ammo || 0, 0, 255)); at += 1;
    // Байт перезарядки: у пулемёта (перезарядки нет) — нагрев стволов 0…1 ×200
    const heats = weaponOf(actor).heat;
    view.setUint8(at, clamp(round(heats ? (actor.heat || 0) * 200 : (actor.reloadTimer || 0) * 20), 0, 255)); at += 1;
    view.setUint8(at, Number.isFinite(actor.respawnTimer) ? clamp(round(actor.respawnTimer * 10), 0, 254) : 255); at += 1;
    // Байт заряда: у рельсы — время заряда, у пулемёта — раскрутка стволов (0…1),
    // у Ракетницы — лазер наведения: 0 — выключен, 1…201 — прогресс захвата
    const spinning = weaponOf(actor).spin;
    const chargeByte = weaponOf(actor).lockOn ? (actor.lockActive ? 1 + round(clamp(actor.lockProgress || 0, 0, 1) * 200) : 0)
      : round((spinning ? actor.spin || 0 : actor.chargeTimer || 0) * 100);
    view.setUint8(at, clamp(chargeByte, 0, 255)); at += 1;
    let moduleFlags = clamp(round((actor.shieldHp || 0) * 10), 0, 31) << 3;
    if (actor.shieldTimer > 0) moduleFlags |= 1;
    if (actor.dashTimer > 0) moduleFlags |= 2;
    if (actor.repairTimer > 0) moduleFlags |= 4;
    view.setUint8(at, moduleFlags); at += 1;
    view.setUint8(at, clamp(round((actor.moduleCooldown || 0) * 10), 0, 255)); at += 1;
    // Новые модули: якорь, форсаж, перегрев, тянет гарпун; старшие 4 бита — высота прыжка (0 — на земле)
    let moduleState = (actor.anchored ? 1 : 0) | (actor.overdriveTimer > 0 ? 2 : 0) | (actor.overheatTimer > 0 ? 4 : 0) | (actor.hookPull ? 8 : 0);
    if (actor.jumpTimer > 0) moduleState |= (1 + clamp(round((actor.jumpLift || 0) * 14), 0, 14)) << 4;
    view.setUint8(at, moduleState); at += 1;
  }
  view.setUint16(at, bullets.length); at += 2;
  for (const bullet of bullets) {
    view.setUint16(at, clamp(round(bullet.x * POS_SCALE), 0, 65535)); at += 2;
    view.setUint16(at, clamp(round(bullet.y * POS_SCALE), 0, 65535)); at += 2;
    view.setInt16(at, clamp(round(bullet.vx), -32767, 32767)); at += 2;
    view.setInt16(at, clamp(round(bullet.vy), -32767, 32767)); at += 2;
    view.setUint8(at, clamp(round(bullet.radius * 10), 0, 255)); at += 1;
    view.setUint8(at, (Math.max(0, PALETTE.indexOf(bullet.palette)) & 127) | (bullet.boosted ? 128 : 0)); at += 1;
    const kind = Math.max(0, BULLET_KINDS.indexOf(bullet.kind || ""));
    view.setUint8(at, kind | (bullet.bounced ? 8 : 0) | (bullet.seekTarget ? 16 : 0) | (bullet.high ? 32 : 0) | (bullet.layer ? 64 : 0)); at += 1; // 32 — верхний ярус (js/heights.js), 64 — под землёй (js/layers.js)
    if (bullet.lob) {
      view.setUint16(at, clamp(round(bullet.targetX * POS_SCALE), 0, 65535)); at += 2;
      view.setUint16(at, clamp(round(bullet.targetY * POS_SCALE), 0, 65535)); at += 2;
      view.setUint8(at, clamp(round(bullet.age / bullet.flight * 255), 0, 255)); at += 1;
    }
  }
  // Хвост: какой пульт каждого друга хост применяет и сколько мс уже по нему едет.
  const now = performance.now();
  view.setUint8(at, acked.length); at += 1;
  for (const actor of acked) {
    view.setUint16(at, actor.netId); at += 2;
    view.setUint16(at, actor.ackSeq); at += 2;
    view.setUint16(at, clamp(round(now - actor.ackAt), 0, 65535)); at += 2;
  }
  return new Uint8Array(buffer);
}

function buildCold() {
  const boss = game.boss && game.boss.alive && game.boss.bossState ? game.boss : null;
  const guardian = game.guardian;
  return {
    flags: game.flags.map((flag) => [
      flag.team, round(flag.x), round(flag.y), flag.state, flag.carrier ? flag.carrier.netId : 0, round(flag.home.x), round(flag.home.y)
    ]),
    points: game.points.map((point) => [
      point.id, point.x, point.y, point.radius, point.owner, round2(point.progress), point.capturingTeam, point.contested ? 1 : 0
    ]),
    pickups: game.pickups.map((pickup) => [round(pickup.x), round(pickup.y), pickup.type, pickup.active ? 1 : 0, pickup.layer || 0,
      pickup.drop ? round2(pickup.expires - game.elapsed) : null]),
    // Урон ×4 (DLC «Защитница Пустошей»): у кого сейчас (флаги танка заняты)
    q4: game.actors.filter((actor) => actor.buffs && actor.buffs.quad > 0).map((actor) => actor.netId),
    zones: game.zones,
    markers: game.markers.map((marker) => ({ x: round(marker.x), y: round(marker.y), color: marker.color, label: marker.label, ...(marker.side ? { side: 1 } : {}), ...(marker.goal ? { goal: 1 } : {}) })),
    side: game.sideItems,
    drones: helpDroneList(),
    gates: game.openGates,
    scores: game.scores,
    time: Number.isFinite(game.timeLeft) ? Math.ceil(game.timeLeft) : null,
    chips: game.modeDef && game.modeDef.hudChips ? game.modeDef.hudChips() : null,
    // Награды доп. заданий: разведданные (все враги на миникарте) и артудар (сколько ждать, null — нет)
    intel: game.mission && game.mission.intel ? 1 : 0,
    // Кто сейчас в подземелье (js/layers.js): netId
    ug: game.actors.filter((actor) => actor.layer === 1).map((actor) => actor.netId),
    // Кто на мосту и кто под ним (js/heights.js): остальное гость видит по месту
    ...(game.map.upper ? {
      hb: game.actors.filter((actor) => actor.alive && !actor.layer && onBridge(actor)).map((actor) => actor.netId),
      hu: game.actors.filter((actor) => actor.alive && !actor.layer && underDeck(actor)).map((actor) => actor.netId)
    } : {}),
    // Невидимки — ассасины команды (js/minibosses.js): netId
    cl: game.actors.filter((actor) => actor.cloaked).map((actor) => actor.netId),
    sk: game.mission ? strikeLeft() : null,
    // Миссия из сцен: номер сцены (гость строит её карту сам) и затухание экрана [доля, цвет]
    sc: game.mission ? game.mission.sceneIndex : null,
    fd: game.fade ? [round2(game.fade.alpha), game.fade.color] : null,
    covers: game.obstacles.filter((obstacle) => obstacle.destructible && !obstacle.breakable).map((obstacle) => [obstacle.id, obstacle.health]),
    // Дома, деревья, ящики (js/breakables.js): br — побитые [[id, прочность]], bx — разрушенные id
    ...breakableSnapshot(),
    boss: boss ? [boss.netId, boss.bossState.mode, round2(boss.bossState.chargeX || 0), round2(boss.bossState.chargeY || 0), boss.domed ? 1 : 0, boss.swarmed ? 1 : 0, boss.bossState.phase || 0] : null,
    storm: round2(game.storm || 0),
    // Боссы сценами (js/boss-common.js): данные сцены как есть; времена в них — по часам хоста
    bf: game.bossFx,
    dawn: round2(game.dawn || 0),
    scroll: game.scrollX == null ? null : round(game.scrollX),
    // Финал «Завода»: стена с измельчителем, провал пола, разделённый экран
    sy: game.scrollY == null ? null : round(game.scrollY),
    gs: game.grinderSpin || 0,
    dr: game.floorDrop ? [round2(game.floorDrop.t), game.floorDrop.holes] : null,
    sp: game.split ? 1 : 0,
    cf: game.cameraFocus ? [round(game.cameraFocus.x), round(game.cameraFocus.y), game.cameraFocus.r || 0, game.cameraFocus.solo ? 1 : 0] : null,
    // Лазеры «Горна» [x, y, r, до удара, луч] и оглушённые машины (netId)
    lz: game.lasers.map((laser) => [round(laser.x), round(laser.y), laser.r, round2(laser.warn), round2(laser.life), laser.steam === "drift" ? 2 : laser.steam ? 1 : 0]),
    sn: game.actors.filter((actor) => actor.stunned).map((actor) => actor.netId),
    // Уровень «Снежки»: замёрзшие танки [netId, сколько ещё мёрзнуть]
    fz: game.actors.filter((actor) => actor.frozen > 0).map((actor) => [actor.netId, round2(actor.frozen)]),
    // Огонь для красоты (горящий дом, UPDATE.md, U2) [x, y, r]
    fi: game.fires.map((fire) => [round(fire.x), round(fire.y), fire.r]),
    // Временные препятствия: раскатанные брёвна (L2) и поезд на переезде (P1) — [id, x, y, w, h, dx, dy, сколько ещё, вид]
    lj: game.obstacles.filter((obstacle) => obstacle.temp).map((jam) => [
      jam.id, round(jam.x), round(jam.y), round(jam.w), round(jam.h), jam.dx || 0, jam.dy || 0,
      Number.isFinite(jam.until) ? round2(jam.until - game.elapsed) : -1, jam.kind
    ]),
    // Поезда (UPDATE.md, P1): [id, x, голова, скорость, вагонов, длина вагона]
    tr: game.trains.map((train) => [train.id, round(train.x), round(train.front), train.speed, train.cars, train.carLength]),
    // DLC «Защитница Пустошей» (js/wastes.js): удары с неба [0 камень | 1 солнце, x, y, сколько уже, откуда x, y]
    qr: game.wastesHits.map((hit) => [hit.kind === "sun" ? 1 : 0, round(hit.x), round(hit.y), round2(game.elapsed - hit.at), round(hit.sx), round(hit.sy)]),
    // Олени («Санный путь», C2): [id, откуда x, y, куда x, y, сколько уже бегут, за сколько, голов]
    // «Ледяное озеро»: трещины и полыньи [вид 0/1, x, y, x2 | r, y2 | netId тонущего, сколько уже], сияние [сколько уже, всего]
    ix: game.iceFx.map((fx) => fx.kind === "hole" ? [1, round(fx.x), round(fx.y), fx.r, fx.sinkId ?? -1, round2(game.elapsed - fx.at)] : [0, round(fx.x), round(fx.y), round(fx.x2), round(fx.y2), round2(game.elapsed - fx.at)]),
    // Лавины «Перевала» (V1): [id козырька, сколько уже] — форму гость берёт из своей карты
    // Оборона: сколько удержали (K1, свет в окнах заводоуправления)
    hp: round2(game.holdProgress || 0),
    // Оазис (O1): [x, y, радиус, ступень, сколько уже]
    oa: game.oasis ? [round(game.oasis.x), round(game.oasis.y), game.oasis.r, game.oasis.stage, round2(game.elapsed - game.oasis.at)] : null,
    // Огни Звонца (S1): [x, y, радиус, гирлянды 0/1, сколько уже]
    tl: game.townLights.map((light) => [round(light.x), round(light.y), light.r, light.garlands ? 1 : 0, round2(game.elapsed - light.at)]),
    af: game.archFalls.map((fall) => [fall.id, round2(game.elapsed - fall.at)]),
    // Остановленные прессы (P1) и гермоворота ядра (P3): сколько уже открываются, null — закрыты
    po: game.pressesOff,
    ha: game.hermeticAt == null ? null : round2(game.elapsed - game.hermeticAt),
    // «Рудник Глубокий»: вагонетки [id, сколько уже катится, сошла 0/1], вышки [x, y, угол, сколько уже], обвал шахты
    ct: game.carts.map((cart) => [cart.id, round2(game.elapsed - cart.at), cart.crashed ? 1 : 0]),
    dk: game.derricks.map((tower) => [round(tower.x), round(tower.y), round2(tower.angle), round2(game.elapsed - tower.at), tower.kind === "mast" ? 1 : tower.kind === "tree" ? 2 : 0]),
    // «Антенны «Полюса»»: погасшие фонари [группа, сколько уже], сколько ещё дроны без связи (null — со связью)
    // «Рудная колонна»: опрокинутые рудовозы [x, y, угол, сколько уже], стрелка [сколько как переведена, сколько как занята]
    // «Проходная»: рубильник [группа, с, до, раньше] по часам завода; ковши [номер, сколько уже]
    bk: game.pressPause ? [game.pressPause.group, round2(game.pressPause.at), round2(game.pressPause.until), round2(game.pressPause.before)] : null,
    lp: game.ladlePours.map((pour) => [pour.index, round2(game.elapsed - pour.at)]),
    ow: game.oreWrecks.map((wreck) => [round(wreck.x), round(wreck.y), round2(wreck.angle), round2(game.elapsed - wreck.at)]),
    rs: game.railSwitch ? [round2(game.elapsed - game.railSwitch.thrownAt), game.railSwitch.usedAt == null ? null : round2(game.elapsed - game.railSwitch.usedAt)] : null,
    bo: game.beaconsOff.map((off) => [off.group, round2(game.elapsed - off.at)]),
    dl: game.dronesLostUntil == null ? null : round2(game.dronesLostUntil - game.elapsed),
    mc: game.mineCollapsedAt == null ? null : round2(game.elapsed - game.mineCollapsedAt),
    // Тревога в крепости (T1): сколько уже, null — тихо
    fa: game.alarmAt == null ? null : round2(game.elapsed - game.alarmAt),
    // Купол «Метели» (L2): сколько уже раскрывается, null — закрыт
    dm: game.domeOpenAt == null ? null : round2(game.elapsed - game.domeOpenAt),
    // Кот в мешке (L4): сколько как мешок подпрыгнул; кот удирает [x, y, куда x, куда y, сколько уже]
    ch: game.catHopAt == null ? null : round2(game.elapsed - game.catHopAt),
    cr: game.catRun ? [game.catRun.x, game.catRun.y, round(game.catRun.tx), round(game.catRun.ty), round2(game.elapsed - game.catRun.at)] : null,
    // Туннели «Наковальни» (§29, js/anvil.js): [стоящие опоры (биты), сколько как начался обвал, сколько как падает
    // форт (null — ещё нет), на сколько обвал, камни [x, y, сколько уже]]
    an: game.anvil ? [game.anvil.mask, game.anvil.collapseAt == null ? null : round2(game.elapsed - game.anvil.collapseAt),
      game.anvil.fallAt == null ? null : round2(game.elapsed - game.anvil.fallAt), game.anvil.total,
      game.anvil.rocks.map((rock) => [round(rock.x), round(rock.y), round2(game.elapsed - rock.at)])] : null,
    // Вертолёт (L3): [винты 0…1, сколько как улетел или null]
    hc: game.map && game.map.helicopter ? [game.heliSpin, game.heliGoneAt == null ? null : round2(game.elapsed - game.heliGoneAt)] : null,
    // «Зимовье»: печь в избе (сколько уже горит, null — холодная), ракеты [x, y, сколько уже, сколько висит, откуда x, y]
    lg: game.lodgeLitAt == null ? null : round2(game.elapsed - game.lodgeLitAt),
    fq: game.flares.map((flare) => [flare.x, flare.y, round2(game.elapsed - flare.at), flare.time, flare.from.x, flare.from.y]),
    // Поваленные деревья «Обоза» (B1): [id, сколько уже, прочность, сколько с попадания]
    fl: game.fellTrees.map((tree) => [tree.id, round2(game.elapsed - tree.at), tree.health, round2(Math.min(9, game.elapsed - tree.hitAt))]),
    // Заряд глушилки на грузовике (W1); null — грузовика с глушилкой нет
    jc: jammerCharge(),
    av: game.avalanches.map((avalanche) => [avalanche.id, round2(game.elapsed - avalanche.at)]),
    au: game.aurora ? [round2(game.elapsed - game.aurora.at), game.aurora.time] : null,
    // Жители Сосновки (B2): [сколько уже, x, y, время, [x, y, …] ремонтники, [x, y, …] машущие]
    vl: game.villagers.map((group) => [round2(game.elapsed - group.at), group.x, group.y, group.time, group.menders.flatMap((door) => [door.x, door.y]), group.wavers.flatMap((door) => [door.x, door.y])]),
    de: game.deer.map((herd) => [herd.id, herd.x0, herd.y0, herd.x1, herd.y1, round2(game.elapsed - herd.at), herd.time, herd.count]),
    // Цех поршней: гравитация [куда, секунд до переворота], когда начали бить поршни, сдвиг стен
    gv: game.gravityDir === -1 || game.gravityWarn > 0 ? [game.gravityDir, round2(game.gravityWarn)] : null,
    pst: game.pistonStarts.length ? game.pistonStarts.map((start) => (start == null ? null : round2(start))) : null,
    cw: game.closingWalls ? round2(game.closingWalls) : 0,
    // Тревога (сирена, красный свет) и выключенная музыка
    al: game.alarm ? 1 : 0,
    mo: game.musicOff === "cut" ? 2 : game.musicOff ? 1 : 0,
    // Управление заблокировано сценой (не только на затухании): свой танк гостя стоит, как у хоста
    lk: game.controlsLocked ? 1 : 0,
    // Крюки на ленте (js/hooks.js): какие линии открыты, кто на каком крюке, броски манипулятора; звуки цеха
    ro: game.railsOpen.length ? game.railsOpen.map((open) => (open ? 1 : 0)) : null,
    rl: game.map && game.map.rails ? riderList() : null,
    fh: game.factoryHum ? 1 : 0,
    // Фаза 3 финала «Завода»: отряд завис, падение в трубе [секунд, уход трубы, зависание], докуда появились полки
    ho: game.hold ? 1 : 0,
    pp: game.pipe ? [round2(game.pipe.t), round2(game.pipe.out), game.pipe.hover ? 1 : 0] : null,
    rv: game.reveal == null ? null : round(game.reveal),
    // «Карманный» мир: платформа раннера [x, скорость, ширина], повороты секций, секции крутятся, распад мира
    rn: game.runner ? [round(game.runner.x), round(game.runner.speed), round(game.runner.w)] : null,
    // Метель в ночном лесу: [сила, куда дует x, y, снос]
    bz: game.blizzard ? [round2(game.blizzard.power), round2(game.blizzard.wx), round2(game.blizzard.wy), game.blizzard.speed] : null,
    // Перевал «Рождества»: сколько проехали и скорость (фон и рельсы едут по ним)
    ps: game.pass ? {
      d: round(game.pass.dist), s: round(game.pass.speed), l: game.pass.lights ? 1 : 0, f: round2(game.pass.lift),
      a: game.pass.aval === null ? null : round(game.pass.aval), g: round2(game.pass.gate), p: game.pass.depot,
      h: game.pass.hook ? 1 : 0, b: game.pass.broken ? 1 : 0, k: [...game.pass.hooked].map((actor) => actor.netId), n: game.pass.lanes
    } : null,
    pz: game.puzzle ? [...game.puzzle] : null,
    gsp: game.gbSpin ? 1 : 0,
    gk: game.gbBreak ? round2(game.gbBreak) : 0,
    tp: teleportState(),
    gt: game.glitchTiles.map((tile) => [round(tile.x), round(tile.y), tile.size, round2(tile.warn), round2(tile.life)]),
    flip: game.map && game.map.flippable ? (game.map.side ? 1 : 0) : null,
    inv: [round2(game.inverted || 0), round2(game.invertWarn || 0)],
    // Стены зданий, которые ещё стоят (взорванные буровые и генераторы гость убирает у себя)
    walls: game.obstacles.filter((obstacle) => obstacle.owner && obstacle.id)
      .map((obstacle) => [obstacle.id, round(obstacle.x), round(obstacle.y), round(obstacle.w), round(obstacle.h), obstacle.owner.team]),
    guardian: guardian ? [round(guardian.x), round(guardian.y), guardian.alive ? 1 : 0, round2(guardian.health),
      guardian.radius, round2(guardian.aimX), round2(guardian.aimY), guardian.hitFlash > 0 ? 1 : 0] : null,
    diamond: game.diamond ? [round(game.diamond.x), round(game.diamond.y), game.diamond.radius] : null,
    companion: game.companion ? [round(game.companion.x), round(game.companion.y), round2(game.companion.aimX), round2(game.companion.aimY)] : null,
    kd: game.actors.filter((actor) => actor.kind === "tank").map((actor) => [actor.netId, actor.kills, actor.deaths]),
    mines: game.mines.map((mine) => [round(mine.x), round(mine.y), mine.team, Math.max(0, PALETTE.indexOf(mine.palette)), mine.arm > 0 ? 1 : 0, ...(mine.high ? [1] : [])]),
    gadgets: gadgetList(),
    rams: ramList()
  };
}

// Вызывается каждый кадр после шага симуляции.
export function hostTick(dt) {
  if (session.role !== "host") return;
  // Перезарядка — разовая кнопка: хост её уже применил.
  for (const actor of game.actors) {
    if (!actor.remote) continue;
    actor.controls.reload = false;
    actor.controls.module = false;
  }
  host.sendTimer += dt;
  host.coldTimer += dt;
  if (host.sendTimer < SEND_EVERY) return;
  host.sendTimer = 0;
  assignNetIds();
  // Кому из игроков у экрана друга не хватило места — скажем другу (номера танков уже есть)
  for (const human of host.benchNotice.splice(0)) {
    const friend = game.actors.find((actor) => actor.remote === human.id && !actor.remoteSub);
    if (friend) announce(TEXT.netplay["hostTick.1"](human.name, humanCap(Boolean(game.mission))), friend);
  }

  const message = {};
  const roster = JSON.stringify(game.actors.map(rosterEntry));
  if (roster !== host.lastRoster) {
    host.lastRoster = roster;
    message.r = JSON.parse(roster);
  }
  if (host.coldTimer >= COLD_EVERY || message.r) {
    const cold = JSON.stringify(buildCold());
    if (cold !== host.lastCold) {
      host.lastCold = cold;
      host.coldTimer = 0;
      message.s = JSON.parse(cold);
    }
  }
  if (host.events.length) {
    message.e = host.events;
    host.events = [];
  }
  if (message.r || message.s || message.e) net.sendData(message);
  if (game.phase === "running") net.sendBinary(encodeHot());
}

// ===================== ГОСТЬ =====================
const guest = {
  byId: new Map(),
  myId: 0, // номер игрока в комнате
  lastHotAt: 0,
  hotTime: 0,
  controlsTimer: 0,
  lastControls: "",
  seq: 0, // номер последнего отправленного пульта
  sentAt: new Map(), // номер пульта → когда отправлен
  history: [], // где был свой танк: { t, x, y }
  ownHost: null, // позиция своего танка в последнем снимке хоста
  // Поправка своего танка: в игре он переносится сразу, а на экране (и камера) — плавно.
  // smoothX/Y — сколько ещё «не доехала» картинка; тает за SMOOTH_TIME.
  smoothX: 0,
  smoothY: 0,
  // Часы хоста: снимки ставим на шкалу хоста, а не по времени прихода — сеть привозит их неровно.
  // clockOffset — мс между нашими часами и часами хоста (по самым быстрым снимкам).
  clockOffset: null,
  lateness: 0, // мс: насколько снимки опаздывают против самых быстрых (разброс сети), медленно забываем
  delay: INTERP_DELAY, // мс: на сколько в прошлом рисуем чужие танки — чтобы между снимками всегда было что вести
  stalled: false,
  cold: null
};

export function guestBegin(mode) {
  session.role = "guest";
  session.mode = mode;
  setEventRecorder(null);
  setSoundRecorder(null);
  guest.byId = new Map();
  guest.myId = net.net.you;
  guest.lastHotAt = performance.now();
  guest.controlsTimer = 0;
  guest.lastControls = "";
  guest.sentAt = new Map();
  guest.localHeld = new Map();
  guest.history = [];
  guest.ownHost = null;
  guest.smoothX = 0;
  guest.smoothY = 0;
  guest.clockOffset = null;
  guest.lateness = 0;
  guest.delay = INTERP_DELAY;
  guest.stalled = false;
  guest.cold = null;
  // Карта и препятствия уже построены так же, как у хоста; танки придут из снимков.
  // Пока состав не пришёл, камера смотрит на старт — иначе экран чёрный (render.draw без танка не рисует).
  const start = game.player || { x: game.map ? game.map.width / 2 : 0, y: game.map ? game.map.height / 2 : 0 };
  game.spectate = { x: start.x, y: start.y };
  game.actors = [];
  game.player = null;
  game.locals = [];
  game.bullets = [];
  game.gadgets = [];
  game.boss = null;
  game.guardian = null;
  game.diamond = null;
  game.companion = null;
  // Строка миссии — с хоста. modeDef кампании свой на каждую миссию, общий объект режима не трогаем.
  // Строки табло с owner (снежки) — свою подсвечиваем сами: у хоста подсвечена его
  if (game.modeDef && game.modeDef.hudChips) game.modeDef.hudChips = () => ((guest.cold && guest.cold.chips) || [])
    .map((chip) => (chip.owner != null ? { ...chip, mine: ownNetIds().includes(chip.owner), color: ownNetIds().includes(chip.owner) ? "#ffd15f" : "#8fd0ff" } : chip));
  game.phase = "running";
  setStatus(TEXT.netplay["guestBegin.1"]);
  net.sendData({ sync: 1 });
}

export function stopSession() {
  session.role = null;
  session.mode = null;
  setEventRecorder(null);
  setSoundRecorder(null);
  host.events = [];
}

function guestActor(entry) {
  const [netId, name, team, paletteIndex, kind, hullId, weaponId, radius, maxHealth, width, height, owner, scale, moduleId, sub, badge] = entry;
  let actor = guest.byId.get(netId);
  if (!actor) {
    actor = createActor({ id: "n" + netId, name, isBot: false, team, paletteIndex, hullId, weaponId, difficulty: "normal", botIndex: 0 });
    actor.netId = netId;
    actor.samples = [];
    actor.health = maxHealth;
    actor.renderHealth = maxHealth;
    guest.byId.set(netId, actor);
  }
  // Корпус сменили посреди боя — своему танку (предсказание езды) нужна и новая скорость
  if (kind === "tank" && HULLS[hullId] && actor.hullId !== hullId) actor.baseSpeed = HULLS[hullId].speed;
  Object.assign(actor, {
    name, team, kind, hullId, weaponId, moduleId: moduleId || null, radius, scale, maxHealth, width, height, owner,
    palette: PALETTE[paletteIndex % PALETTE.length], sub: sub || 0, badge: badge || ""
  });
  // Свой игрок у экрана: номер (2…4) и его геймпад.
  if (owner === guest.myId && sub) {
    actor.local = sub + 1;
    const player = couch.players[sub - 1];
    actor.padIndex = player ? player.pad : null;
  } else {
    actor.local = 0;
  }
  return actor;
}

function applyRoster(roster) {
  const seen = new Set();
  for (const entry of roster) {
    const actor = guestActor(entry);
    seen.add(actor.netId);
    if (actor.owner === guest.myId && actor.kind === "tank" && !actor.sub) game.player = actor;
  }
  game.locals = [...guest.byId.values()].filter((actor) => actor.local && actor.kind === "tank");
  for (const id of [...guest.byId.keys()]) if (!seen.has(id)) guest.byId.delete(id);
  game.actors = roster.map((entry) => guest.byId.get(entry[0]));
  if (game.modeDef && !game.modeDef.teamBased) {
    // Команда из одного танка зовётся по нему; «Флаги на четверых» по 2–3 танка — по цвету, как у хоста
    for (const team of game.teams) {
      const members = game.actors.filter((actor) => actor.team === team.index && actor.kind === "tank");
      team.name = members.length > 1 ? TEAM_NAMES[team.index] : members.length ? members[0].name : team.name;
    }
  }
  renderScoreboard();
}

function decodeHot(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  if (view.getUint8(at) !== HOT_KIND) return;
  at += 1;
  const hostTime = view.getFloat32(at); at += 4;
  const now = performance.now();
  guest.lastHotAt = now;
  guest.hotTime = hostTime;
  // Часы хоста (по ним идут прессы завода): большой разрыв — сразу, мелкий — плавно, без рывков.
  const clockGap = game.netClock == null ? Infinity : hostTime - game.netClock;
  game.netClock = Math.abs(clockGap) > 0.5 ? hostTime : game.netClock + clockGap * 0.1;
  // Шкала для плавного движения чужих танков: время снимка у хоста. Смещение часов берём по самому
  // быстрому снимку (у него задержка сети меньше всех) и медленно отпускаем вверх — если хост стал
  // отставать (его кадры тормозят) или сеть стала медленнее.
  const hostMs = hostTime * 1000;
  const offset = now - hostMs;
  if (guest.clockOffset === null || Math.abs(offset - guest.clockOffset) > 1000) {
    // Начало боя, новая миссия у хоста (его часы пошли с нуля) или долгий обрыв — шкала заново
    guest.clockOffset = offset;
    for (const actor of guest.byId.values()) actor.samples = [];
  } else if (offset < guest.clockOffset) guest.clockOffset = offset;
  else guest.clockOffset += (offset - guest.clockOffset) * 0.01;
  // Разброс сети: самое большое недавнее опоздание; забывается примерно за 10 с
  guest.lateness = Math.max(offset - guest.clockOffset, guest.lateness * 0.995);
  const count = view.getUint16(at); at += 2;
  guest.ownHost = null;
  for (let index = 0; index < count; index += 1) {
    const netId = view.getUint16(at); at += 2;
    const x = view.getUint16(at) / POS_SCALE; at += 2;
    const y = view.getUint16(at) / POS_SCALE; at += 2;
    const aim = view.getInt16(at) / 10000; at += 2;
    const health = view.getUint16(at) / 100; at += 2;
    const flags = view.getUint8(at); at += 1;
    const recoil = view.getUint8(at) / 255; at += 1;
    const ammo = view.getUint8(at); at += 1;
    const reloadByte = view.getUint8(at); at += 1;
    const respawnByte = view.getUint8(at); at += 1;
    const charge = view.getUint8(at) / 100; at += 1;
    const moduleFlags = view.getUint8(at); at += 1;
    const moduleCooldown = view.getUint8(at) / 10; at += 1;
    const moduleState = view.getUint8(at); at += 1;
    const actor = guest.byId.get(netId);
    if (!actor) continue;
    const heats = Boolean(weaponOf(actor).heat);
    const reload = heats ? 0 : reloadByte / 20;
    const mine = actor === game.player;
    const alive = Boolean(flags & 1);
    if (mine) personalFeedback(actor, health, alive, reload);
    if (!alive || !actor.alive) actor.samples = [];
    actor.samples.push({ t: hostMs, x, y, aim });
    if (actor.samples.length > SAMPLES_KEEP) actor.samples.shift();
    if (mine && alive) {
      // Свой танк едет по предсказанию; сверим его с хостом, когда прочтём хвост снимка.
      if (!actor.alive) {
        actor.x = x;
        actor.y = y;
        actor.renderX = x;
        actor.renderY = y;
        guest.history = [];
        clearSmoothing();
      } else if (moduleState & 8) {
        // Гарпун тянет — ведёт хост, предсказывать нечего
        actor.x = x;
        actor.y = y;
        guest.history = [];
        clearSmoothing();
      } else {
        guest.ownHost = { x, y };
      }
    } else if (!mine && (!actor.alive || actor.samples.length === 1)) {
      actor.x = x;
      actor.y = y;
      actor.renderX = x;
      actor.renderY = y;
    }
    if (!mine) {
      actor.aimX = Math.cos(aim);
      actor.aimY = Math.sin(aim);
    }
    actor.health = health;
    actor.alive = alive;
    actor.invulnerable = flags & 2 ? 0.5 : 0;
    if (flags & 4) actor.hitFlash = 0.12;
    actor.buffs.speed = flags & 8 ? 1 : 0;
    actor.buffs.damage = flags & 16 ? 1 : 0;
    actor.burnTimer = flags & 64 ? 1 : 0;
    actor.slowTimer = flags & 128 ? 0.5 : 0;
    actor.slowAmount = WEAPONS.tesla.slow;
    actor.recoil = Math.max(actor.recoil || 0, recoil);
    actor.ammo = ammo;
    actor.reloadTimer = reload;
    if (heats) actor.heat = reloadByte / 200;
    actor.respawnTimer = respawnByte === 255 ? Infinity : respawnByte / 10;
    if (weaponOf(actor).spin) {
      actor.spin = charge;
      actor.chargeTimer = 0;
    } else if (weaponOf(actor).lockOn) {
      const lockByte = Math.round(charge * 100);
      actor.lockActive = lockByte > 0;
      actor.lockProgress = lockByte > 0 ? (lockByte - 1) / 200 : 0;
      actor.chargeTimer = 0;
    } else {
      actor.chargeTimer = charge;
    }
    actor.shieldTimer = moduleFlags & 1 ? 1 : 0;
    actor.shieldHp = (moduleFlags >> 3) / 10;
    actor.repairTimer = moduleFlags & 4 ? 1 : 0;
    if (!mine) {
      // Рывок чужого танка: направление — по последним снимкам
      actor.dashTimer = moduleFlags & 2 ? 0.1 : 0;
      const samples = actor.samples;
      if (actor.dashTimer && samples.length > 1) {
        const a = samples[samples.length - 2];
        const b = samples[samples.length - 1];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        actor.dashX = (b.x - a.x) / length;
        actor.dashY = (b.y - a.y) / length;
      }
    }
    // Своя перезарядка модуля: хост знает точно; пока он не узнал о нажатии, держим свою.
    const pressedLately = mine && actor.localModuleAt > performance.now() - 400;
    if (!pressedLately) {
      actor.moduleCooldown = moduleCooldown;
      actor.anchored = Boolean(moduleState & 1);
    }
    actor.overdriveTimer = moduleState & 2 ? 1 : 0;
    actor.overheatTimer = moduleState & 4 ? 1 : 0;
    actor.hookPull = Boolean(moduleState & 8);
    // Свой прыжок гость ведёт сам (предсказание), чужой — по снимку
    if (!(mine && actor.localJumpUntil > performance.now())) {
      const jump = moduleState >> 4;
      actor.jumpTimer = jump ? 0.1 : 0;
      actor.jumpLift = jump ? (jump - 1) / 14 : 0;
    }
  }
  const bulletCount = view.getUint16(at); at += 2;
  const bullets = [];
  for (let index = 0; index < bulletCount; index += 1) {
    const x = view.getUint16(at) / POS_SCALE; at += 2;
    const y = view.getUint16(at) / POS_SCALE; at += 2;
    const vx = view.getInt16(at); at += 2;
    const vy = view.getInt16(at); at += 2;
    const radius = view.getUint8(at) / 10; at += 1;
    const tag = view.getUint8(at); at += 1;
    const palette = PALETTE[(tag & 127) % PALETTE.length];
    const kindByte = view.getUint8(at); at += 1;
    const bullet = { x, y, vx, vy, radius, palette, boosted: Boolean(tag & 128), kind: BULLET_KINDS[kindByte & 7] || undefined };
    if (kindByte & 8) bullet.bounced = true;
    if (kindByte & 16) bullet.seekTarget = true;
    if (kindByte & 32) bullet.high = true;
    if (kindByte & 64) bullet.layer = 1;
    if (bullet.kind === "shell") {
      bullet.lob = true;
      bullet.targetX = view.getUint16(at) / POS_SCALE; at += 2;
      bullet.targetY = view.getUint16(at) / POS_SCALE; at += 2;
      bullet.flight = 1;
      bullet.age = view.getUint8(at) / 255; at += 1;
      bullet.splash = WEAPONS.mortar.splash;
    }
    bullets.push(bullet);
  }
  game.bullets = bullets;
  let ack = null;
  if (at < view.byteLength) {
    const ackCount = view.getUint8(at); at += 1;
    for (let index = 0; index < ackCount; index += 1) {
      const netId = view.getUint16(at); at += 2;
      const seq = view.getUint16(at); at += 2;
      const age = view.getUint16(at); at += 2;
      if (game.player && netId === game.player.netId) ack = { seq, age };
    }
  }
  if (guest.ownHost) reconcileOwn(guest.ownHost, ack, now);
  if (guest.stalled) {
    guest.stalled = false;
    setStatus(DEFAULT_STATUS);
  }
}

// Личные звуки и тряска своего танка — хост их не шлёт.
function personalFeedback(actor, health, alive, reload) {
  if (actor.alive && alive && health < actor.health - 0.01) {
    playSound("hurt");
    shakeScreen(5);
    rumble(0.4);
  }
  if (actor.alive && !alive) {
    shakeScreen(12);
    rumble(1, 300);
  }
  if (!actor.alive && alive && actor.samples.length) playSound("respawn");
  if (actor.reloadTimer === 0 && reload > 0) playSound("reload");
  if (actor.reloadTimer > 0 && reload === 0 && alive) playSound("reloaded");
}

function applyCold(cold) {
  // Хост перешёл на другую сцену миссии — строим её карту и начинаем приём заново (хост пришлёт всё)
  if (game.mission && cold.sc != null && cold.sc !== game.mission.sceneIndex) {
    enterSceneGuest(cold.sc);
    guestBegin(session.mode);
  }
  game.fade = cold.fd ? { alpha: cold.fd[0], color: cold.fd[1] } : null;
  game.controlsLocked = Boolean(cold.fd) || Boolean(cold.lk);
  guest.cold = cold;
  const byId = guest.byId;
  game.flags = cold.flags.map(([team, x, y, state, carrier, homeX, homeY]) => ({
    team, x, y, state, carrier: byId.get(carrier) || null, home: { x: homeX, y: homeY }
  }));
  for (const actor of game.actors) actor.carrying = null;
  for (const flag of game.flags) if (flag.carrier) flag.carrier.carrying = flag;
  game.points = cold.points.map(([id, x, y, radius, owner, progress, capturingTeam, contested]) => ({
    id, x, y, radius, owner, progress, capturingTeam, contested: Boolean(contested)
  }));
  game.pickups = cold.pickups.map(([x, y, type, active, layer, left]) => ({
    x, y, type, active: Boolean(active), radius: 18, layer: layer || 0, ...(left != null ? { drop: true, expires: game.elapsed + left } : {})
  }));
  const quads = new Set(cold.q4 || []);
  for (const actor of game.actors) if (actor.buffs) actor.buffs.quad = quads.has(actor.netId) ? 1 : 0;
  game.zones = cold.zones || [];
  game.markers = cold.markers || [];
  game.sideItems = cold.side || [];
  applyHelpDroneList(cold.drones, guest.byId);
  for (const id of cold.gates || []) removeGate(id);
  game.storm = cold.storm || 0;
  game.bossFx = cold.bf || null;
  syncBossWalls();
  // Кто в подземелье: рисуем только свой слой (js/layers.js)
  const underground = new Set(cold.ug || []);
  for (const actor of game.actors) actor.layer = underground.has(actor.netId) ? 1 : 0;
  if (game.map && game.map.upper) applyTiers(cold);
  const cloaked = new Set(cold.cl || []);
  for (const actor of game.actors) actor.cloaked = cloaked.has(actor.netId);
  if (game.mission) {
    game.mission.intel = Boolean(cold.intel);
    game.mission.strike = cold.sk == null ? null : { readyAt: game.mission.time + cold.sk };
  }
  game.dawn = cold.dawn || 0;
  game.scrollX = cold.scroll ?? null;
  game.scrollY = cold.sy ?? null;
  game.grinderSpin = cold.gs || 0;
  game.floorDrop = cold.dr ? { t: cold.dr[0], holes: cold.dr[1] } : null;
  game.split = Boolean(cold.sp);
  game.cameraFocus = cold.cf ? { x: cold.cf[0], y: cold.cf[1], r: cold.cf[2], solo: Boolean(cold.cf[3]) } : null;
  // steam — пар котла «Рождества» (1) или шевелящийся сугроб в ночном лесу (2, "drift")
  game.lasers = (cold.lz || []).map(([x, y, r, warn, life, steam]) => ({ x, y, r, warn, life, steam: steam === 2 ? "drift" : Boolean(steam) }));
  const stunned = new Set(cold.sn || []);
  for (const actor of game.actors) actor.stunned = stunned.has(actor.netId);
  game.fires = (cold.fi || []).map(([x, y, r]) => ({ x, y, r, until: Infinity }));
  applyLogJams(cold.lj || []);
  game.trains = (cold.tr || []).map(([id, x, front, speed, cars, carLength]) => ({ id, x, front, speed, cars, carLength, at: game.elapsed }));
  game.wastesHits = (cold.qr || []).map(([sun, x, y, ago, sx, sy]) => ({ kind: sun ? "sun" : "rock", x, y, at: game.elapsed - ago, sx, sy, hit: true }));
  game.iceFx = (cold.ix || []).map(([kind, x, y, a, b, ago]) => kind === 1
    ? { kind: "hole", x, y, r: a, sinkId: b < 0 ? null : b, at: game.elapsed - ago }
    : { kind: "crack", x, y, x2: a, y2: b, at: game.elapsed - ago });
  game.holdProgress = cold.hp || 0;
  if (cold.oa) {
    const [x, y, r, stage, ago] = cold.oa;
    if (!game.oasis || game.oasis.stage !== stage) game.oasis = { x, y, r, stage, at: game.elapsed - ago, from: game.oasis ? game.oasis.r : 0 };
  } else game.oasis = null;
  game.townLights = (cold.tl || []).map(([x, y, r, garlands, ago]) => ({ x, y, r, garlands: Boolean(garlands), at: game.elapsed - ago }));
  game.archFalls = (cold.af || []).map(([id, ago]) => game.archFalls.find((fall) => fall.id === id) || { id, at: game.elapsed - ago });
  game.carts = (cold.ct || []).map(([id, ago, crashed]) => {
    const cart = game.carts.find((known) => known.id === id) || { id, at: game.elapsed - ago };
    cart.crashed = Boolean(crashed);
    return cart;
  });
  game.derricks = (cold.dk || []).map(([x, y, angle, ago, mast]) => game.derricks.find((tower) => tower.x === x && tower.y === y) || { x, y, angle, at: game.elapsed - ago, kind: mast === 2 ? "tree" : mast ? "mast" : "drill" });
  game.pressPause = cold.bk ? { group: cold.bk[0], at: cold.bk[1], until: cold.bk[2], before: cold.bk[3] } : null;
  game.ladlePours = (cold.lp || []).map(([index, ago]) => game.ladlePours.find((pour) => pour.index === index) || { index, at: game.elapsed - ago });
  game.oreWrecks = (cold.ow || []).map(([x, y, angle, ago]) => game.oreWrecks.find((wreck) => wreck.x === x && wreck.y === y) || { x, y, angle, at: game.elapsed - ago });
  if (!cold.rs) game.railSwitch = null;
  else {
    const [thrown, used] = cold.rs;
    if (!game.railSwitch) game.railSwitch = { thrownAt: game.elapsed - thrown, usedAt: null };
    if (used != null && game.railSwitch.usedAt == null) game.railSwitch.usedAt = game.elapsed - used;
  }
  game.beaconsOff = (cold.bo || []).map(([group, ago]) => game.beaconsOff.find((off) => off.group === group) || { group, at: game.elapsed - ago });
  game.dronesLostUntil = cold.dl == null ? null : game.elapsed + cold.dl;
  if (cold.mc == null) game.mineCollapsedAt = null;
  else if (game.mineCollapsedAt == null) game.mineCollapsedAt = game.elapsed - cold.mc;
  if (cold.lg == null) game.lodgeLitAt = null;
  else if (game.lodgeLitAt == null) game.lodgeLitAt = game.elapsed - cold.lg;
  game.flares = (cold.fq || []).map(([x, y, ago, time, fromX, fromY]) =>
    game.flares.find((flare) => flare.x === x && flare.y === y && flare.time === time) || { x, y, at: game.elapsed - ago, time, from: { x: fromX, y: fromY } });
  // Новый прыжок мешка — разница больше кадра снимка
  if (cold.ch == null) game.catHopAt = null;
  else if (game.catHopAt == null || Math.abs(game.elapsed - cold.ch - game.catHopAt) > 0.3) game.catHopAt = game.elapsed - cold.ch;
  if (!cold.cr) game.catRun = null;
  else if (!game.catRun) game.catRun = { x: cold.cr[0], y: cold.cr[1], tx: cold.cr[2], ty: cold.cr[3], at: game.elapsed - cold.cr[4] };
  if (cold.hc) {
    game.heliSpin = cold.hc[0];
    if (cold.hc[1] == null) game.heliGoneAt = null;
    else if (game.heliGoneAt == null) game.heliGoneAt = game.elapsed - cold.hc[1];
  }
  if (!cold.an) game.anvil = null;
  else {
    const [mask, collapseAgo, fallAgo, total, rocks] = cold.an;
    const anvil = game.anvil || (game.anvil = { mask: -1, collapseAt: null, fallAt: null, total, rocks: [] });
    if (anvil.mask !== mask) {
      anvil.mask = mask;
      setPillarWalls(mask);
    }
    if (collapseAgo == null) anvil.collapseAt = null;
    else if (anvil.collapseAt == null) anvil.collapseAt = game.elapsed - collapseAgo;
    if (fallAgo == null) anvil.fallAt = null;
    else if (anvil.fallAt == null) anvil.fallAt = game.elapsed - fallAgo;
    anvil.total = total;
    anvil.rocks = rocks.map(([x, y, ago]) => ({ x, y, at: game.elapsed - ago }));
  }
  if (cold.dm == null) game.domeOpenAt = null;
  else if (game.domeOpenAt == null) game.domeOpenAt = game.elapsed - cold.dm;
  if (cold.fa == null) game.alarmAt = null;
  else if (game.alarmAt == null) game.alarmAt = game.elapsed - cold.fa;
  game.pressesOff = cold.po || [];
  if (cold.ha == null) game.hermeticAt = null;
  else if (game.hermeticAt == null) game.hermeticAt = game.elapsed - cold.ha;
  game.fellTrees = (cold.fl || []).map(([id, ago, health, hit]) => {
    const tree = game.fellTrees.find((known) => known.id === id) || { id, at: game.elapsed - ago, landed: true };
    tree.health = health;
    tree.hitAt = game.elapsed - hit;
    return tree;
  });
  const jamTruck = game.actors.find((actor) => actor.kind === "truck");
  if (jamTruck) jamTruck.jamCharge = cold.jc ?? undefined;
  game.avalanches = (cold.av || []).map(([id, ago]) => {
    const known = game.avalanches.find((avalanche) => avalanche.id === id);
    if (known) return known;
    const cover = game.map.covers[Number(String(id).replace("cover-", ""))];
    return cover && cover.avalanche ? { id, at: game.elapsed - ago, ...cover.avalanche } : null;
  }).filter(Boolean);
  game.aurora = cold.au ? { at: game.elapsed - cold.au[0], time: cold.au[1] } : null;
  const pairs = (flat) => flat.reduce((list, value, index) => (index % 2 ? list[list.length - 1].y = value : list.push({ x: value, y: 0 }), list), []);
  game.villagers = (cold.vl || []).map(([ago, x, y, time, menders, wavers]) => ({ at: game.elapsed - ago, x, y, time, menders: pairs(menders), wavers: pairs(wavers) }));
  game.deer = (cold.de || []).map(([id, x0, y0, x1, y1, ago, time, count]) => ({ id, x0, y0, x1, y1, at: game.elapsed - ago, time, count }));
  const frozen = new Map(cold.fz || []);
  for (const actor of game.actors) actor.frozen = frozen.get(actor.netId) || 0;
  [game.gravityDir, game.gravityWarn] = cold.gv || [1, 0];
  if (cold.pst) game.pistonStarts = cold.pst;
  game.closingWalls = cold.cw || 0;
  game.alarm = Boolean(cold.al);
  game.musicOff = cold.mo === 2 ? "cut" : Boolean(cold.mo);
  game.railsOpen = (cold.ro || []).map(Boolean);
  if (game.map && game.map.rails) applyRiders(cold.rl);
  game.factoryHum = Boolean(cold.fh);
  game.hold = Boolean(cold.ho);
  game.pipe = cold.pp ? { t: cold.pp[0], out: cold.pp[1], hover: Boolean(cold.pp[2]) } : null;
  game.reveal = cold.rv ?? null;
  game.runner = cold.rn ? { x: cold.rn[0], speed: cold.rn[1], w: cold.rn[2] } : null;
  game.blizzard = cold.bz ? { power: cold.bz[0], wx: cold.bz[1], wy: cold.bz[2], speed: cold.bz[3] } : null;
  // Перевал: между снимками фон едет сам (guestPassTick), снимок только поправляет — без рывков
  if (!cold.ps) game.pass = null;
  else {
    const ps = cold.ps;
    if (!game.pass || Math.abs(game.pass.dist - ps.d) > 400) game.pass = { dist: ps.d, fix: 0 };
    else game.pass.fix = ps.d - game.pass.dist;
    Object.assign(game.pass, {
      speed: ps.s, lights: Boolean(ps.l), lift: ps.f, aval: ps.a, gate: ps.g, depot: ps.p, hook: Boolean(ps.h), broken: Boolean(ps.b), lanes: ps.n || 1,
      hooked: new Set((ps.k || []).map((id) => guest.byId.get(id)).filter(Boolean))
    });
  }
  game.puzzle = cold.pz || null;
  game.gbSpin = Boolean(cold.gsp);
  game.gbBreak = cold.gk || 0;
  applyTeleportState(game.map, cold.tp);
  game.glitchTiles = (cold.gt || []).map(([x, y, size, warn, life]) => ({ x, y, size, warn, life }));
  if (cold.flip != null && game.map) game.map.side = Boolean(cold.flip);
  [game.inverted, game.invertWarn] = cold.inv || [0, 0];
  if (Array.isArray(cold.walls)) {
    // Стены зданий как у хоста: форт и генераторы появляются посреди боя, взорванные — исчезают.
    const standing = new Map(cold.walls.map((wall) => [wall[0], wall]));
    const before = game.obstacles.length;
    game.obstacles = game.obstacles.filter((obstacle) => !obstacle.owner || !obstacle.id || standing.has(obstacle.id));
    let changed = game.obstacles.length !== before;
    const have = new Set(game.obstacles.map((obstacle) => obstacle.id));
    for (const [id, x, y, w, h, team] of standing.values()) {
      if (have.has(id)) continue;
      game.obstacles.push({ id, x, y, w, h, kind: "structure", owner: { team, alive: true } });
      changed = true;
    }
    if (changed) game.obstacleVersion += 1;
  }
  game.mines = (cold.mines || []).map(([x, y, team, palette, arming, high]) => ({ x, y, team, palette: PALETTE[palette] || PALETTE[0], arm: arming ? 1 : 0, high: Boolean(high) }));
  applyGadgetList(cold.gadgets, byId);
  applyRamList(cold.rams, byId);
  if (Array.isArray(cold.scores)) game.scores = cold.scores;
  game.timeLeft = cold.time === null || cold.time === undefined ? Infinity : cold.time;
  // Ящики: здоровье и разбитые
  const covers = new Map(cold.covers);
  const before = game.obstacles.length;
  game.obstacles = game.obstacles.filter((obstacle) => !obstacle.destructible || obstacle.breakable || covers.has(obstacle.id));
  for (const obstacle of game.obstacles) if (obstacle.destructible && !obstacle.breakable) obstacle.health = covers.get(obstacle.id);
  if (game.obstacles.length !== before) game.obstacleVersion += 1;
  if (applyBreakables(cold.br, cold.bx)) game.obstacleVersion += 1;
  game.boss = null;
  if (cold.boss) {
    const boss = byId.get(cold.boss[0]);
    if (boss) {
      boss.bossState = { mode: cold.boss[1], chargeX: cold.boss[2], chargeY: cold.boss[3] };
      boss.domed = Boolean(cold.boss[4]);
      boss.swarmed = Boolean(cold.boss[5]);
      boss.bossState.phase = cold.boss[6] || 0;
      game.boss = boss;
    }
  }
  game.guardian = cold.guardian ? {
    x: cold.guardian[0], y: cold.guardian[1], alive: Boolean(cold.guardian[2]), health: cold.guardian[3],
    radius: cold.guardian[4], aimX: cold.guardian[5], aimY: cold.guardian[6], hitFlash: cold.guardian[7] ? 0.1 : 0
  } : null;
  game.diamond = cold.diamond ? { x: cold.diamond[0], y: cold.diamond[1], radius: cold.diamond[2] } : null;
  game.companion = cold.companion
    ? { x: cold.companion[0], y: cold.companion[1], aimX: cold.companion[2], aimY: cold.companion[3] }
    : null;
  for (const [netId, kills, deaths] of cold.kd || []) {
    const actor = byId.get(netId);
    if (actor) {
      actor.kills = kills;
      actor.deaths = deaths;
    }
  }
}

function applyEvent(event) {
  const kind = event[0];
  if (kind === "snd") {
    playSound(event[1], event.length > 2 ? { x: event[2], y: event[3] } : undefined);
  } else if (kind === "say") {
    const target = event[2];
    if (!target || (game.player && target === game.player.netId)) announce(event[1], undefined, Boolean(event[3]));
    else {
      const local = game.locals.find((actor) => actor.netId === target);
      if (local) announce(local.name + ": " + event[1]);
    }
  } else if (kind === "hurt") {
    hurtFromHost(event[1], event[2]);
  } else if (kind === "beam") {
    const [, startX, startY, endX, endY, palette] = event;
    game.beams.push({ startX, startY, endX, endY, life: 0.18, maxLife: 0.18, palette: PALETTE[palette] || PALETTE[0] });
  } else if (kind === "treeLit") {
    // Ёлка зажглась на победе (campaign.js, runWaveFx → lightTree)
    game.treeLitAt = game.elapsed;
  } else if (kind === "sceneTalk") {
    // Разговор между сценами (campaign.js, switchScene): окно закроется, когда хост построит следующую сцену
    playCutscene(event[1], null, event[2] || "sad");
  } else if (kind === "missionResult") {
    game.phase = "finished";
    // Итог считал хост; гость сохраняет его у себя, а новые задания мира — по своему прогрессу. outroSeen — отметка
    // хоста (он мог уже показать аутро до отправки снимка): у гостя аутро финала показывается своё
    const info = { ...event[1], outroSeen: false };
    // Миссия «по местам» (снежки): свои строки таблицы — танки этого экрана; звёзды и строка итогов — по своему месту
    if (info.standings) {
      const own = ownNetIds();
      info.standings = info.standings.map((row) => ({ ...row, mine: own.includes(row.owner) }));
      placeResult(info);
    }
    const world = WORLDS.find((candidate) => candidate.id === info.world);
    const before = world ? worldQuestsDone(world) : [];
    recordKills(info.world, info.killsByType);
    // Новые модули — по своему прогрессу гостя
    info.newModules = info.success ? Object.keys(MODULE_REWARDS).filter((id) => MODULE_REWARDS[id].mission === info.id && moduleLocked(id)) : [];
    info.fullOpened = info.success && !isFullOpen(info.id);
    if (info.success) {
      if (info.full) saveFullFight(info.id);
      saveStars(info.id, info.stars.filter(Boolean).length);
      saveSideDone(info.id, (info.side || []).filter((quest) => quest.done).map((quest) => quest.id));
      if (info.relic && info.relic.found) saveRelic(info.id);
      info.fullOpened = info.fullOpened && isFullOpen(info.id);
    }
    info.worldQuests = world ? (world.quests || []).filter((quest) => !before.includes(quest.id) && worldQuestsDone(world).includes(quest.id)).map((quest) => quest.title) : [];
    playSound(info.success ? "victory" : "defeat");
    showMissionResult(info);
    updateHud();
  } else if (kind === "matchResult") {
    game.phase = "finished";
    game.winnerTeam = event[1].winnerTeam;
    const won = game.winnerTeam !== null && game.player && game.player.team === game.winnerTeam;
    playSound(won ? "victory" : "defeat");
    showResult();
    updateHud();
  } else {
    replayEffect(event);
  }
}

// Сообщение хоста гостю.
let outHandler = () => {};
// main.js: хост сказал, что нас нет в идущем бою.
export function onGuestOut(handler) {
  outHandler = handler;
}

export function guestReceive(data) {
  if (session.role !== "guest" || !data || typeof data !== "object") return;
  if (data.out) {
    outHandler();
    return;
  }
  if (Array.isArray(data.r)) applyRoster(data.r);
  if (data.s) applyCold(data.s);
  if (Array.isArray(data.e)) for (const event of data.e) applyEvent(event);
}

export function guestReceiveBinary(bytes) {
  if (session.role !== "guest" || bytes.length < 7) return;
  decodeHot(bytes);
}

function interpolate(actor, renderTime) {
  const samples = actor.samples;
  if (!samples || !samples.length) return;
  let from = samples[0];
  let to = samples[samples.length - 1];
  for (let index = 1; index < samples.length; index += 1) {
    if (samples[index].t >= renderTime) {
      from = samples[index - 1];
      to = samples[index];
      break;
    }
  }
  const span = to.t - from.t;
  const k = span > 0 ? clamp((renderTime - from.t) / span, 0, 1) : 1;
  // Перенос (возрождение, рывок босса) — без плавного проезда через полкарты
  if (Math.hypot(to.x - from.x, to.y - from.y) > 220) {
    actor.x = to.x;
    actor.y = to.y;
    return;
  }
  actor.x = from.x + (to.x - from.x) * k;
  actor.y = from.y + (to.y - from.y) * k;
}

// Где свой танк был в миг time (мс) — по запомненным кадрам; слишком давно — не знаем.
function ownPositionAt(time) {
  const history = guest.history;
  if (!history.length || time < history[0].t) return null;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const from = history[index];
    if (from.t > time) continue;
    const to = history[index + 1];
    if (!to) return { x: from.x, y: from.y };
    const k = (time - from.t) / Math.max(1, to.t - from.t);
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  }
  return null;
}

// Сверка своего танка с хостом. Снимок хоста всегда из прошлого: хост получил пульт с опозданием
// и едет по нему age мс. Поэтому сравниваем не с тем, где танк сейчас, а с тем, где он был у нас
// в тот же миг (отправка пульта + age). Так задержка сети не тянет танк назад —
// поправляем только настоящее расхождение (толкнули, упёрся в чужой танк, пульт потерялся).
function reconcileOwn(hostPos, ack, now) {
  const me = game.player;
  if (!me) return;
  const moving = Math.hypot(me.controls.moveX, me.controls.moveY) > 0.05;
  const sentAt = ack ? guest.sentAt.get(ack.seq) : undefined;
  const past = sentAt !== undefined ? ownPositionAt(Math.min(now, sentAt + ack.age)) : null;
  if (!past) {
    // Старый хост или пульт ещё не дошёл: прежнее мягкое подтягивание.
    const error = Math.hypot(hostPos.x - me.x, hostPos.y - me.y);
    if (error > SNAP_DISTANCE * 2) {
      me.x = hostPos.x;
      me.y = hostPos.y;
      me.renderX = hostPos.x;
      me.renderY = hostPos.y;
      guest.history = [];
      clearSmoothing();
    } else {
      const pull = moving ? 0.04 : 0.25;
      shiftOwn(me, (hostPos.x - me.x) * pull, (hostPos.y - me.y) * pull);
    }
    return;
  }
  const errorX = hostPos.x - past.x;
  const errorY = hostPos.y - past.y;
  const error = Math.hypot(errorX, errorY);
  if (error < 0.5) return;
  // Большое расхождение (связь подвисла, а хост ещё ехал по старому пульту) убираем за несколько снимков,
  // чтобы танк быстро доехал, а не прыгнул; совсем огромное — переносим сразу.
  const share = error > TELEPORT_DISTANCE ? 1 : error > SNAP_DISTANCE ? CORRECT_FAR : moving ? CORRECT_MOVING : CORRECT_STILL;
  const shiftX = errorX * share;
  const shiftY = errorY * share;
  if (share === 1) {
    me.x += shiftX;
    me.y += shiftY;
    clearSmoothing();
  } else shiftOwn(me, shiftX, shiftY);
  // Прошлое сдвигаем вместе с танком, чтобы следующий снимок не исправлял то же самое ещё раз.
  for (const point of guest.history) {
    point.x += shiftX;
    point.y += shiftY;
  }
}

// Поправка своего танка: в игре — сразу, на экране — плавно (картинка догоняет за SMOOTH_TIME).
// Иначе каждый снимок хоста (20 раз в секунду) дёргал бы танк, а с ним и камеру — весь экран дрожит.
function shiftOwn(me, shiftX, shiftY) {
  me.x += shiftX;
  me.y += shiftY;
  guest.smoothX -= shiftX;
  guest.smoothY -= shiftY;
  // Совсем большое расхождение не тянем по экрану долго
  const left = Math.hypot(guest.smoothX, guest.smoothY);
  if (left > SNAP_DISTANCE) {
    guest.smoothX *= SNAP_DISTANCE / left;
    guest.smoothY *= SNAP_DISTANCE / left;
  }
}

function clearSmoothing() {
  guest.smoothX = 0;
  guest.smoothY = 0;
}

// Насколько картинка своего танка сейчас отстаёт от его позиции в игре (для замеров плавности).
export function ownDrawOffset() {
  return { x: guest.smoothX, y: guest.smoothY };
}

// main.js: рисуем кадр со сглаженным своим танком (и камерой при нём), потом возвращаем настоящую позицию.
export function withOwnSmoothing(draw) {
  const me = session.role === "guest" ? game.player : null;
  if (!me || (!guest.smoothX && !guest.smoothY)) {
    draw();
    return;
  }
  const { smoothX, smoothY } = guest;
  me.x += smoothX;
  me.y += smoothY;
  try {
    draw();
  } finally {
    me.x -= smoothX;
    me.y -= smoothY;
  }
}

function rememberOwnPosition(actor) {
  const now = performance.now();
  const history = guest.history;
  history.push({ t: now, x: actor.x, y: actor.y });
  while (history.length && history[0].t < now - HISTORY_MS) history.shift();
}

// Свой танк едет сразу: то же движение, что считает хост (driveTank: стены, лёд, снег).
// Танки этого экрана у гостя (свой и друзей у экрана) — их netId
function ownNetIds() {
  return [game.player, ...game.locals].filter(Boolean).map((actor) => actor.netId);
}

// Ярус на мосту помнит сам танк; хост поправляет, если ярусы разошлись два снимка подряд (например, гость только вошёл)
function applyTiers(cold) {
  const above = new Set(cold.hb || []);
  const below = new Set(cold.hu || []);
  for (const actor of game.actors) {
    const wrong = actor.high ? below.has(actor.netId) : above.has(actor.netId);
    actor.tierDoubt = wrong ? (actor.tierDoubt || 0) + 1 : 0;
    if (actor.tierDoubt < 2) continue;
    actor.high = !actor.high;
    actor.tierDoubt = 0;
  }
}

function predictOwn(actor, controls, dt) {
  if (!actor.alive || game.phase !== "running") return;
  settleTier(actor);
  // Босс «Сбой» поменял оси — как у хоста (combat.js, applyControls)
  if (game.inverted > 0) controls = { ...controls, moveX: -controls.moveX, moveY: -controls.moveY };
  const weapon = weaponOf(actor);
  let speed = actor.baseSpeed;
  if (actor.buffs.speed > 0) speed *= 1.35;
  if (actor.chargeTimer > 0) speed *= weapon.chargeMoveMultiplier || 1;
  if (weapon.spin && actor.spin > 0) speed *= 1 - (1 - weapon.spinMoveMultiplier) * actor.spin;
  if (actor.slowTimer > 0) speed *= 1 - (actor.slowAmount || 0);
  speed *= speedBonus(actor);
  // Метель в ночном лесу сносит и свой танк — как у хоста
  blowWind(actor, dt);
  // Замёрз (уровень «Снежки»): стоит, как у хоста
  if (actor.frozen > 0) controls = { ...controls, moveX: 0, moveY: 0, fire: false };
  // Висит на крюке ленты (финал «Завода», js/hooks.js): едет с крюком по часам хоста, только целится.
  // Отряд завис в воздухе (фаза 3) — так же: стоит, где поставил хост
  if (heldInAir(actor) || (actor.rail && rideHook(actor))) {
    if (heldInAir(actor)) {
      actor.fallVel = 0;
      // На платформе раннера: едем вместе с ней (хост поправит снимком)
      if (game.runner) actor.x += game.runner.speed * dt;
      // В трубе ветер мотает отряд — сдвигаемся так же, как у хоста (по его часам)
      const sway = game.pipe && game.netClock != null ? pipeSway(game.netClock, game.pipe.out) : null;
      if (sway !== null && actor.swayLast != null) actor.x += sway - actor.swayLast;
      actor.swayLast = sway;
    }
    const aimX = controls.aimX - actor.x;
    const aimY = controls.aimY - actor.y;
    const aimLength = Math.hypot(aimX, aimY);
    if (aimLength > 1) {
      actor.aimX = aimX / aimLength;
      actor.aimY = aimY / aimLength;
    }
    return;
  }
  if (onSled(actor)) {
    // Перевал «Рождества»: на своих санках — вперёд-назад по колее (как у хоста, combat.js); рывок предсказываем,
    // остальные модули — у хоста. Высоту и колею держит снимок хоста
    const module = MODULES[actor.moduleId];
    if (actor.moduleCooldown > 0) actor.moduleCooldown = Math.max(0, actor.moduleCooldown - dt);
    if (controls.module && module && actor.moduleCooldown === 0 && !game.pass.hook) {
      actor.moduleCooldown = module.cooldown;
      actor.localModuleAt = performance.now();
      if (actor.moduleId === "dash") {
        actor.dashX = Math.abs(controls.moveX) > 0.15 ? Math.sign(controls.moveX) : Math.sign(actor.aimX) || 1;
        actor.dashY = 0;
        actor.dashTimer = module.time;
      }
    }
    if (actor.dashTimer > 0) {
      const step = Math.min(actor.dashTimer, dt);
      actor.dashTimer -= step;
      dashMove(actor, step);
    } else if (!game.pass.lift) actor.x += controls.moveX * speed * dt;
    actor.x = Math.max(SLED_ZONE.min, Math.min(SLED_ZONE.max, actor.x));
    actor.fallVel = 0;
    const aimX = controls.aimX - actor.x;
    const aimY = controls.aimY - actor.y;
    const aimLength = Math.hypot(aimX, aimY);
    if (aimLength > 1) {
      actor.aimX = aimX / aimLength;
      actor.aimY = aimY / aimLength;
    }
    return;
  }
  if (!inSideView(actor)) leaveSide(actor);
  else {
    // Вид сбоку: тот же прыжок и гравитация, что у хоста; модуль — предсказываем рывок и прыжок
    const module = MODULES[actor.moduleId];
    if (actor.moduleCooldown > 0) actor.moduleCooldown = Math.max(0, actor.moduleCooldown - dt);
    if (controls.module && module && actor.moduleCooldown === 0) {
      actor.moduleCooldown = module.cooldown;
      actor.localModuleAt = performance.now();
      if (actor.moduleId === "dash") {
        actor.dashX = Math.abs(controls.moveX) > 0.15 ? Math.sign(controls.moveX) : Math.sign(actor.aimX) || 1;
        actor.dashY = 0;
        actor.dashTimer = module.time;
      } else if (actor.moduleId === "jump") moduleJump(actor);
      else if (actor.moduleId === "anchor") {
        actor.anchored = !actor.anchored;
        if (actor.anchored) actor.moduleCooldown = 0.5;
      }
    }
    if (actor.dashTimer > 0) {
      const step = Math.min(actor.dashTimer, dt);
      actor.dashTimer -= step;
      dashMove(actor, step);
      actor.fallVel = 0;
    } else if (actor.hookPull) actor.fallVel = 0;
    else sideDrive(actor, actor.anchored ? { ...controls, moveX: 0 } : { ...controls }, speed, dt);
    const aimX = controls.aimX - actor.x;
    const aimY = controls.aimY - actor.y;
    const aimLength = Math.hypot(aimX, aimY);
    if (aimLength > 1) {
      actor.aimX = aimX / aimLength;
      actor.aimY = aimY / aimLength;
    }
    return;
  }
  const length = Math.hypot(controls.moveX, controls.moveY);
  const module = MODULES[actor.moduleId];
  if (actor.moduleCooldown > 0) actor.moduleCooldown = Math.max(0, actor.moduleCooldown - dt);
  if (controls.module && module && actor.moduleCooldown === 0) {
    // Предсказание: модуль сработает у хоста — перезарядку и рывок показываем сразу.
    actor.moduleCooldown = module.cooldown;
    actor.localModuleAt = performance.now();
    if (actor.moduleId === "dash") {
      const dx = length > 0.1 ? controls.moveX : actor.aimX;
      const dy = length > 0.1 ? controls.moveY : actor.aimY;
      const size = Math.hypot(dx, dy) || 1;
      actor.dashX = dx / size;
      actor.dashY = dy / size;
      actor.dashTimer = module.time;
    } else if (actor.moduleId === "jump") {
      startJump(actor, module, true);
      actor.localJumpUntil = performance.now() + module.time * 1000 + 300;
    } else if (actor.moduleId === "anchor") {
      actor.anchored = !actor.anchored;
      if (actor.anchored) actor.moduleCooldown = 0.5;
    }
  }
  if (actor.dashTimer > 0) {
    const step = Math.min(actor.dashTimer, dt);
    actor.dashTimer -= step;
    dashMove(actor, step);
  } else if (actor.jumpTimer > 0 && actor.localJumpUntil > performance.now()) {
    updateJump(actor, dt, true);
  } else if (actor.anchored || actor.hookPull || actor.jumpTimer > 0) {
    // На якоре стоим; гарпун и чужой по снимку прыжок ведёт хост
  } else {
    const beforeX = actor.x;
    const beforeY = actor.y;
    driveTank(actor, controls.moveX, controls.moveY, speed, dt);
    rememberSlide(actor, (actor.x - beforeX) / Math.max(dt, 0.001), (actor.y - beforeY) / Math.max(dt, 0.001));
  }
  const aimX = controls.aimX - actor.x;
  const aimY = controls.aimY - actor.y;
  const aimLength = Math.hypot(aimX, aimY);
  if (aimLength > 1) {
    actor.aimX = aimX / aimLength;
    actor.aimY = aimY / aimLength;
  }
}

// Пульт — не чаще 20 раз в секунду и только когда он изменился (раз в секунду — всё равно, на случай потери).
const packControls = (controls) => [round2(controls.moveX), round2(controls.moveY), round(controls.aimX), round(controls.aimY),
  controls.fire ? 1 : 0, controls.reload ? 1 : 0, controls.module ? 1 : 0];

function sendControls(controls, dt) {
  guest.controlsTimer += dt;
  // Игроки у экрана гостя: их нажатия копятся до отправки, чтобы не потерять перезарядку и модуль.
  const locals = game.locals.map((actor) => {
    const next = localControls(actor);
    const held = guest.localHeld.get(actor) || {};
    next.reload = next.reload || held.reload;
    next.module = next.module || held.module;
    guest.localHeld.set(actor, next);
    return next;
  });
  // Приказы ботам решает хост — шлём сразу, отдельным сообщением
  const orders = [controls, ...locals].map((entry, index) => entry.order || entry.orderPick
    ? { s: index, ...(entry.orderPick ? { p: 1 } : {}), ...(entry.order && entry.orderPoint ? { o: entry.order, x: round(entry.orderPoint.x), y: round(entry.orderPoint.y) } : {}) }
    : null).filter(Boolean);
  if (orders.length) net.sendData({ order: orders });
  controls.order = null;
  controls.orderPick = false;
  const urgent = controls.reload || controls.module || locals.some((local) => local.reload || local.module);
  if (guest.controlsTimer < CONTROLS_EVERY && !urgent) return;
  const c = packControls(controls);
  const l = locals.map(packControls);
  guest.localHeld.clear();
  const key = c.join(",") + "|" + l.join(";");
  if (key === guest.lastControls && guest.controlsTimer < CONTROLS_KEEPALIVE) return;
  guest.lastControls = key;
  guest.controlsTimer = 0;
  guest.seq = (guest.seq + 1) & 0xffff;
  guest.sentAt.delete(guest.seq);
  guest.sentAt.set(guest.seq, performance.now());
  if (guest.sentAt.size > 200) guest.sentAt.delete(guest.sentAt.keys().next().value);
  net.sendData(l.length ? { c, q: guest.seq, l } : { c, q: guest.seq });
}

// Кадр гостя вместо шага симуляции.
export function updateGuest(dt, controls) {
  if (session.role !== "guest") return;
  game.elapsed += dt;
  if (game.netClock != null) game.netClock += dt;
  // Перевал: фон едет сам, поправка снимка доезжает плавно
  if (game.pass) {
    const fix = (game.pass.fix || 0) * Math.min(1, dt * 4);
    game.pass.fix = (game.pass.fix || 0) - fix;
    game.pass.dist += game.pass.speed * dt + fix;
  }
  const me = game.player;
  // Переход между сценами: свой танк стоит, как у хоста
  if (game.controlsLocked) controls = { ...controls, moveX: 0, moveY: 0, fire: false, module: false, reload: false };
  if (me) {
    me.controls = controls;
    // Под землёй — стены подземелья (js/layers.js)
    inLayer(layerOf(me), () => predictOwn(me, controls, dt));
    if (me.alive) rememberOwnPosition(me);
  }
  // Своего танка ещё нет (состав не пришёл) — слать нечего.
  if (game.phase === "running" && me) sendControls(controls, dt);
  // Поправка своего танка тает на экране
  const fade = Math.exp(-dt / SMOOTH_TIME);
  guest.smoothX *= fade;
  guest.smoothY *= fade;
  if (Math.abs(guest.smoothX) < 0.05 && Math.abs(guest.smoothY) < 0.05) clearSmoothing();
  // Чужие танки — на шкале хоста, чуть в прошлом
  // Задержка = шаг снимков + разброс сети: тогда следующий снимок почти всегда уже пришёл
  const wanted = clamp(SEND_EVERY * 1000 + 15 + guest.lateness, INTERP_MIN, INTERP_MAX);
  guest.delay += (wanted - guest.delay) * Math.min(1, dt * (wanted > guest.delay ? 4 : 0.5));
  const renderTime = guest.clockOffset === null ? 0 : performance.now() - guest.clockOffset - guest.delay;
  for (const actor of game.actors) {
    if (actor !== me) {
      interpolate(actor, renderTime);
      if (!actor.layer) settleTier(actor);
    }
    if (actor.hitFlash > 0) actor.hitFlash = Math.max(0, actor.hitFlash - dt);
    if (actor.recoil > 0) actor.recoil = Math.max(0, actor.recoil - dt * 6);
    if (Number.isFinite(actor.respawnTimer) && actor.respawnTimer > 0 && !actor.alive) {
      actor.respawnTimer = Math.max(0, actor.respawnTimer - dt);
    }
  }
  for (const bullet of game.bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    if (bullet.lob) bullet.age = Math.min(bullet.flight, bullet.age + dt / WEAPONS.mortar.flightTime);
  }
  for (const beam of game.beams) beam.life -= dt;
  game.beams = game.beams.filter((beam) => beam.life > 0);
  moveHelpDrones(dt);
  moveGadgetsGuest(dt);
  if (game.guardian && game.guardian.hitFlash > 0) game.guardian.hitFlash -= dt;
  if (Number.isFinite(game.timeLeft) && game.phase === "running") game.timeLeft = Math.max(0, game.timeLeft - dt);
  if (game.announceTimer > 0) {
    game.announceTimer -= dt;
    if (game.announceTimer <= 0) setStatus(DEFAULT_STATUS);
  }
  updateEffects(dt);
  if (!guest.stalled && game.phase === "running" && performance.now() - guest.lastHotAt > STALL_TIME * 1000) {
    guest.stalled = true;
    setStatus(TEXT.netplay["updateGuest.1"]);
  }
}

// Гость сообщает хосту своё снаряжение.
export function sendHello(hull, weapon, module) {
  const locals = couch.players.map((player) => ({ hull: player.hull, weapon: player.weapon, module: player.module, name: player.name }));
  net.sendData({ hello: { hull, weapon, module, locals } });
}

function jammerCharge() {
  const truck = game.actors.find((actor) => actor.kind === "truck" && actor.jamCharge !== undefined);
  return truck ? round2(truck.jamCharge) : null;
}

// Временные препятствия у гостя — как у хоста: новые появляются (брёвна катятся), убранные исчезают
function applyLogJams(list) {
  const ids = new Set(list.map((jam) => jam[0]));
  const before = game.obstacles.length;
  game.obstacles = game.obstacles.filter((obstacle) => !obstacle.temp || ids.has(obstacle.id));
  let changed = game.obstacles.length !== before;
  for (const [id, x, y, w, h, dx, dy, left, kind] of list) {
    const until = left < 0 ? Infinity : game.elapsed + left;
    const jam = game.obstacles.find((obstacle) => obstacle.id === id);
    if (jam) {
      jam.until = until;
      continue;
    }
    game.obstacles.push({ kind: kind || "logJam", temp: true, id, x, y, w, h, dx, dy, rolledAt: game.elapsed, until });
    changed = true;
  }
  if (changed) game.obstacleVersion += 1;
}
