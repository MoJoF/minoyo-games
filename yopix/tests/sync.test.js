import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { EventBus } from '../js/bus.js';
import { loadCore } from '../js/core.js';
import { Project } from '../js/project.js';
import { cleanAddress, readEvents, ServerError } from '../js/server.js';
import { collide, Sync } from '../js/sync.js';

const core = await loadCore(await readFile(new URL('../core.wasm', import.meta.url)));
const reopen = (bytes) => core.open(bytes, { name: '', layer: '', cut: null });

// Незакрытая связь переподключается вечно и не даёт проверке закончиться, если тест упал посередине.
const links = [];
const opened = (sync) => { links.push(sync); return sync; };
afterEach(() => { for (const sync of links.splice(0)) sync.close(); });

/** Сервер в памяти с тем же поведением, что у настоящего: версии, ключи, события. Ядро внутри то же самое. */
class FakeServer {
  constructor(bytes) {
    Object.assign(this, { doc: reopen(bytes), revision: 1, done: new Map(), listeners: new Set(), broken: '', client: 'me', reloads: 0, wholes: 0 });
  }

  change(by, step, revision, key, work) {
    if (this.done.has(key)) return this.done.get(key);
    if (revision !== this.revision) throw new ServerError({ code: 'conflict', status: 409, revision: this.revision });
    let outcome;
    try {
      outcome = work();
    } catch (error) {
      throw new ServerError({ code: error.code, message: error.message, status: 422 });
    }
    const { undo, redo } = this.doc.info(), answer = { revision: ++this.revision, undo, redo };
    this.done.set(key, answer);
    const event = { event: 'changed', by, step, revision: this.revision, structure: outcome.structure, areas: outcome.areas, undo, redo };
    this.listeners.forEach((listener) => setTimeout(() => listener(event), 2));
    return answer;
  }

  async #net(work) {
    await sleep(3);
    if (this.broken === 'before') throw new ServerError({ code: 'offline', message: '' });
    const answer = work();
    if (this.broken === 'after') throw new ServerError({ code: 'offline', message: '' });
    return answer;
  }

  send(id, step, revision, key) {
    return this.#net(() => this.change('me', step, revision, key, () => (step.commands ? this.doc.apply(step.commands) : this.doc[step]())));
  }

  replace(id, bytes, revision, key) {
    this.wholes += 1;
    return this.#net(() => this.change('me', 'reload', revision, key, () => { this.doc = reopen(bytes); return { structure: true, areas: [] }; }));
  }

  file() {
    this.reloads += 1;
    return this.#net(() => this.doc.save());
  }

  about() {
    return this.#net(() => ({ ...this.doc.info(), revision: this.revision }));
  }

  /** Рисует Claude. */
  draw(commands) {
    this.change('claude', { commands }, this.revision, {}, () => this.doc.apply(commands));
  }
}

function setup() {
  const bus = new EventBus(), problems = [], kept = [];
  bus.on('toast:show', (toast) => problems.push(toast));
  const project = new Project(core.create({ name: 'Жаба', width: 32, height: 32, mode: 'rgba', palette: [], layer: 'Слой' }), bus);
  // Клетка слоя уже есть: иначе первый же штрих меняет не только пиксели, но и устройство рисунка.
  project.run([dot(0, 0)]);
  const server = new FakeServer(project.save());
  server.revision = project.info.revision;
  const link = (memo) => opened(new Sync(project, server, memo, { reopen, keep: (_, bytes) => kept.push(reopen(bytes)), gone: () => problems.push('gone'), refused: (error) => problems.push(error), changed() {} }));
  project.sync = link({ id: 'x', revision: server.revision });
  server.listeners.add((event) => project.sync.receive(event));
  return { bus, project, server, problems, kept, link };
}

function dot(x, y, color = '#ff0000') {
  return { type: 'draw_path', layer: 2, frame: 1, points: [[x, y]], color };
}
const seen = (doc) => Buffer.from(doc.compose(1, { x: 0, y: 0, width: 32, height: 32 })).toString('hex');
/** Ждёт события, а не времени: таймеры в Windows шагают примерно по 15 мс, и «через 20 мс» там значит что угодно. */
async function until(check, what) {
  for (let i = 0; i < 600; i++) {
    if (check()) return;
    await sleep(5);
  }
  assert.fail(`не дождались: ${what}`);
}
async function calm({ project, server }) {
  for (let i = 0; i < 600; i++) {
    await sleep(5);
    if (project.sync.state === 'synced' && !project.sync.pending.length && project.sync.revision === server.revision) return;
  }
  assert.fail(`не успокоилось: ${project.sync.state}, ждут ${project.sync.pending.length}, версии ${project.sync.revision} и ${server.revision}`);
}

test('адрес и поток событий', () => {
  assert.equal(cleanAddress(' https://a.dev/yopix/ '), 'https://a.dev/yopix');
  assert.deepEqual(['', 'a.dev', 'ftp://a.dev', 'javascript:alert(1)'].map(cleanAddress), [null, null, null, null]);
  const first = readEvents('data: {"a":1}\n\n: тишина\n\ndata: {"b"');
  assert.deepEqual(first.events, [{ a: 1 }]);
  assert.deepEqual(readEvents(`${first.rest}:2}\n\n`), { events: [{ b: 2 }], rest: '' });
});

test('столкновения', () => {
  const step = (x, frame = 1, structure = false) => ({ structure, areas: [{ frame, rect: { x, y: 0, width: 4, height: 4 } }] });
  assert.equal(collide([step(0)], [step(4)]), false);
  assert.equal(collide([step(0)], [step(3)]), true);
  assert.equal(collide([step(0)], [step(0, 2)]), false);
  assert.equal(collide([step(0, 1, true)], [step(9)]), true);
});

test('мои шаги уходят на сервер, чужие приходят без перезагрузки файла', async () => {
  const s = setup();
  s.project.run([dot(1, 1)]);
  s.project.run([dot(2, 1)]);
  s.project.undo();
  await calm(s);
  s.server.draw([dot(9, 9, '#00ff00')]);
  await calm(s);
  assert.equal(seen(s.project), seen(s.server.doc));
  assert.equal(s.project.info.undo, 3, 'чужой шаг можно отменить своим Ctrl+Z');
  s.project.undo();
  await calm(s);
  assert.deepEqual([...s.server.doc.compose(1, { x: 9, y: 9, width: 1, height: 1 })], [0, 0, 0, 0]);
  assert.deepEqual([s.server.reloads, s.server.wholes, s.kept.length, s.problems], [0, 0, 0, []]);
});

test('отмена шага, которого сервер не помнит', async () => {
  const s = setup();
  assert.equal(s.server.doc.info().undo, 0);
  s.project.undo();       // точка нарисована до переноса на сервер
  await calm(s);
  assert.equal(seen(s.project), seen(s.server.doc));
  s.project.redo();
  s.project.run([dot(5, 5)]);
  await calm(s);
  assert.equal(seen(s.project), seen(s.server.doc));
  assert.ok(s.server.wholes >= 1);
  assert.deepEqual([s.kept.length, s.problems], [0, []]);
});

test('отмена шага, который был до открытия', async () => {
  const s = setup();
  s.server.draw([dot(3, 3)]);
  await calm(s);
  const fresh = new Project(reopen(s.server.doc.save()), new EventBus());
  fresh.sync = opened(new Sync(fresh, s.server, { id: 'x', revision: s.server.revision }, { reopen, keep: assert.fail, gone: assert.fail, refused: assert.fail, changed() {} }));
  fresh.sync.work();
  await calm({ project: fresh, server: s.server });
  assert.deepEqual([fresh.info.undo, fresh.can], [0, { undo: true, redo: false }]);
  fresh.undo();
  await until(() => s.server.reloads, 'файл запрошен заново');
  await calm({ project: fresh, server: s.server });
  assert.equal(seen(fresh), seen(s.server.doc));
});

test('одновременно в разных местах: остаются обе правки', async () => {
  const s = setup();
  s.server.draw([dot(20, 20, '#00ff00')]);
  s.project.run([dot(1, 1)]);
  s.project.run([dot(2, 2)]);
  await calm(s);
  assert.equal(seen(s.project), seen(s.server.doc));
  for (const [x, y] of [[20, 20], [1, 1], [2, 2]]) assert.equal(s.project.colorAt([x, y])[3], 255, `${x}`);
  assert.deepEqual([s.kept.length, s.problems], [0, []]);
  s.project.undo();
  await calm(s);
  assert.equal(s.project.colorAt([2, 2])[3], 0, 'отменяется моя последняя');
  assert.equal(seen(s.project), seen(s.server.doc));
});

test('одновременно в одном месте: мой вариант остаётся отдельно', async () => {
  const s = setup();
  s.server.draw([dot(1, 1, '#00ff00')]);
  s.project.run([dot(1, 1)]);
  const mine = seen(s.project);
  await calm(s);
  assert.equal(seen(s.project), seen(s.server.doc));
  assert.deepEqual(s.project.colorAt([1, 1]), [0, 255, 0, 255]);
  assert.deepEqual(s.kept.map(seen), [mine]);
});

test('обрыв связи: правки ждут и уходят один раз', async () => {
  const s = setup();
  s.server.broken = 'after';                 // сервер всё сделал, но ответ не дошёл
  s.project.run([dot(1, 1)]);
  await until(() => s.server.done.size && s.project.sync.state === 'offline', 'первая правка выполнена, связь потеряна');
  s.server.broken = 'before';
  s.project.run([dot(2, 2)]);
  await until(() => s.project.sync.state === 'offline', 'вторая правка не ушла');
  const { memo } = s.project.sync, saved = s.project.save(), steps = s.server.revision;
  assert.equal(memo.pending.length, 2);
  // Вкладку закрыли и открыли снова: очередь лежит рядом с рисунком.
  s.project.sync.close();
  s.server.broken = '';
  s.project.replace(reopen(saved));
  s.project.sync = s.link(structuredClone(memo));
  s.project.sync.work();
  await calm(s);
  assert.equal(seen(s.project), seen(s.server.doc));
  assert.equal(s.server.revision, steps + 1, 'первая правка второй раз не выполнилась');
  assert.deepEqual([s.kept.length, s.problems], [0, []]);
});

test('случайная работа вдвоём: рисунки сходятся, ничего не теряется', async () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const s = setup();
  for (let i = 0; i < 150; i++) {
    const place = dot(random(32), random(32), ['#ff0000', '#00ff00', '#0000ff'][random(3)]), what = random(10);
    if (what < 4) s.project.run([place]);
    else if (what < 5) s.project.undo();
    else if (what < 6) s.project.redo();
    else if (what < 9) s.server.draw([place]);
    else s.server.broken = ['', 'before', 'after'][random(3)];
    if (random(3)) await sleep(random(8));
  }
  s.server.broken = '';
  s.project.sync.work();
  await calm(s);
  assert.equal(seen(s.project), seen(s.server.doc));
  assert.deepEqual(s.problems, []);
});
