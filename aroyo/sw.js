// Работа без интернета. Как и в играх, сначала сеть: онлайн всегда свежая версия, без сети — сохранённая.
// VERSION меняем, когда добавили или удалили файл. Полноту списка проверяет tests/offline.test.js.
// Заметок здесь нет: они в IndexedDB, service worker их не касается.

const VERSION = 'ar-notepad-v3', PREFIX = 'ar-notepad-', PATIENCE = 3000;

const FILES = [
  './',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'src/adapters/ar/camera.js',
  'src/adapters/ar/support.js',
  'src/adapters/ar/webxr.js',
  'src/app.js',
  'src/core/installer.js',
  'src/data/backup.js',
  'src/data/db.js',
  'src/data/migrations/index.js',
  'src/data/repositories/archive.js',
  'src/data/repositories/attachments.js',
  'src/data/repositories/groups.js',
  'src/data/repositories/layouts.js',
  'src/data/repositories/notes.js',
  'src/data/repositories/settings.js',
  'src/data/schema.js',
  'src/data/zip.js',
  'src/features/ar/arrangement.js',
  'src/features/ar/card-face.js',
  'src/features/backup/backup.js',
  'src/features/backup/rules.js',
  'src/features/library.js',
  'src/features/notes/editor-session.js',
  'src/features/notes/image.js',
  'src/features/notes/query.js',
  'src/spatial/gestures.js',
  'src/spatial/math.js',
  'src/spatial/orientation.js',
  'src/spatial/renderer.js',
  'src/styles/ar.css',
  'src/styles/base.css',
  'src/styles/panels.css',
  'src/styles/screens.css',
  'src/texts.js',
  'src/ui/components/dialogs.js',
  'src/ui/components/note-card.js',
  'src/ui/components/thumbs.js',
  'src/ui/dom.js',
  'src/ui/icons.js',
  'src/ui/panels/ar-session.js',
  'src/ui/panels/checklist-editor.js',
  'src/ui/panels/editor.js',
  'src/ui/screens/ar.js',
  'src/ui/screens/backup-panes.js',
  'src/ui/screens/home.js',
  'src/ui/screens/install-pane.js',
  'src/ui/screens/notes.js',
  'src/ui/screens/settings.js',
  'src/ui/screens/spaces.js',
];

self.addEventListener('install', (event) => {
  // Всё или ничего: с неполным набором файлов приложение без сети не открылось бы
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

/** Страницы, открытые из кэша: их файлы тоже берём оттуда, чтобы не смешать две версии. */
const offlinePages = new Set();

async function fromNetwork(request, options) {
  const response = await fetch(request, options);
  if (response.ok && response.type === 'basic' && !response.redirected) {
    const copy = response.clone();
    caches.open(VERSION).then((cache) => cache.put(request, copy)).catch((error) => console.warn('Файл не попал в кэш', error));
  }
  return response;
}

const fromCache = async (request) => (await caches.open(VERSION)).match(request, { ignoreSearch: true });

async function page(event) {
  const cached = await fromCache('./'), stop = new AbortController(), timer = cached && setTimeout(() => stop.abort(), PATIENCE);   // при плохой связи не ждём вечно
  try { return await fromNetwork(event.request, { signal: stop.signal }); } catch (error) {
    if (!cached) throw error;
    offlinePages.add(event.resultingClientId);
    return cached;
  } finally { clearTimeout(timer); }
}

async function file(event) {
  const cached = await fromCache(event.request);
  if (cached && offlinePages.has(event.clientId)) return cached;
  try { return await fromNetwork(event.request, { cache: 'no-cache' }); } catch (error) { if (cached) return cached; throw error; }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(event) : file(event));
});
