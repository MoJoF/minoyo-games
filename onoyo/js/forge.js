// Кузница: какие звуки понадобятся игре и как сделать каждый. Считать их посреди боя нельзя: один звон — это 17 мс, целый кадр.
// Поэтому всё заранее готовит фоновый поток (smith.js), а игра берёт готовое.
import { CLANG, SURFACES, STEPS, DRUMS, swing, flesh, deathblow, fallen, footstep, drum, pluck, hall } from './synth.js';
import { themes, barOf, hz } from './music.js';

// Заказ — [что, номер варианта, …настройки]; он же, записанный строкой, — имя готового куска.
const MAKE = {
  ...CLANG, swing, flesh, fallen, death: deathblow, hall: (i) => hall()[i],
  drum: (_, kind) => drum(kind), string: (_, kind, midi) => pluck(kind, hz(midi)), step: (i, surface, run) => footstep(surface, !!run, i),
};
export const forge = ([what, ...how]) => MAKE[what](...how);
/** Струна звучит чисто и на полтона в сторону, поэтому хватает каждой третьей ноты. */
export const nearest = (midi) => Math.round(midi / 3) * 3;

/** Всё, что нужно приготовить: сначала то, что слышно с первых секунд. */
export function supplies() {
  const jobs = new Map(), add = (what, n, ...how) => { for (let i = 0; i < n; i++) { const j = [what, i, ...how]; jobs.set(String(j), j); } };
  add('hall', 2); for (const s of SURFACES) add('step', STEPS, s, 0);
  for (const [id, key] of themes()) for (let n = 0; n < 24; n++) for (const e of barOf(id, n, key)) if (e.midi !== undefined && e.kind !== 'flute') add('string', 1, e.kind, nearest(e.midi));
  for (const k in DRUMS) add('drum', 1, k);
  add('parry', 5); add('block', 5); add('flesh', 5, 0); add('flesh', 4, 1); for (const heavy of [0, 0.45, 0.7, 1]) add('swing', 4, heavy);
  add('death', 1); add('broke', 1); add('scrape', 4); add('glint', 3); add('fallen', 3); add('sheathe', 1); add('unsheathe', 1);
  for (const s of SURFACES) add('step', STEPS, s, 1);
  return [...jobs.values()];
}

/** Поручает фоновому потоку работу what ('sounds' или 'lands'). take(имя, готовое) — на каждую вещь, end(всё ли сделано) — в конце. */
export function order(what, take, end) {
  let w = null; const over = (ok) => { if (!w) return; w.terminate(); w = null; end(ok); };
  try { w = new Worker(new URL('./smith.js', import.meta.url), { type: 'module' }); } catch { end(false); return; }
  w.onmessage = ({ data }) => (data ? take(...data) : over(true)); w.onerror = () => over(false); w.postMessage(what);
}
