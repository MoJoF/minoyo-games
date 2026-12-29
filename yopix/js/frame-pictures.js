// Готовые картинки кадров: для проигрывания и для просвечивающих соседей.

/** Больше этого картинки в памяти не держим, самые давние забываем. */
const MAX_BYTES = 96 * 1024 * 1024;

export class FramePictures {
  #current; #kept = new Map(); #project = null;

  /** @param {EventBus} bus шина @param {() => Project | null} current открытый проект */
  constructor(bus, current) {
    this.#current = current;
    bus.on('project:changed', ({ outcome }) => {
      if (outcome.structure) this.#kept.clear(); else outcome.areas.forEach((area) => this.#kept.delete(area.frame));
    });
  }

  /** Картинка кадра. Собирается один раз, пока кадр не изменился. */
  get(frame) {
    const project = this.#current();
    if (project !== this.#project) {
      this.#kept.clear();
      this.#project = project;
    }
    const kept = this.#kept.get(frame) ?? this.#compose(project, frame);
    this.#kept.delete(frame);      // переставляем в конец: недавние забываются последними
    this.#kept.set(frame, kept);
    return kept;
  }

  #compose(project, frame) {
    const { width, height } = project.canvas, picture = Object.assign(document.createElement('canvas'), { width, height });
    picture.getContext('2d').putImageData(new ImageData(project.compose(frame, project.canvas), width, height), 0, 0);
    const room = Math.max(1, Math.floor(MAX_BYTES / (width * height * 4)));
    for (const old of this.#kept.keys()) {
      if (this.#kept.size < room) break;
      this.#kept.delete(old);
    }
    return picture;
  }
}
