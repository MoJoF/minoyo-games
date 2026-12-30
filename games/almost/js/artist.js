// Заказчик рисунков: отдаёт задания фоновому потоку (painter.js). Нет такого потока в браузере — рисует сам, по одному за раз.
import { LANG } from '../texts.js';
let thread, last = 0; const wait = new Map(), own = [];
function start() {
  if (thread !== undefined) return; thread = null; try { if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) return; const t = new Worker(new URL('./painter.js', import.meta.url), { type: 'module', name: `painter:${LANG}` }); thread = t; t.onmessage = (e) => { const w = wait.get(e.data.id); wait.delete(e.data.id); if (w) w.take(e.data.r); }; t.onerror = (e) => { e.preventDefault?.(); t.terminate(); thread = null; for (const w of wait.values()) own.push(w); wait.clear(); alone(); }; } catch { thread = null; }
}
let busy = false;
async function alone() { if (busy) return; busy = true; const { work } = await import('./painter.js'); while (own.length) { const w = own.shift(); w.take(work(w.q)); await new Promise((r) => setTimeout(r, 12)); } busy = false; }
/** Заказать рисунок: задание из painter.js и кому отдать готовое. */
export function ask(q, take) { start(); if (thread) { wait.set(++last, { q, take }); thread.postMessage({ id: last, q }); } else { own.push({ q, take }); alone(); } }
const faces = new Map();
/** Портрет героя: обещание готовой картинки, каждый рисуется один раз. */
export function face(who) { if (!faces.has(who)) faces.set(who, new Promise((ok) => ask(['face', who], (r) => ok(r.pic)))); return faces.get(who); }
