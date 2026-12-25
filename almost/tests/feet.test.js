// Шаги: у каждой поверхности, по которой ходят, есть звук, и у разных поверхностей он разный.
import test from 'node:test';
import assert from 'node:assert/strict';
import { footstep, loud } from '../js/feet.js';
import { RATE, sound, STOCK } from '../js/synth.js';
import { LAYER as L } from '../js/textures.js';
import { LEVELS } from '../js/levels/index.js';
import { field } from '../js/map.js';

test('разные поверхности звучат по-разному', () => { const K = [L.floorA, L.tile, L.concrete, L.boards, L.metal, L.turf, L.soil, L.sand, L.gravel, L.water].map((l) => footstep(l)); assert.equal(new Set(K).size, K.length); assert.equal(footstep(L.floorA, 0, 1), 'run'); assert.equal(footstep(L.soil, 1), 'grass', 'в пшенице шуршит'); });
test('звук есть у каждого пола на каждом уровне; мягкий ковёр — только в комнатах', () => {
  const carpet = [L.floorA, L.floorB, L.cloth]; for (const l of LEVELS) { const m = l.build(31), F = field(m, null, ...m.spots.start), floors = new Set(); for (let c = 0; c < F.length; c++) if (F[c] < 65535) floors.add(m.floor[c]); for (const f of floors) for (const run of [0, 1]) { const k = footstep(f, 0, run); assert.ok(STOCK[k], `${l.id}: нет звука для пола ${f}`); if (['step', 'run'].includes(k)) assert.ok(carpet.includes(f), `${l.id}: пол ${f} звучит как ковёр`); } }
});
test('шаги тише остальных звуков и ровные между собой', () => { const power = (k) => { const d = sound(k, 0), w = RATE * 0.05 | 0; let best = 0; for (let i = 0; i < d.length; i += w >> 2) { let s = 0; for (let j = i; j < Math.min(i + w, d.length); j++) s += d[j] ** 2; best = Math.max(best, s / w); } return Math.sqrt(best) * loud(k) * 0.55; }; for (const k of ['step', 'tap', 'stone', 'wood', 'iron', 'grass', 'soil', 'sand', 'gravel', 'splash', 'snow', 'puff']) { const v = power(k); assert.ok(v > 0.012 && v < 0.042, `${k}: ${v.toFixed(3)}`); } });
