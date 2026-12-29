// Действия меню «Правка»: буфер, выделение, превращения, размер картинки.
import { boundsOf, flipPlace } from './shapes.js';
import { toStamp } from './stamps.js';
import { askCanvasSize, askOutline, askSpriteSize } from './ui/dialogs.js';

/** @returns {Record<string, import('./actions.js').Action>} */
export function editActions({ bus, session, current, clipboard }) {
  const hasLayer = () => (current()?.layer ?? null) !== null, selected = () => !!current()?.selection.runs;
  const say = (key) => bus.emit('toast:show', { key });

  /** Превращает выделенное или весь слой. Если пиксели уже подняты, они остаются поднятыми. */
  const turn = (change) => () => {
    const { selection } = current(), busy = !!selection.floating;
    if (!selection.lift()) return;
    selection.adjust(change);
    if (!busy) selection.commit();
  };
  const nudge = (dx, dy) => () => {
    const { selection } = current();
    if (selection.lift()) selection.adjust((place) => ({ ...place, dx: place.dx + dx, dy: place.dy + dy }));
  };
  /** Стрелки двигают пиксели, когда выбран инструмент «Двигать» или есть выделение. */
  const canNudge = () => hasLayer() && (session.get('tool') === 'move' || selected());
  const erase = () => {
    const project = current(), { layer, frame } = project;
    project.draw([{ type: 'fill', layer, frame, color: '#00000000', ink: 'replace' }]);
  };
  const copy = () => {
    const done = clipboard.copy(current());
    say(done ? 'copied' : 'nothingToCopy');
    return done;
  };

  return {
    copy: { key: 'Ctrl+C', run: copy, ready: hasLayer },
    cut: { key: 'Ctrl+X', run: () => { if (copy()) erase(); }, ready: hasLayer },
    paste: { key: 'Ctrl+V', run: () => { clipboard.paste(current()); session.set({ tool: 'move' }); }, ready: () => hasLayer() && !clipboard.empty },
    erase: { key: 'Delete Backspace', run: erase, ready: hasLayer },
    selectAll: { key: 'Ctrl+A', run: () => current().selection.select({ shape: 'all' }), ready: hasLayer },
    deselect: { key: 'Ctrl+D Escape', run: () => current().selection.clear(), ready: selected },
    invert: { key: 'Ctrl+Shift+I', run: () => current().selection.select({ shape: 'invert' }), ready: selected },
    selectCel: { run: () => { const { selection, layer, frame } = current(); selection.select({ shape: 'cel', layer, frame }); }, ready: hasLayer },
    grow: { run: () => current().selection.select({ shape: 'grow', by: 1 }), ready: selected },
    shrink: { run: () => current().selection.select({ shape: 'grow', by: -1 }), ready: selected },
    flipX: { icon: 'flipX', key: 'Shift+H', run: turn((place) => flipPlace(place, 'flip_x')), ready: hasLayer },
    flipY: { icon: 'flipY', key: 'Shift+V', run: turn((place) => flipPlace(place, 'flip_y')), ready: hasLayer },
    turnLeft: { icon: 'turnLeft', key: 'Shift+Q', run: turn((place) => ({ ...place, angle: (place.angle - 90) % 360 })), ready: hasLayer },
    turnRight: { icon: 'turnRight', key: 'Shift+E', run: turn((place) => ({ ...place, angle: (place.angle + 90) % 360 })), ready: hasLayer },
    left: { key: 'Left', run: nudge(-1, 0), ready: canNudge },
    right: { key: 'Right', run: nudge(1, 0), ready: canNudge },
    up: { key: 'Up', run: nudge(0, -1), ready: canNudge },
    down: { key: 'Down', run: nudge(0, 1), ready: canNudge },
    outline: {
      key: 'Shift+O',
      run: async () => {
        const form = await askOutline(selected()), { layer, frame } = current();
        if (form) current().draw([{ type: 'outline', layer, frame, color: session.get('front'), ...form }]);
      },
      ready: hasLayer,
    },
    makeStamp: {
      key: 'Ctrl+B',
      run: () => {
        const project = current(), picture = project.copy(project.layer), stamp = picture && toStamp(picture);
        if (stamp) session.set({ stamp, stampColor: false, tool: 'stamp' }); else say(picture ? 'stampTooBig' : 'nothingToCopy');
      },
      ready: hasLayer,
    },
    canvasSize: { run: async () => { const command = await askCanvasSize(current().info); if (command) current().run([command]); }, ready: () => !!current() },
    spriteSize: { run: async () => { const command = await askSpriteSize(current().info); if (command) current().run([command]); }, ready: () => !!current() },
    crop: {
      run: () => {
        const { x, y, width, height } = boundsOf(current().selection.runs);
        current().run([{ type: 'resize_canvas', x: -x, y: -y, width, height }]);
      },
      ready: selected,
    },
  };
}
