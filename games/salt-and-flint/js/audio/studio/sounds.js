// Звуки игры: готовые рецепты для renderSound и их разновидности. Рецепт описан в dsp.js.
// Один звук в игре лучше держать в трёх-четырёх разновидностях: vary меняет высоту, длину и зерно шума, и выстрелы не стучат одинаково.
import { renderSound } from './dsp.js';
import { seeded } from './random.js';

const hiss = (o) => ({ wave: 'noise', ...o }), high = (from, to) => ({ type: 'high', from, to: to ?? from }), low = (from, to, q) => ({ type: 'low', from, to: to ?? from, q }), band = (from, to, q = 0.8) => ({ type: 'band', from, to: to ?? from, q });

export const SOUNDS = {
  ui: {
    click: { vol: 0.5, layers: [{ wave: 'square', duty: 0.25, from: 1400, to: 900, time: 0.035 }] }, hover: { vol: 0.25, layers: [{ wave: 'triangle', from: 1100, time: 0.03 }] }, confirm: { vol: 0.5, layers: [{ wave: 'square', duty: 0.25, from: 660, time: 0.08 }, { wave: 'square', duty: 0.25, from: 990, at: 0.07, time: 0.14 }] },
    cancel: { vol: 0.45, layers: [{ wave: 'square', duty: 0.25, from: 620, to: 360, time: 0.12 }] }, refuse: { vol: 0.5, layers: [{ wave: 'square', from: 150, time: 0.09 }, { wave: 'square', from: 130, at: 0.11, time: 0.13 }] }, open: { vol: 0.4, layers: [{ wave: 'triangle', from: 420, to: 880, time: 0.12 }, hiss({ time: 0.1, vol: 0.2, filter: high(3000, 9000) })] },
    coin: { vol: 0.45, layers: [{ wave: 'square', duty: 0.25, from: 988, time: 0.07 }, { wave: 'square', duty: 0.25, from: 1319, at: 0.06, time: 0.3 }] }, level: { vol: 0.5, layers: [523, 659, 784, 1047].map((from, i) => ({ wave: 'square', duty: 0.25, from, at: i * 0.07, time: i === 3 ? 0.4 : 0.1 })) }, alarm: { vol: 0.55, layers: [0, 0.24, 0.48].map((at) => ({ wave: 'square', duty: 0.3, from: 620, to: 880, at, time: 0.2, hold: 0.1 })) },
    message: { vol: 0.4, layers: [{ wave: 'sine', from: 880, time: 0.09 }, { wave: 'sine', from: 1175, at: 0.1, time: 0.18 }] },
  },
  gun: {
    blaster: { vol: 0.6, layers: [{ wave: 'square', duty: 0.3, dutyTo: 0.1, from: 1900, to: 260, bend: 2.5, time: 0.14, curve: 1.6 }, hiss({ time: 0.03, vol: 0.4, filter: high(3500) })] }, twin: { vol: 0.55, layers: [0, 0.055].flatMap((at) => [{ wave: 'square', duty: 0.2, from: 2400, to: 420, bend: 2.5, at, time: 0.09, curve: 1.6 }, hiss({ at, time: 0.02, vol: 0.4, filter: high(4000) })]) },
    plasma: { vol: 0.8, drive: 1.6, layers: [{ wave: 'sawtooth', from: 320, to: 70, bend: 2, time: 0.34, filter: low(4000, 300, 3) }, { wave: 'sine', from: 900, to: 120, bend: 3, time: 0.2, vol: 0.6, fm: { ratio: 2.1, index: 0.7, to: 0 } }, hiss({ time: 0.12, vol: 0.4, filter: band(1800, 500) })] },
    turret: { vol: 0.75, drive: 1.4, layers: [{ wave: 'square', duty: 0.4, from: 900, to: 110, bend: 3, time: 0.17 }, hiss({ time: 0.06, vol: 0.6, filter: band(2200, 900) }), { wave: 'sine', from: 160, to: 60, time: 0.12, vol: 0.7 }] }, mortar: { vol: 0.95, drive: 2, layers: [{ wave: 'sine', from: 190, to: 38, bend: 3, time: 0.42 }, hiss({ time: 0.3, vol: 0.6, filter: low(1800, 200) }), { wave: 'sawtooth', from: 500, to: 1500, at: 0.05, time: 0.4, vol: 0.12, filter: band(1200, 3000) }] },
    pistol: { vol: 0.8, drive: 2, layers: [hiss({ time: 0.12, curve: 3, filter: low(6000, 700) }), { wave: 'sine', from: 220, to: 60, time: 0.09 }] },
  },
  blade: {
    ignite: { vol: 0.55, layers: [{ wave: 'sawtooth', from: 70, to: 150, time: 0.42, a: 0.06, hold: 0.12, vib: { rate: 24, depth: 0.5 }, filter: low(500, 2600, 2) }, hiss({ time: 0.3, a: 0.05, vol: 0.3, filter: high(2000, 7000) })] }, hum: { vol: 0.28, loop: 0.2, layers: [{ wave: 'sawtooth', from: 98, time: 2.2, a: 0.001, hold: 2.19, vib: { rate: 5, depth: 0.12 }, filter: low(700, 700, 1) }, { wave: 'sine', from: 196, time: 2.2, a: 0.001, hold: 2.19, vol: 0.3 }] },
    swing: { vol: 0.5, layers: [{ wave: 'sawtooth', from: 130, to: 210, time: 0.16, a: 0.04, vib: { rate: 14, depth: 1.2 }, filter: low(900, 2400, 2) }, hiss({ time: 0.14, a: 0.04, vol: 0.25, filter: band(900, 3200) })] }, hit: { vol: 0.65, drive: 1.6, layers: [{ wave: 'sawtooth', from: 340, to: 90, bend: 2, time: 0.2, ring: 73 }, hiss({ time: 0.16, vol: 0.7, filter: high(2600, 6000) }), { wave: 'crackle', from: 900, time: 0.24, vol: 0.8 }] },
    deflect: { vol: 0.6, layers: [{ wave: 'square', duty: 0.15, from: 900, to: 2900, bend: 2, time: 0.12 }, { wave: 'sine', from: 2300, time: 0.22, vol: 0.5, curve: 3, ring: 310 }, hiss({ time: 0.05, vol: 0.5, filter: high(5000) })] },
  },
  blast: {
    small: { vol: 0.85, drive: 2, layers: [hiss({ time: 0.35, curve: 2.6, filter: low(5000, 260) }), { wave: 'sine', from: 150, to: 38, bend: 2, time: 0.3 }] }, big: { vol: 1, drive: 3, layers: [hiss({ time: 1.1, curve: 2.4, filter: low(4200, 110) }), { wave: 'sine', from: 110, to: 26, bend: 2, time: 0.9, vol: 1.2 }, { wave: 'crackle', from: 300, at: 0.2, time: 0.9, vol: 0.4 }] },
    chip: { vol: 0.75, crush: { bits: 5, hold: 3 }, layers: [hiss({ hold8: 10, time: 0.5, curve: 1.8 }), { wave: 'steps', from: 180, to: 40, time: 0.3 }] }, charge: { vol: 0.5, layers: [0, 0.16, 0.3, 0.42, 0.52, 0.6].map((at, i) => ({ wave: 'square', duty: 0.25, from: 1200 + i * 90, at, time: 0.05 })) }, fall: { vol: 0.8, drive: 1.6, layers: [hiss({ time: 0.9, a: 0.02, curve: 1.8, filter: low(1500, 150) }), ...[0.05, 0.18, 0.27, 0.41, 0.55].map((at, i) => ({ wave: 'sine', from: 130 - i * 12, to: 45, at, time: 0.16, vol: 0.7 }))] },
    spark: { vol: 0.5, layers: [{ wave: 'crackle', from: 1800, time: 0.2 }, hiss({ time: 0.05, vol: 0.4, filter: high(6000) })] },
  },
  hit: {
    metal: { vol: 0.55, layers: [{ wave: 'square', from: 780, time: 0.16, vol: 0.5, curve: 3.4, ring: 1310 }, hiss({ time: 0.03, filter: high(3500) })] }, concrete: { vol: 0.6, layers: [hiss({ time: 0.09, curve: 3, filter: band(900, 400) }), { wave: 'sine', from: 170, to: 80, time: 0.07 }] }, body: { vol: 0.55, layers: [hiss({ time: 0.07, filter: low(1400, 400) }), { wave: 'triangle', from: 240, to: 110, time: 0.08 }] },
    shield: { vol: 0.5, layers: [{ wave: 'sine', from: 520, to: 700, time: 0.24, vib: { rate: 38, depth: 0.7 } }, hiss({ time: 0.06, vol: 0.4, filter: high(4500) })] }, down: { vol: 0.5, layers: [{ wave: 'square', duty: 0.3, from: 420, to: 70, bend: 1.6, time: 0.3, curve: 1.6 }, hiss({ time: 0.14, vol: 0.3, filter: low(1800, 300) })] },
  },
  work: {
    place: { vol: 0.6, layers: [hiss({ time: 0.08, filter: low(1600, 400) }), { wave: 'sine', from: 200, to: 80, time: 0.12 }, { wave: 'square', duty: 0.25, from: 700, at: 0.06, time: 0.05, vol: 0.25 }] }, built: { vol: 0.5, layers: [330, 440, 659].map((from, i) => ({ wave: 'square', duty: 0.25, from, at: i * 0.09, time: i === 2 ? 0.28 : 0.09 })) }, hammer: { vol: 0.35, layers: [{ wave: 'square', from: 1150, time: 0.06, ring: 870, curve: 3 }, hiss({ time: 0.02, vol: 0.5, filter: high(3000) })] },
    drill: { vol: 0.35, layers: [{ wave: 'sawtooth', from: 110, to: 160, time: 0.5, a: 0.05, hold: 0.3, vib: { rate: 40, depth: 1 }, filter: band(900, 1300) }] }, power: { vol: 0.5, layers: [{ wave: 'sawtooth', from: 60, to: 420, bend: 0.6, time: 0.7, a: 0.05, hold: 0.4, filter: low(400, 3000, 2) }] }, off: { vol: 0.5, layers: [{ wave: 'sawtooth', from: 420, to: 40, bend: 1.6, time: 0.8, hold: 0.3, filter: low(3000, 200, 2) }] },
  },
  place: {
    rain: { vol: 0.4, loop: 0.8, layers: [hiss({ time: 6.8, a: 0.001, hold: 6.79, vol: 0.4, filter: band(5200, 5200, 0.5) }), { wave: 'crackle', from: 90, time: 6.8, a: 0.001, hold: 6.79, vol: 0.7, filter: high(1500) }] }, city: { vol: 0.35, loop: 1, layers: [hiss({ brown: true, time: 9, a: 0.001, hold: 8.99, filter: low(260) }), { wave: 'sine', from: 55, time: 9, a: 0.001, hold: 8.99, vol: 0.25, am: { rate: 0.22, depth: 0.5 } }, { wave: 'sawtooth', from: 110, to: 104, at: 2, time: 4, a: 1.5, curve: 1, vol: 0.05, filter: low(400) }] }, wind: { vol: 0.35, loop: 1, layers: [hiss({ time: 9, a: 0.001, hold: 8.99, vol: 0.6, filter: band(420, 700, 2), am: { rate: 0.22, depth: 0.7 } })] },
    neon: { vol: 0.2, loop: 0.3, layers: [{ wave: 'sawtooth', from: 100, time: 3.3, a: 0.001, hold: 3.29, filter: band(1800, 1800, 3) }, { wave: 'crackle', from: 14, time: 3.3, a: 0.001, hold: 3.29, vol: 0.6 }] },
  },
};
/** Рецепт по имени 'gun.blaster'. */
export function soundOf(path) { const [group, name] = path.split('.'), r = SOUNDS[group]?.[name]; if (!r) throw new Error(`нет звука «${path}»`); return r; }

/**
 * Разновидность звука: чуть другая высота, длина и шум.
 * @param {object} recipe - Рецепт.
 * @param {number|string} seed - Зерно.
 * @param {number} [much] - Насколько сильно менять, 1 это примерно полтора полутона.
 * @returns {object} Новый рецепт.
 */
export function vary(recipe, seed, much = 1) {
  const rnd = seeded(seed), up = 2 ** (((rnd() - 0.5) * 3 * much) / 12), long = 1 + (rnd() - 0.5) * 0.16 * much;
  return { ...recipe, seed: Math.floor(rnd() * 1e6), layers: recipe.layers.map((l) => ({ ...l, ...(l.from && l.wave !== 'crackle' ? { from: l.from * up, ...(l.to ? { to: l.to * up } : {}) } : {}), at: (l.at ?? 0) * long, time: (l.time ?? 0.2) * long, ...(l.hold ? { hold: l.hold * long } : {}) })) };
}

/**
 * Набор звуков для игры: считает буферы при первом обращении и играет их, не давая одинаковым звучать слишком часто.
 * @param {AudioContext} ctx - Живой контекст.
 * @param {AudioNode} out - Ползунок громкости звуков.
 * @param {Record<string, { use: string|object, vol?: number, gap?: number, many?: number, most?: number }>} table - Имя в игре: use рецепт или путь 'gun.blaster', gap наименьшая пауза в мс, many сколько разновидностей, most сколько может звучать разом.
 * @returns {{ play: Function, loop: Function }}
 */
export function createSounds(ctx, out, table) {
  const ready = new Map(), last = new Map(), busy = new Map(); let turn = 0;
  const buffer = (name, k) => { const key = `${name}${k}`; if (!ready.has(key)) { const r = typeof table[name].use === 'string' ? soundOf(table[name].use) : table[name].use, data = renderSound(k ? vary(r, key) : r, ctx.sampleRate), b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.getChannelData(0).set(data); ready.set(key, b); } return ready.get(key); };
  function start(name, { vol = 1, pan = 0, loop = false } = {}) { const s = ctx.createBufferSource(), g = ctx.createGain(), rule = table[name]; s.buffer = buffer(name, loop ? 0 : turn++ % (rule.many ?? 1)); s.loop = loop; g.gain.value = (rule.vol ?? 1) * vol; let tail = s.connect(g); if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); tail = tail.connect(p); } tail.connect(out); s.start(); return { s, g }; }
  return {
    /** Играет звук. pan от -1 до 1 откуда он слышен. Возвращает false, если такой звук прозвучал только что. */
    play(name, o) { const rule = table[name], now = performance.now(); if (!rule || ctx.state !== 'running' || now - (last.get(name) ?? -1e9) < (rule.gap ?? 40) || (busy.get(name) ?? 0) >= (rule.most ?? 6)) return false; last.set(name, now); busy.set(name, (busy.get(name) ?? 0) + 1); start(name, o).s.onended = () => busy.set(name, busy.get(name) - 1); return true; },
    /** Начинает звук по кругу, возвращает функцию, которая его плавно гасит. */
    loop(name, o) { const { s, g } = start(name, { ...o, loop: true }), level = g.gain.value; g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 1.5); return (fade = 1) => { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, fade / 4); s.stop(ctx.currentTime + fade); }; },
    /** Готовит буферы заранее, чтобы первый выстрел не запнулся. */
    warm() { for (const name of Object.keys(table)) for (let k = 0; k < (table[name].many ?? 1); k++) buffer(name, k); },
  };
}
