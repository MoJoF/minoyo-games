/* ============================================================================
   МОНОПОЛИЯ — начало и сброс партии (режимы, боты, команды, сезон)
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD, PCOLORS, QUICK_GO, QUICK_MONEY, START_MONEY, applyBoard, seasonInfo } from './data.js';
import { fmt } from './engine.js';
import { addLog, syncTokens } from './rules.js';
import { choose } from './turn.js';
import { touchTimer } from './bots.js';
import { netSend, netSnapshot } from './net.js';
import { invalidate, updateUI } from './state.js';

/* ---------------------------- game setup ---------------------------- */
export function startGame(n, names) {
  lastCount = n;
  /* режим определяет доску, стартовые деньги и награду за «Старт» */
  applyBoard(gameMode === 'quick' ? 'quick' : 'full');
  seasonFx = seasonInfo();
  crazyMult = 1;
  turnCount = 0;
  goBonus = gameMode === 'quick' ? QUICK_GO : (seasonFx.id === 'winter' ? 250 : 200);
  const money = gameMode === 'quick' ? QUICK_MONEY : START_MONEY;
  players = [];
  for (let i = 0; i < n; i++) {
    const name = (names && names[i]) || setupNames[i] || 'Игрок ' + (i + 1);
    players.push({
      id: i, name, color: PCOLORS[i], skin: setupSkins[i] | 0,
      team: teams ? (i % 2) : null,
      bot: !!setupBots[i] && !net.started,
      money, pos: 0, jail: false, jailTurns: 0, outCards: 0, bankrupt: false,
    });
  }
  current = 0; phase = 'roll'; busy = false; gameOver = false; doublesCount = 0; jailedThisTurn = false;
  dice = [0, 0]; diceAnim.active = false; logLines = []; lastCard = { chance: -1, chest: -1 };
  auction = null; trade = null; debt = null;
  BOARD.forEach(c => { c.owner = null; c.houses = 0; c.mort = false; });
  activeModal = null;
  /* таймер хода: в сети, с ботами и в быстрой партии */
  timerOn = net.started || players.some(p => p.bot) || gameMode === 'quick';
  syncTokens();
  const modeName = gameMode === 'quick' ? 'быстрая партия' : gameMode === 'crazy' ? 'безумные правила' : 'классика';
  addLog(`Игра началась! ${modeName}, игроков: ${n}. У каждого по ${fmt(money)}.`, '#fde68a');
  if (teams) addLog(`Команды: 1 — ${players.filter(p => p.team === 0).map(p => p.name).join(', ')}; 2 — ${players.filter(p => p.team === 1).map(p => p.name).join(', ')}. Внутри команды аренда не платится.`, '#93c5fd');
  addLog(`Сезон: ${seasonFx.name} — ${seasonFx.text}`, '#c4b5fd');
  if (gameMode === 'crazy') addLog('Безумный режим: аренды растут каждый круг, налоги ×2, дубль даёт +50 $.', '#f472b6');
  if (gameMode === 'quick') addLog('Быстрый режим: победа первым, кто наберёт 2 500 $, или по итогам 12 кругов.', '#f472b6');
  addLog(`Ход игрока: ${players[0].name}`, '#fde68a');
  addLog('Совет: нажимайте на клетки поля — там цены, аренда, постройка и ипотека.', '#8fa3c7');
  touchTimer();
  updateUI();
}

export function openSetup() {
  players = []; current = 0; phase = 'setup'; busy = false; gameOver = false; doublesCount = 0; jailedThisTurn = false;
  dice = [0, 0]; diceAnim.active = false;
  applyBoard('full');
  BOARD.forEach(c => { c.owner = null; c.houses = 0; c.mort = false; });
  tokenVisual = [];
  logLines = [];
  auction = null; trade = null; debt = null; turnDeadline = 0; turnCount = 0; crazyMult = 1;
  addLog('Добро пожаловать в «Монополию — города мира»!', '#fde68a');
  addLog('Выберите количество игроков, режим и начните партию.', '#cbd5e1');
  activeModal = { type: 'setup', count: lastCount };
  /* хост выходит из сетевой партии в меню: последний снимок + сброс комнаты */
  if (net.role === 'host' && net.started) {
    netSend({ t: 'state', s: netSnapshot() });
    netSend({ t: 'reset' });
    net.started = false;
  }
  invalidate();
}

export function confirmRestart() {
  if (activeModal || busy) return;
  if (net.role === 'guest') { addLog('Новую игру начинает хост комнаты.', '#fcd34d'); return; }
  choose({
    view: { kind: 'confirm' },
    title: 'НОВАЯ ИГРА', titleColor: '#334155', hostOnly: true,
    lines: [{ t: 'Начать партию заново?', color: '#f8fafc' }, { t: 'Текущий прогресс будет потерян.', color: '#94a3b8' }],
    buttons: [
      { label: 'Да, начать заново', value: 'yes', fill: '#ef4444', color: '#ffffff' },
      { label: 'Отмена', value: 'no', fill: '#334155', color: '#e2e8f0' },
    ],
  }).then(v => { if (v === 'yes') openSetup(); });
}
