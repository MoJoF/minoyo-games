import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/spatial/math.js';
import { cameraProjection, cameraRotation } from '../src/spatial/orientation.js';
import { Arrangement, CARD } from '../src/features/ar/arrangement.js';
import { normalizeData, normalizePlacement } from '../src/data/schema.js';

const near = (a, b, what = '') => { for (const key of Object.keys(b)) assert.ok(Math.abs(a[key] - b[key]) < 1e-5, `${what} ${key}: ${a[key]} вместо ${b[key]}`); };
const at = (x, y, z) => M.vec(x, y, z), still = { x: 0, y: 0, z: 0, w: 1 };
const PROJECTION = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.02, 0];
/** Попадание в поверхность: положение и перпендикуляр. */
const surface = (p, n) => { const y = M.unit(n), x = M.unit(M.cross(y, Math.abs(y.y) > 0.9 ? M.FORWARD : M.UP)), z = M.cross(x, y); return [x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, p.x, p.y, p.z, 1]; };
const camera = (p) => M.matrix({ position: p, rotation: still });

test('повороты и позы: туда и обратно', () => {
  near(M.rotate(M.turn(M.UP, Math.PI / 2), at(1, 0, 0)), at(0, 0, -1));
  const origin = { position: at(1, 2, 3), rotation: M.turn(M.UP, 0.7) }, pose = { position: at(-0.3, 0.1, 0.5), rotation: M.turn(M.unit(at(1, 2, 0)), 1.1) };
  const back = M.toLocal(origin, M.toWorld(origin, pose)); near(back.position, pose.position); near(back.rotation, pose.rotation);
  const m = M.multiply(M.matrix(origin), M.matrix(pose)), world = M.toWorld(origin, pose); near(M.column(m, 3), world.position); near(M.column(m, 0), M.rotate(world.rotation, at(1, 0, 0)));
});

test('луч через экран: центр прямо, края по проекции', () => {
  near(M.screenRay(PROJECTION, camera(at(0, 1, 0)), 0, 0), {}); near(M.screenRay(PROJECTION, camera(at(0, 1, 0)), 0, 0).to, at(0, 0, -1));
  near(M.screenRay(PROJECTION, camera(at(0, 0, 0)), 1, -1).to, M.unit(at(0.5, -1, -1)));
});

test('начало раскладки: ось X смотрит на вторую точку, перепад высоты не наклоняет, близкие точки не годятся', () => {
  const origin = M.originFrom(at(1, 0, 1), at(1, 0.2, 0));
  near(M.rotate(origin.rotation, at(1, 0, 0)), at(0, 0, -1)); near(M.rotate(origin.rotation, M.UP), M.UP);
  assert.equal(M.originFrom(at(0, 0, 0), at(0.05, 3, 0)), null);
});

test('карточка на столе стоит лицом к человеку, на стене висит вровень', () => {
  const table = M.poseOnSurface(surface(at(0, 0.7, -1), M.UP), at(2, 1.5, -1), 0.15), front = M.rotate(table.rotation, M.FORWARD);
  assert.ok(front.x > 0.9 && front.y > 0.1 && Math.abs(front.z) < 1e-6);
  const wall = M.poseOnSurface(surface(at(0, 1.5, -2), at(0, 0, 1)), at(0, 1.5, 0), 0.2); near(M.rotate(wall.rotation, M.FORWARD), at(0, 0, 1)); near(wall.position, at(0, 1.4, -2));
});

test('датчик поворота: куда смотрит камера и где верх экрана', () => {
  const see = (...angles) => { const q = cameraRotation(...angles); return [M.rotate(q, at(0, 0, -1)), M.rotate(q, M.UP)]; }, is = ([a, b], [c, d]) => { near(a, c, 'взгляд'); near(b, d, 'верх'); };
  is(see(0, 0, 0, 0), [at(0, -1, 0), at(0, 0, -1)]);        // лежит на столе — камера смотрит в стол
  is(see(0, 90, 0, 0), [at(0, 0, -1), at(0, 1, 0)]);        // стоит — смотрит вперёд
  is(see(90, 90, 0, 0), [at(-1, 0, 0), at(0, 1, 0)]);       // повернулись влево
  near(see(0, 0, -90, 90)[1], at(0, 1, 0));                 // лёг набок — картинка по-прежнему не завалена
});

test('проекция камеры: видео заполняет экран, пропорции целы', () => {
  const view = { width: 390, height: 844 }, p = cameraProjection(view, { width: 1080, height: 1920 });
  assert.ok(Math.abs(p[0] * view.width - p[5] * view.height) < 1e-3); assert.ok(Math.abs(1 / p[5] - Math.tan((65 * Math.PI) / 360)) < 1e-6);
});

const row = (patch = {}) => normalizePlacement({ id: 'p', noteId: 'n', layoutId: 'l', mode: 'free', position: at(0, 0, 0), rotation: still, createdAt: 1, updatedAt: 1, ...patch });
/** Готовая раскладка с началом в (0, 1, −1), без поворота. */
function ready(rows) { const a = new Arrangement(() => rows); a.mark(at(0, 1, -1)); assert.equal(a.step, 'second'); a.mark(at(1, 1, -1)); assert.equal(a.step, 'ready'); return a; }

test('раскладка возвращается на место, где бы ни начался отсчёт новой сессии', () => {
  const rows = [row({ position: at(0.3, 0.2, 0.1), rotation: M.turn(M.UP, 0.5) })], a = ready(rows), before = a.objects()[0].pose;
  // Новая сессия: весь мир сдвинут и повёрнут
  const shift = { position: at(5, -1, 2), rotation: M.turn(M.UP, 2) }, move = (p) => M.toWorld(shift, { position: p, rotation: still }).position;
  const b = new Arrangement(() => rows); b.mark(move(at(0, 1, -1))); b.mark(move(at(1, 1, -1)));
  const after = M.toLocal(shift, b.objects()[0].pose); near(after.position, before.position); near(after.rotation, before.rotation);
});

test('слишком близкая вторая точка не принимается, первая остаётся', () => { const a = new Arrangement(() => []); a.mark(at(0, 0, 0)); assert.equal(a.mark(at(0.02, 0, 0)), false); assert.equal(a.step, 'second'); });

test('выбор: ближняя карточка, координаты внутри неё', () => {
  const a = ready([row({ id: 'far', position: at(0, 0, -1) }), row({ id: 'near' })]), eye = at(0, 1 + CARD.standard.height / 2, 1);
  const hit = a.pick({ from: eye, to: at(0, 0, -1) }); assert.equal(hit.object.id, 'near'); near(hit, { u: 0.5, v: 0.5 });
  assert.equal(a.pick({ from: eye, to: at(0, 0, 1) }), null);
});

test('перетаскивание по столу сохраняет высоту, черновик живёт до записи', () => {
  const rows = [row({ mode: 'surface', rotation: M.turn(at(1, 0, 0), -0.35) })], a = ready(rows), eye = at(0, 2, 0), ray = (p) => ({ from: eye, to: M.unit(M.sub(p, eye)) });
  a.selectedId = 'p'; a.grab(ray(at(0, 1, -1)), camera(eye)); a.drag(ray(at(0.4, 1, -1.5))); a.release();
  near(a.selected.position, at(0.4, 0, -0.5)); near(rows[0].position, at(0, 0, 0));
  const { draft } = a; rows[0] = draft; a.settle(draft); assert.equal(a.draft, null); near(a.selected.position, at(0.4, 0, -0.5));
});

test('масштаб в пределах, поворот по часовой стрелке при взгляде сверху', () => {
  const a = ready([row()]); a.selectedId = 'p'; a.scaleBy(100); assert.equal(a.selected.scale, 4); a.scaleBy(0.001); assert.equal(a.selected.scale, 0.4);
  a.turnBy(Math.PI / 2); near(M.rotate(a.selected.rotation, M.FORWARD), at(-1, 0, 0));
});

test('размещения в копии: битые не проходят, осиротевшие отбрасываются, старые копии читаются', () => {
  assert.throws(() => normalizePlacement({ id: 'p', noteId: 'n', layoutId: 'l', position: { x: NaN, y: 0, z: 0 } })); near(row({ rotation: { x: 0, y: 0, z: 0, w: 5 } }).rotation, still);
  const base = { notes: [{ id: 'n', type: 'text' }], spaces: [], categories: [] }; assert.deepEqual(normalizeData(base).layouts, []);
  const data = normalizeData({ ...base, layouts: [{ id: 'l', name: 'Стол' }], placements: [row(), row({ id: 'q', noteId: 'нет' })] }); assert.deepEqual(data.placements.map((p) => p.id), ['p']); assert.equal('color' in data.layouts[0], false);
});
