// --- ПРИЛОЖЕНИЕ: установка (PWA), офлайн-кэш, полный экран ---
import { showToast } from "./ui.js";
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from "./screen.js";
import { TEXT } from "./texts.js";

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
      showToast(TEXT.pwa["fn.1"]);
    }
  });

  // Кнопка ⛶ в бою и «⛶ На весь экран» в верхней строке — для телефона и планшета
  // (в установленном приложении экран и так весь). iPhone не умеет разворачивать сайт —
  // там кнопка подсказывает установить игру: с экрана «Домой» она открывается на весь экран.
  const iosHint = () => showToast(TEXT.pwa["iosHint.1"]);
  const fullscreenOrHint = () => (canFullscreen() ? toggleFullscreen() : iosHint());
  const touchFullscreen = !standalone && (canFullscreen() || isIos);
  fullscreenButton.hidden = !touchFullscreen;
  fullscreenButton.addEventListener("click", fullscreenOrHint);
  const topButton = document.getElementById("topFullscreenButton");
  if (topButton) {
    topButton.hidden = !touchFullscreen || !canFullscreen(); // на iPhone рядом и так есть «Установить игру»
    topButton.addEventListener("click", fullscreenOrHint);
    const topLabel = () => {
      topButton.textContent = isFullscreen() ? TEXT.pwa["topLabel.1"] : TEXT.pwa["topLabel.2"];
    };
    onFullscreenChange(topLabel);
    topLabel();
  }
  // Кнопка «На весь экран» рядом со «Звук» — для компьютера
  const desktopButton = document.getElementById("fullscreenToggle");
  if (desktopButton) {
    desktopButton.hidden = !canFullscreen();
    desktopButton.addEventListener("click", toggleFullscreen);
    const label = () => {
      desktopButton.textContent = isFullscreen() ? TEXT.pwa["label.1"] : TEXT.pwa["label.2"];
      desktopButton.title = (isFullscreen() ? TEXT.pwa["label.3"] : TEXT.pwa["label.4"]) + " (F)";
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
