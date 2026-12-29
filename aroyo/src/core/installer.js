// Установка приложения. Браузер сообщает о возможности событием, его надо успеть поймать и придержать.

/** @param {Window} win */
export function createInstaller(win) {
  let offer = null; const listeners = new Set(), tell = () => { for (const listener of listeners) listener(); };
  win.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); offer = event; tell(); });
  win.addEventListener('appinstalled', () => { offer = null; tell(); });
  return {
    get installed() { return win.matchMedia('(display-mode: standalone)').matches || win.navigator.standalone === true; },
    get available() { return offer !== null; },
    /** iPhone и iPad кнопку установки не дают; новые iPad представляются компьютером Mac. */
    get ios() { return /iPhone|iPad|iPod/.test(win.navigator.userAgent) || (win.navigator.platform === 'MacIntel' && win.navigator.maxTouchPoints > 1); },
    async install() { const event = offer; offer = null; if (event) { await event.prompt(); await event.userChoice; } tell(); },
    subscribe(listener) { listeners.add(listener); },
  };
}
