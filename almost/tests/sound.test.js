// Звук: ничего не режет слух — без перегруза, щелчков и внезапных громких начал.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOPS, RATE, SLOW, sound, STOCK, WALTZ } from '../js/synth.js';
for (const name in STOCK) test(`звук ${name}`, () => { for (let i = 0; i < STOCK[name]; i++) {
  const d = sound(name, i), rate = name === 'tune' ? SLOW : RATE; let peak = 0, jump = 0; for (let k = 0; k < d.length; k++) { assert.ok(Number.isFinite(d[k])); peak = Math.max(peak, Math.abs(d[k])); if (k) jump = Math.max(jump, Math.abs(d[k] - d[k - 1])); }
  assert.ok(peak > 0.1 && peak <= 0.85, `${name}${i}: предел ${peak.toFixed(2)}`); assert.ok(jump < 0.5, `${name}${i}: щелчок ${jump.toFixed(2)}`);
  if (LOOPS.includes(name)) assert.ok(Math.abs(d[0] - d[d.length - 1]) < 0.12, `${name}: шов ${Math.abs(d[0] - d[d.length - 1]).toFixed(3)}`); else { assert.ok(Math.abs(d[0]) < 0.02 && Math.abs(d[d.length - 1]) < 0.02, `${name}${i}: края`); let head = 0; for (let k = 0; k < 0.001 * rate; k++) head = Math.max(head, Math.abs(d[k])); assert.ok(head < peak * 0.5, `${name}${i}: слишком резкое начало`); }
} });
test('поимка нарастает плавно', () => { const d = sound('drag'), at = (a, b) => { let s = 0; for (let k = a * RATE | 0; k < b * RATE; k++) s += d[k] ** 2; return Math.sqrt(s / ((b - a) * RATE)); }; assert.ok(at(0, 0.1) < at(0.6, 1) * 0.35); });
test('вальс: в каждом такте три доли', () => { for (const [c, ...m] of WALTZ) assert.equal(m.reduce((a, q) => a + q[1], 0), 3, c); });
