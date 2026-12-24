// Надписи поверх игры: задание, подсказка на прицеле, реплики, друзья, кнопки на телефоне. Меняем страницу, только когда что-то изменилось.
import { TEXT } from '../texts.js';
import { named, promptText, STICK } from './input.js';

const el = (cls, text = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
export function createHud(root, inp) {
  const was = new Map(), set = (key, v, f) => { if (was.get(key) !== v) { was.set(key, v); f(v); } }, add = (...a) => { const e = el(...a); root.append(e); return e; };
  const dot = add('dot'), goal = add('goal', '', 'p'), mates = add('mates'), prompt = add('prompt', '', 'button'), talk = add('talk', '', 'p'), tip = add('tip', '', 'p'), breath = add('breath'), card = add('card'), stick = add('stick'), guide = add('guide', '', 'p'), glint = add('glint');
  const bar = document.createElement('i'), knob = document.createElement('i'), title = document.createElement('h2'), lead = document.createElement('p'); breath.append(bar); stick.append(knob); card.append(title, lead); prompt.tabIndex = -1; prompt.type = 'button'; stick.style.position = 'absolute';
  const btns = Object.fromEntries(['low', 'light', 'call', 'pause'].map((k) => { const b = add('btn ' + k, TEXT.touch[k], 'button'); b.type = 'button'; b.tabIndex = -1; b.addEventListener('pointerdown', (e) => { e.preventDefault(); inp.press(k); }); return [k, b]; }));
  prompt.addEventListener('pointerdown', (e) => { e.preventDefault(); inp.press('use'); }); for (const e of [talk, tip]) e.setAttribute('role', 'status');
  let said = [], sayT = 0, tips = [], now = null, tipT = 0, cardT = 0; const tags = new Map(); const word = (s) => named(s, inp.dev, inp.brand, TEXT);
  /** Подсказка стоит сразу под заданием, сколько бы строк оно ни заняло. */
  const below = () => root.style.setProperty('--goal', goal.offsetHeight + 'px'); addEventListener('resize', below);
  const hud = {
    /** Реплика героя. Если говорят наперебой, ждёт своей очереди. */
    say(who, text) { if (said.length < 3) said.push([who, text]); }, note(text) { said.push([null, text]); },
    /** Подсказка. o.done() — игрок это уже умеет: не показываем или сразу убираем; o.seen() — показали; o.first — вперёд остальных, даже посреди истории. */
    tip(text, o = {}) { if (tips.some((t) => t.text === text)) return; const t = { text, ...o }; if (!t.first) { tips.push(t); return; } tips.unshift(t); tipT = Math.min(tipT, 0.01); }, card(a, b) { title.textContent = a; lead.textContent = b; card.classList.add('on'); cardT = 4.2; },
    clear() { said = []; tips = []; now = null; sayT = tipT = 0; cardT = 0; card.classList.remove('on'); was.clear(); talk.hidden = tip.hidden = true; for (const t of tags.values()) t.remove(); tags.clear(); },
    /** s: goal, prompt, stuck, st, tired, low, li, solo, mates: [{ id, hero, x, y, text, shout }] */
    draw(s, dt) {
      const touch = inp.dev === 'touch'; set('touch', touch, (v) => { root.classList.toggle('touch', v); for (const b of Object.values(btns)) b.hidden = !v; }); set('solo', s.solo && touch, () => { btns.call.hidden = !touch || s.solo; });
      set('goal', s.goal, (v) => { goal.textContent = v; goal.hidden = !v; if (v) goal.animate?.([{ opacity: 0.15 }, { opacity: 1 }], 900); below(); }); const p = s.prompt ? promptText(s.prompt, inp.dev, inp.brand, TEXT) : ''; set('prompt', p + s.stuck, () => { prompt.textContent = p; prompt.hidden = !p; prompt.classList.toggle('stuck', !!s.stuck); }); set('dot', !!p && !s.stuck, (v) => dot.classList.toggle('on', v));
      set('st', Math.round(s.st * 100), (v) => { bar.style.transform = `scaleX(${v / 100})`; breath.style.opacity = v >= 100 ? 0 : 1; }); set('tired', !!s.tired, (v) => breath.classList.toggle('tired', v)); set('low', !!s.low, (v) => btns.low.classList.toggle('on', v)); set('scan', !!s.scan, (v) => { btns.light.textContent = v ? TEXT.touch.scan : TEXT.touch.light; }); set('li', !!s.li, (v) => btns.light.classList.toggle('on', v));
      const G = s.glint; set('glint', G ? 1 : 0, (v) => { glint.hidden = !v; }); if (G) { glint.style.opacity = G.k.toFixed(2); glint.style.transform = `translate(${G.x.toFixed(1)}px, ${G.y.toFixed(1)}px)`; }
      set('guide', s.guide || '', (v) => { guide.textContent = v; guide.hidden = !v; });
      if (sayT > 0) { sayT -= dt; if (sayT <= 0) talk.hidden = true; } if (sayT <= 0 && said.length) { const [who, t] = said.shift(); talk.textContent = ''; if (who) { const b = el(who, TEXT.heroes[who].name + ':', 'b'); talk.append(b); } talk.append(t); talk.hidden = false; sayT = 1.8 + t.length * 0.055; }
      if (tipT > 0) { tipT -= dt; if (now?.done?.()) tipT = Math.min(tipT, 0.7); if (tipT <= 0) { tip.hidden = true; now = null; } }
      if (tipT <= 0 && cardT <= 0 && tips.length && (!s.busy || tips[0].first)) { now = tips.shift(); now.seen?.(); if (!now.done?.()) { tip.textContent = word(now.text); tip.hidden = false; tipT = 3.5 + now.text.length * 0.06; } }
      if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.classList.remove('on'); }
      set('stick', inp.stick ? 1 : 0, (v) => { stick.hidden = !v; }); if (inp.stick) { const q = inp.stick, l = Math.hypot(q.dx, q.dy), k = Math.min(1, STICK / (l || 1)); stick.style.transform = `translate(${q.x}px, ${q.y}px)`; knob.style.transform = `translate(${q.dx * k}px, ${q.dy * k}px)`; set('stickRun', inp.run, (v) => stick.classList.toggle('run', v)); }
      const live = new Set(); for (const m of s.mates) { live.add(m.id); let t = tags.get(m.id); if (!t) { t = el('mate ' + m.hero); mates.append(t); tags.set(m.id, t); } if (t.textContent !== m.text) t.textContent = m.text; t.classList.toggle('shout', !!m.shout); t.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px) translate(-50%, -100%)`; } for (const [i, t] of tags) if (!live.has(i)) { t.remove(); tags.delete(i); }
    },
  };
  for (const e of [prompt, talk, tip, stick, guide, glint]) e.hidden = true; mates.style.cssText = 'position:absolute;inset:0'; guide.addEventListener('pointerdown', () => { if (hud.onGuide) hud.onGuide(); }); return hud;
}
