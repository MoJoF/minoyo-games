// Дневник пути: задания, карта мира, план места и память. Всё нарисовано символами из того, что героиня уже видела.
import { PLACES } from './places.js';
import { QUESTS, ITEMS, PAGES, ACTS, STUBS, SAGAS } from './tale.js';
import { WHEN, blot } from './tale3.js';
import { BOONS, freshMods } from './boons.js';
import { HEROES } from './heroes.js';
import { clamp } from './math.js';
import { roomOf } from './level.js';
import { leadOf, tale, taskOf, talkOf } from './story.js';
import { hint } from './hints.js';
import { INK, DIM, RED, GOLD, BLUE, DLC, PINK, TRACK, SEAT, wrap, clock } from './menu.js';
import { TEXT } from './text.js';
import { asksOf, goalIn, pinsOf } from './road.js';
import { aimsOf, pin, pinned, whereOf, whereText } from './where.js';

const J = TEXT.journal;
export const TABS = J.tabs, TALKING = 60;   // TALKING — сколько последних бесед держит журнал
const PIN = { '?': BLUE, '!': GOLD, '+': [96, 92, 104] }, GREEN = [120, 200, 110], WATER = [80, 130, 215], PATH = [170, 150, 118], WOOD = [190, 120, 80];
const lit = (T) => Object.keys(PLACES).filter((id) => T.lit[id]).length;

/** Клавиши дневника. Возвращает true, когда его закрыли, 'pin' — когда выбрали, за каким заданием следить, 'move' — когда перешли к другому. */
export function bookKeys(g, has, tapped) {
  if (has('Escape', 'Tab', 'Pad1', 'Pad8', 'Pad9')) return true;
  const n = TABS.length, was = g.tab; if (has('KeyA', 'ArrowLeft', 'Pad14')) g.tab = (g.tab + n - 1) % n; if (has('KeyD', 'ArrowRight', 'Pad15')) g.tab = (g.tab + 1) % n;
  for (let i = 0; i < n; i++) if (tapped === 'Tab' + i || has('Digit' + (i + 1))) g.tab = i; if (was !== g.tab) g.scroll = 0;
  if (has('PageUp', 'PageDown')) { g.scroll = clamp(g.scroll + (has('PageDown') ? 1 : -1) * Math.max(3, (g.page0 || 12) - 2), 0, g.scrollMax || 0); return false; } if (has('Home', 'End')) { g.scroll = has('End') ? g.scrollMax || 0 : 0; return false; }
  if (g.tab === 0 && g.tasks?.length) {   // задания: вверх и вниз — от одного к другому, выбор — следить или перестать
    const at = g.tasks.indexOf(g.task), hit = tapped && tapped.startsWith('Pin:') && tapped.slice(4), up = has('KeyW', 'ArrowUp', 'Pad12'), down = has('KeyS', 'ArrowDown', 'Pad13'), lost = g.shown?.length && !g.shown.includes(g.task);
    if (lost && !tapped && (up || down)) { g.task = g.shown.at(down ? 0 : -1); return 'move'; } if (lost && !tapped && has('Enter', 'Space', 'KeyE', 'Pad0')) { g.seek = true; return false; }   // список прокрутили, и выбранное за краем: берём то, что видно
    if (hit || (!tapped && at >= 0 && has('Enter', 'Space', 'KeyE', 'Pad0'))) { g.task = hit || g.task; pin(g, g.world, g.task); return 'pin'; }
    const to = at + (down ? 1 : up ? -1 : 0); if (to !== at && g.tasks[to]) { g.task = g.tasks[to]; g.seek = true; return 'move'; } if (up && !to) return false;
  }
  if (has('KeyW', 'ArrowUp', 'Pad12') || tapped === 'Up') g.scroll = Math.max(0, g.scroll - 3); if (has('KeyS', 'ArrowDown', 'Pad13') || tapped === 'Down') g.scroll = Math.min(g.scrollMax || 0, g.scroll + 3); return false;
}

/** Прокрутка раз в кадр: колесо, ползунок справа, палец по списку, правый стик. inp — ввод из input.js. */
export function bookRoll(g, inp, dt) {
  const max = g.mode !== 'menu' && (g.tab === 1 || g.tab === 2) ? 0 : g.scrollMax || 0, b = g.bar, m = inp.mouse; let by = 0; inp.swipes = max > 0;
  const roll = Math.abs(inp.zoom) < 0.02 ? inp.zoom : inp.zoom * (1 - Math.exp(-20 * dt)); inp.zoom -= roll; by += roll * 4;   // щелчок колеса — четыре строки, и едут они по одной
  let tilt = inp.tilt || 0; for (const s of g.seats || []) tilt += inp.pads.get(s.dev)?.tilt || 0; by -= clamp(tilt, -1, 1) * dt * 26;
  if (b) by -= (inp.swipe || 0) / b.uy; inp.swipe = 0; if (!max) { g.rest = 0; g.grab = null; return; }
  if (!m.left) g.grab = null; else if (b && !g.grab && m.fresh && m.x >= b.x && m.x < b.x + b.w && m.y >= b.y && m.y < b.y + b.h) { const at = (m.y - b.y) / b.uy - b.at; g.grab = { off: at >= 0 && at < b.size ? at : b.size / 2 }; } m.fresh = false;   // мимо ползунка — он прыгает под курсор
  if (g.grab && b) { g.scroll = clamp(Math.round(((m.y - b.y) / b.uy - g.grab.off) / Math.max(1, b.n - b.size) * max), 0, max); g.rest = 0; return; }
  g.rest = (g.rest || 0) + by; const n = Math.trunc(g.rest + Math.sign(g.rest) * 1e-6); g.rest -= n; const to = clamp(g.scroll + n, 0, max); if (n && to === g.scroll) g.rest = 0; g.scroll = to;
}

export function drawBook(C) {
  const { ui, g, W, H, ux, uy, box } = C, w = g.world, S = tale(w), T = w.tale, bw = Math.min(W, 92), x = Math.floor((W - bw) / 2), y0 = C.top || 0, head = g.touch ? 3 : 2, bh = H - y0;
  box(x, y0, bw, bh, 0.94); const tw = (bw - 4) / TABS.length;
  TABS.forEach((s, i) => { const on = i === g.tab, t = !on || tw < s.length + 2 ? s : tw < 13 ? `[${s}]` : `[ ${s} ]`; ui.text(Math.round(x + 2 + tw * i + (tw - t.length) / 2), y0 + head - 1, t, on ? GOLD : g.over === 'Tab' + i ? INK : DIM); g.taps.push({ x: (x + 2 + tw * i) * ux, y: y0 * uy, w: tw * ux, h: (head + 1) * uy, key: 'Tab' + i }); });
  const L = x + 3, IW = bw - 6, top = y0 + head + 1, rows = bh - head - 3, more = g.bar ? hint(J.scroll, g) : '', shut = hint(J.close, g), close = shut + (shut.length + more.length + 6 <= bw ? more : '');
  ui.text(x + Math.floor((bw - close.length - 2) / 2), y0 + bh - 1, ` ${close} `, g.over === 'Escape' ? GOLD : INK); g.taps.push({ x: x * ux, y: (y0 + bh - 2) * uy, w: bw * ux, h: 2 * uy, key: 'Escape' });
  const V = { ui, g, w, S, T, L, IW, top, rows, ux, uy }; g.bar = null; g.shown = []; g.page0 = rows;
  if (g.tab === 1) world(V); else if (g.tab === 2) place(V); else scrolled(V, g.tab === 3 ? gifts(V) : g.tab === 4 ? memory(V) : g.tab ? words(V) : quests(V));
}
/** Длинный список с прокруткой: строки [отступ, текст, цвет]. */
export function scrolled({ ui, g, L, IW, top, rows, ux, uy }, all) {
  const out = []; for (const [pad, s, c, id] of all) wrap(s, IW - pad).forEach((q, i) => out.push([pad + (i && pad === 0 ? 2 : 0), q, c, id]));
  g.scrollMax = Math.max(0, out.length - rows); g.scroll = Math.min(g.scroll, g.scrollMax);
  if (g.seek) { g.seek = false; const mine = out.map((q, i) => (q[3] === g.task ? i : -1)).filter((i) => i >= 0), a = g.task === g.tasks[0] ? 0 : mine[0], b = mine.at(-1); if (mine.length) g.scroll = clamp(g.scroll, Math.min(b + 2 - rows, a), a); g.scroll = clamp(g.scroll, 0, g.scrollMax); }   // выбранное задание всегда на виду
  for (let i = g.scroll, a; i < Math.min(out.length, g.scroll + rows); i++) { const id = out[i][3]; if (!id) continue; g.shown.push(id); for (a = i; i + 1 < Math.min(out.length, g.scroll + rows) && out[i + 1][3] === id; i++); g.taps.push({ x: (L - 1) * ux, y: (top + a - g.scroll) * uy, w: (IW + 1) * ux, h: (i - a + 1) * uy, key: 'Pin:' + id }); }
  out.slice(g.scroll, g.scroll + rows).forEach(([pad, s, c], i) => ui.text(L + pad, top + i, s, c));
  if (!g.scrollMax) return; const X = L + IW + 1, n = Math.max(1, rows - 2), size = Math.max(1, Math.round(n * rows / out.length)), at = Math.round((n - size) * g.scroll / g.scrollMax), wide = g.touch ? 5 : 1.6;   // полоса справа: стрелки, дорожка и ползунок — тем длиннее, чем больше списка видно
  const tap = (yy, h, key) => g.taps.push({ x: (X + 1.3 - wide) * ux, y: yy * uy, w: wide * ux, h: h * uy, key }); for (let i = 0; i < n; i++) ui.text(X, top + 1 + i, i >= at && i < at + size ? '#' : '|', i >= at && i < at + size ? GOLD : [74, 68, 82]);
  ui.text(X, top, '^', g.scroll > 0 ? GOLD : [74, 68, 82]); ui.text(X, top + rows - 1, 'v', g.scroll < g.scrollMax ? GOLD : [74, 68, 82]); tap(top + 1, n, 'Bar'); tap(top - (g.touch ? 1 : 0), g.touch ? 3 : 1, 'Up'); tap(top + rows - (g.touch ? 3 : 1), g.touch ? 3 : 1, 'Down');
  g.bar = { x: (X + 1.3 - wide) * ux, y: (top + 1) * uy, w: wide * ux, h: n * uy, uy, n, size, at };
}
function quests({ g, w, S, T }) {
  const follow = pinned(g, w), pad = g.touch ? 4 : 7, ids = Object.keys(QUESTS), on = ids.filter((id) => S.q(id) >= 0), main = on.filter((id) => QUESTS[id].main && !QUESTS[id].saga), side = on.filter((id) => !QUESTS[id].main && !QUESTS[id].saga), done = T.mem, out = [], area = PLACES[T.place].area;
  const order = [], add = (id, name, c) => { order.push(id); const at = whereOf(S, id); out.push([() => (g.touch || g.task === id ? 0 : 3), () => (!g.touch && g.task === id ? '>> ' : '') + (follow === id ? '(!) ' : '( ) ') + name, follow === id ? TRACK : c, id], [pad, taskOf(S, id), INK, id]); if (at.length) out.push([pad, whereText(at), at[0].here ? GREEN : PATH, id]); };   // зелёным — если есть дело прямо здесь
  if (on.length) out.push([0, hint(J.track, g), DIM], [0, '', DIM]);
  const saga = (k) => { const mine = on.filter((id) => QUESTS[id].saga === k); if (!mine.length) return; out.push([0, J.dlc(J.sagas[k]), DLC]); for (const id of mine) add(id, QUESTS[id].name + (QUESTS[id].main ? '' : J.asked), QUESTS[id].main ? GOLD : BLUE); out.push([0, '', DIM]); }, rest = Object.keys(SAGAS).filter((k) => k !== area);
  if (area) saga(area);   // сначала — то, что делают здесь
  out.push([0, J.goal, PINK], [0, ['saya', 'tsuba', 'dawn'].map((k, i) => `${S.has(k) ? '[#]' : '[ ]'} ${J.parts[i]}`).join('   '), INK], [0, '', DIM]);
  for (const id of main) { add(id, QUESTS[id].name.toUpperCase(), GOLD); out.push([0, '', DIM]); }
  for (const k of rest) saga(k);
  if (S.f.final && !main.length) out.push([0, J.finals[S.f.final], GOLD], [2, J.after, INK], [0, '', DIM]);
  if (side.length) { out.push([0, J.side, BLUE]); for (const id of side) add(id, QUESTS[id].name, BLUE); out.push([0, '', DIM]); }
  if (done.length) { out.push([0, J.done(done.length, ids.length), DIM]); for (const id of done) out.push([2, QUESTS[id].saga ? J.dlcOf(QUESTS[id].name, J.sagas[QUESTS[id].saga]) : QUESTS[id].name, DIM]); }
  g.tasks = order; if (!order.includes(g.task)) g.task = follow || order[0]; const now = (v) => (typeof v === 'function' ? v() : v); return out.map(([p, s, ...q]) => [now(p), now(s), ...q]);
}
/** Дары: сначала — что они дают вместе, потом каждый по отдельности. Сумму считаем той же меркой, что и бой: on из boons.js. */
function gifts({ T, w }) {
  const G = J.gifts, n = {}, kind = leadOf(w).kind, m = freshMods(), e = { m, pips: true, hp: 1, maxHp: T.lives }, out = [], pc = (v) => Math.round(v * 100); for (const id of T.boons) if (BOONS[id]) n[id] = (n[id] || 0) + 1;
  if (!T.boons.length) return [[0, G.none, INK]]; for (const id of T.boons) { const b = BOONS[id]; if (b && b.on && (!b.hero || b.hero === kind)) b.on(m, e); }
  const sum = [e.maxHp > T.lives && G.sum.lives(e.maxHp, T.lives), m.dmg > 1 && G.sum.dmg(pc(m.dmg - 1)), m.crit && G.sum.crit(pc(m.crit)), m.hunt && G.sum.hunt(pc(m.hunt)), m.ult > 1 && G.sum.ult(pc(m.ult - 1)), m.cd < 1 && G.sum.cd(pc(1 - m.cd)), m.speed > 1 && G.sum.speed(pc(m.speed - 1)),
    m.take < 0.99 && G.sum.take(Math.round(1 / (1 - m.take))), m.take > 1.01 && G.sum.frail(Math.round(1 / (m.take - 1))), m.leech && G.sum.leech(Math.round(32 / m.leech)), m.reach > 1 && G.sum.reach(pc(m.reach - 1))].filter(Boolean);
  out.push([0, G.head(T.boons.length), DIM], [0, '', DIM]); if (sum.length) { out.push([0, G.total, GOLD]); for (const s of sum) out.push([2, s, GREEN]); out.push([0, '', DIM]); }
  out.push([0, G.list, GOLD]); for (const id in n) { const b = BOONS[id], s = b.tale || b.text; out.push([2, b.name + (n[id] > 1 ? ` ×${n[id]}` : '') + (b.hero ? G.only(HEROES[b.hero].name) : ''), b.rare ? GOLD : b.hero ? HEROES[b.hero].color : INK], [4, n[id] > 1 ? G.each(s) : s, PATH], [0, '', DIM]); }
  return out;
}
function memory({ T }) {
  const out = [], things = Object.keys(T.items).filter((k) => T.items[k] > 0);
  out.push([0, J.way(clock(T.time), lit(T), Object.keys(PLACES).length, T.kills), DIM], [0, '', DIM]);
  out.push([0, J.things, GOLD], [2, things.length ? things.map((k) => ITEMS[k] + (T.items[k] > 1 ? ` ×${T.items[k]}` : '')).join(', ') : J.nothing, INK], [0, '', DIM]);
  for (const [name, all] of [[J.diary, Object.keys(PAGES).filter((p) => !ACTS.includes(p) && !STUBS.includes(p))], [J.play, ACTS], [J.stubs, STUBS]]) { const mine = all.filter((p) => T.pages.includes(p)); if (mine.length) out.push([0, J.pages(name, mine.length, all.length), GOLD]); for (const p of mine) out.push([2, PAGES[p], INK], [0, '', DIM]); }
  if (T.mem.length) { out.push([0, J.memory, GOLD]); for (const id of T.mem) out.push([2, T.f.final === 'keeper' ? blot(QUESTS[id].mem, 9) : QUESTS[id].mem, T.f.final === 'keeper' ? DIM : INK], [0, '', DIM]); }
  return out;
}

/** Беседы: кто что сказал, сначала последние. T.heard помнит порядок разговоров и место, где они были (в старых сохранениях места нет). */
let kept = { key: '', list: [] };
function words({ S, T }) {
  const ids = Object.keys(T.heard).filter((id) => TEXT.talks[id]), key = `${ids.length}|${ids.at(-1)}|${T.dice}`; if (kept.key === key) return kept.list; const out = [[0, J.words.head(Math.min(ids.length, TALKING), ids.length), DIM], [0, '', DIM]]; let where = null;
  const missed = (c) => { if (!c) return false; if (WHEN[c]) { try { return !WHEN[c](S); } catch { return true; } } return c[0] === '!' ? S.party(c.slice(1)) : c[0] === '=' ? !S.plays(c.slice(1)) : HEROES[c] ? !S.party(c) : false; };
  const line = (who, text) => { const own = who === 'hero' ? HEROES.yaomi : Object.values(HEROES).find((h) => h.name === who); out.push([2, who ? `${own ? own.name : who}: ${text}` : text, own ? own.color : who ? INK : [178, 168, 200]]); };
  for (const id of ids.slice(-TALKING).reverse()) {
    const at = PLACES[T.heard[id]] ? PLACES[T.heard[id]].name : J.words.before; if (at !== where) { where = at; out.push([0, at.toUpperCase(), GOLD], [0, '', DIM]); }
    for (const l of TEXT.talks[id]) { if (typeof l === 'string') continue; if (Array.isArray(l)) { if (!missed(l[2])) line(l[0], l[1]); continue; } line(l.who, l.text); for (const [t, to] of l.ask || []) if (to && T.heard[to]) out.push([4, `> ${t}`, PATH]); }   // какой ответ выбрали
    out.push([0, '', DIM]);
  }
  if (!ids.length) out.push([0, J.words.none, INK]); kept = { key, list: out }; return out;
}

/** Карта мира: места клетками, дороги между ними. Где не была — вопрос. */
function world({ ui, g, w, S, T, L, IW, top, rows: all }) {
  const follow = pinned(g, w), goal = follow ? whereOf(S, follow).map((p) => p.id) : [];   // куда зовёт выбранное задание
  const area = PLACES[T.place].area, ids = Object.keys(PLACES).filter((k) => PLACES[k].area === area), has = (a) => Object.keys(PLACES).filter((k) => PLACES[k].area === a), known2 = [undefined, ...Object.keys(SAGAS)].filter((a) => a === area || has(a).some((k) => T.seen[k]));   // у каждого края своя карта: видна та, где Яоми сейчас
  let foot = known2.length > 1 ? known2.map((a) => J.area(J.areas[a || 'home'], has(a).filter((k) => T.lit[k]).length, has(a).length)) : []; const line = foot.join('   '); if (line && line.length <= IW) foot = [line];   // не влезло в строку — каждая земля своей строкой
  foot.forEach((s, i) => ui.text(L + Math.max(0, Math.floor((IW - s.length) / 2)), top + all - foot.length + i, s, DIM)); const rows = all - (foot.length ? foot.length + 1 : 0);
  const cols = 1 + Math.max(...ids.map((k) => PLACES[k].map[0])), lines = 1 + Math.max(...ids.map((k) => PLACES[k].map[1])), cw = Math.floor(IW / cols), ch = Math.floor(rows / lines), bw = Math.min(cw - 3, 24), bh = Math.min(ch - 1, 6);
  const at = (id) => { const [c, r] = PLACES[id].map; return [L + c * cw + Math.floor((cw - bw) / 2), top + r * ch]; }, near = (id) => PLACES[id].exits.some((e) => T.seen[e.to] && PLACES[e.to].area === area);
  for (const id of ids) for (const e of PLACES[id].exits) {
    if (PLACES[e.to].area !== area || (!T.seen[id] && !T.seen[e.to])) continue; const [x, y] = at(id), [X, Y] = at(e.to), c = T.lit[id] && T.lit[e.to] ? GOLD : PATH, mx = x + Math.floor(bw / 2), my = y + Math.floor(bh / 2), Mx = X + Math.floor(bw / 2), My = Y + Math.floor(bh / 2);
    if (my === My) { for (let i = Math.min(mx, Mx) + 1; i < Math.max(mx, Mx); i++) ui.text(i, my, '-', c); } else if (mx === Mx) { for (let j = Math.min(my, My) + 1; j < Math.max(my, My); j++) ui.text(mx, j, '|', c); }
    else { const [a, b] = my < My ? [[mx, my], [Mx, My]] : [[Mx, My], [mx, my]]; for (let j = a[1] + 1; j <= b[1]; j++) ui.text(a[0], j, '|', c); for (let i = Math.min(a[0], b[0]); i <= Math.max(a[0], b[0]); i++) ui.text(i, b[1], '-', c); }
  }
  for (const id of ids) {
    if (!T.seen[id] && !near(id)) continue; const [x, y] = at(id), known = T.seen[id], here = T.place === id, c = here ? GOLD : known ? INK : DIM, names = known ? wrap(PLACES[id].name, bw - 2) : ['?'];
    for (let i = 0; i < bh; i++) ui.text(x, y + i, i === 0 || i === bh - 1 ? '+' + (here ? '=' : '-').repeat(bw - 2) + '+' : '|' + ' '.repeat(bw - 2) + '|', T.lit[id] ? GOLD : here ? INK : [110, 80, 90], 0.96);
    const asks = asksOf(T, id), marks = [...(goal.includes(id) ? [['!', TRACK]] : goalIn(T, id) ? [['!', GOLD]] : []), ...(asks ? [[`?${asks}`, BLUE]] : [])]; let mx = x + bw - 2; for (const [s, k] of marks.reverse()) { mx -= s.length + 1; ui.text(mx, y, ` ${s} `, k, 0.96); }   // вопросы и заказы видны прямо на карте мира
    const note = here ? J.here : T.lit[id] ? J.lit : J.dark; if (known && bh <= 4) ui.text(x + Math.floor((bw - note.length - 2) / 2), y + bh - 1, ` ${note} `, T.lit[id] || here ? GOLD : DIM, 0.96);   // тесно — подпись встаёт на рамку
    const rows2 = [...names, ...(known && bh > 4 ? [note] : [])].slice(0, bh - 2), y1 = y + 1 + Math.floor((bh - 2 - rows2.length) / 2); rows2.forEach((s, i) => ui.text(x + Math.floor((bw - s.length) / 2), y1 + i, s, i < names.length ? c : T.lit[id] ? GOLD : DIM));
  }
}

const SIGN = { fir: ['*', [255, 220, 150]], spruce: ['^', GREEN], gifts: ['=', RED], snowman: ['8', INK], kamakura: ['n', INK], bank: ['~', [190, 205, 235]], steps: ['=', PATH], bigbell: ['0', GOLD], barrel: ['0', WOOD], icelamp: [',', BLUE], block: ['o', WOOD], boards: ['=', PATH], roof: ['+', WOOD], store: ['#', WOOD], lodge: ['#', WOOD], crate: ['=', PATH], net: ['=', PATH], pier: ['=', WOOD], menhir: ['0', INK], cairn: ['8', PATH], drift: ['~', [190, 205, 235]], pyre: ['*', RED], stage: ['=', RED], screen: ['|', GOLD], viewer: ['u', DIM], drum: ['0', RED], poster: ['?', GOLD], wall: ['#', WOOD], home: ['n', [255, 190, 110]], house: ['#', WOOD], hall: ['#', WOOD], forge: ['#', RED], shed: ['#', WOOD], hut: ['#', WOOD], ruin: ['%', DIM], pavilion: ['#', PINK], gate: ['=', RED], torii: ['=', RED], bridge: ['=', WOOD], dock: ['=', WOOD], well: ['0', BLUE], bell: ['0', GOLD], shrine: ['0', RED], tent: ['^', PATH], tentlow: ['^', PATH], campfire: ['*', RED], stoneman: ['8', INK], tomb: ['+', INK], rock: ['0', DIM], crag: ['^', DIM], lamp: [',', GOLD], cherry: ['*', PINK], wisteria: ['*', [190, 150, 255]], maple: ['*', RED], willow: ['*', GREEN], pine: ['^', GREEN], bamboo: ['|', GREEN], lone: ['*', GREEN], twisted: ['*', DIM], dead: ['Y', DIM], hedge: ['#', GREEN], stall: ['=', GOLD], boat: ['=', WOOD], mill: ['#', WOOD], villa: ['#', INK], palace: ['#', GOLD], tower: ['0', GOLD], awning: ['=', BLUE], parasol: ['o', RED], salt: ['^', INK], tub: ['0', WATER], blades: ['+', DIM], bench: ['=', PATH], notice: ['=', [255, 220, 150]], jizo: ['i', RED], door: ['n', DIM] };
/** Где уже проходили: на карте видно всё, что рядом с этими клетками. */
function knows(T) { const trod = (T.trod[T.place] || []).map((c) => [Math.floor(c / 32) * 6 - 57, (c % 32) * 6 - 57]); return (x, z) => trod.some(([a, b]) => Math.abs(a - x) < 11 && Math.abs(b - z) < 11); }
/** Что под ногами в точке: знак и цвет; null — просто земля. */
function soil({ span, map }, x, z) {
  const N = Math.sqrt(map.length / 4), a = Math.floor((x / span + 1) / 2 * N), b = Math.floor((z / span + 1) / 2 * N); if (a < 0 || b < 0 || a >= N || b >= N) return null;
  const o = (b * N + a) * 4; return map[o + 1] > 128 ? ['~', WATER] : map[o] > 128 ? ['.', PATH] : map[o + 2] > 128 ? ['"', [150, 170, 80]] : map[o + 3] > 128 ? [',', PINK] : null;
}
/** Есть ли жителю что сказать нового. */
const fresh = (w, o) => { const t = talkOf(w, o); return t && !w.tale.heard[t]; };

/** Компас вверху посередине: лента сторон света крутится вместе с камерой, на ней — куда идти. Стоит смотреть прямо на знак — под лентой написано, что это и далеко ли.
 *  h — чья это героиня, mid — середина ленты, U — сколько знаков от середины до края, y — строка. */
const HALF_VIEW = 1.75, MARK = 5;   // лента показывает по сто градусов в обе стороны; подпись — у знака не дальше пяти знакомест от середины
export function drawCompass({ ui, g }, h, mid, y, U) {
  const w = g.world, T = w.tale, P = PLACES[T.place], yaw = g.view[2], N = TEXT.hud.compass, [hx, hz] = P.half, fade = (u) => 1 - 0.62 * (Math.abs(u) / U) ** 2, tint = (c, u) => c.map((v) => v * fade(u));
  const col = (dx, dz) => Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw)) / HALF_VIEW * U;   // куда на ленте попадает направление
  for (let j = 0; j < 2; j++) ui.text(mid - U - 1, y + j, ' '.repeat(U * 2 + 3), INK, j ? 0.62 : 0.8);
  for (let u = -U; u <= U; u++) ui.text(mid + u, y + 1, '-', tint([120, 104, 92], u));
  for (let i = 0; i < 24; i++) {   // деление через пятнадцать градусов, буква — через сорок пять
    const a = i * Math.PI / 12, u = Math.round(col(Math.sin(a), -Math.cos(a))), s = i % 3 ? '.' : N.sides[i / 3], x = u - Math.floor((s.length - 1) / 2); if (x < -U || x + s.length - 1 > U) continue;
    ui.text(mid + x, y, s, tint(i % 3 ? [110, 100, 96] : i ? INK : GOLD, u));
  }
  ui.text(mid, y + 1, '+', [190, 170, 140]);
  const list = [], add = (x, z, s, c, name, stick = false) => { const u = col(x - h.x, z - h.z), d = Math.hypot(x - h.x, z - h.z); if (d > 1.6 && (stick || Math.abs(u) <= U)) list.push({ u: clamp(Math.round(u), -U, U), d, s: Math.abs(u) <= U ? s : u > 0 ? '>' : '<', c, name, stick }); };
  for (const e of P.exits) { const n = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[e.side]; add(n[0] ? n[0] * hx : e.at, n[1] ? n[1] * hz : e.at, '^', PATH, T.seen[e.to] ? N.road(PLACES[e.to].name) : N.dark); }
  add(...P.lantern, '*', T.lit[T.place] ? GOLD : BLUE, N.lantern);
  const far = (o) => Math.hypot(o.x - h.x, o.z - h.z); for (const o of w.folk.filter((q) => q.job !== 'sleep' && far(q) < 16 && fresh(w, q)).sort((p, q) => far(p) - far(q)).slice(0, 3)) add(o.x, o.z, 'o', [150, 235, 140], o.name);   // трое ближайших, кому есть что сказать: лента не должна рябить
  for (const [x, z, s] of pinsOf(w)) if (s !== '+') add(x, z, s, PIN[s], s === '?' ? N.spot : N.job);
  if (w.cart) add(w.cart.x, w.cart.z, 'M', GOLD, N.cart, true);
  for (const e of w.ents) if (e.player !== undefined && !e.friend && e !== h) add(e.x, e.z, '@', SEAT[e.player], g.names[e.player] || TEXT.player(e.player + 1), true);
  const id = !w.arena && pinned(g, w); if (id) { const A = aimsOf(w, id).sort((p, q) => Math.hypot(p[0] - h.x, p[1] - h.z) - Math.hypot(q[0] - h.x, q[1] - h.z)); A.forEach(([x, z], i) => add(x, z, '!', TRACK, QUESTS[id].name, !i)); }
  for (const m of list) ui.text(mid + m.u, y + 1, m.s, tint(m.c, m.stick ? 0 : m.u));   // цель выбранного задания рисуем последней: она поверх остальных
  const look = list.filter((m) => Math.abs(m.u) <= MARK).sort((p, q) => (q.stick - p.stick) || ((p.s === 'o') - (q.s === 'o')) || Math.abs(p.u) - Math.abs(q.u) || p.d - q.d)[0], goal = list.findLast((m) => m.stick && m.c === TRACK);
  const line = (m, u, s) => { const x = clamp(mid + u - Math.floor(s.length / 2), mid - U - 1, mid + U + 2 - s.length); ui.text(x, y + 2, s, m.c, 0.8); return [x, x + s.length]; };
  const at = look ? line(look, 0, ` ${look.name}, ${TEXT.hud.metres(Math.round(look.d))} `) : null;
  if (goal && goal !== look) { const s = ` ${TEXT.hud.metres(Math.round(goal.d))} `, x = clamp(mid + goal.u - Math.floor(s.length / 2), mid - U - 1, mid + U + 2 - s.length); if (!at || x >= at[1] || x + s.length <= at[0]) ui.text(x, y + 2, s, TRACK, 0.8); }
}
/** План места: видно то, рядом с чем уже проходили. */
function place({ ui, g, w, T, L, IW, top, rows }) {
  const id = T.place, P = PLACES[id], room = roomOf(w.room), [hx, hz] = P.half, H2 = rows - 2, k = Math.max(hx * 2 / (IW - 2), hz * 2 / H2 / 2.05), cw = Math.min(IW - 2, Math.round(hx * 2 / k)), ch = Math.min(H2, Math.round(hz * 2 / (k * 2.05))), X = L + Math.floor((IW - cw) / 2), Y = top + 1;
  const known = knows(T), col = (x) => X + Math.floor((x + hx) / (hx * 2) * cw), row = (z) => Y + Math.floor((z + hz) / (hz * 2) * ch), put = (x, z, s, c) => { if (Math.abs(x) <= hx && Math.abs(z) <= hz && known(x, z)) ui.text(Math.min(X + cw - 1, col(x)), Math.min(Y + ch - 1, row(z)), s, c, 0.94); };
  ui.text(L + Math.floor((IW - P.name.length) / 2), top, P.name, T.lit[id] ? GOLD : INK);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const x = ((i + 0.5) / cw * 2 - 1) * hx, z = ((j + 0.5) / ch * 2 - 1) * hz; if (!known(x, z)) { if ((i + j * 3) % 7 === 0) ui.text(X + i, Y + j, '.', [46, 42, 52]); continue; }
    const s = soil(room.land, x, z); if (s) ui.text(X + i, Y + j, s[0], s[1]); else if ((i * 7 + j * 13) % 11 === 0) ui.text(X + i, Y + j, ',', [70, 100, 70]);
  }
  for (const [kind, x, z] of room.props) { const s = SIGN[kind]; if (s) put(x, z, s[0], s[1]); }
  for (const c of room.boxes) if (!c.inner && (c.hx * 2 > k * 1.5 || c.hz * 2 > k * 3)) for (let a = -c.hx; a <= c.hx; a += k) for (let b = -c.hz; b <= c.hz; b += k * 2) put(c.x + a, c.z + b, '#', WOOD);
  put(P.lantern[0], P.lantern[1], '*', T.lit[id] ? GOLD : BLUE);
  for (const o of w.folk) if (known(o.x, o.z)) put(o.x, o.z, 'o', fresh(w, o) ? GOLD : [150, 235, 140]);
  for (const [x, z, s] of pinsOf(w)) if (s !== '+' || known(x, z)) ui.text(Math.min(X + cw - 1, col(x)), Math.min(Y + ch - 1, row(z)), s, PIN[s], 0.94);
  if (w.cart) ui.text(col(w.cart.x), row(w.cart.z), 'M', GOLD, 0.94);
  const follow = pinned(g, w), aims = follow ? aimsOf(w, follow) : [];
  for (const e of P.exits) { const x = e.side === 'e' ? hx - 0.1 : e.side === 'w' ? -hx : e.at, z = e.side === 's' ? hz - 0.1 : e.side === 'n' ? -hz : e.at, s = { n: '^', s: 'v', w: '<', e: '>' }[e.side]; if (known(x, z)) ui.text(Math.min(X + cw - 1, col(x)), Math.min(Y + ch - 1, row(z)), s, GOLD, 0.94); }
  for (const [x, z] of aims) ui.text(clamp(col(x), X, X + cw - 1), clamp(row(z), Y, Y + ch - 1), '!', TRACK, 0.94);
  for (const h of w.ents) if (h.player !== undefined) ui.text(col(h.x), row(h.z), '@', h.player === w.lead ? INK : SEAT[h.player], 0.94);
  const note = IW >= J.legend.length ? J.legend : J.legendShort; ui.text(L + Math.floor((IW - note.length) / 2), top + rows - 1, note, DIM);
}
