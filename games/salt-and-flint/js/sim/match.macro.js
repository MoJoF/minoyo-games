// Матч целиком: собирает правила из соседних файлов и даёт наружу три вещи: команды, шаг и чтение состояния.
// Состояние (match.state) — обычные данные без ссылок и функций: его можно сохранить и отправить по сети.
import { MOOD, RULES, SUPPLY, TREE_WOOD } from '../data/rules.js';
import { MAPS } from '../data/maps.js';
import { createCommands } from './commands.js';
import { separate } from './movement.js';
import { guardStep, settlementStep } from './settlement.js';
import { soldierStep, squadStep, supplyStep } from './soldiers.js';
import { buildTerrain } from './terrain.js';
import { assignWork, villagerStep } from './villagers.js';
import { freshMemory } from './vision.js';
import { createWorld, newBuilding } from './world.js';

const LOOK = 6;             // раз в столько шагов пересчитывается обзор

/** Один человек против одного командира: так начинаются проверки и первый показ карты. */
export const duel = (who = null) => [{ who: null, team: 0 }, { who, team: 1 }];

/**
 * Начальное состояние матча.
 * @param {string} mapId - Имя карты из js/data/maps.js.
 * @param {number} seed - Зерно случайности.
 * @param {{ who: string|null, team: number }[]} [slots] - Кто играет: командир из data/commanders.js или null, если стороной правит человек. Первая сторона — игрок.
 * @param {string} [level] - Сложность командиров.
 * @returns {object} Состояние для createMatch.
 */
export function newMatch(mapId, seed, slots = duel(), level = 'normal') {
  const map = MAPS[mapId], terrain = buildTerrain(map), teams = [...new Set(slots.map((o) => o.team))].sort((a, b) => a - b);
  const s = {
    map: mapId, level, tick: 0, rng: seed | 0, nextId: 1, over: null, trees: Object.fromEntries(terrain.trees.map((c) => [c, TREE_WOOD])),
    sides: slots.map(({ who, team }) => ({ team: teams.indexOf(team), who, stock: { ...RULES.start }, made: {}, killed: 0, lost: 0, squads: 0, mood: MOOD.start, tax: 1, ration: 1, owed: 0, grow: 0, alarm: 0, out: false, brain: null })),
    teams: teams.map(() => freshMemory(map.size)), buildings: [], units: [], squads: [], shots: [],
  };
  slots.forEach((o, side) => s.buildings.push(newBuilding(s.nextId++, 'keep', side, map.starts[side].x, map.starts[side].y, true)));
  const w = createWorld(s, terrain, () => {});
  slots.forEach((o, side) => { for (let i = 0; i < RULES.villagers; i++) w.settle(side); w.muster(s.buildings[side], 'spearman', RULES.squadSize); });
  w.look(); return s;
}

/**
 * Оживляет состояние матча.
 * @param {object} s - Состояние из newMatch или из проверенного сохранения. Меняется на месте.
 * @param {(event: string, payload: object) => void} [emit] - Куда сообщать о событиях.
 * @param {(w: object, side: number, hands: { command: Function, place: Function }) => void} [think] - Ход командира: зовётся каждый шаг для каждой стороны, у которой есть who.
 */
export function createMatch(s, emit = () => {}, think = () => {}) {
  const terrain = buildTerrain(MAPS[s.map]), w = createWorld(s, terrain, emit), { command, place } = createCommands(w), sides = s.sides.map((o, i) => i);
  /** Сторона потеряла штаб: её люди расходятся, постройки остаются. */
  function fall(side) {
    s.sides[side].out = true; s.units = s.units.filter((u) => u.side !== side); s.squads = s.squads.filter((q) => q.side !== side); s.shots = s.shots.filter((a) => a.side !== side);
    for (const b of s.buildings) if (b.side === side) { b.queue = []; b.mend = false; } w.index(); emit('side:fell', { side });
  }
  function finish() {
    for (const side of sides) if (!s.sides[side].out && !w.keep(side)) fall(side);
    const alive = new Set(sides.filter((side) => !s.sides[side].out).map((side) => s.sides[side].team)); if (alive.size > 1) return;
    s.over = { winner: alive.size ? [...alive][0] : -1 }; emit('match:over', s.over);
  }

  function step() {
    if (s.over) return;
    s.tick++; for (const u of s.units) { u.px = u.x; u.py = u.y; }
    w.index(); const alive = sides.filter((side) => !s.sides[side].out);
    if (s.tick % LOOK === 0) w.look();
    for (const side of alive) if ((s.tick + side) % 10 === 1) assignWork(w, side);
    for (const side of alive) if (s.sides[side].who) think(w, side, { command: (order) => command(side, order), place: (kind, x, y) => place(kind, x, y, side) });
    if (s.tick % 5 === 0) for (const q of s.squads) squadStep(w, q);
    if (s.tick % 20 === 0) for (const q of s.squads) supplyStep(w, q);
    for (const u of [...s.units]) if (u.hp > 0) { if (u.kind === 'villager') villagerStep(w, u); else soldierStep(w, u); }
    for (const b of s.buildings) if (!s.sides[b.side].out) guardStep(w, b);
    for (const a of s.shots) if (--a.left <= 0) w.land(a);
    s.shots = s.shots.filter((a) => a.left > 0);
    separate(w);
    s.units = s.units.filter((u) => u.hp > 0); s.buildings = s.buildings.filter((b) => b.hp > 0); w.index();
    s.squads = s.squads.filter((q) => w.hasCrew(q.id) || s.buildings.some((b) => b.queue.some((o) => o.squad === q.id)) || s.units.some((u) => u.enlist?.squad === q.id));
    finish(); if (!s.over) for (const side of alive) if (!s.sides[side].out) settlementStep(w, side);
    w.index();
  }

  w.look();
  return {
    get state() { return s; }, grid: w.grid, terrain, step, world: w, command, place,
    unit: w.unit, building: w.building, squad: w.squad, members: w.members, foe: w.foe, zones: (side) => w.view(side).zones(),
    /** Обзор стороны: now — видимые клетки, memory — виденное раньше и чужие постройки. */
    view: w.view, supplied: SUPPLY,
  };
}
