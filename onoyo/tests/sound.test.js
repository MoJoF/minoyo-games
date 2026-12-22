// Звук без браузера: записи не хрипят, струны в тоне, такты музыки целые, под ногами всегда известная земля
import test from 'node:test';
import assert from 'node:assert/strict';
import { RATE, CLANG, swing, flesh, deathblow, fallen, footstep, SURFACES, STEPS, DRUMS, drum, pluck, hall } from '../js/synth.js';
import { PIECES, barOf, themeOf, hz } from '../js/music.js';
import { underfoot } from '../js/ground.js';
import { PLACES, placeRoom } from '../js/places.js';
import { roomOf } from '../js/level.js';

const sound = (o, name) => { let top = 0; for (const v of o) { if (!Number.isFinite(v)) assert.fail(`${name}: сломанный звук`); top = Math.max(top, Math.abs(v)); } assert.ok(o.length && top <= 1.0001 && top > 0.02, `${name}: громкость ${top.toFixed(2)}`); };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

test('удары, клинки и барабаны звучат без хрипа', () => {
  for (const k in CLANG) sound(CLANG[k](1), k); for (const h of [0, 0.5, 1]) { sound(swing(1, h), 'взмах'); sound(flesh(1, h), 'попадание'); }
  sound(deathblow(), 'добивание'); sound(fallen(1), 'падение'); for (const k in DRUMS) sound(drum(k), k); const [l] = [hall(0.4)].flat(); assert.ok(l && l.length);
});

test('у каждой земли свой шаг, бег отличается от шага, шаги не повторяются', () => {
  for (const s of SURFACES) { const all = Array.from({ length: STEPS }, (_, i) => footstep(s, false, i)); all.forEach((o, i) => sound(o, `${s} ${i}`)); sound(footstep(s, true, 0), s + ' бегом'); assert.ok(!same(all[0], all[1]), s); assert.ok(!same(all[0], footstep(s, true, 0)), s); }
});

test('струны настроены', () => {
  for (const kind of ['koto', 'shami', 'biwa']) for (const f of [147, 220, 392]) {
    const o = pluck(kind, f); sound(o, kind); const from = Math.floor(RATE * 0.12), n = 4096; let best = 0, lag = 0;   // высота — по совпадению звука с самим собой через период
    for (let L = Math.floor(RATE / f * 0.9); L <= RATE / f * 1.1; L++) { let s = 0, e = 1e-9; for (let i = 0; i < n; i++) { s += o[from + i] * o[from + i + L]; e += o[from + i + L] ** 2; } s /= Math.sqrt(e); if (s > best) { best = s; lag = L; } }
    assert.ok(Math.abs(RATE / lag / f - 1) < 0.015, `${kind} ${f} Гц звучит как ${(RATE / lag).toFixed(1)}`);
  }
});

test('музыка: такты не выходят за границы, ноты слышны, в бою своя тема', () => {
  for (const id in PIECES) { let notes = 0; for (let n = 0; n < 32; n++) for (const e of barOf(id, n)) { notes++; assert.ok(e.s >= 0 && e.s < 16 && e.vol > 0, `${id}, такт ${n}`); if (e.midi !== undefined) { const f = hz(e.midi); assert.ok(f > 50 && f < 2500, `${id}, такт ${n}: ${f}`); } } assert.ok(notes > 40, id); }
  for (const p in PLACES) for (const lit of [false, true]) { const calm = themeOf(null, p, lit)[0], fight = themeOf('battle', p, lit)[0], boss = themeOf('boss', p, lit)[0]; assert.ok(PIECES[calm] && !PIECES[calm].fight, p); assert.ok(PIECES[fight].fight && PIECES[boss].fight && fight !== boss, p); }
});

test('под ногами всегда известная земля, и в разных местах она разная', () => {
  const known = new Set(SURFACES), met = new Set();
  for (const id in PLACES) { const R = placeRoom(id, 0), [hx, hz2] = PLACES[id].half; for (let x = -hx; x <= hx; x += 1.5) for (let z = -hz2; z <= hz2; z += 1.5) { const s = underfoot(R, x, z); assert.ok(known.has(s), `${id} ${x} ${z}: ${s}`); met.add(s); } }
  for (const s of ['water', 'grass', 'stone', 'wood', 'snow', 'dirt']) assert.ok(met.has(s), `нигде нет: ${s}`); for (const theme of ['yard', 'grove', 'castle']) assert.ok(known.has(underfoot(roomOf({ s: 1, theme }), 0, 0)), theme);
});
