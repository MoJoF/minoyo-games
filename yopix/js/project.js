// Открытый документ в редакторе: ядро плюс то, что помнит вкладка (выбранный слой и кадр, вид, выделение).
import { between } from './animation.js';
import { ancestorsOf } from './layer-tree.js';
import { Selection } from './selection.js';
import { TileKit } from './tile-kit.js';

/** Один открытый документ. Все изменения рисунка проходят через run, undo и redo. */
export class Project {
  #bus; #doc;

  /**
   * @param {CoreDocument} doc документ из core.js
   * @param {EventBus} bus шина событий
   * @param {string} id имя в памяти браузера
   */
  constructor(doc, bus, id = '') {
    this.#doc = doc;
    this.#bus = bus;
    this.id = id;
    this.tab = 0;                 // место вкладки
    this.saved = '';              // waiting, saved, failed; пусто, пока сохранять нечего
    this.sync = null;             // связь с сервером: Sync; null у рисунка, который живёт только в браузере
    this.handle = null;           // файл на диске, куда его уже сохраняли
    this.view = null;
    this.playTag = null;          // какой тег проигрывать; null значит всю анимацию
    this.anchor = null;           // откуда тянется отрезок, выбранный в таймлайне: { layer, frame }
    this.folded = new Set();      // свёрнутые группы
    this.selection = new Selection(this, bus);
    this.tiles = new TileKit(this, bus);
    this.slice = null;            // выбранная именованная область
    this.draft = null;            // её рамка, пока область тянут: { id?, x, y, width, height }
    this.refresh();
    this.layer = this.info.layers.at(-1)?.id ?? null;
    this.frame = this.info.frames[0].id;
  }

  /** Холст: прямоугольник от нуля. */
  get canvas() {
    return { x: 0, y: 0, width: this.info.width, height: this.info.height };
  }

  /** Перечитывает описание и следит, чтобы выбранный слой и кадр существовали. */
  refresh() {
    const before = this.info;
    this.info = this.#doc.info();
    const keep = (list, old, id) => (list.some((item) => item.id === id) || !old ? id : list[Math.min(old.findIndex((item) => item.id === id), list.length - 1)]?.id ?? null);
    this.layer = keep(this.info.layers, before?.layers, this.layer) ?? this.info.layers.at(-1)?.id ?? null;
    this.frame = keep(this.info.frames, before?.frames, this.frame);
    this.slice = keep(this.info.slices, before?.slices, this.slice);
    const alive = (list, id) => list.some((item) => item.id === id);
    if (this.anchor && !(alive(this.info.frames, this.anchor.frame) && alive(this.info.layers, this.anchor.layer))) this.anchor = null;
    if (before && (before.width !== this.info.width || before.height !== this.info.height)) this.selection.set(null);
  }

  /** Выполняет пакет команд. Возвращает итог ядра; null, если ядро отказало: человек увидит почему. */
  run(commands) {
    this.selection.commit();
    return this.#change(() => this.#doc.apply(commands), { commands });
  }

  /** То же, но рисует только внутри выделения. */
  draw(commands) {
    this.selection.commit();
    return this.run([...this.selection.prefix, ...commands]);
  }

  /** Пока пиксели подняты, отмена возвращает их на место. */
  undo() {
    if (this.selection.cancel()) return;
    if (this.info.undo) this.#change(() => this.#doc.undo(), 'undo'); else this.sync?.ask('undo');
  }

  redo() {
    this.selection.commit();
    if (this.info.redo) this.#change(() => this.#doc.redo(), 'redo'); else this.sync?.ask('redo');
  }

  /** Есть ли что отменить и что вернуть. Сервер помнит и то, что было до открытия рисунка. */
  get can() {
    const far = this.sync?.state === 'synced' ? this.sync.can : { undo: 0, redo: 0 };
    return { undo: this.info.undo > 0 || far.undo > 0, redo: this.info.redo > 0 || far.redo > 0 };
  }

  /**
   * Повторяет шаг, уже сделанный на сервере. Поднятые пиксели остаются поднятыми.
   * @param {{commands: object[]} | 'undo' | 'redo'} step
   * @returns {object | null} итог ядра; null, если шаг не повторяется
   */
  absorb(step) {
    if (!step.commands && !this.info[step]) return null;
    return this.#change(() => (step.commands ? this.#doc.apply(step.commands) : this.#doc[step]()), null);
  }

  /** Подменяет документ целиком. История отмены начинается заново. */
  replace(doc) {
    this.#doc.close();
    this.#doc = doc;
    this.refresh();
    this.#changed({ revision: this.info.revision, structure: true, areas: [], created: [] });
  }

  /** Как выглядел бы текущий кадр после команд; null, если так же или команды не выполнятся. region собирает часть кадра, даже если пиксели те же. */
  preview(commands, region = null) {
    // Причину отказа человек увидит, когда закончит движение и команда откажет по-настоящему.
    return this.#ask(() => this.#doc.preview(this.frame, commands, region), false);
  }

  /** Как выглядел бы кадр, если рисовать внутри выделения. */
  previewDraw(commands) {
    return this.preview([...this.selection.prefix, ...commands]);
  }

  /** Выполнятся ли команды. Если нет, говорит человеку почему. */
  check(commands) {
    return this.#ask(() => { this.#doc.selection(commands); return true; }, true) ?? false;
  }

  /** Что окажется выделено после команд. */
  peekSelection(commands) {
    return this.#ask(() => this.#doc.selection(commands), false);
  }

  /** Выделенные пиксели слоя; без слоя со всей картинки. null, если пусто. */
  copy(layer = null) {
    this.selection.commit();
    return this.#doc.copy(this.frame, this.selection.prefix, layer);
  }

  /** Клетки выбранного слоя-карты. */
  readMap() {
    return this.#doc.map(this.layer, this.frame);
  }

  /** Картинки тайлов набора столбиком; null, если набор пуст. */
  tilePictures(tileset) {
    return this.#doc.tiles(tileset);
  }

  /** Одинаковые тайлы и швы. */
  checkTiles(tileset) {
    return this.#doc.checkTiles(tileset);
  }

  /** Файл .yopix. */
  save() {
    return this.#doc.save();
  }

  /** Готовый файл: { name, mime, bytes }. Бросает CoreError. */
  export(what) {
    return this.#doc.export(what);
  }

  compose(frame, rect) {
    return this.#doc.compose(frame, rect);
  }

  /** Цвет готовой картинки в пикселе: [r, g, b, a]; null за холстом. */
  colorAt([x, y]) {
    if (x < 0 || y < 0 || x >= this.info.width || y >= this.info.height) return null;
    return [...this.#doc.compose(this.frame, { x, y, width: 1, height: 1 })];
  }

  /** Выбранный в таймлайне отрезок: слои снизу вверх и кадры по порядку. Обычно это один слой и один кадр. */
  get cells() {
    const { layers, frames } = this.info, from = this.anchor ?? this, ids = (list) => list.map((item) => item.id);
    return { layers: this.layer === null ? [] : between(ids(layers), from.layer, this.layer), frames: between(ids(frames), from.frame, this.frame) };
  }

  /** Выбирает слой и кадр. extend растягивает отрезок от прежнего места. */
  select({ layer = this.layer, frame = this.frame, extend = false }) {
    const anchor = extend ? this.anchor ?? { layer: this.layer, frame: this.frame } : null;
    if (layer === this.layer && frame === this.frame && !anchor && !this.anchor) return;
    this.selection.commit();
    this.anchor = anchor;
    Object.assign(this, { layer, frame });
    this.#bus.emit('project:cursor', { project: this });
  }

  /** Сворачивает или раскрывает группу. Выбранный слой не прячется: вместо него выбирается сама группа. */
  fold(group) {
    if (!this.folded.delete(group)) this.folded.add(group);
    const layer = this.info.layers.find((one) => one.id === this.layer), hiding = layer && ancestorsOf(this.info.layers, layer).findLast((one) => this.folded.has(one.id));
    if (hiding) this.select({ layer: hiding.id });
    this.#bus.emit('project:folded', { project: this });
  }

  close() {
    this.#doc.close();
  }

  #ask(work, loud) {
    try {
      return work();
    } catch (error) {
      if (error.name !== 'CoreError') throw error;
      if (loud) this.#bus.emit('toast:show', { text: error.message, code: error.code, bad: true });
      return null;
    }
  }

  /** step: что сказать серверу; null, если шаг оттуда и пришёл. */
  #change(work, step) {
    const outcome = this.#ask(work, !!step);
    if (outcome && outcome.revision !== this.info.revision) {
      this.refresh();
      if (step) this.sync?.add(step, outcome);
      this.#changed(outcome);
    }
    return outcome;
  }

  #changed(outcome) {
    this.#bus.emit('project:changed', { project: this, outcome });
    if (this.selection.floating) this.#bus.emit('selection:changed');    // под поднятыми пикселями теперь другая картинка
  }
}
