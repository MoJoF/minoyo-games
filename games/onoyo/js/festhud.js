// Панели праздника: заказ гостя и дело за прилавком, дорожка барабана, колышки, сачок и рисунок салюта на столе Дзэнкити. Сами игры — festplay.js и dango.js, слова — TEXT.fest.
import { TEXT } from './text.js';
import { hint } from './hints.js';
import { wrap } from './menu.js';
import { BALLS, HIT, PACE, SOFT, TOPS, beatAt, guestOf, orderOf, potOf } from './dango.js';
import { BEAT, DRUM, NEAR, NOTES, aimAt } from './festplay.js';
import { PEGS } from './festdraw.js';
import { sketch } from './sky.js';
import { clamp } from './math.js';

const INK = [235, 228, 214], DIM = [150, 142, 136], GOLD = [255, 206, 96], RED = [255, 96, 84], GREEN = [150, 230, 120], PINK = [255, 156, 178], WHITE = [250, 246, 232], WATER = [96, 170, 210], EDGE = [170, 104, 70], BACK = 0.9;
const BALL = { p: PINK, w: WHITE, g: GREEN }, TOP = { soy: [206, 120, 60], bean: [190, 80, 100], coal: [255, 130, 50] }, F = TEXT.fest;
const bar = (k, n) => { const m = Math.round(clamp(k, 0, 1) * n); return '#'.repeat(m) + '.'.repeat(n - m); };

/** Рамка с полями: возвращает функцию, которая пишет внутрь. */
function frame({ ui }, x, y, w, h, title) {
  for (let i = 0; i < h; i++) ui.text(x, y + i, i === 0 || i === h - 1 ? '+' + '-'.repeat(w - 2) + '+' : '|' + ' '.repeat(w - 2) + '|', EDGE, BACK); if (title) ui.text(x + 2, y, ` ${title} `, GOLD, BACK); return (a, b, s, c = INK) => ui.text(x + 2 + a, y + 1 + b, s, c, BACK);
}
/** Строка, которую можно коснуться: нажмёт key. Палец толстый, поэтому поле шире букв. */
const tap = ({ g, ux, uy }, x, y, w, h, key) => g.taps.push({ x: x * ux, y: y * uy, w: w * ux, h: h * uy, key });

/** Экран, пока идёт игра. Возвращает true, если занят ей. */
export function drawFestHud(C) {
  const { g } = C, w = g.world; if (w.dango) stall(C, w.dango); else if (w.drum) drum(C, w.drum); else if (w.toss) toss(C, w.toss); else if (w.scoop) scoop(C, w.scoop); else return false;
  const s = hint(F.leave, g), y = C.top, x = C.W - s.length - 3; C.ui.text(x, y, ` ${s} `, DIM, 0.8); if (g.touch) tap(C, x - 1, Math.max(0, y - 1), s.length + 3, 3, 'Quit'); return true;
}

// ---------------------------------------------------------------- домик с данго
/** Палочка, как её видно в заказе: шарики снизу вверх, слева направо. done — сколько уже нанизано, next — какой следующий. */
function order(put, x, y, balls, done, next, blink) { put(x, y, '--', DIM); [...balls].forEach((b, i) => put(x + 2 + i * 4, y, i < done ? '(@)' : i === next && blink ? '[ ]' : '( )', BALL[b])); put(x + 14, y, '->', DIM); }
function stall(C, G) {
  const { g, W, H, ui } = C, me = g.world.ents.find((e) => e.player === g.me) || {}, c = G.cook[me.player] || {}, q = guestOf(G), D = F.dango, slim = W < 62, w = Math.min(W - 2, 64), x = Math.floor((W - w) / 2), O = q && orderOf(q.who), who = q && F.guests[q.who], say = who ? wrap(`${who.name}: ${who.ask}`, w - 4) : [], h = 9 + Math.max(slim ? 3 : 2, say.length), y = H - h, put = frame(C, x, y, w, h, G.shift === 'free' ? D.title.free : D.title[G.shift]);
  // счёт сверху рамки: сколько заработала и сколько ещё придёт
  const left = G.list.length - G.next + G.line.length, note = `${D.left(left)}  ${D.coins(G.coins)}`; ui.text(x + w - note.length - 4, y, ` ${note} `, INK, BACK);
  let r = 0; for (const s of say) put(0, r++, s, INK); if (!who) put(0, r++, hint(D.jobs.wait[1], g), DIM); r = Math.max(r, slim ? 3 : 2);
  // заказ: шарики по порядку и чем полить
  if (O) { const any = O.balls === 'any'; if (any) put(0, r, D.any, WHITE); else order(put, 0, r, O.balls, c.job === 'pick' ? c.got.length : G.stick ? 3 : 0, c.job === 'pick' ? c.got.length : -1, g.time % 0.6 < 0.36); put(any ? 8 : 18, r, D.tops[O.top], TOP[O.top]); if (O.n > 1) { const s = D.sticks(q.got + 1, O.n); put(w - 4 - s.length, r, s, DIM); } }
  r++; const p = potOf(G); if (!p) put(0, r, D.pot.empty, DIM); else if (!p.ready) put(0, r, `${D.pot.cook} ${p.up.map((u) => (u ? 'o' : '.')).join(' ')}`, INK); else put(0, r, `${D.pot.ready} [${bar(p.left / SOFT, 10)}]`, p.left < 1.8 && g.time % 0.3 < 0.15 ? RED : GOLD);
  // что делать сейчас и чем
  r++; put(0, r, '-'.repeat(w - 4), EDGE); r++; const job = c.job || 'wait', [name, how] = D.jobs[job], hue = job === 'goat' ? RED : GOLD; put(0, r, name, c.flash > 0 ? (c.last === 2 ? RED : GREEN) : hue); const s = hint(how, g); if (name.length + 2 + s.length <= w - 4) put(name.length + 2, r, s, INK); if (c.last && c.flash > 0 && job === 'roll') { const m = D.last[c.last]; put(w - 4 - m.length, r, m, c.last === 2 ? RED : GREEN); }
  r++; if (job === 'roll') beatLane(put, r, w - 4, c, g); else if (job === 'pick' || job === 'top') keys(C, put, x + 2, y + 1 + r, r, w - 4, job, g); else if (job === 'goat') put(0, r, `[${'#'.repeat(G.goat?.hits || 0)}${'.'.repeat(Math.max(0, 3 - (G.goat?.hits || 0)))}]`, RED); else if (job === 'boil') put(0, r, 'o  O  o', GOLD);
  // что говорят те, кто ждёт, и на прощание
  const bye = G.gone.find((o) => o.t < 3.4), at = (o, s, c1) => { const e = C.at([o.x, 2.5, o.z]); if (!e) return; const L = wrap(s, Math.min(30, W - 4)); L.forEach((l, i) => ui.text(clamp(e[0] - l.length / 2, 1, W - l.length - 1), Math.max(2, e[1] - L.length + i), ` ${l} `, c1, 0.82)); }; if (bye) at(bye, F.guests[bye.who].bye, GREEN); const idle = G.line[1]; if (idle && !bye && idle.st === 'wait' && idle.t > 1 && idle.t < 6 && !slim) at(idle, F.guests[idle.who].chat, DIM);
  if (bye?.coins && bye.t < 1.6) { const e = C.at([bye.x, 1.4 + bye.t, bye.z]); if (e) ui.text(e[0] - 3, e[1], ` ${D.coins(bye.coins)} `, GOLD, 0.8); }
}
/** Дорожка такта: ударять, когда бегунок посередине. */
function beatLane(put, r, w, c, g) {
  const n = Math.min(w, 41) | 1, m = n >> 1, k = (c.t % PACE) / PACE, at = Math.round((k < 0.5 ? k : k - 1) * 2 * m) + m, near = Math.round(HIT / PACE * 2 * m); put(0, r, '.'.repeat(n), DIM); put(m - near, r, '='.repeat(near * 2 + 1), [120, 170, 90]); put(m, r, '|', GOLD); put(clamp(at, 0, n - 1), r, '@', beatAt(c.t) * PACE < HIT ? GREEN : INK); put(n + 1, r, 'o'.repeat(c.n) + '.'.repeat(3 - c.n), PINK);
}
/** Три кнопки: шарики или соусы. На телефоне это три поля в ряд, их и касаются. */
function keys(C, put, X, Y, r, w, job, g) {
  const list = job === 'pick' ? BALLS : TOPS, names = job === 'pick' ? F.dango.balls : F.dango.tops, cell = Math.floor(w / 3), pad = !g.touch && g.pad && !g.seats.length ? ['{X}', '{Y}', '{B}'].map((k) => hint({ keyboard: k, pad: k, both: k, touch: k }, g)) : ['1', '2', '3'];
  list.forEach((k, i) => { const c = job === 'pick' ? BALL[k[0]] : TOP[k], s = g.touch ? `[ ${names[k]} ]` : `[${pad[i]}] ${names[k]}`; put(i * cell, r, s.slice(0, cell - 1), c); tap(C, X + i * cell - 1, Y - 1, cell, 3, 'Fest' + (i + 1)); });
}

// ---------------------------------------------------------------- барабан
function drum(C, D) {
  const { g, W, H, ui, mid } = C, T = F.drum, w = Math.min(W - 2, 70), x = Math.floor((W - w) / 2), h = 6, y = H - h, put = frame(C, x, y, w, h, T.title), n = w - 4, line = 6, speed = 11, good = T.good(D.good, NOTES.length); ui.text(x + w - good.length - 4, y, ` ${good} `, INK, BACK);
  put(0, 0, ' '.repeat(n)); put(0, 1, '-'.repeat(n), DIM); for (let b = Math.ceil(D.t / BEAT); b * BEAT < D.t + n / speed; b++) { const a = line + Math.round((b * BEAT - D.t) * speed); if (a >= 0 && a < n) put(a, 1, "'", DIM); }
  put(line - Math.round(NEAR * speed), 1, '['.padEnd(Math.round(NEAR * speed) * 2 + 1, ' ') + ']', D.flash > 0 ? GREEN : GOLD); NOTES.forEach((t, i) => { const a = line + Math.round((t - D.t) * speed); if (a < 0 || a >= n) return; const s = D.done[i]; if (s === 1) { put(a, 0, '*', GREEN); return; } put(a, 1, s === 2 ? 'x' : 'O', s === 2 ? RED : [255, 170, 80]); });
  const s = D.laugh > 0 ? T.laugh : hint(T.how, g); put(0, 3, s.slice(0, n), D.laugh > 0 ? PINK : INK); if (D.flash > 0.08) { const e = C.at([DRUM[0], 2.9, DRUM[1]]); if (e) ui.text(e[0] - 3, e[1], ' * * * ', GOLD, 0.6); }
}

// ---------------------------------------------------------------- кольца
function toss(C, G) {
  const { g, W, H, ui } = C, T = F.toss, w = Math.min(W - 2, 56), x = Math.floor((W - w) / 2), h = 10, y = H - h, put = frame(C, x, y, w, h, T.title), n = w - 4, m = n >> 1, col = (v) => Math.round(m + v * (m - 3)), left = T.left(G.left); ui.text(x + w - left.length - 4, y, ` ${left} `, INK, BACK);
  PEGS.forEach((p, i) => { const a = col(p), on = G.on.filter((k) => k === i).length; for (let r = 0; r < 3; r++) put(a - (i === 1 ? 1 : 0), 1 + r, i === 1 ? '|#|' : '|', i === 1 ? GOLD : WHITE); put(a - 2, 4, '--^--'.slice(0, 5), DIM); if (on) put(a - 2, 3, '(' + '='.repeat(3) + ')', RED); });
  if (G.fly) { const k = clamp(G.fly.t / 0.7, 0, 1), r = k < 0.75 ? Math.round(5 - k * 6.6) : Math.round(k * 12 - 9); put(col(G.fly.x) - 2, clamp(r, 0, 5), '(===)', RED); } else if (G.left > 0) { const a = col(aimAt(G.t)); put(a, 5, '^', GOLD); put(a - 2, 6, '(===)', RED); }
  const s = G.last && G.rest > 0 ? T.last[G.last] : hint(T.how, g); put(0, 7, s.slice(0, n), G.last && G.rest > 0 ? (G.last === 'hit' ? GREEN : PINK) : INK);
}

// ---------------------------------------------------------------- золотая рыбка
function scoop(C, G) {
  const { g, W, H, ui } = C, T = F.scoop, w = Math.min(W - 2, 60), x = Math.floor((W - w) / 2), rows = Math.min(13, Math.max(8, H - 12)), h = rows + 5, y = H - h, put = frame(C, x, y, w, h, T.title), n = w - 4, col = (v) => Math.round((v + 1) / 2 * (n - 1)), row = (v) => Math.round((v + 1) / 2 * (rows - 1)), nets = T.nets(G.nets); ui.text(x + w - nets.length - 4, y, ` ${nets} `, INK, BACK);
  for (let r = 0; r < rows; r++) { let s = ''; for (let a = 0; a < n; a++) { const v = Math.sin(a * 0.42 + r * 1.3 + g.time * 1.1) + Math.sin(a * 0.17 - r * 0.8 - g.time * 0.7); s += v > 1.45 ? '~' : v > 1.2 ? '-' : ' '; } put(0, r, s, [58, 108, 140]); }
  for (const f of G.fish) { const right = Math.sin(f.f) >= 0, big = f.gold, s = big ? (right ? '><(((o>' : '<o)))><') : right ? '><>' : '<><'; put(clamp(col(f.x) - (s.length >> 1), 0, n - s.length), row(f.z), s, big ? GOLD : [150, 168, 180]); }
  if (G.rest <= 0.5) { const a = clamp(col(G.x), 3, n - 4), b = row(G.z), c = G.wet > 0.7 ? RED : WHITE; if (b > 0) put(a - 2, b - 1, '.---.', c); put(a - 3, b, '(', c); put(a + 3, b, ')', c); if (b < rows - 1) put(a - 2, b + 1, "'---'", c); }
  put(0, rows, T.wet(bar(G.wet, 12)), G.wet > 0.7 && g.time % 0.4 < 0.2 ? RED : WATER); const s = G.last && G.rest > 0.1 ? T.last[G.last] : hint(T.how, g); wrap(s, n).slice(0, 2).forEach((l, i) => put(0, rows + 1 + i, l, G.last && G.rest > 0.1 ? PINK : INK));
}

/** Рисунок углём: каким выйдет заряд. Показывается над разговором у стола, shell — код заряда. */
export function drawShell({ ui, g }, code, x, y, w, h) {
  for (let i = 0; i < h; i++) ui.text(x, y + i, i === 0 || i === h - 1 ? '+' + '-'.repeat(w - 2) + '+' : '|' + ' '.repeat(w - 2) + '|', EDGE, BACK); if (g.shellAt !== code) { g.shellAt = code; g.shellT = g.time; }
  const n = +code.split('.')[2] || 1, long = 3.4 + (n - 1) * 0.95, t = 1.2 + (g.time - g.shellT) % long; for (const [i, j, s, c] of sketch(code, t, w - 2, h - 2)) ui.text(x + 1 + i, y + 1 + j, s, c, BACK);
}
