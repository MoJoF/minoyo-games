// Экраны поверх боя: меню, общий стол на одном экране, комната по сети, бонусы, разговоры, итоги.
import { HEROES, HERO_IDS } from './heroes.js';
import { BOONS, has } from './boons.js';
import { LAST, SCENES, lineOf } from './run.js';

export const INK = [232, 222, 206], DIM = [140, 134, 142], RED = [240, 70, 84], GOLD = [250, 200, 96], BLUE = [130, 205, 255], PINK = [255, 150, 190];
export const SEAT = [[255, 120, 140], [130, 205, 255], [150, 235, 140], [250, 200, 96]];   // цвета игроков
/** Разбивка на строки не длиннее n. */
export function wrap(s, n) { const out = ['']; for (const w of s.split(' ')) { const l = out[out.length - 1]; if (l && l.length + w.length + 1 > n) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; } return out; }
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Список строк с нажатием: rows — [клавиша, имя клавиши, текст]; выбранная помечена. head — строки над списком. */
export function drawList(C, title, rows, head = [], y0 = -1) {
  const { ui, g, W, H, ux, uy, mid, box } = C, bw = Math.min(W - 2, 50), gap = Math.max(1, Math.min(g.touch ? 3 : 2, Math.floor((H - 5 - head.length) / rows.length))), bh = rows.length * gap + 4 + head.length, x = Math.floor((W - bw) / 2);
  const y = y0 >= 0 && y0 + bh <= H ? y0 : Math.max(0, Math.floor((H - bh) / 2));
  box(x, y, bw, bh, 0.88); mid(y + 1, title, GOLD); head.forEach((s, i) => mid(y + 2 + i, cut(s, bw - 4), DIM));
  g.cur = Math.min(g.cur || 0, rows.length - 1); g.rows = rows.map((r) => r[0]);
  rows.forEach(([key, name, s, c], i) => {
    const yy = y + 3 + head.length + i * gap, on = i === g.cur && !g.touch, t = g.touch ? `[  ${s}  ]` : on ? `>> ${s} <<` : s;
    mid(yy, cut(t, bw - 4), on ? GOLD : c || INK); if (name && !g.touch && !g.pad && bw > 46) ui.text(x + bw - 3 - name.length, yy, name, [96, 90, 100]);
    g.taps.push({ x: x * ux, y: (yy + 0.5 - gap / 2) * uy, w: bw * ux, h: gap * uy, key });
  });
  return y + bh;
}

/** Общий стол: каждый садится со своим геймпадом или клавиатурой и выбирает героиню. */
export function drawCouch(C) {
  const { ui, g, W, H, ux, uy, mid, box } = C, S = g.seats, n = 4, two = W < 100, cw = Math.min(30, Math.floor((W - 2) / (two ? 2 : n))), cols = two ? 2 : n, x0 = Math.floor((W - cw * cols) / 2), bh = 7, y0 = Math.max(4, Math.floor(H / 2 - (two ? bh : bh / 2)));
  mid(y0 - 3, ' ВМЕСТЕ НА ОДНОМ ЭКРАНЕ ', GOLD, 0.8);
  for (let i = 0; i < n; i++) {
    const s = S[i], x = x0 + (i % cols) * cw, y = y0 + (two && i > 1 ? bh : 0); box(x, y, cw - 1, bh, 0.85); const put = (dy, t, c) => ui.text(x + (cw - 1 - t.length) / 2, y + dy, t, c);
    if (!s) { put(2, `место ${i + 1}`, DIM); put(4, 'ENTER или A', DIM); continue; }
    const h = HEROES[HERO_IDS[s.hero]]; put(0, ` П${i + 1} ${s.dev === 'kb' ? 'клавиатура' : 'геймпад'} `, SEAT[i]); put(2, s.ready ? h.name.toUpperCase() : `< ${h.name.toUpperCase()} >`, h.color); put(3, h.role, DIM); put(5, s.ready ? 'готова' : 'выбор и ENTER / A', s.ready ? GOLD : INK);
    g.taps.push({ x: x * ux, y: y * uy, w: cw * ux, h: bh * uy, key: 'Seat' + i });
  }
  const y = y0 + bh * (two ? 2 : 1) + 1;
  mid(y, S.length < 2 ? (g.pads ? ' садитесь вдвоём, втроём или вчетвером ' : ' подключи геймпад и нажми на нём любую кнопку ') : S.every((s) => s.ready) ? ' начинаем… ' : ' бой начнётся, когда все будут готовы ', PINK, 0.8);
  mid(y + 2, g.touch ? '[  назад  ]' : 'ESC / B — назад', DIM, 0.8); g.taps.push({ x: 0, y: (y + 1) * uy, w: W * ux, h: 3 * uy, key: 'Escape' });
}

/** Кто в комнате: рядом с выбором героини. */
export function drawRoom(C, x, y, w) {
  const { ui, g } = C, R = g.room, side = [`КОМНАТА ${R.code}`, GOLD];
  ui.text(x, y, side[0], side[1], 0.8); let yy = y + 1;
  for (const p of R.players) { const h = R.picks[p.slot]; ui.text(x, yy++, cut(`${p.id === R.host ? '*' : ' '} ${p.name}${p.id === R.you ? ' (ты)' : ''} — ${h ? HEROES[h].name : '…'}`, w), SEAT[p.slot], 0.8); }
  ui.text(x, yy, cut(R.players.length < 4 ? (g.touch ? '[ скопировать ссылку ]' : 'C — скопировать ссылку') : 'мест больше нет', w), DIM, 0.8); g.taps.push({ x: x * C.ux, y: (yy - 0.6) * C.uy, w: w * C.ux, h: 2.2 * C.uy, key: 'KeyC' });
  return yy + 1;
}

/** Выбор бонуса: столбец карточек на каждую местную героиню. */
export function drawBoons(C) {
  const { ui, g, W, H, ux, uy, mid, box } = C, w = g.world, mine = w.ents.filter((e) => g.mine.includes(e.player)), n = mine.length || 1, cw = Math.min(n > 1 ? 46 : 58, Math.floor(W / n) - 1), x0 = Math.floor((W - (cw + 1) * n + 1) / 2);
  const slim = H < 26, ch = slim ? 5 : 6, top = Math.max(2, Math.floor((H - ch * 3 - 4) / 2));
  mid(top - 1, ' КОМНАТА ПРОЙДЕНА — ВЫБЕРИ ДАР ', GOLD, 0.8);
  mine.forEach((h, k) => {
    const x = x0 + k * (cw + 1), at = g.choice[h.player] || 0; if (n > 1) ui.text(x + 1, top, `П${h.player + 1} ${HEROES[h.kind].name}`, SEAT[h.player], 0.8);
    if (!h.offer) { box(x, top + 1, cw, 3, 0.85); ui.text(x + 2, top + 2, 'выбрано, ждём остальных', DIM); return; }
    h.offer.forEach((id, i) => {
      const b = BOONS[id], y = top + 1 + i * ch, on = i === at, c = b.rare ? GOLD : b.hero ? HEROES[b.hero].color : INK, lv = has(h, id), lines = wrap(b.text, cw - 6).slice(0, ch - 3), y1 = y + 1 + Math.floor((ch - 3 - lines.length) / 2); box(x, y, cw, ch, on ? 0.95 : 0.8);
      ui.text(x + 2, y1, `${on ? '>' : ' '} ${b.name}${lv ? ' ' + 'I'.repeat(lv + 1) : ''}`, on || b.rare ? c : c.map((v) => v * 0.75)); const tag = b.rare ? 'редкий' : b.hero ? 'свой' : ''; ui.text(x + cw - 2 - tag.length, y1, tag, DIM);
      lines.forEach((s, j) => ui.text(x + 4, y1 + 1 + j, s, on ? INK : DIM));
      g.taps.push({ x: x * ux, y: y * uy, w: cw * ux, h: ch * uy, key: `Boon${i}` });
    });
  });
  const wait = w.ents.filter((e) => e.player !== undefined && e.offer && !g.mine.includes(e.player)).map((e) => HEROES[e.kind].name);
  mid(Math.min(H - 1, top + 2 + ch * 3), wait.length && !mine.some((h) => h.offer) ? ` выбирают: ${wait.join(', ')} ` : g.touch ? ' коснись карточки ' : g.pad ? ' стик — выбор, A — взять ' : ' 1, 2, 3 или стрелки и ENTER ', DIM, 0.8);
}

/** Разговор: кто говорит и что; буквы набегают. */
export function drawStory(C) {
  const { ui, g, W, H, mid, box } = C, w = g.world, me = w.ents.find((e) => e.player === g.me) || w.ents[0], l = lineOf(w.scene, w.line, me.kind); if (!l) return;
  const bw = Math.min(W - 2, 76), x = Math.floor((W - bw) / 2), rows = wrap(l.text, bw - 6), bh = Math.max(3, rows.length) + 4, y = H - bh - (H > 30 ? 3 : 0), hero = l.who === 'hero', who = hero ? HEROES[me.kind].name : l.who;
  box(x, y, bw, bh, 0.9); if (who) ui.text(x + 3, y, ` ${who.toUpperCase()} `, hero ? HEROES[me.kind].color : RED);
  let n = Math.floor(w.phaseT * 60); rows.forEach((s, i) => { ui.text(x + 3, y + 2 + i, s.slice(0, Math.max(0, n)), who ? INK : [200, 190, 215]); n -= s.length; });
  const t = g.touch ? 'коснись — дальше' : g.pad ? 'A — дальше   B — пропустить' : 'ENTER — дальше   ESC — пропустить'; ui.text(x + bw - 3 - t.length, y + bh - 1, ` ${t} `, DIM);
  ui.text(x + 3, y + bh - 1, ` ${w.line + 1}/${SCENES[w.scene].length} `, DIM);
  if (g.touch) { ui.text(x + bw - 16, y - 2, '[ пропустить ]', DIM, 0.7); g.taps.push({ x: (x + bw - 18) * C.ux, y: (y - 3) * C.uy, w: 18 * C.ux, h: 3 * C.uy, key: 'Escape' }); }
}

/** Итоги забега. */
export function drawEnd(C) {
  const { g, H } = C, w = g.world, me = w.ents.find((e) => e.player === g.me) || w.ents.find((e) => e.player !== undefined), run = w.mode === 'run', R = g.rec;
  const got = me ? Object.entries(me.boons).map(([id, n]) => BOONS[id].name + (n > 1 ? ` ${n}` : '')).join(', ') : '';
  const head = run ? [w.won ? 'рассвет вернулся в Оноё' : `комната ${w.depth} из ${LAST}`, `время ${clock(w.time)}, повержено ${w.kills}, парирований ${w.parries}`] : [`волна ${w.wave}, повержено ${w.kills}, парирований ${w.parries}`];
  head.push(g.fresh ? '* * *  новый рекорд  * * *' : run ? `рекорд: ${R.wins ? `побед ${R.wins}, лучшее время ${clock(R.time)}` : `комната ${R.depth}`}` : `рекорд: волна ${g.best}`);
  if (got && H > 24) head.push('', ...wrap('дары: ' + got, 44).slice(0, 5)); head.push('');
  const guest = g.room && !g.host; drawList(C, w.won ? 'Р А С С В Е Т' : 'ПУТЬ ПРЕРВАН', guest ? [['Quit', 'ESC', 'выйти из комнаты']] : [['Enter', '', 'ещё раз'], ['KeyH', 'H', g.seats.length ? 'к общему столу' : 'сменить героиню'], ['Quit', 'ESC', 'в меню']], guest ? [...head, 'хозяин комнаты решает, что дальше'] : head);
}
