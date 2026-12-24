// Меню: обычные кнопки страницы. По ним ходят мышью, пальцем, стрелками и геймпадом.
import { TEXT } from '../texts.js';
import { HEROES } from './sim.js';
import { LEVELS, ready } from './levels/index.js';
import { named } from './input.js';
import { LINES, RANGES } from './saves.js';
import { SEATS } from './coop.js';
import { face } from './artist.js';
import { CROP } from './painter.js';

const M = TEXT.menu, el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** app — что меню умеет просить у игры: см. main.js. */
export function createMenu(root, app) {
  let now = null, arg = null, back = null, card = null;
  const box = (title, wide) => { const s = el('section', 'screen' + (wide ? ' wide' : '')); if (title) s.append(el('h2', '', title)); return s; };
  const btn = (text, f, cls = 'item') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = f; return b; }, list = (...b) => { const d = el('div', 'list'); d.append(...b.filter(Boolean)); return d; };
  const goBack = (f, text = M.back) => { back = f; return btn(text, f, 'item quiet'); };
  const portrait = (id) => { const c = el('canvas'); c.width = CROP.w * CROP.k; c.height = CROP.h * CROP.k; face(id).then((p) => c.getContext('2d').drawImage(p, 0, 0)); return c; };
  /** Три героя; busy — кого уже заняли. */
  const heroes = (mine, busy, pick) => { const d = el('div', 'heroes'); for (const id of HEROES) { const b = btn('', () => pick(id), 'hero'); b.append(portrait(id), el('b', '', TEXT.heroes[id].name), el('small', '', TEXT.heroes[id].about)); b.setAttribute('aria-pressed', String(id === mine)); b.disabled = busy.includes(id); d.append(b); } return d; };
  const S = {
    title() {
      const s = box(); s.classList.add('title'); const h = el('h1', 'logo', TEXT.title.slice(0, -1)); h.append(el('span', '', TEXT.title.slice(-1))); const p = btn(M.play, () => show('hero'), 'item main');
      s.append(h, list(p, btn(M.net, () => show('net')), btn(M.card, () => show('card')), btn(M.settings, () => show('settings')), btn(M.help, () => show('help')))); back = null; return s;
    },
    hero() {
      const s = box(M.hero, true), go = ready(app.save.open).length > 1 ? () => show('level') : () => app.solo(0);
      s.append(heroes(app.save.hero, [], (id) => { app.save.hero = id; app.persist(); show('hero', null, id); }), list(btn(M.play, go, 'item main'), goBack(() => show('title')))); return s;
    },
    wait() { back = null; return box(M.wait); },
    level() { const s = box(M.level); s.append(list(...ready(app.save.open).map((i) => btn(TEXT.levels[LEVELS[i].id].name, () => app.solo(i), i ? 'item' : 'item main')), goBack(() => show('hero')))); return s; },
    pause() { const s = box(app.inNet() ? M.pauseNet : M.pause); s.append(list(btn(M.goOn, app.resume, 'item main'), btn(M.know, () => show('know')), btn(M.help, () => show('help', 'pause')), btn(M.settings, () => show('settings', 'pause')), app.inNet() ? null : btn(M.again, app.again), btn(app.inNet() ? M.leaveNet : M.leave, app.quit, 'item quiet'))); back = app.resume; return s; },
    know() { const s = box(M.know); if (!app.save.know.length) s.append(el('p', '', M.knowNone)); for (const id of app.save.know) { const b = TEXT.beings[id]; if (!b) continue; const d = el('div', 'know'); d.append(el('b', '', b.name), el('p', '', b.know)); s.append(d); } s.append(list(goBack(() => show('pause')))); return s; },
    help(from) { const s = box(M.help, true), d = el('dl', 'keys'); for (const [what, by] of TEXT.help) d.append(el('dt', '', what), el('dd', '', named(by[app.inp.dev], app.inp.dev, app.inp.brand, TEXT))); s.append(d, list(goBack(() => show(from || 'title')))); return s; },
    settings(from) {
      const s = box(M.settings), T = TEXT.settings, set = app.save.set; const show1 = { sens: (v) => v.toFixed(1), fov: (v) => v + '°', bright: (v) => Math.round(v * 100) + '%', sfx: (v) => Math.round(v * 100) + '%', music: (v) => Math.round(v * 100) + '%' };
      const label = { sens: T.look, fov: T.fov, bright: T.bright, sfx: T.sfx, music: T.music }; for (const k of ['sens', 'fov', 'bright', 'sfx', 'music']) { const r = el('label', 'row'), i = el('input'), o = el('output', '', show1[k](set[k])); i.type = 'range'; [i.min, i.max, i.step] = RANGES[k]; i.value = set[k]; i.oninput = () => { set[k] = +i.value; o.textContent = show1[k](set[k]); app.tune(); }; r.append(el('span', '', label[k]), o, i); s.append(r); }
      const flip = (name, get, next) => { const r = el('div', 'row'), b = btn(get(), () => { next(); b.textContent = get(); app.tune(); }); b.setAttribute('aria-label', name); r.append(el('span', '', name), b); s.append(r); };
      flip(T.lines, () => T.lineNames[set.lines], () => { set.lines = LINES[(LINES.indexOf(set.lines) + 1) % LINES.length]; }); flip(T.bob, () => (set.bob ? T.on : T.off), () => { set.bob = !set.bob; }); flip(T.invert, () => (set.invert ? T.on : T.off), () => { set.invert = !set.invert; }); s.append(list(goBack(() => show(from || 'title')))); return s;
    },
    card() { const s = box(M.card, true); card ||= app.cardWindow(); s.append(card.root, list(goBack(() => show('title')))); setTimeout(() => card.open(), 0); return s; },
    net(msg) {
      const s = box(TEXT.net.title), f = el('form', 'screen'), name = el('input', 'text'), code = el('input', 'text code'), st = el('p', 'status', msg || ''); name.maxLength = 16; name.value = app.save.name; name.autocomplete = 'off'; code.maxLength = 9; code.autocapitalize = 'characters'; code.spellcheck = false; code.autocomplete = 'off'; code.value = arg?.code || app.invite || ''; st.setAttribute('role', 'status');
      const field = (t, i) => { const l = el('label', 'field', t); l.append(i); return l; }, who = () => { app.save.name = name.value.trim(); app.persist(); st.textContent = TEXT.net.connecting; return app.save.name || TEXT.net.nameNone; };
      const j = el('div', 'join'); const enter = btn(TEXT.net.join, null, 'item main'); enter.type = 'submit'; j.append(field(TEXT.net.code, code), enter); f.onsubmit = (e) => { e.preventDefault(); const c = code.value.replace(/[^a-z0-9]/gi, '').toUpperCase(); if (c) app.net(who(), c); else code.focus(); };
      f.append(field(TEXT.net.name, name), btn(TEXT.net.create, () => app.net(who(), '')), j, st); s.append(el('p', '', TEXT.net.about), f, list(goBack(() => { app.leaveNet(); show('title'); }))); return s;
    },
    room() {
      const N = app.room(), s = box(TEXT.net.room, true), st = el('p', 'status', arg || ''), mine = N.heroes[N.you], seats = el('ul', 'seats'); st.setAttribute('role', 'status');
      for (let i = 0; i < SEATS; i++) { const p = N.players[i], li = el('li', p ? '' : 'none'); if (p) li.append(el('span', '', p.name + (N.heroes[p.id] ? ` · ${TEXT.heroes[N.heroes[p.id]].name}` : '')), el('span', '', p.away ? TEXT.net.away : [p.id === N.you && TEXT.net.you, p.id === N.host && TEXT.net.host].filter(Boolean).join(', '))); else li.textContent = TEXT.net.free; seats.append(li); }
      const link = btn(TEXT.net.copy, async () => { try { await navigator.clipboard.writeText(`${location.origin}${location.pathname}?room=${N.code}`); st.textContent = TEXT.net.copied; } catch { st.textContent = TEXT.net.byHand; } }), busy = N.players.filter((p) => p.id !== N.you).map((p) => N.heroes[p.id]);
      const go = N.you === N.host ? ready(Math.max(1, app.save.open)).map((i, k, all) => btn(all.length > 1 ? TEXT.levels[LEVELS[i].id].name : TEXT.net.start, () => app.startNet(i), i ? 'item' : 'item main')) : []; if (!go.length) st.textContent ||= TEXT.net.waitHost;
      const code = el('div', 'bigcode', N.code); s.append(code, seats, heroes(mine, busy, app.wish), st, list(...go, link, goBack(() => { app.leaveNet(); show('title'); }, M.leaveNet))); return s;
    },
    end(r) { const s = box(TEXT.end.title); s.append(el('p', '', TEXT.levels[r.id].name), el('p', '', TEXT.end.time(clock(r.time))), r.calm ? '' : el('p', '', TEXT.end.got(r.got))); if (r.last) s.append(el('p', '', TEXT.end.more)); const out = app.inNet() ? () => show('room') : app.quit; s.append(list(r.last ? null : btn(M.next, app.next, 'item main'), btn(app.inNet() ? TEXT.net.room : M.home, out, r.last ? 'item main' : 'item'))); back = out; return s; },
  };
  const parts = () => [...root.querySelectorAll('button:not(:disabled), input:not([type=file]), textarea')].filter((e) => e.offsetParent !== null);
  function show(name, a = null, keep = null) {
    now = name; arg = a; const s = S[name](a); root.replaceChildren(s); root.hidden = false; root.classList.toggle('over', app.playing()); root.scrollTop = 0; const F = parts(), f = (keep && F.find((e) => e.getAttribute('aria-pressed') === 'true')) || s.querySelector('.item.main:not(:disabled)') || F[0]; if (f && !(app.inp.dev === 'touch' && f.tagName === 'INPUT')) f.focus({ preventScroll: true });
  }
  return {
    show, hide() { now = null; root.hidden = true; root.replaceChildren(); }, get at() { return now; }, refresh() { if (now) { const v = root.scrollTop; show(now, arg); root.scrollTop = v; } }, status(t) { const s = root.querySelector('.status'); if (s) s.textContent = t; },
    /** Ход по кнопкам: в ту сторону, куда нажали, к ближайшей. */
    nav(d) {
      if (!now) return; if (d === 'back') { if (back) back(); return; } const F = parts(), cur = F.includes(document.activeElement) ? document.activeElement : null; if (d === 'ok') { if (cur) cur.tagName === 'INPUT' ? cur.focus() : cur.click(); else F[0]?.focus(); return; } if (!cur) { F[0]?.focus(); return; }
      if (cur.type === 'range' && (d === 'left' || d === 'right')) { cur[d === 'left' ? 'stepDown' : 'stepUp'](); cur.dispatchEvent(new Event('input')); return; }
      const a = cur.getBoundingClientRect(), cx = a.x + a.width / 2, cy = a.y + a.height / 2; let best = null, v = 1e9; for (const e of F) { if (e === cur) continue; const b = e.getBoundingClientRect(), dx = b.x + b.width / 2 - cx, dy = b.y + b.height / 2 - cy, [main, side] = d === 'up' ? [-(b.bottom - a.bottom), dx] : d === 'down' ? [b.top - a.top, dx] : d === 'left' ? [-dx, dy] : [dx, dy]; if (main < 4) continue; const over = d === 'up' || d === 'down' ? b.left < a.right && b.right > a.left : b.top < a.bottom && b.bottom > a.top; if (!over && (d === 'left' || d === 'right')) continue; const q = main + Math.abs(side) * (over ? 0.2 : 2); if (q < v) { v = q; best = e; } } if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); }
    },
  };
}
