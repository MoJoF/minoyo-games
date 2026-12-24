/* ================================================================
   ЗАСТАВКА MINOYO PROJECT — «Алая вспышка»
   Перекошенная надпись проступает из черноты, вспышка, удар катаны,
   экран заливает красным, и надпись съезжает по разрезу.

   Обычный скрипт, не модуль: подключается в <head> и закрывает страницу раньше, чем она покажется.
   - Главная: MinoyoSplash.play({ sound, audio, done }), когда экран консоли приблизился на весь дисплей.
     audio — звук страницы, уже включённый нажатием: новый без нажатия телефон может не включить.
   - Игры: <script src="…/splash/splash.js" data-auto> — играет сама, если игру открыли
     по прямой ссылке. Внутри консоли (в iframe) молчит: там её уже показали при включении.
   Пропуск — любая клавиша, касание или кнопка геймпада. Файлов нет: всё рисуется и звучит из кода.
   ================================================================ */
(() => {
  'use strict';
  const HIT = 3.05, SLIP = 3.62, END = 6.55;   // удар; надпись поехала; конец
  const GUARD = 0.5;                           // первые полсекунды не пропускаем: это ещё то же нажатие
  const LEAVE = 0.3;                           // заставка растворяется, под ней уже игра
  const SLOPE = 0.2;                           // наклон разреза
  const SEEN = 'minoyo-splash';

  /* буквы: [ширина, ломаная, ломаная…] в клетке высотой 14 */
  const GL = {
    M: [10, [[0, 14], [.6, 0], [5, 8.5], [9.6, -1], [10, 14]]],
    I: [2.6, [[1.2, -1], [1.2, 15]]],
    N: [9, [[0, 15], [0, 0], [8.6, 14], [8.6, -3]]],
    O: [9.6, [[3, 0], [8, 0], [9.6, 3], [9.6, 10.5], [6.6, 14], [1.6, 14], [0, 11], [0, 3.4], [3, 0], [8, 0]]],
    Y: [9, [[0, -1], [4.6, 7.6], [9.4, -2]], [[4.6, 7], [3.6, 18]]],
    P: [8, [[0, 15], [0, 0], [6.6, 0], [8, 2], [8, 6], [6.6, 8], [0, 8]]],
    R: [8, [[0, 14], [0, 0], [6.6, 0], [8, 2], [8, 6], [6.6, 8], [0, 8]], [[3.6, 8], [9, 16]]],
    J: [7, [[7, -1], [7, 11], [5, 14], [1, 14], [-.6, 11]]],
    E: [7.6, [[8.4, 0], [0, 0], [0, 14], [8, 14]], [[0, 7], [6, 7]]],
    C: [8, [[8.4, 2.4], [6.6, 0], [1.6, 0], [0, 2.4], [0, 11.6], [1.6, 14], [6.6, 14], [9, 11]]],
    T: [8.6, [[-1, 0], [9.6, 0]], [[4.4, 0], [4.4, 16]]],
  };
  /* буквы MINOYO стоят вразнобой: [размер, сдвиг вниз, поворот] */
  const CROOK = [[1.1, -.5, -.03], [.96, .9, .04], [1.04, -.2, -.02], [.94, 1.2, .05], [1.08, -.9, -.04], [1, .5, .03]];

  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => cl((t - a) / (b - a));
  const out = k => 1 - (1 - k) ** 3;
  const over = k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;   // проскакивает и возвращается
  const pulse = (t, a, d) => t > a && t < a + d ? 1 - (t - a) / d : 0;
  const rnd = i => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

  function canvas(w, h, opt) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    return [c, c.getContext('2d', opt)];
  }

  /* Надпись: рисуем один раз на размер, полутона срезаем, чтобы остались честные пиксели */
  function makeTitle(w, h) {
    const [m, q] = canvas(w, h, { willReadFrequently: true });
    const u = Math.min(w * .8 / 70, h * .4 / 14), cy = h * .46;
    const line = (str, cx, y, size, thick, gap, crook) => {
      let x = -[...str].reduce((a, c) => a + GL[c][0] + gap, -gap) / 2;
      q.lineJoin = 'miter'; q.miterLimit = 3; q.lineCap = 'butt'; q.strokeStyle = '#fff'; q.lineWidth = thick;
      [...str].forEach((c, i) => {
        const [gw, ...paths] = GL[c], [s, dy, ro] = crook ? CROOK[i] : [1, i % 2 ? .35 : -.35, 0];
        q.save();
        q.translate(cx, y); q.transform(1, -.105, -.27, 1, 0, 0); q.scale(size, size);
        q.translate(x + gw / 2, dy); q.rotate(ro); q.scale(s, s); q.translate(-gw / 2, -7);
        for (const p of paths) { q.beginPath(); p.forEach(([a, b], j) => q[j ? 'lineTo' : 'moveTo'](a, b)); q.stroke(); }
        q.restore();
        x += gw + gap;
      });
    };
    line('MINOYO', w * .49, cy, u, 2.5, 3.1, true);
    line('PROJECT', w * .61, cy + u * 13.4, u * .44, 2.2, 4.2, false);
    q.save();                                  // две черты рядом с PROJECT, как росчерк
    q.translate(w * .49, cy + u * 13.4); q.transform(1, -.105, -.27, 1, 0, 0); q.fillStyle = '#fff';
    q.fillRect(-u * 37, -u * .5, u * 22, u * .95); q.fillRect(-u * 33, u * 1.5, u * 18, u * .4);
    q.restore();
    const im = q.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = d[i + 3] > 120 ? 255 : 0; }
    q.putImageData(im, 0, 0);
    const dye = color => {
      const [c, g] = canvas(w, h);
      g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h);
      return c;
    };
    const pale = q.createLinearGradient(0, cy - u * 9, 0, cy + u * 17);
    pale.addColorStop(0, '#cfc8e6'); pale.addColorStop(1, '#8d82b8');
    return { u, cy: cy + u * 2.4, split: cy + u * 9, white: m, black: dye('#0a0206'), pale: dye(pale) };
  }

  /* Рисовальщик: кадр — чистая функция времени. calm — без белой вспышки и тряски (настройка «меньше движения») */
  function painter(view, calm) {
    const g = view.getContext('2d'), [pb, pg] = canvas(1, 1), [bc, bg] = canvas(1, 1);
    let T = null, key = '';
    const R = (x, y, w, h, c) => { pg.fillStyle = c; pg.fillRect(Math.round(x), Math.round(y), w, h); };

    function bloom(W, H, a) {
      if (a <= 0) return;
      for (const d of [10, 34]) {
        const k = d * Math.max(1, W / 900), w = bc.width = Math.max(2, W / k | 0), h = bc.height = Math.max(2, H / k | 0);
        bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high'; bg.drawImage(view, 0, 0, w, h);
        g.save();
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (d > 20 ? .75 : .5);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(bc, 0, 0, W, H);
        g.restore();
      }
    }

    return t => {
      const W = view.width, H = view.height, tall = H > W * 1.1;
      const s = Math.max(.5, Math.floor(Math.min(W / (tall ? 200 : 400), H / (tall ? 112 : 225)) * 4) / 4);
      const w = Math.ceil(W / s), h = Math.ceil(H / s);
      if (key !== w + 'x' + h) { key = w + 'x' + h; pb.width = w; pb.height = h; T = makeTitle(w, h); }
      const cx = w / 2, cut = x => T.cy - (x - cx) * SLOPE, n = Math.hypot(1, SLOPE), ux = 1 / n, uy = -SLOPE / n;
      const show = seg(t, .45, 2.3), show2 = seg(t, 1.25, 2.6), hush = seg(t, 2.7, 2.9);
      const flash = !calm && t >= HIT && t < HIT + .075, red = t >= HIT, on = t >= SLIP;
      const slide = on ? over(seg(t, SLIP, SLIP + .42)) : 0, jolt = calm ? 0 : pulse(t, SLIP, .3);

      R(0, 0, w, h, flash ? '#fff' : red ? (on ? '#d4102f' : '#ff1a3c') : '#030206');
      if (!red) for (let i = 6; i > 0; i--) {   // слабое свечение за надписью
        pg.globalAlpha = .015 * show * (1 - hush); pg.fillStyle = '#4a3a9a';
        pg.beginPath(); pg.ellipse(cx, T.cy, w * .13 * i, h * .085 * i, -.12, 0, 7); pg.fill();
      }
      if (on) { pg.globalAlpha = .13; for (let i = 0; i < 9; i++) R(0, ((i * 31 + t * 14) % (h + 30)) - 15, w, 6, '#8a0820'); }
      pg.globalAlpha = 1;

      const jx = Math.round((rnd(t * 60 | 0) - .5) * 9 * jolt), jy = Math.round((rnd((t * 60 | 0) + 7) - .5) * 7 * jolt);
      const shift = T.u * 3.1 * slide + (on ? (t - SLIP) * T.u * .12 : 0), gap = T.u * .55 * slide;
      /* вся надпись; после удара — две половины, разъехавшиеся вдоль разреза */
      const layer = (img, dx = 0, dy = 0, a = 1) => {
        pg.globalAlpha = a;
        if (!on) pg.drawImage(img, dx, dy);
        else for (const side of [-1, 1]) {
          const o = side * gap + jy, far = side < 0 ? -60 : h + 60;
          pg.save(); pg.beginPath();
          pg.moveTo(-60, cut(-60) + o); pg.lineTo(w + 60, cut(w + 60) + o); pg.lineTo(w + 60, far); pg.lineTo(-60, far); pg.clip();
          pg.drawImage(img, Math.round(-side * ux * shift + jx + dx), Math.round(-side * uy * shift + side * gap + jy + dy));
          pg.restore();
        }
        pg.globalAlpha = 1;
      };
      if (on) { layer(T.black, 3, 3, .35); layer(T.white); }
      else if (red) layer(T.black);
      else {                                   // проступает ступенями, PROJECT — позже
        const blink = t > 1.9 && t < 1.95 || t > 2.42 && t < 2.46 ? .35 : 1, edge = x => T.split - (x - cx) * .105;
        [show, show2].forEach((k, i) => {
          const y = i ? h : 0;
          pg.save(); pg.beginPath(); pg.moveTo(0, y); pg.lineTo(w, y); pg.lineTo(w, edge(w)); pg.lineTo(0, edge(0)); pg.clip();
          layer(T.pale, 0, 0, Math.round(k * k * 9) / 9 * blink * (1 - hush * .55));
          pg.restore();
        });
      }

      if (t >= HIT - .03 && t < SLIP + .5) {   // клинок: пролетает точка, остаётся линия
        const p = out(seg(t, HIT - .03, HIT + .05)), fade = 1 - seg(t, SLIP, SLIP + .5);
        const th = t < HIT + .1 ? 5 : on ? 1 + 2 * fade : Math.sin(t * 50) > 0 ? 1.6 : 1;
        pg.globalAlpha = fade;
        for (let x = 0; x < w * p; x++) {
          const q = Math.max(1, th * Math.min(1, Math.min(x, w - x) / (w * .18)));
          R(x, cut(x) - q / 2 + jy, 1, q, flash ? '#0a0206' : '#fff');
        }
        pg.globalAlpha = 1;
      }
      if (on) for (let i = 0; i < 90; i++) {   // осколки из разреза
        const q = (t - SLIP) / (.5 + rnd(i) * .9);
        if (q >= 1) continue;
        const x = w * (.08 + rnd(i + 20) * .84), k = T.u / 4.5, v = (20 + rnd(i + 40) * 80) * k * (i & 1 ? 1 : -1);
        R(x + (rnd(i + 3) * 70 + 25) * q * k, cut(x) + v * q * .6 + 90 * q * q * k, 1 + rnd(i) * 2 * (1 - q), 2 - q, i % 3 ? '#0a0206' : '#fff');
      }
      if (!red) { pg.globalAlpha = .22; for (let y = Math.floor(t * 12) % 3; y < h; y += 3) R(0, y, w, 1, '#000'); pg.globalAlpha = 1; }

      g.imageSmoothingEnabled = false; g.drawImage(pb, 0, 0, w * s, h * s);
      if (!flash) bloom(W, H, red ? .12 : .5 * show * (1 - hush));
      const veil = (a, c) => { if (a > 0) { g.fillStyle = `rgba(${c},${cl(a)})`; g.fillRect(0, 0, W, H); } };
      if (!calm) veil(pulse(t, HIT + .075, .16) * .75, '255,255,255');
      veil(Math.max(1 - seg(t, .1, .45), seg(t, END - .6, END - .05)), '0,0,0');
    };
  }

  /* Звук: гул, свист клинка, удар */
  function score(ac, from) {
    const bus = ac.createGain(), z = ac.currentTime + .03 - from, noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    bus.gain.value = .75; bus.connect(ac.destination);
    const env = (src, tail, t, dur, vol, rise = .005) => {
      const g = ac.createGain();
      g.gain.setValueAtTime(0, z + t); g.gain.linearRampToValueAtTime(vol, z + t + rise); g.gain.exponentialRampToValueAtTime(.0001, z + t + dur);
      tail.connect(g); g.connect(bus); src.start(z + t); src.stop(z + t + dur + .05);
    };
    const tone = (type, f, t, dur, vol, to, rise) => {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, z + t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, z + t + dur);
      env(o, o, t, dur, vol, rise);
    };
    const hiss = (t, dur, vol, type, f, to, rise) => {
      const s = ac.createBufferSource(), q = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; q.type = type;
      q.frequency.setValueAtTime(f, z + t); if (to) q.frequency.exponentialRampToValueAtTime(to, z + t + dur);
      s.connect(q); env(s, q, t, dur, vol, rise);
    };
    for (const f of [41.2, 55, 82.6, 110.4]) tone('sawtooth', f, .3, 2.55, .03, 0, 2);
    tone('sine', 55, .3, 2.55, .22, 0, 2); hiss(.3, 2.55, .03, 'bandpass', 300, 900, 2); tone('sine', 1318, 1.5, 1.2, .012, 0, .6);
    hiss(HIT - .03, .2, .4, 'bandpass', 1500, 8000, .03); tone('sine', 2600, HIT - .03, .14, .06, 500);
    for (const f of [2093, 3136, 4700]) tone('sine', f, HIT + .01, 1.1, .035);
    tone('sine', 150, SLIP, .16, .6, 45); hiss(SLIP, .05, .2, 'lowpass', 1100);
    tone('sine', 130, SLIP, .9, .7, 34); hiss(SLIP, .5, .24, 'lowpass', 1400, 120);
    for (const f of [110, 220, 261.6, 329.6, 392]) tone('sawtooth', f, SLIP, 1.5, .024, 0, .02);
    tone('sine', 85, SLIP, .25, .8, 28); hiss(SLIP, .12, .2, 'lowpass', 500);
    return bus;
  }

  const pads = () => { try { return [...navigator.getGamepads()].filter(Boolean); } catch (e) { return []; } };
  const held = list => list.some(p => p.buttons.some(b => b.pressed));

  let playing = false;
  function play({ sound = true, audio = null, done = () => {} } = {}) {
    if (playing) return;
    let view, draw;
    const host = document.createElement('div');
    try {
      /* теневое дерево: стили игры сюда не попадают, и её document.querySelector('canvas') найдёт свой холст */
      host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#000;cursor:none;touch-action:none;opacity:1;';
      host.setAttribute('aria-hidden', 'true');
      view = document.createElement('canvas'); view.style.cssText = 'display:block;width:100%;height:100%;';
      host.attachShadow({ mode: 'open' }).appendChild(view);
      draw = painter(view, matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { setTimeout(done, 100); return; }
    playing = true;
    try { sessionStorage.setItem(SEEN, '1'); } catch (e) { /* ignore */ }
    document.documentElement.appendChild(host);

    /* Звук возможен, только если браузер его уже разрешил (нажали кнопку). По прямой ссылке заставка обычно немая */
    let ac = null, bus = null;
    const AC = sound && (window.AudioContext || window.webkitAudioContext);
    if (AC) try { ac = audio || new AC(); const p = ac.resume(); if (p) p.catch(() => {}); } catch (e) { ac = null; }

    /* Пока идёт заставка, игра под ней не должна слышать нажатий */
    const realPads = navigator.getGamepads, KINDS = ['keydown', 'keyup', 'keypress', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend', 'wheel'];
    const quiet = realPads && { value: () => [], configurable: true, writable: true };
    const readPads = () => { delete navigator.getGamepads; const l = pads(); Object.defineProperty(navigator, 'getGamepads', quiet); return l; };
    if (quiet) try { Object.defineProperty(navigator, 'getGamepads', quiet); } catch (e) { /* ignore */ }

    const t0 = performance.now();
    let padWas = true, leaveAt = 0, over = false;
    const now = () => (performance.now() - t0) / 1000;
    const leave = () => {
      if (leaveAt) return;
      leaveAt = now();
      if (bus) try { bus.gain.setTargetAtTime(0, ac.currentTime, .06); } catch (e) { /* ignore */ }
      host.style.pointerEvents = 'auto'; host.style.transition = `opacity ${LEAVE}s`; host.style.opacity = '0';
      try { done(); } catch (e) { console.error(e); }
    };
    const swallow = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key || '')) return;   // Ctrl+R и F12 не трогаем
      e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
      if ((e.type === 'keydown' && !e.repeat || e.type === 'pointerdown') && now() > GUARD) leave();
    };
    KINDS.forEach(k => addEventListener(k, swallow, { capture: true, passive: false }));
    const end = () => {
      if (over) return;
      over = true; playing = false; host.remove();
      KINDS.forEach(k => removeEventListener(k, swallow, { capture: true }));
      if (ac && ac !== audio) ac.close().catch(() => {});
      else if (bus) bus.disconnect();
      /* кнопку, которой пропустили, игра увидит только после того, как её отпустят */
      if (quiet) { const free = () => { if (held(readPads())) setTimeout(free, 50); else delete navigator.getGamepads; }; free(); }
    };
    const frame = () => {
      if (over) return;
      const t = now();
      try {
        if (!leaveAt) {
          if (ac && !bus && ac.state === 'running' && t < HIT - .2) bus = score(ac, t);
          const k = Math.min(devicePixelRatio || 1, 2), W = Math.max(1, Math.round(innerWidth * k)), H = Math.max(1, Math.round(innerHeight * k));
          if (view.width !== W || view.height !== H) { view.width = W; view.height = H; }
          draw(Math.min(t, END));
          if (quiet) { const p = held(readPads()); if (p && !padWas && t > GUARD) leave(); padWas = p; }
          if (t >= END) leave();
        } else if (t > leaveAt + LEAVE) { end(); return; }
      } catch (e) { console.error(e); leave(); end(); return; }
      requestAnimationFrame(frame);
    };
    frame();
  }

  const seen = () => { try { return sessionStorage.getItem(SEEN) === '1'; } catch (e) { return false; } };
  window.MinoyoSplash = { play, seen };

  /* Игра по прямой ссылке: работа без интернета (/sw.js). Внутри консоли его уже подключила главная */
  const me = document.currentScript, direct = me && 'auto' in me.dataset && window.top === window;
  if (direct && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}));
  }

  /* Игра по прямой ссылке: один раз за посещение, чтобы перезапуск страницы не показывал заставку снова.
     Адрес без «/» на конце сейчас сменится на адрес со «/» — ждём его. */
  if (direct && !seen() && /\/$|\.html$/.test(location.pathname)) play();
})();
