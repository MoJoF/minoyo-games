// --- DLC «ЗАЩИТНИЦА ПУСТОШЕЙ» (мир wastes): особые цели и механики уровней 3–10 ---
// Цели (OBJECTIVES в js/campaign.js зовут эти функции, api — { spawn, complete, fail, scaled }):
// - reach — доехать до точки (spec.zone { x, y, r }, подпись spec.label); spec.time — успеть за столько секунд
//   (иначе провал spec.lost); spec.quake { first, every } — земля трясётся, над каждым из отряда падают камни.
// - train — бронепоезд «Пастуха» (уровень «Бронепоезд»): паровоз и вагоны с пушками едут по рельсам spec.route
//   со скоростью spec.speed. spec.goal "cars" — сбить все вагоны, пока поезд не ушёл за край (провал spec.lost);
//   паровоз под бронёй. spec.goal "loco" — паровоз в тупике: в конце пути встаёт, броня снята — его и сбить.
// - barkhan — финальный босс-пескоход (сцена «Гусеницы»): корпус под бронёй идёт по spec.route на Сухой Ключ,
//   бьёт навесом и сбрасывает с кормы шустриков; сбить обе гусеницы — он встал. Дошёл до конца — провал.
// Механики (зовёт кадр миссии у хоста, updateWastes):
// - удары с неба: камни при землетрясении и солнечные зайчики зеркал-ловушек — game.wastesHits
//   [{ kind: "rock" | "sun", x, y, at, sx, sy, hit }]: сначала круг на земле, через HIT.warn — удар. Гостю — снимок qr.
// - зеркала-ловушки (постройки kind "mirror", цель destroy со style "mirror"): каждые MIRROR.every с ловят солнце и
//   бьют зайчиком туда, где будет ближний танк отряда.
// - «Чёрные» (союзники с cloak): вдали от отряда (дальше CLOAK.near) и не в бою — в невидимости (actor.cloaked:
//   враги их не видят, свои — полупрозрачными; гостю — снимок cl).
// - мираж (враг с mirage): исчезает от первого попадания, его выстрелы не ранят (combat.js, damageMultiplier).

import { game } from "./state.js";
import { PALETTE } from "./config.js";
import { damageActor, spawnShell } from "./combat.js";
import { shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";

export const HIT = { warn: 1.1, dust: 1.2, radius: 46 };
// Броня паровоза и корпуса «Бархана»: урон почти не проходит (0 в damageActor значит «без множителя»)
const ARMOR = 0.001;
const HIT_DAMAGE = { rock: 1, sun: 1.5 };
const ROCK_LEAD = 0.8;            // камень падает туда, где танк будет через столько секунд
export const MIRROR = { every: 5.5, range: 700, lead: 0.6 };
export const CLOAK = { near: 380, fight: 2.5 };
export const TRAIN = { gap: 118 };
export const BARKHAN = { trackOffset: 76, shellEvery: 3.2, dropEvery: 13, slow: 0.55 };

const clock = (seconds) => {
  const total = Math.max(0, Math.ceil(seconds));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
};
const humans = () => game.actors.filter((actor) => actor.human && actor.alive);
const squadTanks = () => game.actors.filter((actor) => actor.alive && actor.team === 0 && actor.kind === "tank");

function nearestSquad(x, y, range = Infinity) {
  let best = null;
  let bestDistance = range;
  for (const actor of squadTanks()) {
    const distance = Math.hypot(actor.x - x, actor.y - y);
    if (distance < bestDistance) {
      best = actor;
      bestDistance = distance;
    }
  }
  return best;
}

export function dropHit(kind, x, y, source = null) {
  const width = game.map.width;
  const height = game.map.height;
  game.wastesHits.push({
    kind, x: Math.max(30, Math.min(width - 30, x)), y: Math.max(30, Math.min(height - 30, y)),
    at: game.elapsed, sx: source ? source.x : 0, sy: source ? source.y : 0, hit: false
  });
  playSound(kind === "sun" ? "railCharge" : "rockDrop", { x, y });
}

// Кадр миссии у хоста: удары, зеркала, невидимость «Чёрных»
export function updateWastes(mission) {
  const now = game.elapsed;
  for (const hit of game.wastesHits) {
    if (hit.hit || now - hit.at < HIT.warn) continue;
    hit.hit = true;
    playSound(hit.kind === "sun" ? "teslaZap" : "rockDrop", hit);
    sparks(hit.x, hit.y, hit.kind === "sun" ? "#fff3b0" : "#c9a777", 14, 220);
    for (const actor of game.actors) {
      if (!actor.alive || actor.structure || actor.flying) continue;
      const distance = Math.hypot(actor.x - hit.x, actor.y - hit.y);
      if (distance > HIT.radius + actor.radius * 0.5) continue;
      damageActor(actor, HIT_DAMAGE[hit.kind], null, { x: (actor.x - hit.x) / (distance || 1), y: (actor.y - hit.y) / (distance || 1) }, 60);
    }
  }
  game.wastesHits = game.wastesHits.filter((hit) => now - hit.at < HIT.warn + HIT.dust);
  if (mission.ending) return;
  for (const mirror of game.actors) {
    if (mirror.kind !== "mirror" || !mirror.alive) continue;
    if (mirror.sunAt == null) mirror.sunAt = mission.time + 2 + Math.random() * MIRROR.every;
    if (mission.time < mirror.sunAt) continue;
    mirror.sunAt = mission.time + MIRROR.every * (0.85 + Math.random() * 0.3);
    const target = nearestSquad(mirror.x, mirror.y, MIRROR.range);
    if (target) dropHit("sun", target.x + (target.velX || 0) * MIRROR.lead, target.y + (target.velY || 0) * MIRROR.lead, mirror);
  }
  const people = humans();
  for (const actor of game.actors) {
    if (!actor.cloakAlly) continue;
    const near = people.some((human) => Math.hypot(human.x - actor.x, human.y - actor.y) < CLOAK.near);
    const fighting = now - (actor.lastShotAt ?? -99) < CLOAK.fight;
    actor.cloaked = actor.alive && !near && !fighting;
  }
}

// --- Цель reach ---
export function reachObjective(spec, mission, api) {
  const zone = { r: 110, ...spec.zone };
  game.zones = [{ x: zone.x, y: zone.y, r: zone.r, color: PALETTE[0].flag, label: spec.label }];
  let quakeAt = spec.quake ? spec.quake.first ?? 2 : Infinity;
  return {
    update() {
      if (this.done || mission.ending) return;
      const people = humans();
      if (people.some((actor) => Math.hypot(actor.x - zone.x, actor.y - zone.y) < zone.r)) {
        this.done = true;
        api.complete(spec.victory);
        return;
      }
      if (spec.time && mission.time >= spec.time) {
        this.done = true;
        api.fail(spec.lost);
        return;
      }
      if (mission.time >= quakeAt) {
        quakeAt = mission.time + spec.quake.every;
        shakeScreen(7);
        for (const actor of people) {
          const angle = Math.random() * Math.PI * 2;
          const spread = Math.random() * 80;
          dropHit("rock", actor.x + (actor.velX || 0) * ROCK_LEAD + Math.cos(angle) * spread,
            actor.y + (actor.velY || 0) * ROCK_LEAD + Math.sin(angle) * spread);
        }
      }
    },
    chips() {
      return [{ text: spec.label + (spec.time ? " · " + clock(spec.time - mission.time) : ""), color: "#fff6c8" }];
    },
    markers() {
      return [{ x: zone.x, y: zone.y, color: PALETTE[0].flag, label: "➜", goal: true }];
    }
  };
}

// --- Цель train ---
function pathOf(points) {
  const marks = [0];
  for (let index = 1; index < points.length; index += 1) {
    marks.push(marks[index - 1] + Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y));
  }
  const total = marks[marks.length - 1];
  const at = (distance) => {
    const d = Math.max(0, Math.min(total, distance));
    let index = 1;
    while (index < points.length - 1 && marks[index] < d) index += 1;
    const from = points[index - 1];
    const to = points[index];
    const span = marks[index] - marks[index - 1] || 1;
    const t = (d - marks[index - 1]) / span;
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, angle: Math.atan2(to.y - from.y, to.x - from.x) };
  };
  return { total, at };
}

function placeOnRail(actor, spot) {
  actor.x = spot.x;
  actor.y = spot.y;
  actor.railAngle = spot.angle;
  actor.velX = 0;
  actor.velY = 0;
}

export function trainObjective(spec, mission, api) {
  const path = pathOf(spec.route);
  const goalLoco = spec.goal === "loco";
  let head = spec.start ?? 0;
  let speed = spec.speed || 90;
  const start = path.at(head);
  const loco = api.spawn({ type: "loco", x: start.x, y: start.y, order: "guard", radius: 700 });
  Object.assign(loco, { kind: "trainLoco", immovable: true, baseSpeed: 0, noRegen: true, disposable: false, damageScale: goalLoco ? 1 : ARMOR });
  if (spec.locoHealth) loco.maxHealth = loco.health = loco.renderHealth = api.scaled(spec.locoHealth);
  loco.name = spec.locoLabel || loco.name;
  placeOnRail(loco, start);
  const cars = (spec.cars || []).map((type, index) => {
    const spot = path.at(head - TRAIN.gap * (index + 1));
    const car = api.spawn({ type, x: spot.x, y: spot.y, order: "guard", radius: 650 });
    Object.assign(car, { kind: "trainCar", immovable: true, baseSpeed: 0, noRegen: true });
    if (spec.carLabel) car.name = spec.carLabel;
    placeOnRail(car, spot);
    return car;
  });
  let stopped = false;
  const allCars = cars.length;
  let announcedLeft = allCars;
  return {
    update(dt) {
      if (this.done || mission.ending) return;
      const carsLeft = cars.filter((car) => car.alive).length;
      if (carsLeft < announcedLeft) {
        announcedLeft = carsLeft;
        if (carsLeft && spec.texts && spec.texts.car) announce(spec.texts.car(allCars - carsLeft, allCars));
        // Без вагонов паровоз легче — набирает ход
        speed *= 1.06;
      }
      if (!goalLoco && carsLeft === 0) {
        this.done = true;
        api.complete(spec.victory);
        return;
      }
      if (goalLoco && !loco.alive) {
        this.done = true;
        api.complete(spec.victory);
        return;
      }
      if (!stopped) {
        head += speed * dt;
        if (head >= path.total) {
          head = path.total;
          if (goalLoco) {
            stopped = true;
            if (spec.texts && spec.texts.stop) announce(spec.texts.stop);
            playSound("trainHorn", loco);
          } else {
            this.done = true;
            api.fail(spec.lost);
            return;
          }
        }
      }
      if (loco.alive) placeOnRail(loco, path.at(head));
      cars.forEach((car, index) => {
        if (car.alive) placeOnRail(car, path.at(head - TRAIN.gap * (index + 1)));
      });
      // Гудок раз в несколько секунд — слышно, где поезд
      if (!stopped && mission.time >= (this.hornAt || 0)) {
        this.hornAt = mission.time + 9;
        playSound("trainHorn", loco);
      }
    },
    chips() {
      const left = cars.filter((car) => car.alive).length;
      if (goalLoco) return [{ text: loco.name + " " + Math.ceil(Math.max(0, loco.health)) + "/" + Math.ceil(loco.maxHealth), color: PALETTE[1].color }];
      return [
        { text: (spec.chip || "") + (allCars - left) + "/" + allCars, color: PALETTE[1].color },
        { text: spec.pathLabel + " " + Math.round(Math.min(1, head / path.total) * 100) + "%", color: "#fff6c8" }
      ];
    },
    markers() {
      const list = cars.filter((car) => car.alive).map((car) => ({ x: car.x, y: car.y, color: PALETTE[1].flag, label: "✖" }));
      if (loco.alive) list.push({ x: loco.x, y: loco.y, color: PALETTE[1].flag, label: goalLoco ? "★" : "▲" });
      return list;
    }
  };
}

// --- Цель barkhan ---
export function barkhanObjective(spec, mission, api) {
  const path = pathOf(spec.route);
  let head = 0;
  let speed = spec.speed || 26;
  const start = path.at(0);
  const hull = api.spawn({ type: "barkhan", x: start.x, y: start.y });
  Object.assign(hull, { kind: "barkhan", immovable: true, baseSpeed: 0, noRegen: true, disposable: false, damageScale: ARMOR, controller: stand });
  placeOnRail(hull, start);
  // Босс сцены: боссовая музыка и табличка; bossState нужен рисованию и снимку гостю (режим «идёт»)
  hull.bossState = { mode: "march" };
  game.boss = hull;
  const tracks = [-1, 1].map((side) => {
    const track = api.spawn({ type: "barkhanTrack", x: start.x, y: start.y });
    Object.assign(track, { kind: "barkhanTrack", immovable: true, baseSpeed: 0, noRegen: true, disposable: true, controller: stand, side });
    if (spec.trackLabel) track.name = spec.trackLabel;
    return track;
  });
  let shellAt = 4;
  let dropAt = BARKHAN.dropEvery * 0.6;
  let broken = 0;
  const place = () => {
    const spot = path.at(head);
    placeOnRail(hull, spot);
    hull.aimX = Math.cos(spot.angle);
    hull.aimY = Math.sin(spot.angle);
    for (const track of tracks) {
      if (!track.alive) continue;
      placeOnRail(track, {
        x: spot.x - Math.sin(spot.angle) * BARKHAN.trackOffset * track.side,
        y: spot.y + Math.cos(spot.angle) * BARKHAN.trackOffset * track.side, angle: spot.angle
      });
      track.aimX = hull.aimX;
      track.aimY = hull.aimY;
    }
  };
  place();
  return {
    update(dt) {
      if (this.done || mission.ending) return;
      const left = tracks.filter((track) => track.alive).length;
      if (2 - left > broken) {
        broken = 2 - left;
        speed *= BARKHAN.slow;
        shakeScreen(12, hull);
        playSound("bossWake", hull);
        if (left) announce(spec.texts.track);
      }
      if (!left) {
        this.done = true;
        api.complete(spec.victory);
        return;
      }
      head += speed * dt;
      if (head >= path.total) {
        this.done = true;
        api.fail(spec.lost);
        return;
      }
      place();
      if (mission.time >= shellAt) {
        shellAt = mission.time + BARKHAN.shellEvery;
        const target = nearestSquad(hull.x, hull.y, 1100);
        if (target) {
          spawnShell(hull, target.x + (target.velX || 0) * 1.1, target.y + (target.velY || 0) * 1.1, { damage: 2, splash: 80, flight: 1.4 });
          hull.recoil = 1;
          playSound("smokeShot", hull);
        }
      }
      if (mission.time >= dropAt) {
        dropAt = mission.time + BARKHAN.dropEvery;
        const back = { x: hull.x - hull.aimX * 140, y: hull.y - hull.aimY * 140 };
        for (const side of [-1, 1]) {
          api.spawn({ type: "runner", x: back.x - hull.aimY * 50 * side, y: back.y + hull.aimX * 50 * side, order: "hunt" });
        }
        if (spec.texts.drop) announce(spec.texts.drop);
      }
    },
    chips() {
      const left = tracks.filter((track) => track.alive).length;
      return [
        { text: spec.chip + ": " + (2 - left) + "/2", color: PALETTE[1].color },
        { text: spec.pathLabel + " " + Math.round(Math.min(1, head / path.total) * 100) + "%", color: "#fff6c8" }
      ];
    },
    markers() {
      return tracks.filter((track) => track.alive).map((track) => ({ x: track.x, y: track.y, color: PALETTE[1].flag, label: "✖" }));
    }
  };
}

function stand(actor) {
  Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false });
}
