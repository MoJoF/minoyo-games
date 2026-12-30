import test from 'node:test';
import assert from 'node:assert/strict';
import { buildModel, multiply, pickLevel, placement, rotation, screenRadius, shadowFit, skyLight, STRIDE } from '../js/render/models.js';

const I = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const at = (x, y, z) => { const m = I(); m.set([x, y, z], 12); return m; };
const near = (a, b, text) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-5, `${text ?? ''}[${i}]: ${v} вместо ${b[i]}`));
const tri = (material = 0) => ({ material, positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), uvs: null, colors: null, indices: new Uint16Array([0, 1, 2]) });
const node = (name, level, parent, matrix, meshes = [tri()]) => ({ name, level, parent, matrix, meshes });
const apply = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);

test('неподвижные узлы одного материала склеены в одну группу, другой материал отдельно', () => {
  const model = buildModel({ nodes: [node('а', 0, -1, at(1, 0, 0)), node('б', 0, -1, at(0, 2, 0), [tri(), tri(1)])] });
  const [first, second] = model.levels[0];
  assert.equal(model.levels[0].length, 2);
  assert.deepEqual([first.vertices.length / STRIDE, first.indices.length, second.indices.length], [6, 6, 3]);
  assert.deepEqual([...first.indices], [0, 1, 2, 3, 4, 5]);
  near([...first.vertices.slice(0, 3)], [1, 0, 0]); near([...first.vertices.slice(3 * STRIDE, 3 * STRIDE + 3)], [0, 2, 0]);
  assert.deepEqual([...first.vertices.slice(8, 12)], [1, 1, 1, 1], 'без цветов вершин цвет белый');
});

test('подвижный узел и его дети идут отдельной группой в осях узла', () => {
  const model = buildModel({ nodes: [node('корпус', 0, -1, at(10, 0, 0)), node('люк', 0, 0, at(0, 5, 0)), node('ручка', 0, 1, at(0, 0, 1))] }, { люк: [0, 2, 0] });
  assert.deepEqual(model.joints.map((j) => [j.name, j.parent, j.axis]), [['люк', -1, [0, 1, 0]]]);
  near([...model.joints[0].base].slice(12, 15), [10, 5, 0]);
  const still = model.levels[0].find((g) => g.joint === -1), moving = model.levels[0].find((g) => g.joint === 0);
  assert.equal(still.indices.length, 3); assert.equal(moving.indices.length, 6);
  near([...moving.vertices.slice(0, 3)], [0, 0, 0]); near([...moving.vertices.slice(3 * STRIDE, 3 * STRIDE + 3)], [0, 0, 1]);
  near(model.center, [(10 + 11) / 2, (0 + 6) / 2, (0 + 1) / 2]);
});

test('зеркальный узел переворачивает обход и нормаль остаётся наружу', () => {
  const mirror = I(); mirror[0] = -1;
  const [g] = buildModel({ nodes: [node('а', 0, -1, mirror)] }).levels[0];
  assert.deepEqual([...g.indices], [0, 2, 1]); near([...g.vertices.slice(3, 6)], [0, 0, 1]);
});

test('уровни: чего нет, берётся с ближайшего подробного; одинаковые уровни делят массивы', () => {
  const only = buildModel({ nodes: [node('а', 0, -1, I())] });
  assert.equal(only.levels[0], only.levels[1]); assert.equal(only.levels[1], only.levels[2]);
  const model = buildModel({ nodes: [node('а', 0, -1, I(), [tri(), tri()]), node('а', 1, -1, I()), node('б', 0, -1, I())] });
  assert.deepEqual(model.levels.map((l) => l[0].indices.length), [9, 6, 6]);
  assert.equal(model.levels[1], model.levels[2]);
});

test('пустые узлы становятся метками в осях модели', () => {
  const model = buildModel({ nodes: [node('тело', 0, -1, at(0, 1, 0)), node('сопло', 0, 0, at(0, 0, 2), [])] });
  assert.deepEqual(model.spots.map((s) => [s.name, s.at]), [['сопло', [0, 1, 2]]]);
});

test('поворот вокруг оси и место объекта', () => {
  near(apply(rotation(new Float32Array(16), [0, 1, 0], Math.PI / 2), [0, 0, 1]), [1, 0, 0]);
  near(apply(placement(new Float32Array(16), undefined, 1, 2, 3), [1, 1, 1]), [2, 3, 4]);
  const basis = { x: [0, 0, -1], y: [0, 1, 0], z: [1, 0, 0] };
  near(apply(placement(new Float32Array(16), basis, 0, 0, 0), [0, 0, 1]), [1, 0, 0]);
  near(apply(placement(new Float32Array(16), [0, 0, -1, 0, 1, 0, 1, 0, 0], 0, 0, 0), [1, 0, 0]), [0, 0, -1]);
  near([...multiply(new Float32Array(16), at(1, 0, 0), at(0, 2, 0))].slice(12, 15), [1, 2, 0]);
});

test('уровень по размеру на экране не мигает у порога', () => {
  assert.deepEqual([500, 100, 10].map((p) => pickLevel(p, -1)), [0, 1, 2]);
  assert.equal(pickLevel(180, 0), 0); assert.equal(pickLevel(150, 0), 1);
  assert.equal(pickLevel(200, 1), 1); assert.equal(pickLevel(230, 1), 0);
  assert.equal(pickLevel(46, 1), 1); assert.equal(pickLevel(40, 1), 2); assert.equal(pickLevel(55, 2), 2); assert.equal(pickLevel(60, 2), 1);
  assert.equal(pickLevel(screenRadius(7, 700, 0.68, 1080), 0), 2);
  assert.ok(Math.abs(screenRadius(1, 10, 0.5, 1000) - 100) < 1e-9);
});

test('карта теней: шар целиком в своей четверти, ближняя к Солнцу сторона с меньшей глубиной', () => {
  const view = new Float32Array(16), sample = new Float32Array(16), c = [3, -40, 7], sun = [0.6, 0.8, 0];
  for (const reversed of [true, false]) {
    shadowFit(view, sample, c, 5, sun, [0.5, 0, 0.5], reversed, 0);
    const toward = apply(sample, c.map((v, k) => v + sun[k] * 5)), away = apply(sample, c.map((v, k) => v - sun[k] * 5));
    assert.ok(toward[2] > 0 && toward[2] < away[2] && away[2] < 1);
    near(apply(sample, c), [0.75, 0.25, 0.5]);
    const drawn = apply(view, c.map((v, k) => v + sun[k] * 5));
    near([reversed ? drawn[2] : drawn[2] * 0.5 + 0.5], [toward[2]], 'глубина рисования равна глубине выборки');
    near([drawn[0], drawn[1]], [0, 0]);
  }
});

test('свет снизу: днём грунт отдаёт свой цвет, ночью ничего, с высоты слабее', () => {
  const out = { sun: null, up: [0, 0, 0], ground: [0, 0, 0] }, look = { low: [0.1, 0.1, 0.1], high: [0.3, 0.2, 0.1] };
  skyLight(look, 1000, [0, 1000, 0], [0, 1, 0], out);
  near(out.up, [0, 1, 0]); near(out.ground, [0.64, 0.48, 0.32]);
  skyLight(look, 1000, [0, 2000, 0], [0, 1, 0], out); near(out.ground, [0.16, 0.12, 0.08]);
  skyLight(look, 1000, [0, 1000, 0], [0, -1, 0], out); near(out.ground, [0, 0, 0]);
});
