// Тексты: всё, что видно на экране, лежит в js/text.js, влезает на своё место и рисуется шрифтом игры
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TEXT } from '../js/text.js';
import { DO, QUESTS, ITEMS, MAIN, TALKS } from '../js/tale.js';
import { WHEN } from '../js/tale3.js';
import { PLACES, signOf } from '../js/places.js';
import { BOONS } from '../js/boons.js';
import { HEROES, HERO_IDS } from '../js/heroes.js';
import { FOES } from '../js/foes.js';
import { CHAPTERS, SCENES } from '../js/run.js';
import { brand, brandOf, button, buttons, deviceOf, devices, hint, named } from '../js/hints.js';
import { newStory } from '../js/story.js';
import { WHERE } from '../js/where.js';
import { DUSK } from '../js/dusk.js';
import { drawBook } from '../js/journal.js';
import { layChoice, lives, wrap } from '../js/menu.js';

const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8').replace(/\r/g, '');
/** Все строки объекта: [путь, строка]; у текстов со вставками подставляем числа, вместо {A} — имя кнопки, у PlayStation они длиннее. */
function* lines(o, path) { if (typeof o === 'string') yield [path, named(o, 'ps5')]; else if (typeof o === 'function') yield [path, named(String(o(1, 2, 3, 4)), 'ps5')]; else if (o) for (const k in o) yield* lines(o[k], path + '.' + k); }

test('каждый знак есть в шрифте игры', () => {
  const font = new Set(read('gl.js').match(/const SCENE_CHARS = '(.*?)';\nconst UI_CHARS = SCENE_CHARS \+ '(.*?)'/s).slice(1).join('') + ' ');
  for (const [at, s] of lines({ ...TEXT, page: {} }, 'TEXT')) for (const c of s) if (!font.has(c)) assert.fail(`${at}: знака «${c}» нет в шрифте — «${s.slice(0, 60)}»`);
});

test('короткие подписи влезают на своё место', () => {
  const short = (o, n, at) => { for (const [p, s] of lines(o, at)) assert.ok(s.length <= n, `${p}: «${s}» длиннее ${n} знаков`); }, { life, ult, rice } = TEXT.hud, { seconds, book, ...touch } = TEXT.touch;
  short({ life, ult, rice }, 5, 'hud'); short(touch, 5, 'touch'); short([book], 6, 'touch.book'); short(TEXT.select.stats, 7, 'select.stats'); short(HERO_IDS.map((k) => TEXT.heroes[k].skill), 6, 'heroes.skill'); short([TEXT.menu.settings.sfx, TEXT.menu.settings.music, TEXT.menu.settings.bright], 8, 'settings');
  for (const set of ['touch', 'pad', 'keyboard']) for (const [a, b] of TEXT.menu.keys[set]) assert.ok(a.length + b.length <= 38, `управление: «${a} — ${b}»`);
  for (const [a, k, p] of TEXT.menu.keys.both) assert.ok(a.length <= 17 && k.length <= 17 && p.length <= 16, `управление: «${a} — ${k} — ${p}»`);
  short(TEXT.hud.map, 23, 'hud.map'); assert.equal(TEXT.hud.compass.sides.length, 8); short(TEXT.hud.compass.sides, 2, 'hud.compass.sides'); for (const id in TEXT.buttons) short(TEXT.buttons[id], ['go', 'book'].includes(id) ? 7 : 5, `buttons.${id}`); short([TEXT.couch.sit, TEXT.couch.turn, TEXT.couch.choose], 26, 'couch');
});

test('у всего, что есть в игре, есть слова, и лишних слов нет', () => {
  const same = (a, b, what) => assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), what), folk = new Set(), full = (o, keys, at) => { for (const k of keys) assert.ok(o[k], `${at}: нет ${k}`); };
  same(TEXT.boons, BOONS, 'дары'); same(TEXT.heroes, HEROES, 'героини'); same(TEXT.foes, FOES, 'враги'); same(TEXT.places, PLACES, 'места'); assert.deepEqual(CHAPTERS.map((c) => c.theme), Object.keys(TEXT.run.chapters));
  for (const id in BOONS) full(BOONS[id], ['name', 'text'], `дар ${id}`); for (const id in HEROES) full(HEROES[id], ['name', 'role', 'motto', 'skillName', 'skillText', 'ultText', 'trait'], id); for (const id of MAIN) assert.ok(QUESTS[id].main, id);
  for (const id in PLACES) {
    const P = PLACES[id], ids = new Set(P.marks.map((m) => m.id)); full(P, ['name', 'sub'], id); for (const o of P.folk) { folk.add(o.nick || o.id); assert.ok(o.name, `${id}: житель ${o.id} без имени`); }
    for (const m of P.marks) assert.ok(m.label || m.r === -1, `${id}: находка ${m.id} без подписи`); for (const k in TEXT.places[id].marks) assert.ok(ids.has(k), `${id}: подпись ${k} ни к чему не относится`);
  }
  assert.deepEqual(Object.keys(TEXT.people).sort(), [...folk].sort(), 'жители'); assert.ok(Object.keys(ITEMS).length && Object.keys(SCENES).length);
});

test('подпись под названием места меняется, когда люди вспомнили', () => {
  const seen = new Set();
  for (const id in PLACES) {
    const { name, sub, subLit } = TEXT.places[id]; for (const s of [sub, subLit]) { assert.ok(s, `${id}: нужны обе подписи`); assert.ok(s.length <= 42, `${id}: «${s}» не влезет на телефоне`); assert.ok(!seen.has(s), `${id}: «${s}» уже есть у другого места`); seen.add(s); }
    // в Мисоке фонарь горит с самого начала: там всё меняет конец истории
    const dark = { f: {}, lit: id === 'misoka' ? { misoka: 1 } : {} }, light = id === 'misoka' ? { f: { misoka: 'let' }, lit: {} } : { f: {}, lit: { [id]: 1 } };
    assert.deepEqual(signOf(dark, id), [name, sub], id); assert.deepEqual(signOf(light, id), [name, subLit], id);
  }
});

test('разговоры сшиты с делами: звёздочки, условия, ответы', () => {
  for (const id in TEXT.talks) {
    const stars = TEXT.talks[id].filter((l) => typeof l === 'string'), acts = [DO[id] || []].flat(); for (const s of stars) assert.ok(s.startsWith('*'), `${id}: строка «${s}» без скобок и имени`);
    assert.ok(stars.length <= acts.length, `${id}: звёздочек ${stars.length}, а дел ${acts.length}`); if (acts.length > 1) assert.equal(stars.length, acts.length - (typeof acts.at(-1) === 'function' && !TEXT.talks[id].at(-1).ask ? 1 : 0), `${id}: пропала строка со звёздочкой`);
    for (const l of TEXT.talks[id]) { if (Array.isArray(l) && l[2]) assert.ok(WHEN[l[2]] || /^[!=]?(luna|reya|aurora)$/.test(l[2]), `${id}: условия «${l[2]}» игра не знает`); for (const [, to] of l.ask || []) assert.ok(to === null || TEXT.talks[to] || DO[to], `${id}: ответ ведёт в никуда — ${to}`); }
  }
  const used = new Set(Object.values(TEXT.talks).flat().map((l) => l[2])); for (const c in WHEN) assert.ok(used.has(c), `условие «${c}» нигде не нужно`);
});

test('подсказки: у каждого устройства свои кнопки, вместе — обе', () => {
  const kb = { dev: 'kb' }, pad = { dev: 0 }, who = (o) => ({ seats: [], touch: false, pad: false, ...o });
  assert.equal(devices(who({})), 'keyboard'); assert.equal(devices(who({ pad: true })), 'pad'); assert.equal(devices(who({ touch: true })), 'touch');
  for (const seats of [[kb, pad], [pad, kb], [pad, { dev: 1 }, kb]]) assert.equal(devices(who({ seats })), 'both'); assert.equal(devices(who({ seats: [pad, { dev: 1 }] })), 'pad');
  const g = who({ seats: [kb, pad], pad: true }); assert.equal(deviceOf(g, 0), 'keyboard'); assert.equal(deviceOf(g, 1), 'pad');   // кто что трогал последним, за столом не важно
  assert.equal(button('use', 'keyboard'), 'E'); assert.equal(button('use', 'pad'), 'A'); assert.equal(button('use', 'both'), 'E / A'); assert.equal(button('size', 'pad'), ''); assert.equal(button('size', 'both'), 'G'); assert.equal(button('', 'both'), '');
  // каждая подсказка знает оба устройства, а чужих кнопок не называет
  const alien = { keyboard: /\b(START|BACK|RT|LB|RB)\b|(^|\s)[ABY] —/, pad: /\b(ENTER|ESC|TAB|SHIFT|WASD|START|BACK|RT|LB|RB)\b|(^|\s)[ABXY] —|ПРОБЕЛ|клик|\{[a-z]/ }; let n = 0;   // в подсказках для геймпада имя кнопки — только меткой {A}, иначе на PlayStation оно останется чужим
  (function walk(o, at) { if (!o || typeof o !== 'object') return; if (o.keyboard && o.pad && at !== 'TEXT.couch') { n++; for (const k of ['keyboard', 'pad']) for (const [p, s] of lines(o[k], `${at}.${k}`)) assert.ok(!alien[k].test(s), `${p}: «${s}»`); } for (const k in o) walk(o[k], `${at}.${k}`); })({ ...TEXT, talks: 0 }, 'TEXT');
  assert.ok(n >= 12, `подсказок найдено ${n}`); for (const o of [TEXT.title.start, TEXT.words.next, TEXT.words.ask, TEXT.journal.close, TEXT.menu.keys, TEXT.help, TEXT.toast.swap, TEXT.boonPick, TEXT.net.copy, TEXT.net.change]) assert.ok(o.touch); for (const o of [TEXT.words.next, TEXT.words.ask, TEXT.journal.close, TEXT.menu.keys, TEXT.couch.back]) assert.ok(o.both);
});

test('в остальных файлах слов нет', () => {
  for (const f of readdirSync(new URL('../js/', import.meta.url))) {
    if (['text.js', 'gl.js'].includes(f)) continue;   // в gl.js — буквы самого шрифта
    let s = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;,{}()\]])\/\/.*$/gm, '$1'); if (f === 'tale3.js') s = s.replace(/WHEN = \{[\s\S]*?\n\};/, '');
    for (const l of s.split('\n')) if (/['"`][^'"`]*[а-яё]/i.test(l) && !/console\.|а-яё/.test(l)) assert.fail(`${f}: ${l.trim().slice(0, 120)}`);
  }
});

test('у каждого задания есть место на панели и метка в text.js', () => {
  const src = read('text.js'), names = new Set(Object.keys(QUESTS).map((id) => TEXT.quests[id].name));
  for (const id in QUESTS) {
    const q = TEXT.quests[id], steps = [q.steps].flat().length; assert.equal(WHERE[id]?.length, steps, `${id}: места указаны не для всех шагов`); for (const s of WHERE[id]) for (const p of typeof s === 'string' ? [s] : Object.keys(s)) assert.ok(PLACES[p], `${id}: нет места ${p}`);
    assert.ok(src.split(`КВЕСТ «${q.name}»`).length > (DUSK[id] ? 1 : 2), `text.js: у задания «${q.name}» нет меток КВЕСТ`);
  }
  for (const [, n] of src.matchAll(/КВЕСТ «([^»]+)»/g)) assert.ok(names.has(n), `text.js: метка КВЕСТ «${n}», а такого задания нет — название поменяли?`);
});

test('жизни влезают в свою строку, сколько бы их ни было', () => {
  for (let n = 1; n <= 24; n++) for (const [w, big] of [[27, 4], [26, 3], [20, 3], [18, 3]]) for (const hp of [0, 1, n]) { const s = lives({ hp, maxHp: n }, w, big); assert.ok(s.length <= w, `${n} жизней: «${s}» шире ${w}`); if (n <= w - 2) assert.equal(s.replace(/\[##\]/g, '[#]').split('#').length - 1, hp, `${n}: «${s}»`); }
});

test('дары в дневнике: имя, действие и сумма той же меркой, что в бою', () => {
  const w = newStory(5); w.tale.boons = ['blade', 'blade', 'heart', 'crit', 'saya', 'stone', 'venom']; const rows = []; const g = { world: w, tab: 3, scroll: 0, taps: [], seats: [] };
  drawBook({ ui: { text: (x, y, s) => rows.push(s) }, g, W: 92, H: 70, ux: 10, uy: 20, box() {} }); const all = rows.join('\n'), G = TEXT.journal.gifts;
  for (const s of [G.head(7), G.sum.dmg(30), G.sum.lives(6, 5), G.sum.crit(12), G.sum.take(8), `${TEXT.boons.blade.name} ×2`, G.each(TEXT.boons.blade.text), TEXT.boons.heart.tale, TEXT.boons.saya.text, TEXT.boons.venom.name + G.only(TEXT.heroes.reya.name)]) assert.ok(all.includes(s), `нет строки «${s}»`);
  w.tale.boons = []; rows.length = 0; drawBook({ ui: { text: (x, y, s) => rows.push(s) }, g, W: 120, H: 40, ux: 10, uy: 20, box() {} }); assert.ok(rows.join(' ').includes(G.none.slice(0, 40)));
});

test('кнопки геймпада зовутся так, как на нём написано', () => {
  const xbox = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', ds5 = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', ds4 = 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)';
  assert.deepEqual([xbox, ds5, ds4, '054c-0ce6-DualSense Wireless Controller', 'DUALSHOCK 4 Wireless Controller Extended Gamepad', '', 'Wireless Controller', 'Xbox Wireless Controller'].map(brandOf), ['xbox', 'ps5', 'ps4', 'ps5', 'ps4', 'xbox', 'ps5', 'xbox']);
  for (const b in TEXT.padNames) assert.deepEqual(Object.keys(TEXT.padNames[b]), Object.keys(TEXT.padNames.xbox), b);
  const g = { seats: [{ dev: 'kb' }, { dev: 0 }, { dev: 3 }], brands: { 0: 'ps5', 3: 'xbox', last: 'ps5' }, brand: 'auto' };
  assert.equal(hint(TEXT.words.ask, g), 'E / ✕ — ответить'); assert.equal(hint(TEXT.couch.choose, g, 1), '✕ — готова'); assert.equal(hint(TEXT.couch.choose, g, 2), 'A — готова'); assert.equal(hint(TEXT.couch.choose, g, 0), 'E — готова');
  assert.equal(buttons('use', g, [1, 0]), 'E / ✕'); assert.equal(buttons('use', g, [1, 2]), '✕ / A'); assert.equal(buttons('use', { seats: [], touch: true }, [0]), '');
  const solo = { seats: [], pad: true, brands: { last: 'ps4' }, brand: 'auto' }; assert.equal(hint(TEXT.hud.map, solo), 'SHARE — журнал'); assert.equal(brand({ ...solo, brand: 'xbox' }), 'xbox', 'выбрали в настройках сами'); assert.equal(hint(TEXT.net.change, solo, 0, 'забег'), '□ — режим: забег');
  assert.equal(button('go', 'pad', 'ps5'), 'OPTIONS'); for (const [at, s] of lines({ ...TEXT, page: {} }, 'TEXT')) assert.ok(!/\{[A-Z]+\}/.test(s), `${at}: кнопки «${s}» игра не знает`);
});

test('выбор на телефоне и планшете: кнопки под палец и всё помещается, какой бы ни был вопрос', () => {
  const asks = Object.entries(TALKS).flatMap(([id, t]) => (Array.isArray(t) ? t : []).filter((l) => l && l.ask && !l.board).map((l) => [id, l])); assert.ok(asks.length > 100);
  for (const [W, H, uy] of [[120, 30, 13], [92, 28, 13], [55, 64, 13], [48, 50, 12], [116, 58, 14]]) for (const [id, l] of asks) {   // телефон лёжа и стоя, маленький телефон, планшет
    const wide = l.note ? 64 : 100, head = wrap(l.text, Math.min(W - 2, wide) - 6).length + 3 + (l.note ? 1 : 0) + (l.good ? 7 : 0), L = layChoice(l.ask, W, H, uy, head, wide);
    assert.ok(L.bh <= H, `${id} на ${W}×${H}: окно ${L.bh}`); L.rows.forEach((r) => assert.ok((r + L.gap) * uy >= 40, `${id} на ${W}×${H}: кнопка низкая`));
    L.cells.flat().forEach(([s]) => assert.ok(s.length <= L.cw - 4, `${id} на ${W}×${H}: «${s}»`));
  }
});
