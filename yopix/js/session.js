// Настройки работы: инструмент, цвета, сетка. К документу они не относятся и в файл рисунка не попадают.

const KEY = 'yopix-prefs';

const DEFAULTS = {
  tool: 'pencil',
  front: '#2b2137',
  back: '#f6edd4',
  grid: true,
  size: 1,
  brush: 'square',           // 'square' или 'round'
  pixelPerfect: false,
  filled: false,
  tolerance: 0,
  contiguous: true,
  allLayers: false,
  mirrorX: false,
  mirrorY: false,
  selectMode: 'replace',
  loop: 'forward',           // направление, когда играет вся анимация
  onion: false,
  onionBefore: 1,
  onionAfter: 1,
  onionOpacity: 50,          // проценты для ближайшего кадра
  onionTint: true,
  closedPanels: [],
  sheet: '',                 // какая панель выдвинута на телефоне; пусто, если никакая
};

/**
 * Оставляет из сохранённого только знакомые настройки того же типа: испорченное хранилище не должно ломать запуск.
 * @param {string | null} text что лежало в хранилище
 * @param {object} defaults настройки по умолчанию
 * @returns {object} полный набор настроек
 */
export function readPrefs(text, defaults = DEFAULTS) {
  let saved = null;
  try {
    saved = JSON.parse(text ?? 'null');
  } catch {
    return { ...defaults };   // чужая или обрезанная запись: начинаем с обычных настроек
  }
  const good = Object.keys(defaults).filter((key) => typeof saved?.[key] === typeof defaults[key] && Array.isArray(saved[key]) === Array.isArray(defaults[key]));
  return { ...defaults, ...Object.fromEntries(good.map((key) => [key, saved[key]])) };
}

/** Хранит настройки и сообщает о переменах. */
export class Session {
  #values; #bus; #storage;

  constructor(bus, storage) {
    this.#bus = bus;
    this.#storage = storage;
    this.#values = readPrefs(storage?.getItem(KEY));
  }

  get(key) {
    return this.#values[key];
  }

  /** Все настройки разом, только для чтения: их получают инструменты. */
  get options() {
    return this.#values;
  }

  /** Меняет несколько настроек разом. */
  set(changes) {
    const keys = Object.keys(changes).filter((key) => this.#values[key] !== changes[key]);
    if (!keys.length) return;
    Object.assign(this.#values, changes);
    try {
      this.#storage?.setItem(KEY, JSON.stringify(this.#values));
    } catch (error) {
      console.warn('Настройки не сохранились', error);
    }
    this.#bus.emit('session:changed', { keys });
  }
}
