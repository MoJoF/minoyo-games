// Автосохранение: рисунок сам попадает в память браузера вскоре после каждого изменения.

const PAUSE = 700;          // сколько ждать после последнего изменения, мс
const LONGEST = 8000;       // дольше не откладывать, даже если рисуют без остановки

/** Маленькая картинка первого кадра для списка рисунков. */
export async function thumbnailOf(project, side = 128) {
  const { width, height } = project.canvas, scale = Math.min(1, side / Math.max(width, height));
  const full = Object.assign(document.createElement('canvas'), { width, height });
  full.getContext('2d').putImageData(new ImageData(project.compose(project.info.frames[0].id, project.canvas), width, height), 0, 0);
  const small = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }), c = small.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.drawImage(full, 0, 0, small.width, small.height);
  return new Promise((resolve) => small.toBlob(resolve));
}

export class Autosave {
  #drafts; #bus; #waiting = new Map(); #writing = new Set(); #cost = 0;

  /**
   * @param {Drafts | null} drafts хранилище; null, если браузер его не дал
   * @param {EventBus} bus шина
   */
  constructor(drafts, bus) {
    this.#drafts = drafts;
    this.#bus = bus;
    bus.on('project:changed', ({ project }) => this.plan(project));
    bus.on('sync:changed', ({ project }) => this.#remember(project));
  }

  /** Записывает после короткой паузы. */
  plan(project) {
    const now = performance.now(), before = this.#waiting.get(project), since = before?.since ?? now;
    clearTimeout(before?.timer);
    // Большой рисунок упаковывается долго, поэтому и сохраняется реже: на это уходит не больше двадцатой доли времени.
    const pause = Math.max(PAUSE, this.#cost * 20), wait = Math.min(pause, Math.max(0, since + Math.max(LONGEST, pause) - now));
    this.#waiting.set(project, { since, timer: setTimeout(() => this.write(project), wait) });
    this.#say(project, 'waiting');
  }

  /** Записывает прямо сейчас. Ошибку показывает человеку: работа без сохранения не должна быть сюрпризом. */
  write(project) {
    const job = this.#write(project).finally(() => this.#writing.delete(job));
    this.#writing.add(job);
    return job;
  }

  async #write(project) {
    clearTimeout(this.#waiting.get(project)?.timer);
    this.#waiting.delete(project);
    if (!this.#drafts) { this.#say(project, 'failed'); return; }
    try {
      const started = performance.now(), { name, width, height } = project.info, bytes = project.save(), remote = project.sync?.memo ?? null;
      this.#cost = performance.now() - started;
      const thumbnail = await thumbnailOf(project);
      await this.#drafts.save({ id: project.id, name, width, height, tab: project.tab, bytes, thumbnail, remote });
      if (!this.#waiting.has(project)) this.#say(project, 'saved');
    } catch (error) {
      console.error('Рисунок не сохранился в браузере', error);
      if (project.saved !== 'failed') this.#bus.emit('toast:show', { key: error.name === 'QuotaExceededError' ? 'noRoom' : 'notSaved', bad: true });
      this.#say(project, 'failed');
    }
  }

  /** Очередь правок к серверу изменилась, а сам рисунок нет: файл переписывать незачем. */
  async #remember(project) {
    if (project.saved !== 'saved') { if (!project.saved) this.plan(project); return; }
    try {
      await this.#drafts?.mark(project.id, { remote: project.sync?.memo ?? null });
    } catch (error) {
      console.error('Не записалось, что уже отправлено на сервер', error);
      this.plan(project);
    }
  }

  /** Записывает всё, что ещё ждёт паузы. Обещание выполнится, когда закончатся и те записи, что уже шли. */
  flush() {
    for (const project of [...this.#waiting.keys()]) this.write(project);
    return Promise.all(this.#writing);
  }

  /** Больше не сохранять: рисунок закрыт. */
  forget(project) {
    clearTimeout(this.#waiting.get(project)?.timer);
    this.#waiting.delete(project);
  }

  #say(project, saved) {
    if (project.saved === saved) return;
    project.saved = saved;
    this.#bus.emit('project:saved', { project });
  }
}
