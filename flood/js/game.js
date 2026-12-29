// Правила забега: кто где, вода, монеты, осыпающиеся полки, пузыри. Без экрана, звука и сети:
// step() меняет состояние и возвращает список того, что случилось.
import { HALF, TALL, JUMP, body, stepBody } from './body.js';
import { W, rows } from './level.js';
import { START, waterSpeed } from './water.js';

export const VIEW = 420;          // сколько высоты башни видно при игре на одном экране
export const COIN = 5;            // метров за монету
const CRUMBLE = 0.5, DRIFT = 75, POP = 0.8;

/**
 * Начало забега.
 *
 * @param {number} seed - Зерно башни.
 * @param {number} count - Игроков: 1 или 2.
 * @returns {object} Состояние забега.
 */
export function newRun(seed, count) {
  const players = Array.from({ length: count }, (_, i) => body(count === 1 ? W / 2 : W / 2 - 40 + i * 80, 0));
  return { seed, time: 0, water: START, players, coins: new Set(), crumble: new Map(), top: 0, camera: -40, over: false };
}

/**
 * Очки забега.
 *
 * @param {number} top - Набранная высота.
 * @param {number} coins - Сколько монет собрано.
 * @returns {{meters:number, coins:number, score:number}} Метры, монеты и очки.
 */
export const score = (top, coins) => ({ meters: Math.floor(top / 10), coins, score: Math.floor(top / 10) + coins * COIN });

const gone = (run, id) => run.time - (run.crumble.get(id) ?? Infinity) >= CRUMBLE;

/** Полки, на которые сейчас можно встать, рядом с высотой y. */
function supportsNear(run, y) {
  return rows(run.seed, y - 80, y + 40).flatMap((r) => r.plates).filter((s) => !gone(run, s.id));
}

/**
 * Один шаг забега.
 *
 * @param {object} run - Состояние из newRun(); меняется.
 * @param {Array<{x:number, jump:boolean}>} inputs - Ввод по игрокам.
 * @param {number} dt - Секунды.
 * @param {{own:number[], shared:boolean, water:boolean}} rules - own — чьи человечки считаются здесь
 *   (по сети только свой), shared — все на одном экране (ушёл за нижний край — в пузырь),
 *   water — этот браузер ведёт воду.
 * @returns {Array<{type:string, i:number}>} События: jump, boost, spring, land, coin, crumble, bubble, rescue, over.
 */
export function step(run, inputs, dt, rules) {
  const events = [];
  if (run.over) return events;
  run.time += dt;
  const list = run.players;
  for (const i of rules.own) {
    let p = list[i];
    if (!p || p.gone) continue;
    const mate = list.find((m, k) => k !== i && !m.gone && !m.bubble);
    if (p.bubble) {
      list[i] = p = floatBubble(run, p, mate, dt);
      const touched = mate && p.age > POP && Math.hypot(mate.x - p.x, mate.y - p.y) < 24;
      if (touched) {
        Object.assign(p, { bubble: false, vy: JUMP, age: 0 });
        events.push({ type: 'rescue', i });
      }
      continue;
    }
    const supports = supportsNear(run, p.y);
    if (mate) supports.push({ id: 'head', x: mate.x - HALF, w: HALF * 2, y: mate.y + TALL, kind: 'head' });
    const res = stepBody(p, inputs[i] ?? { x: 0, jump: false }, supports, dt);
    list[i] = p = res.p;
    if (res.event) events.push({ type: res.event, i });
  }
  // монеты и осыпающиеся полки задевает любой, чей бы он ни был: так у обоих по сети выходит одно и то же
  list.forEach((p, i) => {
    if (p.gone || p.bubble) return;
    for (const r of rows(run.seed, p.y - 60, p.y + 20)) {
      const c = r.coin;
      if (c && !run.coins.has(c.id) && Math.abs(c.x - p.x) < HALF + 7 && c.y > p.y - 6 && c.y < p.y + TALL + 6) { run.coins.add(c.id); events.push({ type: 'coin', i }); }
      for (const s of r.plates) {
        if (s.kind !== 'crumble' || run.crumble.has(s.id)) continue;
        if (Math.abs(p.y - s.y) < 1 && p.x + HALF > s.x && p.x - HALF < s.x + s.w) { run.crumble.set(s.id, run.time); events.push({ type: 'crumble', i }); }
      }
    }
    run.top = Math.max(run.top, p.y);
  });

  const alive = list.filter((p) => !p.gone && !p.bubble);
  const high = Math.max(...alive.map((p) => p.y), run.water);
  if (rules.water) run.water += waterSpeed(run.water, high, run.time) * dt;
  if (rules.shared && alive.length) {
    const mid = alive.reduce((sum, p) => sum + p.y, 0) / alive.length;
    run.camera = Math.max(run.camera, mid - VIEW * 0.4, high - VIEW * 0.72);
  }

  for (const i of rules.own) {
    const p = list[i];
    if (!p || p.gone || p.bubble) continue;
    const drowned = p.y < run.water - 8, left = rules.shared && p.y < run.camera - 30;
    if (!drowned && !left) continue;
    Object.assign(p, { bubble: true, vx: 0, vy: 0, on: null, age: 0 });
    events.push({ type: 'bubble', i });
  }
  // конец — когда выручить некому; по сети это решает тот, кто ведёт воду
  if (rules.water && list.every((p) => p.gone || p.bubble)) { run.over = true; events.push({ type: 'over', i: 0 }); }
  return events;
}

/** Пузырь всплывает над водой и плывёт к напарнику. */
function floatBubble(run, p, mate, dt) {
  const q = { ...p, age: p.age + dt };
  const toX = mate ? mate.x : q.x, toY = Math.max(run.water + 34, mate ? mate.y + 6 : q.y);
  const dx = toX - q.x, dy = toY - q.y, far = Math.hypot(dx, dy);
  if (far > 1) {
    const speed = Math.min(far, (far > 200 ? DRIFT * 3 : DRIFT) * dt);
    q.x += (dx / far) * speed;
    q.y += (dy / far) * speed;
  }
  return q;
}
