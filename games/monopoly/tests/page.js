// Страница-пустышка: модулям «Монополии» при загрузке нужны холст, поле ввода и память браузера, правилам — нет.
const nothing = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? function* () {} : key === 'length' ? 0 : nothing),
  apply: () => nothing, construct: () => nothing, set: () => true,
});
const memory = new Map();
Object.assign(globalThis, {
  window: globalThis, document: nothing, Image: nothing, Path2D: nothing, innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  location: { hostname: 'localhost', search: '', hash: '', href: 'http://localhost/' }, addEventListener() {}, requestAnimationFrame() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  localStorage: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: (k) => memory.delete(k) },
});
