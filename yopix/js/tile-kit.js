// Тайлы открытого рисунка: какой набор показан, какой узор выбран, что стоит на карте.
import { gridOf, tileOf, turnRows } from './tiles.js';

export class TileKit {
  #project; #bus; #set = null; #pattern = null; #map = null;

  constructor(project, bus) {
    this.#project = project;
    this.#bus = bus;
  }

  /** Выбранный слой, если это карта. */
  get layer() {
    return this.#project.info.layers.find((layer) => layer.id === this.#project.layer && layer.kind === 'tilemap') ?? null;
  }

  /** Набор на панели: у карты её собственный, иначе выбранный человеком. null, если наборов нет. */
  get set() {
    const { tilesets } = this.#project.info, find = (id) => tilesets.find((set) => set.id === id);
    return find(this.layer?.tileset) ?? find(this.#set) ?? tilesets.at(-1) ?? null;
  }

  choose(set) {
    this.#set = set;
    this.#bus.emit('tiles:changed');
  }

  /** Клетки выбранной карты в текущем кадре; null, если выбран обычный слой. */
  get map() {
    const { layer, frame, info } = this.#project;
    if (!this.layer) return null;
    if (this.#map?.layer !== layer || this.#map.frame !== frame || this.#map.revision !== info.revision) this.#map = { layer, frame, revision: info.revision, value: this.#project.readMap() };
    return this.#map.value;
  }

  /** Сетка выбранной карты; null, если выбран обычный слой. */
  get grid() {
    return this.map && gridOf(this.map, this.set);
  }

  /** Чем рисуют: строки клеток. Узор из удалённых тайлов забывается. */
  get pattern() {
    const { set } = this;
    if (!set) return [[0]];
    if (this.#pattern?.set !== set.id || !this.#pattern.rows.flat().every((cell) => !tileOf(cell) || set.tiles.includes(tileOf(cell)))) this.#pattern = { set: set.id, rows: [[set.tiles[0] ?? 0]] };
    return this.#pattern.rows;
  }

  set pattern(rows) {
    this.#pattern = { set: this.set.id, rows };
    this.#bus.emit('tiles:changed');
  }

  /** Выбранный тайл, когда узор из одной непустой клетки; иначе null. */
  get tile() {
    const { pattern } = this;
    return (pattern.length === 1 && pattern[0].length === 1 && tileOf(pattern[0][0])) || null;
  }

  /** Поворачивает узор. Набок ложатся только квадратные тайлы. */
  turn(how) {
    this.pattern = turnRows(this.pattern, how);
  }
}
