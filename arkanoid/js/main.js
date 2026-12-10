// --- ТОЧКА ВХОДА ---
import { STEP_MS } from './config.js';
import { state, isHost, isOnline } from './state.js';
import { settings } from './storage.js';
import { step } from './physics.js';
import { draw } from './render.js';
import { bindInput } from './input.js';
import { bindLayout } from './layout.js';
import { bindEditor, openCustomFromHash } from './editor.js';
import { bindOnline, openOnlineFromHash } from './online/lobby.js';
import { guestInGame, guestStep, hostAfterStep, onlineFrame } from './online/session.js';
import { bindMenuButtons, showMainMenu, updateUI, setSoundIcon, setMusicIcon } from './ui.js';
import { pauseIfPlaying } from './game.js';
import { music } from './music.js';

// Симуляция идёт только в игре: в меню и на паузе время уровня стоит.
const SIM_STATES = new Set(['SERVE', 'PLAYING', 'CLEAR']);
const MAX_STEPS_PER_FRAME = 6;

let lastTime = performance.now();
let accumulator = 0;

// Фиксированный шаг: на 60, 120 и 144 Гц игра идёт с одинаковой скоростью.
function frame(now) {
  const dt = Math.min(100, now - lastTime);
  lastTime = now;

  // Гость онлайна не считает физику: двигает свою платформу и сглаживает снимки хоста
  const guest = guestInGame();
  if (guest || SIM_STATES.has(state.gameState)) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP_MS && steps < MAX_STEPS_PER_FRAME) {
      if (guest) {
        guestStep();
      } else {
        step();
        if (isHost()) hostAfterStep();
      }
      accumulator -= STEP_MS;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) accumulator = 0; // не догоняем после долгого подвисания
  } else {
    accumulator = 0;
  }

  onlineFrame(now);
  draw();
  requestAnimationFrame(frame);
}

// Автопауза при сворачивании вкладки или потере фокуса окна.
function bindVisibility() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseIfPlaying();
      music.stop();
    } else {
      music.ensure();
    }
  });
  // В онлайне потеря фокуса не ставит паузу всем (свёрнутая вкладка — ставит)
  window.addEventListener('blur', () => { if (!isOnline()) pauseIfPlaying(); });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => { });
    });
  }
}

bindLayout();
bindInput();
bindMenuButtons();
bindEditor();
bindOnline();
bindVisibility();
registerServiceWorker();

setSoundIcon(settings.sound);
setMusicIcon(settings.music);
updateUI();
showMainMenu();
// Ссылки от друзей: …/arkanoid/#level=ARK-… (уровень) и …/arkanoid/#room=AB3CD (комната)
const openFromHash = () => openCustomFromHash() || openOnlineFromHash();
openFromHash();
window.addEventListener('hashchange', openFromHash);
requestAnimationFrame(frame);
