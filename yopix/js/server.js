// Запросы к серверу YoPix (исходники в server/yopix/). О рисунках в редакторе этот файл не знает.

/** Отказ сервера или связи. code: 'offline', если сервер не ответил; revision: версия на сервере, если дело в ней. */
export class ServerError extends Error {
  constructor({ code, message, status = 0, revision = null }) {
    super(message);
    this.name = 'ServerError';
    Object.assign(this, { code, status, revision });
  }

  /** Стоит ли повторить тот же запрос позже. */
  get passing() {
    return this.code === 'offline' || this.status >= 500 || this.status === 429;
  }
}

const WAIT = 60000;         // дольше ответа не ждём, мс
const SILENCE = 45000;      // сервер напоминает о себе каждые 20 секунд; дольше молчит только оборванная связь

/**
 * Разбирает поток событий: куски приходят как попало, событие кончается пустой строкой.
 * @param {string} text что пришло и ещё не разобрано
 * @returns {{events: object[], rest: string}} готовые события и начало следующего
 */
export function readEvents(text) {
  const parts = text.split('\n\n'), rest = parts.pop();
  const data = parts.map((part) => part.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n'));
  return { events: data.filter(Boolean).map((one) => JSON.parse(one)), rest };
}

/** Приводит адрес к виду без хвоста. null, если это не адрес. */
export function cleanAddress(text) {
  const url = URL.canParse(text.trim()) ? new URL(text.trim()) : null;
  return url && /^https?:$/.test(url.protocol) ? (url.origin + url.pathname).replace(/\/+$/, '') : null;
}

export class Server {
  #base; #headers;

  /** @param {{address: string, token: string, client: string}} options client: имя этой вкладки, по нему она узнаёт свои изменения в потоке */
  constructor({ address, token, client }) {
    this.client = client;
    this.#base = `${address}/api/v1`;
    this.#headers = { Authorization: `Bearer ${token}`, 'X-Client': client };
  }

  async #ask(method, path, body, signal = AbortSignal.timeout(WAIT)) {
    const file = body instanceof Uint8Array;
    let response;
    try {
      response = await fetch(this.#base + path, { method, signal, cache: 'no-store', headers: { ...this.#headers, 'Content-Type': file ? 'application/octet-stream' : 'application/json' }, body: file || body === undefined ? body : JSON.stringify(body) });
    } catch (error) {
      throw new ServerError({ code: 'offline', message: error.message });
    }
    if (response.ok) return response;
    const { error } = await response.json().catch(() => ({}));   // ответ не наш: например, страница прокси
    throw new ServerError({ code: 'server', message: `HTTP ${response.status}`, ...error, status: response.status });
  }

  async #json(...ask) {
    return (await this.#ask(...ask)).json();
  }

  async #bytes(...ask) {
    return new Uint8Array(await (await this.#ask(...ask)).arrayBuffer());
  }

  /** Рисунки на сервере, недавние первыми: id, name, width, height, frames, layers, revision, updated_at. */
  list() {
    return this.#json('GET', '/projects');
  }

  about(id) {
    return this.#json('GET', `/projects/${id}`);
  }

  /** Файл .yopix. */
  file(id) {
    return this.#bytes('GET', `/projects/${id}/file`);
  }

  async preview(id) {
    return new Blob([await this.#bytes('GET', `/projects/${id}/preview`)], { type: 'image/png' });
  }

  /** Новый рисунок из файла .yopix. */
  upload(bytes) {
    return this.#json('POST', '/projects/import', bytes);
  }

  remove(id) {
    return this.#json('DELETE', `/projects/${id}`);
  }

  /**
   * Отправляет один шаг. С тем же ключом сервер второй раз ничего не сделает, поэтому после обрыва можно повторять.
   * @param {{commands: object[]} | 'undo' | 'redo'} step
   * @returns {Promise<{revision: number, undo: number, redo: number}>}
   */
  send(id, step, revision, key) {
    return step.commands ? this.#json('POST', `/projects/${id}/commands`, { commands: step.commands, revision, key }) : this.#json('POST', `/projects/${id}/${step}`, { revision, key });
  }

  /** Заменяет рисунок целиком. */
  replace(id, bytes, revision, key) {
    return this.#json('PUT', `/projects/${id}/file?revision=${revision}&key=${key}`, bytes);
  }

  /**
   * Слушает изменения, пока связь не оборвётся: тогда бросает ServerError.
   * @param {(event: object) => void} onEvent
   * @param {AbortSignal} signal как перестать
   */
  async listen(onEvent, signal) {
    const quiet = new AbortController();
    let timer = 0;
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => quiet.abort(), SILENCE);
    };
    alive();
    try {
      const response = await this.#ask('GET', '/events', undefined, AbortSignal.any([signal, quiet.signal]));
      const decoder = new TextDecoder();
      let text = '';
      for (const reader = response.body.getReader(); ;) {
        const { done, value } = await reader.read().catch((error) => { throw new ServerError({ code: 'offline', message: error.message }); });
        if (done) throw new ServerError({ code: 'offline', message: 'Поток событий закончился' });
        alive();
        const { events, rest } = readEvents(text + decoder.decode(value, { stream: true }));
        text = rest;
        events.forEach(onEvent);
      }
    } finally {
      clearTimeout(timer);
    }
  }
}
