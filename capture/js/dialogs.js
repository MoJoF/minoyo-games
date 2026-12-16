// --- ДИАЛОГИ-СЦЕНЫ: разговор героев перед миссией и после победы (ui.js, playCutscene) ---
// Сами реплики — в js/texts.js: TEXT[id миссии]["dialog.before"] и ["dialog.after"]. Здесь они только собираются
// по миссиям, так что сцену к любой миссии можно добавить прямо в texts.js.
// before — тёмный экран с окном диалога перед боем (один раз; повторить — «▶ Сцена» в окне истории миссии);
// after — после первой победы, до экрана итогов. В сетевой игре сцены перед боем не показываются.
import { TEXT } from "./texts.js";

export const DIALOGS = {};
for (const [id, group] of Object.entries(TEXT)) {
  const before = group["dialog.before"];
  const after = group["dialog.after"];
  if (before || after) DIALOGS[id] = { ...(before ? { before } : {}), ...(after ? { after } : {}) };
}
