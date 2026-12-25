// Слова, управление и сохранение.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TEXT, TEXTS } from '../texts.js';
import { LEVELS } from '../js/levels/index.js';
import { HEROES } from '../js/sim.js';
import { brandOf, dead, lean, named, promptText, STICK } from '../js/input.js';
import { DEFAULTS, fresh, readSave } from '../js/saves.js';
import { createWorld } from '../js/sim.js';

test('у каждого героя есть все реплики', () => { const keys = Object.keys(TEXT.lines.aurora); for (const h of HEROES) { assert.ok(TEXT.heroes[h].name && TEXT.heroes[h].about); assert.deepEqual(Object.keys(TEXT.lines[h]).sort(), keys.slice().sort(), h); for (const k of keys) assert.ok(TEXT.lines[h][k].length && TEXT.lines[h][k].every((s) => s.length > 3), h + ' ' + k); for (const k of Object.keys(TEXT.linesSolo[h])) assert.ok(keys.includes(k)); } });
test('у каждого уровня есть название, задания и подсказки', () => LEVELS.forEach((L, i) => { const T = TEXT.levels[L.id]; assert.ok(T.name && T.lead && Array.isArray(T.before) && Array.isArray(T.after)); const w = createWorld(i, 5, [{ id: 1, hero: 'aurora' }]); assert.ok(T.goal[L.goal(w)[0]]); for (const it of w.it) assert.ok(TEXT.use['take_' + it.kind]); }));
test('слова живут только в texts.js', () => { const walk = (d) => readdirSync(new URL(d, import.meta.url), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(d + f.name + '/') : [d + f.name])); for (const f of walk('../js/')) { const src = readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1'); const bad = src.match(/(['"`])(?:(?!\1).)*[а-яё]{2}(?:(?!\1).)*\1/gi)?.filter((s) => !src.includes(`console.warn(${s}`)) || []; assert.deepEqual(bad, [], f); } });
test('в подсказках подставляются имена кнопок', () => { const all = (o) => (typeof o === 'string' ? [o] : typeof o === 'object' && o ? Object.values(o).flatMap(all) : []); for (const [dev, br] of [['keyboard', 'xbox'], ['pad', 'xbox'], ['pad', 'ps'], ['touch', 'xbox']]) for (const s of [...all(TEXT.tips), ...all(TEXT.use), ...all(TEXT.help)]) assert.doesNotMatch(named(s, dev, br, TEXT), /[{}]/, s); assert.equal(promptText(TEXT.use.open, 'touch', 'xbox', TEXT), 'Открыть дверь'); assert.equal(promptText(TEXT.use.open, 'pad', 'ps', TEXT), '✕ — открыть дверь'); });
test('английский перевод повторяет русский: те же имена, строки, подстановки и числа', () => {
  const holes = (s) => (s.match(/\{[a-z]+\}/g) || []).sort().join();
  const same = (a, b, at) => {
    assert.equal(typeof b, typeof a, at);
    if (typeof a === 'string') { assert.equal(holes(b), holes(a), at); assert.doesNotMatch(b, /[а-яё]/i, at); assert.equal(!!b, !!a, at); return; }
    if (typeof a === 'function') { const args = [2, 1], x = a(...args), y = b(...args); same(x, y, at + '()'); return; }
    if (typeof a !== 'object' || a === null) { assert.equal(b, a, at); return; }
    assert.equal(Array.isArray(b), Array.isArray(a), at);
    assert.deepEqual(Object.keys(b).filter((k) => at + '.' + k !== '.card.window').sort(), Object.keys(a).sort(), at);
    for (const k of Object.keys(a)) same(a[k], b[k], at + '.' + k);
  };
  same(TEXTS.ru, TEXTS.en, '');
});
test('геймпады узнаются', () => { assert.equal(brandOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox'); assert.equal(brandOf('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'ps'); assert.equal(brandOf('DualSense Wireless Controller'), 'ps'); });
test('стики: мёртвая зона, полный ход, бег за краем', () => { assert.deepEqual(dead(0.1, 0.05), [0, 0]); assert.ok(Math.abs(Math.hypot(...dead(1, 0)) - 1) < 1e-9); assert.equal(lean(4, 3).x, 0); const s = lean(0, -STICK); assert.ok(s.y > 0.99 && !s.run); assert.ok(lean(0, -STICK * 1.3).run); });
test('сохранение: читается своё, чужое и испорченное отбрасывается', () => {
  const s = fresh(); s.open = 3; s.hero = 'rachel'; s.tips = ['run']; s.set.fov = 95; assert.deepEqual(readSave(JSON.stringify(s)), s); for (const bad of ['', '{', 'null', '[]', '{"v":2,"open":1}', '{"v":1}', '{"v":1,"open":-4}']) assert.equal(readSave(bad), null, bad);
  const odd = readSave({ v: 1, open: 999, hero: 'boss', name: 'a'.repeat(99), know: ['tenant'], tips: ['x', 5, '<b>'], best: { yellow: -1, a: 'z' }, set: { fov: 9000, sens: 'q', lines: 7 } }); assert.equal(odd.open, LEVELS.length); assert.equal(odd.hero, 'aurora'); assert.equal(odd.name.length, 16); assert.equal('know' in odd, false); assert.deepEqual(odd.tips, ['x']); assert.deepEqual(odd.best, {}); assert.equal(odd.set.fov, 110); assert.equal(odd.set.sens, DEFAULTS.sens); assert.equal(odd.set.lines, 0);
});
