// --- ПРИЛОЖЕНИЕ: установка (PWA), офлайн-кэш, полный экран ---
import { showToast } from "./ui.js";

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

  fullscreenButton.hidden = !document.documentElement.requestFullscreen || standalone;
  fullscreenButton.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape").catch(() => {});
      }
    } catch (error) {
      console.error("Не удалось переключить полноэкранный режим", error);
    }
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/capture/sw.js", { scope: "/capture/" }).catch(() => {});
    });
  }
}
