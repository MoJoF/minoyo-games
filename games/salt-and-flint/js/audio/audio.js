// Звук и музыка игры: связывает события матча, таблицу звуков, накал боя и библиотеку студии.
import { BUILDINGS, UNITS } from '../data/rules.js';
import { cool, createHeat, songOf, stoke } from './heat.js';
import { createMaster } from './studio/mixer.js';
import { createPlayer } from './studio/player.js';
import { compileSong } from './studio/score.js';
import { createSounds } from './studio/sounds.js';
import { CHATTER, LOOPS, TABLE } from './table.js';

const EVENTS = ['battle:hit', 'battle:shot', 'battle:deflect', 'battle:blast', 'battle:crash', 'battle:death', 'building:placed', 'building:done', 'building:lost', 'building:hurt',
  'economy:hunger', 'people:came', 'people:left', 'people:unhappy', 'army:tired', 'side:fell', 'bot:says', 'ui:refused', 'ui:ordered', 'ui:selected'];
const MINE = { 'building:placed': 'place', 'building:hurt': 'alarm', 'economy:hunger': 'hunger', 'people:came': 'came', 'people:left': 'left', 'people:unhappy': 'left', 'army:tired': 'hunger' };
const ANYONE = { 'side:fell': 'fell', 'bot:says': 'message', 'ui:refused': 'refuse', 'ui:ordered': 'order', 'ui:selected': 'select' };
const VOICES = 16, BURST = 6, DEFAULT_MUSIC = 6;

/**
 * Откуда и как громко слышно точку экрана.
 * @param {number} sx - Точка по горизонтали, в тех же единицах, что и w.
 * @param {number} sy - Точка по вертикали.
 * @param {number} w - Ширина экрана.
 * @param {number} h - Высота экрана.
 * @returns {{ vol: number, pan: number }|null} null, если дальше половины экрана за краем.
 */
export function earAt(sx, sy, w, h) {
  const dx = (sx - w / 2) / (w / 2), dy = (sy - h / 2) / (h / 2), far = Math.max(Math.abs(dx), Math.abs(dy));
  return far > 2 ? null : { vol: far <= 1 ? 1 : 1 - (far - 1) * 0.75, pan: Math.max(-1, Math.min(1, dx)) * 0.7 };
}

/**
 * Что должно прозвучать на событие матча.
 * @param {string} event - Имя события шины.
 * @param {object} e - Данные события.
 * @param {{ me: number, friend: (side: number) => boolean }} who - Своя сторона и кто считается своим на слух.
 * @returns {{ name: string, at?: number[], heat?: number, far?: number }|null} at: место, без слуха там молчит; far: громкость, если место не слышно; heat: вклад в накал.
 */
export function cueOf(event, e = {}, { me, friend }) {
  const mine = e.side === me, at = [e.x, e.y];
  if (ANYONE[event]) return { name: ANYONE[event] };
  if (MINE[event]) return mine ? { name: MINE[event] } : null;
  if (event === 'battle:shot') {
    const gun = e.stone ? 'mortar' : !UNITS[e.kind] ? 'turret' : e.kind === 'iskra' ? 'twin' : e.heavy ? 'plasma' : 'shot';
    return { name: friend(e.side) ? gun : `foe${gun[0].toUpperCase()}${gun.slice(1)}`, at, heat: e.stone ? 0.8 : e.heavy ? 0.4 : 0.25 };
  }
  if (event === 'battle:hit') return { name: e.building ? (e.melee ? 'metal' : 'wall') : e.melee ? 'blade' : 'hit', at, heat: e.melee ? 0.2 : 0.1 };
  if (event === 'battle:deflect') return { name: 'deflect', at, heat: 0.12 };
  if (event === 'battle:blast') return { name: 'blast', at, heat: 1.5 };
  if (event === 'battle:crash') return { name: 'crash', at, heat: 0.8 };
  if (event === 'battle:death') return { name: mine ? 'lost' : 'down', at, heat: 0.4 };
  if (event === 'building:done') return mine && !BUILDINGS[e.kind]?.line ? { name: 'built' } : null;
  if (event === 'building:lost') return e.kind === 'road' ? null : { name: e.razed ? 'raze' : 'collapse', at, heat: e.razed ? 0 : 1.2, far: mine ? 0.5 : 0 };
  return null;
}

const level = (v) => (Math.max(0, Math.min(10, v)) / 10) ** 1.6;
const lengthOf = (song) => { try { return song ? compileSong(song).seconds : 0; } catch (error) { console.warn('Звук: песня не читается', error); return 0; } };

/**
 * Звук игры. Договор в ROADMAP.md.
 * @param {{ sound?: number, music?: number }} set - Настройки, громкости 0–10. Читаются при start() и apply().
 * @param {Record<string, object>} songs - menu, calm, night, battle, win, lose.
 * @returns {object} start, apply, scene, play, listen, beat, sleep.
 */
export function createAudio(set, songs = {}) {
  let ctx = null, failed = false, asleep = false, music = null, effects = null, player = null, now = '', heat = createHeat(), lengths = {}, tokens = BURST, filled = 0;
  const banks = new Map(), warmed = new Set(), loops = [];

  const bank = (name) => { if (!banks.has(name)) banks.set(name, createSounds(ctx, effects, { [name]: TABLE[name] })); return banks.get(name); };

  function play(name, o = {}) {
    if (!ctx || !set.sound || !TABLE[name]) return false;
    const chatter = CHATTER.has(name);
    if (chatter) { const t = ctx.currentTime; tokens = Math.min(BURST, tokens + (t - filled) * VOICES); filled = t; if (tokens < 1) return false; }
    const played = bank(name).play(name, o); if (played && chatter) tokens--;
    return played;
  }

  function ambience() {
    const want = now === 'match' && set.sound > 0 && LOOPS.every((n) => warmed.has(n));
    if (want && !loops.length) for (const name of LOOPS) loops.push(bank(name).loop(name));
    else if (!want) for (const stop of loops.splice(0)) stop();
  }

  function song(key, o) { if (songs[key]) player.play(songs[key], o); else player.stop(o?.fade); }

  function enter() {
    if (!player) return;
    ambience();
    if (now === 'match') { player.tension(heat.layer, 0.1); const key = songOf(heat); if (key) song(key, { fade: 2 }); else player.stop(2); return; }
    if (!now) return;
    player.tension(3, 0.1);
    if (now === 'menu') song('menu', { fade: 2 }); else if (songs[now]) song(now, { fade: 0.6, once: true }); else { player.stop(0.6); play(now); }
  }

  /** Буферы считаются по одному имени за раз, чтобы не подвесить кадр. */
  function warm(queue) {
    const name = queue.shift(); if (!name) return;
    bank(name).warm(); warmed.add(name); if (LOOPS.includes(name)) ambience();
    setTimeout(warm, 20, queue);
  }

  function apply() {
    if (!ctx) return;
    music.gain.value = level(set.music ?? DEFAULT_MUSIC) * 0.8; effects.gain.value = level(set.sound ?? 0) * 0.75; ambience();
  }

  function start() {
    if (failed || asleep) return;
    if (!ctx) {
      try {
        ctx = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
        const master = createMaster(ctx); music = ctx.createGain(); effects = ctx.createGain(); music.connect(master.input); effects.connect(master.input);
        player = createPlayer(ctx, music); apply(); enter(); setTimeout(warm, 0, Object.keys(TABLE));
      } catch (error) { failed = true; ctx = null; player = null; console.warn('Звук недоступен:', error); return; }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});   // без действия игрока браузер откажет, разбудит следующее
  }

  return {
    start, apply, play,
    scene(name) {
      if (name === now) return; now = name;
      if (name === 'match') { heat = createHeat(); lengths = { calm: lengthOf(songs.calm), night: lengthOf(songs.night) }; }
      enter();
    },
    /** friend(side) необязателен: кого из сторон слышно как своих. */
    listen(bus, { me, ear, friend = (side) => side === me }) {
      const offs = EVENTS.map((event) => bus.on(event, (data) => {
        const cue = cueOf(event, data, { me, friend }); if (!cue) return;
        if (!cue.at) { play(cue.name); return; }
        const heard = ear(...cue.at);
        if (heard && cue.heat) heat = stoke(heat, cue.heat * heard.vol);
        if (heard) play(cue.name, heard); else if (cue.far) play(cue.name, { vol: cue.far });
      }));
      return () => { for (const off of offs) off(); };
    },
    beat(seconds) {
      if (now !== 'match' || !(seconds > 0)) return;
      const was = heat; heat = cool(heat, Math.min(1, seconds), lengths); if (!player) return;
      if (heat.layer !== was.layer) player.tension(heat.layer, 3);
      const key = songOf(heat); if (key === songOf(was)) return;
      if (key) song(key, { fade: key === 'battle' ? 1 : 4 }); else player.stop(3);
    },
    sleep(on) {
      asleep = !!on; if (!ctx) return;
      (asleep ? ctx.suspend() : ctx.resume()).catch(() => {});
    },
  };
}
