// Открытый документ в редакторе: ядро плюс то, что помнит вкладка (выбранный слой и кадр, вид, выделение).
import { Selection } from './selection.js';

let nextKey = 1;

/** Один открытый документ. Все изменения рисунка проходят через run, undo и redo. */
export class Project {
  #bus; #doc;

  /**
   * @param {CoreDocument} doc документ из core.js
   * @param {EventBus} bus шина событий
   */
  constructor(doc, bus) {
    this.#doc = doc;
    this.#bus = bus;
    this.key = nextKey++;
    this.view = null;
    this.selection = new Selection(this, bus);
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
    if (before && (before.width !== this.info.width || before.height !== this.info.height)) this.selection.set(null);
  }

  /** Выполняет пакет команд. Возвращает итог ядра; null, если ядро отказало: человек увидит почему. */
  run(commands) {
    this.selection.commit();
    return this.#change(() => this.#doc.apply(commands));
  }

  /** То же, но рисует только внутри выделения. */
  draw(commands) {
    this.selection.commit();
    return this.run([...this.selection.prefix, ...commands]);
  }

  /** Пока пиксели подняты, отмена возвращает их на место. */
  undo() {
    return this.selection.cancel() || !this.info.undo ? null : this.#change(() => this.#doc.undo());
  }

  redo() {
    this.selection.commit();
    return this.info.redo ? this.#change(() => this.#doc.redo()) : null;
  }

  /** Как выглядел бы текущий кадр после команд; null, если так же или команды не выполнятся. */
  preview(commands) {
    // Причину отказа человек увидит, когда закончит движение и команда откажет по-настоящему.
    return this.#ask(() => this.#doc.preview(this.frame, commands), false);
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

  compose(frame, rect) {
    return this.#doc.compose(frame, rect);
  }

  /** Цвет готовой картинки в пикселе: [r, g, b, a]; null за холстом. */
  colorAt([x, y]) {
    if (x < 0 || y < 0 || x >= this.info.width || y >= this.info.height) return null;
    return [...this.#doc.compose(this.frame, { x, y, width: 1, height: 1 })];
  }

  /** Выбирает слой и кадр. */
  select({ layer = this.layer, frame = this.frame }) {
    if (layer === this.layer && frame === this.frame) return;
    this.selection.commit();
    Object.assign(this, { layer, frame });
    this.#bus.emit('project:cursor', { project: this });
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

  #change(work) {
    const outcome = this.#ask(work, true);
    if (outcome && outcome.revision !== this.info.revision) {
      this.refresh();
      this.#bus.emit('project:changed', { project: this, outcome });
    }
    return outcome;
  }
}
