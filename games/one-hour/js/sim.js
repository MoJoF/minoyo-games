// Правила: рояль, люди, предметы и дела. Без экрана и звука: одно и то же состояние s считает хозяин комнаты, рисуют все.
// Всё состояние — простой объект, его можно переслать по сети или продолжить с него на другом устройстве.
import { T } from '../texts.js';
import { FLOORS, aside, trail } from './deeds.js';
import { PLACES, ground, homeward, level } from './levels.js';
import { anyone, chat, emit, lasts, mutter, reply, song } from './say.js';

export { lineOf, spoken, words } from './say.js';

// Рояль: x — вдоль, от клавиш (−26) к хвосту (+26). Из этих кругов сложен его силуэт, r — их радиус
export const CIRCLES = [[-18, -10], [-18, 0], [-18, 10], [-4, -10], [-4, 7], [10, -10], [10, -1], [18, -10]], R = 8;
/** Где за него берутся: точка у края и какой это край: −1 — клавиши, 1 — хвост, 0 — бок. */
export const SLOTS = [[-31, -10, -1], [-31, 10, -1], [31, -9, 1], [20, 9, 1], [4, -23, 0], [-8, 23, 0]];
// Характер рояля. Он на колёсиках: разгоняется легко, а остановиться не хочет.
// PULL и HELP — сила человека и бота, HARD — с какой скорости удар считается ударом, TIP — крен, после которого уже не удержать,
// STIFF — как охотно он возвращается на ножки, FAST — быстрее этого грузчик не бежит и падает.
const INERTIA = 420, PULL = 62, HELP = 46, WALK = 64, HARD = 20, TIP = 0.52, STIFF = 13, FAST = 92, SIZE = { sled: 9, bike: 9, box: 4, brick: 0, bunny: 3, cat: 5, duck: 2, guest: 9 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), near = (a, x, y, r) => Math.hypot(a.x - x, a.y - y) < r;
export const inside = (p, x, y) => { const c = Math.cos(p.a), s = Math.sin(p.a); return [p.x + x * c - y * s, p.y + x * s + y * c]; };
export const spot = (p, i) => { const c = Math.cos(p.a), s = Math.sin(p.a), [x, y] = SLOTS[i]; return [p.x + x * c - y * s, p.y + x * s + y * c]; };

/** Новое место. team — кто играет: { id, look, bot }; hits и прочее переходит с прежнего места. */
export function begin(place, team, keep = {}) {
  const L = level(place), at = keep.at || L.start, s = {
    place, t: 0, clock: 0, piano: { x: at.x, y: at.y, a: at.a, vx: 0, vy: 0, w: 0, lift: [0, 0], z: 0, tip: 0, tv: 0, over: 0, up: 0 }, slow: 0, blame: -1, seed: keep.seed || 7, men: [], items: L.items.map((i, id) => ({ id, held: -1, ...i })), f: { ...keep.f }, door: 0, shut: 0,
    hits: keep.hits || 0, slides: keep.slides || 0, flips: keep.flips || 0, rolls: 0, work: keep.work || [0, 0, 0, 0], wait: 0, bang: 0, talk: [], ev: [], n: 0, end: 0, mom: null, npc: [], sofa: null, cat: null, wet: 0, noise: 0, mute: 0, play: null, reply: null, lines: Object.fromEntries(Object.entries(keep.lines || {}).map(([k, v]) => [k, [...v]])) };
  if (s.f.sled) Object.assign(s.items.find((i) => i.kind === 'sled') || {}, { x: 214, y: 262 });
  if (s.f.lift) s.f.liftT = 1; settle(L, s.piano); if (homeward(place)) s.cat = { on: 1, x: 0, y: 0, t: 0 }; FLOORS[place]?.begin?.(s, L); crew(s, team); return s;
}
/** Поставить рояль на пол под ним: высота и уклон. Нужно и до первого шага: заставка и титульный экран рисуют место без шагов. */
function settle(L, p) { const c = Math.cos(p.a), d = Math.sin(p.a), at = (x, y) => ground(L, p.x + x * c - y * d, p.y + x * d + y * c), a = at(-20, 0), b = at(20, 0); p.pitch = (b - a) / 40; p.roll = (at(0, 12) - at(0, -12)) / 24; p.z = (a + b) / 2; }
/** Где встать новому человеку: у начала места, а если рояль уже увезли — рядом с ним, где не зажмёт. */
function room(s, L, i, men) {
  const p = s.piano, { start } = L, all = walls(s, L), free = ([x, y]) => all.every((b) => b.low || !out(x, y, 6, b)) && pianoCircles(p).every(([a, b]) => Math.hypot(a - x, b - y) > R + 6) && bodies(s).every((q) => Math.hypot(q.x - x, q.y - y) > q.r + 6) && men.every((m) => Math.hypot(m.x - x, m.y - y) > 9);
  const ring = SLOTS.map(([x, y]) => { const k = 1 + 8 / Math.hypot(x, y), c = Math.cos(p.a), d = Math.sin(p.a); return [p.x + (x * c - y * d) * k, p.y + (x * d + y * c) * k]; }), list = Math.hypot(p.x - start.x, p.y - start.y) < 2 ? [L.spawn[i], ...L.spawn, ...ring] : [...ring, ...L.spawn]; return list.find((q) => q && free(q)) || ring[2];
}
/** Привести бригаду к составу team: пришедшие встают у рояля, ушедшие отпускают всё. */
export function crew(s, team) {
  const L = level(s.place), old = s.men; s.men = old.filter((o) => team.some((m) => m.id === o.id)); s.men = team.map((m, i) => { const was = old.find((o) => o.id === m.id); if (was) return Object.assign(was, { look: m.look, bot: !!m.bot }); const [x, y] = room(s, L, i, s.men), p = { id: m.id, look: m.look, bot: !!m.bot, x, y, a: 0, slot: -1, item: -1, n: null, mx: 0, my: 0, lift: 0, down: 0, step: 0 }; for (let j = 0; j < 40; j++) if (!shove(s, L, p, 5)) break; s.men.push(p); return p; });
  for (const i of s.items) if (i.held !== -1 && !s.men.some((m) => m.id === i.held)) i.held = -1;
}
/** Сколько будет ботов-помощников. want — сколько просили, null — как обычно: к одному приходят двое. Совсем один рояль по лестнице не поднимет. */
export const helpers = (people, want = null) => Math.max(people === 1 ? 1 : 0, Math.min(4 - people, want ?? (people === 1 ? 2 : 0)));

/** Кто что бормочет, пока ничего не случилось. */
function grumble(s, dt, speed, force) {
  reply(s, dt); s.jam = s.hug && speed < 3 && force > 40 && s.men.some((m) => m.slot >= 0 && Math.hypot(m.mx, m.my) > 0.3) ? (s.jam || 0) + dt : 0; s.hug = Math.sign(s.hug || 0) * Math.max(0, Math.abs(s.hug || 0) - dt);   // hug — сколько ещё помнить, что упёрлись: плюс — в стену, минус — в бордюр; jam — сколько уже толкаем и ни с места
  for (const m of s.men) {
    if (m.say && (m.say.t += dt) > (m.say.d || 5)) m.say = null; m.quiet = Math.max(0, (m.quiet ?? 3 + m.look * 2.3) - dt); if (m.quiet > 0 || s.t < 4 || s.talk.length || s.men.some((o) => o !== m && o.say)) continue;
    if (s.piano.over || (s.f.placed && !s.f.turn) || s.f.shut) continue;   // рояль лежит, за столом или уже в кузове — ворчать не о чем
    if (m.slot >= 0) { const pulls = Math.hypot(m.mx, m.my) > 0.3, slope = Math.hypot(s.piano.pitch || 0, s.piano.roll || 0) > 0.15; if (s.jam > 1.2) mutter(s, m, s.hug < 0 ? 'kerb' : 'stuck'); else if (pulls || slope) mutter(s, m, slope ? 'stairs' : 'pull'); }
    else if (!m.bot && Math.hypot(m.mx, m.my) < 0.1) mutter(s, m, speed > 4 && s.men.some((o) => o.slot >= 0) ? 'free' : 'idle');
  }
}

/** Мокро ли здесь и насколько. */
export const slick = (s, L, x, y) => (s.wet > 0.02 && L.wet && L.wet.some(([a, b, c, d]) => x > a && x < c && y > b && y < d) ? s.wet : 0);

/** Стены, что есть сейчас: постоянные и те, что появились по ходу дела. */
export function walls(s, L) {
  const out = L.walls.slice(); if (L.door && s.door < 0.75) out.push(L.door); if (L.near && s.f.near && !s.f.talked) out.push(L.near.wall); return out;
}
/** Вытолкнуть круг из прямоугольника: [nx, ny, глубина] или null. */
export function out(x, y, r, b) {
  const cx = clamp(x, b.x0, b.x1), cy = clamp(y, b.y0, b.y1), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy); if (d >= r) return null; if (d > 1e-6) return [dx / d, dy / d, r - d];
  const e = [[x - b.x0, -1, 0], [b.x1 - x, 1, 0], [y - b.y0, 0, -1], [b.y1 - y, 0, 1]].sort((p, q) => p[0] - q[0])[0]; return [e[1], e[2], e[0] + r];
}
export function pianoCircles(p) { const c = Math.cos(p.a), s = Math.sin(p.a); return CIRCLES.map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c, x]); }
/** Всё круглое, обо что бьются: вещи на полу, соседи, мама с коляской, диван. Когда диван идёт поверху (go), он никому не мешает. */
export function bodies(s) { const all = s.items.filter((i) => i.held === -1 && !i.hid && SIZE[i.kind] > 4).map((i) => ({ x: i.x, y: i.y, r: SIZE[i.kind], kind: i.kind })); for (const q of s.npc) if (q.r) all.push({ x: q.x, y: q.y, r: q.r, kind: 'npc', id: q.id }); if (s.sofa && !s.sofa.go) all.push(...sofaAt(s.sofa)); return s.mom ? all.concat(momAt(s.mom)) : all; }
/** Диван и двое, что его несут. */
export const sofaAt = ({ x, y, a }) => [-37, -20, 0, 20, 37].map((d) => ({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r: Math.abs(d) > 30 ? 5 : 11, kind: 'sofa' }));
/** Стоит ли точка на крышке рояля: 0 — рядом, 1 — на ней. У края растёт плавно: это шаг наверх. */
const climb = (v) => { const u = clamp(v, 0, 1); return u * u * (3 - 2 * u); };
export function lid(p, x, y) { const c = Math.cos(p.a), d = Math.sin(p.a), u = (x - p.x) * c + (y - p.y) * d, v = -(x - p.x) * d + (y - p.y) * c; return climb((7 - Math.max(Math.abs(u) - 26, Math.abs(v) - 18)) / 9); }
/** Насколько выше пола ступит тот, кто идёт напролом: по крышке рояля, а где люди — по головам. */
export function above(s, x, y) { const p = s.piano; let h = lid(p, x, y) * (p.over ? 34 : 21); for (const m of s.men.concat(s.npc)) h = Math.max(h, (m.down > 0 ? 9 : 31) * climb((12 - Math.hypot(m.x - x, m.y - y)) / 8)); return h; }
/** Коляска и мама за ней. */
export const momAt = ({ x, y, a }) => [{ x, y, r: 9, kind: 'mom' }, { x: x - Math.cos(a) * 19, y: y - Math.sin(a) * 19, r: 6, kind: 'mom' }];
/** Отодвинуть человека от стен, рояля и вещей. true — что-то мешало. */
function shove(s, L, m, r, all = walls(s, L)) {
  let hit = false; const push = (o) => { if (o) { m.x += o[0] * o[2]; m.y += o[1] * o[2]; hit = true; } };
  if (m.slot < 0) for (const [x, y] of pianoCircles(s.piano)) push(ball(m, r, x, y, R)); for (const b of bodies(s)) push(ball(m, r, b.x, b.y, b.r));
  for (const b of all) if (!b.low) push(out(m.x, m.y, r, b)); return hit;
}
export function ball(m, r, x, y, q) { const dx = m.x - x, dy = m.y - y, d = Math.hypot(dx, dy), k = r + q - d; return k > 0 ? (d > 1e-6 ? [dx / d, dy / d, k] : [1, 0, k]) : null; }

/** Что человек сделает кнопкой прямо сейчас: { k, … } или null. */
export function offer(s, m) {
  const L = level(s.place), p = s.piano; if (m.down > 0) return null; if (m.dance > 0) return { k: 'loose' }; const own = FLOORS[s.place]?.offer?.(s, m, L); if (own !== undefined) return own; if (p.over === 1 && m.slot < 0 && m.item < 0) return null; if (m.item >= 0 && s.items[m.item].kind === 'bunny' && s.mom && momAt(s.mom).some((b) => near(m, b.x, b.y, 34))) return { k: 'give' }; if (m.item >= 0) return { k: 'put' }; if (m.slot >= 0) return { k: 'drop' };
  if (L.near && s.f.near && !s.f.talked && near(m, ...L.near.at, L.near.r)) return { k: 'talk' }; if (L.call && !s.f.lift && near(m, ...L.call.at, L.call.r)) return { k: 'call' };
  if (L.door && s.door < 0.5 && near(m, ...L.door.at, L.door.r)) return { k: 'door' };
  const item = s.items.filter((i) => i.held === -1 && !i.hid).map((i) => [Math.hypot(i.x - m.x, i.y - m.y) - SIZE[i.kind], i]).sort((a, b) => a[0] - b[0])[0], slot = SLOTS.map((_, i) => i).filter((i) => !s.men.some((o) => o.slot === i)).map((i) => { const [x, y] = spot(p, i); return [Math.hypot(x - m.x, y - m.y), i]; }).sort((a, b) => a[0] - b[0])[0];
  if (item && item[0] < 12 && !(slot && slot[0] < (p.over ? 17 : item[0]))) return { k: 'take', item: item[1].id }; if (slot && slot[0] < 17) return { k: 'grab', slot: slot[1] }; return null;
}
function act(s, m) {
  const o = offer(s, m), L = level(s.place); if (!o) return; m.vx = m.vy = 0; if (o.k === 'loose') { m.dance = Math.max(0.01, m.dance - 0.7); return; } if (FLOORS[s.place]?.act?.(s, m, o, L)) return;
  if (o.k === 'give') { Object.assign(s.items[m.item], { held: -1, hid: 1 }); m.item = -1; s.f.given = 1; emit(s, 'give'); s.talk = []; chat(s, 'given'); song(s, 1); return; }
  if (o.k === 'put') { const i = s.items[m.item], c = Math.cos(m.a) * 9, d = Math.sin(m.a) * 9; const at = { x: m.x + c, y: m.y + d, slot: -1 }; i.held = -1; m.item = -1; const all = walls(s, L), r = SIZE[i.kind] || 2; for (let j = 0; j < 12; j++) { let moved = false; for (const b of all) { const q = !b.low && out(at.x, at.y, r, b); if (q) { at.x += q[0] * q[2]; at.y += q[1] * q[2]; moved = true; } } if (!moved) break; } i.x = at.x; i.y = at.y; emit(s, 'put'); }
  if (o.k === 'drop') { m.slot = -1; if (s.piano.z > 2 && s.men.every((q) => q.slot < 0)) s.blame = m.look; emit(s, 'drop'); } if (o.k === 'grab') { m.slot = o.slot; emit(s, 'grab'); } if (o.k === 'take') { m.item = o.item; s.items[o.item].held = m.id; emit(s, s.items[o.item].kind === 'cat' ? 'meow' : 'take'); if (s.items[o.item].kind === 'guest') chat(s, 'lazy', s.items[o.item].who); }
  if (o.k === 'door') { s.f.door = 1; s.shut = 4; emit(s, 'door'); chat(s, 'yardDoor'); } if (o.k === 'talk') { s.f.talked = 1; emit(s, 'door'); song(s, 1); } if (o.k === 'call') { s.f.lift = 1; emit(s, 'lift'); chat(s, 'lift'); }
}

/** Помощник: держится за рояль на другом конце и тянет туда же, куда люди, но только вдоль рояля. Поворачивает человек. */
function steady(s, m, inputs) {
  const p = s.piano, lead = s.men.filter((o) => !o.bot), boss = lead.find((o) => o.slot >= 0);
  if (m.slot < 0) { const far = boss && SLOTS[boss.slot][2] ? -SLOTS[boss.slot][2] : 1, free = SLOTS.map((q, i) => [i, q]).filter(([i]) => !s.men.some((o) => o.slot === i)).sort((a, b) => (b[1][2] === far) - (a[1][2] === far)), [i] = free[0]; m.want ??= i; if (s.men.some((o) => o !== m && o.slot === m.want)) m.want = i; const [x, y] = spot(p, m.want), d = Math.hypot(x - m.x, y - m.y); m.stuck = (m.stuck || 0) + 1; if (p.over === 1 || m.down > 0) { m.stuck = 0; return [0, 0, 0]; } if (d < 14 || m.stuck > 240) { m.slot = m.want; m.want = undefined; m.stuck = 0; } return [(x - m.x) / (d || 1), (y - m.y) / (d || 1), 0]; }
  if (p.over) return [0, 0, boss && inputs[boss.id]?.l ? 1 : 0]; const [, sy] = SLOTS[m.slot], sag = Math.abs(p.tip) > 0.16 && p.tip * sy > 0 ? 1 : 0;   // рояль кренится на нас — подпираем
  if (!boss || !(boss.mx || boss.my)) { const v = Math.hypot(p.vx, p.vy); return v > 3 ? [(-p.vx / v) * 0.5, (-p.vy / v) * 0.5, sag] : [0, 0, sag]; }
  if (SLOTS[m.slot][2] !== 0 && SLOTS[m.slot][2] === SLOTS[boss.slot][2] && !s.men.some((o) => o.bot && o.slot >= 0 && SLOTS[o.slot][2] === -SLOTS[boss.slot][2])) { m.slot = -1; m.want = undefined; return [0, 0, 0]; }   // человек перешёл на наш конец — уходим на другой
  const q = inputs[boss.id] || { x: 0, y: 0 }, c = Math.cos(p.a), d = Math.sin(p.a), along = q.x * c + q.y * d, side = SLOTS[boss.slot][2] === 0, end = SLOTS[m.slot][2];
  const low = end && Math.hypot(q.x, q.y) > 0.2 && level(s.place).walls.some((b) => b.low && pianoCircles(p).some(([x, y, lx]) => lx * end > 14 && out(x, y, R + 9, b)));
  return side ? [q.x, q.y, low || sag ? 1 : 0] : [along * c, along * d, low || sag ? 1 : 0];
}

/** Случай, одинаковый у всех, кто видит эту игру: зерно лежит в состоянии. */
const luck = (s) => (s.seed = (s.seed * 48271) % 2147483647) / 2147483647;
/**
 * Бот — живой человек, а не подпорка. Раз в несколько секунд с ним что-нибудь случается:
 * dream — задумался и не тянет, yank — дёрнул вбок, wrong — потянул не туда, drop — выпустил рояль и отошёл отдышаться.
 * От рывка и от брошенного края рояль кренится, иногда до конца: удержит тот, кто успеет подпереть просевший борт.
 * И на крен он отзывается не сразу. BOT — сколько секунд между случаями: самое малое и разброс.
 */
const BOT = [6, 9], MOODS = [['dream', 0.32, 1.6], ['yank', 0.64, 0.7], ['wrong', 0.8, 0.8], ['drop', 1, 0]];
function helper(s, m, inputs) {
  const p = s.piano, dt = 1 / 60; if (m.rest > 0) { m.rest -= dt; return [0, 0, 0]; } const rest = FLOORS[s.place]?.idle?.(s, m); if (rest) { const dx = rest[0] - m.x, dy = rest[1] - m.y, d = Math.hypot(dx, dy); return d < 5 ? [0, 0, 0] : [dx / d, dy / d, 0]; } if (m.dance > 0) return [0, 0, 0]; const [x, y, l] = steady(s, m, inputs); if (m.slot < 0 || p.over) { m.mood = ''; return [x, y, l]; }
  const moving = Math.hypot(p.vx, p.vy) > 4 || p.z > 2; if (!m.mood) { m.next ??= BOT[0] + luck(s) * BOT[1]; if (moving) m.next -= dt; if (m.next > 0) return [x, y, l && (m.late = (m.late || 0) + dt) > 0.3 ? 1 : (m.late = l ? m.late : 0, 0)]; const u = luck(s), [k, , t] = MOODS.find((q) => u <= q[1]); m.mood = k; m.left = t; m.side = luck(s) < 0.5 ? -1 : 1; m.next = undefined; if (k !== 'dream') s.blame = m.look; if (k === 'yank') p.tv += m.side * (1.2 + luck(s) * 1.5); if (k === 'drop') { p.tv += (Math.sign(SLOTS[m.slot][1]) || m.side) * (1.4 + luck(s) * 1.9); m.slot = -1; m.want = undefined; m.mood = ''; m.rest = 1.5 + luck(s) * 2; mutter(s, m, 'slip', true); emit(s, 'drop'); return [0, 0, 0]; } }
  m.left -= dt; const k = m.mood; if (m.left <= 0) m.mood = ''; if (k === 'yank') return [-Math.sin(p.a) * m.side, Math.cos(p.a) * m.side, 0]; return k === 'wrong' ? [-x, -y, 0] : [0, 0, 0];
}
/** Сбить человека с ног: всё, что держал, выпадает. */
function knock(s, m) { m.down = 1.5; m.slot = -1; m.want = undefined; if (m.item >= 0) { Object.assign(s.items[m.item], { held: -1, x: m.x, y: m.y }); m.item = -1; } emit(s, 'fall'); mutter(s, m, 'fall', true); }
/** Упавший на лестнице катится вниз до площадки. Упёрся — больше не катится и встаёт. */
function roll(L, m, dt) { const gx = (ground(L, m.x + 3, m.y) - ground(L, m.x - 3, m.y)) / 6, gy = (ground(L, m.x, m.y + 3) - ground(L, m.x, m.y - 3)) / 6, g = Math.hypot(gx, gy); if (g < 0.1 || g > 2) return false; m.x -= (gx / g) * 58 * dt; m.y -= (gy / g) * 58 * dt; m.step += 90 * dt; return true; }

/**
 * Равновесие. tip — крен вбок (плюс — правый борт ниже), tv — его скорость. До TIP рояль возвращается сам, дальше падает.
 * Кренят рывки вбок, удары и лестница поперёк, выправляет тот, кто поднимает просевший борт.
 * over: 1 — кувыркается, 2 — лежит. Поднимают лежащий все вместе, up — насколько уже подняли.
 */
function balance(s, p, dt, { side, prop, heave, held, speed, steep }) {
  if (p.over === 2) {
    if (steep > 14 && !heave) { p.over = 1; return; } p.up = clamp(p.up + (heave ? heave * 0.34 : -0.5) * dt, 0, 1); if (heave && (s.f.heave = (s.f.heave || 0) + dt) > 1.1) { s.f.heave = 0; mutter(s, s.men.find((m) => m.lift), 'flip', true); emit(s, 'heave'); }
    if (p.up >= 1) { p.over = 0; p.up = 0; p.tip = 0; p.tv = 0.9; delete s.f.heave; emit(s, 'crash', { v: 20 }); } return;
  }
  if (p.over === 1) {   // катится кубарем: каждый борт — удар
    const was = Math.floor(p.tip / (Math.PI / 2)), dir = Math.sign(p.tv) || 1; p.tv = dir * Math.max(3.2, speed / 11); p.tip += p.tv * dt; const now = Math.floor(p.tip / (Math.PI / 2));
    if (now !== was) { s.rolls++; s.bang = 0.6; if (s.rolls <= 4) s.hits++; emit(s, 'crash', { v: 40 }); p.w += ((s.n % 3) - 1) * 0.7; if (steep < 8 || speed < 6) { const side90 = ((Math.round(p.tip / (Math.PI / 2)) % 4) + 4) % 4; p.vx *= 0.3; p.vy *= 0.3; p.w = 0; if (side90 === 0) { p.over = 0; p.tip = 0; p.tv = dir * 1.2; chat(s, 'luck'); } else { p.over = 2; p.tip = side90 === 3 ? -Math.PI / 2 : side90 * Math.PI / 2; p.tv = 0; p.up = 0; chat(s, 'over'); mutter(s, anyone(s), 'over', true); } } } return;
  }
  const calm = STIFF + held * 0.8, k = Math.abs(p.tip) < TIP ? -calm * p.tip : Math.sign(p.tip) * 9 * (Math.abs(p.tip) - TIP + 0.12);
  p.tv += (side * 0.046 - prop * 3.4 + p.w * speed * 0.035 + k) * dt; p.tv *= Math.exp(-(1.5 + held * 0.25) * dt); p.tip += p.tv * dt; if (Math.abs(p.tip) > 0.24) mutter(s, s.men.find((m) => m.slot >= 0), 'tip');
  if (Math.abs(p.tip) > 1.05 || (steep > 14 && speed > 22 && !held)) { p.over = 1; if (!p.tv) p.tv = 2; s.rolls = 0; s.flips++; s.hits++; s.slow = 0.9; emit(s, 'over'); mutter(s, s.men.find((m) => m.slot >= 0) || anyone(s), 'topple', true); if (homeward(s.place)) chat(s, 'hostOver'); for (const m of s.men) { if (m.slot < 0) continue; if (SLOTS[m.slot][1] * p.tip > 0 && !m.bot) knock(s, m); m.slot = -1; } }
}

/** Один шаг. inputs[id] = { x, y — куда, l — поднимает край, n — сколько раз нажал кнопку }. */
export function step(s, inputs, dt) {
  if (s.slow > 0) { s.slow -= dt; dt *= 0.35; } const L = level(s.place), p = s.piano, all = walls(s, L); s.t += dt; s.clock += dt; s.bang = Math.max(0, s.bang - dt); if (s.end) { s.end += dt; return s; }
  if (s.talk.length) { const t = s.talk[0]; t.t += dt; if (t.t > lasts(t)) s.talk.shift(); }
  let fx = 0, fy = 0, tq = 0, held = 0, prop = 0, heave = 0, jerk = 0.35; const up = [0, 0];
  for (const m of s.men) {
    let q = inputs[m.id] || { x: 0, y: 0, l: 0, n: m.n }, x = q.x, y = q.y, l = q.l; if (m.bot) [x, y, l] = helper(s, m, inputs); else { if (m.n !== null && q.n !== m.n) act(s, m); m.n = q.n ?? 0; }
    m.down = Math.max(0, m.down - dt); if (m.dance > 0) { m.dance -= dt; if (m.dance <= 0) { m.dance = 0; m.free = 4; } } else if (m.free > 0) m.free -= dt; if (m.down > 0 || m.dance > 0) x = y = l = 0; const h = Math.hypot(x, y); if (h > 1) { x /= h; y /= h; } m.mx = x; m.my = y; m.lift = m.slot >= 0 && l ? 1 : 0;
    if (m.slot >= 0) {
      const [sx, sy] = spot(p, m.slot), F = (m.bot ? HELP : PULL) * (m.lift ? 0.7 : 1), rx = sx - p.x, ry = sy - p.y; const yank = Math.abs(-x * Math.sin(p.a) + y * Math.cos(p.a)) * (m.bot ? 0.7 : 1) + (h > 0.3 ? 0.1 : 0); if (yank > jerk) { jerk = yank; s.blame = m.look; } fx += x * F; fy += y * F; tq += rx * y * F - ry * x * F; held++; if (m.lift) { prop += Math.sign(SLOTS[m.slot][1]) * (SLOTS[m.slot][2] ? 0.55 : 1); heave++; } if (m.lift && SLOTS[m.slot][2]) up[SLOTS[m.slot][2] < 0 ? 0 : 1] = 1;
      if (!m.bot && m.look < 4) s.work[m.look] += Math.max(0, x * p.vx + y * p.vy) * dt;
    } else {
      m.tip = L.quiet && l ? 1 : 0; const v = WALK * (m.item >= 0 ? 0.8 : 1) * (m.tip ? 0.5 : 1), wet = m.down > 0 ? 0 : slick(s, L, m.x, m.y); let vx = x * v, vy = y * v;
      if (wet) { const u = 1 - Math.exp(-((h > 0.1 ? 1.9 : 3) + (1 - wet) * 9) * dt); vx = (m.vx || 0) + (vx * 1.15 - (m.vx || 0)) * u; vy = (m.vy || 0) + (vy * 1.15 - (m.vy || 0)) * u; if (h > 0.6 && m.item < 0 && x * vx + y * vy < -50) { knock(s, m); vx = vy = 0; } }   // на мокром сразу не развернуться
      m.vx = vx; m.vy = vy; m.x += vx * dt; m.y += vy * dt; if (h > 0.1) { m.a = Math.atan2(y, x); m.step += h * v * dt; }
    }
  }
  // рояль: тяга, уклон, трение. Без рук на лестнице он едет сам и разгоняется
  settle(L, p); const c = Math.cos(p.a), d = Math.sin(p.a), tilt = p.pitch, cant = p.roll, gx = -(tilt * c - cant * d) * 80, gy = -(tilt * d + cant * c) * 80, steep = Math.hypot(gx, gy);

  if (p.over) fx = fy = tq = 0; const speed = Math.hypot(p.vx, p.vy), idle = Math.hypot(fx, fy) < 4, slip = 1 - 0.6 * slick(s, L, p.x, p.y), grip = (p.over ? (steep > 8 ? 4 : 70) : held ? 10 + held * 14 * (idle ? 1 : 0.2) : 8) * slip, drag = (held ? 1.7 : 0.35) + speed * 0.012, side = -fx * d + fy * c - (gx * d - gy * c) * 1.8; const heavy = p.over ? 1.8 : 1; fx += gx * heavy; fy += gy * heavy;
  const force = Math.hypot(fx, fy); if (speed < 1.5 && force < grip && Math.abs(tq) < 200) p.vx = p.vy = p.w = 0; else { const v = speed || 1, k = Math.min(grip * dt, speed); p.vx += (fx - (p.vx / v) * (k / dt) - p.vx * drag) * dt; p.vy += (fy - (p.vy / v) * (k / dt) - p.vy * drag) * dt; p.w += (tq / INERTIA) * dt; p.w *= Math.exp(-(held ? 2.6 : 1.2) * dt); }
  p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; p.lift = p.lift.map((v, i) => clamp(v + (up[i] ? 5 : -6) * dt, 0, 1));
  balance(s, p, dt, { side, prop, heave, held, speed, steep });
  if (!held && steep > 14 && speed > 12) { if (!s.f.sliding) { s.f.sliding = 1; s.slides++; emit(s, 'slide'); mutter(s, anyone(s), 'slide', true); } } else if (s.f.sliding && speed < 4) { delete s.f.sliding; chat(s, 'slid'); }
  grumble(s, dt, speed, force); const round = bodies(s); let hard = 0, what = null, kick = 0;
  for (let n = 0; n < 3; n++) for (const [x, y, lx] of pianoCircles(p)) {
    const touch = (o, b, soft) => { if (!o) return; const [nx, ny, deep] = o, rx = x - p.x, ry = y - p.y, rn = rx * ny - ry * nx, w = 1 + (rn * rn) / INERTIA, vn = p.vx * nx + p.vy * ny + p.w * rn; p.x += (nx * deep * 0.8) / w; p.y += (ny * deep * 0.8) / w; p.a += (rn * deep * 0.8) / w / INERTIA; if (vn < 0) { const j = (-1.12 * vn) / w; p.vx += nx * j; p.vy += ny * j; p.w += (rn * j) / INERTIA; kick += (-nx * d + ny * c) * j * (soft ? 1.6 : 1); if (!soft && -vn > hard) { hard = -vn; what = b; } } };
    for (const b of all) { if (b.low && (Math.abs(lx) < 15 || p.lift[lx < 0 ? 0 : 1] > 0.6)) continue; const o = out(x, y, b.low ? 5 : R, b); touch(o, b, b.low); if (o) s.hug = b.low ? -0.3 : 0.3; if (o && b.low && b.tag === 'kerb') s.f.kerb = 1; } for (const b of round) touch(ball({ x, y }, R, b.x, b.y, b.r), b);
  }
  if (!p.over) p.tv += clamp(kick, -70, 70) * 0.047; if (hard > HARD && s.bang === 0) { s.bang = 0.6; s.hits++; emit(s, 'hit', { v: Math.round(Math.min(60, hard)) }); if (hard > 46) for (const m of s.men) if (m.slot >= 0 && !m.bot && (m.look + s.hits) % 2) knock(s, m); if (what?.tag === 'bed') chat(s, 'yardBed'); if (what?.kind === 'sled') chat(s, 'sled'); if (what?.kind === 'mom') chat(s, 'woke'); if (homeward(s.place) && s.hits % 3 === 0) chat(s, 'hostHit', (s.hits / 3) % T.talk.hostHit.length); else if (s.hits % 4 === 0 && !L.quiet) chat(s, 'hit', (s.hits / 4 - 1) % T.talk.hit.length); else mutter(s, s.men.find((m) => m.slot >= 0) || anyone(s), what?.kind === 'npc' || what?.kind === 'mom' ? 'bump' : L.air !== 'yard' && !what?.kind && s.hits % 2 ? 'wall' : 'hit', true); }
  for (const m of s.men) {
    if (m.slot >= 0) {   // держащийся идёт за роялем, а если его прижали к стене слишком далеко — отпускает
      const [x, y] = spot(p, m.slot), px = m.x, py = m.y; m.x = x; m.y = y; for (const b of all) if (!b.low) { const o = out(m.x, m.y, 4, b); if (o) { m.x += o[0] * o[2]; m.y += o[1] * o[2]; } } m.a = Math.atan2(p.y - y, p.x - x); m.step += Math.hypot(m.x - px, m.y - py); if (Math.hypot(m.x - x, m.y - y) > 15) { m.slot = -1; emit(s, 'drop'); } else if (Math.hypot(m.x - px, m.y - py) / dt > FAST && s.t > 1 && m.held > 0.4) knock(s, m); m.held = m.slot >= 0 ? (m.held || 0) + dt : 0;
    } else { m.held = 0; if (speed > 24 && m.down === 0 && (!held || speed > 45) && pianoCircles(p).some(([x, y]) => ball(m, 5, x, y, R))) knock(s, m); const { x, y } = m, rolls = m.down > 0 && roll(L, m, dt); for (let j = 0; j < 3; j++) if (!shove(s, L, m, 5, all)) break; if (rolls && Math.hypot(m.x - x, m.y - y) > 30 * dt) m.down = Math.max(m.down, 0.5); }
    for (const o of s.men) if (o !== m && o.slot < 0 && m.slot < 0) { const q = ball(m, 4, o.x, o.y, 4); if (q) { m.x += q[0] * q[2] * 0.4; m.y += q[1] * q[2] * 0.4; } }
    if (m.item >= 0) Object.assign(s.items[m.item], { x: m.x + Math.cos(m.a) * 8, y: m.y + Math.sin(m.a) * 8, a: m.a });
  }
  // всё, что вырастает посреди игры, держит дверь, пока в ней стоит рояль
  if (L.door) { const b = L.door, inside = (o, r) => o.x > b.x0 - r && o.x < b.x1 + r && o.y > b.y0 - r && o.y < b.y1 + r, kept = s.items.some((i) => i.kind === 'brick' && i.held === -1 && inside(i, 16)), man = s.men.some((m) => inside(m, 10)), busy = pianoCircles(p).some(([x, y]) => out(x, y, R + 1, b)); s.shut = s.f.door ? (kept || man || busy ? Math.max(s.shut, 0.8) : Math.max(0, s.shut - dt)) : 0; if (s.f.door && s.shut === 0) { delete s.f.door; emit(s, 'shut'); chat(s, 'yardShut'); } if (kept && s.f.door && !s.f.propped) { s.f.propped = 1; song(s, 2); } s.door = clamp(s.door + (s.f.door ? 3 : -3) * dt, 0, 1); }
  if (s.cat) aside(s, p, dt); if (homeward(s.place)) trail(s, p, L, dt); (FLOORS[s.place]?.step || deeds[s.place])(s, p, L, dt); if (s.t > 1 && !p.over && L.exit(p, s.f)) { s.end = 0.01; emit(s, 'done'); } return s;
}

const deeds = {
  yard(s, p) {
    if (s.t > 1) chat(s, 'yardStart'); if (p.x > 218 && !s.f.down) { s.f.down = 1; song(s, 0); chat(s, 'yardDown'); }
    if (s.f.down && !s.f.round && p.y < 136) { s.f.round = 1; song(s, 1); chat(s, 'yardKerb'); } if (s.f.down && !s.f.over && p.y < 72) s.f.over = 1; if (p.y < 40) chat(s, 'yardIn');
  },
  stairs(s, p, L, dt) {
    // лифт: кнопка загорелась, двери дёрнулись — и всё погасло
    if (p.y > 238 && p.z > 148 && !s.f.lift) { s.f.lift = s.f.liftT = 1; chat(s, 'noLift'); } if (s.f.lift && (s.f.liftT ?? 0) < 1) { const was = s.f.liftT || 0, u = (s.f.liftT = Math.min(1, was + dt / 3)); if (was < 0.55 && u >= 0.55) emit(s, 'jam'); if (was < 0.8 && u >= 0.8) { emit(s, 'dead'); s.talk = []; chat(s, 'liftDead'); } }
    if (s.t > 1) chat(s, 'stairsStart'); const sled = s.items.find((i) => i.kind === 'sled'); if (!s.f.sled && sled.held !== -1) { s.f.sled = 1; song(s, 0); } if (p.y < 250 && p.x > 280 && !s.f.sled) chat(s, 'sled');
    if (p.z > 6) chat(s, 'slope'); if (p.z > 49) s.f.first = 1; if (p.z > 58 && !s.f.near) { s.f.near = 1; chat(s, 'near'); emit(s, 'door'); } if (p.z > 140 && !s.f.top) { s.f.top = 1; song(s, 2); } if (p.z > 148) chat(s, 'stairsEnd');
  },
  pram(s, p, L, dt) {
    const f = s.f; if (s.t > 1) chat(s, 'pramStart'); if (!f.met && p.z > 32) { f.met = 1; song(s, 0); emit(s, 'door'); s.talk = []; chat(s, 'momOut'); } if (f.met && !f.gone) stroll(s, p, L, dt);
    s.door = clamp(s.door + (f.met && !f.gone && !(s.mom?.leg > 1) ? 2.4 : -1.6) * dt, 0, 1);
    if (f.gone && !f.tease && p.z > 68) { f.tease = 1; f.liftT = 0.01; emit(s, 'ding'); song(s, 2); chat(s, 'tease'); } if (f.liftT) f.liftT = Math.min(1, f.liftT + dt / 4); if (p.z > 98) chat(s, 'pramEnd');
  },
};
/**
 * Мама с коляской идёт сама: из двери, поворот на площадке, вниз по маршу и за дверь. way — куда, leg — к какой точке идёт сейчас.
 * Рояль на дороге — стоит и ждёт. Не едет и без зайца: он выпал на повороте, а она встала внизу поперёк лестницы.
 */
export function stroll(s, p, L, dt) {
  const { way } = L.mom, f = s.f, toy = s.items.find((i) => i.kind === 'bunny'); if (!s.mom) { if (s.door > 0.7 || way.length > 5) s.mom = { x: way.length > 5 ? way[0][0] : -14, y: way[0][1], a: way.length > 5 ? Math.PI / 2 : 0, leg: 0, go: 0, step: 0, wait: 0, cry: 0 }; return; } const m = s.mom;
  if (toy?.hop > 0) { toy.hop = Math.max(0, toy.hop - dt * 1.6); toy.z = Math.sin(toy.hop * Math.PI) * 26; } if (m.cry > 0 && !f.given && (m.cry -= dt) <= 0) { m.cry = 2.8; emit(s, 'cry'); if (s.n % 3 === 0) mutter(s, anyone(s), 'baby'); }
  if (way.length > 5) { home(s, p, L, dt, m); return; } if (m.leg === 1 && !m.go) { if (p.z > 9 && p.y > 108) return; m.go = 1; chat(s, 'momGo'); } if (m.leg === 3 && !f.given) return;
  push(s, p, m, way[m.leg], dt, () => { m.leg++; if (m.leg === 2) { Object.assign(toy, { hid: 0, hop: 1 }); m.cry = 0.6; } if (m.leg === 3) { s.talk = []; chat(s, 'toy'); } if (m.leg === way.length) { s.mom = null; f.gone = 1; } });
}
/** Вечером мама возвращается снизу домой: ей нужны и марш, и площадка. */
function home(s, p, L, dt, m) { const { way } = L.mom; if (m.leg === 2 && !m.go) { if (p.z < 88) return; m.go = 1; chat(s, 'momGo'); } push(s, p, m, way[m.leg], dt, () => { m.leg++; if (m.leg === way.length) { s.mom = null; s.f.gone = 1; } }); }
/** Катит коляску к точке; рояль на дороге — стоит и просит подвинуть, а с free идёт и по нему. there — что сделать, когда доехала. */
export function push(s, p, m, [tx, ty], dt, there, { at = momAt, v = 30, turn = 2.2, words = 'momWait', free = false } = {}) {
  const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy); if (d < 1) { there(); return; }
  const off = Math.atan2(Math.sin(Math.atan2(dy, dx) - m.a), Math.cos(Math.atan2(dy, dx) - m.a)), to = Math.abs(off) > 0.04 ? { x: m.x, y: m.y, a: m.a + clamp(off, -turn * dt, turn * dt) } : { x: m.x + (dx / d) * Math.min(d, v * dt), y: m.y + (dy / d) * Math.min(d, v * dt), a: m.a };
  const was = at(m), stuck = !free && pianoCircles(p).some(([x, y]) => at(to).some((b, i) => { const q = Math.hypot(b.x - x, b.y - y); return q < R + b.r + 1 && q < Math.hypot(was[i].x - x, was[i].y - y); }));
  if (stuck) { m.wait += dt; if (m.wait > 2 && Math.floor(m.wait / 6) !== Math.floor((m.wait - dt) / 6)) chat(s, words, s.n % T.talk[words].length); m.moving = 0; return; } m.wait = 0; m.moving = 1; m.step += Math.hypot(to.x - m.x, to.y - m.y) + Math.abs(to.a - m.a) * 12; Object.assign(m, to);
}
/** Что делать сейчас — ключ в T.task. */
export function task(s) {
  if (s.piano.over) return 'flip';
  const own = FLOORS[s.place]?.task; if (own) return own(s); const f = s.f; if (s.place === 'yard') return !f.down ? 'ramp' : !f.round ? 'bed' : !f.over ? 'kerb' : s.door < 0.5 || !f.propped ? 'door' : 'in';
  if (s.place === 'pram') { const m = s.mom; return !f.met ? 'third' : f.gone ? (s.piano.z < 44 ? 'again' : 'higher') : !m || !m.go ? 'down' : m.wait > 0.8 ? 'aside' : m.leg === 3 && !f.given ? (s.items.some((i) => i.kind === 'bunny' && i.held !== -1) ? 'give' : 'toy') : 'pass'; }
  return !f.sled ? 'sled' : !f.first ? 'first' : f.near && !f.talked ? 'near' : s.piano.z < 146 ? 'top' : !f.lift ? 'call' : 'lift';
}
/** Вернуть рояль на начало места: если совсем застряли. */
export function replace(s) { const L = level(s.place), { start } = L; Object.assign(s.piano, start, { vx: 0, vy: 0, w: 0, lift: [0, 0], tip: 0, tv: 0, over: 0, up: 0 }); settle(L, s.piano); for (const m of s.men) { m.slot = -1; if (m.item >= 0) { s.items[m.item].held = -1; m.item = -1; } } crew(s, s.men.splice(0).map(({ id, look, bot }) => ({ id, look, bot }))); }
/** Насколько рояль ещё строит, в процентах. */
export const tuned = (hits) => Math.round(100 * Math.exp(-hits / 45));
/** Часы: в каждом месте время идёт само, но до следующего места не доходит. */
export const clockOf = (s) => { const { time, long = 55 } = T.places[s.place]; return time + Math.min(long, Math.floor(s.clock / 8)); };
export const after = (place) => PLACES[PLACES.indexOf(place) + 1] || null;
/** Помещается ли здесь рояль: для сохранений. Всё, что бывает закрыто, считаем открытым. */
export function fits(place, at) { const L = level(place), [w, h] = L.size; return at.x > 0 && at.y > 0 && at.x < w && at.y < h && Math.abs(at.a) < 1e3 && pianoCircles(at).every(([x, y]) => L.floors.some((f) => x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1) && L.walls.every((b) => b.low || !out(x, y, R - 2, b))); }
