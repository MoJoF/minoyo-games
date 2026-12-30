// Звук: общая сборка. Клинки, удары и шаги — готовые куски из synth.js, музыка — в music.js, остальное звучит на месте. Файлов нет.
import { RATE, STEPS } from './synth.js';
import { createMusic, themeOf, PIECES, MODES, hz } from './music.js';
import { forge, supplies, nearest, order } from './forge.js';

let ctx = null, out = null, noise = null, muted = false, dest = null, reverb = null, ducker = null, music = null, row = 0, rowT = -9;
const level = { sfx: 0.8, music: 0.8 }, lines = {}, bank = new Map(), ready = new Map(), last = new Map(), ear = { x: 0, z: 0, yaw: 0 };   // громкости звуков и музыки, 0…1

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { setup(new AC()); } catch (e) { console.warn('звук не завёлся', e); ctx = music = null; }   // без звука, но играть можно
}
/** Собирает звук в данном контексте; для проверок сюда передают OfflineAudioContext. */
export function setup(C) {
  ctx = C; bank.clear(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 5; lim.attack.value = 0.002; lim.release.value = 0.16; lim.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.62; out.connect(lim);
  for (const k in level) { lines[k] = ctx.createGain(); lines[k].gain.value = loud(k); lines[k].connect(out); }
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const send = (line) => { const v = ctx.createConvolver(); v.normalize = true; v.connect(line); return v; };
  ducker = ctx.createGain(); ducker.connect(lines.music); reverb = { sfx: send(lines.sfx), music: send(ducker) }; dest = lines.sfx; echo();
  music = createMusic({ ctx, out: ducker, wet: reverb.music, noise, drum: (k) => buffer(['drum', 0, k]), string: (kind, m) => { const b = nearest(m); return [buffer(['string', 0, kind, b]), 2 ** ((m - b) / 12)]; } });
}
const loud = (k) => (level[k] * 1.12) ** 2;   // на слух громкость растёт ровно
export const volume = (k) => level[k];
/** Громкость звуков ('sfx') или музыки ('music'), 0…1. */
export function setVolume(k, v) { level[k] = Math.max(0, Math.min(1, v)); if (lines[k]) lines[k].gain.setTargetAtTime(loud(k), ctx.currentTime, 0.02); }
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; if (out) out.gain.setTargetAtTime(muted ? 0 : 0.62, ctx.currentTime, 0.02); }

// ---------------------------------------------------------------- готовые куски
let busy = false;   // фоновый поток ещё работает
/** Кусок по заказу (см. forge.js). Пока его готовит фоновый поток, вернёт null: пропустить звук лучше, чем заморозить кадр. */
function piece(job) { const key = String(job), d = ready.get(key); if (!d) return busy ? null : forge(job); ready.delete(key); return d; }
function buffer(job) { const key = String(job); let b = bank.get(key); if (b) return b; const d = piece(job); if (!d) return null; b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); bank.set(key, b); return b; }
/** Начинает готовить звуки. Звать при загрузке страницы: до первого нажатия всё успеет приготовиться. */
export function prepare() {
  busy = true; order('sounds', (key, d) => { ready.set(key, d); if (ctx && key.startsWith('hall')) echo(); }, (ok) => {
    busy = false; if (ok) return; const jobs = supplies().filter((j) => !ready.has(String(j)) && !bank.has(String(j)));   // фонового потока нет — по одному куску за раз здесь
    const next = () => { const j = jobs.shift(); if (!j) return; const key = String(j); if (!ready.has(key) && !bank.has(key)) ready.set(key, forge(j)); setTimeout(next, 24); }; setTimeout(next, 200);
  });
}
/** Ставит отзвук зала, как только оба его канала готовы. */
function echo() { if (reverb.sfx.buffer || (busy && ![0, 1].every((i) => ready.has('hall,' + i)))) return; const room = [0, 1].map((i) => piece(['hall', i])), ir = ctx.createBuffer(2, room[0].length, ctx.sampleRate); room.forEach((c, i) => ir.copyToChannel(c, i)); reverb.sfx.buffer = reverb.music.buffer = ir; }
/** Играет один из n вариантов звука what, не повторяя прошлый. wet — сколько уходит в отзвук, how — настройки для forge.js. */
function sample(what, n, { vol = 1, rate = 1, at = 0, wet = 0 } = {}, ...how) {
  const kind = what + how; let i = Math.floor(Math.random() * n); if (n > 1 && i === last.get(kind)) i = (i + 1) % n; last.set(kind, i);
  const b = buffer([what, i, ...how]); if (!b) return; const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + at; s.buffer = b; s.playbackRate.value = rate * (0.97 + Math.random() * 0.06); g.gain.value = vol; s.connect(g); g.connect(dest);
  if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(reverb.sfx); } s.start(t);
}
/** Музыка на миг отступает, чтобы удар прозвучал отчётливо. */
function duck(to, sec) { const g = ducker.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.012); g.setTargetAtTime(1, t + sec, 0.16); }

// ---------------------------------------------------------------- звуки на месте
function env(t, vol, dur) { const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); g.connect(dest); return g; }
function tone(type, f0, f1, vol, dur, at = 0) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(env(t, vol, dur)); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(f0, f1, q, vol, dur, at = 0) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = q;
  b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(b); b.connect(env(t, vol, dur)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
/** Мелодия кругового танца: ступени лада по половинкам доли, восемь тактов. Доли отсчитывает сама игра: festplay.js. */
const DANCE = '5.7.8.7.5.4.3...5.7.8.a.9.8.7...8.a.9.8.7.8.7.5.4.5.7.5.3.4.3...';
const SFX = {
  // клинки: взмах тем тяжелее, чем больше оружие; парирования подряд звенят всё выше
  swing: (e, who) => { const w = who === 'aurora' ? 1 : who === 'reya' ? 0.45 : who ? 0 : 0.7; sample('swing', 4, { vol: (who ? 0.42 : 0.3) * (e.n === 2 ? 1.2 : 1), rate: 0.95 + (e.n || 0) * 0.04, wet: 0.08 }, w); },
  hit: (e) => {
    if (e.soft) { sample('flesh', 5, { vol: 0.16, rate: 1.4 }, 0); return; } if (e.guard) { sample('scrape', 4, { vol: 0.55, wet: 0.2 }); return; } if (e.broke) SFX.broke();
    if (e.heavy || e.hero || e.crit) sample('flesh', 4, { vol: e.hero ? 0.85 : 0.75, rate: e.hero ? 0.82 : 1, wet: 0.12 }, 1); else sample('flesh', 5, { vol: 0.8, wet: 0.08 }, 0); },
  parry: (e) => { const t = ctx.currentTime; row = t - rowT < 2.4 ? Math.min(5, row + 1) : 0; rowT = t; sample('parry', 5, { vol: 0.72, rate: (e.shot ? 1.16 : 1) * (1 + row * 0.022), wet: 0.3 }); duck(0.45, 0.16); if (e.broke) SFX.broke(); },
  broke: () => { sample('broke', 1, { vol: 0.8, wet: 0.4, at: 0.03 }); duck(0.25, 0.5); },
  block: () => { sample('block', 5, { vol: 0.8, wet: 0.14 }); duck(0.75, 0.08); },
  dodge: () => hiss(400, 1300, 1, 0.28, 0.2),
  sheathe: () => sample('sheathe', 1, { vol: 0.5, wet: 0.12 }),
  iai: () => { sample('unsheathe', 1, { vol: 0.6, rate: 1.12, wet: 0.3 }); sample('swing', 4, { vol: 0.6, rate: 0.8 }, 0); },
  flash: () => { tone('sawtooth', 70, 520, 0.2, 0.3); hiss(8000, 600, 0.7, 0.6, 0.5); tone('triangle', 1760, 1750, 0.16, 1.4); },
  stop: () => { tone('sine', 420, 28, 0.7, 0.75); for (const i of [0, 1, 2]) tone('square', 1900, 1700, 0.07, 0.035, 0.16 + i * 0.16); },
  cut: (e) => { hiss(1200 + e.n * 160, 9000, 1.4, 0.5, 0.16); tone('triangle', 2100 + (e.n % 5) * 240, 2000, 0.1, 0.35); },
  click: () => { tone('square', 2600, 1400, 0.16, 0.04); tone('triangle', 3300, 3280, 0.2, 0.9); }, hush: () => tone('sine', 60, 30, 0.5, 0.3),
  shatter: () => { tone('sine', 140, 26, 0.95, 0.9); hiss(7000, 900, 0.6, 0.8, 0.7); for (let i = 0; i < 9; i++) tone('triangle', 2200 + Math.random() * 3600, 1800, 0.07, 0.3, 0.03 + Math.random() * 0.5); },
  moon: () => { for (const f of [146.8, 220, 293.7, 440, 587]) tone('sine', f * 0.98, f, 0.13, 2); }, loose: () => { tone('triangle', 520, 90, 0.35, 0.2); hiss(1000, 7500, 1.3, 0.55, 0.35); },
  crack: () => { tone('sine', 100, 30, 0.8, 0.6); hiss(5000, 1200, 2, 0.6, 0.25); }, choir: () => { for (const f of [330, 415, 494, 659, 988]) tone('sine', f, f * 1.004, 0.1, 1.3); }, fall: () => { hiss(6000, 300, 0.8, 0.6, 0.65); tone('sawtooth', 900, 60, 0.14, 0.62); },
  impact: () => { tone('sine', 120, 22, 1, 1.1); hiss(3000, 120, 0.5, 0.9, 0.9); for (let i = 0; i < 7; i++) tone('triangle', 1800 + Math.random() * 3000, 1500, 0.06, 0.35, 0.1 + Math.random() * 0.4); },
  roar: () => { for (const f of [62, 71, 93]) tone('sawtooth', f * 1.7, f * 0.8, 0.26, 1); hiss(500, 160, 0.8, 0.7, 1); }, bite: () => { tone('square', 160, 40, 0.4, 0.14); hiss(2400, 200, 0.9, 0.8, 0.16); }, claw: () => { for (let i = 0; i < 4; i++) hiss(1500, 8500, 1.5, 0.45, 0.14, i * 0.018); },
  shot: (e) => {
    if (e.kind === 'snow') { hiss(600, 1500, 1.2, 0.16, 0.13); return; }
    if (e.kind === 'fire') { hiss(900, 300, 0.9, 0.16, 0.2); return; } if (e.kind === 'arrow') { hiss(3000, 5200, 3, 0.35, 0.14); tone('triangle', 330, 150, 0.16, 0.09); return; } if (e.kind === 'thunder') { SFX.bolt(); return; } if (e.kind === 'dark' || e.kind === 'petal' || e.kind === 'wind') { hiss(700, 4200, 1.4, 0.4, 0.22); return; }
    tone('triangle', e.kind === 'blast' ? 240 : 420, 90, 0.3, 0.1); hiss(2600, 900, 1.4, 0.3, 0.1); },
  whirr: () => { for (let i = 0; i < 6; i++) hiss(500 + i * 90, 1500 + i * 160, 2.5, 0.12 + i * 0.03, 0.13, i * 0.13 - i * i * 0.006); for (let i = 0; i < 4; i++) tone('triangle', 3100 + i * 260, 3000, 0.04, 0.12, i * 0.16); },
  lash: () => { hiss(1500, 7500, 3, 0.4, 0.14); for (let i = 0; i < 4; i++) tone('triangle', 2400 + i * 420, 2200, 0.06, 0.12, i * 0.025); }, smoke: () => hiss(900, 180, 0.6, 0.5, 0.45),
  bolt: () => { hiss(9000, 500, 0.7, 0.75, 0.3); tone('sawtooth', 210, 38, 0.3, 0.45); hiss(300, 90, 0.6, 0.6, 0.9, 0.08); },
  chip: () => hiss(2200, 900, 3, 0.12, 0.05),
  // снежки: рассыпался, попал, отбит клинком, кто-то сел в сугроб
  splat: () => hiss(1900, 500, 0.8, 0.26, 0.11), snowhit: (e) => { hiss(1500, 300, 0.7, e.hero ? 0.6 : 0.45, 0.17); tone('sine', 170, 70, 0.24, 0.1); }, snowback: () => { tone('triangle', 960, 620, 0.16, 0.12); hiss(2400, 5200, 2, 0.2, 0.1); }, snowout: () => { tone('triangle', 540, 270, 0.16, 0.24); tone('triangle', 400, 190, 0.13, 0.32, 0.13); hiss(700, 200, 0.6, 0.35, 0.3, 0.2); },
  boom: () => { tone('sine', 130, 34, 0.8, 0.5); hiss(1800, 160, 0.6, 0.6, 0.4); },
  leap: () => hiss(300, 1700, 1, 0.35, 0.35), slam: () => { tone('sine', 110, 30, 0.85, 0.5); hiss(1400, 150, 0.7, 0.55, 0.35); },
  hook: () => { hiss(1200, 4200, 4, 0.3, 0.16); tone('square', 700, 1500, 0.04, 0.12); },
  execute: () => { sample('death', 1, { vol: 0.95, wet: 0.25 }); duck(0.2, 0.45); },
  draw: () => tone('triangle', 180, 420, 0.1, 0.5), chant: () => { for (const [i, f] of [185, 196, 277.2].entries()) tone('triangle', f, f * 1.04, 0.13, 1.1, i * 0.14); hiss(900, 2600, 3, 0.1, 0.9); }, blink: () => { hiss(6000, 700, 1.5, 0.4, 0.3); tone('sine', 900, 220, 0.18, 0.3); },
  burst: () => { tone('sine', 95, 30, 0.7, 0.4); hiss(1600, 200, 0.6, 0.45, 0.3); }, spark: () => { hiss(5000, 9000, 2, 0.4, 0.09); tone('square', 1500, 300, 0.06, 0.09); },
  phoenix: () => { for (const [i, f] of [440, 587, 880].entries()) tone('triangle', f, f * 1.5, 0.2, 0.9, i * 0.09); hiss(500, 5000, 1, 0.5, 0.8); },
  boon: () => { for (const [i, f] of [440, 587.33, 880].entries()) tone('triangle', f, f, 0.16, 0.7, i * 0.07); }, clear: (e) => { for (const [i, f] of (e.boss ? [293.66, 440, 587.33, 880] : [440, 587.33]).entries()) tone('triangle', f, f * 0.998, 0.18, 1.4, i * 0.14); },
  won: () => { for (const [i, f] of [293.66, 349.23, 440, 587.33, 698.46, 880].entries()) tone('triangle', f, f, 0.16, 2.2, i * 0.2); }, over: () => { tone('sine', 146.8, 73, 0.4, 2.4); tone('triangle', 220, 207, 0.12, 2, 0.3); },
  cue: () => tone('triangle', 1180, 1170, 0.12, 0.12),
  pick: () => tone('triangle', 700, 690, 0.08, 0.08),
  learnt: () => { for (const [i, f] of [784, 988, 1319].entries()) tone('triangle', f, f, 0.1, 0.28, i * 0.07); },
  feat: () => { hiss(2200, 8200, 1.4, 0.1, 0.5, 0.05); for (const [i, f] of [587.33, 880, 1174.66, 1479.98].entries()) { tone('triangle', f, f, 0.13, i === 3 ? 1.5 : 0.5, i * 0.085); tone('sine', f * 2, f * 2, 0.05, 0.9, i * 0.085); } },   // достижение: короткий перезвон вверх
  item: (e = {}) => { if (e.id === 'mon') { for (let i = 0; i < Math.min(6, 1 + e.n / 3); i++) tone('triangle', 2500 + (i % 3) * 310, 2440 + (i % 3) * 300, 0.06, 0.22, i * 0.055); return; } for (const [i, f] of [880, 1174.7].entries()) tone('triangle', f, f, 0.13, 0.4, i * 0.09); }, quest: (e) => { for (const [i, f] of (e.what === 'done' ? [440, 587.33, 698.46, 880] : [587.33, 698.46]).entries()) tone('triangle', f, f * 0.998, 0.13, 1.1, i * 0.12); },
  eat: () => { for (const d of [0, 0.17, 0.34]) hiss(1400, 700, 2, 0.12, 0.07, d); }, heal: () => { for (const [i, f] of [523.25, 659.25, 880].entries()) tone('sine', f, f, 0.12, 0.5, i * 0.07); }, rice: () => SFX.item(), lift: () => { for (const [i, f] of [293.66, 440, 587.33, 880].entries()) tone('triangle', f, f, 0.13, 0.6, i * 0.08); },
  hen: (e) => { const f = 620 + Math.random() * 160; for (let i = 0; i < (e.got ? 5 : 3); i++) tone('sawtooth', f * (i === (e.got ? 4 : 2) ? 1.5 : 1), f * 0.7, 0.07, i === (e.got ? 4 : 2) ? 0.22 : 0.07, i * 0.1); hiss(1800, 900, 2, 0.08, 0.2); },   // кудахчет, а пойманная возмущается дольше
  plop: (e) => { tone('sine', e.big ? 300 : 420, e.big ? 90 : 160, 0.2, 0.16); hiss(900, 2600, 1, e.big ? 0.4 : 0.16, e.big ? 0.5 : 0.2, 0.04); }, bite: (e) => { if (e.deep) { tone('sine', 520, 130, 0.3, 0.2); hiss(700, 2400, 1, 0.3, 0.3); tone('triangle', 1180, 1170, 0.12, 0.14, 0.05); } else tone('sine', 460, 320, 0.1, 0.1); },
  // праздник: барабан и мелодия танца, домик с данго, лавки, светлячки и салют
  taiko: (e) => { sample('drum', 1, { vol: e.good ? 0.95 : 0.6, rate: e.good ? 1 : 0.84, wet: 0.3 }, 'don'); if (!e.good) tone('square', 170, 120, 0.05, 0.12, 0.03); },
  tick: (e) => { const k = (e.n || 0) - 8, c = DANCE[k]; if (k % 2 === 0) sample('drum', 1, { vol: k < 0 ? 0.5 : 0.16, wet: 0.1 }, k % 8 ? 'ka' : 'ton'); if (k < 0 || !c || c === '.') return; const d = parseInt(c, 36), f = hz(64 + MODES.yo[d % 5] + 12 * Math.floor(d / 5)); tone('sine', f * 0.97, f, 0.13, 0.36); tone('triangle', f * 2, f * 2, 0.035, 0.22); tone('triangle', f / 2, f / 2, 0.12, 0.3); },
  clack: () => { for (const i of [0, 1, 2]) tone('square', 640 - i * 90, 470, 0.09 - i * 0.02, 0.05, i * 0.085); }, thud: () => { tone('sine', 150, 55, 0.3, 0.12); hiss(500, 200, 0.8, 0.12, 0.08); }, serve: () => { for (const [i, f] of [880, 1318.5].entries()) tone('triangle', f, f, 0.12, 0.4, i * 0.09); },
  rip: () => { hiss(2600, 900, 2.4, 0.4, 0.2); hiss(5200, 1500, 1.6, 0.2, 0.12, 0.05); }, toss: () => hiss(700, 1700, 1.3, 0.24, 0.2), shy: () => { tone('sine', 1300, 520, 0.05, 0.4); hiss(4000, 1200, 2, 0.07, 0.3); }, glow: () => { for (const [i, f] of [1318.5, 1760, 2093].entries()) tone('sine', f, f * 1.01, 0.05, 0.5, i * 0.06); },
  lamps: (e) => { for (const [i, f] of (e.full ? [440, 587.33, 739.99, 880, 1174.66] : [587.33, 739.99]).entries()) tone('triangle', f, f, 0.11, e.full ? 1.2 : 0.5, i * 0.08); hiss(400, 2600, 1, e.full ? 0.2 : 0.1, 0.4); },
  knead: (e) => { hiss(600, 180, 0.8, 0.34, 0.1); tone('sine', e.good ? 190 : 120, e.good ? 90 : 80, 0.34, 0.12); if (e.good) tone('triangle', 784, 780, 0.06, 0.14, 0.03); }, oops: () => { tone('triangle', 330, 311, 0.12, 0.12); tone('triangle', 247, 208, 0.12, 0.24, 0.11); }, shoo: () => hiss(900, 3000, 1.1, 0.34, 0.15),
  baa: (e) => { const f = e.goat ? 430 : 230; for (let i = 0; i < 7; i++) tone('sawtooth', f * (1 + 0.05 * (i % 2)), f * 0.94, 0.075 - i * 0.007, 0.075, i * 0.066); }, huff: () => { for (const i of [0, 0.62, 1.24]) { hiss(420, 900, 1, 0.24, 0.28, i); hiss(900, 340, 1, 0.3, 0.3, i + 0.28); } },
  whistle: () => { tone('sine', 620, 2300, 0.045, 1.5); hiss(1400, 5200, 5, 0.05, 1.5); }, fizz: () => { hiss(5200, 800, 1.2, 0.2, 1.1); tone('sine', 420, 120, 0.06, 0.8); },
  salute: (e) => { const k = Math.min(1.3, 0.55 + 0.4 * (e.n || 1)); tone('sine', 92, 27, 0.85 * k, 0.95, 0.04); hiss(1100, 90, 0.6, 0.62 * k, 0.9, 0.04); hiss(260, 90, 0.7, 0.3 * k, 2.2, 0.3); duck(0.5, 0.4); }, crackle: (e) => { for (let i = 0; i < 9 * (e.n || 1); i++) hiss(3200 + Math.random() * 4200, 2200, 4, 0.05 + Math.random() * 0.07, 0.035, Math.random() * 1.1); },
  coin: () => { for (const i of [0, 1, 2]) tone('triangle', 2700 - i * 260, 2600 - i * 260, 0.05, 0.16, i * 0.06); }, spot: () => { for (const [i, f] of [392, 587.33, 783.99].entries()) tone('sine', f, f, 0.12, 0.9, i * 0.1); },
  gift: () => SFX.boon(), join: () => SFX.won(), rest: () => { for (const [i, f] of [349.23, 440, 587.33].entries()) tone('sine', f, f, 0.14, 1.6, i * 0.16); }, kindle: () => { hiss(400, 3000, 1, 0.3, 0.4); tone('sine', 660, 880, 0.12, 0.9); },
  lit: (e) => { const [id, key] = themeOf('', e.id, true), k = 2 ** ((PIECES[id].root + key - 50) / 12); hiss(200, 5000, 0.7, 0.6, 1.2); for (const [i, f] of [146.8, 220, 293.66, 440, 587.33, 739.99, 880].entries()) tone('triangle', f * k, f * k, 0.15, 3 - i * 0.2, 0.25 + i * 0.13); },   // большой фонарь: светлое трезвучие в той же тональности, в какой сейчас вступит песня места
  bell: (e) => { const f = 98 + e.n * 12; for (const [k, v, d] of [[1, 0.5, 5], [2.01, 0.24, 3.6], [2.76, 0.18, 2.6], [5.4, 0.08, 1.2]]) tone('sine', f * k, f * k * 0.997, v, d); hiss(900, 200, 0.8, 0.3, 0.1); },
  forge: (e) => { sample('parry', 5, { vol: e.good ? 0.7 : 0.4, rate: e.good ? 0.66 : 0.92, wet: 0.35 }); if (e.good) tone('sine', 392, 389, 0.16, 1.4); }, turn: () => { tone('square', 150, 96, 0.16, 0.14); hiss(700, 260, 0.2, 0.22, 1.4); tone('triangle', 420, 520, 0.12, 0.16, 0.16); }, scorch: () => { hiss(2600, 900, 0.5, 0.3, 1.2); tone('sawtooth', 300, 140, 0.24, 0.08); },
  gale: () => { hiss(200, 1500, 0.8, 0.45, 2.4); hiss(500, 260, 1.4, 0.25, 2.2, 0.3); }, jingle: () => { for (let i = 0; i < 9; i++) tone('triangle', 2300 + Math.random() * 1500, 2200, 0.07, 0.3, i * 0.05); }, alarm: () => { tone('square', 620, 930, 0.07, 0.12); tone('square', 930, 920, 0.06, 0.14, 0.12); }, go: () => hiss(300, 900, 0.7, 0.2, 0.7), swap: () => { hiss(900, 4200, 1.4, 0.25, 0.16); tone('triangle', 1320, 1310, 0.08, 0.3); }, page: () => hiss(2500, 5200, 2, 0.22, 0.14), talk: () => tone('sine', 520, 505, 0.05, 0.05),
  warn: () => sample('glint', 3, { vol: 0.2, wet: 0.2 }),
  creak: () => { for (let i = 0; i < 6; i++) tone('sine', 1500 + Math.random() * 500, 2300 + Math.random() * 500, 0.09, 0.09, i * 0.1 + Math.random() * 0.03); sample('step', STEPS, { vol: 0.6 }, 'wood', 1); SFX.alarm(); },
  shine: (e) => { const low = e.final === 'night'; for (const [i, f] of (low ? [146.83, 155.56, 220] : [146.83, 220, 293.66, 369.99, 440, 587.33, 739.99]).entries()) tone('triangle', f, f, 0.13, low ? 3.5 : 4 - i * 0.3, i * 0.16); sample('drum', 1, { vol: 0.4, wet: 0.4 }, 'bon'); },
  wave: () => { tone('sine', 82, 60, 0.7, 0.9); tone('sine', 82, 60, 0.6, 0.9, 0.35); },
  die: (e) => { sample('fallen', 3, { vol: e.boss ? 0.9 : 0.5, at: e.boss ? 0.35 : 0.12, rate: e.boss ? 0.8 : 1 }); if (e.boss) SFX.broke(); if (e.hero) { tone('sine', 110, 40, 0.7, 1.6); sample('drum', 1, { vol: 0.5, rate: 0.75, wet: 0.5 }, 'bon'); duck(0.3, 1.2); } },
};
/** Откуда слушаем: точка, на которую смотрит камера, и её поворот. */
export function listen(x, z, yaw) { ear.x = x; ear.z = z; ear.yaw = yaw; }
/** Всё, что сыграет fn, прозвучит из точки (x, z): тише вдали, левее или правее. */
function from(x, z, vol, fn) {
  const dx = x - ear.x, dz = z - ear.z, g = ctx.createGain(); g.gain.value = vol * Math.max(0.12, Math.min(1, 1.25 - Math.hypot(dx, dz) / 22)); let end = g;
  if (ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = Math.max(-0.7, Math.min(0.7, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / 13)); g.connect(end); } end.connect(lines.sfx); dest = g; try { fn(); } finally { dest = lines.sfx; }
}
const crowd = new Map();   // одинаковых звуков разом — не больше трёх
/** Звук события боя. who — вид героини, если ударила она. */
export function play(e, who) {
  if (!ctx || muted || ctx.state !== 'running' || !SFX[e.type]) return; const t = ctx.currentTime, c = crowd.get(e.type); if (c && t - c.t < 0.05) { if (++c.n > 3) return; } else crowd.set(e.type, { t, n: 1 });
  if (e.x === undefined || e.hero) SFX[e.type](e, who); else from(e.x, e.z, 1, () => SFX[e.type](e, who));
}
/** Шаг по земле surface. vol — чей он: свой громче, чужой тише. heavy — тяжёлая поступь. */
const FOOT = { water: 0.38, grass: 0.38, dirt: 0.52, stone: 0.58, wood: 0.7, snow: 0.3, mud: 0.54, sand: 0.34, gravel: 0.38, mat: 0.7 };
export function step(surface, { x, z, run = false, vol = 1, heavy = false }) {
  if (!ctx || muted || ctx.state !== 'running') return;
  from(x, z, vol, () => sample('step', STEPS, { vol: FOOT[surface] * (run ? 1.25 : 0.8) * (0.85 + Math.random() * 0.3), rate: heavy ? 0.78 : 1, wet: surface === 'stone' || surface === 'wood' ? 0.12 : 0.03 }, surface, run ? 1 : 0));
}

// ---------------------------------------------------------------- музыка и то, что слышно вокруг
const AROUND = {
  town: () => { for (const i of [0, 0.5]) sample('drum', 1, { vol: 0.05, at: i, wet: 0.8 }, 'cho'); hiss(300, 620, 0.8, 0.04, 2.2, 0.4); }, castle: () => { hiss(160, 380, 1.1, 0.09, 3.2); if (Math.random() < 0.4) tone('sine', 1700, 2300, 0.012, 0.12, 1.2); }, rooms: () => { for (const i of [0, 1.1]) tone('sine', 1250, 780, 0.03, 0.07, i); },
  harbor: () => { hiss(260, 520, 0.6, 0.08, 2.6); if (Math.random() < 0.3) tone('sine', 196, 194, 0.05, 2.4, 0.8); }, pass: () => hiss(240, 900, 1.6, 0.08, 2.8), snow: () => { for (const i of [0, 0.3, 0.7]) tone('sine', 1760 + Math.random() * 900, 1750, 0.014, 0.5, i); }, theatre: () => { for (let i = 0; i < 4; i++) tone('triangle', 2300 + i * 340, 2280, 0.018, 0.4, i * 0.11); },
  meadow: () => { if (Math.random() < 0.5) { const f = 3900 + Math.random() * 500; for (let i = 0; i < 7; i++) tone('triangle', f, f * 0.98, 0.012, 0.05, i * 0.07); } else for (const i of [0, 0.58, 0.87]) sample('drum', 1, { vol: 0.04, at: i, wet: 0.9 }, 'ton'); }, den: () => { for (let i = 0; i < 3; i++) hiss(1800 + Math.random() * 1500, 900, 3, 0.05, 0.05, Math.random() * 0.6); },
  misoka: () => { if (Math.random() < 0.5) for (let i = 0; i < 6; i++) tone('triangle', 3100 + (i % 2) * 420, 3080, 0.012, 0.22, i * 0.16); else sample('drum', 1, { vol: 0.07, wet: 0.9 }, 'don'); }, slope: () => { hiss(200, 700, 1.4, 0.06, 2.6); if (Math.random() < 0.3) tone('sine', 420, 380, 0.02, 0.5, 0.9); }, stairs: () => tone('sine', 110, 109, 0.09, 4.5), peak: () => hiss(240, 1100, 1.8, 0.1, 3.2),
  estate: () => hiss(300, 700, 0.6, 0.05, 2.4), plain: () => hiss(420, 1500, 0.7, 0.07, 1.8), hollow: () => hiss(180, 420, 1.2, 0.09, 3), temple: () => tone('sine', 98, 97, 0.08, 4), garden: () => { tone('sine', 1500 + Math.random() * 900, 900, 0.03, 0.09); tone('sine', 1900, 1200, 0.02, 0.07, 0.12); },
  swamp: () => { const f = 130 + Math.random() * 90; for (let i = 0; i < 3; i++) tone('square', f, f * 0.8, 0.025, 0.07, i * 0.13); }, village: () => { for (const i of [0, 0.42]) { tone('triangle', 1650, 1600, 0.02, 0.25, i); hiss(3000, 1500, 3, 0.03, 0.04, i); } },
};
/** mood — '' (покой), 'battle' или 'boss'; place — место истории, lit — горит ли его фонарь. Вызывать каждый кадр. */
export function musicTick(mood = '', place = '', lit = false) {
  if (!music || ctx.state !== 'running') return; music.tick(mood, place, lit); if (!mood && AROUND[place] && Math.random() < 0.0035) AROUND[place]();
}
export const nowPlaying = () => music && music.now, nowBar = () => music && music.bar;   // для проверок
export const sounds = Object.keys(SFX), used = () => [...bank.keys()];   // тоже: какие звуки бывают и какие куски уже пригодились
