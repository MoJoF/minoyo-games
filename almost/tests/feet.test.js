// Шаги: у каждой поверхности, по которой ходят, есть звук, и у разных поверхностей он разный.
import test from 'node:test';
import assert from 'node:assert/strict';
import { footstep } from '../js/feet.js';
import { STOCK } from '../js/synth.js';
import { LAYER as L } from '../js/textures.js';
import { LEVELS } from '../js/levels/index.js';
import { field } from '../js/map.js';

test('разные поверхности звучат по-разному', () => { const K = [L.floorA, L.tile, L.concrete, L.boards, L.metal, L.turf, L.soil, L.sand, L.gravel, L.water].map((l) => footstep(l)); assert.equal(new Set(K).size, K.length); assert.equal(footstep(L.floorA, 0, 1), 'run'); assert.equal(footstep(L.soil, 1), 'grass', 'в пшенице шуршит'); });
test('звук есть у каждого пола на каждом уровне; мягкий ковёр — только в комнатах', () => {
  const carpet = [L.floorA, L.floorB, L.cloth]; for (const l of LEVELS) { const m = l.build(31), F = field(m, null, ...m.spots.start), floors = new Set(); for (let c = 0; c < F.length; c++) if (F[c] < 65535) floors.add(m.floor[c]); for (const f of floors) for (const run of [0, 1]) { const k = footstep(f, 0, run); assert.ok(STOCK[k], `${l.id}: нет звука для пола ${f}`); if (['step', 'run'].includes(k)) assert.ok(carpet.includes(f), `${l.id}: пол ${f} звучит как ковёр`); } }
});
