// Сервер глазами редактора: подключение, поток изменений и связь с ним открытых рисунков.
import { newId } from './drafts.js';
import { cleanAddress, Server, ServerError } from './server.js';
import { Sync } from './sync.js';

const KEY = 'yopix-server';
export const DEFAULT_ADDRESS = 'https://market.aurora-friend.store/yopix';
const FIRST_PAUSE = 1000, LONGEST_PAUSE = 30000;

function readSettings(storage) {
  try {
    const { address, token } = JSON.parse(storage?.getItem(KEY) ?? '{}');
    return typeof token === 'string' && token && cleanAddress(String(address)) ? { address, token } : null;
  } catch (error) {
    console.warn('Настройки сервера испорчены, подключитесь заново', error);
    return null;
  }
}

export class Cloud {
  #bus; #storage; #hooks; #server = null; #stop = null; #projects = new Set(); #wake = () => {};

  /** @param {{bus: EventBus, storage: Storage | null, reopen: Function, keep: Function}} parts reopen и keep нужны Sync */
  constructor({ bus, storage, reopen, keep }) {
    this.#bus = bus;
    this.#storage = storage;
    const changed = (project) => bus.emit('sync:changed', { project });
    this.#hooks = {
      reopen, keep, changed,
      gone: (project) => {
        this.#projects.delete(project);
        project.sync = null;
        changed(project);
        bus.emit('toast:show', { key: 'goneFromServer', bad: true });
      },
      refused: (error) => bus.emit('toast:show', { code: error.code, text: error.message, bad: true }),
    };
    this.settings = readSettings(storage);
    if (this.settings) this.#start();
  }

  /** Настроен ли сервер. Связь при этом может и прерваться. */
  get ready() {
    return !!this.#server;
  }

  /** Подключается и запоминает токен. Бросает ServerError, если сервер не ответил или не принял его: прежнее подключение тогда остаётся. */
  async connect(address, token) {
    const clean = cleanAddress(address);
    if (!clean) throw new ServerError({ code: 'bad_address', message: address });
    await new Server({ address: clean, token, client: newId() }).list();
    this.settings = { address: clean, token };
    this.#storage?.setItem(KEY, JSON.stringify(this.settings));
    this.#start();
  }

  /** Забывает токен. Открытые рисунки остаются и копят правки до следующего подключения. */
  disconnect() {
    this.#stop?.abort();
    this.#storage?.removeItem(KEY);
    this.settings = this.#server = null;
    this.#projects.forEach((project) => project.sync.use(null));
  }

  #start() {
    this.#stop?.abort();
    this.#stop = new AbortController();
    this.#server = new Server({ ...this.settings, client: newId() });
    this.#projects.forEach((project) => project.sync.use(this.#server));
    this.#listen(this.#server, this.#stop.signal);
  }

  async #listen(server, signal) {
    for (let pause = FIRST_PAUSE; !signal.aborted; pause = Math.min(pause * 2, LONGEST_PAUSE)) {
      try {
        await server.listen((event) => {
          pause = FIRST_PAUSE;
          this.#receive(event).catch((error) => this.#trouble(error));
        }, signal);
      } catch (error) {
        if (signal.aborted) return;
        this.#trouble(error);
        if ([401, 403].includes(error.status)) return;
      }
      await new Promise((resolve) => {
        this.#wake = resolve;
        setTimeout(resolve, pause);
      });
    }
  }

  /** Обрыв связи дело обычное, его видно по состоянию рисунка. Остальное наша ошибка. */
  #trouble(error) {
    if (error.name !== 'ServerError') console.error('Поток изменений прервался из-за ошибки', error);
  }

  /** Сеть вернулась: не ждать следующей попытки. */
  hurry() {
    this.#wake();
    this.#projects.forEach((project) => project.sync.work());
  }

  async #receive(event) {
    const linked = [...this.#projects].filter((project) => project.sync.id === event.project);
    if (event.event === 'changed') linked.forEach((project) => project.sync.receive(event));
    if (event.event === 'deleted') linked.forEach((project) => project.sync.gone());
    if (['hello', 'missed'].includes(event.event)) await this.#compare();
  }

  /** После обрыва: какие рисунки за это время изменились или пропали. */
  async #compare() {
    const known = new Map([...this.#projects].map((project) => [project, project.sync.revision]));
    if (!known.size) return;
    const listed = new Map((await this.#server.list()).map((one) => [one.id, one.revision]));
    for (const [project, revision] of known) {
      if (!project.sync) continue;
      if (listed.has(project.sync.id)) project.sync.check(listed.get(project.sync.id), revision); else project.sync.gone();
    }
  }

  /** Связывает открытый рисунок с рисунком на сервере. */
  link(project, memo) {
    project.sync = new Sync(project, this.#server, memo, this.#hooks);
    this.#projects.add(project);
    this.#bus.emit('sync:changed', { project });
    project.sync.work();
  }

  forget(project) {
    project.sync?.close();
    this.#projects.delete(project);
  }

  list() {
    return this.#server.list();
  }

  file(id) {
    return this.#server.file(id);
  }

  preview(id) {
    return this.#server.preview(id);
  }

  remove(id) {
    return this.#server.remove(id);
  }

  /** Переносит рисунок на сервер и связывает с ним. Нарисованное, пока файл отправлялся, отправится следом. */
  async upload(project) {
    const start = project.info.revision, { id, revision } = await this.#server.upload(project.save());
    const drawn = project.info.revision !== start;
    this.link(project, { id, revision, pending: drawn ? [{ key: newId(), step: 'replace', structure: true, areas: [] }] : [] });
  }
}
