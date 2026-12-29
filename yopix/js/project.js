// Открытый документ в редакторе: ядро плюс то, что помнит вкладка (выбранный слой и кадр, вид).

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
  }

  /** Выполняет пакет команд. Возвращает итог ядра; null, если ядро отказало: человек увидит почему. */
  run(commands) {
    return this.#change(() => this.#doc.apply(commands));
  }

  undo() {
    return this.info.undo ? this.#change(() => this.#doc.undo()) : null;
  }

  redo() {
    return this.info.redo ? this.#change(() => this.#doc.redo()) : null;
  }

  /** Как выглядел бы текущий кадр после команд; null, если так же или команды не выполнятся. */
  preview(commands) {
    try {
      return this.#doc.preview(this.frame, commands);
    } catch (error) {
      if (error.name !== 'CoreError') throw error;
      return null;   // причину человек увидит, когда закончит движение и команда откажет по-настоящему
    }
  }

  compose(frame, rect) {
    return this.#doc.compose(frame, rect);
  }

  /** Выбирает слой и кадр. */
  select({ layer = this.layer, frame = this.frame }) {
    if (layer === this.layer && frame === this.frame) return;
    Object.assign(this, { layer, frame });
    this.#bus.emit('project:cursor', { project: this });
  }

  close() {
    this.#doc.close();
  }

  #change(work) {
    let outcome;
    try {
      outcome = work();
    } catch (error) {
      if (error.name !== 'CoreError') throw error;
      this.#bus.emit('toast:show', { text: error.message, code: error.code, bad: true });
      return null;
    }
    if (outcome.revision !== this.info.revision) {
      this.refresh();
      this.#bus.emit('project:changed', { project: this, outcome });
    }
    return outcome;
  }
}
