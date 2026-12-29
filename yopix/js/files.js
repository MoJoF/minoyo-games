// Файлы человека: выбрать, перетащить, скачать.

/** Отдаёт файл в загрузки браузера. */
export function download(name, bytes, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime })), link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);   // раньше нельзя: браузер ещё читает
}

/** Просит выбрать файлы. Пустой список, если передумали. */
export function pickFiles(accept, multiple = false) {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple });
    input.onchange = () => resolve([...input.files]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

/**
 * Пишет проект в файл на диске. Где браузер умеет, второй раз место не спрашивает.
 * @returns {Promise<{handle: FileSystemFileHandle | null} | null>} null, если человек передумал
 */
export async function saveToDisk(name, bytes, handle) {
  if (!window.showSaveFilePicker) {
    download(name, bytes, 'application/zip');
    return { handle: null };
  }
  try {
    const target = handle ?? await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'YoPix', accept: { 'application/zip': ['.yopix'] } }] });
    const stream = await target.createWritable();   // пишет во временный файл и подменяет им старый, когда закроется
    await stream.write(bytes);
    await stream.close();
    return { handle: target };
  } catch (error) {
    if (error.name === 'AbortError') return null;
    throw error;
  }
}

/** Файлы, брошенные на страницу, уходят в callback. */
export function acceptDrops(target, callback) {
  const files = (event) => event.dataTransfer?.types.includes('Files');
  target.addEventListener('dragover', (event) => { if (files(event)) event.preventDefault(); });
  target.addEventListener('drop', (event) => {
    if (!files(event)) return;
    event.preventDefault();
    callback([...event.dataTransfer.files]);
  });
}
