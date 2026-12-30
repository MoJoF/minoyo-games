// Полный экран: умеет ли браузер, включён ли сейчас и переключить.
// На айфоне у страницы полного экрана нет, и там кнопку не показываем.

/** @returns {boolean} Может ли страница развернуться на весь экран. */
export const canFull = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

/** @returns {boolean} Развёрнута ли она сейчас. */
export const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

/**
 * Разворачивает на весь экран или возвращает обратно. Браузер разрешает это только в ответ на нажатие.
 *
 * @returns {Promise<boolean>} false — браузер отказал.
 */
export async function toggleFull() {
  const d = document, page = d.documentElement;
  try {
    if (isFull()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else await (page.requestFullscreen || page.webkitRequestFullscreen).call(page, { navigationUI: 'hide' });
    return true;
  } catch {
    return false;
  }
}
