// Бонусы забега и награды истории (story — только там). max — сколько раз можно взять; rare — выпадает только за элиту и боссов; hero — только этой героине.
// tale — как дар звучит в истории: там вместо здоровья жизни (e.pips).
// Числовые бонусы меняют e.m (см. fresh), остальные проверяются в бою по числу взятых: has(e, 'mirror').
import { TEXT } from './text.js';

export const BOONS = {
  blade: { max: 4, on: (m) => { m.dmg += 0.15; } },
  heart: { max: 4, on: (m, e) => { if (e.pips) { e.maxHp++; e.hp = Math.min(e.maxHp, e.hp + 2); } else { e.maxHp += 25; e.hp = Math.min(e.maxHp, e.hp + 45); } } },
  wind: { max: 2, on: (m) => { m.speed += 0.1; } },
  leech: { max: 3, on: (m) => { m.leech += 4; } },
  crit: { max: 3, on: (m) => { m.crit += 0.12; } },
  stone: { max: 3, on: (m) => { m.take *= 0.88; } },
  spirit: { max: 2, on: (m) => { m.ult += 0.3; } },
  haste: { max: 3, on: (m) => { m.cd *= 0.8; } },
  hunter: { max: 2, on: (m) => { m.hunt += 0.25; } },
  echo: { max: 1 },
  thorn: { max: 1 },
  fury: { max: 1 },
  spark: { max: 2 },
  mirror: { max: 1, rare: true },
  phoenix: { max: 1, rare: true },
  storm: { max: 2, rare: true, on: (m) => { m.dmg += 0.3; m.take *= 1.1; } },
  calm: { max: 1, rare: true },

  saya: { hero: 'yaomi', story: true, max: 1 },
  tsuba: { hero: 'yaomi', story: true, max: 1 },

  dawn: { hero: 'yaomi', story: true, max: 1, on: (m) => { m.dmg += 0.2; m.ult += 0.5; } },

  // за дополнения и новые просьбы
  candle: { story: true, max: 1, on: (m, e) => { BOONS.heart.on(m, e); m.ult += 0.2; } },
  river: { story: true, max: 1, on: (m) => { m.cd *= 0.9; } },
  veil: { story: true, max: 1, on: (m) => { m.take *= 0.92; } },
  verdict: { story: true, max: 1, on: (m) => { m.hunt += 0.15; } },
  shell: { story: true, max: 1, on: (m) => { m.leech += 2; } },
  calmsteel: { story: true, max: 1, on: (m) => { m.ult += 0.15; } },
  yarn: { story: true, max: 1, on: (m) => { m.crit += 0.1; } },
  sunset: { hero: 'yaomi', story: true, max: 1 },
  noonlight: { story: true, max: 1, on: (m) => { m.ult += 0.35; } },
  flute: { story: true, max: 1, on: (m) => { m.cd *= 0.85; } },
  tea: { story: true, max: 1, on: (m) => { m.take *= 0.9; } },
  steam: { story: true, max: 1, on: (m, e) => BOONS.heart.on(m, e) },
  nameless: { story: true, max: 1, on: (m) => { m.dmg += 0.12; } },
  kite: { story: true, max: 1, on: (m) => { m.speed += 0.06; } },
  // «Лишняя чашка»
  luckyear: { story: true, max: 1, on: (m) => { m.crit += 0.1; } },
  ownname: { story: true, max: 1, on: (m, e) => { BOONS.heart.on(m, e); m.ult += 0.1; } },
  fullhouse: { story: true, max: 1, on: (m) => { m.take *= 0.9; m.dmg += 0.1; } },
  memory: { story: true, max: 1, on: (m) => { m.hunt += 0.15; } },
  calmbell: { story: true, max: 1, on: (m) => { m.cd *= 0.88; } },
  luck: { story: true, max: 1, on: (m) => { m.crit += 0.08; } },
  debtfree: { story: true, max: 1, on: (m) => { m.speed += 0.05; } },
  mitten: { story: true, max: 1, on: (m) => { m.take *= 0.94; } },

  // «Все смотрят вверх»
  summer: { story: true, max: 1, on: (m, e) => { BOONS.heart.on(m, e); m.ult += 0.2; } },
  sweet: { story: true, max: 1, on: (m) => { m.leech += 2; } },
  hooks: { story: true, max: 1, on: (m) => { m.take *= 0.95; } },
  wish: { story: true, max: 1, on: (m) => { m.cd *= 0.92; } },
  goldfish: { story: true, max: 1, on: (m) => { m.crit += 0.08; } },
  goatpath: { story: true, max: 1, on: (m) => { m.speed += 0.05; } },

  iai2: { hero: 'yaomi', max: 1 },
  petal: { hero: 'yaomi', max: 1 },
  edge: { hero: 'yaomi', max: 2, on: (m) => { m.fin += 0.8; } },
  pierce: { hero: 'luna', max: 1 },
  fan: { hero: 'luna', max: 2 },
  cluster: { hero: 'luna', max: 1 },
  reach: { hero: 'aurora', max: 2, on: (m) => { m.reach += 0.2; } },
  quake: { hero: 'aurora', max: 1 },
  guard: { hero: 'aurora', max: 1 },
  twin: { hero: 'reya', max: 1 },
  shade: { hero: 'reya', max: 1 },
  venom: { hero: 'reya', max: 2 },
};
// Имена и описания — из text.js
for (const id in BOONS) Object.assign(BOONS[id], TEXT.boons[id]);
export const freshMods = () => ({ dmg: 1, take: 1, speed: 1, cd: 1, ult: 1, crit: 0, leech: 0, hunt: 0, fin: 0, reach: 1 });
export const has = (e, id) => (e.boons && e.boons[id]) || 0;

/** Три разных бонуса на выбор; за элиту и боссов один из них редкий, один — свой у каждой героини, если остался. */
export function offerFor(e, rng, rich) {
  const free = Object.keys(BOONS).filter((id) => has(e, id) < BOONS[id].max && (!BOONS[id].hero || BOONS[id].hero === e.kind) && !BOONS[id].story), out = [];
  const draw = (list) => { const l = list.filter((id) => !out.includes(id)); if (l.length) out.push(l[Math.floor(rng() * l.length)]); };
  if (rich) draw(free.filter((id) => BOONS[id].rare));
  if (rich || rng() < 0.6) draw(free.filter((id) => BOONS[id].hero));
  while (out.length < 3) { const n = out.length; draw(free.filter((id) => !BOONS[id].rare)); if (out.length === n) break; }
  return out;
}
export function giveBoon(e, id) { const b = BOONS[id]; if (!b) return; e.boons[id] = has(e, id) + 1; if (b.on) b.on(e.m, e); }
