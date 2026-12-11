// --- ПРИЛОЖЕНИЕ: установка (PWA), офлайн-кэш, полный экран ---
import { showToast } from "./ui.js";
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from "./screen.js";

const installButton = document.getElementById("installButton");
const fullscreenButton = document.getElementById("fullscreenButton");

export function bindPwa() {
  const standalone = window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let deferredPrompt = null;

  if (isIos && !standalone) installButton.hidden = false;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    installButton.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installButton.hidden = true;
  });
  installButton.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice.catch(() => null);
      deferredPrompt = null;
      installButton.hidden = true;
    } else if (isIos) {
      showToast("Safari: «Поделиться» → «На экран „Домой“»");
    }
  });

  // Кнопка ⛶ на телефоне (в установленном приложении экран и так весь)
  fullscreenButton.hidden = !canFullscreen() || standalone;
  fullscreenButton.addEventListener("click", toggleFullscreen);
  // Кнопка «На весь экран» рядом со «Звук» — для компьютера
  const desktopButton = document.getElementById("fullscreenToggle");
  if (desktopButton) {
    desktopButton.hidden = !canFullscreen();
    desktopButton.addEventListener("click", toggleFullscreen);
    const label = () => {
      desktopButton.textContent = isFullscreen() ? "Обычный экран" : "На весь экран";
      desktopButton.title = (isFullscreen() ? "Выйти из полноэкранного режима" : "Развернуть игру на весь экран") + " (F)";
    };
    onFullscreenChange(label);
    label();
  }

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/capture/sw.js", { scope: "/capture/" }).catch(() => {});
    });
  }
}
