// Композитор: по короткому заданию сочиняет целую пьесу. Результат это обычная партитура: её можно играть сразу или править руками.
import { FILLS } from './rhythm.js';
import { writeMelody } from './melody.js';
import { pick, seeded } from './random.js';
import { parseChords } from './score.js';
import { STYLES } from './styles.js';
import { parseKey, PROGRESSIONS } from './theory.js';

/**
 * Сочиняет песню.
 * @param {object} brief - Задание.
 * @param {string} brief.style - Имя из STYLES.
 * @param {number|string} [brief.seed] - Зерно: то же зерно даёт ту же песню.
 * @param {string} [brief.key] - Основной тон: 'F#'. Лад выберет гармония.
 * @param {number} [brief.bpm] - Темп.
 * @param {number} [brief.minutes] - Сколько примерно длится один круг.
 * @param {string} [brief.title] - Название.
 * @param {string} [brief.theme] - Своя мелодия главного раздела ступенями или нотами. Так у разных песен игры получается общая тема.
 * @param {string} [brief.main] - Имя гармонии главного раздела из PROGRESSIONS.
 * @returns {object} Песня в записи score.js.
 */
export function compose({ style, seed = 1, key, bpm, minutes = 1.6, title, theme, main }) {
  const rule = STYLES[style]; if (!rule) throw new Error(`не знаю стиль «${style}», есть: ${Object.keys(STYLES).join(', ')}`);
  const rnd = seeded(`${style}${seed}`), beats = rule.beats ?? 4, first = PROGRESSIONS[main ?? pick(rnd, rule.main)], mode = first.mode, tonic = key ?? pick(rnd, rule.keys), home = `${tonic} ${mode}`, tempo = bpm ?? Math.round(rule.bpm[0] + rnd() * (rule.bpm[1] - rule.bpm[0]));
  const role = (list) => pick(rnd, list), tracks = Object.fromEntries(Object.entries(rule.tracks).map(([id, list]) => [id, { ...role(list) }])), plays = Object.fromEntries(Object.entries(rule.plays).map(([id, list]) => [id, role(list)]));
  // контраст берём из гармоний того же лада, иначе раздел звучит как другая песня; если таких нет, меняем лад честно
  const contrast = (names) => { const same = names.filter((n) => PROGRESSIONS[n].mode === mode && PROGRESSIONS[n] !== first), p = PROGRESSIONS[same.length ? role(same) : role(names)]; return { chords: p.bars, ...(p.mode === mode ? {} : { key: `${tonic} ${p.mode}` }) }; };
  const wide = (text) => { const n = text.split('|').length; return n < 4 ? Array.from({ length: 4 / n }, () => text).join(' | ') : text; }, eight = (text) => `${wide(text)} | ${wide(text)}`, other = contrast(rule.other), quiet = contrast(rule.calm);
  const sing = (chords, own, o = {}) => { const scale = parseKey(own ?? home), harmony = parseChords(scale, chords, beats); return writeMelody(rnd, { key: rule.scale ? parseKey(`${tonic} ${rule.scale}`) : scale, harmony, bars: chords.split('|').length, beats, ...rule.lead, ...o }); };
  const fill = pick(rnd, Object.keys(FILLS).filter((f) => f !== 'breath')), a = eight(first.bars), b = eight(other.chords), c = wide(quiet.chords), tune = theme ?? sing(a), drums = (level, over = {}) => ({ groove: rule.drums[level], ...over });
  const parts = {
    intro: { chords: wide(first.bars), pad: { ...plays.pad, vel: [0.5, 0.9] }, arp: { ...plays.arp, vel: [0.3, 0.8] }, drums: drums(0, { fill }) },
    a: { chords: a, pad: plays.pad, arp: plays.arp, bass: plays.bass, lead: tune, drums: drums(1, { fill }) },
    a2: { chords: a, pad: '=a', arp: '=a', bass: '=a', lead: sing(a, undefined, { density: rule.lead.density + 0.4 }), bell: rule.plays.bell ? plays.bell : { arp: 'random', step: 1, gate: 1.5, mask: 'x...x.x.', center: 76, size: 3, vel: 0.7 }, drums: drums(2, { fill }) },
    b: { ...other, chords: b, pad: '=a', arp: plays.arp.arp ? { ...plays.arp, ...(role([true, false]) ? { center: (plays.arp.center ?? 60) + 5 } : {}) } : '=a', bass: rule.plays.bass.length > 1 ? role(rule.plays.bass) : '=a', lead: sing(b, other.key, { range: rule.lead.range.map((m) => m + 2) }), drums: drums(2, { fill }) },
    rest: { ...quiet, chords: c, pad: { ...plays.pad, vel: 0.8 }, bell: { arp: 'wave', step: 1, gate: 1.6, mask: 'x.xx.x..', center: 74, size: 3 }, bass: { bass: 'R---------------', low: plays.bass.low ?? 33 }, drums: drums(0, { fill }) },
  };
  if (!rule.plays.bell) delete parts.a.bell; const bar = (beats * 60) / tempo, size = { intro: 4, a: 8, a2: 8, b: 8, rest: 4 }; let form = rule.form.split(' '); const long = () => form.slice(1).reduce((s, n) => s + size[n], 0) * bar;
  while (long() > minutes * 60 * 1.25 && form.length > 5) form.splice(-1, 1); while (long() < minutes * 60 * 0.8) form = [...form, ...rule.form.split(' ').slice(1)];
  return { title: title ?? `${rule.title} №${seed}`, style, bpm: tempo, beats, key: home, seed, ...(rule.swing ? { swing: rule.swing, swingGrid: rule.swingGrid ?? 0.5 } : {}), mix: structuredClone(rule.mix), tracks, parts, form: form.join(' '), loop: 'a' };
}

/** Записывает песню текстом модуля: чтобы сохранить сочинённое в файл и править дальше. */
export function printSong(name, song) {
  const word = (k) => (/^[a-z_$][\w$]*$/i.test(k) ? k : `'${k}'`), flat = (v) => (Array.isArray(v) ? `[${v.map(flat).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${word(k)}: ${flat(x)}`).join(', ')} }` : typeof v === 'string' ? (v.includes("'") ? JSON.stringify(v) : `'${v}'`) : String(v));
  const { tracks, parts, ...head } = song, rows = (o, pad) => Object.entries(o).map(([k, v]) => `${pad}${word(k)}: ${flat(v)},`).join('\n');
  return `export const ${name} = {\n${rows(head, '  ')}\n  tracks: {\n${rows(tracks, '    ')}\n  },\n  parts: {\n${Object.entries(parts).map(([k, v]) => `    ${word(k)}: {\n${rows(v, '      ')}\n    },`).join('\n')}\n  },\n};\n`;
}
