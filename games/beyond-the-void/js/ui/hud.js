// Экран полёта: высота и скорость, стик под пальцем и кнопки для касаний. Только показывает.
const ICONS = { pause: 'M9 5v14M15 5v14', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7' };

/**
 * Создаёт экран полёта.
 *
 * @param {HTMLElement} box - Куда рисовать.
 * @param {object} T - Слова из texts.js.
 * @param {{pause: Function, hold: (action: string, on: boolean) => void}} on - Нажали паузу; держат или отпустили кнопку.
 */
export function createHud(box, T, on) {
  const el = (tag, name) => { const e = document.createElement(tag); e.className = name; return e; }, svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const data = el('dl', 'data'), values = ['high', 'speed'].map((k) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = T.hud[k]; data.append(t, d); return d; });
  const hint = el('p', 'hint'), note = el('p', 'note'), ring = el('div', 'ring'), knob = el('div', 'knob'), lift = el('div', 'lift'), pause = el('button', 'icon pause'); note.setAttribute('role', 'status'); ring.append(knob); ring.hidden = true;
  const button = (b, icon, label) => { b.type = 'button'; b.innerHTML = svg(ICONS[icon]); b.setAttribute('aria-label', label); b.title = label; return b; };
  button(pause, 'pause', T.menu.pause).onclick = () => on.pause(); pause.onpointerup = (e) => { if (!e.isPrimary) on.pause(); };   // click от второго пальца не приходит; первому хватает click, иначе он же нажмёт пункт в открывшемся меню
  for (const a of ['up', 'down']) { const b = button(el('button', 'icon'), a, T.action[a]); b.onpointerdown = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* палец уже подняли */ } on.hold(a, true); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => on.hold(a, false)); b.oncontextmenu = (e) => e.preventDefault(); lift.append(b); }
  box.append(data, hint, ring, lift, pause); box.after(note); let was = '', gone = 0, until = 0;
  return {
    show(visible) { box.hidden = !visible; if (!visible) ring.hidden = true; },
    /** Подсказка об управлении; гаснет сама через 9 секунд. */
    teach(text, now) { hint.textContent = text; hint.classList.remove('off'); gone = now + 9000; },
    /** Важное сообщение, видно и в меню. Гаснет через 6 секунд, а с stay висит, пока не придёт следующее. */
    tell(text, now, stay = false) { note.textContent = text; until = stay ? 0 : now + 6000; },
    /** Раз в кадр на любом экране: погасить то, что отвисело. */
    tick(now) { if (gone && now > gone) { gone = 0; hint.classList.add('off'); } if (until && now > until) { until = 0; note.textContent = ''; } },
    /** Раз в кадр. s: { high, speed, kind, lefty, stick }. */
    draw({ high, speed, kind, lefty, stick }) {
      const line = [T.hud.far(high), T.hud.pace(speed)]; if (line.join() !== was) { was = line.join(); values.forEach((v, i) => { v.textContent = line[i]; }); }
      box.classList.toggle('touch', kind === 'touch'); box.classList.toggle('lefty', lefty); ring.hidden = !stick; if (!stick) return;
      const l = Math.hypot(stick.dx, stick.dy) || 1, k = Math.min(l, stick.ring * 1.6) / l; ring.style.transform = `translate(${stick.x}px, ${stick.y}px)`; knob.style.transform = `translate(${stick.dx * k}px, ${stick.dy * k}px)`; ring.classList.toggle('fast', l > stick.ring * 1.55);
    },
  };
}
