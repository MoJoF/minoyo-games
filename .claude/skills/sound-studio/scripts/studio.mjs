// Звукозаписывающая студия из командной строки.
//
//   studio.mjs styles                                   какие есть стили, инструменты, наборы и звуки
//   studio.mjs compose <стиль> [зерно] [key=F#] [bpm=90] [minutes=2] [name=night] [main=neon]     сочинить песню и напечатать модуль
//   studio.mjs check <файл песен.js>                    проверить запись и разобрать мелодии, без браузера
//   studio.mjs report <файл песен.js> [имя,имя] [layer=3] [target=-20]   замерить песни в Chrome: каждый раздел по разу, по четыре песни разом
//   studio.mjs wav <файл песен.js> <папка> [имя,имя]    сохранить песни целиком в WAV
//   studio.mjs sounds [out=папка]                       замерить все звуки библиотеки, с out сохранить WAV
//   studio.mjs copy <папка игры>                        положить библиотеку в игру: js/audio/studio/
//   studio.mjs desk [порт]                              включить пульт: сервер и адрес страницы
//
// В файле песен каждый экспорт с полями tracks и parts считается песней.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { measure, verdict } from '../lib/analyze.js';
import { compose, printSong } from '../lib/compose.js';
import { critique } from '../lib/critique.js';
import { DRUMS, KITS } from '../lib/drums.js';
import { renderSound } from '../lib/dsp.js';
import { INSTRUMENTS } from '../lib/instruments.js';
import { toWav } from '../lib/render.js';
import { FILLS, GROOVES } from '../lib/rhythm.js';
import { checkSong } from '../lib/score.js';
import { SOUNDS } from '../lib/sounds.js';
import { STYLES } from '../lib/styles.js';
import { CHORDS, MODES, PROGRESSIONS } from '../lib/theory.js';

const HERE = fileURLToPath(new URL('..', import.meta.url)), ROOT = resolve(HERE, '../../..'), TINY = new URL('../../tiny-game/scripts/', import.meta.url), PORT = 8161;
const [cmd, ...rest] = process.argv.slice(2), opts = Object.fromEntries(rest.filter((a) => /^[a-z]+=/.test(a)).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])), args = rest.filter((a) => !/^[a-z]+=/.test(a));
const songsOf = async (file) => Object.entries(await import(pathToFileURL(resolve(file)))).filter(([, s]) => s?.tracks && s?.parts), pct = (v) => `${Math.round(v * 100)}%`.padStart(4);

/** Печатает замечания к записи; возвращает false, если есть ошибки. */
function review(name, song) {
  const { errors, warnings, facts } = checkSong(song), notes = facts ? critique(song) : [];
  console.log(`${errors.length ? '✖' : '✔'} ${name}: ${song.title}, ${song.key}, ${song.bpm} уд/мин${facts ? `, ${Math.round(facts.seconds)} с, круг ${Math.round(facts.loop)} с, нот ${facts.notes}, генераторов до ${facts.voices}` : ''}`);
  for (const e of errors) console.log(`    ошибка: ${e}`); for (const w of [...warnings, ...notes]) console.log(`    замечание: ${w}`); return !errors.length;
}

const commands = {
  async styles() {
    for (const [k, s] of Object.entries(STYLES)) console.log(`${k.padEnd(10)} ${s.title}: ${s.about}. ${s.bpm.join('–')} уд/мин`); const kinds = Object.groupBy(Object.entries(INSTRUMENTS), ([, p]) => p.kind); console.log('\nИнструменты'); for (const [k, l] of Object.entries(kinds)) console.log(`  ${k}: ${l.map(([n]) => n).join(', ')}`);
    console.log(`\nНаборы ударных: ${Object.keys(KITS).join(', ')}\nУдарные: ${DRUMS.join(', ')}\nРисунки: ${Object.keys(GROOVES).join(', ')}\nСбивки: ${Object.keys(FILLS).join(', ')}\nГармонии: ${Object.entries(PROGRESSIONS).map(([k, p]) => `${k} (${p.mode}: ${p.bars}, ${p.mood})`).join('; ')}\nЛады: ${Object.keys(MODES).join(', ')}\nАккорды: ${Object.keys(CHORDS).map((c) => c || 'мажор').join(' ')}\n\nЗвуки`); for (const [g, l] of Object.entries(SOUNDS)) console.log(`  ${g}: ${Object.keys(l).join(', ')}`);
  },
  async compose() { const { name = 'song', ...o } = opts, song = compose({ style: args[0], seed: Number(args[1] ?? 1), ...o, ...(o.bpm ? { bpm: Number(o.bpm) } : {}), ...(o.minutes ? { minutes: Number(o.minutes) } : {}) }); console.log(printSong(name, song)); },
  async check() { const songs = await songsOf(args[0]); if (!songs.length) throw new Error('в файле нет песен'); if (!songs.map(([n, s]) => review(n, s)).every(Boolean)) process.exitCode = 1; },
  async report() {
    const { list, url } = await choose(1); await inChrome(async (b) => {
      console.log('песня             LUFS   пик  перепад ширина   саб  низ тело сред ясн возд');
      const rows = await b.eval(`(async()=>{const m=await import(${JSON.stringify(url)}),{renderSong}=await import('../lib/render.js'),{measure}=await import('../lib/analyze.js'),jobs=${JSON.stringify(list.map(([n]) => n))},out={};
        const one=async(n)=>{const s=m[n],form=[...new Set(Array.isArray(s.form)?s.form:s.form.trim().split(/\\s+/))],B=await renderSong({...s,form,loop:null},{rate:24000,layer:${Number(opts.layer ?? 3)},tail:1});out[n]=measure([B.getChannelData(0),B.getChannelData(1)],24000)};
        const work=async()=>{for(let n;(n=jobs.shift());)await one(n)};await Promise.all([work(),work(),work(),work()]);return out})()`);
      for (const [name, song] of list) { const m = rows[name], notes = [...verdict(m, { target: Number(opts.target ?? -20) }), ...critique(song)]; console.log(`${name.padEnd(16)} ${m.lufs.toFixed(1).padStart(6)} ${m.peak.toFixed(2).padStart(5)} ${m.swing.toFixed(1).padStart(6)}дБ ${m.width.toFixed(2).padStart(5)}  ${m.bands.map(pct).join(' ')}${notes.map((n) => `\n    ${n}`).join('')}`); }
    });
  },
  async wav() {
    const { list, url } = await choose(2); mkdirSync(args[1], { recursive: true }); await inChrome(async (b) => {
      for (const [name] of list) {
        const n = await b.eval(`(async()=>{const m=await import(${JSON.stringify(url)}),r=await import('../lib/render.js'),B=await r.renderSong(m[${JSON.stringify(name)}]);window.__w=r.toWav([B.getChannelData(0),B.getChannelData(1)],44100);return __w.length})()`), bytes = Buffer.alloc(n);
        for (let i = 0; i < n; i += 3e6) Buffer.from(await b.eval(`(()=>{const s=__w.subarray(${i},${i}+3e6);let t='';for(let j=0;j<s.length;j+=32768)t+=String.fromCharCode(...s.subarray(j,j+32768));return btoa(t)})()`), 'base64').copy(bytes, i);
        writeFileSync(join(args[1], `${name}.wav`), bytes); console.log(`${join(args[1], `${name}.wav`)}, ${(n / 1e6).toFixed(1)} МБ`);
      }
    });
  },
  async sounds() { if (opts.out) mkdirSync(opts.out, { recursive: true }); for (const [g, l] of Object.entries(SOUNDS)) for (const [n, r] of Object.entries(l)) { const d = renderSound(r), m = measure([d], 44100); console.log(`${`${g}.${n}`.padEnd(16)} ${m.seconds.toFixed(2)} с, пик ${m.peak.toFixed(2)}, полосы ${m.bands.map(pct).join(' ')}`); if (opts.out) writeFileSync(join(opts.out, `${g}-${n}.wav`), toWav([d], 44100)); } },
  async copy() { const to = join(resolve(args[0]), 'js/audio/studio'); mkdirSync(to, { recursive: true }); const files = ['arp', 'drums', 'dsp', 'instruments', 'mixer', 'player', 'random', 'render', 'rhythm', 'score', 'sounds', 'synth', 'theory'].map((f) => `${f}.js`); for (const f of files) copyFileSync(join(HERE, 'lib', f), join(to, f)); console.log(`Скопировано ${files.length} файлов в ${to}. Впиши их в /sw.js:\n${files.map((f) => `  '/${relative(ROOT, to).replaceAll('\\', '/')}/${f}',`).join('\n')}`); },
  async desk() { const site = await serve(Number(args[0] ?? PORT)); console.log(`Пульт: ${site.url}/.claude/skills/sound-studio/desk/\nПесни игры: добавь к адресу ?songs=/games/<игра>/js/audio/songs.js\nОстановить: Ctrl+C`); },
};
/** Песни из файла: все или названные через запятую. Песню с ошибкой в записи не берёт и говорит почему. */
async function choose(at) {
  const only = args[at]?.split(','), list = (await songsOf(args[0])).filter(([n]) => !only || only.includes(n)).filter(([n, s]) => { if (!checkSong(s).errors.length) return true; review(n, s); process.exitCode = 1; return false; }); return { list, url: `/${relative(ROOT, resolve(args[0])).replaceAll('\\', '/')}` };
}
/** Открывает страницу студии в Chrome без окна, выполняет работу и всё за собой закрывает. */
async function inChrome(work) {
  const site = await serve(), { open } = await import(new URL('browser.mjs', TINY)), b = await open({ url: `${site.url}/.claude/skills/sound-studio/desk/`, port: 9461 });
  try { await work(b); const wrong = b.errors.filter((e) => !/favicon/.test(e)); if (wrong.length) { console.log('ошибки страницы:', wrong); process.exitCode = 1; } } finally { await b.close(); site.stop(); }
}
/** Поднимает статический сервер репозитория. */
async function serve(port = PORT) {
  const p = spawn(process.execPath, [fileURLToPath(new URL('serve.mjs', TINY)), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((ok, no) => { p.stdout.once('data', ok); p.once('exit', () => no(new Error(`порт ${port} занят`))); }); return { url: `http://127.0.0.1:${port}`, stop: () => p.kill() };
}

if (!commands[cmd]) { console.log(`Команды: ${Object.keys(commands).join(', ')}. Подробности в начале ${basename(fileURLToPath(import.meta.url))}`); process.exitCode = 1; } else await commands[cmd]();
