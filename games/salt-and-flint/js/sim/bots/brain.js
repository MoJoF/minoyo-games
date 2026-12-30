// Память командира: обычные данные без ссылок, лежит в side.brain и уходит в сохранение.
import { BUILDINGS, STOCKS } from '../../data/rules.js';

export const PHASES = ['home', 'march'];
const MANY = 400;

/**
 * Память командира в начале матча.
 * @returns {object} hello — поздоровался; quiet — до какого шага молчит; step — пройдено шагов плана; mix — сколько отрядов заказано по кругу;
 * waves — сколько походов кончилось; phase — дома или в походе; wave — отряды похода; sent — сколько бойцов ушло; since — с какого шага идёт фаза;
 * rest — раньше этого шага в поход не идти; scout — отряд разведки; empty — стартовые места, где никого нет; breach — дошли ли до штаба в этом походе;
 * fail — для каких построек до какого шага не искать место; seek — незаконченный поиск места; roads — кому уже проложена дорога;
 * want — сколько чего ждёт найм: хозяйство это докупает; anti — до какого шага помнить о чужих мечниках;
 * gone — чужие постройки, по которым приказ уже не прошёл: их нет, хотя память команды их ещё рисует.
 */
export const freshBrain = () => ({ v: 1, hello: false, quiet: 0, step: 0, mix: 0, waves: 0, phase: 'home', wave: [], sent: 0, since: 0, rest: 0, scout: 0, empty: [], breach: false, fail: {}, seek: null, roads: [], want: {}, anti: 0, gone: [] });

class Bad extends Error {}
const need = (ok) => { if (!ok) throw new Bad('испорченная память командира'); };
const int = (v, lo, hi) => { need(Number.isInteger(v) && v >= lo && v <= hi); return v; };
const bool = (v) => { need(typeof v === 'boolean'); return v; };
const obj = (v) => { need(v !== null && typeof v === 'object' && !Array.isArray(v)); return v; };
const list = (v, max, hi) => { need(Array.isArray(v) && v.length <= max); return v.map((k) => int(k, 0, hi)); };

/**
 * Проверяет память из файла сохранения.
 * @param {unknown} v - То, что лежало в файле.
 * @param {{ id: number, tick: number }} limits - Наибольшие номер и шаг матча.
 * @returns {object|null} Чистая копия или null, если память испорчена.
 */
export function readBrain(v, limits) {
  try {
    const { id, tick } = limits, late = tick + 1e5, when = (x) => int(x, 0, late), o = obj(v); need(o.v === 1 && PHASES.includes(o.phase));
    const fail = {}; for (const [kind, until] of Object.entries(obj(o.fail))) { need(Object.hasOwn(BUILDINGS, kind)); fail[kind] = when(until); }
    let seek = null; if (o.seek !== null) { need(Object.hasOwn(BUILDINGS, obj(o.seek).kind)); seek = { kind: o.seek.kind, at: int(o.seek.at, 0, 1e5) }; }
    const want = {}; for (const [what, much] of Object.entries(obj(o.want))) { need(STOCKS.includes(what)); want[what] = int(much, 0, 1e5); }
    return {
      v: 1, hello: bool(o.hello), quiet: when(o.quiet), step: int(o.step, 0, MANY), mix: int(o.mix, 0, 1e6), waves: int(o.waves, 0, 1e6), phase: o.phase, wave: list(o.wave, MANY, id), sent: int(o.sent, 0, MANY), since: when(o.since), rest: when(o.rest),
      scout: int(o.scout, 0, id), empty: list(o.empty, 8, 7), breach: bool(o.breach), fail, seek, roads: list(o.roads, MANY, id), want, anti: when(o.anti), gone: list(o.gone, MANY, id),
    };
  } catch (error) { if (error instanceof Bad) return null; throw error; }
}
