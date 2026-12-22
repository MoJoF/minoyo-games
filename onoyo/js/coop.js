// Игра по сети. Бой считает хозяин комнаты; у гостей тот же sim.js крутится вперёд от последнего снимка,
// поэтому свои удары видны сразу, а расхождение сглаживается. Ушёл хозяин — бой продолжает следующий.
import { step, addHero, dropHero, isPlayer } from './sim.js';

const BITS = ['run', 'block', 'atk', 'dodge', 'skill', 'ult', 'next', 'skip', 'use', 'swap', 'heal'], HOLD = 3;   // run и block держатся, остальное — нажатия
export const pack = (c) => [Math.round(c.mx * 100), Math.round(c.mz * 100), c.aim === null || c.aim === undefined ? null : Math.round(c.aim * 1000), BITS.reduce((s, k, i) => s | (c[k] ? 1 << i : 0), 0), c.pick | 0];
const num = (v, m) => (Number.isFinite(v) ? Math.max(-m, Math.min(m, v)) : 0);
export function unpack(a) {
  if (!Array.isArray(a)) a = []; let mx = num(a[0], 100) / 100, mz = num(a[1], 100) / 100; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }   // быстрее положенного не побежать
  const c = { mx, mz, aim: Number.isFinite(a[2]) ? num(a[2], 1e5) / 1000 : null, pick: num(a[4], 9) | 0 }; BITS.forEach((k, i) => { c[k] = !!(a[3] >> i & 1); }); return c;
}
const still = (c) => { const r = { ...c, pick: 0 }; BITS.forEach((k, i) => { if (i > 1) r[k] = false; }); return r; };
const blank = () => unpack([0, 0, null, 0, 0]);
const HOME = ['events', 'crumbs', 'live', 'later'];   // это нужно только хозяину
/** Мир для гостей: короткие числа втрое уменьшают текст. skip — какие части мира на этот раз не слать; убираем только их, а не одноимённое внутри бойцов и зон. */
export const snapshot = (w, skip = []) => { const o = { ...w }; for (const k of [...HOME, ...skip]) delete o[k]; return JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v)); };

/** Что случилось в истории, гость сам не посчитает: об этом рассказывает хозяин. Удары чужих героинь — те, что с by. */
const TOLD = new Set(['place', 'item', 'quest', 'gift', 'join', 'note', 'lost', 'back', 'over', 'alarm', 'jingle', 'creak', 'rice', 'lift', 'swap', 'rest', 'kindle', 'turn', 'bell', 'lit', 'shine', 'smoke', 'clear', 'go', 'forge', 'spot', 'coin', 'trail', 'call', 'again', 'cue', 'spar', 'hen', 'plop', 'bite', 'taiko', 'tick', 'clack', 'thud', 'serve', 'rip', 'toss', 'shy', 'glow', 'lamps', 'knead', 'pick', 'oops', 'shoo', 'baa', 'whistle', 'fizz', 'salute', 'crackle', 'huff']);

/** Хозяин: очередь команд каждого гостя, одна команда на шаг. */
export function createHost() {
  const q = new Map(); let n = 0, news = [], told = '';
  const of = (i) => { if (!q.has(i)) q.set(i, { list: [], last: blank(), ack: 0, quiet: 0 }); return q.get(i); };
  /** История меняется редко: её и жителей шлём, только когда есть что рассказать. */
  const rare = (w) => { const key = JSON.stringify(w.tale, (k, v) => (['time', 'kills', 'trod', 'rice'].includes(k) ? undefined : v)) + w.folk.map((o) => o.id), same = key === told; told = key; return !same ? [] : n % 60 ? ['tale', 'folk', 'blocks', 'blockKey'] : ['tale']; };
  return {
    receive(i, d) {
      const p = of(i); if (!Array.isArray(d.c) || !Number.isInteger(d.s)) return;
      d.c.slice(0, 30).forEach((c, j) => { const s = d.s + j; if (s > (p.list.length ? p.list[p.list.length - 1].s : p.ack)) p.list.push({ s, c: unpack(c) }); });
      if (p.list.length > 90) p.list.splice(0, p.list.length - 90);
    },
    forget(i) { q.delete(i); },
    /** Шаг мира: my — [место, команда]. Возвращает события шага. */
    step(w, my) {
      const I = []; I[my[0]] = my[1];
      for (const h of w.ents) {
        if (!isPlayer(h) || h.player === my[0]) continue;
        const p = of(h.player); let c = p.list.shift();
        if (!c) { p.quiet++; I[h.player] = p.last = p.quiet > 30 ? blank() : still(p.last); continue; }
        p.quiet = 0;
        if (p.list.length > 7) { const d = p.list.shift(), m = { ...d.c }; BITS.forEach((k, i) => { if (i > 1) m[k] ||= c.c[k]; }); m.pick ||= c.c.pick; c = { s: d.s, c: m }; }   // гость накопил отставание — догоняем
        p.ack = c.s; I[h.player] = p.last = c.c;
      }
      this.inputs = I; step(w, I); const ev = w.events.slice(); w.events.length = 0; news.push(...ev); return ev;
    },
    /** Раз в четыре шага — снимок для всех. */
    snap(w, my) {
      if (++n % 4) return null;
      const a = {}, l = {}; for (const [i, p] of q) { a[i] = p.ack; l[i] = pack(still(p.last)); } l[my[0]] = pack(still(my[1]));
      const e = news.filter((x) => x.by !== undefined || (w.tale && TOLD.has(x.type))); news = []; return { k: 's', a, l, e, w: JSON.parse(snapshot(w, w.tale ? rare(w) : [])) };
    },
  };
}

/** Гость: копит неподтверждённые команды и проигрывает их поверх каждого снимка. */
export function createGuest(me) {
  let seq = 0, sent = 0, wait = [], others = {}, off = new Map();
  const inputs = (c) => { const I = []; for (const i in others) I[i] = others[i]; I[me] = c; return I; };
  return {
    off,
    step(w, cmd, send) {
      const p = pack(cmd), c = unpack(p); wait.push({ s: ++seq, c, p }); if (wait.length > 90) wait.shift();
      step(w, inputs(c)); const ev = w.events.slice(); w.events.length = 0;
      if (seq % 2 === 0) { const l = wait.filter((x) => x.s > sent); if (l.length) send({ k: 'i', s: l[0].s, c: l.map((x) => x.p) }); sent = seq; }
      return ev.filter((e) => e.by === undefined || e.by === me);   // чужие удары покажет хозяин
    },
    /** Снимок хозяина: те же объекты бойцов, новые значения. Возвращает события чужих героинь. */
    apply(w, m) {
      const was = new Map(w.ents.map((e) => [e.id, e])), pos = new Map(w.ents.map((e) => [e.id, [e.x, e.z]])), at = () => `${w.depth}|${w.room.s}|${w.room.place}`, room = at();
      const N = m.w; N.ents = N.ents.map((e) => { const o = was.get(e.id); if (!o || o.kind !== e.kind) return e; for (const k in o) if (!(k in e) && !/^r[xzf]$/.test(k)) delete o[k]; return Object.assign(o, e); });
      Object.assign(w, N); w.events = [];
      others = {}; for (const i in m.l) if (+i !== me) others[i] = unpack(m.l[i]);
      const ack = m.a[me]; wait = ack === undefined ? wait.slice(-6) : wait.filter((x) => x.s > ack);
      for (const x of wait) step(w, inputs(x.c)); w.events.length = 0;
      for (const e of w.ents) { const p = pos.get(e.id), o = off.get(e.id) || [0, 0]; if (!p || room !== at()) { off.delete(e.id); continue; } const x = o[0] + p[0] - e.x, z = o[1] + p[1] - e.z; if (Math.hypot(x, z) < 2.5) off.set(e.id, [x, z]); else off.delete(e.id); }
      return (m.e || []).filter((e) => e.by !== me);
    },
    smooth(dt) { const k = Math.exp(-11 * dt); for (const [i, o] of off) { o[0] *= k; o[1] *= k; if (Math.abs(o[0]) + Math.abs(o[1]) < 0.005) off.delete(i); } },
  };
}
export { addHero, dropHero };
