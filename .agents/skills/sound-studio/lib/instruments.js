// Инструменты. Только данные: как по ним звучит нота, знает synth.js.
//
// osc: генераторы [{ wave, oct октава, semi полутона, cents подстройка, vol }]; wave это sine, triangle, sawtooth, square или имя из TIMBRES.
// uni: { n, cents, wide } хор из n расстроенных копий каждого генератора; noise: громкость шума в атаке, noiseTime его длина, noiseCut его частота.
// amp: [подъём, спад, уровень, затухание] в секундах, уровень от 0 до 1.
// cut, q: срез и острота фильтра; env: на сколько герц его открывает огибающая fenv [подъём, спад, уровень]; track: от 0 до 1, насколько срез идёт за высотой ноты; type: вид фильтра.
// lfo: { rate, cut герц, cents, amp от 0 до 1, delay } медленное дрожание. fm: { ratio, index, decay, floor } частотная модуляция: колокол, электропиано, металл.
// glide: секунд скольжения от прошлой ноты. gain: выравнивает громкость между инструментами по замеру: при vol 1 линия баса или щипка даёт −25 LUFS, мелодии −24, аккорда из четырёх голосов около −24. range: удобный диапазон [низ, верх]. kind: на что похож, для подбора замены.

/** Свои волны: громкость гармоник по порядку. */
export const TIMBRES = {
  pulse25: Array.from({ length: 24 }, (_, i) => Math.sin((i + 1) * Math.PI * 0.25) * 2 / ((i + 1) * Math.PI)), pulse12: Array.from({ length: 28 }, (_, i) => Math.sin((i + 1) * Math.PI * 0.125) * 2.4 / ((i + 1) * Math.PI)),
  soft: [1, 0.32, 0.12, 0.05, 0.02], organ: [1, 0.8, 0.5, 0.4, 0, 0.3, 0, 0.25], reed: [0.6, 0.2, 0.7, 0.1, 0.4, 0.05, 0.2, 0, 0.1], glass: [1, 0, 0.12, 0, 0.3, 0, 0, 0.08], vox: [0.7, 1, 0.55, 0.25, 0.12, 0.3, 0.16, 0.05, 0.03], brass: [0.8, 1, 0.8, 0.62, 0.5, 0.34, 0.24, 0.16, 0.1, 0.06], string: [1, 0.55, 0.42, 0.3, 0.26, 0.18, 0.14, 0.1, 0.08, 0.06, 0.05],
};
const saw = 'sawtooth', sq = 'square', tri = 'triangle';

export const INSTRUMENTS = {
  // ------------------------------------------------------------ бас
  subBass: { kind: 'bass', osc: [{ wave: 'sine' }, { wave: tri, vol: 0.25, oct: 1 }], amp: [0.006, 0.2, 0.85, 0.08], gain: 0.11, range: [24, 50] },
  sawBass: { kind: 'bass', osc: [{ wave: saw }, { wave: sq, oct: -1, vol: 0.5 }], amp: [0.004, 0.18, 0.7, 0.07], cut: 260, q: 3, env: 1500, fenv: [0.003, 0.16, 0.15], track: 0.3, gain: 0.14, range: [26, 55] },
  acidBass: { kind: 'bass', osc: [{ wave: saw }], amp: [0.003, 0.14, 0.6, 0.05], cut: 300, q: 12, env: 2400, fenv: [0.002, 0.13, 0.05], track: 0.4, glide: 0.05, gain: 0.13, range: [28, 60] },
  reeseBass: { kind: 'bass', osc: [{ wave: saw, cents: -14 }, { wave: saw, cents: 14 }, { wave: 'sine', oct: -1, vol: 0.7 }], amp: [0.01, 0.2, 0.9, 0.12], cut: 520, q: 1.5, lfo: { rate: 0.23, cut: 260 }, gain: 0.093, range: [26, 50] },
  growlBass: { kind: 'bass', osc: [{ wave: saw }, { wave: 'pulse25', cents: 9 }], fm: { ratio: 0.5, index: 0.9, decay: 0.3, floor: 0.35 }, amp: [0.004, 0.2, 0.75, 0.06], cut: 420, q: 4, env: 1800, fenv: [0.01, 0.2, 0.3], gain: 0.12, range: [26, 52] },
  chipBass: { kind: 'bass', osc: [{ wave: tri }, { wave: sq, vol: 0.16 }], amp: [0.002, 0.05, 0.9, 0.02], gain: 0.1, range: [28, 60] },
  uprightBass: { kind: 'bass', osc: [{ wave: tri }, { wave: 'soft', vol: 0.5 }], noise: 0.18, noiseTime: 0.03, noiseCut: 900, amp: [0.006, 0.5, 0.18, 0.12], cut: 700, q: 0.8, env: 900, fenv: [0.004, 0.2, 0.1], gain: 0.14, range: [28, 55] },
  // ------------------------------------------------------------ тянущиеся аккорды
  warmPad: { kind: 'pad', osc: [{ wave: saw }, { wave: tri, oct: -1, vol: 0.4 }], uni: { n: 3, cents: 12, wide: 0.8 }, amp: [0.7, 0.8, 0.8, 1.4], cut: 900, q: 0.8, lfo: { rate: 0.12, cut: 260 }, track: 0.2, gain: 0.091, range: [40, 80] },
  neonPad: { kind: 'pad', osc: [{ wave: saw }, { wave: 'pulse25', cents: 5, vol: 0.7 }], uni: { n: 3, cents: 17, wide: 1 }, amp: [0.35, 0.9, 0.75, 1.1], cut: 1300, q: 1.6, env: 900, fenv: [0.8, 1.6, 0.4], lfo: { rate: 0.09, cut: 380 }, gain: 0.084, range: [40, 82] },
  choirPad: { kind: 'pad', osc: [{ wave: 'vox' }, { wave: 'vox', oct: 1, vol: 0.25 }], uni: { n: 3, cents: 10, wide: 0.9 }, noise: 0.02, noiseTime: 0.4, noiseCut: 3000, amp: [0.5, 0.6, 0.85, 1.2], cut: 2200, q: 0.6, lfo: { rate: 4.8, cents: 5, delay: 0.6 }, gain: 0.081, range: [45, 80] },
  glassPad: { kind: 'pad', osc: [{ wave: 'glass' }, { wave: 'sine', oct: 1, vol: 0.3, cents: 6 }], uni: { n: 2, cents: 8, wide: 1 }, amp: [0.9, 1.2, 0.7, 2], lfo: { rate: 0.3, amp: 0.25 }, gain: 0.062, range: [50, 92] },
  darkPad: { kind: 'pad', osc: [{ wave: saw, oct: -1 }, { wave: saw, cents: 11 }, { wave: 'sine', oct: -1, vol: 0.6 }], amp: [0.9, 1, 0.9, 1.6], cut: 420, q: 2.2, lfo: { rate: 0.07, cut: 190 }, gain: 0.042, range: [32, 66] },
  strings: { kind: 'pad', osc: [{ wave: 'string' }], uni: { n: 4, cents: 13, wide: 0.9 }, amp: [0.22, 0.4, 0.85, 0.5], cut: 3200, q: 0.5, lfo: { rate: 5.3, cents: 7, delay: 0.35 }, gain: 0.094, range: [43, 88] },
  organ: { kind: 'pad', osc: [{ wave: 'organ' }, { wave: 'sine', oct: -1, vol: 0.4 }], amp: [0.02, 0.1, 0.95, 0.14], lfo: { rate: 6.2, cents: 4, amp: 0.08 }, gain: 0.05, range: [40, 84] },
  // ------------------------------------------------------------ щипки и клавиши
  neonPluck: { kind: 'pluck', osc: [{ wave: saw }, { wave: sq, vol: 0.4, cents: 7 }], uni: { n: 2, cents: 9, wide: 0.6 }, amp: [0.002, 0.24, 0.0, 0.12], cut: 500, q: 2.4, env: 3600, fenv: [0.002, 0.17, 0.02], track: 0.5, gain: 0.26, range: [48, 92] },
  softPluck: { kind: 'pluck', osc: [{ wave: tri }, { wave: 'soft', oct: 1, vol: 0.2 }], amp: [0.004, 0.5, 0.0, 0.3], cut: 1400, q: 0.7, env: 1600, fenv: [0.002, 0.2, 0.1], gain: 0.2, range: [45, 90] },
  harp: { kind: 'pluck', osc: [{ wave: 'soft' }, { wave: 'sine', oct: 1, vol: 0.25 }], noise: 0.08, noiseTime: 0.02, noiseCut: 3500, amp: [0.002, 1.1, 0.0, 0.6], gain: 0.12, range: [40, 96] },
  guitar: { kind: 'pluck', osc: [{ wave: 'string' }, { wave: 'string', cents: 4, vol: 0.5 }], noise: 0.16, noiseTime: 0.018, noiseCut: 2600, amp: [0.002, 0.9, 0.0, 0.25], cut: 900, q: 1, env: 2600, fenv: [0.002, 0.28, 0.05], track: 0.4, gain: 0.14, range: [40, 84] },
  koto: { kind: 'pluck', osc: [{ wave: 'string' }, { wave: 'glass', vol: 0.35, oct: 1 }], noise: 0.2, noiseTime: 0.012, noiseCut: 4200, amp: [0.001, 0.75, 0.0, 0.2], cut: 1300, q: 1.6, env: 4200, fenv: [0.001, 0.14, 0.04], gain: 0.15, range: [45, 90] },
  electricPiano: { kind: 'keys', osc: [{ wave: 'sine' }, { wave: 'sine', oct: 1, vol: 0.12 }], fm: { ratio: 1, index: 0.9, decay: 0.7, floor: 0.12 }, noise: 0.05, noiseTime: 0.012, noiseCut: 5200, amp: [0.003, 1.5, 0.12, 0.35], lfo: { rate: 4.6, amp: 0.14 }, gain: 0.087, range: [40, 88] },
  feltPiano: { kind: 'keys', osc: [{ wave: tri }, { wave: 'soft', vol: 0.4, cents: 3 }], noise: 0.12, noiseTime: 0.03, noiseCut: 1100, amp: [0.006, 1.3, 0.05, 0.4], cut: 1100, q: 0.5, env: 900, fenv: [0.004, 0.3, 0.1], track: 0.3, gain: 0.08, range: [36, 88] },
  // ------------------------------------------------------------ колокола
  bell: { kind: 'bell', osc: [{ wave: 'sine' }], fm: { ratio: 3.5, index: 2.4, decay: 0.6, floor: 0.1 }, amp: [0.002, 1.6, 0.0, 0.8], gain: 0.065, range: [60, 100] },
  musicBox: { kind: 'bell', osc: [{ wave: 'sine' }, { wave: 'sine', oct: 2, vol: 0.18 }], fm: { ratio: 5, index: 0.6, decay: 0.1, floor: 0 }, amp: [0.001, 0.9, 0.0, 0.5], gain: 0.097, range: [64, 100] },
  gong: { kind: 'bell', osc: [{ wave: 'sine' }, { wave: 'sine', semi: 7, cents: 31, vol: 0.4 }], fm: { ratio: 1.41, index: 3.2, decay: 2.2, floor: 0.4 }, amp: [0.01, 3.6, 0.0, 2], gain: 0.072, range: [30, 60] },
  // ------------------------------------------------------------ мелодия
  neonLead: { kind: 'lead', osc: [{ wave: saw }, { wave: sq, oct: -1, vol: 0.35 }], uni: { n: 3, cents: 11, wide: 0.5 }, amp: [0.012, 0.25, 0.75, 0.22], cut: 1800, q: 1.8, env: 2200, fenv: [0.01, 0.35, 0.3], track: 0.4, lfo: { rate: 5.4, cents: 14, delay: 0.3 }, glide: 0.04, gain: 0.15, range: [55, 90] },
  razorLead: { kind: 'lead', osc: [{ wave: saw }, { wave: 'pulse12', cents: 8 }], amp: [0.004, 0.2, 0.8, 0.09], cut: 2600, q: 3, env: 2600, fenv: [0.004, 0.2, 0.35], lfo: { rate: 6, cents: 18, delay: 0.22 }, glide: 0.03, gain: 0.11, range: [52, 88] },
  whistle: { kind: 'lead', osc: [{ wave: 'sine' }, { wave: tri, vol: 0.18 }], noise: 0.05, noiseTime: 0.12, noiseCut: 2600, amp: [0.05, 0.2, 0.85, 0.18], lfo: { rate: 5.2, cents: 16, delay: 0.25 }, glide: 0.05, gain: 0.089, range: [60, 92] },
  flute: { kind: 'lead', osc: [{ wave: 'soft' }], noise: 0.1, noiseTime: 0.16, noiseCut: 2200, amp: [0.06, 0.2, 0.85, 0.16], cut: 2600, q: 0.5, lfo: { rate: 4.9, cents: 9, amp: 0.1, delay: 0.3 }, gain: 0.099, range: [60, 91] },
  reed: { kind: 'lead', osc: [{ wave: 'reed' }], amp: [0.04, 0.2, 0.85, 0.12], cut: 2400, q: 0.9, lfo: { rate: 5.4, cents: 10, delay: 0.3 }, gain: 0.12, range: [52, 84] },
  brass: { kind: 'lead', osc: [{ wave: 'brass' }], uni: { n: 3, cents: 9, wide: 0.6 }, amp: [0.05, 0.25, 0.8, 0.16], cut: 900, q: 0.9, env: 2600, fenv: [0.07, 0.4, 0.5], lfo: { rate: 5, cents: 6, delay: 0.4 }, gain: 0.22, range: [40, 80] },
  // ------------------------------------------------------------ приставка
  chipLead: { kind: 'lead', osc: [{ wave: sq }], amp: [0.002, 0.08, 0.7, 0.03], lfo: { rate: 6, cents: 16, delay: 0.18 }, gain: 0.094, range: [55, 96] },
  chipThin: { kind: 'lead', osc: [{ wave: 'pulse12' }], amp: [0.002, 0.1, 0.65, 0.03], gain: 0.25, range: [55, 100] },
  chipArp: { kind: 'pluck', osc: [{ wave: 'pulse25' }], amp: [0.001, 0.12, 0.15, 0.03], gain: 0.55, range: [48, 100] },
  chipPad: { kind: 'pad', osc: [{ wave: 'pulse25' }, { wave: tri, oct: -1, vol: 0.6 }], amp: [0.03, 0.2, 0.6, 0.12], lfo: { rate: 5, cents: 6 }, gain: 0.089, range: [45, 84] },
  // ------------------------------------------------------------ удары аккордом
  neonStab: { kind: 'stab', osc: [{ wave: saw }, { wave: saw, oct: 1, vol: 0.35 }], uni: { n: 4, cents: 18, wide: 1 }, amp: [0.004, 0.3, 0.2, 0.18], cut: 700, q: 1.4, env: 3400, fenv: [0.003, 0.26, 0.1], gain: 0.23, range: [48, 84] },
  orchHit: { kind: 'stab', osc: [{ wave: 'brass' }, { wave: 'string', oct: 1, vol: 0.6 }, { wave: saw, oct: -1, vol: 0.5 }], noise: 0.3, noiseTime: 0.07, noiseCut: 1500, amp: [0.004, 0.45, 0.1, 0.2], cut: 3000, q: 0.6, gain: 0.13, range: [40, 76] },
};
