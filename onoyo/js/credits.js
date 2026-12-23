// После развязки: титры и экран с дополнениями. Все слова — в text.js, раздел credits.
// Оба экрана — обычные сцены истории (TALKS в tale.js): titles и addons. Сколько титры идут, считает хозяин истории, поэтому по сети все видят одно и то же.
import { HEROES } from './heroes.js';
import { PLACES } from './places.js';
import { TEXT } from './text.js';
import { DIM, DLC, GOLD, INK, PINK, lampsOf, wrap } from './menu.js';
import { hint } from './hints.js';

const PACE = 0.62, SLOW = 9;   // секунд на строку и ещё немного на весь экран: пока первая строка поднимется, а последняя уйдёт
export const HURRY = 3;   // на сколько секунд подгоняет титры клавиша «дальше»

/** Строки титров: [слева, справа, вид]. Вид: big — крупная надпись, head — заголовок, иначе имя и роль. */
export function rollOf(T, all) {
  const C = TEXT.credits, gone = Object.keys(C.fallen).filter((id) => T.f[id] === 'dead'), out = [[C.game, '', 'big'], [TEXT.journal.finals[T.f.final] || '', '', 'head']], part = (name, rows) => { if (rows.length) out.push([], [], [], [name, '', 'head'], [], ...rows); };
  part(C.heroes, T.party.filter((k) => HEROES[k]).map((k) => [HEROES[k].name, HEROES[k].role, k]));
  part(C.cast, C.roles.filter(([name]) => !gone.some((id) => C.fallen[id][0] === name)));
  part(C.gone, gone.map((id) => C.fallen[id]));
  part(C.road, [[C.time, C.clock(Math.floor(T.time / 3600), Math.floor(T.time / 60) % 60)], [C.quests, C.of(T.mem.length, all)], [C.lamps, C.of(lampsOf(T), Object.keys(PLACES).length)], [C.foes, String(T.kills)]]);
  part(C.made, [[C.studio, '', 'big']]);
  return out;
}
export const rollTime = (T) => rollOf(T, 0).length * PACE + SLOW;

/** Титры ползут снизу вверх по тёмному столбцу. На узком экране имя и роль стоят друг под другом. */
export function drawRoll({ ui, g, W, H, ux, uy, mid }, all) {
  const T = g.world.tale, bw = Math.min(W, 64), x = Math.floor((W - bw) / 2), narrow = bw < 52, half = Math.floor(W / 2), rows = [];
  for (const [a = '', b = '', kind] of rollOf(T, all)) {
    if (!b) for (const s of wrap(a, bw - 4)) rows.push([[Math.floor((W - s.length) / 2), kind === 'big' ? s.split('').join(' ') : s, kind === 'big' ? PINK : GOLD]].map((r) => (kind === 'big' ? [Math.floor((W - r[1].length) / 2), r[1], r[2]] : r)));
    else { const c = HEROES[kind]?.color || INK; if (narrow) { rows.push([[Math.floor((W - a.length) / 2), a, c]], ...wrap(b, bw - 4).map((s) => [[Math.floor((W - s.length) / 2), s, DIM]]), []); } else rows.push([[half - 2 - a.length, a, c], [half + 2, b, DIM]]); }
  }
  for (let y = 0; y < H; y++) ui.text(x, y, ' '.repeat(bw), INK, 0.72);
  const top = Math.round(H - 1 - g.world.phaseT / rollTime(T) * (rows.length + H)); rows.forEach((row, i) => { const y = top + i; if (y >= 0 && y < H - 2) for (const [X, s, c] of row) ui.text(X, y, s, c, 0.72); });
  mid(H - 1, ` ${hint(TEXT.credits.how, g)} `, DIM, 0.72); if (g.touch) g.taps.push({ x: (W / 2 - 14) * ux, y: (H - 3) * uy, w: 28 * ux, h: 3 * uy, key: 'Escape' });
}

/** Что с дополнением: done — пройдено, going — начато, open — можно начинать, dark — сперва надо зажечь фонарь. */
export const ADDONS = { inn: ['invite', 'inn'], noon: ['noon', 'noon'], misoka: ['sled', 'misoka', 'village'], fest: ['list', 'festDone', 'plain'] };
export function addonOf(T, id) { const [first, end, lamp] = ADDONS[id], q = T.q[first]; return T.f[end] ? 'done' : q > 0 || q === -1 ? 'going' : lamp && !T.lit[lamp] ? 'dark' : 'open'; }

/** Экран «в игре есть дополнения»: название, о чём, где начать. */
export function drawAddons({ ui, g, W, H, box, mid }) {
  const A = TEXT.credits.addons, T = g.world.tale, ids = Object.keys(ADDONS), st = Object.fromEntries(ids.map((id) => [id, addonOf(T, id)])), bw = Math.min(W - 2, 76), n = bw - 8, over = ids.every((id) => st[id] === 'done'), rows = [];
  const tight = (short) => { rows.length = 0; for (const s of wrap(over ? A.allDone : A.text, bw - 6)) rows.push([3, s, INK]);
    for (const id of ids) { const done = st[id] === 'done', mark = A.state[st[id]], name = TEXT.journal.dlc(TEXT.journal.sagas[id]); if (!short) rows.push([]); rows.push([3, name, done ? DIM : DLC, mark, done ? [150, 235, 140] : GOLD]); if (name.length + mark.length + 7 > bw) { rows.at(-1).length = 3; rows.push([5, mark, done ? [150, 235, 140] : GOLD]); }
      if (!short) for (const s of wrap(A[id].about, n)) rows.push([5, s, INK]); if (!done) for (const s of wrap(st[id] === 'dark' ? A[id].lamp : A.where(A[id].where), n)) rows.push([5, s, DIM]); } };
  tight(false); if (rows.length + 5 > H) tight(true);   // телефон боком: без описаний
  const bh = Math.min(H, rows.length + 4), x = Math.floor((W - bw) / 2), y = Math.max(0, Math.floor((H - bh) / 2)); box(x, y, bw, bh, 0.93); const t = ` ${A.title} `; ui.text(Math.floor((W - t.length) / 2), y, t, GOLD);
  rows.slice(0, bh - 3).forEach(([dx, s, c, mark, mc], i) => { if (!s) return; ui.text(x + dx, y + 2 + i, s, c); if (mark) ui.text(x + bw - 3 - mark.length, y + 2 + i, mark, mc); }); const h = hint(A.how, g); ui.text(x + bw - 4 - h.length, y + bh - 1, ` ${h} `, DIM);
}
