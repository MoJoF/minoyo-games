// Раскладка во время AR-сессии: отметка двух точек, выбор, перемещение, поворот, масштаб.
// Не знает ни про экран, ни про WebXR, ни про содержимое заметок.

import { SCALE } from '../../data/schema.js';
import { dot, FORWARD, meetCard, meetPlane, mulQuat, originFrom, poseInFront, poseOnSurface, rotate, sub, toLocal, toWorld, turn, UP, add } from '../../spatial/math.js';

/** Размеры карточек в метрах. */
export const CARD = { compact: { width: 0.17, height: 0.07 }, standard: { width: 0.2, height: 0.15 }, expanded: { width: 0.24, height: 0.3 } };
const AIR = 0.7;   // как далеко перед камерой ставить заметку, если поверхности нет

const clampScale = (scale) => Math.min(SCALE.max, Math.max(SCALE.min, scale));
const isStanding = (pose) => rotate(pose.rotation, FORWARD).y > 0.1;   // откинута назад — значит, стоит на столе, а не висит

export class Arrangement {
  #placements; #draft = null; #grab = null;
  origin = null; first = null; selectedId = null;

  /** @param {() => object[]} placements нынешние размещения этой раскладки */
  constructor(placements) { this.#placements = placements; }

  /** @returns {'first'|'second'|'ready'} что сейчас нужно от человека */
  get step() { return this.origin ? 'ready' : this.first ? 'second' : 'first'; }

  /**
   * Отмечает очередную точку.
   * @returns {boolean} false — вторая точка слишком близко к первой
   */
  mark(point) {
    if (!this.first) { this.first = point; return true; }
    this.origin = originFrom(this.first, point);
    return this.origin !== null;
  }

  /** Забывает место: точки надо отметить заново. Сами размещения не меняются. */
  forget() { this.origin = null; this.first = null; this.selectedId = null; this.#draft = null; this.#grab = null; }

  #rows() { return this.#placements().map((row) => (row.id === this.#draft?.id ? this.#draft : row)); }
  get selected() { return this.#rows().find((row) => row.id === this.selectedId) ?? null; }

  /** Карточки с положением в мире. */
  objects() {
    if (!this.origin) return [];
    return this.#rows().map((row) => {
      const pose = toWorld(this.origin, row), { width, height } = CARD[row.size];
      return { ...row, pose, width: width * row.scale, height: height * row.scale, standing: row.mode === 'surface' && isStanding(pose), selected: row.id === this.selectedId };
    });
  }

  /** Ближайшая карточка под лучом. */
  pick(ray) {
    let best = null;
    for (const object of this.objects()) { const hit = meetCard(ray, object.pose, object.width, object.height); if (hit && (!best || hit.distance < best.distance)) best = { ...hit, object }; }
    return best;
  }

  /** Где встанет новая карточка: на поверхности или в воздухе. Поза — относительно начала раскладки. */
  spot({ hit, camera }, size, scale = 1) {
    const height = CARD[size].height * scale, eye = { x: camera[12], y: camera[13], z: camera[14] };
    return { mode: hit ? 'surface' : 'free', ...toLocal(this.origin, hit ? poseOnSurface(hit, eye, height) : poseInFront(camera, AIR, height)) };
  }

  // Жесты меняют черновик; commit отдаёт его на запись

  #edit(change) { const row = this.selected; if (row) this.#draft = { ...row, ...change(row) }; }

  /** Берёт карточку пальцем. */
  grab(ray, camera) {
    const object = this.objects().find((row) => row.selected); if (!object) return;
    const front = rotate(object.pose.rotation, FORWARD);
    // По столу двигаем вдоль стола, по стене вдоль стены, в воздухе — в плоскости экрана
    const normal = object.standing ? UP : object.mode === 'surface' ? front : { x: camera[8], y: camera[9], z: camera[10] };
    const at = meetPlane(ray, object.pose.position, normal);
    this.#grab = at && { normal, point: object.pose.position, offset: sub(object.pose.position, at) };
  }

  drag(ray) {
    if (!this.#grab) return;
    const at = meetPlane(ray, this.#grab.point, this.#grab.normal); if (!at || Math.sqrt(dot(sub(at, ray.from), sub(at, ray.from))) > 8) return;   // у горизонта точка убегает
    this.#edit((row) => ({ position: toLocal(this.origin, { position: add(at, this.#grab.offset), rotation: row.rotation }).position }));
  }

  scaleBy(factor) { this.#edit((row) => ({ scale: clampScale(row.scale * factor) })); }

  /** Поворачивает по часовой стрелке для смотрящего: на столе — если глядеть сверху, на стене — на саму стену. */
  turnBy(angle) {
    const object = this.objects().find((row) => row.selected); if (!object) return;
    const axis = object.standing || object.mode === 'free' ? UP : rotate(object.pose.rotation, FORWARD);
    const rotation = mulQuat(turn(axis, -angle), object.pose.rotation);
    this.#edit(() => ({ rotation: toLocal(this.origin, { position: object.pose.position, rotation }).rotation }));
  }

  setSize(size) { this.#edit(() => ({ size })); }
  moveTo(frame) { this.#edit((row) => this.spot(frame, row.size, row.scale)); }

  /** @returns {object|null} изменённое размещение */
  get draft() { return this.#draft; }
  /** Вызывается после записи: дальше верим базе. Более новый черновик не трогаем. */
  settle(saved) { if (this.#draft === saved) this.#draft = null; }
  release() { this.#grab = null; }
}
