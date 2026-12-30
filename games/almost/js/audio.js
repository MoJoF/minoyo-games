// Звук: что, откуда и как громко. Сами звуки готовит synth.js в фоновом потоке. Файлов нет.
import { RATE, SLOW, SLOWLY, STOCK, sound } from './synth.js';
import { clamp, heading, turn } from './math.js';

let ctx = null, out = null, busy = true; const lines = {}, level = { sfx: 0.8, music: 0.7 }, ready = new Map(), bank = new Map(), last = {}, loops = {}, ear = { x: 0, z: 0, a: 0, sees: () => true };
/** Начать готовить звуки: звать при загрузке страницы. */
export function prepare() {
  const plain = () => { const all = []; for (const n in STOCK) for (let i = 0; i < STOCK[n]; i++) if (!ready.has(n + i)) all.push([n, i]); const next = () => { const j = all.shift(); if (!j) { busy = false; return; } ready.set(j[0] + j[1], sound(...j)); setTimeout(next, 20); }; next(); };
  try { const w = new Worker(new URL('./smith.js', import.meta.url), { type: 'module', name: 'smith' }); w.onmessage = ({ data }) => { if (data) ready.set(...data); else { busy = false; w.terminate(); } }; w.onerror = () => { w.terminate(); plain(); }; } catch { plain(); }
}
export function startAudio() { if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { setup(new A()); } catch (e) { console.warn('звук не завёлся', e); ctx = null; } }
/** Собирает звук в данном контексте; для проверок сюда передают OfflineAudioContext. */
export function setup(C) {
  ctx = C; bank.clear(); for (const k in loops) delete loops[k]; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.2; lim.connect(ctx.destination); out = ctx.createGain(); out.gain.value = 0.8; out.connect(lim);
  for (const k in level) { lines[k] = ctx.createGain(); lines[k].gain.value = level[k] ** 2 * 1.3; lines[k].connect(out); }
}
export function setVolume(k, v) { level[k] = v; if (lines[k]) lines[k].gain.setTargetAtTime(v ** 2 * 1.3, ctx.currentTime, 0.03); }
/** Вкладку спрятали — тише воды; вернулись — снова слышно. */
export function hush(on) { if (ctx) out.gain.setTargetAtTime(on ? 0 : 0.8, ctx.currentTime, 0.15); }
function buffer(key, rate = RATE) { let b = bank.get(key); if (b) return b; const d = ready.get(key); if (!d) return null; b = ctx.createBuffer(1, d.length, rate); b.copyToChannel(d, 0); bank.set(key, b); return b; }

/** Где слушатель; sees(x, z) — видно ли оттуда место: за стеной звук глуше. */
export function listen(x, z, a, sees) { Object.assign(ear, { x, z, a, sees }); }
/** Как слышно место: громкость, сторона, глухота. far — на скольких метрах стихает. */
export function placed(x, z, far) { const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz), rel = d < 0.3 ? 0 : turn(ear.a, heading(dx, dz)), open = ear.sees(x, z), k = clamp(1 - d / far); return { vol: k * k / (1 + d * 0.12) * (open ? 1 : 0.62), pan: Math.sin(rel) * Math.min(1, d / 2.5) * 0.85, cut: (open ? 9000 : 950) * (0.35 + 0.65 * k) * (Math.abs(rel) > 1.9 ? 0.6 : 1) }; }
/** Играет один из вариантов звука. at — { x, z }: звук из этого места, без него — прямо здесь. */
export function play(name, { vol = 1, rate = 1, at = null, far = 18, pick = null, line = 'sfx', cut = 0, late = 0 } = {}) {
  if (!ctx || ctx.state === 'closed') return; const n = STOCK[name]; let i = pick ?? Math.floor(Math.random() * n); if (pick === null && n > 1 && i === last[name]) i = (i + 1) % n; last[name] = i; const b = buffer(name + i, SLOWLY.includes(name) ? SLOW : RATE); if (!b) return;
  const p = at ? placed(at.x, at.z, far) : { vol: 1, pan: 0, cut }; if (p.vol < 0.004) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = vol * p.vol; let end = g;
  if (p.cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.cut; f.Q.value = 0.5; g.connect(f); end = f; } if (p.pan && ctx.createStereoPanner) { const q = ctx.createStereoPanner(); q.pan.value = p.pan; end.connect(q); end = q; } end.connect(lines[line]); s.connect(g); s.start(ctx.currentTime + late);
}
/** Долгий звук: гул, щиток, вальс. Зовут каждый кадр с нужной громкостью; ноль — плавно стихает. */
export function loop(id, name, vol, { at = null, far = 14, rate = 1, cut = 12000, line = 'sfx', slow = 0.25 } = {}) {
  if (!ctx) return; let l = loops[id]; if (!l) { if (vol <= 0) return; const b = buffer(name + 0, SLOWLY.includes(name) ? SLOW : RATE); if (!b) return; l = loops[id] = { s: ctx.createBufferSource(), g: ctx.createGain(), f: ctx.createBiquadFilter(), p: ctx.createStereoPanner ? ctx.createStereoPanner() : null, was: '' }; l.s.buffer = b; l.s.loop = true; l.g.gain.value = 0; l.f.type = 'lowpass'; l.f.Q.value = 0.4; l.s.connect(l.f); l.f.connect(l.g); if (l.p) { l.g.connect(l.p); l.p.connect(lines[line]); } else l.g.connect(lines[line]); if (SLOWLY.includes(name)) { const w = ctx.createOscillator(), k = ctx.createGain(); w.frequency.value = 0.37; k.gain.value = 0.0045; w.connect(k); k.connect(l.s.playbackRate); w.start(); } l.s.start(); }   // плёнка чуть плывёт
  const p = at ? placed(at.x, at.z, far) : { vol: 1, pan: 0, cut }, v = vol * p.vol, key = [v.toFixed(3), p.pan.toFixed(2), Math.round(p.cut / 60), rate].join(); if (key === l.was) return; l.was = key; const t = ctx.currentTime; l.g.gain.setTargetAtTime(v, t, slow); l.f.frequency.setTargetAtTime(p.cut, t, 0.15); if (l.p) l.p.pan.setTargetAtTime(p.pan, t, 0.1); l.s.playbackRate.setTargetAtTime(rate, t, 0.3);
}
export const running = () => !!ctx && !busy;
