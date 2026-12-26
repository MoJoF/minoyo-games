/* ============================================================================
   МОНОПОЛИЯ — всплывающие окна: у каждого своя вёрстка
   Окно описывает spec.view — только данные, потому что снимок окна уходит
   гостям по сети. Здесь из них собираются блоки {h, draw(y)}, а рамка ставит
   их друг под другом и вжимает в экран. Окна без view рисует modals.js.
   ============================================================================ */

import { BOARD, DIE_PIPS, GROUPS, GROUPS_IDX } from './data.js';
import { drawButton, drawIcon, ellipsis, fillRR, fitSize, fmt, mw, rrPath, spaced, txt, wrap } from './engine.js';
import { tokenTexture } from './board.js';
import { cellOwner, houseCost, mortgageValue, taxAmount } from './rules.js';
import { T } from '../texts.js';

const BG = '#14213b', LINE = '#38507a', TILE = '#0f1d33', TILE2 = '#1b2a45';
const MUTED = '#8fa3c7', TEXT = '#e2e8f0', GOLD = '#ffd166', GOOD = '#86efac', BAD = '#fca5a5';

/* ---------------------------- данные окон ---------------------------- */
/* свидетельство на улицу, аэропорт или предприятие; buyer — если его покупают */
export function deedView(i, buyer) {
  const c = BOARD[i], owner = cellOwner(c);
  const ids = GROUPS_IDX[c.group] || [];
  const who = buyer || owner;
  const own = who ? ids.filter(j => BOARD[j].owner === who.id).length : 0;
  const v = { kind: 'deed', type: c.type, price: c.price, icon: c.type === 'rail' ? 'plane' : c.icon || null, total: ids.length, own };
  if (c.type === 'prop') {
    Object.assign(v, { group: GROUPS[c.group].name, color: c.color, rents: c.rents.slice(), house: houseCost(c), mortValue: mortgageValue(c) });
  }
  if (buyer) {
    v.buyer = buyer.id;
  } else {
    v.owner = owner ? owner.id : null;
    v.mort = !!c.mort;
    if (owner && !c.mort) v.active = c.type === 'prop' ? c.houses : own - 1;
    v.double = c.type === 'prop' && !!owner && !c.mort && c.houses === 0 && ids.length > 1 && own === ids.length;
  }
  return v;
}

/* угловые и служебные клетки */
export function cellView(i) {
  const c = BOARD[i];
  const icon = { go: 'dollar', jail: 'jail', parking: 'parking', gotojail: 'police', chance: 'question', chest: 'gift', tax: 'dollar' }[c.type];
  const big = c.type === 'go' ? '+' + fmt(goBonus) : c.type === 'tax' ? fmt(taxAmount(c)) : c.type === 'jail' ? T.cell.fine : null;
  return { kind: 'cell', icon, big };
}

/* ---------------------------- общие детали ---------------------------- */
const who = id => players[id] || { name: '—', money: 0, color: '#64748b' };

function token(c, id, x, y, r) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = who(id).color; c.fill();
  tokenTexture(c, id, x, y, r);
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  c.lineWidth = 2.5; c.strokeStyle = '#ffffff'; c.stroke();
}

function line(b, s, y, size, weight, color) {
  txt(b.c, s, b.cx, y, fitSize(b.c, s, size, weight, b.iw), weight, color);
}

function header(b, o) {
  const { c, x, w, cx } = b;
  const h = o.kicker ? 136 : 100;
  const ink = o.ink || '#ffffff';
  return {
    h,
    draw(y) {
      c.fillStyle = o.color || '#1e3a8a';
      c.fillRect(x, y, w, h);
      fillRR(c, x + 24, y + 6, w - 48, 4, 2, 'rgba(255,255,255,0.25)');
      let ty = y + h / 2 + 2;
      if (o.kicker) {
        c.save(); c.globalAlpha = 0.82;
        spaced(c, o.kicker.toUpperCase(), cx, y + 38, 20, 800, ink, 4, 'center');
        c.restore();
        ty = y + 88;
      }
      const fs = fitSize(c, o.title, 48, 900, w - 200);
      txt(c, o.title, cx, ty, fs, 900, ink);
      const side = mw(c, o.title, fs, 900) / 2 + 42;
      if (o.icon) for (const s of [-side, side]) drawIcon(c, o.icon, cx + s, ty, 40, ink);
      if (o.art) for (const s of [-1, 1]) o.art(c, cx + s * side, ty, ink, s);
    },
  };
}

/* плитки «подпись — число» */
function stats(b, list) {
  const { c, ix, iw } = b;
  return {
    h: 108,
    draw(y) {
      const g = 12, tw = (iw - g * (list.length - 1)) / list.length;
      list.forEach(([label, value], k) => {
        const x = ix + k * (tw + g);
        fillRR(c, x, y + 16, tw, 92, 16, TILE2, LINE, 1.5);
        txt(c, label, x + tw / 2, y + 42, 19, 800, MUTED);
        txt(c, value, x + tw / 2, y + 78, fitSize(c, value, 36, 900, tw - 20), 900, GOLD);
      });
    },
  };
}

function note(b, s, color) {
  return { h: 40, draw: y => line(b, s, y + 26, 23, 700, color || MUTED) };
}

function die(c, x, y, s, n) {
  fillRR(c, x, y, s, s, s * 0.2, '#f8fafc', '#cbd5e1', 2);
  if (!n) { txt(c, '?', x + s / 2, y + s / 2 + 4, s * 0.6, 900, '#64748b'); return; }
  c.fillStyle = '#111827';
  for (const [px, py] of DIE_PIPS[n]) {
    c.beginPath(); c.arc(x + px * s, y + py * s, s * 0.085, 0, Math.PI * 2); c.fill();
  }
}

/* ---------------------------- покупка и карточка клетки ---------------------------- */
function house(c, x, y, s) {
  c.beginPath();
  c.moveTo(x - s / 2, y - s * 0.05); c.lineTo(x, y - s / 2); c.lineTo(x + s / 2, y - s * 0.05);
  c.lineTo(x + s * 0.36, y - s * 0.05); c.lineTo(x + s * 0.36, y + s * 0.45);
  c.lineTo(x - s * 0.36, y + s * 0.45); c.lineTo(x - s * 0.36, y - s * 0.05);
  c.closePath();
  c.fillStyle = '#22c55e'; c.fill();
}
function hotel(c, x, y) {
  fillRR(c, x - 2, y - 15, 58, 30, 5, '#ef4444');
  for (let k = 0; k < 4; k++) fillRR(c, x + 5 + k * 13, y - 8, 7, 8, 1, '#fee2e2');
}
function rowMarks(c, r, x, y) {
  if (r.mark === 'none') fillRR(c, x, y - 2, 22, 4, 2, '#5b7099');
  else if (r.mark === 'hotel') hotel(c, x, y);
  else for (let k = 0; k < r.n; k++) {
    if (r.mark === 'house') house(c, x + 11 + k * 29, y, 25);
    else drawIcon(c, r.mark, x + 12 + k * 29, y, 26, '#93c5fd');
  }
}

function rentRows(v) {
  if (v.type === 'prop') {
    return v.rents.map((r, n) => ({
      mark: n === 0 ? 'none' : n === 5 ? 'hotel' : 'house', n, label: T.deed.built[n],
      value: fmt(n === 0 && v.double ? r * 2 : r),
    }));
  }
  if (v.type === 'rail') return T.deed.rails.map((label, k) => ({ mark: 'plane', n: k + 1, label, value: fmt(25 * 2 ** k) }));
  return T.deed.utils.map((label, k) => ({ mark: v.icon, n: k + 1, label, value: T.deed.utilRents[k] }));
}

function rentTable(b, v) {
  const { c, ix, iw } = b;
  const rows = rentRows(v), head = 44, rh = 47;
  const th = head + rows.length * rh;
  return {
    h: th + 16,
    draw(y) {
      const top = y + 16;
      fillRR(c, ix, top, iw, th, 16, TILE);
      txt(c, v.type === 'prop' ? T.deed.colBuilt : T.deed.colOwned, ix + 24, top + head / 2 + 1, 19, 800, MUTED, 'start');
      txt(c, T.deed.colRent, ix + iw - 24, top + head / 2 + 1, 19, 800, MUTED, 'end');
      rows.forEach((r, i) => {
        const ry = top + head + i * rh, mid = ry + rh / 2;
        if (i % 2 === 0) { c.fillStyle = 'rgba(148,163,184,0.10)'; c.fillRect(ix + 2, ry, iw - 4, rh); }
        if (i === v.active) fillRR(c, ix + 6, ry + 2, iw - 12, rh - 4, 10, 'rgba(252,211,77,0.18)', '#fcd34d', 2.5);
        rowMarks(c, r, ix + 24, mid);
        txt(c, r.label, ix + 182, mid + 1, fitSize(c, r.label, 26, 700, iw - 400), 700, TEXT, 'start');
        txt(c, r.value, ix + iw - 24, mid + 1, 28, 900, i === v.active ? GOLD : '#ffffff', 'end');
      });
      rrPath(c, ix, top, iw, th, 16); c.strokeStyle = LINE; c.lineWidth = 1.5; c.stroke();
      if (v.mort) {
        c.save();
        c.translate(b.cx, top + th / 2); c.rotate(-0.2);
        fillRR(c, -200, -44, 400, 88, 14, 'rgba(20,33,59,0.92)', '#f472b6', 5);
        txt(c, T.deed.stamp, 0, 2, 46, 900, '#f472b6');
        c.restore();
      }
    },
  };
}

/* игрок слева, справа — сколько клеток этого цвета у него уже есть */
function ownerRow(b, v, accent) {
  const { c, ix, iw, cx } = b;
  const id = v.buyer !== undefined ? v.buyer : v.owner;
  return {
    h: 100,
    draw(y) {
      const top = y + 16, mid = top + 42;
      fillRR(c, ix, top, iw, 84, 16, TILE2, LINE, 1.5);
      if (id === null) { txt(c, T.deed.free, cx, mid, fitSize(c, T.deed.free, 25, 700, iw - 30), 700, MUTED); return; }
      const p = who(id);
      token(c, id, ix + 42, mid, 23);
      const nameW = iw * 0.54 - 84;
      txt(c, ellipsis(c, p.name, 27, 800, nameW), ix + 80, mid - 15, 27, 800, '#f8fafc', 'start');
      const sub = v.buyer !== undefined ? `${fmt(p.money)} → ${fmt(p.money - v.price)}` : T.deed.owner;
      txt(c, sub, ix + 80, mid + 19, fitSize(c, sub, 23, 700, nameW), 700, v.buyer !== undefined ? GOLD : MUTED, 'start');
      if (v.total < 2) return;
      const right = ix + iw - 20, s = 28, g = 9;
      const label = `${T.deed.inGroup[v.type]}: ${T.deed.of(v.own, v.total)}`;
      txt(c, label, right, mid - 17, fitSize(c, label, 20, 700, iw * 0.42), 700, MUTED, 'end');
      for (let k = 0; k < v.total; k++) {
        const x = right - (v.total - k) * (s + g) + g;
        const mine = k < v.own, next = v.buyer !== undefined && k === v.own;
        fillRR(c, x, mid + 4, s, s, 7, mine ? accent : TILE, next ? '#fcd34d' : mine ? '#ffffff' : '#475e85', next ? 3 : 1.5);
      }
    },
  };
}

function deed(b, v, spec) {
  const kicker = v.type === 'prop' ? T.deed.street(v.group) : v.type === 'rail' ? T.deed.rail : T.deed.util;
  const list = [[T.deed.price, fmt(v.price)]];
  if (v.type === 'prop') list.push([T.deed.house, fmt(v.house)], [T.deed.mortValue, fmt(v.mortValue)]);
  const blocks = [
    header(b, { color: spec.titleColor, ink: spec.titleTextColor, kicker, title: spec.title, icon: v.icon }),
    stats(b, list),
    rentTable(b, v),
  ];
  if (v.mort) blocks.push(note(b, T.deed.noteMort, '#f472b6'));
  else if (v.type === 'prop') blocks.push(note(b, v.double ? T.deed.noteDouble : T.deed.noteStreet, v.double ? GOOD : MUTED));
  else if (v.type === 'util') blocks.push(note(b, T.deed.noteUtil));
  blocks.push(ownerRow(b, v, v.color || '#93c5fd'));
  /* подсказка, почему нельзя строить */
  if (v.hint) blocks.push(note(b, v.hint.t, v.hint.color));

  if (v.buyer !== undefined) {
    const by = value => spec.buttons.find(x => x.value === value);
    return { blocks, rows: [[{ b: by('buy'), flex: 2 }, { b: by('pass') }]] };
  }
  /* действия — по две в ряд, «Закрыть» отдельно */
  const acts = spec.buttons.filter(x => x.value !== 'close'), rows = [];
  for (let i = 0; i < acts.length; i += 2) rows.push(acts.slice(i, i + 2).map(x => ({ b: x })));
  rows.push(spec.buttons.filter(x => x.value === 'close').map(x => ({ b: x })));
  return { blocks, rows };
}

function cellCard(b, v, spec) {
  const { c, cx, iw } = b;
  const texts = [];
  for (const ln of spec.lines) texts.push(...wrap(c, ln.t, 30, iw - 20, 700));
  return {
    blocks: [
      header(b, { color: spec.titleColor, ink: spec.titleTextColor, kicker: T.cell.kicker, title: spec.title }),
      {
        h: 184,
        draw(y) {
          c.beginPath(); c.arc(cx, y + 106, 76, 0, Math.PI * 2);
          c.fillStyle = spec.titleColor; c.fill();
          c.lineWidth = 6; c.strokeStyle = 'rgba(255,255,255,0.85)'; c.stroke();
          drawIcon(c, v.icon, cx, y + 106, 84, '#ffffff');
        },
      },
      ...(v.big ? [{ h: 76, draw: y => line(b, v.big, y + 46, 52, 900, GOLD) }] : []),
      { h: texts.length * 42 + 24, draw: y => texts.forEach((t, i) => txt(c, t, cx, y + 38 + i * 42, 30, 700, TEXT)) },
    ],
  };
}

/* ---------------------------- аукцион ---------------------------- */
function gavel(c, x, y, color, side) {
  c.save();
  c.translate(x, y); c.rotate(side * -0.7);
  fillRR(c, -20, -18, 40, 18, 5, color);
  fillRR(c, -4, -2, 8, 30, 3, color);
  c.restore();
}

function auction(b, v, spec) {
  const { c, ix, iw, cx } = b;
  const cols = v.order.length > 2 ? 3 : 2;
  const chipRows = Math.ceil(v.order.length / cols);
  const by = value => spec.buttons.find(x => x.value === value);
  const asked = who(v.asked);
  return {
    blocks: [
      header(b, { color: spec.titleColor, kicker: T.auction.kicker, title: T.auction.title, art: gavel }),
      {
        h: 94,
        draw(y) {
          fillRR(c, ix, y + 18, iw, 76, 16, TILE2, LINE, 1.5);
          fillRR(c, ix + 16, y + 30, 14, 52, 6, v.color);
          txt(c, ellipsis(c, v.lot, 32, 900, iw * 0.56), ix + 48, y + 57, 32, 900, '#f8fafc', 'start');
          const list = T.auction.list(fmt(v.price));
          txt(c, list, ix + iw - 20, y + 57, fitSize(c, list, 23, 700, iw * 0.34), 700, MUTED, 'end');
        },
      },
      {
        h: 184,
        draw(y) {
          fillRR(c, ix, y + 16, iw, 168, 20, TILE, '#b45309', 2.5);
          spaced(c, T.auction.bid, cx, y + 44, 20, 800, MUTED, 3, 'center');
          if (v.highBy === null) {
            txt(c, T.auction.none, cx, y + 110, 40, 800, '#5b7099');
            return;
          }
          line(b, fmt(v.highBid), y + 100, 72, 900, GOLD);
          const name = ellipsis(c, who(v.highBy).name, 26, 800, iw - 160);
          const tw = mw(c, name, 26, 800);
          token(c, v.highBy, cx - tw / 2 - 14, y + 155, 17);
          txt(c, name, cx + 18, y + 156, 26, 800, '#f8fafc');
        },
      },
      {
        h: 8 + chipRows * 86,
        draw(y) {
          const g = 12, cw = (iw - g * (cols - 1)) / cols;
          v.order.forEach((id, k) => {
            const x = ix + (k % cols) * (cw + g), top = y + 16 + Math.floor(k / cols) * 86;
            const out = v.out.includes(id), lead = id === v.highBy, now = id === v.asked;
            const state = out ? T.auction.pass : lead ? T.auction.leader : now ? T.auction.thinks : T.auction.inGame;
            c.save();
            if (out) c.globalAlpha = 0.45;
            fillRR(c, x, top, cw, 76, 16, now ? '#243a63' : TILE2, now ? '#ffffff' : lead ? '#fcd34d' : LINE, now || lead ? 3 : 1.5);
            token(c, id, x + 34, top + 38, 20);
            txt(c, ellipsis(c, who(id).name, 23, 800, cw - 74), x + 64, top + 25, 23, 800, '#f8fafc', 'start');
            txt(c, state, x + 64, top + 54, 20, 700, lead ? GOLD : now ? GOOD : MUTED, 'start');
            c.restore();
          });
        },
      },
      {
        h: 52,
        draw(y) {
          const s = v.canBid ? T.auction.ask(asked.name, fmt(v.minBid)) : T.auction.poor(asked.name);
          line(b, s, y + 34, 27, 800, v.canBid ? GOOD : BAD);
        },
      },
    ],
    rows: [[{ b: by('bid'), flex: 2 }, { b: by('pass') }]],
  };
}

/* ---------------------------- обмен ---------------------------- */
function trade(b, v, spec) {
  const { c, ix, iw, cx } = b;
  const gap = 68, colW = (iw - gap) / 2, rh = 66;
  const count = s => Math.max(1, s.cells.length + (s.money ? 1 : 0));
  const colH = 92 + Math.max(count(v.give), count(v.get)) * rh;
  const column = (side, id, x, y, edge) => {
    fillRR(c, x, y, colW, colH, 18, TILE, edge, 2);
    token(c, id, x + 36, y + 42, 22);
    txt(c, ellipsis(c, who(id).name, 25, 800, colW - 82), x + 68, y + 29, 25, 800, '#f8fafc', 'start');
    txt(c, T.trade.gives, x + 68, y + 58, 21, 700, MUTED, 'start');
    let yy = y + 84;
    for (const it of side.cells) {
      fillRR(c, x + 10, yy, colW - 20, rh - 8, 12, TILE2, LINE, 1.5);
      fillRR(c, x + 18, yy + 9, 10, rh - 26, 4, it.color);
      txt(c, ellipsis(c, it.name, 22, 800, colW - 66), x + 40, yy + 20, 22, 800, TEXT, 'start');
      txt(c, fmt(it.price), x + 40, yy + 43, 18, 700, MUTED, 'start');
      yy += rh;
    }
    if (side.money) {
      fillRR(c, x + 10, yy, colW - 20, rh - 8, 12, 'rgba(252,211,77,0.14)', '#fcd34d', 1.5);
      txt(c, '+ ' + fmt(side.money), x + colW / 2, yy + (rh - 8) / 2 + 1, 30, 900, GOLD);
    } else if (!side.cells.length) {
      txt(c, T.trade.nothing, x + colW / 2, yy + (rh - 8) / 2, 23, 700, '#5b7099');
    }
  };
  const by = value => spec.buttons.find(x => x.value === value);
  return {
    blocks: [
      header(b, { color: spec.titleColor, kicker: T.trade.kicker, title: T.trade.title }),
      {
        h: colH + 18,
        draw(y) {
          column(v.give, v.from, ix, y + 18, '#f87171');
          column(v.get, v.to, ix + colW + gap, y + 18, '#4ade80');
          const mid = y + 18 + colH / 2;
          c.beginPath(); c.arc(cx, mid, 28, 0, Math.PI * 2);
          c.fillStyle = spec.titleColor; c.fill(); c.lineWidth = 3; c.strokeStyle = '#ffffff'; c.stroke();
          c.save(); c.translate(cx, mid - 9); c.rotate(Math.PI); drawIcon(c, 'arrow', 0, 0, 26, '#ffffff'); c.restore();
          drawIcon(c, 'arrow', cx, mid + 9, 26, '#ffffff');
        },
      },
      { h: 56, draw: y => line(b, T.trade.ask(who(v.to).name), y + 36, 28, 800, '#93c5fd') },
    ],
    rows: [[{ b: by('trade-yes') }, { b: by('trade-no') }]],
  };
}

/* ---------------------------- «Шанс» и «Казна» ---------------------------- */
function cardBadge(fx) {
  switch (fx.type) {
    case 'money': return fx.amount >= 0 ? { t: '+' + fmt(fx.amount), color: '#15803d' } : { t: '−' + fmt(-fx.amount), color: '#b91c1c' };
    case 'jail': return { t: T.card.jail, color: '#b91c1c' };
    case 'outcard': return { t: T.card.outcard, color: '#6d28d9' };
    case 'collectEach': return { t: T.card.fromEach(fmt(fx.amount)), color: '#15803d' };
    case 'payEach': return { t: T.card.toEach(fmt(fx.amount)), color: '#b91c1c' };
    case 'repairs': return { t: T.card.repairs(fmt(fx.house), fmt(fx.hotel)), color: '#b45309' };
    default: return null;
  }
}

function card(b, v, spec) {
  const { c, x, w, cx } = b;
  const accent = spec.titleColor;
  const face = v.neon ? '#0b1020' : v.deck === 'chance' ? '#fff4dc' : '#e8f1ff';
  const ink = v.neon ? '#f8fafc' : '#1f2937';
  const texts = wrap(c, v.text, 38, w - 140, 800);
  const badge = cardBadge(v.fx);
  const faceH = 236 + texts.length * 50 + (badge ? 92 : 20);
  return {
    blocks: [
      {
        h: faceH + 24,
        draw(y) {
          const fx = x + 24, fy = y + 24, fw = w - 48;
          c.save();
          if (v.neon) { c.shadowColor = accent; c.shadowBlur = 34; }
          fillRR(c, fx, fy, fw, faceH, 22, face, accent, 7);
          c.restore();
          c.save();
          c.setLineDash([12, 9]);
          rrPath(c, fx + 16, fy + 16, fw - 32, faceH - 32, 14);
          c.strokeStyle = accent; c.lineWidth = 2; c.stroke();
          c.restore();
          const icon = v.deck === 'chance' ? 'question' : 'gift';
          for (const s of [fx + 48, fx + fw - 48]) drawIcon(c, icon, s, fy + 48, 30, accent);
          c.beginPath(); c.arc(cx, fy + 96, 62, 0, Math.PI * 2); c.fillStyle = accent; c.fill();
          drawIcon(c, icon, cx, fy + 96, 72, '#ffffff');
          spaced(c, T.card[v.deck], cx, fy + 192, 40, 900, v.neon ? '#ffffff' : accent, 10, 'center');
          texts.forEach((t, i) => txt(c, t, cx, fy + 252 + i * 50, fitSize(c, t, 38, 800, fw - 70), 800, ink));
          if (badge) {
            const by = fy + faceH - 100, bw = Math.min(fw - 80, mw(c, badge.t, 36, 900) + 70);
            fillRR(c, cx - bw / 2, by, bw, 66, 33, badge.color);
            txt(c, badge.t, cx, by + 34, fitSize(c, badge.t, 36, 900, bw - 30), 900, '#ffffff');
          }
        },
      },
      { h: 46, draw: y => line(b, T.card.drawn(who(v.player).name), y + 30, 23, 700, MUTED) },
    ],
  };
}

/* ---------------------------- ставка на кубики и её итог ---------------------------- */
function bet(b, v, spec) {
  const { c, cx } = b;
  const by = value => ({ b: spec.buttons.find(x => x.value === value), sub: T.bet.win(fmt(v.pay[value])) });
  return {
    blocks: [
      header(b, { color: spec.titleColor, kicker: T.bet.kicker, title: spec.title, icon: 'star' }),
      {
        h: 190,
        draw(y) {
          die(c, cx - 156, y + 34, 138, 0);
          die(c, cx + 18, y + 34, 138, 0);
        },
      },
      { h: 52, draw: y => line(b, T.bet.guess, y + 34, 31, 800, TEXT) },
      {
        h: 82,
        draw(y) {
          const s = T.bet.stake(fmt(v.stake)), sw = mw(c, s, 32, 900) + 64;
          fillRR(c, cx - sw / 2, y + 16, sw, 62, 31, 'rgba(252,211,77,0.14)', '#fcd34d', 2);
          txt(c, s, cx, y + 48, 32, 900, GOLD);
        },
      },
      note(b, T.bet.lose(fmt(v.stake)), BAD),
    ],
    rows: [[by('lo'), by('seven'), by('hi')]],
  };
}

function result(b, v, spec) {
  const { c, cx } = b;
  return {
    blocks: [
      header(b, { color: spec.titleColor, title: spec.title, icon: v.win ? 'star' : null }),
      {
        h: 196,
        draw(y) {
          die(c, cx - 150, y + 32, 132, v.d1);
          die(c, cx + 18, y + 32, 132, v.d2);
        },
      },
      { h: 50, draw: y => line(b, T.result.sum(v.d1 + v.d2), y + 34, 32, 900, TEXT) },
      { h: 112, draw: y => line(b, (v.win ? '+' : '−') + fmt(Math.abs(v.delta)), y + 68, 76, 900, v.win ? GOOD : BAD) },
      note(b, v.win ? T.result.won : T.result.lost),
      note(b, T.result.was(T.result.pick[v.guess])),
    ],
  };
}

/* ---------------------------- победа ---------------------------- */
function gameover(b, v, spec) {
  const { c, ix, iw, cx } = b;
  const moneyX = ix + iw - 168, propsX = ix + iw - 66;
  return {
    blocks: [
      header(b, { color: spec.titleColor, ink: spec.titleTextColor, title: spec.title, icon: 'star' }),
      {
        h: 214,
        draw(y) {
          c.beginPath(); c.arc(cx, y + 86, 62, 0, Math.PI * 2); c.fillStyle = '#fcd34d'; c.fill();
          token(c, v.winner, cx, y + 86, 52);
          line(b, who(v.winner).name, y + 176, 46, 900, '#f8fafc');
          line(b, T.gameover.winner, y + 210, 22, 700, GOLD);
        },
      },
      {
        h: 56 + v.rows.length * 62,
        draw(y) {
          txt(c, T.gameover.player, ix + 70, y + 36, 18, 800, MUTED, 'start');
          txt(c, T.gameover.money, moneyX, y + 36, 18, 800, MUTED, 'end');
          txt(c, T.gameover.props, propsX, y + 36, 18, 800, MUTED);
          v.rows.forEach((r, i) => {
            const top = y + 52 + i * 62, mid = top + 27;
            const win = r.id === v.winner;
            c.save();
            if (r.bankrupt) c.globalAlpha = 0.5;
            fillRR(c, ix, top, iw, 54, 14, win ? 'rgba(252,211,77,0.16)' : TILE2, win ? '#fcd34d' : LINE, win ? 2.5 : 1.5);
            txt(c, i + 1, ix + 26, mid + 1, 26, 900, win ? GOLD : MUTED);
            token(c, r.id, ix + 76, mid, 18);
            txt(c, ellipsis(c, who(r.id).name, 26, 800, moneyX - ix - 250), ix + 104, mid + 1, 26, 800, '#f8fafc', 'start');
            const money = r.bankrupt ? T.gameover.bankrupt : fmt(r.money);
            txt(c, money, moneyX, mid + 1, 26, 900, r.bankrupt ? BAD : GOLD, 'end');
            txt(c, r.props, propsX, mid + 1, 26, 800, TEXT);
            c.restore();
          });
        },
      },
    ],
  };
}

/* ---------------------------- «начать заново» ---------------------------- */
function confirm(b, v, spec) {
  const { c, cx, iw } = b;
  const texts = [];
  for (const ln of spec.lines) for (const t of wrap(c, ln.t, 30, iw, 700)) texts.push({ t, color: ln.color });
  return {
    blocks: [
      {
        h: 164,
        draw(y) {
          c.beginPath(); c.moveTo(cx, y + 36); c.lineTo(cx + 68, y + 150); c.lineTo(cx - 68, y + 150); c.closePath();
          c.lineJoin = 'round'; c.lineWidth = 16; c.strokeStyle = '#f59e0b'; c.stroke();
          c.fillStyle = '#f59e0b'; c.fill();
          txt(c, '!', cx, y + 112, 68, 900, '#1f2937');
        },
      },
      { h: 76, draw: y => line(b, spec.title, y + 46, 42, 900, '#ffffff') },
      { h: texts.length * 42 + 12, draw: y => texts.forEach((t, i) => txt(c, t.t, cx, y + 24 + i * 42, 30, 700, t.color)) },
    ],
    rows: [['no', 'yes'].map(value => ({ b: spec.buttons.find(x => x.value === value) }))],
  };
}

const POPUPS = { deed, cell: cellCard, auction, trade, card, bet, result, gameover, confirm };

/* ---------------------------- рамка ---------------------------- */
function waitBlock(b, s) {
  const { c, ix, iw, cx } = b;
  return {
    h: 92,
    draw(y) {
      fillRR(c, ix, y + 20, iw, 66, 33, 'rgba(252,211,77,0.12)', 'rgba(252,211,77,0.6)', 2);
      txt(c, s, cx, y + 54, fitSize(c, s, 28, 800, iw - 40), 800, '#fcd34d');
    },
  };
}

function buttonsBlock(b, rows) {
  const { c, ix, iw } = b;
  const heights = rows.map(row => row.some(it => it.sub) ? 112 : 88);
  const gap = 12;
  return {
    h: 20 + heights.reduce((s, h) => s + h, 0) + gap * (rows.length - 1),
    draw(y) {
      let top = y + 20;
      rows.forEach((row, r) => {
        const h = heights[r];
        const flex = row.reduce((s, it) => s + (it.flex || 1), 0);
        const unit = (iw - gap * (row.length - 1)) / flex;
        let x = ix;
        for (const it of row) {
          const w = unit * (it.flex || 1), o = it.b;
          drawButton(c, {
            x, y: top, w, h, label: it.sub ? '' : o.label, act: 'modalValue', value: o.value,
            fill: o.fill || '#334155', color: o.color || '#ffffff', disabled: o.disabled, stroke: o.stroke, fontSize: 32,
          });
          if (it.sub) {
            txt(c, o.label, x + w / 2, top + 42, fitSize(c, o.label, 31, 900, w - 16), 900, o.color || '#ffffff');
            txt(c, it.sub, x + w / 2, top + 80, fitSize(c, it.sub, 21, 700, w - 16), 700, o.color || '#ffffff');
          }
          x += w + gap;
        }
        top += h + gap;
      });
    },
  };
}

/* wait — чужое окно: вместо кнопок подпись. false — для окна своей вёрстки нет */
export function drawPopup(c, spec, wait) {
  const build = spec.view && POPUPS[spec.view.kind];
  if (!build) return false;
  const w = L.kind === 'land' ? Math.min(760, VW - 80) : 880;
  const x = (VW - w) / 2;
  const b = { c, x, w, cx: VW / 2, ix: x + 36, iw: w - 72 };
  const { blocks, rows } = build(b, spec.view, spec);
  blocks.push(wait ? waitBlock(b, wait) : buttonsBlock(b, rows || spec.buttons.map(o => [{ b: o }])));
  const total = blocks.reduce((s, q) => s + q.h, 0) + 30;
  const k = Math.min(1, (VH - 16) / total);
  const y = VH / 2 - total / 2;
  const from = hitAreas.length;

  c.save();
  c.translate(VW / 2, VH / 2); c.scale(k, k); c.translate(-VW / 2, -VH / 2);
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
  fillRR(c, x, y, w, total, 28, BG);
  c.restore();
  c.save();
  rrPath(c, x, y, w, total, 28); c.clip();
  let top = y;
  for (const q of blocks) { q.draw(top); top += q.h; }
  c.restore();
  rrPath(c, x, y, w, total, 28); c.strokeStyle = LINE; c.lineWidth = 2; c.stroke();
  c.restore();

  /* окно сжали под низкий экран — вместе с ним переезжают и нажимаемые области */
  if (k < 1) {
    for (const h of hitAreas.slice(from)) {
      h.x = VW / 2 + (h.x - VW / 2) * k; h.y = VH / 2 + (h.y - VH / 2) * k;
      h.w *= k; h.h *= k;
    }
  }
  return true;
}
