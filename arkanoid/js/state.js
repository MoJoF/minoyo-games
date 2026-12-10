// --- ОБЩЕЕ СОСТОЯНИЕ ИГРЫ ---
// Всё изменяемое состояние собрано в объектах, чтобы модули могли менять его по ссылке.
import { PADDLE } from './config.js';
import { settings } from './storage.js';

export const canvas = document.getElementById('gameCanvas');
export const ctx = canvas.getContext('2d');

// Логический размер поля. Ширина постоянна (под неё сделаны уровни),
// высота растёт на вытянутых экранах (телефон вертикально) — см. layout.js.
export const field = { w: 800, h: 600, minH: 600, maxH: 760, top: 0 };
// top — добавка высоты сверху: уровень сдвигается вниз, и путь от платформы
// до блоков такой же, как на компьютере (темп игры не меняется).

// Как экран отображает поле: renderScale — пикселей холста на единицу поля,
// textScale — увеличение надписей на маленьких экранах.
export const view = { renderScale: 1, cssScale: 1, textScale: 1, touch: false };

export const state = {
  // Текущая партия
  mode: 'campaign',          // 'campaign' | 'endless' | 'daily'
  difficulty: settings.difficulty,
  world: 0,
  levelIndex: 0,
  endlessLevel: 1,
  runSeed: 0,
  customLevel: null,         // свой уровень { name, theme, grid, code }
  customTest: false,         // проверка уровня из редактора
  levelConfig: null,
  runActive: false,          // есть незаконченная партия в памяти
  resumeState: null,         // в какое состояние вернуться по «Продолжить»

  score: 0,
  lives: 3,
  gameState: 'MENU',         // 'MENU', 'SERVE', 'PLAYING', 'PAUSED', 'CLEAR', 'GAMEOVER', 'WIN'

  // Уровень
  bricks: [],
  portals: [],
  boss: null,
  balls: [],
  capsules: [],
  lasers: [],
  projectiles: [],
  effects: { wide: 0, shrink: 0, laser: 0, catch: 0, slow: 0, fire: 0 },
  keysUnlocked: false,
  scheduled: [],             // отложенные события в шагах симуляции (цепочки бомб)
  levelSteps: 0,             // шаги в состоянии PLAYING (пауза не считается)
  lifeLostThisLevel: false,
  parSteps: 0,               // время на 3-ю звезду
  combo: 0,
  speedRamp: 0,
  clearInfo: null,

  // Эффекты
  particles: [],
  floaters: [],
  notice: null,
  screenShake: 0,
  hitStop: 0,

  // Онлайн: платформы всех игроков (в одиночной игре — одна), очки каждого игрока
  paddles: [],
  contrib: [0, 0, 0, 0],
  scorer: null,              // платформа, чей мяч сейчас бьёт блок (для очков игрока)
  lossGraceSteps: 0,         // онлайн: сколько ждать подтверждения отбоя от гостя
  online: { role: null }     // 'host' | 'guest' | null — подробности в online.js
};

// Платформа
export const paddle = {
  width: PADDLE.width,
  height: PADDLE.height,
  x: (field.w - PADDLE.width) / 2,
  y: 600 - PADDLE.bottomGap,
  speed: PADDLE.keySpeed,
  color: '#38bdf8',
  radius: 7,
  stun: 0,
  laserCooldown: 0,
  slot: 0,                   // номер игрока в онлайне (цвет)
  name: '',
  remote: false,             // платформа другого игрока (её двигает сеть)
  aim: 0.45,                 // угол подачи от вертикали в радианах (минус — влево)
  aimTouched: false          // игрок уже целился в этой подаче
};
state.paddles = [paddle];

// state.aim — прицел своей платформы (так короче в коде одиночной игры)
Object.defineProperty(state, 'aim', { get: () => paddle.aim, set: (v) => { paddle.aim = v; }, enumerable: true });
Object.defineProperty(state, 'aimTouched', { get: () => paddle.aimTouched, set: (v) => { paddle.aimTouched = v; }, enumerable: true });

export const isOnline = () => state.mode === 'online';
export const isGuest = () => state.mode === 'online' && state.online.role === 'guest';
export const isHost = () => state.mode === 'online' && state.online.role === 'host';

// Нажатые клавиши управления
export const keys = { left: false, right: false, aimLeft: false, aimRight: false };

export const isStrict = () => state.difficulty === 'impossible';
