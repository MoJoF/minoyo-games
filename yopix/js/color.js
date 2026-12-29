// Цвета: перевод между строкой #rrggbb[aa] и ползунками.

/** Разбирает #rgb, #rrggbb, #rrggbbaa, решётка не обязательна. null, если это не цвет. */
export function parseHex(text) {
  const digits = text.trim().replace(/^#/, '');
  if (!/^([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(digits)) return null;
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  const [r, g, b, a = 255] = full.match(/../g).map((pair) => parseInt(pair, 16));
  return [r, g, b, a];
}

/** Цвет строкой, как его пишет ядро: непрозрачный без последней пары. */
export function toHex([r, g, b, a = 255]) {
  return `#${[r, g, b, ...(a === 255 ? [] : [a])].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
}

/** Тон 0–360, насыщенность и яркость 0–100. */
export function toHsv([r, g, b]) {
  const max = Math.max(r, g, b), range = max - Math.min(r, g, b);
  const hue = !range ? 0 : max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [hue * 60, max ? (range / max) * 100 : 0, (max / 255) * 100];
}

export function fromHsv([h, s, v]) {
  const channel = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round((v / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return [channel(5), channel(3), channel(1)];
}
