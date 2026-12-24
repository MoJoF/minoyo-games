// Надписи: таблички, расписания, классные доски, плакаты. Место говорит, что написать, — здесь это рисуется на холсте.
// Надпись: { w, h — размер на стене в метрах, look — вид, rows — строки }. Строка — текст или [слева, справа]; '' — пустая.
const SIZE = 512;
const LOOKS = {
  enamel: { back: '#e6dfc6', ink: '#1d3a5c', rim: '#1d3a5c', font: 'bold', face: 'Arial, sans-serif' },      // эмалевая табличка
  red: { back: '#8d2420', ink: '#f0dfb4', rim: '#e8cf8e', font: 'bold', face: 'Arial, sans-serif' },
  green: { back: '#2f6b46', ink: '#eef0dc', rim: '#eef0dc', font: 'bold', face: 'Arial, sans-serif' },
  board: { back: '#11130f', ink: '#ffb838', rim: '#33352c', font: 'bold', face: 'Consolas, "DejaVu Sans Mono", monospace', left: true, slots: true },   // вокзальное табло
  chalk: { back: '#2c4238', ink: '#e9ecdf', rim: '#6d4a2a', font: '', face: '"Segoe Print", "Comic Sans MS", cursive', dusty: true },
  paper: { back: '#e2d9bd', ink: '#2b2a26', rim: '', font: '', face: 'Georgia, serif', worn: true },
  poster: { back: '#d9c48c', ink: '#8c1f1a', rim: '#8c1f1a', font: 'bold', face: 'Georgia, serif', worn: true },
  plank: { back: '#7d5a38', ink: '#f3e7c4', rim: '#4a3320', font: 'bold', face: 'Arial, sans-serif', worn: true },
};
/** Кегль, при котором самая длинная строка помещается в ширину. */
function fit(g, L, rows, w, h) { let k = h / rows.length * 0.78; for (const r of rows) { const two = Array.isArray(r), s = two ? r.join('  ') : r; if (!s) continue; g.font = `${L.font} 100px ${L.face}`; k = Math.min(k, w / Math.max(0.1, g.measureText(s).width) * 100); } return k; }
export function draw({ w = 1, h = 1, look = 'enamel', rows = [], paint = null }) {
  const c = document.createElement('canvas'), L = LOOKS[look]; c.width = c.height = SIZE; const g = c.getContext('2d'), H = SIZE * h / w, pad = Math.min(SIZE, H) * 0.09; g.scale(1, w / h);   // рисуем в правильных пропорциях, а на стене картинка растянется обратно
  g.fillStyle = L.back; g.fillRect(0, 0, SIZE, H); if (L.dusty) for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(230,236,222,0.035)'; g.fillRect(Math.random() * SIZE * 0.7, Math.random() * H, SIZE * 0.5, H * 0.09); } if (L.worn) for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? 'rgba(70,50,24,0.05)' : 'rgba(255,250,230,0.06)'; g.fillRect(Math.random() * SIZE, Math.random() * H, 20 + Math.random() * 160, 2 + Math.random() * 14); }
  if (L.rim) { g.strokeStyle = L.rim; g.lineWidth = Math.max(4, pad * 0.34); const q = L.dusty ? g.lineWidth / 2 : pad * 0.5; g.strokeRect(q, q, SIZE - q * 2, H - q * 2); }
  const W = SIZE - pad * 2.4, k = fit(g, L, rows, W, H - pad * 1.8), step = Math.max(k * 1.12, Math.min(k * 1.6, (H - pad * 2) / Math.max(1, rows.length))), y0 = H / 2 - step * (rows.length - 1) / 2; g.fillStyle = L.ink; g.textBaseline = 'middle'; g.font = `${L.font} ${k}px ${L.face}`;
  rows.forEach((r, i) => { const y = y0 + step * i; if (L.slots) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(pad, y - step * 0.42, SIZE - pad * 2, step * 0.84); g.fillStyle = L.ink; } if (Array.isArray(r)) { g.textAlign = 'left'; g.fillText(r[0], pad * 1.2, y); g.textAlign = 'right'; g.fillText(r[1], SIZE - pad * 1.2, y); } else if (r) { g.textAlign = L.left ? 'left' : 'center'; g.fillText(r, L.left ? pad * 1.2 : SIZE / 2, y); } }); if (L.slots) { g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < H; y += 5) g.fillRect(0, y, SIZE, 1.6); }
  if (paint) paint(g, SIZE, H); return c;
}
