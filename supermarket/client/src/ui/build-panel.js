// Раздел компьютера «Строительство» (этап 11а, пользователь 2026-12-07): выбрать зал или склад, затем купить
// (каталог по назначению) или переставить и продать. Компьютер скрывается, дальше — режим строительства на сцене
// (подсказки по кнопкам — на его панели, build-bar.js).

import { EQUIPMENT_TYPES } from '../game/world/equipment-catalog.js';
import { BUILD_CATALOG, BUILD_SCENES, BUILD_SCENE_NAMES, EQUIPMENT_NAMES } from '../game/building/build-mode.js';
import { EXPANSION_COST_CENTS } from '../game/building/expansion.js';
import { CATEGORIES } from '../game/data/products.js';
import { TILE } from '../game/world/tile-map.js';
import { ROOMS } from '../game/rooms/rooms.js';
import { formatMoney } from '../rendering/hud.js';
import { escapeHtml as escape, holdRenderWhilePressed, isEditing } from './html.js';
import { equipmentIcon } from './icons.js';
import { button, message, render, section } from './kit.js';
import { sendCommand } from '../net/command-bus.js';

/** Размер пола помещения: ширина — по нижнему ряду пола (без проёмов выходов), высота — ряды с полом. */
function floorSize(map) {
  const floorIn = (row) => {
    let n = 0;
    for (let col = 0; col < map.cols; col += 1) if (map.kindAt(col, row) === TILE.FLOOR) n += 1;
    return n;
  };
  let rows = 0;
  for (let row = 0; row < map.rows; row += 1) if (floorIn(row) > 0) rows += 1;
  return { cols: floorIn(map.rows - 2), rows };
}
/** Зачем это нужно; у торгового оборудования — какие товары на него ставят. */
const PURPOSE = {
  checkout: 'Здесь платят покупатели',
  'coffee-machine': 'Покупатели берут кофе',
  'robot-vacuum': 'Сам убирает пятна',
  'video-camera': 'Меньше воров',
  'warehouse-rack': 'Для коробок с товаром',
};

/** Разделы каталога: что куда относится. */
const CATALOG_GROUPS = [
  { title: 'Стеллажи', icon: 'shelf', kinds: ['shelf', 'warehouse-shelf'] },
  { title: 'Холодильники', icon: 'snow', kinds: ['fridge'] },
  { title: 'Касса и техника', icon: 'gear', kinds: ['checkout', 'coffee', 'robot', 'camera'] },
];

function purposeOf(typeId) {
  const categories = Object.values(CATEGORIES).filter((c) => c.equipment.includes(typeId));
  return PURPOSE[typeId] ?? categories.map((c) => c.name).join(', ');
}

export class BuildPanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.game = null;
    this.sceneId = 'hall';
    this.message = '';
    this.good = false;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', (event) => this.#onClick(event));
  }

  async #onClick(event) {
    const button = event.target.closest('button[data-action]');
    const game = this.game;
    if (!button || !game) return;
    const { action, scene, type } = button.dataset;
    if (action === 'scene') this.sceneId = scene;
    if (action === 'expand') {
      const result = await sendCommand(game, 'expansion.buy', { sceneId: this.sceneId });
      const size = floorSize(game.scenes.get(this.sceneId).map);
      this.good = result.ok;
      this.message = result.ok
        ? `${BUILD_SCENE_NAMES[this.sceneId]} расширен: пол ${size.cols}×${size.rows}. Аренда теперь ${formatMoney(game.rentCents)} в день`
        : result.reason;
    }
    if (action === 'buy' || action === 'edit') {
      const result = await sendCommand(game, 'build.enter', { sceneId: this.sceneId, typeId: action === 'buy' ? type : null });
      this.good = result.ok;
      this.message = result.ok ? '' : result.reason;
    }
    this.renderedKey = '';
  }

  update(game) {
    this.game = game;
    const key = JSON.stringify([this.sceneId, this.message, game.balanceCents, game.rentCents, game.expansions, game.rooms]);
    if (key === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = key;
    render(this.root, this.#html(game));
  }

  #item(game, typeId) {
    const type = EQUIPMENT_TYPES[typeId];
    const name = EQUIPMENT_NAMES[typeId] ?? typeId;
    const price = type.cost * 100;
    // Витрина для выпечки не нужна, пока нет пекарни.
    const aside = type.room && !game.rooms[type.room]
      ? button(ROOMS[type.room].name, { goto: 'stars', for: typeId }, { kind: 'small', iconName: 'lock', label: `Сначала откройте: ${ROOMS[type.room].name}` })
      : button(formatMoney(price), { action: 'buy', type: typeId }, { iconName: 'plus', label: `Купить и поставить: ${name}, ${formatMoney(price)}`, disabled: !game.ledger.canAfford(price) });
    return `<div class="ui-row">
      ${equipmentIcon(typeId)}
      <div class="ui-row-text"><span class="ui-row-title">${escape(name)}</span><span class="ui-dim">${escape(purposeOf(typeId))}</span></div>
      <div class="ui-row-aside">${aside}</div>
    </div>`;
  }

  #html(game) {
    const size = floorSize(game.scenes.get(this.sceneId).map);
    const scenes = BUILD_SCENES.map((id) => `<button type="button" data-action="scene" data-scene="${id}" class="${id === this.sceneId ? 'active' : ''}" aria-pressed="${id === this.sceneId}">${escape(BUILD_SCENE_NAMES[id])}</button>`).join('');
    const catalog = CATALOG_GROUPS.map((group) => {
      const types = BUILD_CATALOG[this.sceneId].filter((id) => group.kinds.includes(EQUIPMENT_TYPES[id].kind));
      return types.length ? section(group.title, group.icon, `<div class="ui-grid">${types.map((id) => this.#item(game, id)).join('')}</div>`) : '';
    }).join('');
    return `<div class="ui-stack" data-pane="build-${this.sceneId}">
      <div class="ui-actions">
        <div class="ui-segments">${scenes}</div>
        ${button('Переставить или продать', { action: 'edit' }, { iconName: 'move' })}
      </div>
      ${message(this.message, this.good)}
      ${catalog}
      ${section('Расширить помещение', 'grow', `<div class="ui-row">
        <div class="ui-row-text"><span class="ui-row-title">Сейчас ${size.cols}×${size.rows}</span><span class="ui-dim">Станет просторнее, но аренда вырастет</span></div>
        <div class="ui-row-aside">${button(formatMoney(EXPANSION_COST_CENTS), { action: 'expand' }, { iconName: 'plus', label: `Расширить за ${formatMoney(EXPANSION_COST_CENTS)}`, disabled: !game.ledger.canAfford(EXPANSION_COST_CENTS) })}</div>
      </div>`)}
    </div>`;
  }
}
