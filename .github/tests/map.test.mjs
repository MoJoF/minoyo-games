// Карта проекта: называет верные игры и проверки и знает обо всех играх репозитория
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const map = (...a) => execFileSync(process.execPath, ['.github/map.mjs', ...a], { cwd: root, encoding: 'utf8' });
const games = (out) => out.match(/^Игры: (.*)$/m)[1].split(', ');

test('каждая игра есть на карте', () => {
  for (const dir of readdirSync(`${root}/games`)) if (existsSync(`${root}/games/${dir}/index.html`)) assert.notDeepEqual(games(map(`games/${dir}/index.html`)), ['никакие'], `впиши ${dir} в NAMES`);
});
test('правка общей части задевает все игры, которые ею пользуются', () => {
  const card = games(map('card/window.js')); for (const name of ['The Capture', 'Арканоид', 'Ually', 'Supermarket']) assert.ok(card.includes(name), name);
  const net = map('net/rooms.js'); assert.deepEqual(games(net), ['Могильщик', 'Буквально на час', 'Onoyo']); assert.match(net, /node --test net\/tests/);
});
test('правка общей части серверов — проверить их все', () => {
  const out = map('server/shared/src/outbox.rs'); assert.match(out, /server\/shared && cargo test --locked --all-features/);
  for (const s of ['arkanoid', 'capture', 'gravedigger', 'monopoly', 'onoyo', 'one-hour']) assert.match(out, new RegExp(`server/${s} && cargo test`));
  assert.doesNotMatch(out, /server\/ideas/);
});
