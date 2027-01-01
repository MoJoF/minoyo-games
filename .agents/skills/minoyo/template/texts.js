// Все слова игры — только здесь (правило из CLAUDE.md).
export const TEXT = {
  name: '__NAME__',
  begin: 'Новая игра', resume: 'Продолжить', title: 'В главное меню', back: 'Назад', paused: 'Пауза',
  settings: 'Настройки', sound: (v) => `Звук: ${v} / 10`,
  card: 'Карта памяти', size: 'microSD',
  pause: '☰', pauseLabel: 'Пауза', act: '●', actLabel: 'Действие',
  keys: { use: 'E', alt: 'Q', menu: 'Esc' },
  pads: { xbox: { use: 'A', alt: 'X', menu: '☰' }, ps: { use: '×', alt: '□', menu: 'OPTIONS' } },
  hint: { move: 'Иди стрелками или WASD. {use} — действие', pad: 'Левый стик — идти. {use} — действие', touch: 'Веди пальцем, чтобы идти' },
  about: (steps) => `шагов: ${steps}`,
  lines: (steps) => ['__NAME__', `Шагов: ${steps}`],
};
