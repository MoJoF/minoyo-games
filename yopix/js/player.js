// Проигрывание анимации на холсте. Документ при этом не меняется, выбранный кадр остаётся прежним.
import { framesOf, playOrder } from './animation.js';

export class Player {
  #parts; #timer = 0; #order = []; #at = 0; #left = Infinity; #due = 0;

  /** @param {{bus: EventBus, session: Session, renderer: Renderer, pictures: FramePictures, current: () => Project | null}} parts */
  constructor(parts) {
    this.#parts = parts;
    this.playing = false;
    this.frame = null;            // какой кадр показан
    parts.bus.on('project:opened', () => this.stop());
    parts.bus.on('pointer:pressed', () => this.stop());
    parts.bus.on('project:changed', () => { if (this.playing) this.play(); });   // Claude или человек поменял кадры на ходу
  }

  /** Что проигрывать: тег, выбранный в таймлайне, или всё. */
  get tag() {
    const project = this.#parts.current();
    return project?.info.tags.find((tag) => tag.id === project.playTag) ?? null;
  }

  play() {
    const project = this.#parts.current(), { tag } = this, ids = framesOf(project.info.frames, tag), wasAt = this.frame;
    clearTimeout(this.#timer);
    this.#order = playOrder(ids, tag?.direction ?? this.#parts.session.get('loop'));
    this.#left = tag?.repeat ? tag.repeat * this.#order.length : Infinity;
    // Начинаем с выбранного кадра, если он входит в отрезок.
    this.#at = Math.max(0, this.#order.indexOf(wasAt ?? project.frame));
    this.#due = performance.now();
    this.playing = true;
    project.selection.commit();
    this.#show();
  }

  stop() {
    if (!this.playing) return;
    clearTimeout(this.#timer);
    this.playing = false;
    this.frame = null;
    this.#parts.renderer.film(null);
    this.#parts.bus.emit('player:changed');
  }

  toggle() {
    if (this.playing) this.stop(); else this.play();
  }

  #show() {
    if (this.#left <= 0) { this.stop(); return; }
    const { renderer, pictures, current, bus } = this.#parts;
    this.frame = this.#order[this.#at];
    renderer.film(pictures.get(this.frame));
    bus.emit('player:changed');
    this.#at = (this.#at + 1) % this.#order.length;
    this.#left -= 1;
    // Следующий кадр ждём от того времени, когда должен был появиться этот: опоздания не накапливаются.
    this.#due = Math.max(this.#due + current().info.frames.find((frame) => frame.id === this.frame).duration_ms, performance.now());
    this.#timer = setTimeout(() => this.#show(), this.#due - performance.now());
  }
}
