// --- ВЕРТИКАЛЬНАЯ СИНХРОНИЗАЦИЯ (настройки, «Верт. синхронизация») ---
// Включена (так по умолчанию) — кадр рисуется, когда экран готов его показать (requestAnimationFrame): ровно и без разрывов.
// Выключена — следующий кадр начинается сразу после прошлого, экран не ждём (до ~250 кадров в секунду): управление
// отзывчивее, но картинка может идти неровно и рваться, а видеокарта и батарея работают больше.
// Совсем мимо экрана страница рисовать не умеет — показывает кадры всё равно браузер. Поэтому холст при выключенной
// синхронизации ещё и просит его о коротком пути (desynchronized, render.js) — это включается только при загрузке страницы.
const VSYNC_KEY = "capture.vsync";

function load() {
  try {
    return localStorage.getItem(VSYNC_KEY) !== "off";
  } catch (error) {
    return true;
  }
}
let on = load();

export const vsync = () => on;
export function setVsync(value) {
  on = Boolean(value);
  try {
    localStorage.setItem(VSYNC_KEY, on ? "on" : "off");
  } catch (error) {
    // Без памяти браузера — до конца сеанса
  }
  return on;
}

const REST = 4; // мс: кадр посчитан быстрее — даём странице передохнуть, а не крутим процессор вхолостую
let next = null;
const channel = new MessageChannel();
channel.port1.onmessage = run;
function run() {
  const callback = next;
  next = null;
  if (callback) callback(performance.now());
}

// Следующий кадр. busy — идёт бой; в меню и в свёрнутой вкладке частить незачем. took — сколько мс занял прошлый
export function nextFrame(callback, busy, took) {
  if (on || !busy || document.hidden) {
    requestAnimationFrame(callback);
    return;
  }
  next = callback;
  if (took >= REST) channel.port2.postMessage(0);
  else setTimeout(run, REST - took);
}
