// Отрисовка сцены. Только отображает состояние, ничего не меняет.
// Текстуры: атлас пользователя (пол, стены, оборудование, персонажи) и лист extra.png
// (этап 15б, ВРЕМЕННО нарисован Claude): двери, тротуар, асфальт, разметка, грязь, швабра, значок вора,
// декор (этап 15в, rendering/decor.js). Пекарня, кафе, площадь — world.png (rooms-renderer.js, winter.js).

import { GAME_CONFIG, VIEW } from '../core/config.js';
import { TILE } from '../game/world/tile-map.js';
import { staffLabel } from '../game/staff/roles.js';
import { isDetainable } from '../game/security/theft.js';
import { EQUIPMENT_TYPES, fillState, objectTiles, slotColumns } from '../game/world/equipment-catalog.js';
import { objectAt, previewAt } from '../game/building/build-mode.js';
import { BAKED, getProduct } from '../game/data/products.js';
import { BOX_CAPACITY } from '../game/items/stock.js';
import { RACK_COLUMNS } from '../game/items/rack.js';
import { computeCamera } from '../game/world/camera.js';
import { getRegular } from '../game/customers/regulars.js';
import { isBroken } from '../game/world/breakdowns.js';
import { walkFrame } from '../game/player/walk-animation.js';
import { drawPixelText } from './pixel-shapes.js';
import { ATLAS_SPRITES, EXTRA_SPRITES, SPRITE_SCALE } from './sprite-catalog.js';
import { HEAD_OFFSET, MESSAGE_COLOR, drawInteraction } from './interaction-renderer.js';
import { UI_TEXT_COLOR, UI_WARNING_COLOR, drawUiBox, drawUiKey, drawUiLabel, drawUiTextBlock, uiPanelSize } from './ui-container.js';
import { drawHud, formatMoney } from './hud.js';
import { discountedPrice } from '../game/economy/discounts.js';
import { alarmFlashAlpha } from './alarm-flash.js';
import { drawWallDecor, groundDecorDrawables, lampLights, sceneDecor } from './decor.js';
import { bakeCellRect, cafeDrawables, drawBakePicker, drawGuestWish, drawOvenState, ovenSprite } from './rooms-renderer.js';
import { carDrawables, drawLotTile, drawStorefront, drawStreetLights, duskOf, winterDrawables } from './winter.js';
import { customerText } from '../ui/customer-texts.js';
import { pointIn, tutorialStep } from '../ui/tutorial.js';
import { spriteSize, drawSprite, drawCharacter, drawGoodsSprite, drawSheetRect, goodsSpriteSize } from './sprite-draw.js';
import { drawSnow } from './snow.js';
import { drawRain } from './rain.js';

// Подпись сцены для отладки (?debug=coords).
const SCENE_LABELS = { hall: 'ТОРГОВЫЙ ЗАЛ', office: 'КАБИНЕТ', warehouse: 'СКЛАД', bakery: 'ПЕКАРНЯ', cafe: 'КАФЕ' };

/** Тень под персонажем: нижний край тени чуть ниже линии ног. */
const SHADOW_OFFSET_Y = 10;

/** Рисовать ли тени в текущем кадре (настройка «Тени», этап 15в); задаётся в начале renderScene. */
let shadowsOn = true;

/**
 * Предмет с нижним краем sortY может быть виден: рисунки уходят от нижнего края вверх (самые высокие —
 * стеллаж на стене, фигурка с подписью и облачком чата — не выше CULL_ABOVE_PX), вниз — только тень.
 */
export const CULL_ABOVE_PX = 200;
export const CULL_BELOW_PX = 48;

export function isRowVisible(sortY, camY, viewHeight) {
  return sortY >= camY - CULL_BELOW_PX && sortY - CULL_ABOVE_PX <= camY + viewHeight;
}

/**
 * @param {{ interactLabel?: string, bubbleFor?: (playerId: string) => string | null, shadows?: boolean, decor?: boolean, holiday?: boolean,
 *           touch?: boolean, debugCoords?: boolean }} [ui]
 *   shadows, decor, holiday — настройки графики (этап 15в); не заданы — включены.
 *   touch — сенсорное управление (HUD без нижнего левого угла); debugCoords — подпись сцены и клетки игрока (?debug=coords).
 */
export function renderScene(ctx, game, alpha, assets, ui = {}) {
  shadowsOn = ui.shadows !== false;
  // На разделённом экране у каждого игрока своя часть кадра, а HUD общий (split-renderer.js).
  const { width, height } = ui.view ?? VIEW;
  const withHud = ui.hud !== false;
  const { tileSize: ts } = GAME_CONFIG;
  // Режим строительства: показывается выбранная сцена, камера — за курсором (этап 11а).
  const build = game.build;
  const scene = build ? game.scenes.get(build.sceneId) : game.currentScene;
  const { map } = scene;
  const player = game.player;
  const playerHere = player.sceneId === scene.id;

  const px = player.prevX + (player.x - player.prevX) * alpha;
  const py = player.prevY + (player.y - player.prevY) * alpha;
  // Камера следует за серединой спрайта, а не за ногами; при строительстве — за курсором.
  const focus = build ? { x: (build.cursor.col + 0.5) * ts, y: (build.cursor.row + 0.5) * ts } : { x: px, y: py - ts };
  // Общий кадр нескольких игроков за одним экраном: камера посередине между ними.
  const group = ui.group ?? null;
  if (group) Object.assign(focus, groupFocus(group, alpha, ts));
  const cam = computeCamera(focus.x, focus.y, width, height, map.cols * ts, map.rows * ts);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);

  const time = ui.time ?? 0;
  // Кадр бывает выше зала: улица и стена продолжаются за край карты.
  const look = scene === game.hall ? beyondMap(map) : map;
  drawTiles(ctx, assets, look, cam, width, height, ts, game.rooms.parking);
  // Декор (этап 15в): плакаты — на стене сразу после пола, остальное сортируется с объектами.
  const holiday = ui.holiday !== false;
  const decor = sceneDecor(scene, { decor: ui.decor !== false, holiday, rooms: game.rooms });
  drawWallDecor(ctx, assets, decor, cam, ts);
  if (scene === game.hall && holiday) drawStorefront(ctx, assets, look, cam, height, ts, time);
  // Пятна лежат на полу под всем остальным (docs/05 §12).
  for (const spot of scene.dirt ?? []) drawDirt(ctx, assets, spot, cam, ts);

  // Оборудование и персонаж сортируются по нижнему краю: кто ниже, тот ближе к зрителю.
  // Ворота мигают, пока не кончилась тревога (вор с товаром прошёл через них); частота и яркость —
  // по настройке «Вспышки и мигание» (docs/10 §10, этап 12а).
  const alarmAlpha = alarmFlashAlpha(game.alarmSeconds, ui.flashes);
  const drawables = scene.objects.map((object) => objectDrawable(object, ts, { alarmAlpha, capacity: game.slotCapacity, time }));
  for (const object of scene.objects) if (EQUIPMENT_TYPES[object.type].kind === 'robot') drawables.push(robotDrawable(object, ts, alpha));
  for (const item of scene.items ?? []) drawables.push(itemDrawable(item));
  drawables.push(...groundDecorDrawables(decor, ts, { holiday }));
  // Покупатели — в торговом зале и в кафе.
  const customers = game.customers.customers.filter((c) => c.sceneId === scene.id);
  for (const customer of customers) drawables.push(customerDrawable(customer, alpha));
  if (scene.id === 'cafe') drawables.push(...cafeDrawables(game, ts));
  if (scene === game.hall) {
    drawables.push(...carDrawables(game, map, ts));
    if (holiday) drawables.push(...winterDrawables(time, ts));
    // Товары на ленте и пакет — поверх кассы.
    for (const object of scene.objects) {
      if (EQUIPMENT_TYPES[object.type].kind === 'checkout') drawables.push(checkoutGoodsDrawable(object, game.customers.serviceAt(object.id), ts));
    }
  }
  // Сотрудники — в том помещении, где они сейчас (те же фигурки, что у покупателей — пользователь 2026-12-07);
  // кассир-NPC сидит на стуле кассы, как игрок.
  for (const member of game.staff.members) {
    if (member.sceneId !== scene.id) continue;
    const seatedAt = member.seatedAt && scene.objects.find((o) => o.id === member.seatedAt);
    drawables.push(staffDrawable(member, seatedAt ? cashierSeat(seatedAt, ts) : null, alpha, width));
  }
  // За кассой игрок сидит на стуле кассы (пользователь 2026-12-07): поверх текстуры, ноги скрыты стойкой.
  const seatObject = game.cashier && scene.objects.find((o) => o.id === game.cashier.checkoutId);
  const seat = seatObject ? cashierSeat(seatObject, ts) : null;
  if (group) for (const session of group) drawables.push(sessionDrawable(session, scene, alpha, ts, width));
  else if (playerHere) {
    drawables.push(
      seat
        ? { sortY: seat.sortY, draw: () => drawSeated(ctx, assets, player, seat, cam, width) }
        : { sortY: py, draw: () => drawPlayer(ctx, assets, player, px, py, cam) },
    );
  }
  // Другие игроки мультиплеера (этап 14а) — как сотрудники: фигурка, предмет в руках, за кассой — на стуле.
  const others = otherPlayers(game, scene, ts, group);
  for (const other of others) {
    const drawable = staffDrawable(other.figure, other.seat, alpha, width);
    // Игрок без связи — полупрозрачный (решение пользователя 2026-12-08, этап 14б).
    if (other.offline) drawable.draw = withAlpha(drawable.draw, OFFLINE_ALPHA);
    drawables.push(drawable);
  }
  // Только то, что попадает в кадр по высоте (этап 16а): за краем экрана не рисуются стеллажи с товаром,
  // коробки и люди (150 единиц оборудования: отрисовка −20%). sortY — нижний край.
  const visible = drawables.filter((d) => isRowVisible(d.sortY, cam.y, height));
  visible.sort((a, b) => a.sortY - b.sortY);
  for (const item of visible) item.draw(ctx, assets, cam);
  // Снегопад над улицей (НГ-3а): поверх людей и коробок на улице, под никнеймами, подсказками и HUD.
  const isOutdoor = (col, row) => OUTDOOR.has(look.kindAt(col, row));
  const dusk = scene === game.hall ? duskOf(game.day) : 0;
  drawEvening(ctx, dusk, cam, width, height, ts, isOutdoor);
  drawStreetLights(ctx, assets, dusk, lampLights(decor, ts), holiday, time, cam, width, height, ts);
  if (game.events?.is('rain')) drawRain(ctx, time, cam, width, height, ts, isOutdoor);
  else if (ui.snow) drawSnow(ctx, time, cam, width, height, ts, isOutdoor);
  // Никнеймы над другими игроками; свой не показывается (docs/09). Над ними — облачко чата на 3 с (этап 14в).
  for (const other of others) {
    const top = drawPlayerName(ctx, assets, other, alpha, cam, width);
    const text = ui.bubbleFor?.(other.id);
    if (text && top !== null) drawChatBubble(ctx, assets, text, top.x, top.y - 1, width);
  }
  // Своё облачко — над своей головой.
  const ownBubble = playerHere ? ui.bubbleFor?.(game.focusSession?.id) : null;
  if (ownBubble) {
    const bx = Math.round(seat ? seat.x : px) - cam.x;
    const by = Math.round(seat ? seat.footY : py) - cam.y - HEAD_OFFSET - (game.carrying && !seat ? STAFF_CARRY_LIFT : 0);
    drawChatBubble(ctx, assets, ownBubble, bx, by, width);
  }
  // Над головой сотрудника — имя от игрока или должность (пользователь 2026-12-07); поверх всего в сцене.
  for (const member of game.staff.members) {
    if (member.sceneId === scene.id) drawStaffLabel(ctx, assets, member, scene, alpha, cam, ts, width);
  }
  for (const customer of customers) drawCustomerLabels(ctx, assets, game, customer, alpha, cam, width, time);
  // Значок над вором после первой кражи (docs/05 §9): thief-mark из extra.png.
  if (scene === game.hall) {
    for (const thief of game.customers.thieves) {
      if (!isDetainable(thief)) continue;
      const tx = thief.prevX + (thief.x - thief.prevX) * alpha;
      const ty = thief.prevY + (thief.y - thief.prevY) * alpha;
      const [, , mw, mh] = EXTRA_SPRITES['thief-mark'];
      const mx = Math.round(tx) - cam.x - mw;
      const my = Math.round(ty) - cam.y - HEAD_OFFSET - mh * SPRITE_SCALE;
      drawSheetRect(ctx, assets.extra, EXTRA_SPRITES['thief-mark'], mx, my);
    }
  }

  if (build) {
    drawBuildOverlay(ctx, assets, game, build, scene, cam, ts, width, height);
    drawPopups(ctx, game, scene, cam, ts);
    if (withHud) drawHud(ctx, assets, game, width, height, { touch: ui.touch });
    return cam;
  }

  // Отладка (?debug=coords, этап 15г): название сцены и клетка игрока (X — колонка, Y — ряд) для указания
  // позиций при расстановке. Под подсказками, чтобы UI-панели их перекрывали; над HUD слева снизу.
  if (ui.debugCoords) {
    const tileX = Math.floor(player.x / ts);
    const tileY = Math.floor((player.y - player.config.footprintHeight / 2) / ts);
    // В панели UI-контейнера, цветом отладки (пользователь 2026-12-08).
    drawUiTextBlock(ctx, assets.atlas, [SCENE_LABELS[scene.id], `X: ${tileX}  Y: ${tileY}`], 4, height - 70);
  }

  if (group) {
    for (const { session, labels } of ui.groupHints) {
      game.asSession(session.id, () => drawOwnHints(ctx, assets, game, { scene, cam, alpha, ts, width, height, time, ui: { ...ui, ...labels } }));
    }
  } else drawOwnHints(ctx, assets, game, { scene, cam, alpha, ts, width, height, time, ui });
  drawPopups(ctx, game, scene, cam, ts);
  if (withHud) drawHud(ctx, assets, game, width, height, { touch: ui.touch });
  // Уведомления — на отдельном холсте поверх меню паузы и компьютера (docs/09 §10, этап 12а): main.js.
  return cam;
}

/** Над головой своего игрока: что в руках, какие кнопки нажать, выбранная полка и стрелка обучения. */
function drawOwnHints(ctx, assets, game, { scene, cam, alpha, ts, width, height, time, ui }) {
  const { player } = game;
  const px = player.prevX + (player.x - player.prevX) * alpha;
  const py = player.prevY + (player.y - player.prevY) * alpha;
  const seatObject = game.cashier && scene.objects.find((o) => o.id === game.cashier.checkoutId);
  const seat = seatObject ? cashierSeat(seatObject, ts) : null;
  // Подсказки над головой — от того места, где персонаж нарисован (сидя за кассой — от стула).
  const footX = Math.round(seat ? seat.x : px) - cam.x;
  const footY = Math.round(seat ? seat.footY : py) - cam.y;
  // Иконка переносимого предмета над головой (docs/09 §3); подсказка E — справа от неё: [коробка] [E].
  const carrying = Boolean(game.carrying);
  if (carrying) drawCarriedIcon(ctx, assets, game.carrying, footX - (game.interaction.hintTarget ? 10 : 0), footY - HEAD_OFFSET, width);
  const interactLabel = ui.interactLabel ?? 'E';
  // У стеллажа рамка — вокруг выбранного слота, над ним название товара и «8 / 16» (docs/07 §7).
  // У складского стеллажа — вокруг ячейки, над ним товар и количество в коробке.
  const hint = game.interaction.hintTarget;
  // У полки: E — если можно выложить, R (X / □) — если можно забрать (решение пользователя 2026-12-07).
  let hintLabel = interactLabel;
  if (hint?.actions) {
    hintLabel = [];
    if (hint.actions.put) hintLabel.push(interactLabel);
    if (hint.actions.take) hintLabel.push(ui.takeLabel ?? 'R');
  }
  const slotTarget = hint?.slot ?? hint?.cell;
  const slotObject = slotTarget && scene.objects.find((o) => o.id === slotTarget.objectId);
  const oven = hint?.bake && scene.objects.find((o) => o.id === hint.bake.ovenId);
  let frame = null;
  if (oven) {
    drawBakePicker(ctx, assets, game, oven, hint.bake.productId, cam, ts, width);
    frame = bakeCellRect(oven, BAKED.findIndex((p) => p.id === hint.bake.productId), cam, ts);
  }
  if (slotObject && hint.slot) frame = slotScreenRect(slotObject, slotTarget.index, cam, ts);
  if (slotObject && hint.cell) frame = cellScreenRect(slotObject, slotTarget.index, cam, ts);
  // Подсказки — в UI-текстурах (решение пользователя 2026-12-07).
  const hints = {
    key:(label, centerX, bottomY) => drawUiKey(ctx, assets.atlas, label, centerX, bottomY),
    label: (text, centerX, bottomY, color) => drawUiLabel(ctx, assets.atlas, text, centerX, bottomY, width, color),
  };
  if (frame && hint.slot) drawSlotLabel(ctx, assets, game, slotObject.slots[slotTarget.index], frame, width);
  // С пустыми руками у стеллажа — список его товара (пользователь 2026-12-07).
  drawHintLabel(ctx, assets, scene, hint, cam, width);
  if (!game.build) drawGuideArrow(ctx, pointIn(scene, tutorialStep(game)?.target), cam, width, height, time);
  if (hint?.repair) drawRepairLabel(ctx, assets, scene.objects.find((o) => `repair:${o.id}` === hint.id), cam, ts, width);
  const shelf = hint?.repair ? null : game.inspectedShelf;
  if (shelf) drawShelfList(ctx, assets, game, shelf, cam, ts, width);
  if (frame && hint.cell) drawCellLabel(ctx, assets, slotObject.cells[slotTarget.index], frame, width);
  // У кассы без покупателя краснеет сама надпись «Нет покупателя» (drawCashierHints), второй над ней нет.
  drawInteraction(ctx, game.interaction, { footX, footY }, cam, hintLabel, hints, {
    hintOffsetX: carrying ? 11 : 0,
    frameRect: frame,
    hideMessage: refusedAtCheckout(game),
    // За кассой над головой уже клавиши и счётчик товаров: сообщение — выше них.
    headStack: carrying ? (carrying.kind === 'mop' ? MOP_STACK_HEIGHT : CARRIED_STACK_HEIGHT) : game.cashier ? CASHIER_STACK_HEIGHT : 0,
  });
  if (game.cashier) drawCashierHints(ctx, assets, game, footX, footY, ui, width);
}

/** Где сейчас нарисован игрок: у ног или на стуле кассы. */
export function sessionFoot(session, scene, alpha) {
  const { player, cashier } = session;
  const seatObject = cashier && scene.objects.find((o) => o.id === cashier.checkoutId);
  const seat = seatObject ? cashierSeat(seatObject, GAME_CONFIG.tileSize) : null;
  return {
    x: seat ? seat.x : player.prevX + (player.x - player.prevX) * alpha,
    y: seat ? seat.footY : player.prevY + (player.y - player.prevY) * alpha,
    seat,
  };
}

/** Середина между игроками общего кадра. */
function groupFocus(group, alpha, ts) {
  const at = group.map(({ player: p }) => ({ x: p.prevX + (p.x - p.prevX) * alpha, y: p.prevY + (p.y - p.prevY) * alpha }));
  const middle = (values) => (Math.min(...values) + Math.max(...values)) / 2;
  return { x: middle(at.map((p) => p.x)), y: middle(at.map((p) => p.y)) - ts };
}

function sessionDrawable(session, scene, alpha, ts, width) {
  const { x, y, seat } = sessionFoot(session, scene, alpha);
  return {
    sortY: seat ? seat.sortY : y,
    draw: (ctx, assets, cam) => (seat ? drawSeated(ctx, assets, session.player, seat, cam, width) : drawPlayer(ctx, assets, session.player, x, y, cam)),
  };
}

const BUILD_OK = '#4caf50';
const BUILD_BAD = '#e53935';
const BUILD_PICK = '#e8d44d';

/**
 * Режим строительства: сетка, курсор, полупрозрачный предпросмотр объекта (не меняет мир, docs/07 §9).
 * Зелёная рамка — можно, красная — нельзя (причина — на панели режима). ВРЕМЕННО: цвета и прозрачность.
 */
function drawBuildOverlay(ctx, assets, game, build, scene, cam, ts, width, height) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let x = -cam.x % ts; x < width; x += ts) ctx.fillRect(Math.round(x), 0, 1, height);
  for (let y = -cam.y % ts; y < height; y += ts) ctx.fillRect(0, Math.round(y), width, 1);

  const preview = previewAt(game, build);
  const { col, row } = build.cursor;
  const ghostType = build.ghostType;
  let tiles = [{ col, row }];
  let color = '#ffffff';
  if (ghostType) {
    const held = build.held ? scene.objects.find((o) => o.id === build.held.id) : null;
    const ghost = held ? { ...held, col, row } : { type: ghostType, col, row };
    ctx.save();
    ctx.globalAlpha = 0.6;
    objectDrawable(ghost, ts, { capacity: game.slotCapacity }).draw(ctx, assets, cam);
    if (EQUIPMENT_TYPES[ghostType].kind === 'robot') robotDrawable({ ...ghost, bot: null }, ts, 1).draw(ctx, assets, cam);
    ctx.restore();
    tiles = objectTiles(ghost);
    color = preview.ok ? BUILD_OK : BUILD_BAD;
  } else {
    const object = objectAt(scene, col, row);
    if (object) {
      tiles = objectTiles(object);
      color = preview.ok ? BUILD_PICK : BUILD_BAD;
    }
  }
  const minCol = Math.min(...tiles.map((t) => t.col));
  const maxCol = Math.max(...tiles.map((t) => t.col));
  const minRow = Math.min(...tiles.map((t) => t.row));
  const maxRow = Math.max(...tiles.map((t) => t.row));
  const x = minCol * ts - cam.x;
  const y = minRow * ts - cam.y;
  const w = (maxCol - minCol + 1) * ts;
  const h = (maxRow - minRow + 1) * ts;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.18;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y + h - 2, w, 2);
  ctx.fillRect(x, y, 2, h);
  ctx.fillRect(x + w - 2, y, 2, h);
}

/**
 * Какую полку (слот торгового стеллажа, место складского или выпечку у печи) указали мышью или касанием.
 * Ищется только среди текущих целей рядом с игроком. x, y — пиксели холста; cam — из renderScene.
 * @returns {string | null} id цели
 */
export function pickShelfTargetAt(game, x, y, cam) {
  const { tileSize: ts } = GAME_CONFIG;
  const scene = game.currentScene;
  for (const target of game.interaction.candidates) {
    const ref = target.slot ?? target.cell ?? (target.bake && { objectId: target.bake.ovenId });
    if (!ref) continue;
    const object = scene.objects.find((o) => o.id === ref.objectId);
    if (!object) continue;
    const rect = target.bake
      ? bakeCellRect(object, BAKED.findIndex((p) => p.id === target.bake.productId), cam, ts)
      : target.slot ? slotScreenRect(object, ref.index, cam, ts) : cellScreenRect(object, ref.index, cam, ts);
    if (rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h) return target.id;
  }
  return null;
}

/** Карта только для рисования: выше и ниже края улица повторяет крайний ряд, остальное — толща стены. */
function beyondMap(map) {
  return {
    cols: map.cols,
    rows: map.rows,
    endless: true,
    kindAt(col, row) {
      if (map.inBounds(col, row)) return map.kindAt(col, row);
      const edge = map.kindAt(col, Math.min(map.rows - 1, Math.max(0, row)));
      return OUTDOOR.has(edge) ? edge : TILE.WALL;
    },
  };
}

function drawTiles(ctx, assets, map, cam, width, height, ts, parking) {
  const col0 = Math.max(0, Math.floor(cam.x / ts));
  const col1 = Math.min(map.cols - 1, Math.floor((cam.x + width - 1) / ts));
  let row0 = Math.floor(cam.y / ts);
  let row1 = Math.floor((cam.y + height - 1) / ts);
  if (!map.endless) {
    row0 = Math.max(0, row0);
    row1 = Math.min(map.rows - 1, row1);
  }

  for (let row = row0; row <= row1; row += 1) {
    for (let col = col0; col <= col1; col += 1) {
      const kind = map.kindAt(col, row);
      if (kind === TILE.LOT) drawLotTile(ctx, assets, col, row, col * ts - cam.x, row * ts - cam.y, ts, parking);
      else drawTile(ctx, assets, map, kind, col, row, col * ts - cam.x, row * ts - cam.y, ts);
    }
  }
}

function drawTile(ctx, assets, map, kind, col, row, x, y, ts) {
  switch (kind) {
    case TILE.WALL:
      drawWall(ctx, assets, map, col, row, x, y, ts);
      break;
    case TILE.WALL_FACE:
      drawWallFace(ctx, assets, map, col, row, x, y);
      break;
    case TILE.DOOR:
      drawWall(ctx, assets, map, col, row, x, y, ts, true);
      break;
    case TILE.SIDEWALK:
      drawBlockQuarter(ctx, assets.extra, EXTRA_SPRITES.sidewalk, col, row, x, y);
      break;
    case TILE.ASPHALT:
      drawBlockQuarter(ctx, assets.extra, EXTRA_SPRITES.asphalt, col, row, x, y);
      break;
    case TILE.ROAD_MARK: {
      drawBlockQuarter(ctx, assets.extra, EXTRA_SPRITES.asphalt, col, row, x, y);
      // Разметка идёт вдоль дороги: вертикальная, если соседи по разметке сверху/снизу. Штрих — через клетку.
      const vertical = map.kindAt(col, row - 1) === TILE.ROAD_MARK || map.kindAt(col, row + 1) === TILE.ROAD_MARK;
      const dash = EXTRA_SPRITES[vertical ? 'road-dash-v' : 'road-dash-h'];
      const dashW = dash[2] * SPRITE_SCALE;
      const dashH = dash[3] * SPRITE_SCALE;
      if (vertical ? row % 2 === 0 : col % 2 === 0) {
        drawSheetRect(ctx, assets.extra, dash, x + (ts - dashW) / 2, y + (ts - dashH) / 2);
      }
      break;
    }
    default:
      drawFloor(ctx, assets, col, row, x, y);
  }
}

const OUTDOOR = new Set([TILE.SIDEWALK, TILE.ASPHALT, TILE.ROAD_MARK, TILE.LOT]);
const INTERIOR = new Set([TILE.FLOOR, TILE.DOOR, TILE.WALL_FACE]);
/** Толщина тонкой стены (вид сбоку и сзади): 6 px текстуры ×2. */
const BAR = 12;
/** Толща стены зала — цвет текстуры wall-bar. */
const WALL_COLOR = '#7d7390';

/**
 * Стена «вид спереди»: срез текстуры wall-panel (48×48 = 3×3 тайла по 16 px).
 * Ряд среза — номер клетки стены сверху (0..2), столбец — левый край, середина или правый край.
 */
function drawWallFace(ctx, assets, map, col, row, x, y) {
  let level = 0;
  while (level < 2 && map.kindAt(col, row - level - 1) === TILE.WALL_FACE) level += 1;
  const leftEdge = map.kindAt(col - 1, row) !== TILE.WALL_FACE;
  const rightEdge = map.kindAt(col + 1, row) !== TILE.WALL_FACE;
  const third = leftEdge ? 0 : rightEdge ? 2 : 1;
  const [px, py] = ATLAS_SPRITES['wall-panel'];
  drawSheetRect(ctx, assets.atlas, [px + third * 16, py + level * 16, 16, 16], x, y);
}

/** Блок 32×32 листа покрывает 2×2 тайла игры: берём нужную четверть (как у пола). */
function drawBlockQuarter(ctx, image, block, col, row, x, y) {
  const quarter = 16;
  drawSheetRect(ctx, image, [block[0] + (col & 1) * quarter, block[1] + (row & 1) * quarter, quarter, quarter], x, y);
}

/**
 * Тонкая стена: вид сбоку (вертикальная полоса) или сзади (горизонтальная) со стороны помещения.
 * Остальная часть клетки — то, что снаружи: тротуар у улицы или пустота.
 * Дверь (door = true) — та же тонкая стена, но вместо полосы вида сбоку — полотно двери (door из extra.png).
 */
function drawWall(ctx, assets, map, col, row, x, y, ts, door = false) {
  const at = (dc, dr) => map.kindAt(col + dc, row + dr);
  const outdoor = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => OUTDOOR.has(at(dc, dr)));
  if (outdoor) {
    drawBlockQuarter(ctx, assets.extra, EXTRA_SPRITES.sidewalk, col, row, x, y);
  } else {
    ctx.fillStyle = map.endless ? WALL_COLOR : '#000';
    ctx.fillRect(x, y, ts, ts);
  }

  const [vx, vy] = ATLAS_SPRITES['wall-bar-v'];
  const [hx, hy] = ATLAS_SPRITES['wall-bar-h'];
  const inside = (dc, dr) => INTERIOR.has(at(dc, dr));
  if (door) {
    if (inside(-1, 0)) drawSheetRect(ctx, assets.extra, EXTRA_SPRITES.door, x, y);
    if (inside(1, 0)) drawSheetRect(ctx, assets.extra, EXTRA_SPRITES.door, x + ts - BAR, y);
    return;
  }
  const vertical = [vx, vy, 6, 16];
  const horizontal = [hx, hy, 16, 6];
  if (inside(-1, 0)) drawSheetRect(ctx, assets.atlas, vertical, x, y);
  if (inside(1, 0)) drawSheetRect(ctx, assets.atlas, vertical, x + ts - BAR, y);
  if (inside(0, -1)) drawSheetRect(ctx, assets.atlas, horizontal, x, y);
  if (inside(0, 1)) drawSheetRect(ctx, assets.atlas, horizontal, x, y + ts - BAR);
  // Внешние углы: помещение только по диагонали.
  const corner = [hx, hy, 6, 6];
  for (const [dc, dr] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (inside(dc, dr) && !inside(dc, 0) && !inside(0, dr)) {
      drawSheetRect(ctx, assets.atlas, corner, dc < 0 ? x : x + ts - BAR, dr < 0 ? y : y + ts - BAR);
    }
  }
}

/** Предмет на полу: коробка стоит нижним краем на точке (x, y). */
/** Подсветка ворот при тревоге (эффект, не текстура). ВРЕМЕННО: цвет. */
const ALARM_COLOR = 'rgba(229, 62, 62, 0.55)';
/** Масштаб брошенного вором товара на полу. ВРЕМЕННО. */
const FLOOR_GOODS_SCALE = 0.75;

/** Пятно грязи: один из трёх вариантов extra.png (по id пятна), полупрозрачное, чуть смещено от центра клетки. */
const DIRT_ALPHA = 0.8;
const DIRT_VARIANTS = ['dirt-1', 'dirt-2', 'dirt-3'];

function drawDirt(ctx, assets, spot, cam, ts) {
  let hash = 0;
  for (const ch of spot.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const jx = (hash % 5) - 2;
  const jy = ((hash >>> 3) % 5) - 2;
  const rect = EXTRA_SPRITES[DIRT_VARIANTS[(hash >>> 6) % DIRT_VARIANTS.length]];
  const x = spot.col * ts + (ts - rect[2] * SPRITE_SCALE) / 2 + jx - cam.x;
  const y = spot.row * ts + (ts - rect[3] * SPRITE_SCALE) / 2 + jy - cam.y;
  ctx.save();
  ctx.globalAlpha = DIRT_ALPHA;
  drawSheetRect(ctx, assets.extra, rect, x, y);
  ctx.restore();
}

/** Швабра на полу (масштаб ×2, пользователь 2026-12-08): нижний край по центру в точке (x, y). */
function drawMopLying(ctx, assets, x, y) {
  const rect = EXTRA_SPRITES['mop-floor'];
  drawSheetRect(ctx, assets.extra, rect, x - rect[2], y - rect[3] * SPRITE_SCALE);
}

/** Швабра над головой (в руках), масштаб ×2: нижним краем на bottomY. */
function drawMopIcon(ctx, assets, centerX, bottomY) {
  const rect = EXTRA_SPRITES['mop-held'];
  drawSheetRect(ctx, assets.extra, rect, Math.round(centerX) - rect[2], Math.round(bottomY) - rect[3] * SPRITE_SCALE);
}

function itemDrawable(item) {
  if (item.kind === 'mop') {
    return { sortY: item.y, draw: (ctx, assets, cam) => drawMopLying(ctx, assets, Math.round(item.x) - cam.x, Math.round(item.y) - cam.y) };
  }
  if (item.kind === 'goods') {
    return {
      sortY: item.y,
      draw: (ctx, assets, cam) => {
        const size = goodsSpriteSize(item.productId, FLOOR_GOODS_SCALE);
        drawGoodsSprite(ctx, assets, item.productId, Math.round(item.x - size.w / 2) - cam.x, Math.round(item.y - size.h) - cam.y, FLOOR_GOODS_SCALE);
      },
    };
  }
  return {
    sortY: item.y,
    draw: (ctx, assets, cam) => {
      // Коробка на полу в масштабе 1 — в 2 раза меньше прежнего (решение пользователя).
      const rect = ATLAS_SPRITES['warehouse-box'];
      const x = Math.round(item.x - rect[2] / 2) - cam.x;
      const y = Math.round(item.y - rect[3]) - cam.y;
      drawSheetRect(ctx, assets.atlas, rect, x, y, false, 1);
      drawBoxProduct(ctx, assets, item, x, y, rect[2], rect[3]);
    },
  };
}

/** Высота подсказок кассира над головой (клавиши и «Товар 1/3»), px. */
const CASHIER_STACK_HEIGHT = 38;

/** Высота иконки коробки над головой, px (счётчик — слева от неё в той же строке). */
const CARRIED_STACK_HEIGHT = 22;
/** Высота швабры в руках над головой, px (mop-held ×2). */
const MOP_STACK_HEIGHT = EXTRA_SPRITES['mop-held'][3] * SPRITE_SCALE;

/** Иконка коробки (box.png, масштаб 1) над головой. */
function drawCarriedIcon(ctx, assets, carried, centerX, bottomY, screenWidth, showCount = true) {
  if (carried?.kind === 'mop') {
    drawMopIcon(ctx, assets, centerX, bottomY);
    return;
  }
  const image = assets.uiBox;
  const w = image?.width ?? 17;
  const h = image?.height ?? 22;
  const x = Math.round(centerX - w / 2);
  const y = Math.round(bottomY - h);
  drawSheetRect(ctx, image, [0, 0, w, h], x, y, false, 1);
  drawBoxProduct(ctx, assets, carried, x, y, w, h);
  // Сколько в коробке: «12/32» — в UI-панели слева от иконки, чтобы не налезать на подпись стеллажа сверху.
  if (showCount && carried?.kind === 'box') {
    const text = `${carried.count}/${BOX_CAPACITY}`;
    const panelW = uiPanelSize(text.length * 8).w;
    drawUiLabel(ctx, assets.atlas, text, x - 1 - panelW / 2, y + h, screenWidth);
  }
}

/** Масштаб текстуры товара на коробке (пользователь: «уменьшенная текстура товара»). */
const BOX_PRODUCT_SCALE = 0.5;

/** Уменьшенная текстура товара на коробке (если коробка не пуста). maxHeight — товар не выше, px. */
function drawBoxProduct(ctx, assets, box, x, y, w, h, maxHeight = Infinity) {
  if (!box?.productId || box.count === 0) return;
  const scale = Math.min(BOX_PRODUCT_SCALE, maxHeight / goodsSpriteSize(box.productId).h);
  const size = goodsSpriteSize(box.productId, scale);
  drawGoodsSprite(ctx, assets, box.productId, x + Math.round((w - size.w) / 2), y + Math.round((h - size.h) / 2) + 2, scale);
}

/** Блок пола 32×32 исходника покрывает 2×2 тайла игры: берём нужную четверть. */
function drawFloor(ctx, assets, col, row, x, y) {
  const [bx, by] = ATLAS_SPRITES['floor-tile'];
  const quarter = 16;
  drawSheetRect(
    ctx,
    assets.atlas,
    [bx + (col % 2) * quarter, by + (row % 2) * quarter, quarter, quarter],
    x,
    y,
  );
}

/**
 * Ряды торгового стеллажа (сверху вниз) по эскизу пользователя (Screenshot_2.png):
 * чем ниже ряд, тем мельче товар и тем больше упаковок помещается.
 * scale — масштаб текстуры товара, lift — подъём над линией полки (px экрана), max — упаковок при 16/16.
 */
const SHELF_ROWS = [
  { scale: 0.75, lift: 6, max: 3, gap: 2 },
  { scale: 0.5, lift: 5, max: 4, gap: 2 },
  { scale: 0.4, lift: 2, max: 5, gap: 1 },
];
/** Ящик с овощами: одна картинка, полный ящик — крупнее. */
const BIN = { scale: 1, halfScale: 0.7, lift: 0, max: 1, gap: 0 };

/**
 * Геометрия торгового оборудования в пикселях исходной текстуры (измерено по атласу):
 * boards — линии полок, на которых стоит товар (сверху вниз); top — верх первого ряда;
 * left/right — внутренние границы между стойками; ряд делится поровну на slotColumns видов товара.
 * rows — вид каждого ряда.
 */
const SHELF_LAYOUTS = {
  'shelf-small': { boards: [12, 21, 27], top: 1, left: 3, right: 45, rows: SHELF_ROWS },
  'shelf-wide': { boards: [10, 18, 26], top: 1, left: 1, right: 47, rows: SHELF_ROWS },
  'meat-fridge': {
    boards: [17, 26, 31],
    top: 9,
    left: 3,
    right: 45,
    rows: [{ scale: 0.65, lift: 0, max: 3, gap: 2 }, { scale: 0.75, lift: 0, max: 3, gap: 1 }, { scale: 0.45, lift: 0, max: 4, gap: 1 }],
  },
  'meat-semi-fridge': {
    boards: [14, 24],
    top: 3,
    left: 3,
    right: 45,
    rows: [{ scale: 0.8, lift: 0, max: 2, gap: 1 }, { scale: 0.6, lift: 0, max: 3, gap: 0 }],
  },
  'frozen-fridge': {
    boards: [6, 10],
    top: 1,
    left: 2,
    right: 44,
    rows: [{ scale: 0.45, lift: 0, max: 3, gap: 1 }, { scale: 0.4, lift: 0, max: 3, gap: 1 }],
  },
  'veg-rack-scales': { boards: [9, 22], top: 1, left: 5, right: 59, rows: [BIN, BIN] },
  'bakery-case': {
    boards: [18, 28],
    top: 9,
    left: 2,
    right: 46,
    rows: [{ scale: 0.8, lift: 0, max: 2, gap: 1 }, { scale: 0.8, lift: 0, max: 2, gap: 1 }],
  },
  'veg-basket': { boards: [8], top: 0, left: 1, right: 9, rows: [BIN] },
};

/**
 * Сколько упаковок показать: пусто — 0, заполнен — max ряда (3 / 4 / 5),
 * не полностью — одинаково во всех рядах: до половины — 1 упаковка, больше — 2 (решение пользователя 2026-12-07).
 */
export function visibleUnits(count, max, capacity) {
  const state = fillState(count, capacity);
  if (state === 'empty') return 0;
  if (state === 'full') return max;
  return Math.min(max, count <= capacity / 2 ? 1 : 2);
}

/**
 * Прямоугольник слота на экране (по геометрии полок SHELF_LAYOUTS).
 * Ряд — между линией полки выше (или верхом первого ряда) и своей линией.
 */
function slotScreenRect(object, index, cam, ts) {
  const type = EQUIPMENT_TYPES[object.type];
  const layout = SHELF_LAYOUTS[type.sprite];
  if (!layout) return null;
  const { w, h } = spriteSize(type.sprite);
  const bottom = (object.row + 1) * ts;
  const lift = type.mount === 'wall' ? WALL_MOUNT_LIFT : 0;
  const dx = object.col * ts + (type.cols * ts - w) / 2 - cam.x;
  const dy = bottom - h - lift - cam.y;
  const columns = slotColumns(object.type);
  const level = Math.floor(index / columns);
  const top = level === 0 ? layout.top : layout.boards[level - 1] + 1;
  const slotW = ((layout.right - layout.left) * SPRITE_SCALE) / columns;
  return {
    x: Math.round(dx + layout.left * SPRITE_SCALE + (index % columns) * slotW),
    y: Math.round(dy + top * SPRITE_SCALE),
    w: Math.round(slotW),
    h: Math.round((layout.boards[level] - top + 1) * SPRITE_SCALE),
    spriteTop: Math.round(dy),
  };
}

/**
 * Геометрия складского стеллажа (пиксели текстуры, измерено по атласу): нижние края коробок
 * трёх рядов и внутренние границы между стойками. Ряд делится на 3 места.
 */
const RACK_LAYOUT = { bottoms: [13, 24, 35, 46], left: 3, right: 45, rowHeight: 11 };

function rackOrigin(object, cam, ts) {
  const type = EQUIPMENT_TYPES[object.type];
  const { w, h } = spriteSize(type.sprite);
  const bottom = (object.row + 1) * ts;
  return { dx: object.col * ts + (type.cols * ts - w) / 2 - cam.x, dy: bottom - h - cam.y };
}

/** Прямоугольник ячейки на экране. */
function cellScreenRect(object, index, cam, ts) {
  const { dx, dy } = rackOrigin(object, cam, ts);
  const third = ((RACK_LAYOUT.right - RACK_LAYOUT.left) * SPRITE_SCALE) / RACK_COLUMNS;
  const row = Math.floor(index / RACK_COLUMNS);
  const bottom = RACK_LAYOUT.bottoms[row] * SPRITE_SCALE;
  const h = RACK_LAYOUT.rowHeight * SPRITE_SCALE;
  return {
    x: Math.round(dx + RACK_LAYOUT.left * SPRITE_SCALE + (index % RACK_COLUMNS) * third),
    y: Math.round(dy + bottom - h),
    w: Math.round(third),
    h,
    spriteTop: Math.round(dy),
  };
}

/**
 * Коробка на стеллаже ниже обычной: между полками 16 px, а в текстуре 22. Масштаб испортил бы пиксели, поэтому
 * берём верх и низ текстуры без одинаковых строк посередине. [с какой строки, сколько строк].
 */
const RACK_BOX_PARTS = [[0, 6], [12, 10]];
const RACK_BOX_HEIGHT = RACK_BOX_PARTS.reduce((sum, [, rows]) => sum + rows, 0);
/** Товар на такой коробке не выше этого, px: рамка коробки остаётся видна. */
const RACK_BOX_PRODUCT_HEIGHT = 10;

/** Коробки на складском стеллаже: стоят на полке и не закрывают её края. */
function drawRackBoxes(ctx, assets, object, dx, dy) {
  const rect = ATLAS_SPRITES['warehouse-box'];
  const third = ((RACK_LAYOUT.right - RACK_LAYOUT.left) * SPRITE_SCALE) / RACK_COLUMNS;
  object.cells.forEach((box, index) => {
    if (!box) return;
    const row = Math.floor(index / RACK_COLUMNS);
    const x = Math.round(dx + RACK_LAYOUT.left * SPRITE_SCALE + (index % RACK_COLUMNS) * third + (third - rect[2]) / 2);
    // bottoms — нижний край самой доски, коробка стоит на её верхнем крае.
    const y = Math.round(dy + (RACK_LAYOUT.bottoms[row] - 1) * SPRITE_SCALE - RACK_BOX_HEIGHT);
    let partY = y;
    for (const [from, rows] of RACK_BOX_PARTS) {
      drawSheetRect(ctx, assets.atlas, [rect[0], rect[1] + from, rect[2], rows], x, partY, false, 1);
      partY += rows;
    }
    drawBoxProduct(ctx, assets, box, x, y, rect[2], RACK_BOX_HEIGHT, RACK_BOX_PRODUCT_HEIGHT);
  });
}

/** Над складским стеллажом (в UI-панели): товар в выбранной коробке и количество, или «Свободно». */
function drawCellLabel(ctx, assets, box, frame, screenWidth) {
  const product = box && getProduct(box.productId);
  const text = box ? `${product ? product.name : 'Пустая коробка'} ${box.count}/${BOX_CAPACITY}` : 'Свободно';
  drawUiLabel(ctx, assets.atlas, text, frame.x + frame.w / 2, frame.spriteTop - 1, screenWidth);
}

/** Товар полки: что лежит, а если раскупили — что стояло (ассортимент, его пополняет продавец). */
function slotProductId(slot) {
  return slot.count > 0 ? slot.productId : slot.assignedProductId ?? null;
}

/** Цвет черты, которой зачёркнута старая цена. ВРЕМЕННО. */
const STRIKE_COLOR = '#b3261e';

/**
 * Над выбранным слотом (в UI-панели): товар, цена и количество «Хлеб $1.20 8 / 16».
 * Со скидкой — старая цена зачёркнута, рядом новая (docs/04 §5; цена в подписи полки — пользователь 2026-12-07).
 */
function drawSlotLabel(ctx, assets, game, slot, frame, screenWidth) {
  // Раскупленная полка помнит свой товар: «Хлеб $1 0 / 16» красным (пользователь 2026-12-07).
  const product = getProduct(slotProductId(slot));
  const count = `${slot.count} / ${game.slotCapacity}`;
  let text = `Пусто 0 / ${game.slotCapacity}`;
  let strike = null; // [начало, длина] зачёркнутой части в символах
  if (product) {
    const retail = game.market.retailPrice(product.id);
    const percent = game.discounts.percentFor(product.id);
    const old = formatMoney(retail);
    if (percent > 0) {
      text = `${product.name} ${old} ${formatMoney(discountedPrice(retail, percent))} ${count}`;
      strike = [product.name.length + 1, old.length];
    } else {
      text = `${product.name} ${old} ${count}`;
    }
  }
  // Над стеллажом, чтобы не перекрывать товар и подсказки над головой.
  const color = product && slot.count === 0 ? UI_WARNING_COLOR : undefined;
  const rect = drawUiLabel(ctx, assets.atlas, text, frame.x + frame.w / 2, frame.spriteTop - 1, screenWidth, color);
  if (strike) {
    // Текст в панели по центру (ui-container.drawUiPanel): x — как там, черта — по середине строки.
    const textX = rect.x + Math.round((rect.w - text.length * 8) / 2);
    const lineY = rect.y + Math.round((rect.h - 8) / 2) - 1 + 4;
    ctx.fillStyle = STRIKE_COLOR;
    ctx.fillRect(textX + strike[0] * 8 - 1, lineY, strike[1] * 8 + 1, 1);
  }
}

/** Высота строки и поля панели со списком товара стеллажа, px. ВРЕМЕННО. */
const LIST_LINE = 11;
const LIST_PAD = 7;
/** Верхние панели HUD (баланс, день, время) — список под них не заходит, px. ВРЕМЕННО. */
const HUD_TOP_RESERVED = 28;

/**
 * Над стеллажом (в ui-panel): по строке на полку с товаром — «Хлеб  $1  8 / 16», со скидкой старая
 * цена зачёркнута, рядом новая. Раскупленная полка — «Хлеб $1 0 / 16» красным: там стоял хлеб, его можно
 * пополнить (пользователь 2026-12-07). Полки без товара и ассортимента не показываются; если таких нет —
 * «Стеллаж пуст».
 */
function drawShelfList(ctx, assets, game, shelf, cam, ts, screenWidth) {
  const rows = [];
  for (const slot of shelf.slots) {
    const product = getProduct(slotProductId(slot));
    if (!product) continue;
    const retail = game.market.retailPrice(product.id);
    const percent = game.discounts.percentFor(product.id);
    rows.push({
      name: product.name,
      old: percent > 0 ? formatMoney(retail) : '',
      price: formatMoney(percent > 0 ? discountedPrice(retail, percent) : retail),
      count: `${slot.count} / ${game.slotCapacity}`,
      empty: slot.count === 0,
    });
  }
  // Столбцы выровнены: шрифт моноширинный (8 px на символ).
  const nameW = Math.max(0, ...rows.map((r) => r.name.length));
  const oldW = Math.max(0, ...rows.map((r) => r.old.length));
  const priceW = Math.max(0, ...rows.map((r) => r.price.length));
  const countW = Math.max(0, ...rows.map((r) => r.count.length));
  const lines = rows.map((r) => {
    const old = oldW ? `${r.old.padStart(oldW)} ` : '';
    return {
      text: `${r.name.padEnd(nameW)} ${old}${r.price.padStart(priceW)} ${r.count.padStart(countW)}`,
      strike: r.old ? [nameW + 1 + (oldW - r.old.length), r.old.length] : null,
      color: r.empty ? UI_WARNING_COLOR : UI_TEXT_COLOR,
    };
  });
  if (lines.length === 0) lines.push({ text: 'Стеллаж пуст', strike: null });

  const textW = Math.max(...lines.map((l) => l.text.length)) * 8;
  const w = textW + LIST_PAD * 2;
  const h = lines.length * LIST_LINE + LIST_PAD * 2 - 3;
  const type = EQUIPMENT_TYPES[shelf.type];
  const { h: spriteH } = spriteSize(type.sprite);
  const lift = type.mount === 'wall' ? WALL_MOUNT_LIFT : 0;
  const spriteTop = (shelf.row + 1) * ts - spriteH - lift - cam.y;
  const left = shelf.col * ts - cam.x;
  const right = left + type.cols * ts;
  let x = Math.max(2, Math.min(screenWidth - w - 2, Math.round((left + right) / 2 - w / 2)));
  let y = Math.round(spriteTop - 2 - h);
  if (y < HUD_TOP_RESERVED) {
    // Над стеллажом не хватает места (у верхней стены) — сбоку, справа или слева.
    y = Math.max(HUD_TOP_RESERVED, Math.round(spriteTop));
    x = right + 2 + w <= screenWidth - 2 ? right + 2 : Math.max(2, left - 2 - w);
  }
  drawUiBox(ctx, assets.atlas, x, y, w, h);
  lines.forEach((line, i) => {
    const ty = y + LIST_PAD + i * LIST_LINE - 1;
    drawPixelText(ctx, line.text, x + LIST_PAD, ty, line.color ?? UI_TEXT_COLOR, null);
    if (line.strike) {
      ctx.fillStyle = STRIKE_COLOR;
      ctx.fillRect(x + LIST_PAD + line.strike[0] * 8 - 1, ty + 4, line.strike[1] * 8 + 1, 1);
    }
  });
}

/** Всплывающие «+16» / «−1» над слотами. */
function drawPopups(ctx, game, scene, cam, ts) {
  for (const popup of game.popups) {
    if (popup.sceneId !== scene.id) continue;
    const object = scene.objects.find((o) => o.id === popup.objectId);
    const rect = object && slotScreenRect(object, popup.slot, cam, ts);
    if (!rect) continue;
    const rise = Math.round((1 - popup.remaining) * 8);
    const color = popup.text.startsWith('+') ? '#9be37a' : '#ffd83a';
    drawPixelText(ctx, popup.text, rect.x + rect.w / 2 - popup.text.length * 4, rect.y - 22 - rise, color);
  }
}

/** Настенный стеллаж поднят над линией пола, чтобы висел на стене (пользователь: 4 + 3 px). Все новые — на этой же высоте. */
const WALL_MOUNT_LIFT = 7;

function objectDrawable(object, ts, { alarmAlpha = 0, capacity, time = 0 } = {}) {
  const type = EQUIPMENT_TYPES[object.type];
  const { w, h } = spriteSize(type.sprite);
  const bottom = (object.row + 1) * ts;
  const lift = type.mount === 'wall' ? WALL_MOUNT_LIFT : 0;
  return {
    // База робота лежит на полу: и робот, и люди — поверх неё.
    sortY: type.kind === 'robot' ? object.row * ts : bottom,
    draw: (ctx, assets, cam) => {
      const dx = object.col * ts + (type.cols * ts - w) / 2 - cam.x;
      const dy = bottom - h - lift - cam.y;
      if (type.kind === 'robot') drawRobotBase(ctx, object, cam, ts);
      else drawSprite(ctx, assets, type.kind === 'oven' ? ovenSprite(object) : type.sprite, dx, dy);
      if (type.kind === 'oven') drawOvenState(ctx, assets, object, dx, dy, w, time);
      if (object.slots) drawShelfGoods(ctx, assets, object, type.sprite, dx, dy, capacity);
      if (object.cells) drawRackBoxes(ctx, assets, object, dx, dy);
      if (alarmAlpha > 0 && type.kind === 'gate') {
        ctx.save();
        ctx.globalAlpha = alarmAlpha;
        ctx.fillStyle = ALARM_COLOR;
        ctx.fillRect(Math.round(dx), Math.round(dy), w, h);
        ctx.restore();
      }
      if (isBroken(object) && type.kind !== 'robot') drawBrokenMark(ctx, assets, dx + w / 2, dy + h / 2);
    },
  };
}

/** База робота-пылесоса: коврик с зарядкой на полу (отдельной текстуры нет). */
function drawRobotBase(ctx, object, cam, ts) {
  const x = object.col * ts - cam.x;
  const y = object.row * ts - cam.y;
  ctx.fillStyle = '#4a4f63';
  ctx.fillRect(x + 4, y + 6, ts - 8, ts - 10);
  ctx.fillStyle = '#6a7088';
  ctx.fillRect(x + 6, y + 8, ts - 12, ts - 14);
  ctx.fillStyle = '#9be37a';
  ctx.fillRect(x + ts / 2 - 2, y + 4, 4, 2);
}

/** Сам робот: где едет, а без состояния (предпросмотр покупки) — на базе. */
function robotDrawable(object, ts, alpha) {
  const bot = object.bot ?? { x: (object.col + 0.5) * ts, y: (object.row + 1) * ts - 4 };
  // В комнате прошлого положения нет: робот медленный, рывков не видно.
  const x = bot.prevX === undefined ? bot.x : bot.prevX + (bot.x - bot.prevX) * alpha;
  const y = bot.prevY === undefined ? bot.y : bot.prevY + (bot.y - bot.prevY) * alpha;
  const { w, h } = spriteSize('robot-vacuum');
  return {
    sortY: y,
    draw: (ctx, assets, cam) => {
      const dx = Math.round(x - w / 2) - cam.x;
      const dy = Math.round(y - h + 4) - cam.y;
      drawSprite(ctx, assets, 'robot-vacuum', dx, dy);
      if (isBroken(object)) drawBrokenMark(ctx, assets, dx + w / 2, dy);
    },
  };
}

/** Значок поломки посередине оборудования. */
function drawBrokenMark(ctx, assets, centerX, centerY) {
  const rect = EXTRA_SPRITES['icon-warning'];
  const size = 24;
  const x = Math.round(centerX - size / 2);
  const y = Math.round(centerY - size / 2);
  drawUiBox(ctx, assets.atlas, x - 3, y - 3, size + 6, size + 6);
  drawSheetRect(ctx, assets.extra, rect, x + 3, y + 4, false, SPRITE_SCALE);
}

/** Над сломанным, если его можно починить. */
function drawRepairLabel(ctx, assets, object, cam, ts, screenWidth) {
  if (!object) return;
  const type = EQUIPMENT_TYPES[object.type];
  const top = (object.row + 1) * ts - spriteSize(type.sprite).h - cam.y;
  drawUiLabel(ctx, assets.atlas, 'Сломано. Держите, чтобы починить', (object.col + type.cols / 2) * ts - cam.x, top - 1, screenWidth, UI_WARNING_COLOR);
}

/** Вечером на улице темнеет, в зале светло. dusk — 0…1 (winter.js). */
const DUSK_ALPHA = 0.42;

function drawEvening(ctx, dusk, cam, width, height, ts, isOutdoor) {
  if (dusk <= 0) return;
  ctx.fillStyle = `rgba(18, 20, 58, ${(dusk * DUSK_ALPHA).toFixed(3)})`;
  for (let row = Math.floor(cam.y / ts); row * ts < cam.y + height; row += 1) {
    for (let col = Math.floor(cam.x / ts); col * ts < cam.x + width; col += 1) {
      if (isOutdoor(col, row)) ctx.fillRect(col * ts - cam.x, row * ts - cam.y, ts, ts);
    }
  }
}

function drawShelfGoods(ctx, assets, object, sprite, spriteX, spriteY, capacity) {
  const layout = SHELF_LAYOUTS[sprite];
  if (!layout) return;
  const columns = slotColumns(object.type);
  const slotW = ((layout.right - layout.left) * SPRITE_SCALE) / columns;
  object.slots.forEach((slot, i) => {
    const level = Math.floor(i / columns);
    const board = layout.boards[level];
    const rowStyle = layout.rows[level];
    if (board === undefined || !rowStyle || !getProduct(slot.productId)) return;
    const units = visibleUnits(slot.count, rowStyle.max, capacity);
    if (units === 0) return;
    const scale = rowStyle.halfScale && slot.count <= capacity / 2 ? rowStyle.halfScale : rowStyle.scale;
    const goods = goodsSpriteSize(slot.productId, scale);
    const regionX = spriteX + layout.left * SPRITE_SCALE + (i % columns) * slotW;
    const total = units * goods.w + (units - 1) * rowStyle.gap;
    const startX = Math.round(regionX + (slotW - total) / 2);
    const y = Math.round(spriteY + board * SPRITE_SCALE - rowStyle.lift - goods.h);
    for (let u = 0; u < units; u += 1) {
      drawGoodsSprite(ctx, assets, slot.productId, startX + u * (goods.w + rowStyle.gap), y, scale);
    }
  });
}

/** Покупатель: тень и персонаж, как у игрока. */
/** Сотрудник: идёт (с коробкой — иконка над головой, без счётчика) или сидит за кассой. */
function staffDrawable(member, seat, alpha, width) {
  if (seat) return { sortY: seat.sortY, draw: (ctx, assets, cam) => drawSeated(ctx, assets, member, seat, cam, width) };
  const cx = member.prevX + (member.x - member.prevX) * alpha;
  const cy = member.prevY + (member.y - member.prevY) * alpha;
  return {
    sortY: cy,
    draw: (ctx, assets, cam) => {
      drawPlayer(ctx, assets, member, cx, cy, cam);
      if (member.carrying) drawCarriedIcon(ctx, assets, member.carrying, Math.round(cx) - cam.x, Math.round(cy) - cam.y - HEAD_OFFSET, width, false);
    },
  };
}

/** Подпись сотрудника над головой; у несущего коробку — над иконкой коробки. */
function drawStaffLabel(ctx, assets, member, scene, alpha, cam, ts, width) {
  const seatedAt = member.seatedAt && scene.objects.find((o) => o.id === member.seatedAt);
  const seat = seatedAt ? cashierSeat(seatedAt, ts) : null;
  const x = seat ? seat.x : member.prevX + (member.x - member.prevX) * alpha;
  const y = seat ? seat.footY : member.prevY + (member.y - member.prevY) * alpha;
  const lift = member.carrying ? STAFF_CARRY_LIFT : 0;
  drawUiLabel(ctx, assets.atlas, staffLabel(member), Math.round(x) - cam.x, Math.round(y) - cam.y - HEAD_OFFSET - lift, width, STAFF_LABEL_COLOR);
}

/**
 * Другие игроки в этой сцене (этап 14а): фигурка в виде сотрудника (те же поля) и стул кассы, если он за ней.
 * @returns {{ figure: object, seat: object | null, nickname: string }[]}
 */
function otherPlayers(game, scene, ts, group = null) {
  const own = game.focusSession;
  const result = [];
  for (const session of game.sessionList ?? []) {
    const p = session.player;
    if (session === own || group?.includes(session) || p.sceneId !== scene.id) continue;
    const seatObject = session.cashier && scene.objects.find((o) => o.id === session.cashier.checkoutId);
    const figure = {
      x: p.x, y: p.y, prevX: p.prevX, prevY: p.prevY, skin: p.skin, direction: p.direction,
      walkDistance: p.walkDistance, isMoving: p.isMoving, carrying: session.carrying,
    };
    result.push({ id: session.id, figure, seat: seatObject ? cashierSeat(seatObject, ts) : null, nickname: session.nickname, offline: session.offline });
  }
  return result;
}

/**
 * Никнейм над другим игроком; у несущего предмет — над иконкой. Цвет ВРЕМЕННО.
 * @returns {{ x: number, y: number } | null} середина и верх надписи — для облачка чата
 */
function drawPlayerName(ctx, assets, { figure, seat, nickname, offline }, alpha, cam, width) {
  if (!nickname) return null;
  const x = Math.round(seat ? seat.x : figure.prevX + (figure.x - figure.prevX) * alpha) - cam.x;
  const y = Math.round(seat ? seat.footY : figure.prevY + (figure.y - figure.prevY) * alpha) - cam.y - HEAD_OFFSET - (figure.carrying && !seat ? STAFF_CARRY_LIFT : 0);
  if (!offline) {
    const label = drawUiLabel(ctx, assets.atlas, nickname, x, y, width, PLAYER_NAME_COLOR);
    return { x, y: label.y };
  }
  // Под никнеймом — «нет связи» (этап 14б).
  const below = drawUiLabel(ctx, assets.atlas, OFFLINE_LABEL, x, y, width, OFFLINE_LABEL_COLOR);
  const label = drawUiLabel(ctx, assets.atlas, nickname, x, below.y - 1, width, PLAYER_NAME_COLOR);
  return { x, y: label.y };
}

/** Облачко чата: символов в строке и строк. ВРЕМЕННО. */
const BUBBLE_LINE = 22;
const BUBBLE_LINES = 3;

/**
 * Текст облачка по строкам: перенос по словам, длинное слово режется; больше 3 строк — многоточие.
 * @returns {string[]}
 */
export function wrapBubble(text, perLine = BUBBLE_LINE, maxLines = BUBBLE_LINES) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = [...word];
    while (rest.length > 0) {
      const room = perLine - [...line].length - (line ? 1 : 0);
      if (rest.length <= room) {
        line = line ? `${line} ${rest.join('')}` : rest.join('');
        rest = [];
      } else if (line) {
        lines.push(line);
        line = '';
      } else {
        lines.push(rest.slice(0, perLine).join(''));
        rest = rest.slice(perLine);
      }
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = [...kept[maxLines - 1]];
  kept[maxLines - 1] = `${last.slice(0, perLine - 1).join('')}…`;
  return kept;
}

/** Облачко чата над игроком (docs/09 §12): середина — centerX, низ — bottomY. ВРЕМЕННО: вид. */
function drawChatBubble(ctx, assets, text, centerX, bottomY, width) {
  const lines = wrapBubble(text);
  const w = Math.max(...lines.map((l) => [...l].length)) * 8 + 12;
  const h = lines.length * 10 + 8;
  const x = Math.max(2, Math.min(width - w - 2, Math.round(centerX - w / 2)));
  const y = Math.max(2, Math.round(bottomY - h));
  drawUiBox(ctx, assets.atlas, x, y, w, h);
  lines.forEach((line, i) => drawPixelText(ctx, line, x + 6, y + 4 + i * 10, UI_TEXT_COLOR, null));
}

/** Обернуть рисование: полупрозрачно. */
function withAlpha(draw, value) {
  return (ctx, ...args) => {
    const previous = ctx.globalAlpha;
    ctx.globalAlpha = previous * value;
    try {
      draw(ctx, ...args);
    } finally {
      ctx.globalAlpha = previous;
    }
  };
}

const PLAYER_NAME_COLOR = '#2f855a';
/** Игрок без связи: прозрачность и подпись. ВРЕМЕННО: значения прозрачности и цвета. */
const OFFLINE_ALPHA = 0.5;
const OFFLINE_LABEL = 'нет связи';
const OFFLINE_LABEL_COLOR = '#8a8f98';

/** Цвет подписи сотрудника и подъём над иконкой коробки. ВРЕМЕННО. */
const STAFF_LABEL_COLOR = '#2b6cb0';
const STAFF_CARRY_LIFT = 24;

/** Стрелка обучения: качается над целью, а если цель за краем экрана — у края, остриём к ней. */
const ARROW = ['..###..', '..###..', '..###..', '#######', '.#####.', '..###..', '...#...'];
const ARROW_PX = 3;
const ARROW_EDGE = { x: 40, top: 70, bottom: 96 };

function drawGuideArrow(ctx, point, cam, width, height, time) {
  if (!point) return;
  const [tx, ty] = [point.x - cam.x, point.y - cam.y];
  const x = Math.max(ARROW_EDGE.x, Math.min(width - ARROW_EDGE.x, tx));
  const y = Math.max(ARROW_EDGE.top, Math.min(height - ARROW_EDGE.bottom, ty));
  // Четверть оборота за шаг: рисунок остаётся пиксельным.
  let turns = 0;
  if (Math.abs(tx - x) > Math.abs(ty - y)) turns = tx > x ? 3 : 1;
  else if (ty < y) turns = 2;
  const swing = Math.round(Math.abs(Math.sin(time * 4)) * 8);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate((turns * Math.PI) / 2);
  for (const [color, grow] of [['#5b3a1e', 2], ['#ffd34d', 0]]) {
    ctx.fillStyle = color;
    ARROW.forEach((line, row) => [...line].forEach((dot, col) => {
      if (dot === '#') ctx.fillRect(col * ARROW_PX - 10 - grow, (row - ARROW.length) * ARROW_PX - swing - grow, ARROW_PX + grow * 2, ARROW_PX + grow * 2);
    }));
  }
  ctx.restore();
}

/** Имя постоянного покупателя. */
const REGULAR_NAME_COLOR = '#a0522d';

/** Над покупателем: имя постоянного, что он говорит, чего ждёт в кафе. */
function drawCustomerLabels(ctx, assets, game, customer, alpha, cam, width, time) {
  const x = Math.round(customer.prevX + (customer.x - customer.prevX) * alpha) - cam.x;
  const y = Math.round(customer.prevY + (customer.y - customer.prevY) * alpha) - cam.y;
  const text = customerText(game, customer, time);
  let top = y - HEAD_OFFSET;
  if (customer.regular) top = drawUiLabel(ctx, assets.atlas, getRegular(customer.regular).name, x, top, width, REGULAR_NAME_COLOR).y - 1;
  if (text) drawChatBubble(ctx, assets, text, x, top, width);
  else if (customer.state === 'waiting') drawGuestWish(ctx, assets, customer, x, y);
}

/** Что сделает E: у печи — забрать выпечку, над гостем — подать кофе, под спорящими — помирить. */
function drawHintLabel(ctx, assets, scene, hint, cam, width) {
  if (!hint) return;
  const x = hint.rect.x + hint.rect.w / 2 - cam.x;
  const y = hint.rect.y - cam.y;
  const oven = scene.objects.find((o) => o.id === hint.id && o.ready);
  if (oven) drawUiLabel(ctx, assets.atlas, `Забрать: ${getProduct(oven.ready.productId).name}`, x, y - 24, width);
  if (hint.guest) drawUiLabel(ctx, assets.atlas, 'Подать кофе', x, y - 50, width);
  if (hint.quarrel) drawUiLabel(ctx, assets.atlas, 'Помирить', x, y + hint.rect.h + 26, width);
}

function customerDrawable(customer, alpha) {
  const cx = customer.prevX + (customer.x - customer.prevX) * alpha;
  const cy = customer.prevY + (customer.y - customer.prevY) * alpha;
  return {
    sortY: cy,
    draw: (ctx, assets, cam) => drawPlayer(ctx, assets, customer, cx, cy, cam),
  };
}

/**
 * Геометрия кассы в пикселях текстуры (измерено по атласу): длинная лента слева, короткая справа;
 * belt — линия, на которой стоят товары и пакет.
 */
const CHECKOUT_LAYOUT = {
  longBelt: [3, 30],
  shortBelt: [50, 62],
  belt: 22,
  // Стул кассира: столбцы 34–45 (центр 40), спинка — ряды 0–10. Перед стулом монитор (ряды 11–20),
  // кассир сидит за ним: видно только то, что выше монитора (пользователь 2026-12-07).
  seat: { x: 40, feet: 25, monitorTop: 11 },
};

/** Где рисовать сидящего кассира (мировые px): центр стула, линия ног, верх монитора (ниже — не видно). */
function cashierSeat(object, ts) {
  const type = EQUIPMENT_TYPES[object.type];
  const { w, h } = spriteSize(type.sprite);
  const bottom = (object.row + 1) * ts;
  const left = object.col * ts + (type.cols * ts - w) / 2;
  const top = bottom - h;
  const { x, feet, monitorTop } = CHECKOUT_LAYOUT.seat;
  return {
    x: left + x * SPRITE_SCALE,
    footY: top + feet * SPRITE_SCALE,
    clipY: top + monitorTop * SPRITE_SCALE,
    sortY: bottom + 0.25, // после кассы, до товаров на ленте
  };
}

/** Сидящий кассир: кадр стойки (отдельной текстуры сидения нет), ниже верха монитора обрезан, без тени. */
function drawSeated(ctx, assets, player, seat, cam, width) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, Math.round(seat.clipY) - cam.y);
  ctx.clip();
  drawCharacter(ctx, assets, player.skin, 'down', walkFrame(0, false), Math.round(seat.x) - cam.x, Math.round(seat.footY) - cam.y);
  ctx.restore();
}
/** Масштаб товаров на ленте. ВРЕМЕННО (размер пакета и товаров на кассе не задан). */
const BELT_GOODS_SCALE = 0.75;

/**
 * Обслуживание на кассе (пользователь 2026-12-07): товары покупателя лежат на длинной ленте и при
 * сканировании исчезают; пакет появляется на короткой ленте, когда покупатель выложил первый товар; после оплаты исчезает.
 */
function checkoutGoodsDrawable(object, customer, ts) {
  const type = EQUIPMENT_TYPES[object.type];
  const bottom = (object.row + 1) * ts;
  return {
    sortY: bottom + 0.5,
    draw: (ctx, assets, cam) => {
      if (!customer) return;
      const { w, h } = spriteSize(type.sprite);
      const dx = object.col * ts + (type.cols * ts - w) / 2 - cam.x;
      const dy = bottom - h - cam.y;
      const beltY = dy + CHECKOUT_LAYOUT.belt * SPRITE_SCALE;
      const items = customer.basket.slice(customer.scanned);
      if (items.length > 0) {
        const [from, to] = CHECKOUT_LAYOUT.longBelt.map((v) => dx + v * SPRITE_SCALE);
        const widths = items.map((it) => goodsSpriteSize(it.productId, BELT_GOODS_SCALE).w);
        const step = Math.min(Math.max(...widths) + 1, (to - from - widths[widths.length - 1]) / Math.max(1, items.length - 1));
        items.forEach((it, i) => {
          const size = goodsSpriteSize(it.productId, BELT_GOODS_SCALE);
          drawGoodsSprite(ctx, assets, it.productId, Math.round(from + i * step), Math.round(beltY - size.h), BELT_GOODS_SCALE);
        });
      }
      // Пакет — на короткой ленте, как только покупатель выложил товар (пользователь 2026-12-07).
      if (customer.basket.length > 0) {
        const bag = spriteSize('bag');
        const [from, to] = CHECKOUT_LAYOUT.shortBelt.map((v) => dx + v * SPRITE_SCALE);
        drawSprite(ctx, assets, 'bag', Math.round((from + to - bag.w) / 2), Math.round(beltY - bag.h));
      }
    },
  };
}

const NO_CUSTOMER = 'Нет покупателя';
/** Игрок только что нажал «сканировать», а покупателя нет. */
const refusedAtCheckout = (game) => Boolean(game.cashier) && !game.customers.serviceAt(game.cashier.checkoutId) && game.interaction.message?.text === NO_CUSTOMER;

/** За кассой: над головой E — сканировать (если есть покупатель) и Q — выйти; сколько отсканировано. */
function drawCashierHints(ctx, assets, game, footX, footY, ui, width) {
  const headY = footY - HEAD_OFFSET;
  const customer = game.customers.serviceAt(game.cashier.checkoutId);
  const keys = customer ? [ui.interactLabel ?? 'E', ui.dropLabel ?? 'Q'] : [ui.dropLabel ?? 'Q'];
  keys.forEach((label, i) => drawUiKey(ctx, assets.atlas, label, footX - ((keys.length - 1) * 20) / 2 + i * 20, headY));
  const text = customer ? `Товар ${customer.scanned + 1}/${customer.basket.length}` : NO_CUSTOMER;
  drawUiLabel(ctx, assets.atlas, text, footX, headY - 20, width, refusedAtCheckout(game) ? MESSAGE_COLOR : undefined);
}

function drawPlayer(ctx, assets, player, px, py, cam) {
  const footX = Math.round(px) - cam.x;
  const footY = Math.round(py) - cam.y;
  if (shadowsOn) {
    const shadow = spriteSize('shadow');
    drawSprite(ctx, assets, 'shadow', footX - shadow.w / 2, footY - SHADOW_OFFSET_Y);
  }
  drawCharacter(
    ctx,
    assets,
    player.skin,
    player.direction,
    walkFrame(player.walkDistance, player.isMoving),
    footX,
    footY,
  );
}
