// Действия со слоями, кадрами и Cel.
import { t } from './i18n.js';
import { siblingsOf, stepLayer } from './layer-tree.js';
import { askDuration, askLayer, askTag } from './ui/dialogs.js';

/** @returns {Record<string, import('./actions.js').Action>} */
export function layerActions({ session, current, player, renderer }) {
  const project = () => current(), info = () => current().info;
  const hasProject = () => !!current(), hasLayer = () => (current()?.layer ?? null) !== null;
  const layerPlace = () => info().layers.findIndex((layer) => layer.id === project().layer), framePlace = () => info().frames.findIndex((frame) => frame.id === project().frame);
  const layerNow = () => info().layers[layerPlace()];
  const cel = (layer = project().layer, frame = project().frame) => info().cels.find((one) => one.layer === layer && one.frame === frame);
  const hasCel = () => hasLayer() && project().cells.layers.some((layer) => project().cells.frames.some((frame) => cel(layer, frame)));

  /** Выполняет команды и выбирает то, что создала последняя из них. */
  const create = (kind, ...commands) => {
    const outcome = project().run(commands);
    if (outcome?.created.length) project().select({ [kind]: outcome.created.at(-1).id });
  };
  /** Команда для каждой занятой клетки выбранного отрезка. */
  const eachCel = (build) => project().cells.layers.flatMap((layer) => project().cells.frames.filter((frame) => cel(layer, frame)).map((frame) => build(layer, frame)));
  const go = (place) => {
    const { frames } = info();
    project().select({ frame: frames[(place + frames.length) % frames.length].id });
  };
  const setLayer = (change) => project().run([{ type: 'set_layer', layer: project().layer, ...change }]);
  const several = () => project().cells.frames, isGroup = () => layerNow()?.kind === 'group';
  /** Слой прямо под этим в той же группе. */
  const below = () => { const siblings = siblingsOf(info().layers, layerNow()); return siblings[siblings.indexOf(layerNow()) - 1]; };
  /** Место прямо над выбранным слоем, в той же группе. */
  const above = () => (hasLayer() ? { index: siblingsOf(info().layers, layerNow()).indexOf(layerNow()) + 1, parent: layerNow().parent ?? 0 } : {});
  const count = (group) => info().layers.filter((layer) => (layer.kind === 'group') === group).length + 1;
  const step = (way) => ({
    run: () => project().run([{ type: 'move_layer', layer: project().layer, ...stepLayer(info().layers, project().layer, way, project().folded) }]),
    ready: () => hasLayer() && !!stepLayer(info().layers, project().layer, way, project().folded),
  });

  return {
    newLayer: { icon: 'plus', key: 'Shift+N', run: () => create('layer', { type: 'create_layer', name: t('app.layer', { n: count(false) }), ...above() }), ready: hasProject },
    newGroup: { icon: 'folder', key: 'Ctrl+G', run: () => create('layer', { type: 'group_layers', layers: project().cells.layers, name: t('app.group', { n: count(true) }) }), ready: hasLayer },
    ungroup: { key: 'Ctrl+Shift+G', run: () => project().run([{ type: 'ungroup', layer: project().layer }]), ready: isGroup },
    flatten: { run: () => project().run([{ type: 'flatten' }]), ready: () => hasProject() && info().layers.length > 1 },
    layerReference: { run: () => setLayer({ reference: layerNow().kind !== 'reference' }), ready: () => hasLayer() && !isGroup(), on: () => hasLayer() && layerNow().kind === 'reference' },
    duplicateLayer: { icon: 'duplicate', run: () => create('layer', { type: 'duplicate_layer', layer: project().layer }), ready: hasLayer },
    mergeDown: {
      icon: 'merge', key: 'Ctrl+E',
      run: () => project().run([isGroup() ? { type: 'flatten', layer: project().layer } : { type: 'merge_layer_down', layer: project().layer }]),
      ready: () => hasLayer() && (isGroup() || (!!below() && below().kind !== 'group')),
    },
    layerUp: { icon: 'up', key: 'Alt+Up', ...step(1) },
    layerDown: { icon: 'down', key: 'Alt+Down', ...step(-1) },
    deleteLayer: { icon: 'trash', run: () => project().run([{ type: 'delete_layer', layer: project().layer }]), ready: hasLayer },
    layerVisible: { key: 'Shift+X', run: () => setLayer({ visible: !layerNow().visible }), ready: hasLayer, on: () => hasLayer() && layerNow().visible },
    layerLocked: { run: () => setLayer({ locked: !layerNow().locked }), ready: hasLayer, on: () => hasLayer() && layerNow().locked },
    layerSettings: { icon: 'settings', key: 'F2', run: async () => { const change = await askLayer(layerNow()); if (change) setLayer(change); }, ready: hasLayer },

    play: { icon: 'play', key: 'Enter', run: () => player.toggle(), ready: () => hasProject() && info().frames.length > 1, on: () => player.playing },
    previousFrame: { icon: 'previous', key: 'Comma', run: () => go(framePlace() - 1), ready: () => hasProject() && info().frames.length > 1 },
    nextFrame: { icon: 'next', key: 'Period', run: () => go(framePlace() + 1), ready: () => hasProject() && info().frames.length > 1 },
    onion: { icon: 'onion', key: 'F3', run: () => { session.set({ onion: !session.get('onion') }); renderer.request(); }, on: () => session.get('onion') },
    newFrame: { icon: 'plus', key: 'Shift+F', run: () => create('frame', { type: 'create_frame', index: framePlace() + 1, duration_ms: info().frames[framePlace()].duration_ms }), ready: hasProject },
    duplicateFrame: { icon: 'duplicate', key: 'Shift+D', run: () => create('frame', { type: 'duplicate_frame', frame: project().frame }), ready: hasProject },
    linkedFrame: { key: 'Shift+L', run: () => create('frame', { type: 'duplicate_frame', frame: project().frame, link: true }), ready: hasProject },
    deleteFrame: { icon: 'trash', key: 'Shift+Delete', run: () => project().run(several().map((frame) => ({ type: 'delete_frame', frame }))), ready: () => hasProject() && info().frames.length > 1 },
    frameLeft: { key: 'Alt+Left', run: () => project().run([{ type: 'move_frame', frame: project().frame, index: framePlace() - 1 }]), ready: () => hasProject() && framePlace() > 0 },
    frameRight: { key: 'Alt+Right', run: () => project().run([{ type: 'move_frame', frame: project().frame, index: framePlace() + 1 }]), ready: () => hasProject() && framePlace() < info().frames.length - 1 },
    reverseFrames: {
      run: () => {
        const frames = several(), first = info().frames.findIndex((frame) => frame.id === frames[0]);
        project().run(frames.slice(1).map((frame) => ({ type: 'move_frame', frame, index: first })));
      },
      ready: () => hasProject() && several().length > 1,
    },
    duration: {
      run: async () => {
        const duration = await askDuration(info().frames[framePlace()].duration_ms, several().length);
        if (duration) project().run(several().map((frame) => ({ type: 'set_frame', frame, duration_ms: duration })));
      },
      ready: hasProject,
    },
    linkCels: {
      run: () => {
        const { layers, frames } = project().cells;
        project().run(layers.flatMap((layer) => {
          const source = frames.find((frame) => cel(layer, frame));
          return source === undefined ? [] : frames.filter((frame) => frame !== source).map((to) => ({ type: 'link_cel', layer, frame: source, to }));
        }));
      },
      ready: () => hasCel() && several().length > 1,
    },
    unlinkCels: { run: () => project().run(eachCel((layer, frame) => ({ type: 'unlink_cel', layer, frame }))), ready: hasCel },
    deleteCels: { run: () => project().run(eachCel((layer, frame) => ({ type: 'delete_cel', layer, frame }))), ready: hasCel },
    newTag: {
      run: async () => {
        const frames = several(), tag = await askTag({ name: '', direction: 'forward', repeat: 0 });
        if (tag) project().run([{ type: 'create_tag', ...tag, from: frames[0], to: frames.at(-1) }]);
      },
      ready: hasProject,
    },
  };
}

/** Правка тега: имя, направление, повторы, границы по выбранным кадрам или удаление. */
export async function editTag(project, tag) {
  const change = await askTag(tag);
  if (!change) return;
  if (change.remove) { project.run([{ type: 'delete_tag', tag: tag.id }]); return; }
  const { fit, ...fields } = change, { frames } = project.cells;
  project.run([{ type: 'set_tag', tag: tag.id, ...fields, ...(fit ? { from: frames[0], to: frames.at(-1) } : {}) }]);
}
