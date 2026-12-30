// Чистые функции правил: обычные и крайние значения.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateDamage, chooseTarget, highBonus, siegeDamage } from '../js/sim/battle.js';
import { changeStock, deal, eat, foodLasts, foodTotal, lacks, room, shareJobs } from '../js/sim/economy.js';
import { computeField, nextCell, openField } from '../js/sim/field.js';
import { assignPlaces, formationSlots, squadOffsets, turnSlot } from '../js/sim/formation.js';
import { footprint, isLineOpen, labelAreas, nearestOpen, rectDistance } from '../js/sim/grid.js';
import { growthPace, moodTarget, workPace } from '../js/sim/mood.js';
import { lineCells } from '../js/sim/placement.js';
import { nextRandom } from '../js/sim/random.js';
import { inSupply, linkedByRoad, tire } from '../js/sim/supply.js';
import { BACK, GROUND, LAND, buildTerrain, isCliff } from '../js/sim/terrain.js';
import { light } from '../js/sim/vision.js';
import { MAPS } from '../js/data/maps.js';
import { roadTile } from '../js/view/ground.js';
import { SHORE, shoreTile, smooth } from '../js/view/shore.js';
import { toScreen, toWorld } from '../js/view/iso.js';
import { BUILDINGS, FORMS, LOT, RULES } from '../js/data/rules.js';

/** Маленькая карта из строк: # занято, B чужое здание. */
const grid = (rows) => { const n = rows.length, g = { n, block: new Uint8Array(n * n), owner: new Uint8Array(n * n), at: new Int32Array(n * n), road: new Uint8Array(n * n), ground: new Uint8Array(n * n), land: new Uint8Array(n * n), hard: new Uint8Array(n * n), gate: new Uint8Array(n * n), version: 1 }; rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') g.block[y * n + x] = 1; if (c === 'B') { g.block[y * n + x] = 3; g.owner[y * n + x] = 2; g.at[y * n + x] = 9; } })); return g; };

test('урон не меньше единицы', () => { assert.equal(calculateDamage(9, 2), 7); assert.equal(calculateDamage(1, 50), 1); });
test('цель: ближний враг, жители позже, за поводок не гонимся', () => {
  const me = { x: 0, y: 0, side: 0 }, foe = (x, kind = 'spearman', side = 1) => ({ x, y: 0, side, kind, hp: 5 });
  assert.equal(chooseTarget(me, [foe(5), foe(2, 'villager')], 8, [0, 0], 8).x, 5); assert.equal(chooseTarget(me, [foe(7)], 8, [-20, 0], 8), null); assert.equal(chooseTarget(me, [], 8, [0, 0], 8), null);
});
test('камень держит обычное оружие, но не таран; высота прибавляет дальность, но не без конца', () => { assert.ok(siegeDamage(10, false, true) < 5); assert.equal(siegeDamage(10, true, true), 10); assert.equal(siegeDamage(10, false, false), 10); assert.deepEqual([-5, 0, RULES.highStep, 99].map(highBonus), [0, 0, 1, RULES.highMost]); });
test('едят то, чего больше, и не больше, чем есть', () => { const stock = { veg: 5, bread: 2, meat: 0, fish: 0, wood: 9 }, r = eat(stock, 4); assert.equal(foodTotal(r.stock), 3); assert.equal(r.eaten, 4); assert.equal(r.stock.wood, 9); assert.equal(eat(stock, 99).eaten, 7); assert.equal(eat({}, 3).eaten, 0); });
test('рынок: дороже купить, чем продать, на полный склад не купить', () => { const caps = { goods: 100, food: 100 }, s = { wood: 100, coins: 50, iron: 0 }; assert.equal(deal(s, 'wood', 'buy', caps).why, 'full'); assert.equal(deal(s, 'iron', 'sell', caps).why, 'iron'); assert.equal(deal({ ...s, coins: 1 }, 'iron', 'buy', caps).why, 'coins'); assert.equal(deal(s, 'coins', 'buy', caps).why, 'unknown'); const sold = deal(s, 'wood', 'sell', caps).stock; assert.equal(sold.wood, 100 - LOT); assert.ok(deal(sold, 'wood', 'buy', caps).stock.coins < s.coins); assert.equal(room('coins', s, caps), Infinity); });
test('устроенность держится от 0 до 100 и меняет жизнь поселения', () => { assert.equal(moodTarget([{ value: -999 }]), 0); assert.equal(moodTarget([{ value: 999 }]), 100); assert.equal(growthPace(0), Infinity); assert.ok(growthPace(100) < growthPace(50)); assert.ok(workPace(90, false) > workPace(90, true)); });
test('снабжение: полевой склад кормит только с дорогой, без еды падает стойкость', () => {
  const g = grid(Array(12).fill('.'.repeat(12))), keep = { id: 1, kind: 'store', x: 0, y: 0 }, depot = { id: 2, kind: 'depot', x: 7, y: 0 }; assert.equal(linkedByRoad(g, [keep], [depot]).size, 0); for (let x = 2; x < 7; x++) g.road[x] = 1; assert.ok(linkedByRoad(g, [keep], [depot]).has(2)); g.road[4] = 0; assert.equal(linkedByRoad(g, [keep], [depot]).size, 0);
  assert.deepEqual(tire({ food: 0, grit: 0 }, false), { food: 0, grit: 0 }); assert.equal(tire({ food: 5, grit: 80 }, false).grit, 80); assert.ok(tire({ food: 0, grit: 80 }, false).grit < 80); assert.ok(tire({ food: 0, grit: 80 }, true).grit > 80); assert.ok(inSupply([{ x: 0, y: 0, r: 3 }], 3, 0) && !inSupply([], 0, 0));
});
test('обзор не вылезает за край карты', () => { const now = new Uint8Array(100); light(now, 10, 0.5, 0.5, 3); assert.equal(now[0], 1); assert.equal(now[9], 0); light(now, 10, 9.9, 9.9, 99); assert.ok(now.every(Boolean)); });
test('рельеф карт: по проходимым клеткам нет обрывов, вода внизу, за холмами ничего не спрятано, у штабов ровно', () => {
  for (const [name, map] of Object.entries(MAPS)) {
    const { size: n, ground, high, land } = buildTerrain(map); assert.ok(high.some((h) => h > 3), name);
    for (let c = 0; c < n * n; c++) {
      const x = c % n; if (ground[c] === GROUND.water) assert.equal(high[c], 0, `${name}: вода на склоне ${x} ${(c - x) / n}`); assert.equal(ground[c] === GROUND.cliff, isCliff(high, n, c) && ground[c] !== GROUND.water && ground[c] !== GROUND.shallow, name);
      for (const t of [x < n - 1 ? c + 1 : c, c < n * n - n ? c + n : c]) { assert.ok(high[t] - high[c] <= BACK, name); if (ground[c] !== GROUND.cliff && ground[t] !== GROUND.cliff) assert.ok(Math.abs(high[t] - high[c]) <= 1, `${name}: обрыв без кромки ${x} ${(c - x) / n}`); }
    }
    for (const p of map.starts) { let soil = 0; for (let y = p.y - 7; y < p.y + 11; y++) for (let x = p.x - 7; x < p.x + 11; x++) if (land[y * n + x] !== LAND.sand && !high[y * n + x]) soil++; assert.ok(soil > 60, `${name}: негде сажать`); for (const c of footprint(p.x - 2, p.y - 2, BUILDINGS.keep.size + 4, n)) assert.equal(high[c], 0, name); }
  }
});
test('ленивое поле даёт те же числа, что полное', () => { const g = grid(['.....', '.###.', '...#.', '.###.', '.....']), full = computeField(g, [12]); for (let c = 0; c < 25; c++) assert.equal(openField(g, [12]).reach(c), full[c]); });
test('запасы не уходят в минус', () => { assert.equal(lacks({ wood: 5 }, { wood: 6 }), 'wood'); assert.equal(lacks({ wood: 6 }, { wood: 6 }), null); assert.equal(lacks({}, { coins: 1 }), 'coins'); assert.deepEqual(changeStock({ wood: 5, food: 1 }, { wood: 9 }, -1), { wood: 0, food: 1 }); assert.equal(foodLasts(10, 0), Infinity); assert.equal(foodLasts(10, 10), 15); });
test('рабочие места делятся поровну и не больше нужного', () => { const need = shareJobs([{ id: 1, jobs: 3 }, { id: 2, jobs: 2 }], 3); assert.deepEqual([need.get(1), need.get(2)], [2, 1]); assert.deepEqual([...shareJobs([{ id: 1, jobs: 3 }, { id: 2, jobs: 2, duty: 2 }, { id: 3, jobs: 2, duty: 0 }], 4).values()], [2, 2, 0]); assert.deepEqual([...shareJobs([{ id: 1, jobs: 1 }], 9).values()], [1]); assert.equal(shareJobs([], 5).size, 0); });
test('путь огибает стену и не срезает углы, штурм идёт насквозь', () => {
  const g = grid(['.....', '.###.', '...#.', '.###.', '.....']), field = computeField(g, [2 * 5 + 2]); let c = 2 * 5 + 4, steps = 0; while (c !== 12 && steps++ < 30) { const t = nextCell(g, field, c); assert.ok(t >= 0 && !g.block[t]); c = t; } assert.equal(c, 12); assert.ok(steps > 6);
  const wall = grid(['..B..', '..B..', '..B..', '..B..', '..B..']), far = 2 * 5 + 4; assert.equal(computeField(wall, [10])[far], Infinity); assert.ok(computeField(wall, [10], 0)[far] < Infinity); assert.equal(computeField(wall, [10], 1)[far], Infinity, 'свою стену не ломают');
});
test('куски карты и ближайшая свободная клетка', () => { const g = grid(['..#..', '..#..', '..#..', '..#..', '..#..']), l = labelAreas(g); assert.notEqual(l[0], l[4]); assert.equal(nearestOpen(g, 4.5, 2.5, l, l[0]) % 5, 1); assert.equal(nearestOpen(grid(['##', '##']), 0, 0), -1); assert.ok(!isLineOpen(g, 0.5, 0.5, 4.5, 0.5)); assert.ok(isLineOpen(g, 0.5, 0.5, 0.5, 4.5)); });
test('основание здания и расстояние до него', () => { assert.deepEqual(footprint(1, 1, 2, 4), [5, 6, 9, 10]); assert.equal(footprint(3, 3, 2, 4).length, 1); assert.equal(rectDistance(1, 1, 0, 0, 2), 0); assert.equal(rectDistance(5, 1, 0, 0, 2), 3); });
test('строй: мест столько же, сколько бойцов, никто не стоит на чужом', () => { for (const form of FORMS) for (const n of [0, 1, 5, 6, 12]) { const s = formationSlots(form, n); assert.equal(s.length, n); assert.equal(new Set(s.map(String)).size, n); } const [x, y] = turnSlot([0, 1], 1, 0); assert.deepEqual([x, y], [1, 0]); const [a, b] = squadOffsets([6, 6], 'line'); assert.ok(a < 0 && b > 0 && b - a > 2); assert.deepEqual([...assignPlaces([{ x: 0, y: 0 }, { x: 5, y: 0 }], [[5, 1], [0, 1]])], [1, 0]); });
test('линия частокола сплошная', () => { const c = lineCells([0, 0], [5, 3]); assert.equal(c.length, 9); for (let i = 1; i < c.length; i++) assert.equal(Math.abs(c[i][0] - c[i - 1][0]) + Math.abs(c[i][1] - c[i - 1][1]), 1); assert.deepEqual(lineCells([2, 2], [2, 2]), [[2, 2]]); assert.equal(lineCells([0, 0], [900, 0]).length, 48); });
test('случайность повторяется', () => { const [a, s] = nextRandom(5); assert.deepEqual(nextRandom(5), [a, s]); assert.ok(a >= 0 && a < 1); assert.notEqual(nextRandom(s)[0], a); });
test('экран и карта переводятся туда и обратно', () => { for (const p of [[0, 0], [3.5, 10.25], [63, 1]]) assert.deepEqual(toWorld(...toScreen(...p)), p); });
test('колеи дороги идут вдоль дороги, на перекрёстке их нет', () => { assert.equal(roadTile(true, false), 16); assert.equal(roadTile(false, true), 17); assert.equal(roadTile(true, true), 18); assert.equal(roadTile(false, false), 18); });
test('берег: посреди воды вода, посреди травы трава, у брода обрыва нет', () => {
  const river = (x) => (x >= 5 ? 1 : 0), none = () => 0; assert.equal(smooth(river, 4.5, 0.5), 0); assert.equal(smooth(river, 5, 0.5), 0.5); assert.equal(smooth(river, 5.5, 3), 1);
  assert.ok(shoreTile(river, river, 9, 3).every((k) => k === SHORE.deep)); assert.ok(shoreTile(river, river, 1, 3).every((k) => k === SHORE.dry)); const edge = shoreTile(river, river, 5, 3), ford = shoreTile(river, none, 5, 3); assert.ok(edge.includes(SHORE.bank + 1)); assert.ok(!ford.includes(SHORE.bank + 1) && ford.includes(SHORE.shallow));
});
