// Связь одного открытого рисунка с сервером.
//
// Правка сразу видна в редакторе и встаёт в очередь. Сервер принимает шаги по одному и только к той версии, которую мы видели.
// Ядро в браузере и на сервере одно, поэтому одинаковые шаги дают одинаковый рисунок, и чужие изменения приходят тоже шагами.
import { newId } from './drafts.js';

const EVENT_WAIT = 2000;    // сервер сказал «версия другая»: столько ждём само изменение, мс
const FIRST_PAUSE = 1000, LONGEST_PAUSE = 30000;

const crossed = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * Столкнулись ли правки. Не столкнулись, только если с обеих сторон менялись одни пиксели и в разных местах:
 * тогда неважно, чья правка первая, и мою можно повторить поверх чужой.
 * @param {{structure: boolean, areas: {frame: number, rect: object}[]}[]} mine мои шаги
 * @param {{structure: boolean, areas: {frame: number, rect: object}[]}[]} theirs чужие шаги
 */
export function collide(mine, theirs) {
  if ([...mine, ...theirs].some((step) => step.structure)) return true;
  const areas = (steps) => steps.flatMap((step) => step.areas);
  return areas(mine).some((a) => areas(theirs).some((b) => a.frame === b.frame && crossed(a.rect, b.rect)));
}

/**
 * Что помнить о связи между запусками: { id, revision, pending }.
 * @typedef {{id: string, revision: number, pending: object[]}} Memo
 */

export class Sync {
  #project; #server; #hooks;
  #events = new Map();      // чужие изменения, до которых ещё не дошла очередь: версия → событие
  #latest = 0;              // самая новая версия, о которой слышали
  #known = false;           // спросили ли сервер, сколько шагов он помнит
  #stale = false;           // догнать шагами нельзя, нужен файл целиком
  #busy = false; #again = false; #closed = false; #pause = 0; #retry = 0; #arrived = () => {};

  /**
   * @param {object} project открытый рисунок
   * @param {Server | null} server null, пока сервер не настроен: правки копятся
   * @param {Memo} memo
   * @param {{reopen: (bytes: Uint8Array) => object, keep: (project: object, bytes: Uint8Array) => void, gone: (project: object) => void, refused: (error: Error) => void, changed: (project: object) => void}} hooks
   *   reopen читает файл в документ ядра, keep сохраняет мой вариант отдельным рисунком, gone: на сервере рисунка больше нет, refused: сервер не принял правку, changed: изменилось состояние связи
   */
  constructor(project, server, { id, revision, pending = [] }, hooks) {
    this.#project = project;
    this.#server = server;
    this.#hooks = hooks;
    this.id = id;
    this.revision = revision;           // версия на сервере, на которой стоят наши правки
    this.pending = [...pending];        // отправленное и ждущее отправки: { key, step, structure, areas }
    this.can = { undo: 0, redo: 0 };    // сколько шагов помнит сервер
    this.state = 'offline';             // synced, sending, offline, denied
  }

  /** @returns {Memo} */
  get memo() {
    return { id: this.id, revision: this.revision, pending: [...this.pending] };
  }

  /** Другой сервер или другой токен. */
  use(server) {
    this.#server = server;
    this.#pause = 0;
    if (!server) this.#say('offline');
    this.work();
  }

  /** Правка, уже сделанная в редакторе. */
  add(step, { structure, areas }) {
    this.pending.push({ key: newId(), step, structure, areas });
    if (this.state === 'synced') this.#say('sending');
    this.work();
  }

  /** Отмена шага, который был до того, как мы открыли рисунок: помнит его только сервер. */
  async ask(step) {
    if (this.#busy || this.pending.length || this.state !== 'synced') return;
    this.#busy = true;
    try {
      const answer = await this.#server.send(this.id, step, this.revision, newId());
      this.#latest = answer.revision;
    } catch (error) {
      this.#failed(error);
    } finally {
      this.#busy = false;
    }
    this.work();
  }

  /** Изменение с сервера. Своё узнаём по имени: о нём скажет ответ на запрос. */
  receive(event) {
    if (event.by !== this.#server?.client) {
      this.#events.set(event.revision, event);
      this.#arrived();
    }
    this.work();
  }

  /** Связь восстановилась. listed: версия на сервере, known: наша версия, когда её спрашивали. */
  check(listed, known) {
    this.#latest = Math.max(this.#latest, listed);
    if (listed < known) this.#stale = true;     // на сервере восстановили старую копию
    this.work();
  }

  close() {
    this.#closed = true;
    clearTimeout(this.#retry);
  }

  /** Делает всё, что можно сделать сейчас. */
  async work() {
    if (this.#closed || !this.#server) return;
    if (this.#busy) { this.#again = true; return; }
    clearTimeout(this.#retry);
    this.#busy = true;
    try {
      while (!this.#closed && await this.#turn());
      this.#pause = 0;
      if (!this.#closed) this.#say('synced');
    } catch (error) {
      this.#again = false;
      if (error.code === 'unknown_project') this.gone(); else this.#failed(error);
    } finally {
      this.#busy = false;
    }
    if (this.#again) { this.#again = false; this.work(); }
  }

  async #turn() {
    for (const revision of this.#events.keys()) if (revision <= this.revision) this.#events.delete(revision);
    if (this.#stale) { await this.#reload(); return true; }
    const next = this.#events.get(this.revision + 1);
    if (next) {
      if (this.pending.length) this.#merge(); else this.#take(next);
      return true;
    }
    if (this.pending.length) { await this.#send(); return true; }
    this.#stale = this.#events.size > 0 || this.#latest > this.revision;    // часть изменений мы пропустили
    if (this.#stale || this.#known) return this.#stale;
    const { revision, undo, redo } = await this.#server.about(this.id);
    this.#latest = Math.max(this.#latest, revision);
    this.can = { undo, redo };
    this.#known = true;
    return true;
  }

  async #send() {
    const [entry] = this.pending, whole = entry.step === 'replace', count = whole ? this.pending.length : 1;
    this.#say('sending');
    try {
      if (whole && entry.count !== count) Object.assign(entry, { count, key: newId() });    // файл уже другой, это не повтор
      const { revision, undo, redo } = whole ? await this.#server.replace(this.id, this.#project.save(), this.revision, entry.key) : await this.#server.send(this.id, entry.step, this.revision, entry.key);
      this.pending.splice(0, count);
      Object.assign(this, { revision, can: { undo, redo } });
    } catch (error) {
      if (error.name !== 'ServerError' || error.passing || [401, 403, 404].includes(error.status)) throw error;
      if (error.code === 'conflict') await this.#wait();
      else if (/^nothing_to_/.test(error.code)) entry.step = 'replace';    // этот шаг сделан до переноса на сервер или сервер перезапускался
      else {
        this.#hooks.refused(error);
        this.#stale = true;
      }
    }
  }

  /** Ждёт изменение, из-за которого отказал сервер. Не дождались: возьмём файл целиком. */
  async #wait() {
    if (this.#events.has(this.revision + 1)) return;
    await new Promise((resolve) => {
      this.#arrived = resolve;
      setTimeout(resolve, EVENT_WAIT);
    });
    this.#arrived = () => {};
    this.#stale = !this.#events.has(this.revision + 1);
  }

  /** Повторяет чужой шаг у нас. */
  #take({ revision, step, undo, redo }) {
    this.#events.delete(revision);
    if (step === 'reload' || !this.#project.absorb(step)) { this.#stale = true; return; }
    Object.assign(this, { revision, can: { undo, redo } });
  }

  /** Пока мои правки ждали, рисунок изменился. Убирает мои, повторяет чужие и возвращает мои наверх; если они столкнулись, мой вариант становится отдельным рисунком. */
  #merge() {
    const mine = this.pending, project = this.#project, bytes = project.save(), theirs = [];
    this.pending = [];
    if (mine.some(({ step }) => !step.commands) || project.info.undo < mine.length) this.#stale = true;
    else {
      mine.forEach(() => project.absorb('undo'));
      for (let next; !this.#stale && (next = this.#events.get(this.revision + 1));) {
        theirs.push(next);
        this.#take(next);
      }
    }
    if (this.#stale || collide(mine, theirs)) { this.#hooks.keep(project, bytes); return; }
    for (const { step, key } of mine) {
      const outcome = project.absorb(step);
      if (!outcome) { this.#stale = true; this.pending = []; this.#hooks.keep(project, bytes); return; }
      this.pending.push({ key, step, structure: outcome.structure, areas: outcome.areas });
    }
  }

  async #reload() {
    this.#keepMine();
    const bytes = await this.#server.file(this.id);
    const { revision, undo, redo } = await this.#server.about(this.id);
    if (this.#closed) return;
    this.#keepMine();     // пока качали, могли нарисовать ещё
    const doc = this.#hooks.reopen(bytes);
    this.revision = doc.info().revision;
    this.can = revision === this.revision ? { undo, redo } : { undo: 0, redo: 0 };
    this.#latest = Math.max(this.revision, revision);
    this.#stale = false;
    this.#project.replace(doc);
  }

  #keepMine() {
    if (this.pending.length) this.#hooks.keep(this.#project, this.#project.save());
    this.pending = [];
  }

  /** На сервере рисунка больше нет: у нас он остаётся обычным. */
  gone() {
    if (this.#closed) return;
    this.close();
    this.#hooks.gone(this.#project);
  }

  #failed(error) {
    if (this.#closed) return;
    const denied = [401, 403].includes(error.status);
    if (error.name !== 'ServerError') console.error('Связь с сервером прервалась из-за ошибки', error);
    this.#say(denied ? 'denied' : 'offline');
    if (denied) return;       // с этим токеном повторять бесполезно
    this.#pause = Math.min(LONGEST_PAUSE, this.#pause * 2 || FIRST_PAUSE);
    this.#retry = setTimeout(() => this.work(), this.#pause);
  }

  #say(state) {
    if (this.state === state) return;
    this.state = state;
    this.#hooks.changed(this.#project);
  }
}
