// Тексты: всё, что видно на экране, лежит в js/text.js, влезает на своё место и рисуется шрифтом игры
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TEXT } from '../js/text.js';
import { DO, QUESTS, ITEMS, MAIN } from '../js/tale.js';
import { WHEN } from '../js/tale3.js';
import { PLACES } from '../js/places.js';
import { BOONS } from '../js/boons.js';
import { HEROES, HERO_IDS } from '../js/heroes.js';
import { FOES } from '../js/foes.js';
import { CHAPTERS, SCENES } from '../js/run.js';

const read = (f) => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8').replace(/\r/g, '');
/** Все строки объекта: [путь, строка]; у текстов со вставками подставляем числа. */
function* lines(o, path) { if (typeof o === 'string') yield [path, o]; else if (typeof o === 'function') yield [path, String(o(1, 2, 3, 4))]; else if (o) for (const k in o) yield* lines(o[k], path + '.' + k); }

test('каждый знак есть в шрифте игры', () => {
  const font = new Set(read('gl.js').match(/const SCENE_CHARS = '(.*?)';\nconst UI_CHARS = SCENE_CHARS \+ '(.*?)'/s).slice(1).join('') + ' ');
  for (const [at, s] of lines({ ...TEXT, page: {} }, 'TEXT')) for (const c of s) if (!font.has(c)) assert.fail(`${at}: знака «${c}» нет в шрифте — «${s.slice(0, 60)}»`);
});

test('короткие подписи влезают на своё место', () => {
  const short = (o, n, at) => { for (const [p, s] of lines(o, at)) assert.ok(s.length <= n, `${p}: «${s}» длиннее ${n} знаков`); }, { life, ult, rice } = TEXT.hud, { seconds, ...touch } = TEXT.touch;
  short({ life, ult, rice }, 5, 'hud'); short(touch, 5, 'touch'); short(TEXT.select.stats, 7, 'select.stats'); short(HERO_IDS.map((k) => TEXT.heroes[k].skill), 6, 'heroes.skill'); short([TEXT.menu.settings.sfx, TEXT.menu.settings.music, TEXT.menu.settings.bright], 8, 'settings');
  for (const set of ['touch', 'pad', 'keyboard']) for (const [a, b] of TEXT.menu.keys[set]) assert.ok(a.length + b.length <= 38, `управление: «${a} — ${b}»`);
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

test('разговоры сшиты с делами: звёздочки, условия, ответы', () => {
  for (const id in TEXT.talks) {
    const stars = TEXT.talks[id].filter((l) => typeof l === 'string'), acts = [DO[id] || []].flat(); for (const s of stars) assert.ok(s.startsWith('*'), `${id}: строка «${s}» без скобок и имени`);
    assert.ok(stars.length <= acts.length, `${id}: звёздочек ${stars.length}, а дел ${acts.length}`); if (acts.length > 1) assert.equal(stars.length, acts.length - (typeof acts.at(-1) === 'function' && !TEXT.talks[id].at(-1).ask ? 1 : 0), `${id}: пропала строка со звёздочкой`);
    for (const l of TEXT.talks[id]) { if (Array.isArray(l) && l[2]) assert.ok(WHEN[l[2]] || /^[!=]?(luna|reya|aurora)$/.test(l[2]), `${id}: условия «${l[2]}» игра не знает`); for (const [, to] of l.ask || []) assert.ok(to === null || TEXT.talks[to] || DO[to], `${id}: ответ ведёт в никуда — ${to}`); }
  }
  const used = new Set(Object.values(TEXT.talks).flat().map((l) => l[2])); for (const c in WHEN) assert.ok(used.has(c), `условие «${c}» нигде не нужно`);
});

test('в остальных файлах слов нет', () => {
  for (const f of readdirSync(new URL('../js/', import.meta.url))) {
    if (['text.js', 'gl.js'].includes(f)) continue;   // в gl.js — буквы самого шрифта
    let s = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;,{}()\]])\/\/.*$/gm, '$1'); if (f === 'tale3.js') s = s.replace(/WHEN = \{[\s\S]*?\n\};/, '');
    for (const l of s.split('\n')) if (/['"`][^'"`]*[а-яё]/i.test(l) && !/console\.|а-яё/.test(l)) assert.fail(`${f}: ${l.trim().slice(0, 120)}`);
  }
});
