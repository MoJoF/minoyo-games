import { createCardWindow } from '../../../card/window.js';
import { TEXT as T } from './texts.js';
import { load, parse, profile, store } from './profile.js';
import { roomMenu } from './match.js';
import { navigation } from './navigation.js';

const menu = document.querySelector('main');
const save = load();
let card, audio, match;

/** Создаёт узел без HTML-разметки. @param {string} tag Тег. @param {string} text Подпись. @returns {HTMLElement} Узел. */
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

/** @param {string} text Подпись. @param {Function} action Действие. @returns {HTMLButtonElement} Кнопка меню. */
function button(text, action) {
  const node = element('button', text);
  node.onclick = action;
  return node;
}

/** Перестраивает меню. @param {string} title Заголовок. @param {...HTMLElement} rows Содержимое. @returns {void} */
function panel(title, ...rows) {
  menu.replaceChildren(element('small', T.label), element('h1', title), ...rows);
  if (title !== T.name) menu.append(button(T.back, home));
  menu.querySelector('input[type=range],button:not(:disabled)')?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

const status = element('p', '');
status.role = 'status';
/** Показывает доступность сети без попыток подключиться к серверу. @returns {void} */
function connection() { status.textContent = navigator.onLine ? T.online : T.offline; }

/** Открывает начальный экран. @returns {void} */
function home() {
  panel(T.name, button(T.net.title, match.open), button(T.settings, settings), button(T.card, memory), status);
}

/** Сигнал проверки после нажатия. @param {number} level Громкость 0–10. @returns {void} При нуле тишина. */
function preview(level) {
  if (!level || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  const tone = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
  tone.frequency.value = 440;
  gain.gain.setValueAtTime(level * 0.012, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  tone.connect(gain).connect(audio.destination);
  tone.start();
  tone.stop(now + 0.2);
}

/** Изменяет локальную громкость. @returns {void} При отказе записи сообщает об этом. */
function settings() {
  const slider = document.createElement('input'), label = element('label', T.volume(save.sound));
  const error = element('p', '');
  error.role = 'alert';
  slider.type = 'range';
  slider.max = 10;
  slider.value = save.sound;
  slider.id = label.htmlFor = 'sound';
  slider.oninput = () => {
    save.sound = slider.valueAsNumber;
    label.textContent = T.volume(save.sound);
    error.textContent = store(save) ? '' : T.failed;
  };
  panel(T.settings, label, slider, button(T.check, () => preview(save.sound)), error);
}

/** Переносит только версионные настройки. @returns {void} При ошибке импорта сохраняет прежний профиль. */
function memory() {
  card ??= createCardWindow({
    game: 'CASTLE', look: { cover: 'icons/icon.svg', size: T.size, stripe: '#eac680' },
    main: 'main', side: 'side', limits: { longest: 20000, heaviest: 200000 },
    read: () => ({ text: JSON.stringify(profile(save.sound)), lines: [T.name, T.volume(save.sound)], tag: 'profile' }),
    parse, about: s => T.volume(s.sound),
    write: s => {
      if (!store(s)) return false;
      save.sound = s.sound;
      return true;
    },
  });
  card.open();
  panel(T.card, card.root);
}

addEventListener('online', connection);
addEventListener('offline', connection);
/** Запускает оболочку. @param {Function} [socket] Транспорт. @param {Function} [observe] Получатель событий. @returns {object} Управление сеансом. */
export function start(socket, observe) {
  match = roomMenu(menu, home, socket, observe);
  connection();
  home();
  navigation(() => {
    if (!match.active()) home();
    else if (!menu.hidden) menu.querySelector('#exit')?.click();
  });
  match.resume();
  return match;
}
