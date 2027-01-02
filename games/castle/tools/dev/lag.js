/** Имитирует задержку независимо в каждом направлении поверх обычного WebSocket.
 * @param {{delay:number, jitter:number}} settings Живые значения в мс, от 0 до 500 каждое.
 * @returns {object} Канал для connectMatch с очередью в байтах, включая задержанную отправку. */
export function delayedSocket(settings) {
  const raw = new WebSocket('/castle/ws');
  const encoder = new TextEncoder();
  const queues = [[], []];
  let pending = 0;
  const clamp = n => Math.min(500, Math.max(0, Number(n) || 0));

  /** Один таймер на направление, поэтому новый пакет не обгоняет старый.
   * @param {object[]} queue Пакеты с желаемым временем доставки. @returns {void} */
  function deliver(queue) {
    while (queue.length) {
      const wait = queue[0].due - performance.now();
      if (wait > 0) {
        queue[0].timer = setTimeout(() => deliver(queue), Math.ceil(wait));
        return;
      }
      queue.shift().action();
    }
  }

  /** Сохраняет порядок даже при уменьшении задержки и случайном разбросе.
   * @param {number} side 0 для отправки, 1 для получения. @param {Function} action Доставка.
   * @returns {void} */
  function schedule(side, action) {
    const queue = queues[side];
    if (queue.length >= 256) return channel.close();
    const delay = clamp(settings.delay) + (2 * Math.random() - 1) * clamp(settings.jitter);
    queue.push({ due: performance.now() + delay, action });
    if (queue.length === 1) deliver(queue);
  }

  const channel = {
    get readyState() { return raw.readyState; },
    get bufferedAmount() { return pending + raw.bufferedAmount; },
    /** @param {string} data JSON. @returns {void} */
    send(data) {
      // Явный выход должен попасть в очередь браузера до синхронного close().
      if (data === '{"op":"leave"}') return raw.send(data);
      const size = encoder.encode(data).length;
      pending += size;
      schedule(0, () => {
        pending -= size;
        if (raw.readyState === 1) raw.send(data);
      });
    },
    /** При обрыве не доставляет старые команды в следующую сессию. @returns {void} */
    close() {
      for (const queue of queues) {
        clearTimeout(queue[0]?.timer);
        queue.length = 0;
      }
      pending = 0;
      raw.close();
    },
  };
  raw.onopen = event => channel.onopen?.(event);
  raw.onmessage = event => schedule(1, () => channel.onmessage?.(event));
  raw.onclose = event => {
    if (queues[1].length) schedule(1, () => channel.onclose?.(event));
    else channel.onclose?.(event);
  };
  return channel;
}
