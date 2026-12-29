// Картинка на Canvas 2D: башня, полки, вода, человечки. Мир считает высоту снизу вверх, экран — сверху вниз.
import { TALL } from './body.js';
import { PLATE, W, noise, rows } from './level.js';
import { VIEW } from './game.js';

export const COATS = ['#f5c542', '#e8604c'];   // дождевики первого и второго игрока

export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  let w = 0, h = 0, k = 1, left = 0, floor = 0, reserve = 0;
  const rect = (x, y, rw, rh, fill) => { c.fillStyle = fill; c.fillRect(x, y, rw, rh); };

  function size(touch) {
    const dpr = devicePixelRatio || 1;
    w = innerWidth; h = innerHeight; reserve = touch && h > w ? 96 : 0;   // лёжа кнопки встают по бокам башни
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    k = Math.min(w / W, (h - reserve) / VIEW); left = (w - W * k) / 2; floor = h - reserve;
  }

  /** Камера по сети и в одиночку: низ экрана идёт за своим человечком и чуть отстаёт вверх-вниз. */
  const follow = (camera, y) => {
    const view = floor / k, want = Math.max(-40, y - view * 0.4);
    return Number.isFinite(camera) ? camera + (want - camera) * 0.1 : want;
  };

  function draw(run, camera, me) {
    rect(0, 0, w, h, '#141a2a'); rect(left, 0, W * k, h, '#22304a');
    const view = floor / k, Y = (y) => floor - (y - camera) * k, X = (x) => left + x * k;
    c.save(); c.beginPath(); c.rect(left, 0, W * k, h); c.clip();
    // кирпичи на задней стене ползут медленнее полок
    const back = camera * 0.5;
    for (let j = Math.floor(back / 40) - 1; j * 40 < back + view + 40; j++) {
      for (let i = 0; i < 5; i++) {
        if (noise(run.seed, j, i + 20) < 0.55) continue;
        rect(X(i * 72 + (j & 1) * 36 - 20), floor - (j * 40 - back) * k, 60 * k, 16 * k, '#28395a');
      }
    }
    for (const r of rows(run.seed, camera - reserve / k - 20, camera + view + 20)) {
      for (const s of r.plates) {
        const since = run.time - (run.crumble.get(s.id) ?? Infinity);
        if (since >= 0.5) continue;
        const shake = since >= 0 ? Math.sin(run.time * 60) * 2 : 0, x = X(s.x + shake), y = Y(s.y);
        if (s.kind === 'crumble') { for (let i = 0; i < 4; i++) rect(x + (i * s.w / 4) * k, y, (s.w / 4 - 2) * k, PLATE * k, '#a5896a'); }
        else { rect(x, y, s.w * k, PLATE * k, '#8b6b4a'); rect(x, y, s.w * k, 2.5 * k, '#c99a63'); }
        if (s.kind === 'spring') { rect(x + 8 * k, y - 4 * k, (s.w - 16) * k, 4 * k, '#7fe3c4'); }
      }
      const coin = r.coin;
      if (coin && !run.coins.has(coin.id)) {
        const thin = Math.abs(Math.sin(run.time * 3 + coin.id));
        c.fillStyle = '#ffe27a'; c.beginPath(); c.ellipse(X(coin.x), Y(coin.y), (1.5 + 4.5 * thin) * k, 6 * k, 0, 0, Math.PI * 2); c.fill();
      }
    }
    run.players.forEach((p, i) => { if (!p.gone) man(p, i, X(p.x), Y(p.y), run.time); });
    // вода: волна и толща
    const top = Y(run.water);
    c.fillStyle = 'rgba(56, 150, 210, 0.78)'; c.beginPath(); c.moveTo(left, h);
    for (let x = 0; x <= W; x += 8) c.lineTo(X(x), top + Math.sin(x * 0.08 + run.time * 2.4) * 3 * k);
    c.lineTo(X(W), h); c.fill();
    c.restore();
    const mate = run.players[1 - me];
    if (me >= 0 && mate && !mate.gone) pointer(X(mate.x), Y(mate.y), 1 - me);
  }

  function man(p, i, x, y, time) {
    const coat = COATS[i], u = k;
    const step = p.on && p.vx ? Math.sin(time * 18) * 3 : 0;
    if (!p.bubble) {
      rect(x - (6 - step) * u, y - 4 * u, 4 * u, 4 * u, '#2b2b33'); rect(x + (2 - step) * u, y - 4 * u, 4 * u, 4 * u, '#2b2b33');
    }
    c.fillStyle = coat; c.beginPath();
    c.moveTo(x - 8 * u, y - 4 * u); c.lineTo(x - 6 * u, y - 14 * u); c.arc(x, y - 15 * u, 6.5 * u, Math.PI, 0); c.lineTo(x + 8 * u, y - 4 * u); c.fill();
    rect(x + (p.face * 2 - 3.5) * u, y - 17 * u, 7 * u, 6 * u, '#f4d3b0');
    rect(x + (p.face * 3 - 0.8) * u, y - 15.5 * u, 1.6 * u, 2 * u, '#2b2b33');
    if (!p.bubble) return;
    c.strokeStyle = '#cdeeff'; c.lineWidth = 2; c.fillStyle = 'rgba(190, 230, 255, 0.28)';
    c.beginPath(); c.arc(x, y - (TALL / 2) * u, (15 + Math.sin(time * 5)) * u, 0, Math.PI * 2); c.fill(); c.stroke();
  }

  /** Стрелка у края, когда напарник по сети не помещается на экран. */
  function pointer(x, y, i) {
    if (y > -TALL * k && y < floor) return;
    const up = y <= 0, at = up ? 58 : floor - 14;
    c.fillStyle = COATS[i]; c.beginPath();
    c.moveTo(x, at + (up ? -10 : 10)); c.lineTo(x - 9, at); c.lineTo(x + 9, at); c.fill();
  }

  return { size, draw, follow };
}
