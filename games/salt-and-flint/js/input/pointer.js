// Мышь и пальцы. Переводит касания в жесты: щелчок, рамка, перетаскивание, щипок. Координаты — точки экрана (canvas).

const SLOP = 7;   // насколько палец может дрогнуть, чтобы касание осталось касанием

/**
 * on: { any(type), tap(x, y), press(x, y, e), drag(x0, y0, x, y), drop(x, y, e, moved), order(x, y), hover(x, y), pan(dx, dy), zoom(factor, x, y), wheel(dir, x, y), leave() }
 * fingerDrags() — true, когда палец должен тянуть здание, а не камеру.
 */
export function createPointer(canvas, ratio, on) {
  const fingers = new Map(); let mouse = null, pinch = null, wheel = 0;
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * ratio(), (e.clientY - r.top) * ratio()]; };
  const listen = (type, fn, opt) => { canvas.addEventListener(type, fn, opt); return () => canvas.removeEventListener(type, fn, opt); };
  const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.max(1, Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const end = (e, cancelled) => {
    const [x, y] = at(e);
    if (e.pointerType === 'mouse') { if (mouse && (cancelled || e.button === mouse.button)) { const m = mouse; mouse = null; if (m.button === 0) on.drop(x, y, e, m.moved, cancelled); } return; }
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (fingers.size < 2) pinch = null; if (fingers.size) { for (const o of fingers.values()) o.moved = true; return; } if (!f.moved && !cancelled) on.tap(x, y);
  };
  const offs = [
    listen('pointerdown', (e) => {
      e.preventDefault(); canvas.focus({ preventScroll: true }); try { canvas.setPointerCapture(e.pointerId); } catch { /* палец уже подняли */ } const [x, y] = at(e); on.any(e.pointerType === 'mouse' ? 'keys' : 'touch');
      if (e.pointerType === 'mouse') { if (mouse) return; mouse = { button: e.button, x, y, lx: x, ly: y, moved: false }; if (e.button === 0) on.press(x, y, e); else if (e.button === 2) on.order(x, y); return; }
      if (fingers.size < 2) fingers.set(e.pointerId, { x, y, sx: x, sy: y, moved: false }); if (fingers.size === 2) { pinch = spread(); for (const f of fingers.values()) f.moved = true; }
    }),
    listen('pointermove', (e) => {
      const [x, y] = at(e);
      if (e.pointerType === 'mouse') {
        on.hover(x, y); if (!mouse) return; if (Math.abs(x - mouse.x) + Math.abs(y - mouse.y) > SLOP * ratio()) mouse.moved = true;
        if (mouse.button === 1) on.pan(mouse.lx - x, mouse.ly - y); else if (mouse.button === 0 && mouse.moved) on.drag(mouse.x, mouse.y, x, y); mouse.lx = x; mouse.ly = y; return;
      }
      const f = fingers.get(e.pointerId); if (!f) return; const dx = x - f.x, dy = y - f.y;
      if (fingers.size === 2) { f.x = x; f.y = y; const now = spread(); on.pan(pinch.x - now.x, pinch.y - now.y); on.zoom(now.d / pinch.d, now.x, now.y); pinch.x = now.x; pinch.y = now.y; return; }
      if (!f.moved && Math.sqrt((x - f.sx) ** 2 + (y - f.sy) ** 2) < SLOP * ratio()) return; f.moved = true; f.x = x; f.y = y; if (on.fingerDrags()) on.fingerMove(x, y); else on.pan(-dx, -dy);
    }),
    listen('pointerup', (e) => end(e, false)), listen('pointercancel', (e) => end(e, true)), listen('pointerleave', (e) => { if (e.pointerType === 'mouse') on.leave(); }), listen('contextmenu', (e) => e.preventDefault()),
    listen('wheel', (e) => { e.preventDefault(); on.any('keys'); wheel += e.deltaY * (e.deltaMode ? 33 : 1); if (Math.abs(wheel) < 40) return; on.wheel(wheel < 0 ? 1 : -1, ...at(e)); wheel = 0; }, { passive: false }),
  ];
  return { /** Щипок поменял крупность на ступень: считать заново от нынешнего расстояния. */ rebase() { if (pinch) pinch.d = spread().d; }, clear() { mouse = null; pinch = null; fingers.clear(); }, destroy() { for (const off of offs) off(); } };
}
