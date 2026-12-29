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
];
