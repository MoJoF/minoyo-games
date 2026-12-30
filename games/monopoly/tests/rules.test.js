// Правила «Монополии»: доска, аренда, постройка, залог, оплата и банкротство
import './page.js';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const { BOARD, BOARD_FULL, BOARD_QUICK, CHANCE, CHEST, GROUPS_IDX, applyBoard } = await import('../js/data.js');
await import('../js/state.js');
const rules = await import('../js/rules.js');

const at = (name) => BOARD.find((c) => c.name === name), money = () => players.map((p) => p.money);
const own = (id, ...names) => names.forEach((name) => { at(name).owner = id; });
beforeEach(() => {
  applyBoard('full');
  const player = (id) => ({ id, name: `Игрок ${id}`, money: 1500, pos: 0, bot: true, bankrupt: false, jail: false, jailTurns: 0, outCards: 0, team: id % 2 });
  Object.assign(globalThis, { players: [player(0), player(1), player(2)], current: 0, gameMode: 'normal', crazyMult: 1, teams: false, seasonFx: null, gameOver: false, tokenVisual: [], phase: 'roll' });
});

test('доски собраны верно', () => {
  assert.deepEqual([BOARD_FULL.length, BOARD_QUICK.length], [40, 20]);
  for (const kind of ['full', 'quick']) {
    applyBoard(kind); for (const c of BOARD.filter((c) => c.type === 'prop')) { assert.equal(c.rents.length, 6, c.name); assert.ok(c.rents.every((r, i) => !i || r > c.rents[i - 1]) && c.price > 0 && c.house > 0, c.name); }
    for (const [group, cells] of Object.entries(GROUPS_IDX)) if (!['rail', 'util'].includes(group)) assert.ok(cells.length > 1, group);
  }
  for (const card of [...CHANCE, ...CHEST]) assert.ok(card.t && card.fx.type);
});
test('аренда улицы: одна, вся группа, дома, залог', () => {
  const street = at('Каир'); own(1, 'Каир'); assert.equal(rules.calcRent(street, 7), 2);
  own(1, 'Найроби'); assert.equal(rules.calcRent(street, 7), 4, 'вся группа — вдвое'); street.houses = 5; assert.equal(rules.calcRent(street, 7), 250);
  street.mort = true; assert.equal(rules.calcRent(street, 7), 0);
});
test('аренда аэропортов и предприятий', () => {
  own(1, 'Аэропорт Хитроу'); assert.equal(rules.calcRent(at('Аэропорт Хитроу'), 7), 25);
  own(1, 'Шарль-де-Голль', 'Аэропорт Дубай', 'Аэропорт Чанги'); assert.equal(rules.calcRent(at('Аэропорт Хитроу'), 7), 200); assert.equal(rules.calcRent(at('Аэропорт Хитроу'), 7, { doubleRent: true }), 400);
  own(1, 'Электросеть'); assert.equal(rules.calcRent(at('Электросеть'), 7), 28); own(1, 'Водоканал'); assert.equal(rules.calcRent(at('Электросеть'), 7), 70);
});
test('команда, сезон и безумный режим меняют аренду', () => {
  own(1, 'Дублин'); const street = at('Дублин'); assert.equal(rules.calcRent(street, 7), 22);
  seasonFx = { id: 'summer' }; assert.equal(rules.calcRent(street, 7), 33); seasonFx = null;
  gameMode = 'crazy'; crazyMult = 1.5; assert.equal(rules.calcRent(street, 7), 33); gameMode = 'normal';
  teams = true; players[2].team = players[1].team; assert.equal(rules.calcRent(street, 7, { payer: players[2] }), 0); assert.equal(rules.calcRent(street, 7, { payer: players[0] }), 22);
});
test('строить можно только всей группой, поровну и на свои деньги', () => {
  const p = players[0], [a, b] = ['Каир', 'Найроби'].map(at); own(0, 'Каир'); assert.ok(!rules.canBuild(p, a)); own(0, 'Найроби'); assert.ok(rules.canBuild(p, a));
  a.houses = 1; assert.ok(!rules.canBuild(p, a) && rules.canBuild(p, b) && rules.canSell(p, a) && !rules.canSell(p, b));
  p.money = 49; assert.ok(!rules.canBuild(p, b)); p.money = 50; assert.ok(rules.canBuild(p, b)); a.mort = true; assert.ok(!rules.canBuild(p, b)); a.mort = false; a.houses = b.houses = 5; assert.ok(!rules.canBuild(p, a));
});
test('залог: половина цены, выкуп на 15% дороже, с домами нельзя', () => {
  const p = players[0], street = at('Каир'); own(0, 'Каир', 'Найроби'); assert.deepEqual([rules.mortgageValue(street), rules.unmortgageCost(street)], [30, 35]);
  assert.ok(rules.canMortgage(p, street)); at('Найроби').houses = 1; assert.ok(!rules.canMortgage(p, street)); street.mort = true; p.money = 34; assert.ok(!rules.canUnmortgage(p, street)); p.money = 35; assert.ok(rules.canUnmortgage(p, street));
});
test('оплата переводит деньги и ничего не теряет', async () => {
  assert.equal(await rules.pay(players[0], 1500, players[1]), true); assert.deepEqual(money(), [0, 3000, 1500]);
});
test('не хватает денег: бот продаёт дома, потом закладывает улицы', async () => {
  own(0, 'Каир', 'Найроби'); at('Каир').houses = 1; players[0].money = 0; assert.equal(await rules.pay(players[0], 50, players[1]), true);
  assert.deepEqual([at('Каир').houses, players[0].money, players[1].money], [0, 5, 1550]);   // дом 25, залог 30
});
test('банкрот отдаёт остаток, улицы свободны; остался один — партия окончена', async () => {
  players[2].bankrupt = true;   // иначе улицы ушли бы на аукцион
  own(0, 'Каир'); players[0].money = 10; assert.equal(await rules.pay(players[0], 5000, players[1]), false);
  assert.ok(players[0].bankrupt && at('Каир').owner === null && !at('Каир').mort); assert.deepEqual(money(), [0, 1540, 1500]); assert.ok(gameOver && phase === 'over');
});
