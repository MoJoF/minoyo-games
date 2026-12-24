// Намёк тому, кто заблудился: давно нет успехов — со стороны цели звенит, там ненадолго загорается огонёк, и герой это замечает. У каждого игрока свой, другим его не видно.
export const FIRST = 100, AGAIN = 50, SHINE = 8, CLOSER = 6;   // секунд до первого намёка и до следующих; сколько горит огонёк; на сколько метров надо приблизиться, чтобы это считалось успехом

/** Куда сейчас надо: ближайшая из целей. null — остаётся ждать. */
export function goal(w, m, p, L) {
  const s = m.spots, free = w.it.filter((i) => !i.by && !i.on), all = (L.next ? L.next(w, m, p) : free.length ? free : w.task.power ? [s.exit] : [s.panel]).filter((q) => q && q.kind !== 'friend'), way = (q) => Math.hypot(q.x - p.x, q.z - p.z);
  return all.length ? all.reduce((a, b) => (way(b) < way(a) ? b : a)) : null;
}
/** Отпечаток сделанного: изменился — значит, дело движется. */
export const done = (w) => [w.it.map((i) => (i.by || i.on ? 1 : 0)).join(''), (w.task.on || []).map(Number).join(''), w.task.in || 0, w.task.power, w.open].join();

/** update возвращает цель в тот миг, когда пора намекнуть; at и left — где горит огонёк и сколько ещё. */
export function createNudge() {
  const q = {
    still: 0, wait: FIRST, best: Infinity, sign: '', at: null, left: 0,
    update(dt, w, m, p, L) {
      if (q.left > 0) { q.left -= dt; if (q.left <= 0) q.at = null; } const sign = done(w); if (sign !== q.sign) { q.sign = sign; q.still = 0; q.wait = FIRST; q.best = Infinity; q.at = null; q.left = 0; }
      const t = goal(w, m, p, L); if (!t || w.done) { q.still = 0; return null; } const d = Math.hypot(t.x - p.x, t.z - p.z); if (q.best === Infinity) q.best = d; if (d < q.best - CLOSER) { q.best = d; q.still = 0; } q.still += dt;
      if (q.still < q.wait || d < 4) return null; q.still = 0; q.wait = AGAIN; q.best = d; q.at = { x: t.x, z: t.z, y: (t.y ?? 0) + 1.5 }; q.left = SHINE; return q.at;
    },
  }; return q;
}
