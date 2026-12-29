// Выделение и поднятые пиксели. Ядро выделения не хранит: редактор сам передаёт его в начале каждого пакета.
import { STILL, boundsOf, inRuns } from './shapes.js';

/**
 * Выделение одного проекта.
 *
 * Поднятые пиксели (floating) это ещё не выполненный пакет: их двигают и крутят, а в документ они попадают одним
 * шагом, когда их отпускают. До этого на экране только просмотр.
 */
export class Selection {
  #project; #bus; #runs = null; #floating = null; #shown = null;

  constructor(project, bus) {
    this.#project = project;
    this.#bus = bus;
  }

  /** Отрезки [x, y, длина] того, что выделено сейчас, вместе с поднятым; null, если выделения нет. */
  get runs() {
    if (!this.#floating) return this.#runs;
    this.#shown ??= this.#project.peekSelection(this.#pending());
    return this.#shown;
  }

  /** Поднятые пиксели: { rect, place } или null. rect это их место в документе, place что с ними сделали. */
  get floating() {
    return this.#floating;
  }

  get bounds() {
    return boundsOf(this.runs);
  }

  /** Что можно тянуть за ручки: где пиксели лежат в документе и что с ними уже сделали. null, если ничего не выделено и не поднято. */
  get frame() {
    if (this.#floating) return this.#floating;
    return this.#runs && { rect: this.bounds, place: STILL };
  }

  contains(cell) {
    return !!this.runs && inRuns(this.runs, cell);
  }

  /** Команды, с которых начинается пакет, чтобы рисовать только внутри выделения. */
  get prefix() {
    return this.#runs ? [{ type: 'select', area: { shape: 'runs', runs: this.#runs } }] : [];
  }

  /** Что получится, если добавить область. before: команды перед выбором, например рисование без шва. Ничего не меняет. */
  peek(area, mode, before = []) {
    return this.#project.peekSelection([...this.prefix, ...before, { type: 'select', area, mode }]);
  }

  /** Выделяет область. Пустой результат снимает выделение. */
  select(area, mode = 'replace', before = []) {
    this.commit();
    this.set(this.peek(area, mode, before));
  }

  set(runs) {
    this.#runs = runs?.length ? runs : null;
    this.#changed();
  }

  clear() {
    this.commit();
    this.set(null);
  }

  /** Поднимает выделенное или весь Cel, если выделения нет. false, если поднимать нечего или слой заблокирован. */
  lift(copy = false) {
    if (this.#floating) return true;
    const { layer, frame } = this.#project;
    this.#floating = { place: STILL, commands: (place) => [...this.prefix, { type: 'transform', layer, frame, place, copy }] };
    if (!this.#project.check(this.#pending())) {
      this.#floating = null;
      return false;
    }
    this.#shown = null;
    this.#floating.rect = this.bounds;
    this.#changed();
    return true;
  }

  /** Кладёт пиксели поверх, их можно двигать до отпускания. */
  paste(bitmap) {
    this.commit();
    const { layer, frame } = this.#project;
    this.#floating = { pasted: true, rect: { x: bitmap.x, y: bitmap.y, width: bitmap.width, height: bitmap.height }, place: STILL, commands: (place) => [{ type: 'draw_bitmap', layer, frame, ...bitmap, nearest: true, place }] };
    if (!this.#project.check(this.#pending())) this.#floating = null;
    this.#changed();
  }

  /** Меняет место, размер или поворот поднятого. */
  adjust(change) {
    if (!this.#floating) return;
    this.#floating.place = change(this.#floating.place);
    this.#changed();
  }

  /** Как сейчас выглядит кадр с поднятыми пикселями; null, если поднятого нет. */
  preview() {
    return this.#floating && this.#project.preview(this.#pending());
  }

  /** Отпускает поднятое: теперь это один шаг в истории. */
  commit() {
    const floating = this.#floating;
    if (!floating) return;
    const runs = this.runs, commands = this.#pending(), idle = !floating.pasted && floating.place === STILL;
    this.#floating = null;
    // Весь Cel двигали без выделения: рамка вокруг него была только на время движения.
    if (floating.pasted || this.#runs) this.#runs = runs?.length ? runs : null;
    if (!idle) this.#project.run(commands);
    this.#changed();
  }

  /** Возвращает поднятое на место. true, если было что возвращать. */
  cancel() {
    if (!this.#floating) return false;
    this.#floating = null;
    this.#changed();
    return true;
  }

  #pending() {
    return this.#floating.commands(this.#floating.place);
  }

  #changed() {
    this.#shown = null;
    this.#bus.emit('selection:changed');
  }
}
