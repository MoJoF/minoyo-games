// Интерфейс символами: полосы, метки над врагами, меню, заголовок.
import { drawMedal, drawMedals } from './medals.js';
import { HEROES, HERO_IDS } from './heroes.js';
import { drawTitle } from './title.js';
import { clamp } from './math.js';
import { touchLayout } from './input.js';
import { FOES, ACTS } from './foes.js';
import { BOONS } from './boons.js';
import { LAST, placeOf } from './run.js';
import { TEXT } from './text.js';
import { INK, DIM, RED, GOLD, BLUE, DLC, PINK, TRACK, SEAT, wrap, clock, drawList, drawCouch, drawRoom, drawBoons, drawStory, drawWords, drawEnd, menuPage, lives } from './menu.js';
import { PLACES } from './places.js';
import { QUESTS, wordOf } from './tale.js';
import { drawAddons, drawRoll } from './credits.js';
import { RICE } from './sim.js';
import { tale, bearer, taskOf, mainOf, talkOf, pal, galeOf, covered, inGale, onFloor, shaded, seen, shown } from './story.js';
import { drawBook, drawCompass } from './journal.js';
import { aimsOf, led, pinned, whereOf } from './where.js';
import { homeAt } from './homes.js';
import { roomOf } from './level.js';
import { BAGS, pinsOf, warmth } from './road.js';
import { unread } from './boards.js';
import { dip, stillness } from './chores.js';
import { GONE, haste, poise } from './dusk.js';
import { NOTICE } from './spots.js';
import { TOLL } from './misoka.js';
import { drawFestHud } from './festhud.js';
import { HANDS, busy } from './festplay.js';
import { MARKS } from './snowball.js';
import { BLOWS } from './spar.js';
import { LESSONS, lesson } from './school.js';
import { boardsOf, deviceOf, devices, button, buttons, brand, hint, named } from './hints.js';
import { DEVS, isKeys } from './keys.js';

const bar = (v, n) => { const k = Math.round(clamp(v, 0, 1) * n); return '#'.repeat(k) + '.'.repeat(n - k); };

const HUD = TEXT.hud, PAUSE = TEXT.pause, BACK = 0.92, SNORE = [150, 180, 240];   // плотная подложка: слова не читаются поверх символов сцены
const EJECT = window.self !== window.top ? 38 : 0;   // в консоли на главной слева вверху кнопка «извлечь картридж»

/** Есть смысл показывать «РИС»: героиня ранена и ей есть что съесть. В обучении кнопка на месте всегда. */
export const hungry = (w, h) => !!w.school || !!(w.mode === 'story' && h && h.rice > 0 && h.hp > 0 && h.hp < h.maxHp);
const HOLD = 4, SHOW = 7;   // сколько секунд после боя держатся боевые полосы и кнопки; сколько висит новая запись о задании
/** Бой или что-то ему подобное: вне истории и в обучении всегда, в пути — пока рядом враг или идёт дело на блоки и удары. */
function tense(g, w, h) {
  const now = w.mode !== 'story' || w.arena || w.spar || w.toll || w.snow || w.ents.some((e) => e.player === undefined && e.hp > 0 && !e.sleep && !e.mask && !e.kneel && Math.hypot(e.x - h.x, e.z - h.z) < 16);
  if (now) g.heat = g.time; return now || (g.heat !== undefined && g.time - g.heat >= 0 && g.time - g.heat < HOLD);
}

export function drawHud(R, g) {
  const { ui, size } = R, W = size.uc, H = size.ur, ux = size.uw / size.dpr, uy = size.uh / size.dpr; ui.clear(); g.taps = []; drawAll(R, g); if (!g.feat) return;
  drawMedal({ ui, g, W, H, ux, uy }, g.touch && g.mode === 'play' && !g.cine && g.world.phase !== 'story' ? touchLayout(W * ux, size.h / size.dpr, {}) : null, g.mode === 'play' && (g.world.phase === 'story' || (g.world.mode === 'story' && busy(g.world))));   // поверх всего
}
function drawAll(R, g) {
  const { ui, size } = R, W = size.uc, H = size.ur, w = g.world;
  const ux = size.uw / size.dpr, uy = size.uh / size.dpr;   // размер знака в пикселях страницы
  const T = g.touch ? touchLayout(W * ux, size.h / size.dpr, { story: w.mode === 'story', swap: !!(w.mode === 'story' && pal(w) && g.me === w.lead), rice: hungry(w, w.ents.find((e) => e.player === g.me)) }) : null, tour = w.mode === 'story';
  const X0 = 1 + Math.ceil(((T ? T.left : 0) + EJECT) / ux), Y0 = 1 + (T ? Math.ceil(T.top / uy) : 0), narrow = W < 62;
  const mid = (y, s, c = INK, bg = 0) => ui.text((W - s.length) / 2, y, s, c, bg);
  const box = (x, y, bw, bh, bg = BACK) => {
    for (let i = 0; i < bh; i++) ui.text(x, y + i, i === 0 || i === bh - 1 ? '+' + '-'.repeat(bw - 2) + '+' : '|' + ' '.repeat(bw - 2) + '|', [150, 60, 72], bg);
  };
  const at = (p, dy = 0) => { const s = g.project(p); return s && [s[0] * W, s[1] * H + dy]; };

  const C = { ui, g, W, H, ux, uy, mid, box, top: T ? Math.ceil(T.top / uy) : EJECT ? Math.ceil(EJECT / uy) : 0 };
  if (g.note) mid(H - 2, ` ${g.note} `, PINK, 0.85);
  const stuck = g.room && g.frozen(); if (stuck) mid(g.mode === 'play' ? Math.floor(H * 0.3) : 0, ` ${TEXT.net[stuck]} `, INK, 0.9);
  if (g.mode === 'title') {
    const bw = Math.min(W - 4, 88), y = H < 34 ? 0 : Math.floor(H * 0.1), yy = y + drawTitle(ui, Math.floor((W - bw) / 2), y, bw, g.titleT);
    if (Math.sin(g.time * 4) > -0.5) mid(Math.max(H - 13, yy + 1), hint(TEXT.title.start, g), GOLD, 0.7);
    return;
  }
  if (g.mode === 'menu') {
    const bw = Math.min(W - 4, 88), y = H < 44 ? -1 : 2 + drawTitle(ui, Math.floor((W - bw) / 2), 1, bw, 9), M = g.page !== 'feats' && menuPage(g); if (!M) { drawMedals(C); return; }
    drawList(C, M.title, M.rows, M.head, y); return;
  }
  if (g.mode === 'book') { drawBook(C); return; }
  if (g.mode === 'couch') { drawCouch(C); return; }
  if (g.mode === 'move') return;   // перенос сохранения: поверх картинки своё окно
  if (g.mode === 'online') { mid(1, ` ${g.linking ? TEXT.net.linking : TEXT.net.title} `, GOLD, 0.8); return; }
  if (g.mode === 'select') { drawSelect(ui, g, { W, H, ux, uy, mid, box, at }); if (g.room) { const side = W * ux > H * uy * 1.2; drawRoom(C, X0 + 1, side ? Y0 : 1 + Math.max(3, Math.ceil(40 / uy)) + 1, side ? Math.floor(W * 0.42) : W - 4); } return; }

  if (g.watch && g.mode === 'play') {   // салют: на экране небо и одна строчка внизу
    const F = TEXT.fest.show, s = g.watch.line === undefined ? '' : F[g.watch.line] || ''; if (s) wrap(s, Math.min(W - 4, 60)).forEach((r, i, L) => mid(H - 3 - L.length + i, ` ${r} `, INK, 0.8)); if (w.show.kind === 'final' && w.show.t > 4) mid(H - 2, hint(F.skip, g), DIM); return;
  }
  if (tour && g.mode === 'play' && w.phase !== 'story' && drawFestHud({ ...C, at })) return;
  if (tour && g.mode === 'play' && w.phase === 'story') { const s = wordOf(w.scene, w.line)?.screen; if (s) { (s === 'roll' ? drawRoll : drawAddons)(C, Object.keys(QUESTS).filter((id) => w.tale.q[id] !== GONE).length); return; } }   // после развязки: титры, потом дополнения
  if (g.cine && g.mode === 'play') {   // сцена ульты: только её название
    const s = g.cine.name, n = Math.floor(clamp((g.cine.t - 0.12) * 40, 0, s.length)); if (s) mid(Math.floor(H * 0.905) - 2, `- = ${s.slice(0, n).padEnd(s.length)} = -`, g.cine.color.map((v) => 120 + v * 135), 0.7);
    return;
  }

  const chat = w.phase === 'story' || w.phase === 'boon' || (tour && w.phase === 'travel'), heroes = w.ents.filter((e) => e.player !== undefined), h = heroes.find((e) => e.player === g.me) || heroes[0]; if (!h) return; const hot = tense(g, w, h);
  // враги: полоса здоровья и знак замаха; полоса босса — отдельно
  let boss = null;
  for (const e of w.ents) {
    if (e.player !== undefined || e.hp <= 0 || chat || e.mask || e.kneel || (e.sleep && FOES[e.kind].boss)) continue;
    const F = FOES[e.kind], p = at([e.rx, 2.25 * (F.scale || 1) * (e.elite ? 1.15 : 1), e.rz]); if (F.boss) boss = e; if (!p) continue;
    if (e.hp < e.maxHp && !F.boss) ui.text(p[0] - 4, p[1], '[' + bar(e.hp / e.maxHp, 6) + ']', e.st === 'stagger' ? GOLD : e.psn > 0 ? [120, 235, 130] : RED, 0.8);
    if (e.elite) ui.text(p[0] - 3, p[1] + 1, HUD.elite, GOLD, 0.8);
    if (e.st === 'wind' || e.st === 'draw') ui.text(p[0] - 1, p[1] - 1, e.st === 'draw' ? '-->' : '!!!', e.t % 0.16 < 0.08 ? GOLD : RED, 0.7);
    if (e.st === 'guard') ui.text(p[0] - 2, p[1] - 1, '[==]', [150, 200, 255], 0.7); if (e.st === 'cast') ui.text(p[0] - 2, p[1] - 1, '~**~', e.t % 0.3 < 0.15 ? [255, 150, 240] : INK, 0.7);
    if (e.st === 'act' && !e.hid && ACTS[e.act].hits && ACTS[e.act].hits.some((t) => e.t > t - 0.34 && e.t < t)) ui.text(p[0] - 1, p[1] - 1, '!!!', e.t % 0.16 < 0.08 ? GOLD : RED, 0.7);   // этот удар можно отбить
    if (e.st === 'recoil') ui.text(p[0] - HUD.balk.length / 2, p[1] - 1, HUD.balk, GOLD, 0.7);
    if (e.st === 'stagger') ui.text(p[0] - 3, p[1] - 1, F.boss ? HUD.open : '* * *', GOLD, 0.7);
  }
  for (const n of g.numbers) { const p = at([n.x, 1.7 + n.age * 1.8, n.z]); if (p) ui.text(p[0] - n.s.length / 2, p[1] - n.up, n.s, n.age > 0.5 ? DIM : n.c, 0.6); }
  const named = (e) => heroes.length > 1 && !e.friend && (g.mine.length > 1 || e.player !== g.me);   // над ней видно имя
  const signs = [];   // занятые строками над головами места: [x, строка, длина]
  if (tour && !chat && g.mode === 'play') world(); if (w.school && g.mode === 'play') asks();
  /** Строка над героиней; если там её имя — ещё выше. */
  function above(e, s, c) { const p = at([e.rx, 2.5, e.rz]), q = named(e) && at([e.rx, 2.2, e.rz]); if (!p) return; const x = clamp(p[0] - s.length / 2, 1, W - s.length - 1); let y = Math.round(q ? Math.min(p[1], q[1] - 1) : p[1]); while (signs.some(([a, b, n]) => b === y && a < x + s.length && x < a + n)) y--; signs.push([x, y, s.length]); ui.text(x, y, s, c, BACK); }
  /** Метка выбранного задания: над целью — сколько до неё метров; ближайшая видна и за краем экрана — на краю, стрелкой в её сторону. */
  function aim([x, z, d], i) {
    if (d < 2.6) return; const p = at([x, 3, z]), lo = Y0 + 8, hi = Math.max(lo + 2, Math.min(H - 14, T ? Math.floor(H * 0.5) : H)), far = HUD.metres(Math.round(d));
    if (p && p[0] > 3 && p[0] < W - 4 && p[1] > lo && p[1] < H - 4) { const s = i ? ' ! ' : ` ! ${far} `; ui.text(Math.round(clamp(p[0] - 1.5, 1, W - s.length - 1)), Math.round(p[1]), s, TRACK, BACK); return; }
    if (i) return; const yaw = g.view[2], dx = x - h.x, dz = z - h.z, right = dx * Math.cos(yaw) - dz * Math.sin(yaw), ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw), u = right / ux, v = ahead / uy, rx = T && !narrow ? W * 0.22 : W / 2 - 2, ry = (hi - lo) / 2, k = Math.max(Math.abs(u) / rx, Math.abs(v) / ry);   // вправо и вперёд от камеры, в знаках
    const s = Math.abs(ahead) > Math.abs(right) ? ` ${ahead > 0 ? '^' : 'v'} ! ${far} ` : right > 0 ? ` ! ${far} > ` : ` < ! ${far} `; ui.text(Math.round(clamp(W / 2 + u / k - s.length / 2, 1, W - s.length - 1)), Math.round((lo + hi) / 2 - v / k), s, TRACK, BACK);
  }
  /** Что можно сделать прямо здесь: «[E] Гэн». */
  function asks() {
    const close = new Map(); for (const e of heroes) if (g.mine.includes(e.player) && e.hint) { const at = `${e.hint.x}|${e.hint.z}`, was = close.get(at) || { o: e.hint, near: [] }; was.near.push(e.player); close.set(at, was); }   // двое у одного жителя — подсказка одна, кнопки обе
    for (const { o, near } of close.values()) { const p = at([o.x, o.k === 'folk' ? 2.7 : o.k === 'lamp' ? 1.4 : 1.9, o.z]), b = buttons('use', g, near), s = ` ${b && `[${b}] `}${o.label} `; if (p) { const x = clamp(p[0] - s.length / 2, 1, W - s.length - 1), y = Math.round(clamp(p[1], Y0 + 8, H - 6)); signs.push([x, y, s.length]); ui.text(x, y, s, INK, BACK); } }
  }
  /** Подсказки мира: у кого есть новое слово и что можно сделать рядом. */
  function world() {
    const S = tale(w), room = roomOf(w.room), mine = homeAt(room, h.x, h.z), follow = !w.arena && led(g, w), aims = follow ? aimsOf(w, follow).map(([x, z]) => [x, z, Math.hypot(x - h.x, z - h.z)]).sort((a, b) => a[2] - b[2]) : [], near = (x, z, r) => aims.some(([a, b]) => Math.hypot(a - x, b - z) < r), pins = pinsOf(w, !g.hideGoal).filter((q) => q[2] !== '+' && !(q[2] === '!' && near(q[0], q[1], 3)));
    aims.forEach(aim);
    for (const o of w.folk) {   // в закрытом доме жителя не видно: звёздочка ждёт над дверью
      if (o.job === 'sleep') { const p = homeAt(room, o.x, o.z) === mine && Math.hypot(o.x - h.x, o.z - h.z) < 9 && at([o.rx, 1.15, o.rz]), n = Math.floor(g.time * 0.9 + o.id) % 4; if (p && n) ui.text(p[0] + 1, p[1], 'zZz'.slice(0, n), SNORE, 0.5); continue; }   // спит
      if (w.tale.heard[talkOf(w, o)] || (w.cart && o.who === 'tobei') || Math.hypot(o.x - h.x, o.z - h.z) > 16 || near(o.x, o.z, 1.5) || pins.some(([x, z]) => Math.hypot(o.x - x, o.z - z) < 1.5)) continue; const H = homeAt(room, o.x, o.z), p = at(H && H !== mine ? [H.gate[0], 3.1, H.gate[1]] : [o.rx, o.critter ? 1.3 : 2.35, o.rz]); if (p) ui.text(p[0] - 1, p[1], ' * ', GOLD, 0.8);
    }
    for (const [x, z, s] of pins) { const d = Math.hypot(x - h.x, z - h.z), p = d < 26 && d > 2.6 && at([x, 3, z]); if (p) ui.text(p[0] - 1, p[1], ` ${s} `, s === '!' ? GOLD : BLUE, BACK); }
    const N = NOTICE[w.tale.place]; if (N && unread(w, w.tale.place)) { const d = Math.hypot(N[0] - h.x, N[1] - h.z), p = d < 26 && d > 2.6 && at([N[0], 3.3, N[1]]); if (p) ui.text(p[0] - 1, p[1], ' * ', GOLD, 0.8); }
    if (w.cart) { const c = w.cart, p = at([c.x, 2.5, c.z]), s = ` ${HUD.bags(c.bags, BAGS)} `, t = c.go ? '' : ` ${c.why ? HUD.cartFoes : HUD.cartStay} `; if (p) { ui.text(clamp(p[0] - s.length / 2, 1, W - s.length - 1), p[1] - 1, s, c.bags > 3 ? INK : RED, BACK); if (t) ui.text(clamp(p[0] - t.length / 2, 1, W - t.length - 1), p[1], t, DIM, BACK); } }
    if (w.spar) above(h, ` ${HUD.spar(w.spar.good, w.spar.n, BLOWS)} `, GOLD);
    if (w.toll) above(h, ` ${HUD.toll(w.toll.n, w.toll.miss, TOLL.miss)} `, w.toll.miss ? [255, 170, 90] : GOLD);
    if (w.snow) for (const e of w.ents) if (!e.out && e.marks !== undefined) { const kid = e.player === undefined, p = at([e.rx, kid ? 1.75 : 2.5, e.rz]), s = ` ${'o'.repeat(MARKS - e.marks)}${'.'.repeat(e.marks)} `; if (p) ui.text(p[0] - s.length / 2, p[1], s, kid ? [150, 200, 255] : GOLD, BACK); }   // снежки: сколько попаданий ещё можно пропустить
    if (w.race) above(h, ` ${HUD.soup(bar(warmth(w), 10))} `, warmth(w) < 0.3 && g.time % 0.3 < 0.15 ? INK : [255, 170, 90]);
    if (w.rod) above(h, ` ${dip(w.rod) === 1 ? HUD.rodPull : HUD.rod} `, dip(w.rod) === 1 ? (g.time % 0.2 < 0.1 ? INK : GOLD) : DIM);
    if (w.still && w.still.t > 0) above(h, ` ${HUD.still(bar(stillness(w), 12))} `, [170, 215, 255]);
    if (w.rush) above(h, ` ${HUD.hurry(bar(haste(w), 10))} `, haste(w) < 0.3 && g.time % 0.3 < 0.15 ? INK : [255, 170, 90]);
    if (w.sit && w.sit.t > 0) above(h, ` ${HUD.sit(bar(poise(w), 12))} `, [170, 215, 255]);
    for (const e of heroes) if (w.carry?.[e.player]) above(e, ` ${HUD.flies(w.carry[e.player], HANDS)} `, [200, 255, 120]);
    if (!w.still) asks();
    const G = galeOf(w); if (G && (G.blow || G.warn)) for (const e of heroes) if (!e.friend && e.hp > 0 && inGale(G, e) && !covered(w, e)) above(e, ` ${HUD.gale} `, g.time % 0.3 < 0.15 ? INK : [150, 200, 255]);
    for (const e of heroes) if (!e.friend && e.hp > 0 && onFloor(w, e) && w.quiet > 0) { const loud = Math.hypot(e.vx, e.vz) > HEROES[e.kind].walk * e.m.speed * 1.25; above(e, ` ${loud ? HUD.hush : HUD.floor} `, loud ? (g.time % 0.3 < 0.15 ? INK : RED) : DIM); }
    if (w.ember > 0) above(bearer(w), HUD[PLACES[w.tale.place].candle ? 'candle' : 'ember'](bar(w.ember / (PLACES[w.tale.place].candle || 13), 10)), w.ember < 4 && g.time % 0.3 < 0.15 ? INK : [255, 140, 60]);
    for (const m of PLACES[w.tale.place].marks) if (m.spots && w.quiet > 0.7 && seen(w, m)) { const q = shown(w, m), p = Math.hypot(q.x - h.x, q.z - h.z) < 13 && at([q.x, 2, q.z]); if (p) ui.text(p[0] - 3, p[1], q.gaze > 0.9 ? ' O_O ' : q.gaze > 0 ? ' o_o ' : ' -_- ', q.gaze > 0 ? RED : DIM, BACK); }   // «Три лица»: глядит маска или нет
    if (w.kite > 0 && S.q('kite') === 2) { const e = heroes.find((q) => q.player === w.kiter); if (e) above(e, ` ${HUD.kite(bar(w.kite, 10))} `, w.kite > 0.8 ? GOLD : INK); }
    if (PLACES[w.tale.place].heat && !S.lit(w.tale.place)) for (const e of heroes) if (!e.friend && e.hp > 0 && (e.heat || 0) > 0.12) { const cool = shaded(w, e); above(e, ` ${cool ? HUD.shade : HUD.heat(bar(e.heat, 8))} `, cool ? [150, 200, 255] : e.heat > 0.7 && g.time % 0.3 < 0.15 ? INK : [255, 200, 90]); }
    for (const e of heroes) if (e.hp <= 0 && e.lift > 0) { const p = at([e.rx, 1.4, e.rz]); if (p) ui.text(p[0] - 5, p[1], '[' + bar(e.lift / 2, 8) + ']', [150, 235, 140], BACK); }
  }
  // кто есть кто
  if (heroes.length > 1 && !(tour && chat)) for (const e of heroes) { const p = at([e.rx, 2.2, e.rz]); if (p && named(e)) { const s = g.names[e.player] || TEXT.player(e.player + 1); ui.text(p[0] - s.length / 2, p[1], s, SEAT[e.player], 0.8); if (e.hp <= 0) ui.text(p[0] - 4, p[1] + 1, HUD.down, DIM, 0.8); } }
  if (chat && !w.over) { if (g.mode !== 'pause') { if (tour) { if (w.phase === 'story') drawWords(C); } else if (w.phase === 'story') drawStory(C); else drawBoons(C); if (w.phase === 'boon' && H > 34) build(h); } } else if (!w.over || w.overT < 1) panels();

  /** Собранные дары — столбиком под полосами. */
  function build(e) { let y = Y0; if (!Object.keys(e.boons).length) return; ui.text(X0, y++, HUD.boons, DIM, BACK); for (const id in e.boons) if (y < H * 0.45 && !narrow) ui.text(X0, y++, BOONS[id].name + (e.boons[id] > 1 ? ' ' + 'I'.repeat(e.boons[id]) : ''), BOONS[id].rare ? GOLD : INK, BACK); }
  function small(e, X, Y, bw) {   // краткая полоса: общий экран и подруги по сети
    const H1 = HEROES[e.kind], n = bw - 9, name = (g.names[e.player] || TEXT.player(e.player + 1)).slice(0, 10);
    ui.text(X, Y, e.friend ? H1.name : `${name} ${H1.name}`, SEAT[e.player], BACK); if (e.pips) ui.text(X, Y + 1, e.hp > 0 ? lives(e, bw, 3) : HUD.down, RED, BACK); else ui.text(X, Y + 1, '[' + bar(e.hp / e.maxHp, n) + ']' + String(e.hp).padStart(4), e.hp / e.maxHp < 0.3 ? GOLD : RED, BACK);
    const n1 = Math.floor(n / 2), n2 = Math.ceil(n / 2) - 2, dev = !e.friend && g.seats.length ? deviceOf(g, e.player) : '', key = (id, x, on, c) => { if (dev && on) ui.text(x, Y + 2, ` ${button(id, dev, brand(g, e.player), boardsOf(g, e.player))} `, c, BACK); };   // за общим столом у каждого свои кнопки: они встают посреди полной полосы
    ui.text(X, Y + 2, '[' + bar(e.ult / 100, n1) + ']', GOLD, BACK); ui.text(X + 2 + n1, Y + 2, '[' + bar(1 - e.cd / (HEROES[e.kind].skillCd * e.m.cd), n2) + ']', BLUE, BACK);
    if (e.hp > 0) { key('ult', X + 1 + ((n1 - 3) >> 1), e.ult >= 100, g.time % 0.4 < 0.2 ? INK : GOLD); key('skill', X + 3 + n1 + ((n2 - 3) >> 1), e.cd <= 0, INK); if (dev && tour && e.rice && e.hp < e.maxHp && lives(e, bw, 3).length + 5 <= bw) ui.text(X + lives(e, bw, 3).length + 1, Y + 1, `[${button('heal', dev, brand(g, e.player), boardsOf(g, e.player))}]`, [150, 235, 140], BACK); }
  }
  /** Отряд из нескольких подруг: каждой одна строка — имя, жизни и ульта. */
  function line(e, X, Y) { const s = HEROES[e.kind].name.padEnd(7), l = lives(e, 20, 3); ui.text(X, Y, s, HEROES[e.kind].color, BACK); ui.text(X + 7, Y, e.hp > 0 ? l : HUD.down.padEnd(l.length), RED, BACK); ui.text(X + 7 + l.length, Y, ` ${bar(e.ult / 100, 5)} `, GOLD, BACK); }
  /** Место, главное дело и новости пути. Целиком — когда что-то изменилось и на паузе, потом остаётся одно название, а в бою ничего. */
  function route(X, Y, edge, low, wideTo) {
    const S = tale(w), P = PLACES[w.tale.place], follow = pinned(g, w), id = follow || (g.track && S.q(g.track) >= 0) ? follow || g.track : mainOf(S) || Object.keys(QUESTS).find((q) => S.q(q) >= 0), room = narrow ? W - 4 : Math.min(38, Math.floor(W * 0.36)), task = id && !w.arena && !w.snow ? wrap(taskOf(S, id), room).slice(0, 3) : [], at = task.length && !g.hideGoal ? whereOf(S, id)[0] : null, far = at && !at.here ? wrap(HUD.where(at.name, TEXT.journal.ways[at.way]), room) : [], out = [[P.name, S.lit(w.tale.place) ? GOLD : INK], ...(follow && task.length ? [[`! ${QUESTS[id].name}`, TRACK]] : []), ...(task.length && QUESTS[id].saga ? [[TEXT.journal.dlc(TEXT.journal.sagas[QUESTS[id].saga]), DLC]] : []), ...task.map((s) => [s, DIM]), ...far.map((s) => [s, [170, 150, 118]])];
    const now = `${w.tale.place}|${out.map(([s]) => s).join('|')}`; if (g.routeWas !== now) { g.routeWas = now; g.routeAt = g.time; }
    if (g.mode !== 'pause' && !(g.time - g.routeAt < SHOW && g.time >= g.routeAt)) { out.length = 0; if (task.length && !hot) out.push([`${follow ? '! ' : ''}${QUESTS[id].name}`, follow ? TRACK : DIM]); }
    if (g.room) out.push([g.solo ? TEXT.net.solo : TEXT.net.ping(g.room.code, g.ping()), DIM]); if (g.showFps) out.push([HUD.fps(g.fps), DIM]);
    const wide = Math.max(...out.map(([s]) => s.length)); if (wideTo > edge - wide - 2) Y = low;   // за общим столом полосы занимают весь верх
    out.forEach(([s, c], i) => ui.text(narrow ? X : edge - wide - 1, (narrow ? low : Y) + i, ` ${narrow ? s.padEnd(wide) : s.padStart(wide)} `, c, BACK));
    let y = Math.floor(H * (T && narrow ? 0.29 : T ? 0.62 : 0.76)); for (const q of g.toasts) { const k = q.t < 3.6 ? 1 : 1 - (q.t - 3.6) / 0.6, c = q.c.map((v) => v * k), n = Math.floor(q.t * 60); mid(y++, ` ${q.text.slice(0, n)} `, c, BACK * k); if (q.sub) for (const s of wrap(typeof q.sub === 'function' ? q.sub() : q.sub, W - 6)) mid(y++, ` ${s} `, DIM.map((v) => v * k), BACK * k); }
    return narrow ? low + out.length : low;
  }
  function panels() {
    const X = X0, Y = Y0, couch = g.mine.length > 1; let low = Y + 5, wideTo = 0;
    if (couch) { const all = Math.min(30, Math.floor((W - 24) / heroes.length)), slim = Math.floor((Math.floor(W / 2) - 18 - X) / heroes.length) - 1, compass = tour && g.showMap && !w.arena && !w.snow, cw = compass && all > 22 ? clamp(slim, 22, all) : all;   // полосы уже, чтобы между ними и заданием встал компас
      wideTo = X + (cw >= 18 ? heroes.length * (cw + 1) : 48); if (cw >= 18) heroes.forEach((e, i) => small(e, X + i * (cw + 1), Y, cw)); else heroes.forEach((e, i) => small(e, X + (i % 2) * 24, Y + (i >> 1) * 4, 22)); low = cw >= 18 ? Y + 4 : Y + 8; }
    else {
      const hp = h.hp / h.maxHp, hero = HEROES[h.kind], dev = deviceOf(g, g.me), key = (id) => (dev === 'touch' ? '***' : `[${button(id, dev, brand(g, g.me), boardsOf(g, g.me))}]`), rich = h.pips;
      if (dev === 'touch' || !hot) {   // коротко: одна строка жизни. На телефоне остальное и так написано на кнопках, а в пути не нужно
        const s = rich ? lives(h, 27) : `[${bar(hp, 20)}]${String(h.hp).padStart(4)}`, c = rich ? (h.grace > 0 && g.time % 0.2 < 0.1 ? INK : h.hp === 1 && g.time % 0.5 < 0.25 ? GOLD : RED) : hp < 0.3 && g.time % 0.5 < 0.25 ? GOLD : RED;
        ui.text(X, Y, ` ${s} `, c, BACK); low = Y + 1;
        if (dev !== 'touch' && hungry(w, h)) ui.text(X + s.length + 2, Y, `${HUD.rice.toLowerCase()} ×${h.rice} ${key('heal')} `, [150, 235, 140], BACK);
      } else {
      box(X, Y, 36, rich ? 6 : 5); if (rich) low++;
      ui.text(X + 2, Y, ` ${hero.name.toUpperCase()} `, hero.color); ui.text(X + 2, Y + 1, HUD.life, DIM);
      if (rich) { const s = lives(h, 27); ui.text(X + 8, Y + 1, s, h.grace > 0 && g.time % 0.2 < 0.1 ? INK : h.hp === 1 && g.time % 0.5 < 0.25 ? GOLD : RED); ui.text(X + 2, Y + 4, HUD.rice, DIM); for (let i = 0; i < RICE; i++) ui.text(X + 8 + i * 4, Y + 4, i < h.rice ? '/#\\' : ' . ', i < h.rice ? [240, 235, 225] : DIM); if (h.rice && h.hp < h.maxHp) ui.text(X + 31, Y + 4, key('heal'), [150, 235, 140]); }
      else ui.text(X + 8, Y + 1, '[' + bar(hp, 20) + ']', hp < 0.3 && g.time % 0.5 < 0.25 ? GOLD : RED); if (!rich) ui.text(X + 31, Y + 1, String(h.hp).padStart(3), INK);
      const full = h.ult >= 100;
      ui.text(X + 2, Y + 2, HUD.ult, DIM); ui.text(X + 8, Y + 2, '[' + bar(h.ult / 100, 20) + ']', full && g.time % 0.4 < 0.2 ? INK : GOLD); if (full) ui.text(X + 31, Y + 2, key('ult'), GOLD);
      ui.text(X + 2, Y + 3, hero.skillName, DIM); ui.text(X + 8, Y + 3, '[' + bar(1 - h.cd / (hero.skillCd * h.m.cd), 20) + ']', BLUE); ui.text(X + 31, Y + 3, h.cd > 0 ? h.cd.toFixed(1).padStart(3) : key('skill'), h.cd > 0 ? DIM : BLUE);
      }
    }
    const run = w.mode === 'run', P = run && placeOf(w.depth), info = run ? [HUD.chapter(P.c + 1, w.depth, LAST), HUD.runInfo(clock(w.time), w.kills)] : [HUD.wave(w.wave), HUD.kills(w.kills), HUD.best(g.best)];
    if (tour || w.school) info.length = 0; else if (g.room) info.push(g.solo ? TEXT.net.solo : TEXT.net.ping(g.room.code, g.ping())); if (g.showFps && !tour) info.push(HUD.fps(g.fps));
    const edge = W - 2 - (T ? Math.ceil((T.right + (tour ? 142 : 58)) / ux) : 0);   // справа сверху — кнопка паузы
    info.forEach((s, i) => ui.text(narrow ? X + 1 : edge - s.length, (narrow || wideTo > edge - s.length ? low : Y) + i, s, i ? DIM : GOLD, BACK)); if (narrow) low += info.length; if (tour) low = route(X, Y, edge, low, wideTo);
    const crew = couch ? [] : heroes.filter((e) => e !== h && (!e.friend || e.hp < e.maxHp || (hot && !T))), brief = heroes.filter((e) => e !== h && e.friend).length > 1 || !!T; for (const e of crew) if (brief && e.friend) { line(e, X + 1, low++); } else { small(e, X + 1, low, 26); low += 4; }
    if (boss) {
      const n = Math.min(60, Math.floor(T && !narrow ? (W * ux - 440) / ux : W - 6)), F = FOES[boss.kind], y = narrow ? low + 1 : H - 3, hp = boss.hp / boss.maxHp;
      const hold = F.poise - (boss.poise || 0); mid(y, ` ${HUD.boss(F.name, '#'.repeat(hold) + '.'.repeat(F.poise - hold))} `, boss.rage ? RED : INK, BACK); mid(y + 1, '[' + bar(hp, n) + ']', boss.st === 'stagger' ? GOLD : RED, BACK);
    }
    const book = tour && !T && !w.arena && !w.snow && W >= 80 ? hint(HUD.map, g) : ''; if (book) ui.text(W - book.length - 3, H - 1, ` ${book} `, DIM, 0.6);
    if (tour && g.showMap && !w.arena && !w.snow) {   // компас: между полосами слева и заданием справа; не помещается — под ними
      const M = Math.floor(W / 2), side = Math.min(38, Math.floor(W * 0.36)) + 4, from = (wideTo || X + 36) + 2, to = edge - side - 1, U = Math.min(30, M - from, to - M), gap = Math.min(20, Math.floor((to - from) / 2));
      if (U >= 13) drawCompass(C, h, M, Y, U); else if (couch && gap >= 13) drawCompass(C, h, from + gap, Y, gap);   // посередине тесно — посередине свободного места, но всё равно вверху
      else if (!T && H >= 30) { const u = Math.min(20, M - 4); drawCompass(C, h, M, couch && wideTo <= W && M + u + 2 < to ? low : Math.max(low, Y + 7) + 1, u); }
    }
    if (w.school) low = drawSchool(C, w, X, Y, low, edge);
    if (T && g.mode === 'play' && !w.over && !(w.school && !lesson(w))) drawTouch(ui, T, g, h, ux, uy, hot);
    if (g.sign && g.signT > 0) { const y = Math.floor(H * 0.24); mid(y, ` - - =  ${g.sign[0]}  = - - `, GOLD, BACK); if (g.sign[1]) mid(y + 1, ` ${g.sign[1]} `, INK, BACK); }
    if (g.hint > 0 && g.mode === 'play') help(mid, W, g.touch ? Math.floor(H * 0.34) : 0, g, H - 3);
  }

  if (g.mode === 'pause') {
    if (g.page !== 'pause') { const M = menuPage(g); drawList(C, M.title, M.rows, M.head); return; }
    const rows = [['Escape', 'go', PAUSE.go], ...(w.school ? [...(lesson(w) ? [['Skip', '', TEXT.school.pause.skip]] : [])] : tour ? [['Tab', 'book', PAUSE.book], ...(w.tale.party.length > 1 && !(g.room && !g.host) ? [['party', '', PAUSE.party]] : [])] : g.room && !g.host ? [] : [['Restart', '', PAUSE.restart]]), ...(g.room || tour || w.school ? [] : [['KeyH', 'other', g.seats.length ? PAUSE.couch : PAUSE.hero]]), ['settings', '', PAUSE.settings], [w.school ? 'Leave' : 'Quit', '', w.school ? TEXT.school.pause.leave : g.room ? PAUSE.leave : tour ? PAUSE.save : PAUSE.menu, DIM]];
    drawList(C, g.room ? PAUSE.titleOnline : PAUSE.title, rows, ['']);
  }
  if (w.over && w.overT > 1 && g.mode !== 'pause') drawEnd(C);
}

/** Выбор героини: она во весь рост, рядом карточка, сверху вкладки с именами. */
function drawSelect(ui, g, { W, H, ux, uy, box }) {
  const SEL = TEXT.select, h = HEROES[HERO_IDS[g.pick]], side = W * ux > H * uy * 1.2, bw = side ? Math.min(54, Math.floor(W * 0.5)) : Math.min(W - 2, 60), L0 = side ? W - bw - (W > 110 ? 4 : 1) : Math.floor((W - bw) / 2), L = L0 + 3;
  const rows = [], add = (a, b) => wrap(b, bw - 13).forEach((s, i) => rows.push([i ? '' : a, s]));
  add(SEL.skill, `${h.skillName.toLowerCase()} — ${h.skillText}`); add(SEL.ult, h.ultText); add(SEL.trait, h.trait);
  const tabH = Math.max(3, Math.ceil(40 / uy)), bh = rows.length + (g.touch ? 10 : 8), y = side ? Math.max(tabH, Math.floor((H - bh + tabH) / 2)) : H - bh - 2;
  g.card = side ? { x: (W - L0) / W, y: 0, t: 0 } : { x: 0, y: (H - y) / H, t: (1 + tabH) / H };   // t — сколько сверху занимают имена: на высоком экране они стоят над героиней
  // вкладки: над карточкой или вверху экрана
  const ty = side ? y - tabH : 1, tw = bw / 4;
  HERO_IDS.forEach((id, i) => {
    const s = HEROES[id].name, on = i === g.pick, x = L0 + tw * i;
    ui.text(Math.floor(x + (tw - s.length - 4) / 2), ty + Math.floor(tabH / 2), on ? `[ ${s} ]` : `  ${s}  `, on ? HEROES[id].color : DIM, BACK);
    g.taps.push({ x: x * ux, y: ty * uy, w: tw * ux, h: tabH * uy, key: 'Pick' + i });
  });
  box(L0, y, bw, bh, 0.85);
  ui.text(L, y, ` ${h.name.toUpperCase()} — ${h.role} `, h.color); ui.text(L, y + 1, `«${h.motto}»`, DIM);
  SEL.stats.forEach((s, i) => { const X = L + (i % 2) * Math.floor((bw - 6) / 2), Y = y + 2 + (i >> 1); ui.text(X, Y, s, DIM); ui.text(X + 8, Y, '#'.repeat(h.stats[i]) + '.'.repeat(5 - h.stats[i]), h.color); });
  rows.forEach(([a, b], i) => { ui.text(L, y + 5 + i, a, DIM); ui.text(L + 8, y + 5 + i, b, INK); });
  const wait = g.room && !g.host && !g.room.busy, act = wait ? SEL.wait : g.room && !g.host ? (g.kind === 'story' ? SEL.joinStory : SEL.joinFight) : g.room ? ({ story: SEL.startStory, run: SEL.startRun }[g.kind] || SEL.startWaves) : SEL.fight, go = g.touch ? `|    ${act}    |` : hint(SEL, g, 0, act, !wait);
  const gx = L0 + Math.floor((bw - go.length) / 2), gy = y + bh - (g.touch ? 3 : 2), edge = `+${'-'.repeat(go.length - 2)}+`; ui.text(gx, gy, go, GOLD);
  if (g.touch) { ui.text(gx, gy - 1, edge, GOLD); ui.text(gx, gy + 1, edge, GOLD); }
  g.taps.push({ x: L0 * ux, y: y * uy, w: bw * ux, h: bh * uy, key: 'Enter' });
}

/** Обучение: какой урок, что говорит Гэн и что нажать. Возвращает, где кончилась рамка, если она встала под полосами. */
function drawSchool(C, w, X, Y, low, edge) {
  const { ui, g, W, H, mid, box } = C, N = TEXT.school, S = w.school, L = lesson(w);
  if (!L) { if (g.mode === 'play') drawList(C, N.end.title, [['Enter', '', g.after ? N.end.story : N.end.menu], ['Restart', '', N.end.again]], ['', ...wrap(`${N.who}: ${N.end.words}`, 44), '']); return low; }
  const room = Math.min(g.touch ? 46 : 60, edge - X - 38), beside = room >= 44, bw = beside ? room : Math.min(W - 2, 60), x = beside ? Math.max(X + 38, Math.floor((W - bw) / 2)) : Math.floor((W - bw) / 2), top = beside ? Y : low + 1, rows = wrap(`${N.who}: ${N.words[L.id]}`, bw - 4), how = L.id === 'run' && g.autoRun ? N.runAuto : hint(N.how[L.id], g), n = Math.min(12, Math.max(1, Math.round(L.need))), done = Math.min(n, Math.floor(S.n / L.need * n + 0.001)), c = S.ok ? [150, 235, 140] : GOLD;
  box(x, top, bw, rows.length + 4, 0.9); ui.text(x + 2, top, ` ${S.ok ? N.ok : N.head(S.i + 1, LESSONS.length)} `, c); if (n > 1) ui.text(x + bw - n - 5, top, ` [${'#'.repeat(done)}${'.'.repeat(n - done)}] `, c);
  rows.forEach((s, i) => ui.text(x + 2, top + 1 + i, s, INK)); const t = S.ok ? `* ${how} *` : `>> ${how} <<`; ui.text(x + Math.floor((bw - t.length) / 2), top + rows.length + 2, t, S.ok ? c : g.time % 0.9 < 0.6 ? GOLD : [200, 160, 80]);
  const s = hint(N.skip, g); if (!g.touch) mid(H - 1, ` ${s} `, DIM, 0.6); return beside ? low : top + rows.length + 4;
}

/** Кольцо из символов с подписью; fill — насколько темнее фон внутри. Кольцо встаёт вокруг подписи, а не подпись — куда попадёт по сетке: иначе она то выше, то ниже середины. */
function ring(ui, x, y, r, label, color, ux, uy, fill, sub = '') {
  const n = label.length, h = sub ? 2 : 1, L = Math.round(x / ux - n / 2), row = Math.round(y / uy - h / 2); x = (L + n / 2) * ux; y = (row + h / 2) * uy;
  for (let j = Math.floor((y - r) / uy); j <= Math.ceil((y + r) / uy); j++) for (let i = Math.floor((x - r) / ux); i <= Math.ceil((x + r) / ux); i++) {
    const d = Math.hypot((i + 0.5) * ux - x, (j + 0.5) * uy - y);
    if (Math.abs(d - r + uy * 0.3) < uy * 0.42) ui.text(i, j, '*', color, fill); else if (d < r) ui.text(i, j, ' ', color, fill);
  }
  if (label) ui.text(L, row, label, color, fill);
  if (sub) ui.text(L + (n - sub.length) / 2, row + 1, sub, color, fill);
}
/** Кнопки на экране. В пути видны только удар и подписи рывка и смены; спрятанные работают на своих местах и показываются под пальцем. */
function drawTouch(ui, T, g, h, ux, uy, hot) {
  const s = g.stick, b = s || T.stick;
  ring(ui, b.x, b.y, 54, '', s ? INK : [105, 100, 112], ux, uy, s ? 0.2 : 0.1);   // стоит на месте, поэтому виден всегда, но бледно
  if (s) ring(ui, b.x + (s ? s.dx * 40 : 0), b.y + (s ? s.dy * 40 : 0), 21, '', s ? PINK : DIM, ux, uy, 0.6);
  for (const k of T.buttons) {
    let c = INK, sub = '';
    if (k.id === 'atk') c = RED;
    if (k.id === 'skill') { c = h.cd > 0 ? DIM : BLUE; sub = '***'; if (h.cd > 0) sub = h.cd < 9.95 ? h.cd.toFixed(1) : TEXT.touch.seconds(Math.ceil(h.cd)); }
    if (k.id === 'ult') { c = h.ult >= 100 ? (g.time % 0.4 < 0.2 ? INK : GOLD) : DIM; sub = '***'; if (h.ult < 100) sub = String(Math.floor(h.ult)).padStart(2, '0') + '%'; }
    if (k.id === 'pause' || k.id === 'book') c = DIM; if (k.id === 'heal') { sub = `×${h.rice}`; c = h.rice && h.hp < h.maxHp ? [150, 235, 140] : DIM; } if (k.id === 'swap') c = PINK;
    const use = k.id === 'atk' && h.hint, on = g.held.has(k.id) || (use && g.held.has('use')), word = (s, c) => ui.text(Math.round(k.x / ux - s.length / 2), Math.round(k.y / uy - 0.5), s, c, 0.6), L = g.world.school && !g.world.school.ok && lesson(g.world); if (use) c = GOLD;
    if (k.id === 'pause' || k.id === 'book') { ui.text(Math.round(k.x / ux - k.label.length / 2 - 1), 1 + Math.ceil(T.top / uy), ` ${k.label} `, on ? GOLD : INK, BACK); continue; }   // вровень с остальными надписями вверху
    if (!hot && !on && !['atk', 'heal'].includes(k.id)) { if (k.id === 'dodge' || k.id === 'swap') word(` ${k.label} `, k.id === 'swap' ? PINK : DIM); continue; }
    if (L && L.key === k.id && (k.id !== 'atk' || L.id === 'hit' || use) && g.time % 0.7 < 0.4) ring(ui, k.x, k.y, k.r + 9, '', GOLD, ux, uy, 0.3);   // нужная для урока кнопка мигает
    ring(ui, k.x, k.y, k.r, use ? TEXT.touch[h.hint.k === 'folk' || h.hint.k === 'call' ? 'talk' : h.hint.k === 'lamp' ? 'lamp' : 'take'] : k.id === 'skill' ? HEROES[h.kind].skillName : k.label, on ? GOLD : c, ux, uy, on ? 0.7 : 0.28, sub);
  }
}

/** Подсказка про управление с строки y; если дан низ — прижата к нему. */
function help(mid, W, y, g, low = 0) {
  const H = g.autoRun ? { ...TEXT.help, keyboard: [TEXT.help.auto, ...TEXT.help.keyboard.slice(1)] } : TEXT.help, dev = devices(g), B = g.seats.filter((s) => isKeys(s.dev)).map((s) => DEVS.indexOf(s.dev)), many = dev === 'both' || B.length > 1, titled = (t, L) => (many ? L.map((s, i) => (i ? s : `${t}:   ${s}`)) : L), fit = (s) => (s.length + 2 > W ? wrap(s, W - 2) : [s]), last = fit(H.parry).length;   // у каждой половины клавиатуры и у геймпада свои строки
  const own = dev === 'touch' ? H.touch : [...(dev === 'pad' ? [] : (B.length ? B : [0]).flatMap((n) => titled(TEXT.couch.halves[n], named(many ? H.keyboard.slice(0, 2) : H.keyboard, 'xbox', [n])))), ...(dev === 'keyboard' ? [] : titled(TEXT.couch.pad, named(H.pad, brand(g))))], rows = [...own, H.parry].flatMap(fit); if (low && !y) y = low - rows.length;
  rows.forEach((s, i) => mid(y + i, ' ' + s + ' ', i >= rows.length - last ? PINK : INK, BACK));
}
