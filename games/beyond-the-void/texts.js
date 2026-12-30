// Все слова игры — только здесь (правило из CLAUDE.md).
const minutes = (s) => { const m = Math.floor(s / 60); return m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${m % 60} мин`; };
const far = (m) => (m >= 1e6 ? `${Math.round(m / 1000).toLocaleString('ru-RU')} км` : m >= 1e4 ? `${(m / 1000).toFixed(1).replace('.', ',')} км` : m >= 20 ? `${Math.round(m)} м` : `${m.toFixed(1).replace('.', ',')} м`);
export const TEXT = {
  name: 'Beyond the Void',
  menu: { resume: 'Продолжить', begin: 'Новый полёт', settings: 'Настройки', card: 'Карта памяти', back: 'Назад', title: 'В главное меню', paused: 'Пауза', pause: 'Пауза' },
  again: { title: 'Начать заново?', text: 'Прошлый полёт сотрётся. Настройки останутся.', yes: 'Начать заново', no: 'Оставить как есть' },
  set: {
    title: 'Настройки', sound: (v) => `Звук: ${v ? `${v} из 10` : 'выключен'}`, sens: (v) => `Чувствительность: ${v} из 10`, invert: (v) => `Взгляд вверх и вниз: ${v ? 'наоборот' : 'обычно'}`, lefty: (v) => `Стик на экране: ${v ? 'справа' : 'слева'}`,
    quality: (v) => `Картинка: ${{ auto: 'сама подбирается', low: 'быстрая', mid: 'средняя', high: 'подробная' }[v]}`, keys: 'Клавиши', pad: 'Кнопки геймпада', measure: 'Замер скорости',
  },
  bind: { keys: 'Клавиши', pad: 'Кнопки геймпада', row: (action, button) => `${action}: ${button}`, wait: 'нажмите кнопку…', refused: 'Эта кнопка занята меню или браузером.', reset: 'Вернуть как было', noPad: 'Подключите геймпад и нажмите на нём любую кнопку.' },
  action: { forward: 'Вперёд', back: 'Назад', left: 'Влево', right: 'Вправо', up: 'Выше', down: 'Ниже', fast: 'Быстрее' },
  key: { Space: 'пробел', ShiftLeft: 'левый Shift', ShiftRight: 'правый Shift', Enter: 'Enter', ArrowUp: 'стрелка вверх', ArrowDown: 'стрелка вниз', ArrowLeft: 'стрелка влево', ArrowRight: 'стрелка вправо', CapsLock: 'Caps Lock', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`', BracketLeft: '[', BracketRight: ']', Minus: '−', Equal: '=', IntlBackslash: '\\', Backspace: 'Backspace', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down', NumpadAdd: 'цифровой +', NumpadSubtract: 'цифровой −', NumpadMultiply: 'цифровой ×', NumpadDivide: 'цифровой ÷', NumpadDecimal: 'цифровая точка', NumpadEnter: 'цифровой Enter' },
  numpad: (digit) => `цифровой ${digit}`,
  pads: { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'нажатие левого стика', 'нажатие правого стика'], ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'] },
  hint: {
    keys: (b) => `${b.forward}, ${b.left}, ${b.back}, ${b.right} лететь, мышь смотреть, ${b.up} выше, ${b.down} ниже, ${b.fast} быстрее`,
    pad: (b) => `Левый стик лететь, правый смотреть, ${b.up} выше, ${b.down} ниже, ${b.fast} быстрее`,
    touch: (lefty) => `Ведите ${lefty ? 'правым' : 'левым'} пальцем, чтобы лететь: дальше от начала быстрее. ${lefty ? 'Левым' : 'Правым'} смотрите`,
  },
  hud: { high: 'Высота', speed: 'Скорость', far, pace: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')} км/с` : `${Math.round(v)} м/с`) },
  trouble: { noGl: 'Этот браузер не умеет WebGL2. Обновите его или откройте игру в другом.', lost: 'Видеокарта сбросила картинку. Восстанавливаю.', ship: (m) => `Корабль не загрузился: ${m}.`, broken: (m) => `Рельеф не построился: ${m}. Обновите страницу.`, save: 'Браузер не даёт сохранить полёт. Перенесите его картой памяти.', unplugged: 'Геймпад отключился' },
  measure: {
    title: 'Замер скорости', about: 'Спуск из космоса к поверхности Марса, около 20 секунд. Прервать можно касанием, щелчком или кнопкой «назад».', go: 'Начать замер', none: 'Замер прерван.',
    done: (r) => [`Кадров в секунду: ${r.fps}`, `Самый долгий кадр: ${r.worst} мс`, `99 из 100 кадров быстрее ${r.p99} мс`, `Кадр у поверхности стоит ${r.cost} мс`, `Экран ${r.size.join(' × ')}, память рельефа ${r.memory} МБ`, r.gpu],
  },
  card: { size: 'microSD', hand: 'Геймпадом файл не выбрать: браузер разрешает это только мышью, пальцем или клавиатурой.', about: (s) => `в полёте ${minutes(s.seconds)}, высота ${far(s.at.high)}`, lines: (s) => ['Beyond the Void', `В полёте ${minutes(s.seconds)}`] },
};
