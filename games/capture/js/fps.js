// --- СЧЁТЧИК FPS (настройки и пауза, «Показывать FPS») ---
// Число кадров в секунду в левом нижнем углу поля; по умолчанию выключен. Считает кадры, которые нарисовала игра
// (main.js, frame): без вертикальной синхронизации (js/vsync.js) их бывает больше, чем успевает показать экран.
// Подробный разбор просадок — отдельно, ?debug=perf (js/perf.js).
import { TEXT } from "./texts.js";

const FPS_KEY = "capture.fps";
const PERIOD = 500; // мс: как часто обновляется число — среднее за это время
const PAUSE = 1000; // мс: такой перерыв — свёрнутая вкладка, а не медленный кадр; считаем заново

function load() {
  try {
    return localStorage.getItem(FPS_KEY) === "on";
  } catch (error) {
    return false;
  }
}
let on = load();
const box = document.getElementById("fpsCounter");
let frames = 0;
let from = 0;
let last = 0;

function show() {
  box.hidden = !on;
  box.textContent = TEXT.ui["fps.wait"];
  document.body.classList.toggle("fps-on", on); // панель приказов уступает угол (style.css)
  from = 0;
}
show();

export const fpsShown = () => on;
export function setFpsShown(value) {
  on = Boolean(value);
  try {
    localStorage.setItem(FPS_KEY, on ? "on" : "off");
  } catch (error) {
    // Без памяти браузера — до конца сеанса
  }
  show();
  return on;
}

// Каждый кадр (main.js, frame); timestamp — его время, мс
export function countFrame(timestamp) {
  if (!on) return;
  if (!from || timestamp - last > PAUSE) {
    from = timestamp;
    frames = 0;
  } else frames += 1;
  last = timestamp;
  if (timestamp - from < PERIOD) return;
  box.textContent = TEXT.ui["fps.value"](Math.round(frames * 1000 / (timestamp - from)));
  from = timestamp;
  frames = 0;
}
