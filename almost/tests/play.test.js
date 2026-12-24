// Бот проходит уровни: один и втроём.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/levels/index.js';
import { play } from './bot.js';
LEVELS.forEach((L, lv) => { for (const n of [1, 3]) test(`${L.id}: бот проходит, игроков ${n}`, () => { const R = []; for (let seed = 1; seed <= 10; seed++) { const r = play(lv, seed * 31, n); assert.ok(r.ok, `зерно ${seed * 31}: не прошёл за ${r.min.toFixed(0)} мин`); R.push(r); } const mid = (f) => (R.reduce((a, r) => a + f(r), 0) / R.length).toFixed(1); console.log(`${L.id}, ${n}: в среднем ${mid((r) => r.min)} мин, поймали ${mid((r) => r.got)}, заново ${mid((r) => r.tries)}`); }); });
