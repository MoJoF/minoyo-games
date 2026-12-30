// Almost: главный файл. Связывает мир (sim.js), экран (gl.js), звук (audio.js), управление (input.js), меню и сеть.
import { LANG, TEXT } from '../texts.js';
import { COOP } from './flags.js';
import { LAST, LEVELS } from './levels/index.js';
import { act, createWorld, DT, HEROES, mapOf, promptOf, step, target, walk } from './sim.js';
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
import { draw as note } from './notes.js';
import { createLidar } from './lidar.js';
import { footstep, loud, SOFT } from './feet.js';
import { createStory } from './story.js';
import { createNudge, SHINE } from './nudge.js';
import { createCardWindow } from '../../../card/window.js';

const $ = (id) => document.getElementById(id), canvas = $('game'), hudRoot = $('hud'), save = load(), inp = createInput(canvas); let R = null;
try { R = createRenderer(canvas); if (R) R.onBack = () => { if (g) papers(true); }; } catch (e) { console.error(e); }
if (!R) { $('fail').textContent = TEXT.fail; $('fail').hidden = false; }

let g = null, time = 0, prev = 0, ghost = null, pulse = null;   // g — идущая игра; ghost — вид за меню
const hud = createHud(hudRoot, inp), one = (list, n = Math.random() * 1000) => list[Math.floor(n) % list.length], persist = () => store(save), story = createStory($('tale'), { inp, snd, save, persist, hud, hudRoot });
const lobby = { heroes: {}, wish: {} };
document.documentElement.lang = LANG;

// ---------------------------------------------------------------- игра: начало и конец
function enter(w, host) {
  const m = mapOf(w.lv, w.seed), L = LEVELS[w.lv], p = w.pl.find((q) => q.id === myId()); if (!p) return; if (!g || g.m !== m) R.setLevel(m, L.look, L.on ? L.on(w) : []);
  g = { w, m, L, host, me: p.id, acc: 0, n: 0, yaw: p.a, pitch: 0, low: 0, li: 0, tp: p.tp, px: p.x, pz: p.z, fy: p.y, eye: 1.6, bob: 0, sd: 0, side: 1, dark: 1, open: 2.2, at: new Map(), out: [], far: 8, shout: new Map(), told: new Set(), wantLock: true, ended: false, gone: 0, ran: 0, nudge: createNudge() };
  if (L.scan) g.dots = createLidar(m); papers(true); hud.clear(); hudRoot.hidden = false; menu.hide(); inp.clear(); inp.playing = true; inp.lock(); const T = TEXT.levels[L.id]; hud.card(T.name, T.lead); const solo = w.pl.length === 1;
  const G = g, tips = [['move', TEXT.tips.move[inp.dev], () => G.gone > 4], ['run', TEXT.tips.run, () => G.ran > 1], L.scan ? ['scan', TEXT.tips.scan, () => G.lamp] : ['light', TEXT.tips.light, () => G.lamp]]; if (!solo) tips.push(['call', TEXT.tips.call, () => G.called]); if (w.it.some((i) => i.kind === 'fuse')) tips.push(['fuse', TEXT.tips.fuse]); if (story.enter(g, p.hero)) tips.push(['tale' + p.hero, TEXT.tips['tale' + p.hero], () => story.on]); for (const [k, t, done] of tips) tip(k, t, done); save.played = true; persist();
  if (host) w.ev.push({ type: 'say', by: w.pl[Math.floor(Math.random() * w.pl.length)].id, key: 'start', n: Math.floor(Math.random() * 1000), late: 1 });
}
/** Надписи на стенах: перерисовываем, когда место велит написать другое. */
function papers(all) { const { L, w, m } = g; if (!L.notes) return; const key = L.noteKey ? L.noteKey(w) : 0; if (!all && key === g.paper) return; g.paper = key; R.notes(L.notes(w, m).map(note)); }
/** Подсказка, которую показываем один раз за всё время. done — игрок уже умеет, показывать незачем. */
function tip(k, text, done) { if (!save.tips.includes(k)) hud.tip(text, { done, seen() { if (!save.tips.includes(k)) { save.tips.push(k); persist(); } } }); }
const myId = () => (net.room ? net.you : 1), inNet = () => !!net.room, seed = () => Math.floor(Math.random() * 2 ** 31) + 1;
function solo(lv) { snd.startAudio(); built(lv, () => enter(createWorld(lv, seed(), [{ id: 1, hero: save.hero }]), true)); }
/** Уровень строится до пары секунд: сначала показываем надпись, потом занимаемся делом. */
function built(lv, go) { if (g) leaveGame(); menu.show('wait'); setTimeout(go, 60); }
function leaveGame() { story.leave(); g = null; hudRoot.hidden = true; hud.clear(); inp.playing = false; inp.unlock(); beatOff(); }
function quit() { leaveNet(); leaveGame(); menu.show('title'); }
function pause() { if (!g || g.ended) return; inp.playing = false; inp.clear(); inp.unlock(); hudRoot.hidden = true; story.show(false); menu.show('pause'); }
function resume() { if (!g) return; menu.hide(); hudRoot.hidden = false; story.show(true); inp.clear(); inp.playing = true; g.wantLock = true; inp.lock(); }
/** Уровень пройден: запоминаем и показываем итог. */
function finish() {
  const { w, L } = g, hero = me()?.hero || save.hero, tale = story.tale && { hero, id: L.id }, old = save.best[L.id]; story.leave(); g.ended = true; inp.playing = false; inp.unlock(); if (w.lv <= LAST) save.open = Math.max(save.open, Math.min(LAST + 1, w.lv + 2)); const sec = Math.round(w.t); if (!save.best[L.id] || sec < save.best[L.id]) save.best[L.id] = sec; persist(); const r = { id: L.id, time: sec, old, lv: w.lv, tale,  last: w.lv >= LAST || (inNet() && !g.host), over: w.lv === LAST }, lv = w.lv;
  g.after = () => { leaveGame(); app.nextLevel = lv + 1; menu.show('end', r); };
}
function again() { const { w } = g, n = createWorld(w.lv, w.seed, w.pl.map((p) => ({ id: p.id, hero: p.hero }))); n.pl.forEach((p) => { p.away = w.pl.find((q) => q.id === p.id).away; }); enter(n, true); if (inNet()) net.say(pack(g.w, [])); }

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
    if (d.k === 's' && d.w) { const same = g && !g.ended && g.w.lv === d.w.lv && g.w.seed === d.w.seed; if (same) { g.w = unpack(g.w, d, net.you); story.sync(g.w); } else if (d.w.done) return; else enter(unpack(null, d, net.you), false); if (g) for (const e of d.e || []) happen(e); }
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
const me = () => g && g.w.pl.find((p) => p.id === g.me);
function speak(p, key, n) { if (!p) return; const alone = g.w.pl.length === 1, S = TEXT.lines[p.hero], own = TEXT.levels[g.L.id].lines?.[p.hero]?.[key], list = own || (alone && (TEXT.linesSolo[p.hero]?.[key] || S[key + 'Solo'])) || S[key]; if (list) hud.say(p.hero, one(list, n)); }
/** Лампы на миг проседают: темнеет плавно, без вспышек. */
function sag() { if (!g.L.sag) return; g.sag = 1; snd.play('sag', { vol: 0.8, cut: 2400 }); }
function happen(e) {
  const p = g.w.pl.find((q) => q.id === e.by), mine = e.by === g.me, at = e.x === undefined ? null : mine ? null : { x: e.x, z: e.z }, S = {
    say: () => { if (e.late) setTimeout(() => g && speak(p, e.key, e.n), 3200); else speak(p, e.key, e.n); },
    door: () => snd.play(e.open ? 'open' : 'shut', { at: { x: e.x, z: e.z }, vol: e.soft ? 0.3 : 0.85, far: 20 }), take: () => { snd.play('take', { at, vol: 0.8 }); sag(); }, mark: () => snd.play(g.L.noise?.mark || 'insert', { at, vol: 0.9, far: 30 }), opened: () => snd.play(g.L.noise?.opened || 'open', { at, vol: 0.9, far: 70 }), sound: () => snd.play(e.name, { at, vol: e.vol ?? 0.8, far: e.far ?? 30, cut: e.cut ?? 0 }), insert: () => snd.play('insert', { at, vol: 0.9 }), nope: () => snd.play('nope', { at, vol: 0.7 }),
    power: () => { snd.play(g.L.noise?.power || 'power', { at, vol: 0.9, far: 60 }); sag(); }, done: () => snd.play('exit', { at, vol: 0.9, far: 30 }), wait: () => { if (mine) hud.note(TEXT.hud.wait); },
    call: () => { snd.play('call', { at, vol: 0.8, far: 40, pick: HEROES.indexOf(p?.hero) }); speak(p, 'call'); if (!mine) g.shout.set(e.by, time + 6); const q = g.at.get('p' + e.by); if (q) q.rig.call = 1; },
  }; if (S[e.type]) S[e.type]();
}

// ---------------------------------------------------------------- ход игры
/** Двигает мир на dt секунд: свои шаги — всегда, остальное — если мы хозяин. */
function live(dt) {
  const { w, m } = g, p = me(); if (!p) return; const stop = !inp.playing || story.held; p.tl = story.on ? 1 : 0;
  if (p.tp !== g.tp) { g.tp = p.tp; g.fy = p.y; g.yaw = p.a; g.pitch = 0; g.px = p.x; g.pz = p.z; g.low = 0; }
  const c = { mx: stop ? 0 : inp.mx, mz: stop ? 0 : inp.mz, a: g.yaw, pi: g.pitch, run: !stop && inp.run, low: g.low, li: g.li }; if (!inNet() && !inp.playing && !w.done) return;
  g.acc = Math.min(g.acc + dt, 0.25); while (g.acc >= DT) {
    g.acc -= DT; g.n++; g.px = p.x; g.pz = p.z; walk(w, m, p, c); if (p.fell > 0.5) { const v = Math.min(0.9, 0.35 + p.fell * 0.25); snd.play('tread', { vol: v * 0.6, rate: 1.15 }); foot(p.x, p.z, 1, { vol: v }); }
    if (g.host) { step(w, m); care(w); const ev = w.ev; w.ev = []; if (inNet()) { g.out.push(...ev); if (g.n % SNAP === 0) { net.say(pack(w, g.out)); g.out = []; } } for (const e of ev) happen(e); }
    else { w.t += DT; for (const d of w.dr) d.k = clamp(d.k + (d.o ? DT : -DT) * 2.6); if (w.done) w.done += DT; if (g.n % TELL === 0) net.say(tell(p)); }
  }
  if (w.done > 0.4 && !g.ended) finish();
}
/** Друг дочитал главу: тот, кто рядом, что-нибудь ему скажет. */
function care(w) { for (const p of w.pl) { const was = g.busy?.get(p.id) || 0; g.busy ||= new Map(); if (p.tl && !p.away) { g.busy.set(p.id, was + DT); continue; } if (was) g.busy.set(p.id, 0); if (was < 25) continue; const f = w.pl.filter((q) => q !== p && !q.away && !q.tl && Math.hypot(q.x - p.x, q.z - p.z) < 9).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (f) w.ev.push({ type: 'say', by: f.id, key: 'care', n: Math.floor(Math.random() * 1000) }); } }
function hands() {
  const { w, m } = g, p = me(); if (!p) return; if (inp.take('pause')) { pause(); return; } const send = (d, f) => (g.host ? f() : net.say(d)), t = target(w, m, p); if (story.keys(p, !!t)) return;
  if (inp.take('light')) { g.li = g.li ? 0 : 1; g.lamp = true; snd.play(g.L.scan ? 'tick' : 'nope', { vol: 0.25, rate: g.L.scan ? 1 : 2.2 }); } if (inp.take('low')) g.low = g.low ? 0 : 1; if (g.low && inp.run && inp.mz > 0.2) g.low = 0;
  if (inp.take('use')) { if (t) send({ k: 'use', t: { kind: t.kind, id: t.id } }, () => act(w, m, p.id, 'use', { kind: t.kind, id: t.id })); } if (inp.take('call')) { g.called = true; send({ k: 'call' }, () => act(w, m, p.id, 'call')); }
}
/** Сглаженное место чужого игрока и его кукла. */
function track(dt) {
  const ids = new Set(), all = g.w.pl.map((p) => ['p' + p.id, p, p.id !== g.me, p.hero]);
  for (const [id, o, soft, kind] of all) {
    ids.add(id); let q = g.at.get(id); if (!q || q.rig.kind !== kind || Math.hypot(q.x - o.x, q.z - o.z) > 3) { q = { x: o.x, y: floorAt(g.m, o.x, o.z), z: o.z, a: o.a, rig: calm(kind) }; g.at.set(id, q); }
    const k = soft ? 1 - Math.exp(-dt * 13) : 1, { x, z, a } = q; q.x = lerp(q.x, o.x, k); q.z = lerp(q.z, o.z, k); q.y = lerp(q.y, o.y ?? floorAt(g.m, q.x, q.z), 1 - Math.exp(-dt * 12)); q.a += turn(q.a, o.a) * k; if (advance(q.rig, o, dt, q.x - x, q.z - z, q.a, a)) tread(o, q);
  }
  for (const id of g.at.keys()) if (!ids.has(id)) g.at.delete(id);
}
/** Звук шага — по тому, что под ногами. Бегом — громче и чуть ниже. */
function foot(x, z, run, o) { const { m } = g, c = cellOf(m, x, z), k = footstep(m.floor[c], m.grow[c], run); snd.play(k, { ...o, vol: o.vol * loud(k), rate: run && !SOFT.includes(k) ? 0.94 : 1 }); }
/** Шаги: звучат, когда нога коснулась пола, и слышны оттуда, где он идёт. Свои шаги считает view. */
function tread(o, q) { if (o.id !== g.me && !o.low) foot(o.x, o.z, o.run, { at: q, vol: 1.2, far: o.run ? 16 : 9 }); }

function view(dt) {
  const { w, m, L } = g, p = me(), set = save.set, k = g.acc / DT, x = lerp(g.px, p.x, k), z = lerp(g.pz, p.z, k), going = p.mv > 0.3; g.eye = lerp(g.eye, p.low ? 0.92 : 1.6, 1 - Math.exp(-dt * 9)); g.fy = p.vy > 0 ? Math.max(p.y, g.fy - Math.max(p.vy, 2) * dt) : lerp(g.fy, p.y, 1 - Math.exp(-dt * 11)); const dist = going ? p.mv * dt : 0; g.bob += dist * 4.2; g.sd += dist; g.gone += dist; if (p.run && going) g.ran += dt;
  if (g.sd > (p.run ? 1.15 : 0.75)) { g.sd = 0; g.side *= -1; foot(x, z, p.run, { vol: p.low ? 0.12 : p.run ? 0.7 : 0.55 }); }
  const sway = set.bob ? Math.min(1, p.mv / 2.4) : 0, cam = { x, y: g.fy + g.eye + Math.sin(g.bob * 2) * 0.022 * sway, z, a: g.yaw, pi: g.pitch, roll: Math.sin(g.bob) * 0.004 * sway, torch: L.look.torch }, eye = story.aim({ cam, ...lens() });   // Аврора смотрит плёнку — вид уходит на штатив
  g.dread = lerp(g.dread || 0, L.dread && !w.done ? L.dread(w, m, p) : 0, 1 - Math.exp(-dt * 0.4)); const D = g.dread, sink = L.light ? L.light(w, time) : 1; g.power = lerp(g.power ?? sink, sink, 1 - Math.exp(-dt * 0.5)); g.sag = Math.max(0, (g.sag || 0) - dt / 3.6); const u = 1 - g.sag; g.low1 = g.sag ? 1 - 0.86 * smooth(0, 0.14, u) * (1 - smooth(0.5, 1, u)) : 1;
  g.open += dt; if (!R.dressed) g.open = 0; let dark = 1 - smooth(0, 1.6, g.open); if (w.done) dark = Math.max(dark, smooth(0.9, 2.6, w.done)); if (g.ended && w.done > 2.8 && g.after) { const f = g.after; g.after = null; f(); return null; }
  const at = (id, o) => g.at.get(id) || o; g.dark = dark; g.cam = cam; if (L.on) R.relight(L.on(w)); papers(); if (L.scan) glimpse(dt, cam, at);
  return { ...eye, boxes: [...boxes(w, m, time, cam, L.look.far * 1.45, L.on ? L.on(w) : [], L.dim ? (q) => L.dim(q, w, time, m) : null), ...(L.extra ? L.extra(w, m, time, cam) : [])], mood: L.mood ? L.mood(w, time, m, p) : null, dots: g.dots, sprites: sprites(w, m, cam, at, g.me, time, L.look.far, [...(L.folk ? L.folk(w, m) : []), ...story.folk()]), torches: L.scan ? [] : torches(w, m, cam, at, g.me, g.li || (story.filming && !L.look.bright)), flick: flicker(time), power: g.power * g.low1, far: L.look.far * (1 - D * 0.38), fade: dark, fear: D * 0.42, bright: set.bright, t: time, thick: set.lines ? 1 : auto.thick };
}
/** Лидар: пока включён, рисует точками всё, на что смотришь. Лучи друзей тоже видны. */
function glimpse(dt, cam, at) {
  const { w, m, L } = g, D = g.dots, q = matchMedia('(pointer: coarse)').matches ? 0.6 : 1; if (g.li) { D.scan(w.dr, cam.x, cam.y - 0.1, cam.z, cam.a, cam.pi, Math.min(700, Math.round(9500 * dt * q)), time); g.tick = (g.tick ?? 0) - dt; if (g.tick <= 0) { g.tick = 0.34; snd.play('tick', { vol: 0.16 }); } }
  for (const p of w.pl) if (p.id !== g.me && p.li && !p.away) { const o = at('p' + p.id, p); D.scan(w.dr, o.x, (o.y ?? 0) + 1.5, o.z, o.a, p.pi || 0, Math.round(2600 * dt), time); } if (L.pings) for (const [i, s] of L.pings(w, m)) { const n = Math.floor(w.t / 5 + i * 0.37), k = 'ping' + i; if (g[k] !== n) { if (g[k] !== undefined) { D.burst(w.dr, s.x, s.y ?? 1.2, s.z, 700, time, 3, 5); snd.play('ping', { at: s, vol: 0.9, far: 55 }); } g[k] = n; } } if (g.rang && story.tale) { g.rang = false; D.burst(w.dr, story.tale.x, 1.1, story.tale.z, 520, time, 3, 4); }
}
/** Угол обзора: в настройке он дан по ширине для экрана 16:9; на узком экране раскрываем выше. */
function lens() { const A = canvas.width / canvas.height, half = Math.tan(save.set.fov * Math.PI / 360); let v = 2 * Math.atan(half * 9 / 16); const min = 2 * Math.atan(Math.tan(0.5) / A); v = Math.min(1.75, Math.max(v, min)); return { fov: v, lines: save.set.lines || auto.lines }; }
/** Качество «само»: начинаем с полного. Не хватает кадров — убавляем чёткость, дошли до низа — редеют заросли. Шаг не помог (например, экран сам держит 30) — возвращаем и больше его не трогаем. */
const auto = { lines: matchMedia('(pointer: coarse)').matches ? 720 : 1080, thick: 1, t: 0, n: 0, was: 0, back: null, off: {} };
function adapt(dt) {
  if (save.set.lines || !R.full) { auto.t = auto.n = 0; return; } auto.t += dt; if (++auto.n < 90) return; const ms = auto.t / auto.n * 1000; auto.t = auto.n = 0;
  if (auto.back && ms > auto.was * 0.93) { const [key, old] = auto.back; auto[key] = old; auto.off[key] = true; auto.back = null; return; } auto.back = null; if (ms < 20.5) return;
  const key = auto.lines > 540 && !auto.off.lines ? 'lines' : g && R.lush && auto.thick > 0.6 && !auto.off.thick ? 'thick' : ''; if (!key) return; auto.was = ms; auto.back = [key, auto[key]]; auto[key] = key === 'lines' ? Math.max(540, Math.round(auto.lines * 0.8)) : auto.thick * 0.7;
}

/** Надписи и друзья на экране. */
function words(v, dt) {
  const { w, m, L } = g, p = me(), alone = w.pl.length === 1, T = TEXT.levels[L.id], [key, ...n] = L.goal(w), G = (alone && T.goalSolo[key]) || T.goal[key], use = inp.playing && !story.held ? promptOf(w, m, p) : null, own = inp.playing && !use && story.near(p) ? story.prompt() : '', W = innerWidth, H = innerHeight, mates = [];
  for (const q of w.pl) { if (q.id === g.me || q.away) continue; const o = g.at.get('p' + q.id) || q, d = Math.hypot(o.x - v.cam.x, o.z - v.cam.z), shout = (g.shout.get(q.id) || 0) > time, clear = d < 14 && inSight(w, m, v.cam, o); if (!shout && !clear) continue; const name = TEXT.heroes[q.hero].name + (q.tl && !shout ? ` ${TEXT.story.busy[q.hero]}` : ''); let [sx, sy, depth] = R.project(v, o.x, (o.y ?? 0) + (q.low ? 1.35 : 2.02), o.z, W, H); if (depth <= 0.1) { if (!shout) continue; sx = turn(g.yaw, heading(o.x - v.cam.x, o.z - v.cam.z)) > 0 ? 1 : 0; sy = 0.5; } if (!shout && (sx < 0 || sx > 1)) continue; mates.push({ id: q.id, hero: q.hero, x: clamp(sx * W, 70, W - 70), y: clamp(sy * H, 60, H - 60), text: shout ? `${name}, ${TEXT.hud.metres(Math.round(d))}` : name, shout }); }
  const ask = inp.playing && g.wantLock && inp.dev === 'keyboard' && !inp.locked; if (ask && (inp.mx || inp.mz)) g.wantLock = false;   // играет без мыши
  hud.draw({ goal: w.done ? '' : typeof G === 'function' ? G(...n) : G, prompt: use ? T.use?.[use] ?? T.use?.[use.replace(/\d+$/, '')] ?? TEXT.use[use] : own, scan: !!L.scan, stuck: ['exitShut', 'exitWait'].includes(use), st: p.st, tired: p.tired, low: g.low, li: g.li, solo: alone, busy: story.on, glint: glint(v, dt), mates, guide: ask ? TEXT.hud.guide : '' }, dt); if (story.tale) story.mark(v, R.project, sees(m, w.dr, v.cam.x, v.cam.z, story.tale.x, story.tale.z), g.yaw);
}
/** Намёк заблудившемуся: звон со стороны цели, слова героя и огонёк — или у края экрана, если цель за спиной. */
function glint(v, dt) {
  const { w, m, L, nudge: N } = g, p = me(), c = v.cam; if (!save.set.nudge || story.on || !inp.playing) return null; const t = N.update(dt, w, m, p, L);
  if (t) { const a = heading(t.x - c.x, t.z - c.z); snd.play('chime', { at: { x: c.x + Math.sin(a) * 7, z: c.z - Math.cos(a) * 7 }, vol: 0.9, rate: 0.75, far: 26 }); speak(p, 'lost'); } const q = N.at; if (!q) return null;
  const W = innerWidth, H = innerHeight, k = Math.min(1, (SHINE - N.left) * 1.4, N.left * 0.9); let [x, y, depth] = R.project(v, q.x, floorAt(m, q.x, q.z) + q.y, q.z, W, H); if (depth <= 0.1 || x < 0.03 || x > 0.97) { x = turn(g.yaw, heading(q.x - c.x, q.z - c.z)) > 0 ? 1 : 0; y = 0.45; } return { x: clamp(x * W, 36, W - 36), y: clamp(y * H, 80, H - 100), k };
}
hud.onGuide = () => { snd.startAudio(); inp.lock(); };

/** Долгие звуки места: L.sounds — [имя, звук, громкость, откуда]. Чего в списке больше нет — стихает. */
const breeze = new Map();
function air(list) { const on = new Set(list.map((q) => q[0])); for (const [id, name] of breeze) if (!on.has(id)) snd.loop(id, name, 0); for (const [id, name, vol, o] of list) { breeze.set(id, name); snd.loop(id, name, vol, o); } }
/** Всё, что звучит долго: гул ламп, щиток, предохранитель, далёкий вальс. */
function hears(v, dt) {
  const { w, m } = g, p = me(), s = m.spots; snd.listen(v.cam.x, v.cam.z, g.yaw, (x, z) => sees(m, w.dr, v.cam.x, v.cam.z, x, z) || Math.hypot(x - v.cam.x, z - v.cam.z) < 0.6); const mute = 1 - g.dark * 0.8; if (story.sound(dt, mute)) g.rang = true;
  snd.loop('bed', 'hum', 0.15 * (g.L.hum ?? 1) * mute * (g.lit ?? 1) * g.low1 * (0.75 + 0.25 * flicker(time)), { cut: 5200 }); air(g.L.sounds ? g.L.sounds(w, m, p, time).map(([a, b, v, o]) => [a, b, v * mute, o]) : []); snd.loop('panel', 'buzz', s.panel && g.L.hum !== 0 ? (w.task.power ? 0.42 : 0.26) * mute : 0, { at: s.panel || s.exit, far: 15 }); snd.loop('sign', 'hum', w.open ? 0.5 * mute : 0, { at: s.exit, far: g.L.dread ? 60 : 24, rate: 1.5 }); if (g.L.dread) dreads(v, dt, mute); else snd.loop('drone', 'drone', 0);
  const free = w.it.filter((i) => !i.by && !i.on).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; snd.loop('fuse', 'whine', free?.kind === 'fuse' ? 0.42 * mute : 0, { at: free || s.exit, far: 24 });
  const radio = s.radio || s.mids[Math.floor(s.mids.length / 3)] || s.start; snd.loop('tune', 'tune', s.radio || (g.L.hum !== 0 && time % 170 > 95) ? 0.5 * mute : 0, { at: { x: radio[0], z: radio[1] }, far: 34, line: 'music', slow: 3 });
  g.far -= dt; if (g.far <= 0) { g.far = 16 + Math.random() * 30; const a = Math.random() * 6.28; if (g.L.distant !== '') snd.play(g.L.distant || 'far', { at: { x: v.cam.x + Math.sin(a) * 9, z: v.cam.z + Math.cos(a) * 9 }, far: 22, vol: 0.9 }); }
}
/** Там, где никого нет: лампы погасли — стих и гул, остался низкий фон; остановился — а шаги за спиной смолкли на миг позже. */
function dreads(v, dt, mute) {
  const { w, m } = g, p = me(), D = g.dread || 0; g.look = (g.look ?? 0) - dt;
  if (g.look <= 0) { g.look = 0.4; let n = 0; for (const l of m.lamps) if (l.kind < 2 && Math.abs(l.x - p.x) < 9 && Math.abs(l.z - p.z) < 9) n++; g.want = Math.min(1, n / 5) * g.power; if (!g.told.has('odd') && m.props.some((q) => /^(odd|back|sit|scare)/.test(q.kind) && Math.hypot(q.x - p.x, q.z - p.z) < 9 && Math.abs(turn(g.yaw, heading(q.x - p.x, q.z - p.z))) < 0.7 && sees(m, w.dr, p.x, p.z, q.x, q.z))) { g.told.add('odd'); speak(p, 'odd'); } }
  g.lit = lerp(g.lit ?? 1, g.want, 1 - Math.exp(-dt * 0.9)); snd.loop('drone', 'drone', (0.1 + D * 0.5 + (1 - g.lit) * 0.16) * mute, { cut: 380 + D * 500, slow: 2 });
  if (p.mv > 1) g.went = Math.min(20, (g.went || 0) + dt); else if (p.mv < 0.1 && g.went) { if (g.went > 7 && D > 0.2 && Math.random() < 0.4) { const b = { x: p.x - Math.sin(g.yaw) * 5, z: p.z + Math.cos(g.yaw) * 5 }; foot(b.x, b.z, 0, { at: b, vol: 0.55, far: 12, late: 0.42 }); foot(b.x, b.z, 0, { at: b, vol: 0.4, far: 12, late: 0.95 }); } g.went = 0; }
  g.far -= dt * D * 1.3;
}
/** Вид за меню: камера медленно поворачивается в пустых комнатах. */
function idle(dt) {
  if (!ghost) { const m = LEVELS[0].build(77, 2), best = m.spots.mids.map(([x, z]) => { let v = 0, a = 0; for (let k = 0; k < 24; k++) { const q = k / 24 * 6.283, d = ray(m, null, x, z, Math.sin(q), -Math.cos(q), 26); if (d > v) { v = d; a = q; } } return { x, z, a, v }; }).sort((p, q) => Math.abs(p.v - 19) - Math.abs(q.v - 19))[0]; ghost = { m, ...best, w: { lv: 0, dr: m.doors.map((_, i) => ({ o: 0, k: i % 3 === 0 ? 1 : 0 })), it: [], pl: [], task: { in: 1, power: 0 }, open: 0, done: 0 } }; }
  if (!ghost.on) { R.setLevel(ghost.m, LEVELS[0].look); ghost.on = true; } snd.listen(ghost.x, ghost.z, 0, () => true); air([]); for (const k of ['panel', 'sign', 'fuse', 'drone']) snd.loop(k, 'hum', 0); snd.loop('bed', 'hum', 0.07, { cut: 2600 }); snd.loop('tune', 'tune', 0.55, { cut: 5200, line: 'music', slow: 1.2 });
  const cam = { x: ghost.x, y: 1.55, z: ghost.z, a: ghost.a - 0.16 + Math.sin(time * 0.11) * 0.14, pi: Math.sin(time * 0.17) * 0.02 }; R.draw({ cam, ...lens(), boxes: boxes(ghost.w, ghost.m, time), sprites: sprites(ghost.w, ghost.m, cam, (i, o) => o, 0, time, 30), torches: [], flick: flicker(time), power: 1, fade: 0.12 * (1 - Math.min(1, time / 2)), fear: 0, bright: save.set.bright, t: time });
}
/** Счётчик кадров: среднее за полсекунды, иначе число мелькает и его не прочесть. */
const meter = { e: $('fps'), t: 0, n: 0 };
function count(ms) {
  const { e } = meter, on = save.set.fps; if (e.hidden === on) { e.hidden = !on; e.textContent = ''; meter.t = meter.n = 0; } if (!on) return;
  meter.t += ms; meter.n++; if (meter.t < 500) return; e.textContent = TEXT.settings.fpsNow(Math.round(meter.n * 1000 / meter.t)); meter.t = meter.n = 0;
}
function frame(t) {
  requestAnimationFrame(frame); count(t - prev); const dt = Math.min(0.1, Math.max(0, (t - prev) / 1000)); prev = t; if (R.ready) time += dt; fit(); adapt(dt); inp.poll(dt);
  if (!g) { idle(dt); return; } if (ghost) ghost.on = false; if (inp.playing) { const [a, b] = inp.look(), p = me(); if (story.held) story.look(a, b); else if (p) { g.yaw += a; g.pitch = clamp(g.pitch + b, -1.25, 1.25); } hands(); if (g) story.update(dt); } if (!g) return;
  live(dt); if (!g || !me()) return; track(dt); const v = view(dt); if (!v) return; R.draw(v); words(v, dt); hears(v, dt);
}
/** Размер холста: по экрану, но не больше, чем нужно: кадр всё равно увеличивается из маленького. */
function fit() { const d = Math.min(devicePixelRatio || 1, Math.sqrt(2.2e6 / Math.max(1, innerWidth * innerHeight))), W = Math.max(2, Math.round(canvas.clientWidth * d)), H = Math.max(2, Math.round(canvas.clientHeight * d)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } }

// ---------------------------------------------------------------- меню
function tune() { const s = save.set; inp.sens = s.sens; inp.invert = s.invert; snd.setVolume('sfx', s.sfx); snd.setVolume('music', s.music); persist(); }
const opened = (s) => Math.min(s.open, LEVELS.length);
const app = {
  save, inp, persist, tune, inNet, solo, resume, quit, leaveNet, playing: () => !!g, again, invite: (COOP && new URLSearchParams(location.search).get('room')) || '', nextLevel: 0, next: () => { if (inNet()) app.startNet(app.nextLevel); else solo(app.nextLevel); },
  net(name, code) { snd.startAudio(); net.enter(name, code); }, room: () => ({ code: net.room, you: net.you, host: net.host, players: net.players, heroes: lobby.heroes }), wish(h) { save.hero = h; persist(); if (net.isHost) { lobby.wish[net.you] = h; lobby.heroes = cast(lobby.heroes, net.players, lobby.wish); tellLobby(); menu.refresh(); } else net.say({ k: 'hero', hero: h }); },
  startNet(lv) { built(lv, () => { const w = createWorld(lv, seed(), net.players.map((p) => ({ id: p.id, hero: lobby.heroes[p.id] }))); w.pl.forEach((p) => { p.away = net.players.find((q) => q.id === p.id)?.away ? 1 : 0; }); enter(w, true); net.say(pack(w, [])); }); },
  cardWindow: () => createCardWindow({ game: 'ALMOST', words: TEXT.card.window, locale: LANG === 'ru' ? 'ru-RU' : 'en-GB', look: { cover: 'icons/cover.webp', size: TEXT.card.size, stripe: '#d3bd68' }, main: 'item main', side: 'item', limits: { longest: 2e4, heaviest: 2e5 }, read: () => (save.played ? { text: JSON.stringify(save), lines: TEXT.card.lines(TEXT.heroes[save.hero].name, opened(save)), tag: save.hero } : null), parse: readSave, about: (s) => TEXT.card.about(TEXT.heroes[s.hero].name, opened(s)), write: (s) => { Object.assign(save, fresh(), s); tune(); return persist(); } }),
};
const menu = createMenu($('menu'), app); inp.onNav = (d) => menu.nav(d); inp.onFirst = snd.startAudio; inp.onLost = () => { if (g && inp.playing && inp.dev === 'keyboard') pause(); }; inp.onDev = (d) => { document.documentElement.dataset.dev = d; };
if (R) { tune(); snd.prepare(); const was = net.back(); if (was) { menu.show('net'); menu.status(TEXT.net.connecting); net.enter(was.name, was.room, was.key); } else menu.show(app.invite ? 'net' : 'title'); requestAnimationFrame((t) => { prev = t; frame(t); }); }
export { app, net, save, inp, R as rend, auto, story, menu };   // для проверок
export const peek = () => g;
