// Almost: главный файл. Связывает мир (sim.js), экран (gl.js), звук (audio.js), управление (input.js), меню и сеть.
import { TEXT } from '../texts.js';
import { LEVELS } from './levels/index.js';
import { act, BACK, createWorld, DT, FADE, HEROES, mapOf, promptOf, step, target, walk } from './sim.js';
import { cellOf, floorAt, ray, sees } from './map.js';
import { clamp, heading, lerp, smooth, turn } from './math.js';
import { createRenderer } from './gl.js';
import { advance, calm } from './rig.js';
import { boxes, flicker, inSight, sprites, torches } from './scene.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createMenu } from './menu.js';
import { createNet } from './net.js';
import { cast, hear, pack, roll, SNAP, TELL, tell, unpack } from './coop.js';
import * as snd from './audio.js';
import { fresh, load, readSave, store } from './saves.js';
import { createCardWindow } from '../../card/window.js';

const $ = (id) => document.getElementById(id), canvas = $('game'), hudRoot = $('hud'), save = load(), inp = createInput(canvas); let R = null;
try { R = createRenderer(canvas); } catch (e) { console.error(e); }
if (!R) { $('fail').textContent = TEXT.fail; $('fail').hidden = false; }

let g = null, time = 0, prev = 0, ghost = null, pulse = null;   // g — идущая игра; ghost — вид за меню
const hud = createHud(hudRoot, inp), one = (list, n = Math.random() * 1000) => list[Math.floor(n) % list.length], persist = () => store(save);
const lobby = { heroes: {}, wish: {} };

// ---------------------------------------------------------------- игра: начало и конец
function enter(w, host) {
  const m = mapOf(w.lv, w.seed), L = LEVELS[w.lv], p = w.pl.find((q) => q.id === myId()); if (!p) return; if (!g || g.m !== m) R.setLevel(m, L.look);
  g = { w, m, L, host, me: p.id, acc: 0, n: 0, yaw: p.a, pitch: 0, low: 0, li: 0, tp: p.tp, px: p.x, pz: p.z, fy: p.y, eye: 1.6, bob: 0, sd: 0, side: 1, fear: 0, dark: 1, open: 2.2, at: new Map(), out: [], beat: 0, far: 8, shout: new Map(), told: new Set(), wantLock: true, ended: false };
  hud.clear(); hudRoot.hidden = false; menu.hide(); inp.clear(); inp.playing = true; inp.lock(); const T = TEXT.levels[L.id]; if (!w.tries) hud.card(T.name, T.lead); const solo = w.pl.length === 1;
  const tips = [['move', TEXT.tips.move[inp.dev]], ['run', TEXT.tips.run], ['light', TEXT.tips.light]]; if (!solo) tips.push(['call', TEXT.tips.call]); for (const [k, t] of tips) tip(k, t); save.played = true; persist();
  if (!w.tries && host) w.ev.push({ type: 'say', by: w.pl[Math.floor(Math.random() * w.pl.length)].id, key: 'start', n: Math.floor(Math.random() * 1000), late: 1 });
}
/** Подсказка, которую показываем один раз за всё время. */
function tip(k, text) { if (save.tips.includes(k)) return; save.tips.push(k); persist(); hud.tip(text); }
const myId = () => (net.room ? net.you : 1), inNet = () => !!net.room, seed = () => Math.floor(Math.random() * 2 ** 31) + 1;
function solo(lv) { snd.startAudio(); built(lv, () => enter(createWorld(lv, seed(), [{ id: 1, hero: save.hero }]), true)); }
/** Большой уровень строится пару секунд: сначала показываем надпись, потом занимаемся делом. */
function built(lv, go) { if (!LEVELS[lv].free) { go(); return; } if (g) leaveGame(); menu.show('wait'); setTimeout(go, 60); }
function leaveGame() { g = null; hudRoot.hidden = true; hud.clear(); inp.playing = false; inp.unlock(); beatOff(); }
function quit() { leaveNet(); leaveGame(); menu.show('title'); }
function pause() { if (!g || g.ended) return; inp.playing = false; inp.clear(); inp.unlock(); hudRoot.hidden = true; menu.show('pause'); }
function resume() { if (!g) return; menu.hide(); hudRoot.hidden = false; inp.clear(); inp.playing = true; g.wantLock = true; inp.lock(); }
/** Уровень пройден: запоминаем и показываем итог. */
function finish() {
  const { w, L } = g; g.ended = true; inp.playing = false; inp.unlock(); save.open = Math.max(save.open, Math.min(10, w.lv + 2)); const sec = Math.round(w.t); if (!save.best[L.id] || sec < save.best[L.id]) save.best[L.id] = sec; persist(); const r = { id: L.id, time: sec, calm: !w.en.length, got: w.pl.reduce((a, p) => a + (p.got || 0), 0) + (g.lostBefore || 0), last: w.lv + 1 >= LEVELS.length || (inNet() && !g.host) }, lv = w.lv;
  g.after = () => { leaveGame(); app.nextLevel = lv + 1; menu.show('end', r); };
}
function again(tries) { const { w } = g, lost = (g.lostBefore || 0) + w.pl.reduce((a, p) => a + (p.got || 0), 0); const n = createWorld(w.lv, w.seed, w.pl.map((p) => ({ id: p.id, hero: p.hero })), tries); n.pl.forEach((p) => { p.away = w.pl.find((q) => q.id === p.id).away; }); enter(n, true); g.lostBefore = lost; if (inNet()) net.say(pack(g.w, [])); }

// ---------------------------------------------------------------- сеть
const net = createNet({
  room(oldHost, came) {
    if (inNet() && net.isHost) { lobby.heroes = cast(lobby.heroes, net.players, lobby.wish); if (g && !g.ended) { if (!g.host) { g.host = true; const h = me(); if (h) hud.note(TEXT.hud.hostGone(TEXT.heroes[h.hero].name)); } for (const [k, who] of roll(g.w, net.players, lobby.heroes)) hud.note(TEXT.hud[k](TEXT.heroes[who].name)); } tellLobby(); }
    else if (g && net.players.find((p) => p.id === net.host)?.away) hud.note(TEXT.hud.hostAway);
    if (!lobby.heroes[net.you] || !net.isHost) net.say({ k: 'hero', hero: save.hero }); if (!g) { if (menu.at === 'net' || menu.at === 'room') menu.show('room'); } else if (came) hud.note(TEXT.hud.came(TEXT.heroes[me()?.hero || save.hero].name));
  },
  msg(from, d) {
    if (!d || typeof d !== 'object') return;
    if (net.isHost) { if (d.k === 'hero') { lobby.wish[from] = d.hero; if (!g) lobby.heroes = cast(lobby.heroes, net.players, lobby.wish); tellLobby(); if (menu.at === 'room') menu.refresh(); } else if (g) hear(g.w, g.m, from, d); return; }
    if (from !== net.host) return; if (d.k === 'lobby') { lobby.heroes = d.heroes || {}; if (menu.at === 'room') menu.refresh(); return; }
    if (d.k === 's' && d.w) { const same = g && !g.ended && g.w.lv === d.w.lv && g.w.seed === d.w.seed && g.w.tries === d.w.tries; if (same) { g.w = unpack(g.w, d, net.you); } else if (d.w.done) return; else enter(unpack(null, d, net.you), false); if (g) for (const e of d.e || []) happen(e); }
  },
  lost() { if (g) hud.note(TEXT.net.back); else menu.status(TEXT.net.back); }, close() { leaveGame(); menu.show('net', null); menu.status(TEXT.net.closed); }, error(t) { if (menu.at === 'net') menu.status(t); },
});
const tellLobby = () => net.say({ k: 'lobby', heroes: lobby.heroes });
function leaveNet() { if (net.room || net.open) net.leave(); lobby.heroes = {}; lobby.wish = {}; }
/** Вкладку хозяина спрятали: браузер перестаёт рисовать, но друзья играют — мир двигает фоновый поток. */
function beatOn() { if (pulse || !g || !g.host || !inNet()) return; try { const u = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'])); pulse = new Worker(u); URL.revokeObjectURL(u); let at = performance.now(); pulse.onmessage = () => { const t = performance.now(); if (g) live(Math.min(0.2, (t - at) / 1000)); at = t; }; } catch { /* без него игра просто подождёт */ } }
function beatOff() { if (pulse) { pulse.terminate(); pulse = null; } }
document.addEventListener('visibilitychange', () => { snd.hush(document.hidden); if (document.hidden) { if (g && !inNet() && inp.playing) pause(); beatOn(); } else beatOff(); });

// ---------------------------------------------------------------- что случилось
const me = () => g && g.w.pl.find((p) => p.id === g.me), nearestTo = (e) => g.w.pl.filter((p) => !p.away && !p.out).map((p) => [Math.hypot(p.x - e.x, p.z - e.z), p]).sort((a, b) => a[0] - b[0])[0];
function speak(p, key, n) { if (!p) return; const alone = g.w.pl.length === 1, S = TEXT.lines[p.hero], own = TEXT.levels[g.L.id].lines?.[p.hero]?.[key], list = own || (alone && (TEXT.linesSolo[p.hero]?.[key] || S[key + 'Solo'])) || S[key]; if (list) hud.say(p.hero, one(list, n)); }
function learn(kind) { if (!save.know.includes(kind)) { save.know.push(kind); persist(); } }
function happen(e) {
  const p = g.w.pl.find((q) => q.id === e.by), mine = e.by === g.me, at = e.x === undefined ? null : mine ? null : { x: e.x, z: e.z }, S = {
    say: () => { if (e.late) setTimeout(() => g && speak(p, e.key, e.n), 3200); else speak(p, e.key, e.n); },
    door: () => snd.play(e.open ? 'open' : 'shut', { at: { x: e.x, z: e.z }, vol: e.soft ? 0.3 : 0.85, far: 20 }), take: () => snd.play('take', { at, vol: 0.8 }), insert: () => snd.play('insert', { at, vol: 0.9 }), nope: () => snd.play('nope', { at, vol: 0.7 }),
    power: () => snd.play('power', { at, vol: 0.9, far: 60 }), done: () => snd.play('exit', { at, vol: 0.9, far: 30 }), wait: () => { if (mine) hud.note(TEXT.hud.wait); },
    heard: () => { snd.play('rustle', { at: { x: e.x, z: e.z }, vol: 0.9, far: 22 }); learn('tenant'); const q = nearestTo(e); if (q && q[0] < 13 && !g.told.has('near' + Math.floor(g.w.t / 45))) { g.told.add('near' + Math.floor(g.w.t / 45)); speak(q[1], 'near'); } if (q && q[1].id === g.me) tip('low', TEXT.tips.low); },
    near: () => { snd.play('rustle', { at: { x: e.x, z: e.z }, vol: 0.7 }); if (mine) tip('still', TEXT.tips.still); }, leaves: () => { if (Math.random() < 0.7) speak(p, 'leaves'); },
    call: () => { snd.play('call', { at, vol: 0.8, far: 40, pick: HEROES.indexOf(p?.hero) }); speak(p, 'call'); if (!mine) g.shout.set(e.by, time + 6); const q = g.at.get('p' + e.by); if (q) q.rig.call = 1; }, caught: () => { snd.play('drag', { at, vol: mine ? 0.95 : 0.8, far: 26 }); if (mine) { inp.clear(); g.low = 0; } }, woke: () => { if (mine) snd.play('wake', { vol: 0.9 }); }, found: () => snd.play('found', { vol: 0.7 }), over: () => {},
  }; if (S[e.type]) S[e.type]();
}

// ---------------------------------------------------------------- ход игры
/** Двигает мир на dt секунд: свои шаги — всегда, остальное — если мы хозяин. */
function live(dt) {
  const { w, m } = g, p = me(); if (!p) return; const stop = !inp.playing || p.out;
  if (p.tp !== g.tp) { g.tp = p.tp; g.fy = p.y; g.yaw = p.a; g.pitch = 0; g.px = p.x; g.pz = p.z; g.low = 0; }
  const c = { mx: stop ? 0 : inp.mx, mz: stop ? 0 : inp.mz, a: g.yaw, pi: g.pitch, run: !stop && inp.run, low: g.low, li: g.li }; if (!inNet() && !inp.playing && !w.done) return;
  g.acc = Math.min(g.acc + dt, 0.25); while (g.acc >= DT) {
    g.acc -= DT; g.n++; g.px = p.x; g.pz = p.z; walk(w, m, p, c); if (p.fell > 0.5) snd.play('tread', { vol: Math.min(0.9, 0.35 + p.fell * 0.25), rate: 1.15 });
    if (g.host) { step(w, m); const ev = w.ev; w.ev = []; if (inNet()) { g.out.push(...ev); if (g.n % SNAP === 0) { net.say(pack(w, g.out)); g.out = []; } } for (const e of ev) happen(e); if (w.over > 2.6) { again(w.tries + 1); return; } }
    else { w.t += DT; for (const d of w.dr) d.k = clamp(d.k + (d.o ? DT : -DT) * 2.6); if (w.done) w.done += DT; if (p.out) p.out += DT; if (g.n % TELL === 0) net.say(tell(p)); }
  }
  if (w.done > 0.4 && !g.ended) finish();
}
function hands() {
  const { w, m } = g, p = me(); if (!p) return; if (inp.take('pause')) { pause(); return; } const send = (d, f) => (g.host ? f() : net.say(d));
  if (inp.take('light')) { g.li = g.li ? 0 : 1; snd.play('nope', { vol: 0.25, rate: 2.2 }); } if (inp.take('low')) g.low = g.low ? 0 : 1; if (g.low && inp.run && inp.mz > 0.2) g.low = 0;
  if (inp.take('use')) { const t = target(w, m, p); if (t) send({ k: 'use', t: { kind: t.kind, id: t.id } }, () => act(w, m, p.id, 'use', { kind: t.kind, id: t.id })); } if (inp.take('call')) send({ k: 'call' }, () => act(w, m, p.id, 'call'));
}
/** Сглаженное место чужого игрока или существа и его кукла. Свои существа у хозяина и так движутся ровно. */
function track(dt) {
  const ids = new Set(), all = [...g.w.pl.map((p) => ['p' + p.id, p, p.id !== g.me, p.hero]), ...g.w.en.map((e) => ['e' + e.id, e, !g.host, e.kind])];
  for (const [id, o, soft, kind] of all) {
    ids.add(id); let q = g.at.get(id); if (!q || q.rig.kind !== kind || Math.hypot(q.x - o.x, q.z - o.z) > 3) { q = { x: o.x, y: floorAt(g.m, o.x, o.z), z: o.z, a: o.a, rig: calm(kind) }; g.at.set(id, q); }
    const k = soft ? 1 - Math.exp(-dt * 13) : 1, { x, z, a } = q; q.x = lerp(q.x, o.x, k); q.z = lerp(q.z, o.z, k); q.y = lerp(q.y, o.y ?? floorAt(g.m, q.x, q.z), 1 - Math.exp(-dt * 12)); q.a += turn(q.a, o.a) * k; if (advance(q.rig, o, dt, q.x - x, q.z - z, q.a, a)) tread(o, q);
  }
  for (const id of g.at.keys()) if (!ids.has(id)) g.at.delete(id);
}
/** Шаги: звучат, когда нога коснулась пола, и слышны оттуда, где он идёт. Свои шаги считает view. */
function tread(o, q) { if (!o.hero) snd.play('tread', { at: q, vol: 1, far: 17, rate: o.st === 'go' ? 1.08 : 0.95 }); else if (o.id !== g.me && !o.low) snd.play(o.run ? 'run' : 'step', { at: q, vol: 0.9, far: o.run ? 16 : 9 }); }

function view(dt) {
  const { w, m, L } = g, p = me(), set = save.set, k = g.acc / DT, x = lerp(g.px, p.x, k), z = lerp(g.pz, p.z, k), going = p.mv > 0.3 && !p.out; g.eye = lerp(g.eye, p.low ? 0.92 : 1.6, 1 - Math.exp(-dt * 9)); g.fy = p.vy > 0 ? Math.max(p.y, g.fy - Math.max(p.vy, 2) * dt) : lerp(g.fy, p.y, 1 - Math.exp(-dt * 11)); const dist = going ? p.mv * dt : 0; g.bob += dist * 4.2; g.sd += dist;
  if (g.sd > (p.run ? 1.15 : 0.75)) { g.sd = 0; g.side *= -1; const hard = L.hard?.includes(m.floor[cellOf(m, x, z)]); snd.play(hard ? 'tap' : p.run ? 'run' : 'step', { vol: p.low ? 0.12 : p.run ? 0.7 : 0.55 }); }
  const sway = set.bob ? Math.min(1, p.mv / 2.4) : 0, cam = { x, y: g.fy + g.eye + Math.sin(g.bob * 2) * 0.022 * sway, z, a: g.yaw, pi: g.pitch, roll: Math.sin(g.bob) * 0.004 * sway, torch: L.look.torch };
  let near = 99; for (const e of w.en) { const q = g.at.get('e' + e.id) || e; near = Math.min(near, Math.hypot(q.x - x, q.z - z)); } g.fear = lerp(g.fear, p.out ? 0.4 : 1 - smooth(1.5, 9, near), 1 - Math.exp(-dt * 2.2)); g.near = near; g.dread = lerp(g.dread || 0, L.dread && !w.done ? L.dread(w, m, p) : 0, 1 - Math.exp(-dt * 0.4)); const D = g.dread, sink = w.task.power && L.dread ? 0.42 + 0.1 * Math.sin(time * 0.23) + 0.05 * Math.sin(time * 0.61) : 1; g.power = lerp(g.power ?? sink, sink, 1 - Math.exp(-dt * 0.5));
  let dark; if (p.out) { dark = p.out < FADE ? smooth(0.05, FADE - 0.15, p.out) : 1; g.open = 0; } else { g.open += dt; dark = 1 - smooth(0, 1.6, g.open); } if (w.done) dark = Math.max(dark, smooth(0.9, 2.6, w.done)); if (w.over) dark = 1; if (g.ended && w.done > 2.8 && g.after) { const f = g.after; g.after = null; f(); return null; }
  const at = (id, o) => g.at.get(id) || o; g.dark = dark; g.cam = cam;
  return { cam, ...lens(), boxes: boxes(w, m, time, cam, L.look.far * 1.45), sprites: sprites(w, m, cam, at, g.me, time, L.look.far), torches: torches(w, m, cam, at, g.me, g.li && !p.out), ents: w.en.map((e) => { const q = at('e' + e.id, e); return { x: q.x, z: q.z, k: 1 }; }), flick: flicker(time), power: g.power, far: L.look.far * (1 - D * 0.38), fade: dark, fear: Math.max(g.fear, D * 0.42), wave: p.out ? 1 : g.fear * 0.5, bright: set.bright, t: time };
}
/** Угол обзора: в настройке он дан по ширине для экрана 16:9; на узком экране раскрываем выше. */
function lens() { const A = canvas.width / canvas.height, half = Math.tan(save.set.fov * Math.PI / 360); let v = 2 * Math.atan(half * 9 / 16); const min = 2 * Math.atan(Math.tan(0.5) / A); v = Math.min(1.75, Math.max(v, min)); return { fov: v, lines: save.set.lines || auto.lines }; }
/** Чёткость «сама»: начинаем с полной, не хватает кадров — убавляем. Не помогло (например, экран сам держит 30) — возвращаем. */
const auto = { lines: matchMedia('(pointer: coarse)').matches ? 720 : 1080, t: 0, n: 0, was: 0, stop: false };
function adapt(dt) {
  if (auto.stop || save.set.lines || !R.full) { auto.t = auto.n = 0; return; } auto.t += dt; if (++auto.n < 90) return; const ms = auto.t / auto.n * 1000; auto.t = auto.n = 0;
  if (auto.was && ms > auto.was * 0.93) { auto.lines = Math.round(auto.lines / 0.8); auto.stop = true; return; } auto.was = 0; if (ms > 20.5 && auto.lines > 540) { auto.was = ms; auto.lines = Math.max(540, Math.round(auto.lines * 0.8)); }
}

/** Надписи и друзья на экране. */
function words(v, dt) {
  const { w, m, L } = g, p = me(), alone = w.pl.length === 1, T = TEXT.levels[L.id], [key, ...n] = L.goal(w), G = (alone && T.goalSolo[key]) || T.goal[key], use = inp.playing && !p.out ? promptOf(w, m, p) : null, W = innerWidth, H = innerHeight, mates = [];
  for (const q of w.pl) { if (q.id === g.me || q.away || q.out) continue; const o = g.at.get('p' + q.id) || q, d = Math.hypot(o.x - v.cam.x, o.z - v.cam.z), shout = (g.shout.get(q.id) || 0) > time, clear = d < 14 && inSight(w, m, v.cam, o); if (!shout && !clear) continue; let [sx, sy, depth] = R.project(v, o.x, (o.y ?? 0) + (q.low ? 1.35 : 2.02), o.z, W, H); if (depth <= 0.1) { if (!shout) continue; sx = turn(g.yaw, heading(o.x - v.cam.x, o.z - v.cam.z)) > 0 ? 1 : 0; sy = 0.5; } if (!shout && (sx < 0 || sx > 1)) continue; mates.push({ id: q.id, hero: q.hero, x: clamp(sx * W, 70, W - 70), y: clamp(sy * H, 60, H - 60), text: shout ? `${TEXT.heroes[q.hero].name}, ${Math.round(d)} м` : TEXT.heroes[q.hero].name, shout }); }
  const lostMate = w.pl.find((q) => q.id !== g.me && q.lost && !q.away && !q.out), over = w.over ? (alone ? TEXT.hud.over : TEXT.hud.overAll) : p.out > 0.5 && p.out < BACK ? TEXT.hud.caught : '';
  const ask = inp.playing && g.wantLock && inp.dev === 'keyboard' && !inp.locked; if (ask && (inp.mx || inp.mz)) g.wantLock = false;   // играет без мыши
  hud.draw({ goal: p.out || w.done ? '' : typeof G === 'function' ? G(...n) : G, prompt: use ? TEXT.use[use] : '', stuck: ['exitShut', 'exitWait', 'lost'].includes(use), st: p.st, tired: p.tired, low: g.low, li: g.li, lost: p.lost && !p.out ? TEXT.hud.lost : lostMate ? TEXT.hud.lostMate(TEXT.heroes[lostMate.hero].name) : '', black: over, solo: alone, mates, guide: ask && !p.out ? TEXT.hud.guide : '' }, dt);
}
hud.onGuide = () => { snd.startAudio(); inp.lock(); };

/** Всё, что звучит долго: гул ламп, щиток, предохранитель, сердце, далёкий вальс. */
function hears(v, dt) {
  const { w, m } = g, p = me(), s = m.spots; snd.listen(v.cam.x, v.cam.z, g.yaw, (x, z) => sees(m, w.dr, v.cam.x, v.cam.z, x, z) || Math.hypot(x - v.cam.x, z - v.cam.z) < 0.6); const mute = 1 - g.dark * 0.8;
  snd.loop('bed', 'hum', 0.15 * mute * (g.lit ?? 1) * (0.75 + 0.25 * flicker(time)) * (1 - g.fear * 0.35), { cut: 5200 }); snd.loop('panel', 'buzz', (w.task.power ? 0.42 : 0.26) * mute, { at: s.panel, far: 15 }); snd.loop('sign', 'hum', w.open ? 0.5 * mute : 0, { at: s.exit, far: g.L.dread ? 60 : 24, rate: 1.5 }); if (g.L.dread) dreads(v, dt, mute); else snd.loop('drone', 'drone', 0);
  const free = w.it.filter((i) => !i.by && !i.on).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; snd.loop('fuse', 'whine', free ? 0.42 * mute : 0, { at: free || s.panel, far: 10 });
  const radio = s.radio || s.mids[Math.floor(s.mids.length / 3)]; snd.loop('tune', 'tune', time % 170 > 95 || s.radio ? 0.5 * mute : 0, { at: { x: radio[0], z: radio[1] }, far: 34, line: 'music', slow: 3 });
  g.beat -= dt * (0.8 + g.fear * 0.9); if (g.beat <= 0) { g.beat = 1; if (g.fear > 0.12 && !p.out) snd.play('beat', { vol: g.fear * 0.8 }); } g.far -= dt; if (g.far <= 0) { g.far = 16 + Math.random() * 30; const a = Math.random() * 6.28; snd.play('far', { at: { x: v.cam.x + Math.sin(a) * 9, z: v.cam.z + Math.cos(a) * 9 }, far: 22, vol: 0.9 }); }
}
/** Там, где никого нет: лампы погасли — стих и гул, остался низкий фон; остановился — а шаги за спиной смолкли на миг позже. */
function dreads(v, dt, mute) {
  const { w, m } = g, p = me(), D = g.dread || 0; g.look = (g.look ?? 0) - dt;
  if (g.look <= 0) { g.look = 0.4; let n = 0; for (const l of m.lamps) if (l.kind < 2 && Math.abs(l.x - p.x) < 9 && Math.abs(l.z - p.z) < 9) n++; g.want = Math.min(1, n / 5) * (w.task.power ? 0.5 : 1); if (!g.told.has('odd') && m.props.some((q) => q.kind.startsWith('odd') && Math.hypot(q.x - p.x, q.z - p.z) < 9 && Math.abs(turn(g.yaw, heading(q.x - p.x, q.z - p.z))) < 0.7 && sees(m, w.dr, p.x, p.z, q.x, q.z))) { g.told.add('odd'); speak(p, 'odd'); } }
  g.lit = lerp(g.lit ?? 1, g.want, 1 - Math.exp(-dt * 0.9)); snd.loop('drone', 'drone', (0.1 + D * 0.5 + (1 - g.lit) * 0.16) * mute, { cut: 380 + D * 500, slow: 2 });
  if (p.mv > 1) g.went = Math.min(20, (g.went || 0) + dt); else if (p.mv < 0.1 && g.went) { if (g.went > 7 && D > 0.2 && Math.random() < 0.4) { const b = { x: p.x - Math.sin(g.yaw) * 5, z: p.z + Math.cos(g.yaw) * 5 }; snd.play('step', { at: b, vol: 0.55, far: 12, late: 0.42 }); snd.play('step', { at: b, vol: 0.4, far: 12, late: 0.95 }); } g.went = 0; }
  g.far -= dt * D * 1.3;
}
/** Вид за меню: камера медленно поворачивается в пустых комнатах. */
function idle(dt) {
  if (!ghost) { const m = mapOf(0, 77), best = m.spots.mids.map(([x, z]) => { let v = 0, a = 0; for (let k = 0; k < 24; k++) { const q = k / 24 * 6.283, d = ray(m, null, x, z, Math.sin(q), -Math.cos(q), 26); if (d > v) { v = d; a = q; } } return { x, z, a, v }; }).sort((p, q) => Math.abs(p.v - 19) - Math.abs(q.v - 19))[0]; ghost = { m, ...best, w: { lv: 0, dr: m.doors.map((_, i) => ({ o: 0, k: i % 3 === 0 ? 1 : 0 })), it: [], pl: [], en: [], task: { in: 1, power: 0 }, open: 0, done: 0 } }; }
  if (!ghost.on) { R.setLevel(ghost.m, LEVELS[0].look); ghost.on = true; } snd.listen(ghost.x, ghost.z, 0, () => true); for (const k of ['panel', 'sign', 'fuse', 'drone']) snd.loop(k, 'hum', 0); snd.loop('bed', 'hum', 0.07, { cut: 2600 }); snd.loop('tune', 'tune', 0.55, { cut: 5200, line: 'music', slow: 1.2 });
  const cam = { x: ghost.x, y: 1.55, z: ghost.z, a: ghost.a - 0.16 + Math.sin(time * 0.11) * 0.14, pi: Math.sin(time * 0.17) * 0.02 }; R.draw({ cam, ...lens(), boxes: boxes(ghost.w, ghost.m, time), sprites: sprites(ghost.w, ghost.m, cam, (i, o) => o, 0, time, 30), torches: [], ents: [], flick: flicker(time), power: 1, fade: 0.12 * (1 - Math.min(1, time / 2)), fear: 0, bright: save.set.bright, t: time });
}
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, Math.max(0, (t - prev) / 1000)); prev = t; if (R.ready) time += dt; fit(); adapt(dt); inp.poll(dt);
  if (!g) { idle(dt); return; } if (ghost) ghost.on = false; if (inp.playing) { const [a, b] = inp.look(), p = me(); if (p && !p.out) { g.yaw += a; g.pitch = clamp(g.pitch + b, -1.25, 1.25); } hands(); } if (!g) return;
  live(dt); if (!g || !me()) return; track(dt); const v = view(dt); if (!v) return; R.draw(v); words(v, dt); hears(v, dt);
}
/** Размер холста: по экрану, но не больше, чем нужно: кадр всё равно увеличивается из маленького. */
function fit() { const d = Math.min(devicePixelRatio || 1, Math.sqrt(2.2e6 / Math.max(1, innerWidth * innerHeight))), W = Math.max(2, Math.round(canvas.clientWidth * d)), H = Math.max(2, Math.round(canvas.clientHeight * d)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } }

// ---------------------------------------------------------------- меню
function tune() { const s = save.set; inp.sens = s.sens; inp.invert = s.invert; snd.setVolume('sfx', s.sfx); snd.setVolume('music', s.music); persist(); }
const opened = (s) => Math.min(s.open, LEVELS.length);
const app = {
  save, inp, persist, tune, inNet, solo, resume, quit, leaveNet, playing: () => !!g, again: () => { g.lostBefore = 0; again(0); }, invite: new URLSearchParams(location.search).get('room') || '', nextLevel: 0, next: () => { if (inNet()) app.startNet(app.nextLevel); else solo(app.nextLevel); },
  net(name, code) { snd.startAudio(); net.enter(name, code); }, room: () => ({ code: net.room, you: net.you, host: net.host, players: net.players, heroes: lobby.heroes }), wish(h) { save.hero = h; persist(); if (net.isHost) { lobby.wish[net.you] = h; lobby.heroes = cast(lobby.heroes, net.players, lobby.wish); tellLobby(); menu.refresh(); } else net.say({ k: 'hero', hero: h }); },
  startNet(lv) { built(lv, () => { const w = createWorld(lv, seed(), net.players.map((p) => ({ id: p.id, hero: lobby.heroes[p.id] }))); w.pl.forEach((p) => { p.away = net.players.find((q) => q.id === p.id)?.away ? 1 : 0; }); enter(w, true); net.say(pack(w, [])); }); },
  cardWindow: () => createCardWindow({ game: 'ALMOST', look: { cover: 'icons/cover.webp', size: TEXT.card.size, stripe: '#d3bd68' }, main: 'item main', side: 'item', limits: { longest: 2e4, heaviest: 2e5 }, read: () => (save.played ? { text: JSON.stringify(save), lines: TEXT.card.lines(TEXT.heroes[save.hero].name, opened(save)), tag: save.hero } : null), parse: readSave, about: (s) => TEXT.card.about(TEXT.heroes[s.hero].name, opened(s)), write: (s) => { Object.assign(save, fresh(), s); tune(); return persist(); } }),
};
const menu = createMenu($('menu'), app); inp.onNav = (d) => menu.nav(d); inp.onFirst = snd.startAudio; inp.onLost = () => { if (g && inp.playing && inp.dev === 'keyboard') pause(); }; inp.onDev = (d) => { document.documentElement.dataset.dev = d; };
if (R) { tune(); snd.prepare(); const was = net.back(); if (was) { menu.show('net'); menu.status(TEXT.net.connecting); net.enter(was.name, was.room, was.key); } else menu.show(app.invite ? 'net' : 'title'); requestAnimationFrame((t) => { prev = t; frame(t); }); }
export { app, net, save, inp, R as rend, auto };   // для проверок
export const peek = () => g;
