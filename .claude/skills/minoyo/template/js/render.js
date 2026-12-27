// Картинка на Canvas 2D. Нужен WebGL или WebGPU — заменяется только этот файл: наружу отдаются resize, where и draw.
export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  let w = 0, h = 0, room = { x: 0, y: 0, w: 0, h: 0 };
  const where = (x, y) => [room.x + x * room.w, room.y + y * room.h];
  return {
    where,
    resize() {
      const dpr = devicePixelRatio || 1; w = innerWidth; h = innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const m = Math.max(20, Math.min(w, h) * 0.08); room = { x: m, y: m + 30, w: w - 2 * m, h: h - 2 * m - (matchMedia('(pointer: coarse)').matches ? 110 : 60) };
    },
    draw(save, hint) {
      c.fillStyle = '#1c1b24'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2c2a38'; c.fillRect(room.x, room.y, room.w, room.h);
      const [x, y] = where(save.x, save.y), r = Math.max(10, Math.min(w, h) * 0.028);
      c.fillStyle = '#f5d76e'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      if (!hint) return;
      let size = 16; do c.font = `${size}px ui-monospace, monospace`; while (c.measureText(hint).width > w - 24 && --size > 10);
      c.fillStyle = '#efe6d4'; c.textAlign = 'center'; c.fillText(hint, w / 2, h - 12);
    },
  };
}
