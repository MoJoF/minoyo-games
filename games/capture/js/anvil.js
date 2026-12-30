// --- ТУННЕЛИ ПОД «НАКОВАЛЬНЕЙ» (desert-6, UPDATE.md §29) ---
// Второй путь к победе. Старая шахта у старта (map.caves) ведёт в ходы под скалой (map.under, js/under.js). В пещере
// под фортом его держат стальные опоры (map.under.pillars) — постройки врага в подземелье. Снесли все — обвал: всё
// трясётся, с потолка падают камни (на полу круг, через ROCK_WARN с — камень), на табличке отсчёт, шахта отмечена.
// Последний из отряда выехал наверх — шахту заваливает, камера на форт: он оседает в провал и взрывается — победа.
// Не успели — кто внизу, гибнет под завалом, миссия провалена.
// Видно всё по game.anvil { mask — стоящие опоры (бит на опору), collapseAt, fallAt, total, rocks } — у гостя из
// снимка an (js/netplay.js); рисует js/render-anvil.js. Считает только хост (задание boss с tunnels, js/campaign.js).

import { game } from "./state.js";
import { UNDER, allOf, layerOf } from "./layers.js";
import { underOpenAt } from "./under.js";
import { damageActor } from "./combat.js";
import { explosion, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { CAST } from "./missions.js";
import { TEXT } from "./texts.js";

export const PILLAR_SIZE = 44;
export const ROCK_WARN = 1.1;   // столько круг на полу до удара камня
export const ROCK_DUST = 1.2;   // столько после удара оседает пыль
export const ROCK_RADIUS = 46;
const ROCK_EVERY = 1.3;          // камень над каждым из отряда внизу — так часто
const ROCK_LEAD = 0.8;           // камень падает туда, где танк будет через столько секунд
const QUAKE_EVERY = 2.4;         // толчки землетрясения
const HURRY_AT = 30;             // за столько секунд до обвала — «Тридцать секунд!»
const PILLAR_HEALTH = 8;
// Падение форта: взрывы вокруг (с от начала сцены), генераторы рвутся, форт исчезает в провале
const FALL_BOOMS = [1.2, 1.7, 2.2, 2.6, 3.1, 3.5, 3.9];
const FALL_GENERATORS = 2.0;
export const FALL_END = 4.4;
const text = (key) => TEXT["desert-6"][key];

// Стены опор: камень подземелья + стоящие опоры. owners — танки опор (у хоста; снаряд по стене бьёт опору),
// у гостя — заглушка. Подземелье считает свои стены по under.version (js/layers.js)
export function setPillarWalls(mask, owners = null) {
  const under = game.map && game.map.under;
  if (!under || !under.pillars) return;
  if (!under.rock) under.rock = under.obstacles.filter((obstacle) => obstacle.kind !== "pillar");
  const half = PILLAR_SIZE / 2;
  const walls = under.pillars.flatMap((spot, index) => (mask & (1 << index) ? [{
    x: spot.x - half, y: spot.y - half, w: PILLAR_SIZE, h: PILLAR_SIZE, kind: "pillar", id: "pillar-" + index + "-wall",
    owner: owners ? owners[index] : { team: 1, alive: true }
  }] : []));
  under.obstacles = [...under.rock, ...walls];
  under.version = (under.version || 0) + 1;
}

// Шахту завалило (сцена падения): входа больше нет (js/caves.js)
export function shaftSealed() {
  return Boolean(game.anvil && game.anvil.fallAt != null);
}

// Сколько секунд до обвала (null — обвал не начался)
export function collapseLeft(anvil = game.anvil) {
  if (!anvil || anvil.collapseAt == null) return null;
  return Math.max(0, anvil.total - (game.elapsed - anvil.collapseAt));
}

// Эффекты, появившиеся за fn, — под землёй (задание считается на поверхности, js/match.js)
function underFx(fn) {
  const before = new Set(game.effects);
  fn();
  for (const effect of game.effects) if (!before.has(effect)) effect.layer = UNDER;
}

const below = () => allOf("actors").filter((actor) => layerOf(actor) === UNDER);

// api: { structure, health, say, fail, place }
export function anvilTunnels(spec, mission, api) {
  const under = game.map.under;
  const mouth = (game.map.caves || [])[0];
  const pillars = under.pillars.map((spot, index) => {
    const pillar = api.structure("pillar",
      { x: spot.x, y: spot.y, w: PILLAR_SIZE, h: PILLAR_SIZE, label: text("pillar.label"), health: api.health(PILLAR_HEALTH) }, 1, "pillar-" + index);
    // Стена опоры — в подземелье (её ставит setPillarWalls), не наверху
    game.obstacles = game.obstacles.filter((obstacle) => obstacle.owner !== pillar);
    game.obstacleVersion += 1;
    Object.assign(pillar, { layer: UNDER, structure: true, disposable: true, damageScale: 1, radius: 30 });
    return pillar;
  });
  const full = (1 << pillars.length) - 1;
  game.anvil = { mask: full, collapseAt: null, fallAt: null, total: spec.time || 90, rocks: [] };
  setPillarWalls(full, pillars);
  const state = { nextQuake: 0, hurry: false, fallStart: 0, booms: 0, generators: false, rumble: false, ended: false };

  function startCollapse() {
    const anvil = game.anvil;
    anvil.collapseAt = game.elapsed;
    state.nextQuake = mission.time + QUAKE_EVERY;
    for (const actor of below()) if (actor.human) {
      shakeScreen(14, actor);
      playSound("quake", actor);
    }
    api.say({ from: CAST.soyka, text: text("tunnel.collapse"), urgent: true });
  }

  // Камни с потолка: над каждым из отряда внизу — туда, где он будет; удар бьёт всех в круге
  function updateRocks() {
    const anvil = game.anvil;
    const now = game.elapsed;
    const people = below().filter((actor) => actor.human && actor.alive);
    for (const actor of people) {
      if (actor.rockAt != null && now < actor.rockAt) continue;
      actor.rockAt = now + ROCK_EVERY * (0.8 + Math.random() * 0.4);
      const angle = Math.random() * Math.PI * 2;
      const spread = Math.random() * 70;
      let x = actor.x + (actor.velX || 0) * ROCK_LEAD + Math.cos(angle) * spread;
      let y = actor.y + (actor.velY || 0) * ROCK_LEAD + Math.sin(angle) * spread;
      if (!underOpenAt(under, x, y, 10)) {
        x = actor.x;
        y = actor.y;
      }
      anvil.rocks.push({ x, y, at: now, hit: false });
    }
    for (const rock of anvil.rocks) {
      if (rock.hit || now - rock.at < ROCK_WARN) continue;
      rock.hit = true;
      playSound("rockDrop", rock);
      underFx(() => {
        for (const actor of below()) {
          if (!actor.alive || actor.kind === "pillar" || Math.hypot(actor.x - rock.x, actor.y - rock.y) > ROCK_RADIUS + actor.radius * 0.5) continue;
          const length = Math.hypot(actor.x - rock.x, actor.y - rock.y) || 1;
          damageActor(actor, 1, null, { x: (actor.x - rock.x) / length, y: (actor.y - rock.y) / length }, 60);
        }
      });
    }
    anvil.rocks = anvil.rocks.filter((rock) => now - rock.at < ROCK_WARN + ROCK_DUST);
  }

  function updateCollapse() {
    const anvil = game.anvil;
    const left = collapseLeft(anvil);
    const people = below().filter((actor) => actor.human);
    // Все выбрались — шахту заваливает, форт падает
    if (!people.length) {
      startFall();
      return;
    }
    if (left <= 0) {
      state.ended = true;
      anvil.rocks = [];
      api.fail(text("tunnel.lost"), 2.5);
      underFx(() => {
        for (const actor of people) {
          if (!actor.alive) continue;
          shakeScreen(16, actor);
          playSound("archFall", actor);
          damageActor(actor, actor.health + 99, null, { x: 0, y: 1 }, 0);
        }
      });
      return;
    }
    if (mission.time >= state.nextQuake) {
      state.nextQuake = mission.time + QUAKE_EVERY * (0.7 + Math.random() * 0.6);
      for (const actor of people) {
        shakeScreen(5 + Math.random() * 4, actor);
        playSound("quake", actor);
      }
    }
    if (!state.hurry && left <= HURRY_AT) {
      state.hurry = true;
      api.say({ from: CAST.bor, text: text("tunnel.hurry"), urgent: true });
    }
    updateRocks();
  }

  function startFall() {
    const anvil = game.anvil;
    anvil.fallAt = game.elapsed;
    anvil.rocks = [];
    state.fallStart = mission.time;
    // Внизу никого: союзники выезжают у шахты, враги остаются под завалом
    for (const actor of below()) {
      if (actor.team === 0 && actor.kind === "tank") {
        actor.layer = 0;
        api.place(actor, mouth.x, mouth.y + 90);
      } else if (actor.alive) {
        actor.disposable = true;
        actor.alive = false;
      }
    }
    if (mouth) {
      for (let index = 0; index < 4; index += 1) sparks(mouth.x + (index - 1.5) * 26, mouth.y, "#c9a06a", 16, 240);
      shakeScreen(12, mouth);
      playSound("archFall", mouth);
    }
    const fort = game.boss;
    if (fort && fort.bossState) fort.bossState.asleep = "never"; // больше не стреляет
    game.controlsLocked = true;
    if (fort) game.cameraFocus = { x: fort.x, y: fort.y + 150, r: 460, solo: true };
    api.say({ from: CAST.gaika, text: text("tunnel.out"), urgent: true });
  }

  function updateFall() {
    const fort = game.boss;
    if (!fort) return;
    const time = mission.time - state.fallStart;
    if (!state.rumble && time >= 0.7) {
      state.rumble = true;
      shakeScreen(12, fort);
      playSound("quake", fort);
      playSound("avalanche", fort);
    }
    while (state.booms < FALL_BOOMS.length && time >= FALL_BOOMS[state.booms]) {
      state.booms += 1;
      const angle = Math.random() * Math.PI * 2;
      const distance = 60 + Math.random() * 110;
      const x = fort.x + Math.cos(angle) * distance;
      const y = fort.y + Math.sin(angle) * distance * 0.8;
      explosion(x, y, "#ff8a3d", 1.1 + Math.random() * 0.5);
      shakeScreen(8, fort);
      playSound("explosion", { x, y });
    }
    if (!state.generators && time >= FALL_GENERATORS) {
      state.generators = true;
      for (const generator of (fort.bossState && fort.bossState.generators) || []) {
        if (!generator.alive) continue;
        explosion(generator.x, generator.y, "#ff8a3d", 1.3);
        playSound("barrelBlast", generator);
        generator.alive = false;
      }
    }
    if (time >= FALL_END) {
      state.ended = true;
      for (let index = 0; index < 5; index += 1) {
        const angle = index * 1.26;
        explosion(fort.x + Math.cos(angle) * 70, fort.y + Math.sin(angle) * 55, "#ffb347", 1.8);
      }
      shakeScreen(18, fort);
      playSound("barrelBlast", fort);
      fort.domed = false;
      fort.alive = false; // задание boss видит это и объявляет победу
    }
  }

  return {
    update() {
      const anvil = game.anvil;
      if (!anvil || state.ended) return;
      if (anvil.collapseAt == null) {
        let mask = 0;
        pillars.forEach((pillar, index) => {
          if (pillar.alive) mask |= 1 << index;
        });
        if (mask !== anvil.mask) {
          pillars.forEach((pillar, index) => {
            if (!(anvil.mask & (1 << index)) || pillar.alive) return;
            shakeScreen(9, pillar);
            playSound("archFall", pillar);
          });
          anvil.mask = mask;
          setPillarWalls(mask, pillars);
        }
        if (!mask) startCollapse();
        return;
      }
      if (anvil.fallAt == null) updateCollapse();
      else updateFall();
    },
    chips() {
      const anvil = game.anvil;
      if (!anvil || anvil.fallAt != null) return [];
      const left = collapseLeft(anvil);
      if (left != null) return [{ text: text("tunnel.chip")(Math.ceil(left)), color: left <= HURRY_AT ? "#ff5d6a" : "#ffb347" }];
      if (!mission.events.has("anvilCave")) return [];
      const standing = pillars.filter((pillar) => pillar.alive).length;
      return [{ text: text("tunnel.pillars")(standing, pillars.length), color: "#c9d3e0" }];
    },
    markers() {
      const anvil = game.anvil;
      if (!anvil || anvil.collapseAt == null || anvil.fallAt != null || !mouth) return [];
      return [{ x: mouth.x, y: mouth.y, color: "#ffd15f", label: "⬆", goal: true }];
    }
  };
}
