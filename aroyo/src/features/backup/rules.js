// Правила резервного копирования. Только чистые функции.

export const HOUR = 3_600_000, DAY = 24 * HOUR;
const RECENT = 4, DAYS = 6, REMIND_AFTER = 14 * DAY, ENOUGH_NOTES = 3;

const dayOf = (time) => { const d = new Date(time); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

/**
 * Какие снимки пора удалить. Остаются 4 последних и ещё по одному, самому позднему, за 6 предыдущих дней с правками.
 * @param {{id: string, createdAt: number}[]} snapshots
 * @returns {string[]} идентификаторы лишних
 */
export function expiredSnapshots(snapshots) {
  const sorted = [...snapshots].sort((a, b) => b.createdAt - a.createdAt), days = new Set(sorted.slice(0, RECENT).map((row) => dayOf(row.createdAt))), kept = new Set();
  return sorted.slice(RECENT).filter((row) => {
    const day = dayOf(row.createdAt);
    if (days.has(day) || kept.size >= DAYS) return true;
    days.add(day); kept.add(day);
    return false;
  }).map((row) => row.id);
}

/**
 * Пора ли напомнить о копии: заметок уже несколько, с прошлой копии прошло две недели и с тех пор что-то менялось.
 * @param {{notes: object[], lastExportAt?: number, snoozedUntil?: number, now: number}} state
 */
export function needsExport({ notes, lastExportAt = 0, snoozedUntil = 0, now }) {
  if (notes.length < ENOUGH_NOTES || now < snoozedUntil || now - lastExportAt < REMIND_AFTER) return false;
  return notes.some((note) => note.updatedAt > lastExportAt);
}
