// Обёртка ядра (core.wasm, исходники в server/yopix/). Вся работа с документом и пикселями идёт через неё.

/** Отказ ядра: code для программы, message для человека, command: номер команды в пакете или null. */
export class CoreError extends Error {
  constructor({ code, message, command }) {
    super(message);
    this.name = 'CoreError';
    this.code = code;
    this.command = command;
  }
}

const encoder = new TextEncoder(), decoder = new TextDecoder();

/**
 * Запускает ядро.
 * @param {BufferSource | Response | Promise<Response>} source байты core.wasm или ответ сервера с ними
 * @returns {Promise<{create: (options: object) => CoreDocument}>}
 */
export async function loadCore(source) {
  const waiting = await source;
  // Поток быстрее, но требует правильного типа файла от сервера; без него читаем целиком.
  const bytes = waiting instanceof Response ? await waiting.arrayBuffer() : waiting;
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const wasm = instance.exports;

  /** Кладёт байты в память ядра. Освободит их само ядро. */
  function give(data) {
    const address = wasm.yp_alloc(data.length);
    new Uint8Array(wasm.memory.buffer, address, data.length).set(data);
    return [address, data.length];
  }
  const giveJson = (value) => give(encoder.encode(JSON.stringify(value)));

  /** Копия ответа: память ядра при следующем вызове изменится. */
  function answer(failed) {
    const bytes = new Uint8Array(wasm.memory.buffer, wasm.yp_answer(), wasm.yp_answer_len()).slice();
    if (failed) throw new CoreError(JSON.parse(decoder.decode(bytes)));
    return bytes;
  }
  const answerJson = (failed) => JSON.parse(decoder.decode(answer(failed)));

  return {
    /** Новый документ: { name, width, height, mode: 'rgba' | { indexed: { transparent } }, palette: ['#rrggbb'], layer: имя первого слоя }. */
    create: (options) => new CoreDocument(wasm, answerJson(wasm.yp_create(...giveJson(options))), { giveJson, answer, answerJson }),
  };
}

/** Разбирает ответ «прямоугольник и пиксели»: четыре числа i32, потом RGBA. Пустой ответ это null. */
function readPicture(bytes) {
  if (!bytes.length) return null;
  const [x, y, width, height] = new Int32Array(bytes.buffer, 0, 4);
  return { rect: { x, y, width, height }, pixels: new Uint8ClampedArray(bytes.buffer, 16) };
}

/** Открытый документ внутри ядра. */
class CoreDocument {
  #wasm; #id; #io;

  constructor(wasm, id, io) {
    this.#wasm = wasm;
    this.#id = id;
    this.#io = io;
  }

  /** Слои, кадры, палитра, занятые клетки, версия. Без пикселей. */
  info() {
    return this.#io.answerJson(this.#wasm.yp_info(this.#id));
  }

  /** Выполняет пакет команд целиком или бросает CoreError, ничего не изменив. */
  apply(commands) {
    return this.#io.answerJson(this.#wasm.yp_apply(this.#id, ...this.#io.giveJson(commands)));
  }

  undo() {
    return this.#io.answerJson(this.#wasm.yp_undo(this.#id));
  }

  redo() {
    return this.#io.answerJson(this.#wasm.yp_redo(this.#id));
  }

  /** Пиксели части кадра: RGBA, строками. */
  compose(frame, { x, y, width, height }) {
    return new Uint8ClampedArray(this.#io.answer(this.#wasm.yp_compose(this.#id, frame, x, y, width, height)).buffer);
  }

  /**
   * Как выглядел бы кадр после пакета. Документ не меняется.
   * @returns {{rect: object, pixels: Uint8ClampedArray} | null} null, если картинка та же
   */
  preview(frame, commands, region = null) {
    return readPicture(this.#io.answer(this.#wasm.yp_preview(this.#id, frame, ...this.#io.giveJson({ commands, region }))));
  }

  /** Что окажется выделено после команд: отрезки [x, y, длина]; null, если выделения нет. Документ не меняется. */
  selection(commands) {
    return this.#io.answerJson(this.#wasm.yp_selection(this.#id, ...this.#io.giveJson(commands)));
  }

  /**
   * Копирует выделенное командами. Без слоя берёт картинку из всех слоёв.
   * @returns {{rect: object, pixels: Uint8ClampedArray} | null} null, если там пусто
   */
  copy(frame, commands, layer = null) {
    return readPicture(this.#io.answer(this.#wasm.yp_copy(this.#id, frame, ...this.#io.giveJson({ commands, layer }))));
  }

  close() {
    this.#wasm.yp_close(this.#id);
  }
}
