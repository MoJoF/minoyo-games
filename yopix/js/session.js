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
  turns: 1,                  // сколько раз повторить рисунок поворотом: 1, 2 или 4
  tileX: false,              // рисование без шва: что ушло за край, появляется с другой стороны
  tileY: false,
  dither: 'none',            // узор заливки: none, bayer2, bayer4, bayer8, lines
  ditherLevel: 50,           // сколько процентов пикселей закрашивать узором
  ditherBack: false,         // остальные пиксели красить запасным цветом
  radial: false,             // градиент кругами
  smooth: false,             // градиент с настоящими промежуточными цветами
  ramp: [],                  // ряд цветов для теней и градиента; пусто, если не выбран
  stamp: { rows: ['.a.', 'aaa', '.a.'], legend: { a: '#fff6da' } },   // кисть-картинка
  stampColor: true,          // рисовать кистью-картинкой основным цветом, а не её собственными
  spacing: 4,                // через сколько пикселей повторять кисть-картинку
  selectMode: 'replace',
  selectRound: false,        // рамка выделения овалом
  byPoints: false,           // лассо по точкам, а не от руки
  tileMode: 'brush',         // как ставить тайлы: brush, rectangle, flood, pick
  text: 'YoPix',             // надпись
  textScale: 1,
  loop: 'forward',           // направление, когда играет вся анимация
  onion: false,
  onionBefore: 1,
  onionAfter: 1,
  onionOpacity: 50,          // проценты для ближайшего кадра
  onionTint: true,
  closedPanels: [],
  layout: 'all',             // all: всё, draw: без кадров, animate: кадры повыше, focus: только холст и инструменты
  sideLeft: false,           // панели слева: удобнее левше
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
