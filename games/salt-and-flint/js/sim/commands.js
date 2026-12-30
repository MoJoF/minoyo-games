// Команды: всё, что может захотеть сторона, будь то человек или командир. Каждая проверяется так, будто пришла от чужого.
import { BUILDINGS, DUTY, FORMS, LOT, RATIONS, RULES, TAXES, UNITS } from '../data/rules.js';
import { changeStock, deal, lacks } from './economy.js';
import { squadOffsets } from './formation.js';
import { footprint, nearestOpen, stamp } from './grid.js';
import { checkPlace } from './placement.js';
import { arrange } from './soldiers.js';
import { wasSeen } from './vision.js';
import { newBuilding } from './world.js';

const OK = { ok: true }, no = (why) => ({ ok: false, why });
const PATHS = ['move', 'assault', 'patrol'];

/** @param {object} w - Мир из createWorld. */
export function createCommands(w) {
  const { s, grid } = w, { n } = grid;
  const point = (x, y) => Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < n && y < n;
  const own = (side, ids) => (Array.isArray(ids) ? [...new Set(ids)] : []).map((id) => w.squad(id)).filter((q) => q && q.side === side && w.members(q.id).length);
  const mine = (side, id) => { const b = w.building(id); return b && b.side === side ? b : null; };
  const wake = (q) => { for (const u of w.members(q.id)) { u.target = null; u.settled = false; } };
  const pay = (side, cost, times) => { s.sides[side].stock = changeStock(s.sides[side].stock, cost, times); };
  const place = (kind, x, y, side) => { const { memory } = w.view(side); return checkPlace(w.view(side).grid, s.buildings, kind, x, y, (o) => w.foe(side, o), (c) => wasSeen(memory, c)); };

  /** Общее для приказов идти, идти с боем и патрулировать: отряды встают в ряд у точки. */
  function march(side, t, { squads: ids, x, y }) {
    const list = own(side, ids); if (!list.length) return no('nobody'); if (!point(x, y)) return no('outside');
    const v = w.view(side), g = v.grid, men = list.flatMap((q) => w.members(q.id)), [cx, cy] = w.middle(men), labels = v.areas();
    const from = nearestOpen(g, men[0].x, men[0].y), c = nearestOpen(g, x, y, labels, labels[from]); if (c < 0) return no('noWay');
    const same = c === Math.floor(y) * n + Math.floor(x), tx = same ? x : (c % n) + 0.5, ty = same ? y : Math.floor(c / n) + 0.5;
    const d = Math.sqrt((tx - cx) ** 2 + (ty - cy) ** 2), dx = d > 1 ? (tx - cx) / d : list[0].dx, dy = d > 1 ? (ty - cy) / d : list[0].dy;
    squadOffsets(list.map((q) => w.members(q.id).length), list[0].form).forEach((off, i) => {
      const q = list[i], sx = tx - dy * off, sy = ty + dx * off, spot = nearestOpen(g, sx, sy, labels, labels[c]), exact = spot === Math.floor(sy) * n + Math.floor(sx), [ax, ay] = w.middle(w.members(q.id));
      const gx = exact ? sx : (spot % n) + 0.5, gy = exact ? sy : Math.floor(spot / n) + 0.5; Object.assign(q, { dx, dy, order: { t, x: gx, y: gy, ...(t === 'patrol' ? { ax, ay, bx: gx, by: gy, leg: 1 } : {}) } }); arrange(w, q); wake(q);
    });
    return same || (tx - x) ** 2 + (ty - y) ** 2 < 4 ? { ok: true, x: tx, y: ty } : { ok: true, x: tx, y: ty, why: 'noWay' };
  }

  const commands = {
    ...Object.fromEntries(PATHS.map((t) => [t, (side, order) => march(side, t, order)])),
    /** { squads, unit } или { squads, building } — атаковать. Чужой боец означает весь его отряд. Невидимого атаковать нельзя. */
    attack(side, { squads: ids, unit, building }) {
      const list = own(side, ids), t = unit ? w.unit(unit) : w.building(building); if (!list.length) return no('nobody'); if (!t || !w.foe(side, t.side)) return no('noTarget');
      if (unit ? !w.view(side).now[w.cellOf(t)] : !w.knows(side, t)) return no('noTarget');
      for (const q of list) { q.order = { t: 'attack', x: t.x, y: t.y, ...(building ? { building } : t.squad ? { squad: t.squad } : { unit }) }; wake(q); }
      return OK;
    },
    /** { squads, building } или { squads, squad } — охранять своё здание или отряд и возвращаться к нему после схватки. */
    guard(side, { squads: ids, building, squad }) {
      const list = own(side, ids).filter((q) => q.id !== squad), b = building ? w.building(building) : null, men = squad ? w.members(squad) : []; if (!list.length) return no('nobody');
      if (building ? !b || w.foe(side, b.side) : !men.length || w.foe(side, men[0].side)) return no('noTarget');
      const [x, y] = b ? [b.x + BUILDINGS[b.kind].size / 2, b.y + BUILDINGS[b.kind].size + 1.6] : w.middle(men); for (const q of list) { q.order = { t: 'guard', x, y, ...(b ? { building } : { squad }) }; arrange(w, q); wake(q); } return OK;
    },
    /** { squads } — встать где стоят и держать место. */
    stop(side, { squads: ids }) { const list = own(side, ids); if (!list.length) return no('nobody'); for (const q of list) { const [x, y] = w.middle(w.members(q.id)); q.order = { t: 'hold', x, y }; arrange(w, q); wake(q); } return OK; },
    /** { squads } — отступить к штабу, ни на кого не отвлекаясь. */
    retreat(side, { squads: ids }) { const keep = w.keep(side); return keep ? march(side, 'move', { squads: ids, x: keep.x + 2, y: keep.y + BUILDINGS.keep.size + 2.5 }) : no('noTarget'); },
    /** { squads, form } — перестроиться. */
    form(side, { squads: ids, form }) { const list = own(side, ids); if (!list.length || !FORMS.includes(form)) return no('nobody'); for (const q of list) { q.form = form; if (q.order.t !== 'attack') { arrange(w, q); for (const u of w.members(q.id)) u.settled = false; } } return OK; },
    /** { kind, cells: [[x, y], …] } — заложить здание или линию. Ставит столько, на сколько хватает запасов. */
    build(side, { kind, cells }) {
      const rule = Object.hasOwn(BUILDINGS, kind) ? BUILDINGS[kind] : null; if (!rule || rule.core || !Array.isArray(cells) || !cells.length || cells.length > (rule.line ? 64 : 1)) return no('outside');
      let placed = 0, why = null;
      for (const cell of cells) {
        const [x, y] = Array.isArray(cell) ? cell : []; if (!Number.isInteger(x) || !Number.isInteger(y)) return no('outside');
        const bad = place(kind, x, y, side); if (bad) { why = bad; continue; } const short = lacks(s.sides[side].stock, rule.cost); if (short) { why = short; break; }
        if (rule.over) for (const id of new Set(footprint(x, y, rule.size, n).map((c) => grid.at[c]).filter(Boolean))) { const old = w.building(id); w.destroy(old, true); s.buildings = s.buildings.filter((o) => o !== old); }
        pay(side, rule.cost, -1); const b = newBuilding(s.nextId++, kind, side, x, y, false); s.buildings.push(b); stamp(grid, b, true); placed++; w.emit('building:placed', { id: b.id, kind, side, x, y });
      }
      w.index(); return placed ? { ok: true, placed, why } : no(why);
    },
    /** { building } — разобрать своё здание. Недостроенное возвращает всю цену, готовое половину. */
    raze(side, { building }) {
      const b = mine(side, building); if (!b || BUILDINGS[b.kind].core) return no('noTarget');
      pay(side, Object.fromEntries(Object.entries(BUILDINGS[b.kind].cost).map(([k, v]) => [k, b.done ? Math.floor(v / 2) : v])), 1);
      while (commands.unhire(side, { building }).ok);                                    // деньги за всех, кто не успел стать бойцом
      w.destroy(b, true); s.buildings = s.buildings.filter((o) => o !== b); w.index(); return OK;
    },
    /** { building } — починить. Платят долю цены за потерянное здоровье. */
    mend(side, { building }) {
      const b = mine(side, building), rule = b && BUILDINGS[b.kind]; if (!b || !b.done || b.mend || b.hp >= rule.hp) return no('noTarget');
      const cost = Object.fromEntries(Object.entries(b.kind === 'keep' ? { stone: 60 } : rule.cost).map(([k, v]) => [k, Math.ceil(v * RULES.mendShare * (1 - b.hp / rule.hp))])), short = lacks(s.sides[side].stock, cost); if (short) return no(short);
      pay(side, cost, -1); b.mend = true; return OK;
    },
    /** { building, duty } — работать в первую очередь, как обычно или закрыться. */
    duty(side, { building, duty }) { const b = mine(side, building); if (!b || !BUILDINGS[b.kind].job || !Object.values(DUTY).includes(duty)) return no('noTarget'); b.duty = duty; return OK; },
    /** { level } — налог, номер ступени TAXES. */
    tax(side, { level }) { if (!Object.hasOwn(TAXES, level) || !Number.isInteger(level)) return no('unknown'); s.sides[side].tax = level; return OK; },
    /** { level } — паёк, номер ступени RATIONS. */
    ration(side, { level }) { if (!Object.hasOwn(RATIONS, level) || !Number.isInteger(level)) return no('unknown'); s.sides[side].ration = level; return OK; },
    /** { what, way, lots } — купить или продать на рынке столько партий. */
    trade(side, { what, way, lots = 1 }) {
      if (!s.buildings.some((b) => b.side === side && b.done && BUILDINGS[b.kind].trade)) return no('noMarket'); if (!['buy', 'sell'].includes(way) || !Number.isInteger(lots) || lots < 1 || lots > 20) return no('unknown');
      let done = 0, why = null; for (; done < lots; done++) { const r = deal(s.sides[side].stock, what, way, w.caps(side)); if (r.why) { why = r.why; break; } s.sides[side].stock = r.stock; } return done ? { ok: true, amount: done * LOT } : no(why);
    },
    /** { building, kind } — нанять отряд: деньги сразу, жители приходят по одному. */
    hire(side, { building, kind }) {
      const b = mine(side, building), rule = Object.hasOwn(UNITS, kind) ? UNITS[kind] : null; if (!b || !b.done || !rule || !BUILDINGS[b.kind].hires?.includes(kind)) return no('noTarget');
      const why = canHire(side, b, kind, rule.squad); if (why) return no(why);
      pay(side, rule.cost, -rule.squad); const { size } = BUILDINGS[b.kind], c = nearestOpen(w.view(side).grid, b.x + size / 2, b.y + size + 2), squad = w.newSquad(side, kind, [(c % n) + 0.5, Math.floor(c / n) + 0.5]); b.queue.push({ kind, squad: squad.id, left: rule.squad }); return OK;
    },
    /** { squads } — пополнить отряды из ближайшей казармы. */
    refill(side, { squads: ids }) {
      let done = 0, why = 'whole';
      for (const q of own(side, ids)) {
        const rule = UNITS[q.kind], coming = s.units.filter((u) => u.enlist?.squad === q.id).length + s.buildings.reduce((a, b) => a + b.queue.reduce((k, o) => k + (o.squad === q.id ? o.left : 0), 0), 0), miss = rule.squad - w.members(q.id).length - coming; if (miss <= 0) continue;
        const [x, y] = w.middle(w.members(q.id)), b = s.buildings.filter((o) => o.side === side && o.done && BUILDINGS[o.kind].hires?.includes(q.kind)).sort((a, c) => (a.x - x) ** 2 + (a.y - y) ** 2 - (c.x - x) ** 2 - (c.y - y) ** 2)[0]; if (!b) { why = 'noBarracks'; continue; }
        const bad = canHire(side, b, q.kind, miss); if (bad) { why = bad; continue; } pay(side, rule.cost, -miss); b.queue.push({ kind: q.kind, squad: q.id, left: miss }); done++;
      }
      return done ? OK : no(own(side, ids).length ? why : 'nobody');
    },
    /** { building } — отменить последний набор. Кто не успел выучиться, остаётся жителем, деньги за него возвращаются. */
    unhire(side, { building }) {
      const b = mine(side, building); if (!b) return no('noTarget');
      const coming = s.units.filter((u) => u.enlist?.at === b.id), id = b.queue.at(-1)?.squad ?? Math.max(0, ...coming.map((u) => u.enlist.squad)); if (!id) return no('noTarget');
      const order = b.queue.find((o) => o.squad === id), people = coming.filter((u) => u.enlist.squad === id), kind = order?.kind ?? people[0].enlist.kind;
      b.queue = b.queue.filter((o) => o !== order); for (const u of people) { u.enlist = null; u.wait = 0; }
      pay(side, UNITS[kind].cost, (order?.left ?? 0) + people.length); return OK;
    },
  };

  /** Есть ли у стороны этот герой: живой, на обучении или в очереди. */
  const heroOf = (side, kind) => s.units.some((u) => u.side === side && (u.kind === kind || u.enlist?.kind === kind)) || s.buildings.some((b) => b.side === side && b.queue.some((o) => o.kind === kind));

  /** Почему нельзя нанять столько людей; null — можно. */
  function canHire(side, b, kind, count) {
    if (b.queue.length >= RULES.queueLimit) return 'queue'; if (UNITS[kind].hero && heroOf(side, kind)) return 'hero'; const waiting = s.buildings.filter((o) => o.side === side).reduce((sum, o) => sum + o.queue.reduce((a, q) => a + q.left, 0), 0);
    if (s.units.filter((u) => u.side === side && (u.kind !== 'villager' || u.enlist)).length + waiting + count > RULES.armyLimit) return 'army';
    return lacks(s.sides[side].stock, UNITS[kind].cost, count);
  }

  return {
    place,
    /** Приказ стороны: { t: 'move', … }. Возвращает { ok, why }: why — ключ TEXT.why. */
    command(side, order) { if (s.over) return no('over'); if (s.sides[side]?.out) return no('unknown'); return Object.hasOwn(commands, order?.t) ? commands[order.t](side, order) : no('unknown'); },
  };
}
