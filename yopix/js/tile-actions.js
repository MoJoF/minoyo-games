// Действия с тайлами, картами и именованными областями.
import { pickFiles } from './files.js';
import { toBase64 } from './clipboard.js';
import { t } from './i18n.js';
import { placeAbove } from './layer-tree.js';
import { askCutTiles, askSlice, askTileset, askToTiles, checkTiles } from './ui/tile-dialogs.js';
import { askName } from './ui/dialogs.js';

/** @returns {Record<string, import('./actions.js').Action>} */
export function tileActions({ bus, session, workspace, failed }) {
  const project = () => workspace.current, kit = () => project()?.tiles, hasSet = () => !!kit()?.set, tile = () => (hasSet() ? kit().tile : null);
  const layerNow = () => project()?.info.layers.find((layer) => layer.id === project().layer);
  const run = (...commands) => project().run(commands);
  /** Номер того, что создала команда пакета; undefined, если ядро отказало. */
  const made = (outcome, command) => outcome?.created.find((one) => one.command === command)?.id;

  /** Команда нового слоя-карты над выбранным слоем. */
  const mapLayer = (tileset) => {
    const { layers } = project().info;
    return { type: 'create_layer', kind: 'tilemap', tileset, name: t('app.map', { n: layers.filter((layer) => layer.kind === 'tilemap').length + 1 }), ...placeAbove(layers, layerNow()) };
  };
  /** После новой карты сразу можно ставить тайлы. */
  const showMap = (layer) => {
    if (layer === undefined) return;
    project().select({ layer });
    session.set({ tool: 'tiles', tileMode: 'brush' });
  };
  const showSet = (set) => { if (set !== undefined) kit().choose(set); };
  /** Выбирает только что добавленный тайл. */
  const addTile = (fields) => {
    const index = tile() ? kit().set.tiles.indexOf(tile()) + 1 : null, added = made(run({ type: 'add_tile', tileset: kit().set.id, index, ...fields }), 0);
    if (added !== undefined) kit().pattern = [[added]];
  };
  const step = (way) => ({
    run: () => run({ type: 'set_tile', tileset: kit().set.id, tile: tile(), index: kit().set.tiles.indexOf(tile()) + way }),
    ready: () => !!tile() && !!kit().set.tiles[kit().set.tiles.indexOf(tile()) + way],
  });
  const slice = () => project()?.info.slices.find((one) => one.id === project().slice);

  return {
    newTileset: {
      icon: 'plus', ready: () => !!project(),
      run: async () => {
        const form = await askTileset(project().info);
        if (!form) return;
        const { map, ...fields } = form, outcome = run({ type: 'create_tileset', ...fields, as: '$set' }, { type: 'add_tile', tileset: '$set' }, ...(map ? [mapLayer('$set')] : []));
        showSet(made(outcome, 0));
        showMap(made(outcome, 2));
      },
    },
    importTiles: {
      ready: () => !!project(),
      run: async () => {
        const [file] = await pickFiles('.png,.gif,image/png,image/gif');
        if (!file) return;
        try {
          const { width, height, pixels } = workspace.readWhole(new Uint8Array(await file.arrayBuffer()), { name: file.name, layer: '-', cut: null });
          const form = await askCutTiles(project().info, kit().set, { width, height, name: file.name.replace(/\.\w+$/, '').slice(0, 100) });
          if (!form) return;
          const outcome = run(...form.commands, { type: 'cut_tiles', tileset: form.tileset, width, height, format: 'rgba', data: toBase64(pixels), ...form.cut }, ...(form.map ? [mapLayer('$set')] : []));
          showSet(form.commands.length ? made(outcome, 0) : form.tileset);
          if (form.map) showMap(made(outcome, 2));
        } catch (error) {
          failed(error);
        }
      },
    },
    renameTileset: { ready: hasSet, run: async () => { const { id, name: old } = kit().set, name = await askName(old, t('actions.renameTileset')); if (name) run({ type: 'set_tileset', tileset: id, name }); } },
    deleteTileset: { ready: hasSet, run: () => run({ type: 'delete_tileset', tileset: kit().set.id }) },
    checkTiles: {
      ready: () => hasSet() && kit().set.tiles.length > 0,
      run: async () => {
        const { id } = kit().set, merge = await checkTiles(project(), kit().set);
        if (merge) run({ type: 'merge_tiles', tileset: id, mirrored: merge.mirrored });
      },
    },
    addTile: { icon: 'plus', ready: hasSet, run: () => addTile({}) },
    copyTile: {
      icon: 'duplicate', ready: () => !!tile(),
      run: () => addTile({ like: kit().pattern[0][0] }),   // у повёрнутого узора и копия повёрнутая
    },
    tileEarlier: { icon: 'previous', ...step(-1) },
    tileLater: { icon: 'next', ...step(1) },
    deleteTile: {
      icon: 'trash', ready: () => !!tile(),
      run: () => run({ type: 'delete_tile', tileset: kit().set.id, tile: tile() }),
    },

    newMap: { icon: 'map', ready: hasSet, run: () => showMap(made(run(mapLayer(kit().set.id)), 0)) },
    layerToTiles: {
      ready: () => layerNow()?.kind === 'paint',
      run: async () => {
        const { layer } = project(), form = await askToTiles(project().info, kit().set);
        if (!form) return;
        if (run(...form.commands, { type: 'layer_to_tiles', layer, tileset: form.tileset, mirrored: form.mirrored })) bus.emit('tiles:changed');
      },
    },
    layerToPixels: { ready: () => layerNow()?.kind === 'tilemap', run: () => run({ type: 'layer_to_pixels', layer: project().layer }) },

    sliceSettings: { icon: 'settings', ready: () => !!slice(), run: async () => { const { id } = slice(), change = await askSlice(slice()); if (change) run({ type: 'set_slice', slice: id, ...change }); } },
    deleteSlice: { icon: 'trash', ready: () => !!slice(), run: () => run({ type: 'delete_slice', slice: slice().id }) },
  };
}
