// --- ЭКРАН: масштаб интерфейса на больших мониторах и полноэкранный режим ---
// Игра свёрстана под окно ~1280×820. На мониторе побольше (или во весь экран) всё увеличивается:
// CSS берёт множитель из переменной --ui (поле, меню, счёт, подсказки), холст — из uiScale() (мини-карта,
// полоса босса). На телефонах и планшетах масштаб всегда 1 — у них своя вёрстка.
const finePointer = window.matchMedia("(pointer: fine)");
const BASE_WIDTH = 1280;
const BASE_HEIGHT = 820;
const MAX_SCALE = 2;

let scale = 1;
const listeners = new Set();

export function uiScale() {
  return scale;
}

export function updateUiScale() {
  const raw = finePointer.matches ? Math.min(window.innerWidth / BASE_WIDTH, window.innerHeight / BASE_HEIGHT) : 1;
  const next = Math.max(1, Math.min(MAX_SCALE, Math.floor(raw * 20) / 20)); // шаг 5%, чтобы не дёргалось
  if (next !== scale) {
    scale = next;
    document.documentElement.style.setProperty("--ui", String(scale));
  }
  // Поле всегда занимает всё окно (и в браузере, и во весь экран): компьютер и планшет — раскладка
  // «поле на весь экран» (.is-fullscreen, кнопки поверх поля справа вверху), телефон — своя раскладка боком
  // без верхней строки (.is-touch-fullscreen)
  const roomy = finePointer.matches || window.innerHeight > 600;
  document.documentElement.classList.toggle("is-fullscreen", roomy);
  document.documentElement.classList.toggle("is-touch-fullscreen", !roomy);
  return scale;
}

export function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

export function canFullscreen() {
  const root = document.documentElement;
  return Boolean(root.requestFullscreen || root.webkitRequestFullscreen);
}

let leavingByRequest = false;

// Вход и выход по кнопке или клавише F. На телефоне ещё и поворачиваем экран горизонтально.
export async function toggleFullscreen() {
  try {
    if (isFullscreen()) {
      leavingByRequest = true;
      await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());
    } else {
      const root = document.documentElement;
      await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: "hide" }) : root.webkitRequestFullscreen());
      if (!finePointer.matches && screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock("landscape").catch(() => {});
      }
    }
  } catch (error) {
    leavingByRequest = false;
    console.error("Не удалось переключить полноэкранный режим", error);
  }
}

// listener(fullscreen, byRequest): byRequest = false — вышли сами (Esc браузера), а не нашей кнопкой.
export function onFullscreenChange(listener) {
  listeners.add(listener);
}

function changed() {
  const byRequest = leavingByRequest;
  leavingByRequest = false;
  updateUiScale();
  const fullscreen = isFullscreen();
  listeners.forEach((listener) => listener(fullscreen, byRequest || fullscreen));
}

window.addEventListener("resize", () => updateUiScale());
document.addEventListener("fullscreenchange", changed);
document.addEventListener("webkitfullscreenchange", changed);
updateUiScale();
