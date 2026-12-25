// Песни так, как они звучат в игре, без колонок: пик, громкость, доля верхних частот. Сервер (serve.mjs) уже должен работать.
// songs.mjs <игра> [место,место]   Для игр со звуком, устроенным как js/sound.js в Ually: createSound(set) и TRACKS.
import { open } from './browser.mjs';
const [, , game, only] = process.argv; if (!game) { console.log('songs.mjs <игра> [место,место]'); process.exit(1); }
const code = (place, n) => `(async () => {
  const { createSound } = await import('/${game}/js/sound.js'), sec = 22, R = 22050, O = new OfflineAudioContext(2, sec * R, R);
  const C = new Proxy(O, { get: (t, k) => (k === 'state' ? 'running' : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }), s = createSound({ music: 0.8, sfx: 0 });
  s.start(C); s.place('${place}'); s.alive(3); if (${n}) s.turn(${n}); s.phones?.(true); s.tick(); for (let t = 0.2; t < sec; t += 0.2) O.suspend(t).then(() => { s.tick(); O.resume(); });
  const B = await O.startRendering(), L = B.getChannelData(0), Q = B.getChannelData(1), a = Math.exp(-2 * Math.PI * 3000 / R); let peak = 0, e = 0, top = 0, y = 0, n = 0;
  for (let i = R * 2; i < L.length; i++) { const v = (L[i] + Q[i]) / 2; peak = Math.max(peak, Math.abs(L[i]), Math.abs(Q[i])); e += v * v; y = v + (y - v) * a; top += (v - y) ** 2; n++; }
  return [s.track, peak, 10 * Math.log10(e / n + 1e-12), Math.sqrt(top / (e + 1e-12))];
})()`;
const b = await open({ url: `http://127.0.0.1:8137/${game}/`, port: 9441 }), T = await b.eval(`import('/${game}/js/sound.js').then((m) => m.TRACKS)`), jobs = [], rows = [];
for (const [place, list] of Object.entries(T)) if (!only || only.split(',').includes(place)) list.forEach((_, n) => jobs.push([place, n]));
const work = async () => { for (let j; (j = jobs.shift());) rows.push([j[0], ...(await b.eval(code(...j)))]); }; await Promise.all([work(), work(), work()]);
const all = rows.map((r) => r[3]).sort((x, y) => x - y), mid = all[all.length >> 1], order = Object.keys(T); rows.sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
console.log('место      песня        пик   громкость, дБ   доля верха');
for (const [place, id, peak, db, top] of rows) console.log(place.padEnd(10), String(id).padEnd(12), peak.toFixed(2), db.toFixed(1).padStart(9), top.toFixed(2).padStart(14), peak > 0.9 ? '  ← почти захлёб' : Math.abs(db - mid) > 5 ? '  ← выбивается по громкости' : '');
const wrong = b.errors.filter((e) => !/favicon/.test(e)); if (wrong.length) console.log(wrong); await b.close();
