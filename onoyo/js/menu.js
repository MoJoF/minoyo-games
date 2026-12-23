// Экраны поверх боя: меню, общий стол на одном экране, комната по сети, бонусы, разговоры, итоги.
import { HEROES, HERO_IDS } from './heroes.js';
import { BOONS, has } from './boons.js';
import { LAST, SCENES, lineOf } from './run.js';
import { PLACES } from './places.js';
import { wordOf } from './tale.js';
import { goodHave, goodText } from './road.js';
import { known, sheetOf } from './boards.js';
import { TEXT } from './text.js';
import { boardsOf, devices, button, brand, hint, named } from './hints.js';
import { ACTS, DEVS, changed, isKeys, keyOf, nameOf } from './keys.js';
import { clamp } from './math.js';
import { drawShell } from './festhud.js';

export const INK = [232, 222, 206], DIM = [162, 155, 160], RED = [240, 70, 84], GOLD = [250, 200, 96], BLUE = [130, 205, 255], PINK = [255, 150, 190], TRACK = [255, 120, 175], DLC = [192, 160, 255];   // TRACK — всё, что касается задания, за которым следит игрок
export const SEAT = [[255, 120, 140], [130, 205, 255], [150, 235, 140], [250, 200, 96]];   // цвета игроков
/** Разбивка на строки не длиннее n. */
export function wrap(s, n) { const out = ['']; for (const w of s.split(' ')) { const l = out[out.length - 1]; if (l && l.length + w.length + 1 > n) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; } return out; }
/** Жизни делениями в строке не шире w: полное — [#], потерянное — [ ]. Много жизней — деления теснее: [##], [#], [#|#], [##]. big — самое широкое деление. */
export function lives(e, w, big = 4) {
  const all = (full, none, gap = '') => Array.from({ length: e.maxHp }, (_, i) => (i < e.hp ? full : none)).join(gap), n = e.maxHp;
  return n * 4 <= w && big > 3 ? all('[##]', '[  ]') : n * 3 <= w ? all('[#]', '[ ]') : n * 2 < w ? `[${all('#', ' ', '|')}]` : n + 2 <= w ? `[${all('#', ' ')}]` : `[#] ${Math.max(0, e.hp)}/${n}`;
}
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export const lampsOf = (T) => Object.keys(PLACES).filter((id) => T.lit[id]).length;
/** Что на каком экране меню: заголовок, строки над списком и сам список. Пояснение (пятое) видно, когда есть место; ползунок — { v, key }. */
export function menuPage(g) {
  const T = g.saved, R = g.rec, X = TEXT.menu, back = ['Back', 'back', X.back, DIM], way = T && [X.way(PLACES[T.place].name, clock(T.time)), X.done(lampsOf(T), Object.keys(PLACES).length, T.mem.length)];
  const list = (P, rows) => [...rows.map(([key, id]) => [key, '', P[id]]), back];
  switch (g.page) {
    case 'story': return { title: X.story.title, head: [...way, ''], rows: list(X.story, [['Go', 'go'], ['Anew', 'anew'], ['Slots', 'slots']]) };
    case 'slots': { const N = X.slots; return { title: N.title, head: [''], rows: [...g.shelf.map((t, i) => { const on = i === g.slot; return ['Slot:' + i, '', t ? N.full(i + 1, PLACES[t.place].name, clock(t.time), on) : N.empty(i + 1, on), on ? GOLD : null]; }), ['Move', '', N.move], back] }; }
    case 'tale': return { title: X.together.title, head: [...way, ''], rows: [['Go', '', X.story.go], ...list(X.story, [['Anew', 'anew']])] };
    case 'anew': return { title: X.anew.title, head: T ? [X.anew.erase, way[0], ''] : [''], rows: [...list(X.anew, [['Five', 'five'], ['Three', 'three']]).slice(0, 2), ...(g.together ? [] : list(X.story, [['Slots', 'slots']]).slice(0, 1)), back] };
    case 'fight': return { title: X.fight.title, head: [R.wins ? X.fight.wins(R.wins, clock(R.time)) : R.depth ? X.fight.depth(R.depth, LAST) : '', g.best ? X.fight.best(g.best) : ''], rows: list(X.fight, [['Run', 'run'], ['Waves', 'waves'], ['Learn', 'learn']]) };
    case 'friends': return { title: X.friends.title, head: [''], rows: list(X.friends, [['CouchTale', 'couchTale'], ['OnlineTale', 'onlineTale'], ['Couch', 'couch'], ['Online', 'online']]) };
    case 'settings': { const N = X.settings; return { title: N.title, head: g.muted ? [N.muted, ''] : [''], rows: [['sfx', '', { v: g.volume('sfx'), name: N.sfx }], ['music', '', { v: g.volume('music'), name: N.music }], ['bright', '', { v: g.bright, name: N.bright }], ['KeyG', 'size', N.size(g.detailName)], ...(g.canShake() ? [['Shake', '', N.shake(g.shake)]] : []), ...(g.canFull ? [['Full', 'full', N.full(g.full)]] : []), ...(g.pads ? [['Pads', '', N.pads(N.padKinds[g.brand])]] : []), ['KeyN', 'map', N.map(g.showMap)], ['Goal', '', N.goal(!g.hideGoal)], ['AutoRun', '', g.autoRun ? hint(N.autoOn, g) : N.autoOff], ['Eco', '', N.eco(g.eco)], ['KeyV', 'fps', N.fps(g.showFps)], ['keys', '', N.keys], back] }; }
    case 'party': { const N = X.party, w = g.world; return { title: N.title, head: [N.head, ''], rows: [...w.tale.party.filter((k) => k !== 'yaomi').map((k) => { const e = w.ents.find((q) => q.kind === k && q.player !== undefined), own = e && !e.friend && e.player !== w.lead; return ['With:' + k, '', (own ? N.plays : e ? N.walks : N.waits)(HEROES[k].name), e ? HEROES[k].color : DIM]; }), back] }; }
    case 'keys': return { title: X.keys.title, head: keysOf(devices(g), brand(g), g.autoRun), rows: [...(g.touch ? [] : X.keys.boards.map((s, n) => ['Board:' + n, '', s])), ...(g.mode === 'menu' ? [['Learn', '', X.fight.learn]] : []), back] };
    case 'bind': { const N = X.keys, W1 = 34, row = (a) => { const s = g.wait === a ? N.press : nameOf(keyOf(g.board, a), true), act = a === 'run' && g.autoRun ? N.slow[0] : N.acts[a]; return act + ' ' + '.'.repeat(Math.max(2, W1 - act.length - s.length)) + ' ' + s; }; return { title: N.boards[g.board], head: [g.wait ? (g.refused ? N.refused : N.cancel) : N.swap, ''], rows: [...ACTS.map((a) => ['Act:' + a, '', row(a), g.wait === a ? PINK : null]), ...(changed(g.board) ? [['Factory', '', N.factory]] : []), back] }; }
    case 'first': return { title: X.first.title, head: [''], rows: list(X.first, [['Learn', 'learn'], ['Straight', 'straight']]) };
    default: { const N = X.main; return { title: N.title, head: [''], rows: [['story', '', N.story], ['fight', '', N.fight], ['friends', '', N.friends], ['feats', '', N.feats], ['settings', '', N.settings]] }; }
  }
}
/** Управление: строки «что — чем». У клавиатуры два столбца — первый и второй игрок; если рядом ещё и геймпад — клавиатура и геймпад. */
export function keysOf(dev, br, auto = false) {
  const T = TEXT.menu.keys, own = (L) => (auto ? L.map((r) => (r[1] === T.slow[1] ? T.slow : r)) : L), col = (L) => L.map(([a, k, p]) => `${(a && a + ' ').padEnd(19, a ? '.' : ' ')} ${k.padEnd(18)}${p.padEnd(16)}`);
  if (dev === 'both') return ['', ...col([T.bothHead, ...own(T.both).map((r) => [r[0], named(r[1], br, [0]), named(r[2], br)])]), '', T.parry, ''];
  if (dev === 'keyboard') return ['', ...col([T.keyHead, ...own(T.keyboard).map(([a, k]) => [a, named(k, br, [0], true), named(k, br, [1], true)])]), '', T.parry, ''];
  return ['', ...named(T[dev], br).map(([a, b]) => a + ' ' + '.'.repeat(Math.max(2, 40 - a.length - b.length)) + ' ' + b), '', T.parry, ''];
}

/** Список строк с нажатием: rows — [клавиша, её имя в TEXT.buttons, текст, цвет]; выбранная помечена. head — строки над списком. Телефону лёжа длинный список — в два столбца: иначе в строку не попасть пальцем. */
export function drawList(C, title, rows, head = [], y0 = -1) {
  const { ui, g, W, H, ux, uy, mid, box } = C, dev = devices(g), two = g.touch && W >= 90 && rows.length > 7 && (H - 5 - head.length) / rows.length < 2, lines = two ? Math.ceil(rows.length / 2) : rows.length;
  const bw = two ? Math.min(W - 2, 104) : Math.min(W - 2, clamp(Math.max(...head.map((s) => s.length), ...rows.map((r) => (r[2].length || 0) + 4)) + 6, 50, 60)), gap = Math.max(1, Math.min(g.touch ? 3 : 2, Math.floor((H - 5 - head.length) / lines))), bh = lines * gap + 4 + head.length, x = Math.floor((W - bw) / 2), cw = two ? Math.floor(bw / 2) : bw;
  const y = y0 >= 0 && y0 + bh <= H ? y0 : Math.max(0, Math.floor((H - bh) / 2));
  box(x, y, bw, bh, 0.88); mid(y + 1, title, GOLD); head.forEach((s, i) => mid(y + 2 + i, cut(s, bw - 4), DIM));
  g.cur = Math.min(g.cur || 0, rows.length - 1); g.rows = rows.map((r) => r[0]);
  rows.forEach(([key, name, s, c], i) => {
    const X = x + (two && i >= lines ? cw : 0), yy = y + 3 + head.length + (two ? i % lines : i) * gap, on = i === g.cur && !g.touch, put = (Y, t, col) => (two ? ui.text(X + (cw - t.length) / 2, Y, t, col) : mid(Y, t, col));
    if (s.name) {   // ползунок: влево и вправо
      const n = Math.round(s.v * 10), t = `${s.name.padEnd(8)}${g.touch ? '[ - ]' : on ? '<' : ' '} ${'#'.repeat(n)}${'.'.repeat(10 - n)} ${g.touch ? '[ + ]' : on ? '>' : ' '} ${String(n * 10).padStart(3)}%`; put(yy, t, on ? GOLD : INK);
      for (const [k, sign] of [[0, '-'], [1, '+']]) g.taps.push({ x: (X + k * cw / 2) * ux, y: (yy + 0.5 - gap / 2) * uy, w: cw / 2 * ux, h: gap * uy, key: key + sign }); return;
    }
    const t = g.touch ? `[  ${s}  ]` : on ? `>> ${s} <<` : s;
    put(yy, cut(t, cw - 4), on ? GOLD : c || INK); const b = button(name, dev, brand(g), boardsOf(g)); if (b && x + bw - 3 - b.length > (W + t.length) / 2 + 1) ui.text(x + bw - 3 - b.length, yy, b, [124, 118, 128]);
    g.taps.push({ x: X * ux, y: (yy + 0.5 - gap / 2) * uy, w: cw * ux, h: gap * uy, key });
  });
  return y + bh;
}

/** Общий стол: каждый садится со своим геймпадом или клавиатурой и выбирает героиню. */
export function drawCouch(C) {
  const { ui, g, W, H, ux, uy, mid, box } = C, N = TEXT.couch, S = g.seats, n = 4, two = W < 100, cw = Math.min(30, Math.floor((W - 2) / (two ? 2 : n))), cols = two ? 2 : n, free = [0, 1].filter((n) => !S.some((s) => s.dev === DEVS[n])), idle = g.pads - S.filter((s) => !isKeys(s.dev)).length, sit = named(N.sit[!free.length ? 'pad' : idle ? 'both' : 'keyboard'], brand(g), free), x0 = Math.floor((W - cw * cols) / 2), bh = 7, y0 = Math.max(4, Math.floor(H / 2 - (two ? bh : bh / 2)));
  mid(y0 - 3, ` ${g.kind === 'story' ? N.titleStory : N.title} `, GOLD, 0.8);
  for (let i = 0; i < n; i++) {
    const s = S[i], x = x0 + (i % cols) * cw, y = y0 + (two && i > 1 ? bh : 0); box(x, y, cw - 1, bh, 0.85); const put = (dy, t, c) => ui.text(x + (cw - 1 - t.length) / 2, y + dy, t, c);
    if (!s) { put(2, N.seat(i + 1), DIM); put(4, sit, DIM); continue; }
    const h = HEROES[HERO_IDS[s.hero]], fixed = g.kind === 'story' && !i; put(0, ` ${TEXT.player(i + 1)} ${isKeys(s.dev) ? N.halves[DEVS.indexOf(s.dev)] : N.pad} `, SEAT[i]); put(2, s.ready || fixed ? h.name.toUpperCase() : `< ${h.name.toUpperCase()} >`, h.color); put(3, g.kind === 'story' ? (i ? N.mate : N.lead) : h.role, DIM); if (!s.ready && !fixed) put(4, hint(N.turn, g, i), DIM); put(5, s.ready ? N.ready : hint(N.choose, g, i), s.ready ? GOLD : INK);
    g.taps.push({ x: x * ux, y: y * uy, w: cw * ux, h: bh * uy, key: 'Seat' + i });
  }
  const y = y0 + bh * (two ? 2 : 1) + 1;
  mid(y, ` ${S.length < 2 ? (g.pads ? N.few : N.noPads) : S.every((s) => s.ready) ? N.go : g.kind === 'story' ? N.waitStory : N.wait} `, PINK, 0.8);
  mid(y + 2, named(N.back[g.touch ? 'touch' : g.pads ? 'both' : 'keyboard'], brand(g)), DIM, 0.8); g.taps.push({ x: 0, y: (y + 1) * uy, w: W * ux, h: 3 * uy, key: 'Escape' });
}

/** Кто в комнате: рядом с выбором героини. */
export function drawRoom(C, x, y, w) {
  const { ui, g } = C, N = TEXT.net, R = g.room, side = [N.room(R.code), GOLD];
  ui.text(x, y, side[0], side[1], 0.8); let yy = y + 1;
  for (const p of R.players) { const h = R.picks[p.slot]; ui.text(x, yy++, cut(`${p.id === R.host ? '*' : ' '} ${p.name}${p.id === R.you ? N.you : ''}${p.away ? N.away : ''} — ${h ? HEROES[h].name : '…'}`, w), SEAT[p.slot], 0.8); }
  const kind = N.kinds[g.kind], lead = g.host && !R.busy; ui.text(x, yy, cut(lead ? hint(N.change, g, 0, kind) : N.mode(kind), w), lead ? PINK : DIM, 0.8); if (lead) g.taps.push({ x: x * C.ux, y: (yy - 0.6) * C.uy, w: w * C.ux, h: 2 * C.uy, key: 'KeyX' }); yy += g.touch ? 2 : 1;
  ui.text(x, yy, cut(R.players.length < 4 ? hint(N.copy, g, 0) : N.full, w), DIM, 0.8); g.taps.push({ x: x * C.ux, y: (yy - 0.6) * C.uy, w: w * C.ux, h: 2.2 * C.uy, key: 'KeyC' });
  return yy + 1;
}

/** Выбор бонуса: столбец карточек на каждую местную героиню. */
export function drawBoons(C) {
  const { ui, g, W, H, ux, uy, mid, box } = C, N = TEXT.boonPick, w = g.world, mine = w.ents.filter((e) => g.mine.includes(e.player)), n = mine.length || 1, cw = Math.min(n > 1 ? 46 : 58, Math.floor(W / n) - 1), x0 = Math.floor((W - (cw + 1) * n + 1) / 2);
  const slim = H < 26, ch = slim ? 5 : 6, top = Math.max(2, Math.floor((H - ch * 3 - 4) / 2));
  mid(top - 1, ` ${N.title} `, GOLD, 0.8);
  mine.forEach((h, k) => {
    const x = x0 + k * (cw + 1), at = g.choice[h.player] || 0; if (n > 1) { ui.text(x + 1, top, `${TEXT.player(h.player + 1)} ${HEROES[h.kind].name}`, SEAT[h.player], 0.8); if (h.offer) { const s = cut(hint(N, g, h.player), cw - 2); ui.text(x + (cw - s.length) / 2, Math.min(H - 1, top + 2 + ch * 3), s, DIM, 0.8); } }
    if (!h.offer) { box(x, top + 1, cw, 3, 0.85); ui.text(x + 2, top + 2, N.waiting, DIM); return; }
    h.offer.forEach((id, i) => {
      const b = BOONS[id], y = top + 1 + i * ch, on = i === at, c = b.rare ? GOLD : b.hero ? HEROES[b.hero].color : INK, lv = has(h, id), lines = wrap(b.text, cw - 6).slice(0, ch - 3), y1 = y + 1 + Math.floor((ch - 3 - lines.length) / 2); box(x, y, cw, ch, on ? 0.95 : 0.8);
      ui.text(x + 2, y1, `${on ? '>' : ' '} ${b.name}${lv ? ' ' + 'I'.repeat(lv + 1) : ''}`, on || b.rare ? c : c.map((v) => v * 0.75)); const tag = b.rare ? N.rare : b.hero ? N.own : ''; ui.text(x + cw - 2 - tag.length, y1, tag, DIM);
      lines.forEach((s, j) => ui.text(x + 4, y1 + 1 + j, s, on ? INK : DIM));
      g.taps.push({ x: x * ux, y: y * uy, w: cw * ux, h: ch * uy, key: `Boon${i}` });
    });
  });
  const wait = w.ents.filter((e) => e.player !== undefined && e.offer && !g.mine.includes(e.player)).map((e) => HEROES[e.kind].name);
  if (n < 2) mid(Math.min(H - 1, top + 2 + ch * 3), wait.length && !mine.some((h) => h.offer) ? ` ${N.others(wait.join(', '))} ` : ` ${hint(N, g, g.me)} `, DIM, 0.8);
}

/** Разговор: кто говорит и что; буквы набегают. */
export function drawStory(C) {
  const { ui, g, W, H, mid, box } = C, w = g.world, me = w.ents.find((e) => e.player === g.me) || w.ents[0], l = lineOf(w.scene, w.line, me.kind); if (!l) return;
  const bw = Math.min(W - 2, 76), x = Math.floor((W - bw) / 2), rows = wrap(l.text, bw - 6), bh = Math.max(3, rows.length) + 4, y = H - bh - (H > 30 ? 3 : 0), hero = l.who === 'hero', who = hero ? HEROES[me.kind].name : l.who;
  box(x, y, bw, bh, 0.9); if (who) ui.text(x + 3, y, ` ${who.toUpperCase()} `, hero ? HEROES[me.kind].color : RED);
  let n = Math.floor(w.phaseT * 60); rows.forEach((s, i) => { ui.text(x + 3, y + 2 + i, s.slice(0, Math.max(0, n)), who ? INK : [200, 190, 215]); n -= s.length; });
  const t = hint(TEXT.words.next, g); ui.text(x + bw - 3 - t.length, y + bh - 1, ` ${t} `, DIM);
  ui.text(x + 3, y + bh - 1, ` ${w.line + 1}/${SCENES[w.scene].length} `, DIM);
  if (g.touch) { ui.text(x + bw - 16, y - 2, TEXT.words.skip, DIM, 0.7); g.taps.push({ x: (x + bw - 18) * C.ux, y: (y - 3) * C.uy, w: 18 * C.ux, h: 3 * C.uy, key: 'Escape' }); }
}

/** Карточка товара: как называется, что даёт, сколько такого уже есть и хватает ли монет. */
function goodCard(w, me, { what, label, cost }, n) {
  const N = TEXT.trade, [have, max] = goodHave(w.tale, what, me), left = cost - (w.tale.items.mon || 0), B = BOONS[what];
  return [[B ? `${label} — ${B.name}` : label, GOLD], ...wrap(N.gives(goodText(what)), n).map((s) => [s, [150, 235, 140]]), [max && have >= max ? N.enough : N.have(have, max), max && have >= max ? RED : DIM], ...(left > 0 ? [[N.short(left), RED]] : [])];
}
/** Раскладка ответов под палец: столько столбцов, чтобы кнопки поместились и сцену над ними было видно. uy — высота строки в точках, extra — сколько строк занято не кнопками. */
export function layChoice(ask, W, H, uy, extra, wide = 100) {
  const bw = Math.min(W - 2, wide), all = [];
  for (const more of [true, false]) for (const gap of [1, 0]) for (const cols of [1, 2, 3]) {
    const cw = Math.floor((bw - 4 - (cols - 1) * 2) / cols); if (cols > 1 && cw < 22) continue;
    const cells = ask.map(([t, , m]) => [...wrap(t, cw - 4).map((s) => [s, 1]), ...(more && m ? wrap(m, cw - 4).map((s) => [s, 0]) : [])]), rows = [];
    for (let i = 0; i < cells.length; i += cols) rows.push(Math.max(3, Math.ceil(44 / uy) - gap, ...cells.slice(i, i + cols).map((c) => c.length + 2)));
    all.push({ bw, cw, cols, gap, cells, rows, bh: extra + rows.reduce((a, b) => a + b, 0) + gap * (rows.length - 1) });
  }
  return all.find((o) => o.bh <= H * 0.64) || all.find((o) => o.bh <= H - 1) || all.reduce((a, b) => (b.bh < a.bh ? b : a));
}
/** Выбор на телефоне и планшете: реплика сверху, под ней крупные кнопки. */
function drawChoice(C, l, me) {
  const { ui, g, W, H, ux, uy, box } = C, w = g.world, wide = l.note ? 64 : 100, inner = Math.min(W - 2, wide) - 6, rows = wrap(l.text, inner), card = l.good ? goodCard(w, me, l.good, inner) : [], sign = l.note ? 1 : 0, head = rows.length + 2 + sign + (card.length ? card.length + 1 : 0), L = layChoice(l.ask, W, H, uy, head + 1, wide);
  const x = Math.floor((W - L.bw) / 2), y = l.note ? Math.max(0, Math.floor((H - L.bh) / 2)) : Math.max(0, H - L.bh - (H - L.bh > 8 ? 1 : 0)), who = l.note || (l.who === 'hero' ? HEROES.yaomi.name : l.who), own = Object.values(HEROES).find((h) => h.name === who);
  box(x, y, L.bw, L.bh, 0.94); if (who) ui.text(x + 3, y, ` ${who.toUpperCase()} `, own ? own.color : l.note ? GOLD : PINK); if (l.purse) { const s = ` ${TEXT.trade.purse(w.tale.items.mon || 0)} `; ui.text(x + L.bw - 3 - s.length, y, s, GOLD); }
  let n = l.fire ? 999 : Math.floor(w.phaseT * 70), yy = y + 1; rows.forEach((s, i) => { ui.text(x + 3, yy + i, s.slice(0, Math.max(0, n)), who ? INK : [200, 190, 215]); n -= s.length; }); if (sign) { const s = `— ${l.who}`; ui.text(x + L.bw - 4 - s.length, yy + rows.length, s, DIM); } yy += rows.length + 1 + sign;   // листок с доски: заголовок сверху, подпись под словами
  card.forEach(([s, c], i) => ui.text(x + 3, yy + i, s, c)); if (card.length) yy += card.length + 1;
  const f = g.finger, ready = w.phaseT > 0.45;   // первые мгновения кнопки не слушаются: палец ещё листает разговор
  L.cells.forEach((cell, k) => {
    const c = k % L.cols, r = Math.floor(k / L.cols), last = c === 0 && k === L.cells.length - 1, bw = last ? L.bw - 4 : L.cw, bh = L.rows[r], X = x + 2 + c * (L.cw + 2), Y = yy + L.rows.slice(0, r).reduce((a, b) => a + b + L.gap, 0);   // одинокая кнопка в последнем ряду — во всю ширину
    const zone = { x: (X - 1) * ux, y: (Y - L.gap / 2) * uy, w: (bw + 2) * ux, h: (bh + L.gap) * uy, key: 'Ask' + k }, on = ready && f && f.x >= zone.x && f.x < zone.x + zone.w && f.y >= zone.y && f.y < zone.y + zone.h, pal = Object.values(HEROES).find((h) => cell[0][0].startsWith(h.name + ':')), line = on ? GOLD : l.ask[k][1] ? [132, 112, 104] : [176, 140, 74], col = on ? GOLD : pal ? pal.color : INK;
    for (let j = 0; j < bh; j++) ui.text(X, Y + j, j === 0 || j === bh - 1 ? `+${'-'.repeat(bw - 2)}+` : `|${' '.repeat(bw - 2)}|`, line, on ? 1 : 0.94);
    const top = Y + Math.floor((bh - cell.length) / 2); cell.forEach(([s, main], j) => ui.text(X + Math.floor((bw - s.length) / 2), top + j, s, main ? col : DIM)); if (ready) g.taps.push(zone);
  });
  if (l.shell && y > 11) { const h = Math.min(21, y - 1), w1 = Math.min(L.bw, Math.round(h * 2.1)); drawShell(C, l.shell, Math.floor((W - w1) / 2), y - h, w1, h); }
}
/** Разговор в истории: реплика, ответы на выбор или листок из дневника. */
export function drawWords(C) {
  const { ui, g, W, H, ux, uy, box } = C, w = g.world, me = w.ents.find((e) => e.player === w.lead) || w.ents[0], l = wordOf(w.scene, w.line); if (!l) return; if (l.board) { drawBoard(C, l); return; } if (g.touch && l.ask) { drawChoice(C, l, me); return; }
  const sheet = l.page || l.note, bw = Math.min(W - 2, sheet ? 56 : 76), x = Math.floor((W - bw) / 2), rows = wrap(l.text, bw - 6), card = l.good ? goodCard(w, me, l.good, bw - 6) : [], ask = (l.ask || []).map(([t, , more]) => { const a = wrap(t, bw - 10); return more && H > 30 ? [...a, ...wrap(more, bw - 14).map((s) => ({ s }))] : a; }), gap = g.touch && H > 30 ? 1 : 0, n2 = ask.reduce((s, a) => s + a.length + gap, 0), bh = Math.max(2, rows.length) + 4 + (card.length ? card.length + 1 : 0) + (n2 ? n2 + 1 : 0), y = sheet ? Math.floor((H - bh) / 2) : H - bh - (H > 30 ? 2 : 0);
  const hero = l.who === 'hero', who = l.note || (hero ? HEROES.yaomi.name : l.who), own = Object.values(HEROES).find((h) => h.name === who), c = own ? own.color : sheet ? GOLD : PINK; box(x, y, bw, bh, 0.92); if (who) ui.text(x + 3, y, ` ${who.toUpperCase()} `, c);
  if (l.note) { const s = `— ${l.who}`; ui.text(x + bw - 4 - s.length, y + 2 + rows.length, s, DIM); } if (l.purse) { const s = ` ${TEXT.trade.purse(w.tale.items.mon || 0)} `; ui.text(x + bw - 3 - s.length, y, s, GOLD); }
  let n = l.fire ? 999 : Math.floor(w.phaseT * 70); rows.forEach((s, i) => { ui.text(x + 3, y + 2 + i, s.slice(0, Math.max(0, n)), who ? INK : [200, 190, 215]); n -= s.length; });
  let yy = y + 3 + Math.max(2, rows.length); if (card.length) { card.forEach(([s, c], i) => ui.text(x + 3, yy + i, s, c)); yy += card.length + 1; }
  ask.forEach((a, k) => { const on = g.ask === k && !g.touch; a.forEach((s, j) => (s.s ? ui.text(x + 8, yy + j, s.s, on ? [190, 214, 160] : DIM) : ui.text(x + 5, yy + j, (j ? '   ' : on ? '>> ' : `${k + 1}. `) + s, on ? GOLD : INK))); g.taps.push({ x: x * ux, y: (yy - gap / 2) * uy, w: bw * ux, h: (a.length + gap) * uy, key: 'Ask' + k }); yy += a.length + gap; });
  if (l.shell && y > 11) { const h = Math.min(21, y - 1), w1 = Math.min(bw, Math.round(h * 2.1)); drawShell(C, l.shell, Math.floor((W - w1) / 2), y - h, w1, h); }   // каким выйдет заряд
  const t = hint(TEXT.words[n2 ? 'ask' : 'next'], g); ui.text(x + bw - 4 - t.length, y + bh - 1, ` ${t} `, DIM);
  if (g.touch && !n2) { ui.text(x + bw - 16, y - 2, TEXT.words.skip, DIM, 0.7); g.taps.push({ x: (x + bw - 18) * ux, y: (y - 3) * uy, w: 18 * ux, h: 3 * uy, key: 'Escape' }); }
}

/** Доска объявлений: листки в ряд, у каждого заголовок, первые слова и отметка. Сколько листков в ряду — g.cols: по ним ходят стрелками. */
function drawBoard(C, l) {
  const { ui, g, W, H, ux, uy, box } = C, B = TEXT.boards, T = g.world.tale, notes = l.sheets, n = notes.length, bw = Math.min(W - 2, 104), cols = bw >= 88 ? Math.min(4, Math.ceil(n / 2)) : bw >= 60 ? 3 : 2, lines = Math.ceil(n / cols), cw = Math.floor((bw - 3) / cols), head = wrap(l.text, bw - 8), room = H - 6 - head.length, ch = clamp(Math.floor(room / lines), 5, 9), bh = head.length + lines * ch + 5, x = Math.floor((W - bw) / 2), y = Math.max(0, Math.floor((H - bh) / 2));
  g.cols = cols; box(x, y, bw, bh, 0.93); head.forEach((s, i) => ui.text(x + Math.floor((bw - s.length) / 2), y + 1 + i, s, GOLD));
  notes.forEach((key, i) => {
    const [name, text, , quest] = sheetOf(key), X = x + 2 + (i % cols) * cw + (Math.floor(i / cols) % 2), Y = y + 2 + head.length + Math.floor(i / cols) * ch + (ch > 6 ? i % 2 : 0), w1 = cw - 2, h1 = ch - 1 - (ch > 6 ? 1 : 0), on = g.ask === i && !g.touch, q = quest ? T.q[quest] : undefined, read = known(T, key), paper = q === -1 ? [120, 112, 100] : on ? GOLD : [205, 186, 146];
    for (let j = 0; j < h1; j++) ui.text(X, Y + j, j === 0 || j === h1 - 1 ? '+' + (on ? '=' : '-').repeat(w1 - 2) + '+' : (on ? '[' : '|') + ' '.repeat(w1 - 2) + (on ? ']' : '|'), paper, 0.6); ui.text(X + (w1 >> 1), Y, 'O', quest ? RED : BLUE);
    const mark = q === -1 ? B.done : q !== undefined ? B.taken : read ? '' : B.fresh, title = wrap(name, w1 - 4).slice(0, Math.max(1, h1 - 3)), left = h1 - 2 - title.length - (mark ? 1 : 0); title.forEach((s, j) => ui.text(X + 2, Y + 1 + j, s, q === -1 ? DIM : quest ? GOLD : INK));
    if (left > 0) wrap(text, w1 - 4).slice(0, left).forEach((s, j) => ui.text(X + 2, Y + 1 + title.length + j, s, [138, 130, 126])); if (mark) ui.text(X + w1 - 3 - mark.length, Y + h1 - 2, ` ${mark}`, q === -1 ? DIM : q !== undefined ? [150, 235, 140] : PINK);
    g.taps.push({ x: X * ux, y: Y * uy, w: w1 * ux, h: h1 * uy, key: 'Ask' + i });
  });
  const on = g.ask === n && !g.touch, s = on ? `>> ${B.leave} <<` : g.touch ? `[ ${B.leave} ]` : B.leave, Y = y + bh - 2; ui.text(x + Math.floor((bw - s.length) / 2), Y, s, on ? GOLD : INK); g.taps.push({ x: (x + bw / 2 - 16) * ux, y: (Y - 1) * uy, w: 32 * ux, h: 3 * uy, key: 'Ask' + n });
  const t = hint(B.how, g); if (t) ui.text(x + bw - 4 - t.length, y + bh - 1, ` ${t} `, DIM);
}

/** Итоги забега. */
export function drawEnd(C) {
  const { g, H } = C, N = TEXT.end, P = TEXT.pause, w = g.world, me = w.ents.find((e) => e.player === g.me) || w.ents.find((e) => e.player !== undefined), run = w.mode === 'run', R = g.rec;
  const got = me ? Object.entries(me.boons).map(([id, n]) => BOONS[id].name + (n > 1 ? ` ${n}` : '')).join(', ') : '';
  const head = run ? [w.won ? N.wonHead : N.room(w.depth, LAST), N.run(clock(w.time), w.kills, w.parries)] : [N.waves(w.wave, w.kills, w.parries)];
  head.push(g.fresh ? N.record : !run ? N.bestWave(g.best) : R.wins ? N.bestWins(R.wins, clock(R.time)) : N.bestRoom(R.depth));
  if (got && H > 24) head.push('', ...wrap(N.boons(got), 44).slice(0, 5)); head.push('');
  const guest = g.room && !g.host; drawList(C, w.won ? N.won : N.lost, guest ? [['Quit', 'leave', P.leave]] : [['Enter', '', N.again], ['KeyH', 'otherEnd', g.seats.length ? P.couch : P.hero], ['Quit', 'leave', N.menu]], guest ? [...head, N.guest] : head);
}
