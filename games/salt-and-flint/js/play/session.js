// Что игрок сейчас делает: кого выбрал, что ставит, какой приказ ждёт подтверждения. Переводит намерения в команды матча.
import { BUILDINGS } from '../data/rules.js';
import { gateAxis, lineCells } from '../sim/placement.js';
import { lacks } from '../sim/economy.js';
import { pickBuilding, pickUnit, squadsInBox } from '../view/pick.js';

const ME = 0;

/**
 * @param {object} match - Матч из createMatch.
 * @param {object} camera - Камера.
 * @param {{ sprites: object, relief: object, eyes: object }} seen - Рисунки, рельеф и глаза игрока: выбрать можно только то, что видно.
 * @param {(event: string, payload: object) => void} emit - События интерфейса: ui:refused { why }, ui:ordered { x, y, kind }, ui:selected {}, ui:placed { kind }.
 */
export function createSession(match, camera, { sprites, relief, eyes }, emit) {
  const me = {
    squads: new Set(), building: 0, focus: 0,
    plan: null,        // { kind, from, x, y, cells: [{ x, y, why }], why, hand }: hand — ворота повернули рукой, сами они больше не крутятся
    wish: null,        // приказ пальцем, который ждёт подтверждения: { x, y, kind, order }
    box: null,
  };
  const send = (order) => { const r = match.command(ME, order); if (!r.ok || r.why) emit('ui:refused', { why: r.why }); return r; };
  const ids = () => [...me.squads];

  Object.assign(me, {
    clear() { me.squads.clear(); me.building = 0; me.focus = 0; me.wish = null; },
    /** Esc, B, правая кнопка: отменить самое последнее. Возвращает false, если отменять нечего. */
    cancel() { if (me.plan) { me.plan = null; return true; } if (me.wish) { me.wish = null; return true; } if (me.squads.size || me.building) { me.clear(); return true; } return false; },
    /** Погибшее и разрушенное из выбора убирается само. */
    refresh() {
      for (const id of me.squads) if (!match.squad(id) || !match.members(id).length) me.squads.delete(id);
      if (me.building && !match.building(me.building)) me.building = 0; if (me.focus && !match.members(me.focus).length) me.focus = 0; if (!me.squads.size) me.wish = null;
      if (me.plan) me.aim(me.plan.x, me.plan.y);
    },
    selectSquads(list, add = false) { if (!add) me.clear(); me.building = 0; me.wish = null; me.plan = null; for (const id of list) me.squads.add(id); if (list.length) emit('ui:selected', {}); },
    selectArmy() { me.selectSquads(match.state.squads.filter((q) => q.side === ME && match.members(q.id).length).map((q) => q.id)); },
    /** Следующий или предыдущий свой отряд, камера переезжает к нему. */
    cycle(step) {
      const all = match.state.squads.filter((q) => q.side === ME && match.members(q.id).length).map((q) => q.id); if (!all.length) return;
      const at = all.indexOf(ids()[0]), id = all[at < 0 ? 0 : (at + step + all.length) % all.length], men = match.members(id); me.selectSquads([id]); camera.lookAt(men.reduce((a, u) => a + u.x, 0) / men.length, men.reduce((a, u) => a + u.y, 0) / men.length);
    },
    /** Что лежит под точкой экрана. */
    under(sx, sy, touch) { const [px, py] = camera.pixel(sx, sy), unit = pickUnit(match.state.units.filter(eyes.shows), relief, px, py, touch ? 34 : 22); return { unit, building: unit ? null : pickBuilding(eyes.buildings, sprites.mask, relief, px, py) }; },
    /** Щелчок левой кнопкой: выбрать своё, на чужое только посмотреть. */
    select(sx, sy, { add = false, touch = false } = {}) {
      const { unit, building } = me.under(sx, sy, touch);
      if (unit?.squad && unit.side === ME) { if (add && me.squads.has(unit.squad)) me.squads.delete(unit.squad); else me.selectSquads([unit.squad], add); return true; }
      if (building?.side === ME) { me.clear(); me.building = building.id; emit('ui:selected', {}); return true; }
      if (!add) me.clear(); return false;
    },
    selectBox(add) { const [x0, y0, x1, y1] = me.box, list = squadsInBox(match.state.units, ME, relief, [...camera.pixel(x0, y0), ...camera.pixel(x1, y1)]); me.box = null; if (list.length || !add) me.selectSquads(list, add); },
    /** Приказ выбранным отрядам в точку экрана: на врага — атака, на землю — идти. */
    orderAt(sx, sy, touch = false) {
      const { unit, building } = me.under(sx, sy, touch), foe = unit && match.foe(ME, unit.side) ? unit : building && match.foe(ME, building.side) ? building : null, [x, y] = camera.world(sx, sy);
      return foe ? { kind: 'attack', x: foe === building ? foe.x + BUILDINGS[foe.kind].size / 2 : foe.x, y: foe === building ? foe.y + BUILDINGS[foe.kind].size / 2 : foe.y, order: { t: 'attack', ...(foe === building ? { building: foe.id } : { unit: foe.id }) }, squad: unit?.squad ?? 0 } : { kind: 'move', x, y, order: { t: 'move', x, y }, squad: 0 };
    },
    give(wish) { if (!me.squads.size) return; const r = send({ ...wish.order, squads: ids() }); me.wish = null; if (r.ok) { me.focus = wish.squad; emit('ui:ordered', { x: r.x ?? wish.x, y: r.y ?? wish.y, kind: wish.kind }); } },
    /**
     * Касание. Своё выбирается сразу. Приказ сначала показывается меткой, второе касание рядом с ней или кнопка его подтверждает.
     */
    tap(sx, sy) {
      if (me.plan) { me.aimAt(sx, sy); return; }
      if (!me.squads.size) { me.select(sx, sy, { touch: true }); return; }
      const { unit, building } = me.under(sx, sy, true); if ((unit?.side === ME && unit.squad && !me.squads.has(unit.squad)) || (!unit && building?.side === ME)) { me.select(sx, sy, { touch: true }); return; }
      const next = me.orderAt(sx, sy, true), old = me.wish; if (old && (old.x - next.x) ** 2 + (old.y - next.y) ** 2 < 4) me.give(old); else me.wish = next;
    },
    stop() { if (me.squads.size) send({ t: 'stop', squads: ids() }); me.wish = null; me.focus = 0; },
    form(form) { if (me.squads.size) send({ t: 'form', squads: ids(), form }); },
    hire: (kind) => send({ t: 'hire', building: me.building, kind }).ok,
    unhire: () => send({ t: 'unhire', building: me.building }),
    raze() { if (send({ t: 'raze', building: me.building }).ok) me.building = 0; },

    // ---------------------------------------------------------------- стройка
    startPlan(kind, sx, sy) { me.clear(); me.plan = { kind, from: null, x: 0, y: 0, cells: [], why: null, hand: false }; me.aimAt(sx, sy); },
    /** Ворота рядом со своей стеной встают проёмом поперёк неё. Повёрнутые рукой остаются как есть. */
    face(x, y) {
      const { plan } = me, rule = BUILDINGS[plan.kind]; if (!rule.gate || plan.hand) return;
      const walls = match.state.buildings.filter((b) => !match.foe(ME, b.side) && ((BUILDINGS[b.kind].line && !BUILDINGS[b.kind].flat) || BUILDINGS[b.kind].over)), isWall = (i, j) => walls.some((b) => { const { size } = BUILDINGS[b.kind]; return i >= b.x && j >= b.y && i < b.x + size && j < b.y + size; });
      const axis = gateAxis(isWall, x, y); if (axis && axis !== rule.gate) plan.kind = rule.turn;
    },
    /** Повернуть здание, если у него есть второй рисунок: ворота. */
    turn() { const { plan } = me, next = plan && BUILDINGS[plan.kind].turn; if (!next) return false; plan.kind = next; plan.hand = true; me.aim(plan.x, plan.y); return true; },
    /** Здание держится серединой под курсором. */
    aimAt(sx, sy) { const [x, y] = camera.world(sx, sy), half = BUILDINGS[me.plan.kind].size / 2; me.aim(Math.round(x - half), Math.round(y - half)); },
    aim(x, y) {
      me.face(x, y); const { plan } = me, rule = BUILDINGS[plan.kind], { stock } = match.state.sides[ME], line = rule.line && plan.from ? lineCells(plan.from, [x, y]) : [[x, y]]; let paid = 0; plan.x = x; plan.y = y; plan.why = null;
      plan.cells = line.map(([i, j]) => { const why = match.place(plan.kind, i, j, ME) ?? lacks(stock, rule.cost, paid + 1); if (!why) paid++; else plan.why ??= why; return { x: i, y: j, why }; });
    },
    /** Начать линию стены или дороги отсюда. */
    startLine() { if (me.plan && BUILDINGS[me.plan.kind].line && !me.plan.from) { me.plan.from = [me.plan.x, me.plan.y]; me.aim(me.plan.x, me.plan.y); return true; } return false; },
    /** Поставить. keep — остаться в стройке, чтобы поставить ещё. */
    commit(keep = false) {
      const { plan } = me; if (!plan) return false;
      const good = plan.cells.filter((o) => !o.why); if (!good.length) { emit('ui:refused', { why: plan.why }); if (plan.from) plan.from = null; return false; }
      const r = send({ t: 'build', kind: plan.kind, cells: good.map((o) => [o.x, o.y]) }); if (!r.ok) return false;
      emit('ui:placed', { kind: plan.kind }); if (keep) { plan.from = null; me.aim(plan.x, plan.y); } else me.plan = null; return true;
    },
  });
  return me;
}
