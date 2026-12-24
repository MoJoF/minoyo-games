// История героя внутри игры. У каждого своя подача, поэтому и экрана три:
// Аврора смотрит плёнку через видоискатель, Ричард говорит по телефону на ходу, Рэйчел держит в руках рисунок и переворачивает его.
// Главы видит только тот, кто играет этим героем: друзья видят, что он смотрит туда, где ничего нет.
import { TEXT } from '../texts.js';
import { CHAPTERS, hold, NEAR, placeTale, reader, waits } from './tale.js';
import { clamp, heading, lerp, smooth, turn } from './math.js';
import { floorAt } from './map.js';
import { advance, calm } from './rig.js';
import { named } from './input.js';
import { drawing, PAGE } from './crayon.js';

const el = (tag, cls = '', text = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; e.append(...kids); return e; };
const S = TEXT.story, LENS = 1.2, TONE = { lev: 1, richard: 0.84, aurora: 1.34, rachel: 1.42, girl: 1.72, boy: 1.55, operator: 0.92, stranger: 0.74 };   // высота голоса
export const nameOf = (who) => (who ? S.who[who] || TEXT.heroes[who].name : ''), two = (n) => String(Math.floor(n)).padStart(2, '0'), clockOf = (t) => `${two(t / 3600)}:${two(t / 60 % 60)}:${two(t % 60)}`;
const calmed = matchMedia('(prefers-reduced-motion: reduce)');

/** o: inp, snd, save, persist, hud (надписи), hudRoot. */
export function createStory(root, { inp, snd, save, persist, hud, hudRoot }) {
  let tale = null, run = null, w = null, m = null, shift = 0, beat = 0, page = null; const cue = el('i', 'cue'); hudRoot.append(cue); cue.hidden = true;
  const read = () => save.tales[tale.hero], known = () => read().includes(tale.id), word = (s) => named(s, inp.dev, inp.brand, TEXT);
  root.addEventListener('click', (e) => { if (run && !e.target.closest('button')) inp.press('use'); });
  const buttons = () => { const b = (text, k) => { const q = el('button', 'item' + (k === 'use' ? ' main' : ''), text); q.type = 'button'; q.tabIndex = -1; q.onclick = () => inp.press(k); return q; }; return el('div', 'pair', '', b(S.next, 'use'), b(S.close, 'low')); };
  /** Экран под героя. Всё лежит в run.e, чтобы не искать на странице. */
  const LOOK = {
    aurora(T) {
      const grain = el('canvas', 'grain'); grain.width = 288; grain.height = 216; const code = el('span', 'code', clockOf(0)), film = el('div', 'film' + (T.blank ? ' blank' : ''), '', grain, el('span', 'rec' + (T.live ? ' live' : ''), T.live ? S.rec : S.tape), el('i', 'bat'), code, el('span', 'cass', `${T.at}  ${T.name}`), ...[0, 1, 2, 3].map((k) => el('i', 'nook n' + k))); if (T.blank) film.append(el('b', 'none', S.noPicture));
      const line = el('p', 'line'), keys = el('p', 'keys'); root.replaceChildren(film, line, keys, buttons()); return { film, grain, code, line, keys };
    },
    richard(T) {
      const wave = el('canvas', 'wave'); wave.width = 240; wave.height = 36; const code = el('span', 'code', T.at), line = el('p', 'line'), asks = el('div', 'asks'), panel = el('div', 'call', '', el('header', '', '', el('b', '', S.call), code, wave), line, asks); root.replaceChildren(panel); return { panel, wave, code, line, asks };
    },
    rachel(T, id) {
      const back = el('div', 'back'), front = page?.id === id ? page.c : drawing(id, T.page, { k: Math.min(1.5, Math.max(1, devicePixelRatio || 1)) }); page = { id, c: front }; front.className = 'front'; const leaf = el('div', 'leaf', '', el('div', 'turn', '', front, back)), line = el('p', 'line'), keys = el('p', 'keys'); root.replaceChildren(leaf, line, keys, buttons()); return { leaf, back, line, keys };
    },
  };
  const say = (who, text) => { const L = run.e.line; L.textContent = ''; L.hidden = !text; L.classList.toggle('plain', !who); if (who) L.append(el('b', who, nameOf(who) + ':')); L.append(text); };

  // ---------------------------------------------------------------- ход главы
  function open() {
    const { hero, id } = tale, T = TEXT.tales[hero][id]; run = { T, R: reader(T, save.said, id), t: 0, left: 0.9, now: null, sel: 0, voice: 0, vt: 0, who: '', glitch: 0, look: [0, 0], cast: {}, first: true }; root.className = hero; root.hidden = false; run.e = LOOK[hero](T, id); say('', ''); snd.play(hero === 'rachel' ? 'paper' : 'clack', { vol: 0.8 }); if (hero !== 'richard') hudRoot.classList.add('away'); else { hudRoot.classList.add('calling'); if (!save.tips.includes('talk')) hud.tip(TEXT.tips.talk[inp.dev], { first: true, seen() { save.tips.push('talk'); persist(); } }); }
  }
  function shut() { if (!run) return; run = null; root.hidden = true; root.replaceChildren(); hudRoot.classList.remove('away', 'calling'); beat = 6; }
  /** Глава кончилась: запоминаем и говорим, где перечитать. */
  function learn() {
    const L = read(), { id } = tale; if (run.R.picks) save.said[id] = run.R.picks; const news = !L.includes(id); if (news) L.push(id); persist(); if (!news) return; hud.note(S.part(L.length, CHAPTERS.length) + (L.length < 3 ? `. ${S.saved}` : ''));
    if (id === 'district') hud.note(S.lastOpen); if (Object.values(save.tales).every((q) => q.length === CHAPTERS.length)) hud.note(S.fourOpen);
  }
  function next() { const q = run.R.next(); run.first = false; show(q); }
  function show(q) {
    run.now = q; const { hero } = tale, e = run.e; if (!q) { learn(); snd.play(hero === 'rachel' ? 'paper' : 'clack', { vol: 0.6 }); shut(); return; }
    if (q.ask) { run.sel = 0; run.moved = false; say('', ''); e.asks.replaceChildren(...q.ask.map((t, i) => { const b = el('button', 'ask', '', el('i', '', String(i + 1)), t); b.type = 'button'; b.tabIndex = -1; b.onclick = (ev) => { ev.stopPropagation(); pick(i); }; return b; })); mark(); return; }
    if (q.text !== undefined && q.who === undefined) {   // оборот листа: абзац за абзацем
      if (q.flip) { e.leaf.classList.add('over'); e.back.append(el('h3', '', q.flip)); snd.play('paper', { vol: 0.8 }); } e.back.append(el('p', '', q.text)); say('', ''); requestAnimationFrame(() => e.back.scrollTo({ top: e.back.scrollHeight, behavior: calmed.matches ? 'auto' : 'smooth' })); run.left = 1e9; run.voice = 0; run.who = ''; return;
    }
    say(q.who, q.text); run.who = q.who; run.left = hero === 'rachel' ? 1e9 : hold(q.text); run.voice = q.who ? Math.min(4, Math.ceil(q.text.length / 30)) : 0; run.vt = 0; if (hero === 'aurora') act(q);
  }
  function pick(i) { if (!run?.now?.ask) return; run.e.asks.replaceChildren(); snd.play('tick', { vol: 0.3 }); show(run.R.pick(i)); }
  const mark = () => [...run.e.asks.children].forEach((b, i) => b.classList.toggle('on', i === run.sel));

  // ---------------------------------------------------------------- кто стоит перед камерой
  const spot = (across, near = 0) => { const s = tale.stage, a = s.a; return { x: s.x + Math.cos(a) * across * s.side - Math.sin(a) * near, z: s.z + Math.sin(a) * across * s.side + Math.cos(a) * near }; }, blink = () => { run.glitch = 0.4; };
  /** Знаки в тексте: вошёл, машет, сел, встал, отвернулся, повернулся, ушёл; девочка рядом и снова один. */
  function act({ who, cue: c }) {
    const s = tale.stage, K = run.cast, wide = s.room >= 1.5, put = (kind, p) => { const q = { rig: calm(kind), ...p, a: s.a + Math.PI, y: floorAt(m, p.x, p.z), o: { low: 0 }, to: null, back: 0 }; K[kind] = q; return q; };
    if (!K.lev && ((who === 'lev' && !run.gone) || ['comes', 'waves', 'sits', 'stands', 'front', 'back'].includes(c))) { run.gone = false; if (c === 'comes' && wide) { const q = put('lev', spot(s.room)); q.to = spot(0); } else { put('lev', spot(0)); blink(); } }
    const L = K.lev; if (L) { if (c === 'waves') L.rig.call = 1; if (c === 'sits') L.o.low = 1; if (c === 'stands' || c === 'comes') L.o.low = 0; if (c === 'back') L.back = 1; if (c === 'front') L.back = 0; if (c === 'leaves') { run.gone = true; L.o.low = 0; if (wide) { L.to = spot(s.room + 0.4); L.off = true; } else { delete K.lev; blink(); } } }
    if (c === 'girl') { put('girl', s.room >= 1 ? spot(0.72, 0.2) : spot(0.4, 0.5)); blink(); } if (c === 'alone' && K.girl) { delete K.girl; blink(); }
  }
  function moveCast(dt) {
    const s = tale.stage, face = heading(tale.x - s.x, tale.z - s.z); for (const [k, q] of Object.entries(run.cast)) {
      const { x, z, a } = q; let want = q.back ? face + Math.PI : face; if (q.to) { const dx = q.to.x - x, dz = q.to.z - z, d = Math.hypot(dx, dz), v = Math.min(d, 1.45 * dt); if (d < 0.03) { q.to = null; if (q.off) { delete run.cast[k]; continue; } } else { q.x += dx / d * v; q.z += dz / d * v; want = heading(dx, dz); } }
      q.a += turn(a, want) * (1 - Math.exp(-dt * 9)); q.y = floorAt(m, q.x, q.z); q.rig.say = run.who === k && run.vt > 0 && Math.sin(run.t * 15) > -0.25; advance(q.rig, q.o, dt, q.x - x, q.z - z, q.a, a);
    }
  }

  // ---------------------------------------------------------------- рисунки поверх кадра
  function grain(dt) { run.gt = (run.gt || 0) - dt; run.glitch = Math.max(0, run.glitch - dt); const c = run.e.grain, hard = run.glitch > 0; run.e.film.classList.toggle('jump', hard); if (run.gt > 0 || (calmed.matches && run.drawn)) return; run.drawn = true; run.gt = 0.085; const g = c.getContext('2d'), d = g.createImageData(c.width, c.height), A = d.data; for (let i = 0; i < A.length; i += 4) { const v = Math.random() * 255; A[i] = A[i + 1] = A[i + 2] = v; A[i + 3] = 255; } g.putImageData(d, 0, 0); }
  function wave() { const c = run.e.wave, g = c.getContext('2d'), k = run.vt > 0 ? 1 : 0.08, W = c.width, H = c.height; g.clearRect(0, 0, W, H); g.fillStyle = run.who === 'richard' ? '#d9a27c' : '#ffd98a'; for (let x = 0; x < W; x += 6) { const u = x / W, a = Math.abs(Math.sin(run.t * 9 + x * 0.21) * Math.sin(run.t * 5.3 + x * 0.057)) * Math.sin(Math.PI * u), h = Math.max(2, a * k * H); g.fillRect(x, (H - h) / 2, 3, h); } }

  const api = {
    /** Новое место: ставим главу. Пока «Обычный район» не прочитан, последней главы нет. */
    enter(g, hero) { api.leave(); w = g.w; m = g.m; const id = g.L.id; tale = waits(id, save.tales[hero]) ? placeTale(w, m, w.lv, hero) : null; if (tale) tale.id = id; beat = 3; return tale && !known() ? tale : null; },
    leave() { if (tale && run && tale.hero === 'richard' && run.R.done > run.R.all * 0.5) learn(); shut(); tale = null; cue.hidden = true; shift = 0; snd.loop('tape', 'tape', 0); },
    sync(world) { w = world; },
    /** Меню поверх игры прячет главу; она ждёт. */
    show(on) { root.hidden = !on || !run; }, get on() { return !!run; }, get held() { return !!run && tale.hero !== 'richard'; }, get tale() { return tale; }, get run() { return run; }, next: () => run && next(), pick,
    near(p) { if (!tale || run) return false; const dx = tale.x - p.x, dz = tale.z - p.z, d = Math.hypot(dx, dz); return d < NEAR && Math.abs(turn(p.a, heading(dx, dz))) < (d < 0.7 ? 1.6 : 0.95) && Math.abs(floorAt(m, tale.x, tale.z) - p.y) < 1.2; },
    prompt: () => (known() ? S.again : S.use)[tale.hero],
    /** Кнопки. busy — рядом есть своё дело места. Возвращает true, если глава держит руки. */
    keys(p, busy) {
      const one = inp.take('one'), dbl = inp.take('two'), up = inp.take('up'), down = inp.take('down');
      if (!run) { if (!busy && api.near(p) && inp.take('use')) { open(); return true; } return false; }
      if (tale.hero === 'richard') { if (run.now?.ask) { if (one || dbl) { pick(dbl ? 1 : 0); return false; } if (up || down) { run.sel = down ? 1 : 0; run.moved = true; mark(); } if ((!busy || run.moved) && inp.take('use')) pick(run.sel); } else if (!busy && run.t > 0.4 && inp.take('use')) next(); return false; }
      if (inp.take('low')) { snd.play(tale.hero === 'rachel' ? 'paper' : 'clack', { vol: 0.5 }); shut(); } else if (inp.take('use') && run.t > 0.5) next(); inp.take('light'); inp.take('call'); return true;
    },
    look(a, b) { if (run) { run.look[0] = clamp(run.look[0] + a, -0.6, 0.6); run.look[1] = clamp(run.look[1] + b, -0.3, 0.3); } },
    update(dt) {
      if (!tale) return; const film = run && tale.hero === 'aurora'; shift = clamp(shift + (film ? dt : -dt) / 0.6); if (!run) return; if (w.done && api.held) { shut(); return; }
      run.t += dt; run.left -= dt; run.vt -= dt; if (run.vt <= 0 && run.voice > 0) { const r = TONE[run.who] || 1, own = run.who === tale.hero; run.voice--; run.vt = 1.02 / r; snd.play('voice', { vol: tale.hero === 'rachel' ? 0.2 : own ? 0.3 : 0.5, rate: r, cut: own ? 5200 : tale.hero === 'richard' ? 2100 : 3000 }); }
      if (film) { moveCast(dt); grain(dt); run.e.code.textContent = clockOf(run.t); } if (tale.hero === 'richard') { wave(); if (/^\d/.test(run.T.at)) { const [a, b, c] = run.T.at.split(':').map(Number); run.e.code.textContent = clockOf(a * 3600 + b * 60 + c + run.t); } }
      if (run.e.keys) { const t = inp.dev === 'touch' ? '' : word(S.keys[tale.hero]); if (run.e.keys.textContent !== t) run.e.keys.textContent = t; root.classList.toggle('touch', inp.dev === 'touch'); } if (run.left <= 0 && !run.now?.ask) next();
    },
    /** Камера плавно уходит на штатив и возвращается. v — кадр из main.js. */
    aim(v) {
      if (!tale?.stage || shift <= 0) return v; const k = smooth(0, 1, shift), c = v.cam, [la, lb] = run?.look || [0, 0]; Object.assign(c, { x: lerp(c.x, tale.x, k), y: lerp(c.y, floorAt(m, tale.x, tale.z) + LENS, k), z: lerp(c.z, tale.z, k), a: c.a + turn(c.a, tale.stage.a + la) * k, pi: lerp(c.pi, -0.05 + lb, k), roll: c.roll * (1 - k) });
      const H = Math.min(innerHeight, innerWidth * 0.75); v.fov = lerp(v.fov, Math.min(2.2, 2 * Math.atan(Math.tan(0.47) * innerHeight / H)), k); return v;
    },
    get filming() { return shift > 0.5; },
    /** Вещи истории и те, кто в кадре: для scene.js. */
    folk() { if (!tale) return []; const L = shift > 0.35 ? [] : [{ kind: tale.kind, x: tale.x, z: tale.z, self: 0.12 }]; for (const q of tale.trail) L.push({ kind: 'whirl', x: q.x, z: q.z, up: q.up, self: 0.06 }); if (run) for (const [k, q] of Object.entries(run.cast)) { L.push(q); if (k === 'girl' && CHAPTERS.indexOf(tale.id) >= CHAPTERS.indexOf('snow')) L.push({ kind: 'coat', x: q.x + Math.sin(q.a) * 0.05, z: q.z - Math.cos(q.a) * 0.05 }); } return L; },
    /** Знак на экране: где глава. Далёкую не показываем, найденную — только пока не прочитана. */
    mark(v, project, sees, yaw) {
      const d = tale && !run && !known() ? Math.hypot(tale.x - v.cam.x, tale.z - v.cam.z) : 99; if (d > 28 || d < 1.3) { cue.hidden = true; return; } const y = floorAt(m, tale.x, tale.z) + (tale.kind === 'camera' ? 1.95 : 1.15), W = innerWidth, H = innerHeight; let [sx, sy, depth] = project(v, tale.x, y, tale.z, W, H); if (depth <= 0.1 || sx < 0.03 || sx > 0.97) { sx = turn(yaw, heading(tale.x - v.cam.x, tale.z - v.cam.z)) > 0 ? 1 : 0; sy = 0.45; }
      cue.hidden = false; cue.className = 'cue ' + tale.hero; cue.style.opacity = (clamp(1.35 - d / 26) * (sees ? 1 : 0.5)).toFixed(2); cue.style.transform = `translate(${clamp(sx * W, 34, W - 34).toFixed(1)}px, ${clamp(sy * H, 70, H - 90).toFixed(1)}px)`;
    },
    /** Телефон звонит, камера шуршит плёнкой, у рисунка кто-то напевает. Возвращает true, когда прозвучал зов: в темноте его видно лидару. */
    sound(dt, mute) {
      if (!tale) return false; const { hero } = tale, wait = !run && !known(); snd.loop('tape', 'tape', hero === 'aurora' && (run || wait) ? (run ? 0.3 : 0.5) * mute : run && hero === 'richard' ? 0.05 : 0, run ? { cut: 5200 } : { at: tale, far: 22 }); if (!wait) return false; beat -= dt; if (beat > 0) return false;
      if (hero === 'richard') { beat = 5.4; snd.play('ring', { at: tale, vol: 0.7, far: 46 }); } else if (hero === 'rachel') { beat = 12; snd.play('lull', { at: tale, vol: 0.4, far: 30, rate: 1.12 }); } else beat = 6; return true;
    },
  };
  return api;
}
