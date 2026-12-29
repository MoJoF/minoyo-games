// Шаги изменения базы. Номер версии — число шагов. Выпущенный шаг не меняем: новое изменение — новый шаг в конец.

export const MIGRATIONS = [
  // 1: заметки, пространства, категории, вложения, настройки
  (db) => {
    db.createObjectStore('notes', { keyPath: 'id' });
    db.createObjectStore('spaces', { keyPath: 'id' });
    db.createObjectStore('categories', { keyPath: 'id' });
    db.createObjectStore('attachments', { keyPath: 'id' }).createIndex('noteId', 'noteId');
    db.createObjectStore('settings', { keyPath: 'key' });
  },
  // 2: автоматические снимки. По индексу attachmentIds видно, нужна ли картинка хоть одному снимку
  (db) => {
    const snapshots = db.createObjectStore('backupSnapshots', { keyPath: 'id' });
    snapshots.createIndex('createdAt', 'createdAt');
    snapshots.createIndex('attachmentIds', 'attachmentIds', { multiEntry: true });
  },
  // 3: раскладки заметок в AR
  (db) => {
    db.createObjectStore('layouts', { keyPath: 'id' });
    const placements = db.createObjectStore('placements', { keyPath: 'id' });
    placements.createIndex('noteId', 'noteId');
    placements.createIndex('layoutId', 'layoutId');
  },
];
