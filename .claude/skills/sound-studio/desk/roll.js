// Ноты песни полосками: по горизонтали время, по вертикали высота, внизу ударные.
export const HUES = ['#ffb454', '#5cc8ff', '#ff7ab8', '#8de07c', '#c9a2ff', '#ffe27a', '#7ce8d5', '#ff9a7a'];

/**
 * Рисует видимый кусок песни.
 * @param {HTMLCanvasElement} canvas - Холст.
 * @param {object} song - Собранная песня из compileSong.
 * @param {number} time - Где сейчас проигрыватель, с.
 * @param {(track: string) => boolean} heard - Слышно ли дорожку.
 */
export function drawRoll(canvas, song, time, heard) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight; if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const g = canvas.getContext('2d'), wide = 14, from = Math.max(0, Math.min(song.seconds - wide, time - wide * 0.3)), x = (t) => ((t - from) / wide) * w, names = Object.keys(song.tracks), notes = song.events.filter((e) => !e.drum), low = Math.min(...notes.map((e) => e.midi), 60) - 2, high = Math.max(...notes.map((e) => e.midi), 60) + 2, foot = h - 44, y = (m) => foot - ((m - low) / (high - low)) * (foot - 18), beat = 60 / song.bpm;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#15171c'; g.fillRect(0, 0, w, h);
  for (let b = Math.ceil(from / beat); b * beat < from + wide; b++) { g.fillStyle = b % song.beats ? '#1d2027' : '#2b303b'; g.fillRect(x(b * beat), 0, 1, h); }
  g.font = '11px system-ui'; for (const m of song.marks) if (m.t >= from - 6 && m.t < from + wide) { g.fillStyle = '#7f8796'; g.fillRect(x(m.t), 0, 1, h); g.fillText(m.part, Math.max(4, x(m.t) + 5), 12); }
  for (const e of song.events) { if (e.t > from + wide || e.t + (e.dur ?? 0.1) < from) continue; const i = names.indexOf(e.track), on = time >= e.t && time < e.t + (e.dur ?? 0.12); g.globalAlpha = heard(e.track) ? 0.45 + e.vel * 0.55 : 0.12; g.fillStyle = on ? '#ffffff' : HUES[i % HUES.length]; if (e.drum) { const row = ['kick', 'snare', 'clap', 'tom', 'rim', 'hat', 'open', 'shaker'].indexOf(e.drum); g.fillRect(x(e.t), h - 8 - (row < 0 ? 4 : row / 2) * 8, 4, 5); } else g.fillRect(x(e.t), y(e.midi) - 3, Math.max(3, (e.dur / wide) * w - 1), 5); }
  g.globalAlpha = 1; g.fillStyle = '#f4f6fa'; g.fillRect(x(time), 0, 1.5, h);
}
