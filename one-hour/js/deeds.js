// Соседи: что происходит на каждом этаже с четвёртого по девятый и на обратной дороге. Обстановка — в floors.js, слова — в texts.js.
// У места бывают: begin — расставить всех, step — что идёт само, offer и act — что сделает кнопка (undefined — решай как обычно, null — ничего),
// task — что писать сверху, idle — куда идти ботам, когда рояль не нужен.
import { ground, level } from './levels.js';
import { anyone, chat, cry, emit, mutter, once, song } from './say.js';
import { bodies, inside, lid, momAt, out, pianoCircles, push, slick, sofaAt, stroll, walls } from './sim.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), near = (m, [x, y], r) => Math.hypot(m.x - x, m.y - y) < r, speed = (p) => Math.hypot(p.vx, p.vy);
export const npc = (s, id) => s.npc.find((q) => q.id === id);
const add = (s, id, look, [x, y], a = Math.PI / 2, more = {}) => { const q = { id, look, x, y, a, step: 0, r: 0, ...more }; s.npc.push(q); return q; }, drop = (s, id) => { s.npc = s.npc.filter((q) => q.id !== id); };
/** Идти к точке. Тот, об кого бьются (r > 0), сквозь рояль не ходит. true — пришёл. */
function walk(s, q, [x, y], v, dt) {
  const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy); q.go = 0; if (d < 1.5) return true; const k = Math.min(1, (v * dt) / d), nx = q.x + dx * k, ny = q.y + dy * k;
  if (q.r && pianoCircles(s.piano).some(([a, b]) => { const e = Math.hypot(nx - a, ny - b); return e < q.r + 9 && e < Math.hypot(q.x - a, q.y - b); })) { q.wait = (q.wait || 0) + dt; return false; } q.wait = 0; q.x = nx; q.y = ny; q.a = Math.atan2(dy, dx); q.step += v * dt; q.go = 1; return false;
}
/** Свободная точка рядом с роялем: сюда спрыгивает кот. */
function beside(s, L) { const p = s.piano, all = walls(s, L); for (let i = 0; i < 12; i++) { const a = p.a + Math.PI / 2 + i * 2.6, x = p.x + Math.cos(a) * 36, y = p.y + Math.sin(a) * 36; if (L.floors.some((f) => x > f.x0 + 6 && x < f.x1 - 6 && y > f.y0 + 6 && y < f.y1 - 6) && all.every((b) => !out(x, y, 7, b)) && Math.abs(ground(L, x, y) - p.z) < 22) return [x, y]; } return [p.x, p.y]; }

/** Кот спрыгнул. */
function leap(s) { const c = s.cat, [x, y] = beside(s, level(s.place)); emit(s, 'meow'); if (c.item !== undefined) { Object.assign(s.items[c.item], { hid: 0, x, y }); s.cat = null; } else Object.assign(c, { on: 0, x, y, t: 0 }); }
/** Кот на крышке: ходит туда-сюда и чуть кренит рояль. Рояль опрокинули — спрыгнул. */
export function aside(s, p, dt) {
  const c = s.cat; c.t += dt; if (c.on) { const want = Math.floor(c.t / 3.4) % 2 ? 8 : -7; c.walk = Math.abs(want - c.y) > 0.6 ? 1 : 0; c.y += clamp(want - c.y, -9 * dt, 9 * dt); if (!p.over) p.tv += c.y * 0.07 * dt; if (p.over) leap(s); }
  else if (p.over || speed(p) > 20 || s.sofa?.go) c.t = 0; else if (c.t > 3) { Object.assign(c, { on: 1, y: 0, t: 0 }); emit(s, 'meow'); }
}
/** Хозяйка идёт следом за роялем по его же пути и держится поодаль. */
export function trail(s, p, L, dt) {
  if (s.f.ride) return; let h = npc(s, 'host'); if (!h) { const [x, y] = L.spawn[0]; h = add(s, 'host', 'host', [x, y]); s.path = []; } if (h.busy) return; const way = (s.path ||= []), last = way.at(-1) || [h.x, h.y]; if (Math.hypot(p.x - last[0], p.y - last[1]) > 12) { way.push([p.x, p.y]); if (way.length > 14) way.shift(); }
  const d = Math.hypot(h.x - p.x, h.y - p.y); h.go = 0; if (d > 62 && way.length > 1) { if (walk(s, h, way[0], d > 110 ? 74 : 48, dt)) way.shift(); } else if (d < 42) { const k = (30 * dt) / (d || 1); h.x += (h.x - p.x) * k; h.y += (h.y - p.y) * k; for (const b of walls(s, L)) { const o = !b.low && out(h.x, h.y, 5, b); if (o) { h.x += o[0] * o[2]; h.y += o[1] * o[2]; } } } if (!h.go) h.a = Math.atan2(p.y - h.y, p.x - h.x);
}

// ---------------------------------------------------------------- дед за роялем
export const BEAT = 30 / 132, PHRASE = 24;   // восьмая его вальса в секундах; сколько восьмых в одной фразе
/** Где деду сесть, или null, если к клавишам не подойти. */
function stool(s, L) { const p = s.piano, at = inside(p, -40, 0); return !p.over && Math.abs(p.pitch) < 0.05 && Math.abs(p.roll) < 0.05 && Math.abs(ground(L, ...at) - p.z) < 5 && walls(s, L).every((b) => b.low || !out(...at, 6, b)) ? at : null; }
function maestro(s, p, L, dt, from, end) {
  const q = npc(s, 'ded') || add(s, 'ded', 'ded', L.ded.home), g = (s.play ||= { i: from, t: 0, rest: 0, miss: 0 }), at = stool(s, L); s.door = clamp(s.door + 2 * dt, 0, 1); q.go = 0;
  if (!at) { q.sit = 0; s.mute = 0; g.i -= g.i % PHRASE; if ((g.bad = (g.bad || 0) + dt) > 5 && !p.over && !s.talk.length) { chat(s, 'dedTurn', 0); g.bad = -6; } return; } g.bad = Math.min(0, g.bad || 0);
  if (!q.sit) {   // обходит рояль, а не лезет сквозь него
    const c = Math.cos(p.a), d = Math.sin(p.a), dx = q.x - p.x, dy = q.y - p.y, u = dx * c + dy * d, v = -dx * d + dy * c, e = v < 0 ? -1 : 1, to = u > -34 && Math.abs(v) < 26 ? inside(p, u, e * 30) : u > -37 ? inside(p, -44, e * 32) : at;
    if (Math.hypot(q.x - at[0], q.y - at[1]) < 3) { q.sit = 1; g.rest = 1.6; emit(s, 'sit'); chat(s, 'dedSit'); } else if (walk(s, q, to, 40, dt) && to === at) q.sit = 1; return;
  }
  [q.x, q.y] = at; q.a = p.a; s.mute = 1; if (g.rest > 0) { g.rest -= dt; q.play = 0; g.t = 0; return; }
  const held = s.men.some((m) => m.slot >= 0), bad = Math.abs(p.tip) > 0.3 || speed(p) > 24; if (bad || !held) { g.i -= g.i % PHRASE; g.rest = 1.7; g.miss++; emit(s, 'oops'); if (!s.talk.length) chat(s, held ? 'dedBreak' : 'dedSit', held ? g.miss % 3 : 0); return; }
  q.play = 1; g.t += dt; while (g.t >= BEAT) {
    g.t -= BEAT; emit(s, 'key', { i: g.i }); const bar = Math.floor(g.i / 6); if (g.i % 6 === 0) { p.tv += (bar % 2 ? -1 : 1) * (0.42 + (bar >> 2) * 0.17) / (1 + g.miss * 0.22); if (bar % 3 === 1) mutter(s, anyone(s, bar), 'ded'); }   // играет с душой, и рояль ходит ходуном
    if (++g.i >= end) { q.sit = q.play = 0; s.f.played = 1; s.mute = 0; emit(s, 'done'); return; }
  }
}
function bow(s, L, dt) { const q = npc(s, 'ded'); if (q && s.talk.every((t) => t.key !== 'dedEnd') && walk(s, q, L.ded.home, 34, dt)) drop(s, 'ded'); s.door = clamp(s.door + (q ? 2 : -2) * dt, 0, 1); }

// ---------------------------------------------------------------- тишина на восьмом
function listen(s, p, L, dt) {
  const v = speed(p), step = (n) => { s.noise = Math.min(1.05, s.noise + n); };
  if (v > 15) step((v - 15) * 0.014 * dt); for (const m of s.men) if (m.slot < 0 && !m.tip && !m.bot && Math.hypot(m.mx, m.my) > 0.75) step(0.1 * dt); if (s.hits > (s.heard ?? s.hits)) step(0.4); s.heard = s.hits; if (p.over === 1) step(0.9 * dt);
  const c = pianoCircles(p); for (const i of s.items) { if (i.kind !== 'duck' || i.held !== -1) continue; i.t = Math.max(0, (i.t || 0) - dt); if (i.t > 0) continue; const roll = v > 3 && c.find(([x, y]) => Math.hypot(x - i.x, y - i.y) < 9), foot = !roll && s.men.find((m) => m.slot < 0 && !m.bot && !m.tip && Math.hypot(m.mx, m.my) > 0.2 && near(m, [i.x, i.y], 6)); if (!roll && !foot) continue; i.t = 1.6; emit(s, 'quack'); step(0.34); const o = roll || [foot.x, foot.y], d = Math.hypot(i.x - o[0], i.y - o[1]) || 1; const to = { x: i.x + ((i.x - o[0]) / d) * 12, y: i.y + ((i.y - o[1]) / d) * 12 }; if (walls(s, L).every((b) => !out(to.x, to.y, 4, b))) Object.assign(i, to); }
  s.noise = Math.max(0, s.noise - 0.085 * dt); const q = npc(s, 'nan');
  if (s.lull > 0) { s.lull -= v > 9 ? 0 : dt; walk(s, q, L.nan.spot, 40, dt); if (s.lull <= 0) emit(s, 'snore'); } else { if (walk(s, q, L.nan.home, 30, dt)) q.a = Math.PI / 2; if (s.noise >= 1) { const k = (s.woke = (s.woke || 0) + 1) - 1; s.lull = 5; s.noise = 0.35; emit(s, 'wake'); cry(s, 'hushWake', (k * 2) % 6); s.talk.push({ key: 'hushWake', i: ((k * 2) % 6) + 1, t: 0, who: 0 }); } }
}

// ---------------------------------------------------------------- диван
/**
 * Проход узкий, назад никто не сдаёт. Встретили рояль — встали. Днём сперва садятся отдохнуть, пока не поторопят; вечером дорогу уже знают.
 * Потом идут напролом (go): по головам и по крышке рояля. От каждого шага он качается; накренился сильно — замирают и ждут, пока выровняют.
 */
const SWAY = 0.34;   // насколько рояль качает от шага
function couch(s, p, L, dt) {
  const { way, rest } = L.sofa, q = s.sofa, f = s.f; if (!q || q.st === 'rest') return; const day = rest > 0, on = q.go && sofaAt(q).some((b) => lid(p, b.x, b.y) > 0.3);
  if (!q.go && (q.wait > 0.5 || (day && q.leg > 2))) { if (day) { q.st = 'rest'; q.pokes = 0; s.talk = []; chat(s, 'sofaRest'); song(s, 1); emit(s, 'put'); } else { q.go = 1; chat(s, 'sofa2Over'); } return; }
  if (on && !q.on) { q.on = 1; if (day) { s.talk = []; chat(s, 'sofaOver'); } if (s.cat?.on) leap(s); } if (q.on && !on && !f.passed) { f.passed = 1; chat(s, day ? 'sofaGo' : 'sofa2Go'); }
  const lying = p.over && !on && sofaAt(q).some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 52), shaky = on && !p.over && Math.abs(p.tip) > 0.3; if (q.go && (lying || shaky)) { q.moving = 0; q.idle = (q.idle || 0) + dt; if (q.idle > 1 && !s.talk.length) { q.idle = -6; chat(s, 'sofaWait', lying ? 2 : s.n % 2); } return; }
  const was = Math.floor(q.step / 9); push(s, p, q, way[q.leg], dt, () => { q.leg++; if (q.leg === way.length) { s.sofa = null; f.passed = 1; } }, { at: sofaAt, v: on ? 21 : 34, turn: 1.7, words: 'sofaWait', free: !!q.go });
  const n = Math.floor(q.step / 9); if (on && n !== was) { emit(s, 'stomp', { i: n }); if (!p.over) p.tv += (n % 4 < 2 ? 1 : -1) * SWAY; if (n % 6 === 0) mutter(s, anyone(s), 'feet', n % 12 === 0); }
}

const loaded = (p, L) => !p.over && p.z > 14 && pianoCircles(p).every(([x]) => x > L.load.x0 + 4 && x < L.load.x1);
const drinks = (s) => { const all = s.men.filter((m) => !m.bot); return all.length > 0 && all.every((m) => m.tea); };

export const FLOORS = {
  ded: {
    begin(s) { if (s.f.played) s.play = null; },
    step(s, p, L, dt) { const f = s.f; if (s.t > 1) chat(s, 'dedStart'); if (p.z > 46 && p.y < 90 && once(s, 'met')) { song(s, 0); emit(s, 'door'); s.talk = []; chat(s, 'dedOut'); } if (f.met && !f.played) { if (s.talk.every((t) => t.key !== 'dedOut')) { maestro(s, p, L, dt, 0, 96); if (f.played) { s.talk = []; chat(s, 'dedEnd'); song(s, 1); } } else { npc(s, 'ded') || add(s, 'ded', 'ded', L.ded.home); s.door = clamp(s.door + 2 * dt, 0, 1); } } else if (f.played) bow(s, L, dt); if (p.z > 80) chat(s, 'dedExit'); },
    task: (s) => (!s.f.met ? 'dedUp' : s.f.played ? 'go5' : stool(s, level(s.place)) ? 'dedHold' : 'dedKeys'),
  },
  flood: {
    begin(s, L) { s.wet = s.f.valve ? 0.12 : 1; add(s, 'mop', 'mop', L.mop.way[0], 0, { r: 6, leg: 1, mop: 1 }); if (s.f.cat) { const i = s.items.find((q) => q.kind === 'cat'); i.hid = 1; s.cat = { on: 1, item: i.id, y: 0, t: 0 }; } },
    step(s, p, L, dt) {
      const f = s.f; if (s.t > 1) chat(s, 'floodStart'); mopping(s, L, dt); if (p.z > 3 && once(s, 'rise')) song(s, 0); if (s.t > 7 && !f.cat && s.items.some((i) => i.kind === 'cat' && i.held === -1)) chat(s, 'floodCat'); if (p.z > 44 && !f.valve) chat(s, 'floodValve'); if (f.valve) { s.wet = Math.max(0.12, s.wet - dt / 8); if (s.wet < 0.7) chat(s, 'floodDry'); }
      if (slick(s, L, p.x, p.y) > 0.5 && speed(p) > 16) mutter(s, anyone(s), 'wet'); if (p.z > 92 && f.valve) { chat(s, 'floodEnd'); if (s.cat) { const [x, y] = beside(s, L); Object.assign(s.items[s.cat.item], { hid: 0, x, y }); s.cat = null; } }
    },
    offer(s, m, L) { if (m.item >= 0 && s.items[m.item].kind === 'cat' && !s.piano.over && pianoCircles(s.piano).some(([x, y]) => near(m, [x, y], 26))) return { k: 'lid' }; if (!s.f.valve && m.item < 0 && m.slot < 0 && near(m, L.valve.at, L.valve.r)) return { k: 'valve' }; return undefined; },
    act(s, m, o) { if (o.k === 'lid') { const i = s.items[m.item]; Object.assign(i, { held: -1, hid: 1 }); m.item = -1; s.cat = { on: 1, item: i.id, y: 0, t: 0 }; emit(s, 'meow'); chat(s, 'floodLid'); if (once(s, 'cat')) song(s, 1); return true; } if (o.k === 'valve') { s.f.valve = 1; emit(s, 'valve'); return true; } return false; },
    task: (s) => { const cat = s.items.find((i) => i.kind === 'cat'); return cat.held !== -1 ? 'lid' : !s.f.cat && !cat.hid && s.piano.z < 30 ? 'cat' : s.piano.z < 44 ? 'wet' : s.f.valve ? 'go6' : 'valve'; },
  },
  sofa: {
    begin(s) { if (!s.f.passed) delete s.f.met; },
    step(s, p, L, dt) { const f = s.f; if (s.t > 1) chat(s, 'sofaStart'); if (!f.passed && p.z > 44 && once(s, 'met')) { song(s, 0); s.talk = []; chat(s, 'sofaMeet'); const [x, y] = L.sofa.way[0]; s.sofa = { x, y, a: Math.PI / 2, leg: 1, step: 0, wait: 0, st: 'go' }; } couch(s, p, L, dt); if (p.z > 80) chat(s, 'sofaEnd'); },
    offer(s, m) { const q = s.sofa, p = s.piano, far = p.z > 46 && Math.abs(p.pitch) < 0.05 && !p.over ? 100 : 18; if (q?.st === 'rest' && m.item < 0 && m.slot < 0 && sofaAt(q).some((b) => near(m, [b.x, b.y], b.r + far))) return { k: 'poke' }; return undefined; },   // торопить можно и криком из-за рояля: он загородил проход
    act(s, m, o) { if (o.k !== 'poke') return false; const q = s.sofa; emit(s, 'poke'); if (!s.talk.some((t) => t.key === 'poke')) cry(s, 'poke', Math.min(2, q.pokes)); q.pokes++; if (q.pokes >= 3) { q.st = 'go'; q.go = 1; } return true; },
    task: (s) => (s.f.passed ? 'go7' : !s.f.met ? 'sofaUp' : s.sofa?.st === 'rest' ? 'poke' : s.sofa?.go ? 'sofaBye' : 'sofaMeet'),
  },
  party: {
    begin(s, L) { const [x, y, a, b] = L.party.ring; ['bday', 'g1', 'g2', 'g3', 'g4'].forEach((look, i) => add(s, i ? `guest${i}` : 'bday', look, [x + a * Math.cos(-i * 0.5), y + b * Math.sin(-i * 0.5)], 0, { r: 5, hop: 1 })); s.ring = { a: 0, d: 1, t: 0, off: 0 }; },
    step(s, p, L, dt) {
      const g = s.ring, f = s.f, [x, y, a, b] = L.party.ring; if (s.t > 1) chat(s, 'partyStart'); if (p.z > 30 && once(s, 'met')) { song(s, 0); s.talk = []; chat(s, 'partyOut'); } g.t = Math.max(0, g.t - dt);
      if (g.off > 0) { g.off -= dt; s.mute = 1; s.npc.forEach((q, i) => { q.hop = 0; if (walk(s, q, L.party.home[i], 42, dt)) q.a = Math.atan2(p.y - q.y, p.x - q.x); }); if (g.off <= 0) { s.mute = 0; emit(s, 'scratch'); chat(s, 'partyBack', s.n % 2); } }
      else {
        g.a += g.d * 0.62 * dt; let stuck = false; s.npc.forEach((q, i) => { const u = g.a - g.d * i * 0.5, to = [x + a * Math.cos(u), y + b * Math.sin(u)]; q.hop = 1; walk(s, q, to, 56, dt); if (q.wait > 0.3) stuck = true; }); if (stuck && g.t === 0) { g.d = -g.d; g.a += g.d * 2; g.t = 1.6; }   // упёрлись в рояль — хоровод идёт обратно
        for (const m of s.men) { if (m.dance > 0 || m.free > 0 || m.down > 0) continue; const q = s.npc.find((o) => near(m, [o.x, o.y], 15)); if (!q || s.men.some((o) => o.dance > 0 && o.with === q.id)) continue; m.slot = -1; m.want = undefined; if (m.item >= 0) { s.items[m.item].held = -1; m.item = -1; } m.dance = m.bot ? 2.6 : 3.4; m.with = q.id; emit(s, 'whee'); if (!s.talk.length) chat(s, 'partyGrab', s.n % 3); mutter(s, m, 'dance', true); }
      }
      for (const m of s.men) { if (!(m.dance > 0)) continue; const q = npc(s, m.with); if (!q || !q.hop) { m.dance = 0; m.free = 3; continue; } const d = Math.hypot(q.x - x, q.y - y) || 1, tx = q.x + ((x - q.x) / d) * 13, ty = q.y + ((y - q.y) / d) * 13, k = Math.min(1, 7 * dt); m.x += (tx - m.x) * k; m.y += (ty - m.y) * k; m.a = Math.atan2(q.y - m.y, q.x - m.x); m.step += 60 * dt; }
      if (p.z > 80) chat(s, 'partyEnd');
    },
    offer(s, m, L) { return s.ring.off <= 0 && m.item < 0 && m.slot < 0 && near(m, L.box.at, L.box.r) ? { k: 'mute' } : undefined; },
    act(s, m, o) { if (o.k !== 'mute') return false; s.ring.off = 17; emit(s, 'scratch'); s.talk = []; chat(s, 'partyMute', 0); if (once(s, 'danced')) song(s, 1); for (const q of s.men) if (q.dance > 0) { q.dance = 0; q.free = 3; } return true; },
    task: (s) => (s.ring.off > 0 ? 'dash' : s.piano.z < 30 || !s.f.met ? 'partyUp' : 'mute'),
  },
  hush: {
    begin(s, L) { add(s, 'nan', 'nan', L.nan.home, Math.PI / 2, { r: 5, tss: 1 }); s.lull = 0; },
    step(s, p, L, dt) { if (s.t > 1) chat(s, 'hushStart'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (p.z > 8) chat(s, 'hushDuck'); listen(s, p, L, dt); if (p.z > 49 && p.x < 280 && once(s, 'half')) song(s, 1); if (p.z > 80 && !(s.woke > 2)) chat(s, 'hushEnd'); },
    task: (s) => (s.lull > 0 ? 'lull' : s.piano.z > 49 && s.piano.x < 300 ? 'go9' : 'hush'),
  },
  top: {
    begin(s, L) { const f = s.f; delete f.tea; add(s, 'host', 'host', f.shoes ? L.host.aside : L.host.in, 0, { r: f.shoes ? 0 : 8 }); if (f.shoes) for (const m of s.men) m.socks = 1; if (f.placed && !f.turn) s.play = { t: 0 }; },
    step(s, p, L, dt) {
      const f = s.f, h = npc(s, 'host'); if (s.t > 1) chat(s, 'topStart'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (p.z > 20) chat(s, 'topDoor');
      if (!f.shoes) { const all = s.men.filter((m) => !m.bot); if (all.length && all.every((m) => m.socks)) { f.shoes = 1; h.r = 0; s.talk = []; chat(s, 'topIn'); } } if (f.shoes) for (const m of s.men) if (m.bot || m.x < 214) m.socks = 1;
      if (f.shoes && !f.placed) { if (walk(s, h, L.host.aside, 40, dt)) h.a = Math.atan2(p.y - h.y, p.x - h.x); s.still = near(p, L.rug, 22) && speed(p) < 6 && !p.over ? (s.still || 0) + dt : 0; if (s.still > 0.7) { f.placed = 1; s.play = { t: 0 }; for (const m of s.men) { m.slot = -1; m.want = undefined; } p.vx = p.vy = p.w = 0; emit(s, 'done'); s.talk = []; chat(s, 'topPlaced'); song(s, 1); } }
      if (f.placed && !f.turn) {   // чай, звонок и то, ради чего всё затевалось
        const g = s.play; if (!f.tea) { if (s.men.some((m) => m.tea)) g.t += dt; if (g.t > 4 && (drinks(s) || g.t > 20)) { f.tea = 1; g.t = 0; } else if (walk(s, h, L.host.table, 40, dt)) h.a = Math.PI; }
        else { g.t += dt; if (!g.ring) { g.ring = 1; emit(s, 'ring'); } if (walk(s, h, L.host.phone, 46, dt)) { h.a = -Math.PI / 2; h.phone = 1; if (!g.said && g.t > 2.5) { g.said = 1; s.talk = []; chat(s, 'topRing'); } else if (g.said === 1 && !s.talk.length) { g.said = 2; chat(s, 'topTurn'); } else if (g.said === 2) { h.phone = 0; h.a = Math.atan2(150 - h.y, 90 - h.x); if (!s.talk.length) { f.turn = 1; s.path = []; s.men.forEach((m) => mutter(s, m, 'sad', true)); } } } }
      }
      if (f.turn) trail(s, p, L, dt);
    },
    offer(s, m, L) { const f = s.f; if (!f.shoes && !m.socks && m.slot < 0 && near(m, L.shoes.at, L.shoes.r)) return { k: 'shoes' }; if (f.placed && !f.turn) return !m.tea && near(m, L.tea.at, L.tea.r) ? { k: 'tea' } : null; return undefined; },
    act(s, m, o) { if (o.k === 'shoes') { m.socks = 1; emit(s, 'take'); return true; } if (o.k === 'tea') { m.tea = 1; emit(s, 'sip'); chat(s, 'topTea'); return true; } return false; },
    idle: (s, m) => (s.f.placed && !s.f.turn ? [84 + m.look * 13, 214 + (m.look % 2) * 12] : null),
    task: (s) => { const f = s.f; return f.turn ? 'topOut' : f.tea ? 'ring' : f.placed ? 'tea' : f.shoes ? 'rug' : s.piano.z > 20 ? 'shoes' : 'topUp'; },
  },

  hush2: {
    begin(s, L) { add(s, 'nan', 'nan', L.nan.home, Math.PI / 2, { r: 5, tss: 1 }); s.lull = 0; s.play = { n: 0 }; },
    step(s, p, L, dt) { const f = s.f; if (s.t > 1) chat(s, 'hush2Start'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (f.asleep) listen(s, p, L, dt); else if (s.play.n >= 8) { f.asleep = 1; s.talk = []; chat(s, 'hush2Sleep'); emit(s, 'snore'); } },
    offer(s, m) { return !s.f.asleep && !s.piano.over && m.item < 0 && near(m, inside(s.piano, -34, 0), 26) ? { k: 'play' } : undefined; },
    act(s, m, o) { if (o.k !== 'play') return false; emit(s, 'lull', { i: s.play.n++ }); return true; },
    task: (s) => (!s.f.asleep ? 'lullaby' : s.lull > 0 ? 'lull' : 'home'),
  },
  party2: { step(s, p) { if (s.t > 1) chat(s, 'party2Start'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (p.z < 24) chat(s, 'party2End'); }, task: (s) => (s.piano.z > 40 ? 'lazy' : 'home') },
  sofa2: {
    step(s, p, L, dt) { const f = s.f; if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (s.t > 2 && !f.passed && !s.sofa) { chat(s, 'sofa2Meet'); const [x, y] = L.sofa.way[0]; s.sofa = { x, y, a: Math.PI, leg: 1, step: 0, wait: 0, st: 'go' }; } couch(s, p, L, dt); },
    task: (s) => (!s.f.passed && s.sofa?.go ? 'sofaBye' : 'home'),
  },
  flood2: { begin(s, L) { s.wet = 0.5; add(s, 'mop', 'mop', L.mop.way[1], 0, { r: 6, leg: 0, mop: 1 }); }, step(s, p, L, dt) { mopping(s, L, dt); if (s.t > 1) chat(s, 'flood2Start'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (slick(s, L, p.x, p.y) && speed(p) > 16) mutter(s, anyone(s), 'wet'); if (p.z < 10) chat(s, 'flood2End'); }, task: () => 'home' },
  ded2: {
    begin(s, L) { if (!s.f.played) add(s, 'ded', 'ded', L.ded.home); s.door = 1; },
    step(s, p, L, dt) { const f = s.f; if (s.t > 1) chat(s, 'ded2Start'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (!f.played && s.t > 4) { maestro(s, p, L, dt, 48, 96); if (f.played) { s.talk = []; chat(s, 'ded2End'); song(s, 1); } } else if (f.played) bow(s, L, dt); },
    task: (s) => (s.f.played ? 'home' : stool(s, level(s.place)) ? 'encore' : 'dedKeys'),
  },
  pram2: {
    step(s, p, L, dt) { const f = s.f; if (s.t > 1) chat(s, 'pram2Start'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (!f.gone && !s.mom && p.z < 54) { emit(s, 'door'); s.talk = []; chat(s, 'pram2Out'); stroll(s, p, L, dt); } else if (s.mom) stroll(s, p, L, dt); if (f.gone) chat(s, 'pram2End'); s.door = clamp(s.door + (s.mom?.leg > 2 ? 2 : -1.6) * dt, 0, 1); },
    task: (s) => (s.f.gone || !s.mom ? 'home' : s.mom.wait > 0.8 ? 'aside' : s.piano.z < 88 && !s.mom.go ? 'upAgain' : 'pass'),
  },
  stairs2: {
    step(s, p, L, dt) { const f = s.f, h = npc(s, 'host'); if (s.t > 1) chat(s, 'stairs2Start'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (f.liftT > 0 && f.liftT < 1) { f.liftT = Math.min(1, f.liftT + dt / 5); if (h && walk(s, h, f.liftT > 0.2 ? [104, 235] : [122, 235], 60, dt) && f.liftT > 0.5) drop(s, 'host'); if (f.liftT >= 1) drop(s, 'host'); } if (p.z < 104) chat(s, 'near2'); },
    offer(s, m, L) { return !s.f.ride && m.item < 0 && m.slot < 0 && near(m, L.ride.at, L.ride.r) ? { k: 'ride' } : undefined; },
    act(s, m, o) { if (o.k !== 'ride') return false; s.f.ride = 1; s.f.liftT = 0.01; emit(s, 'ding'); s.talk = []; chat(s, 'ride'); return true; },
    task: (s) => (!s.f.ride && s.piano.z > 146 ? 'ride' : 'last'),
  },
  yard2: {
    begin(s) { add(s, 'gran', 'gran', [350, 54], Math.PI / 2); },
    step(s, p, L, dt) {
      const f = s.f, g = npc(s, 'gran'); if (s.t > 1) chat(s, 'yard2Start'); if (s.t > 1.2 && once(s, 'met')) song(s, 0); if (p.y > 118) { if (s.cat?.on && once(s, 'found')) { s.cat = null; g.cat = 1; emit(s, 'meow'); s.talk = []; chat(s, 'yard2Cat'); } if (walk(s, g, L.gran0, 30, dt)) g.sit = 1; }
      if (loaded(p, L) && !f.shut) chat(s, 'yard2In'); if (f.shut && !s.talk.length) f.bye = 1;
    },
    offer(s, m, L) { return !s.f.shut && m.item < 0 && loaded(s.piano, L) && near(m, L.load.at, L.load.r) ? { k: 'shut' } : undefined; },
    act(s, m, o) { if (o.k !== 'shut') return false; s.f.shut = 1; for (const q of s.men) { q.slot = -1; q.want = undefined; } emit(s, 'shut'); s.talk = []; chat(s, 'yard2End'); return true; },
    idle: (s, m) => (s.f.shut ? [184, 226 + m.look * 13] : null),
    task: (s) => { const L = level(s.place), p = s.piano; return s.f.shut ? 'ring' : loaded(p, L) ? 'shut' : p.x < 226 && p.y > 190 ? 'load' : 'truck'; },
  },
};
/** Сосед с тряпкой ходит туда-сюда и моет. */
function mopping(s, L, dt) { const q = npc(s, 'mop'); if (walk(s, q, L.mop.way[q.leg], 15, dt) || q.wait > 1) { q.leg = 1 - q.leg; q.wait = 0; } }
