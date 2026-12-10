// --- ОНЛАЙН: события эффектов для гостей ---
// Хост записывает всё, что видно и слышно (частицы, надписи, звуки, тряска), и
// отправляет вместе со снимком. Гости воспроизводят это у себя — физику они не считают.
export const netEvents = {
  recording: false,
  list: []
};

export function recordEvent(e) {
  if (netEvents.recording) netEvents.list.push(e);
}

export function takeEvents() {
  const out = netEvents.list;
  netEvents.list = [];
  return out;
}
