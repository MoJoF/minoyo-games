// AR-сессия WebXR. Отдаёт приложению кадры в простом виде, чтобы остальной код не зависел от WebXR.

/**
 * @typedef {object} Frame
 * @property {WebGLFramebuffer|null} framebuffer
 * @property {{projection: Float32Array, inverse: Float32Array, viewport: object}[]} views пусто, если положение потеряно
 * @property {Float32Array|null} camera положение камеры в мире
 * @property {Float32Array|null} hit поверхность в середине экрана
 * @property {{position: object, rotation: object}|null} anchor где сейчас якорь раскладки
 * @property {boolean} limited положение определяется неточно
 */

const plain = ({ x, y, z, w }) => ({ x, y, z, ...(w !== undefined && { w }) });

/**
 * Запускает сессию. Вызывать прямо из обработчика нажатия: иначе браузер откажет.
 * @param {{overlay: HTMLElement, onFrame: (frame: Frame) => void, onReset: () => void, onEnd: () => void}} options
 *   onReset — устройство начало отсчёт координат заново
 */
export async function startWebXR({ overlay, onFrame, onReset, onEnd }) {
  const session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], optionalFeatures: ['anchors'], domOverlay: { root: overlay } });
  let gl, anchor = null, wanted = null, hits = null, closed = false;
  const close = () => { if (closed) return; closed = true; hits?.cancel?.(); anchor?.delete?.(); onEnd(); };
  session.addEventListener('end', close);
  try {
    gl = document.createElement('canvas').getContext('webgl2', { xrCompatible: true, alpha: true, antialias: true });
    if (!gl) throw new Error('Нет WebGL 2');
    session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) });
    const space = await session.requestReferenceSpace('local'), viewer = await session.requestReferenceSpace('viewer');
    hits = await session.requestHitTestSource({ space: viewer });
    space.addEventListener('reset', () => { if (!anchor) onReset(); });

    const createAnchor = async (frame, { pose, done }) => {
      if (!frame.createAnchor) { done(null); return; }
      try { const made = await frame.createAnchor(new XRRigidTransform(pose.position, pose.rotation), space); if (closed) { made.delete(); return; } anchor?.delete(); anchor = made; done(made); } catch (error) { console.warn('Якорь не создан', error); done(null); }
    };
    const loop = (time, frame) => {
      if (closed) return;
      session.requestAnimationFrame(loop);
      if (wanted) { const request = wanted; wanted = null; createAnchor(frame, request); }
      const pose = frame.getViewerPose(space), { baseLayer } = session.renderState;
      const hit = pose && hits ? frame.getHitTestResults(hits)[0]?.getPose(space) : null, held = anchor && frame.getPose(anchor.anchorSpace, space);
      onFrame({
        framebuffer: baseLayer.framebuffer,
        views: pose ? pose.views.map((view) => ({ projection: view.projectionMatrix, inverse: view.transform.inverse.matrix, viewport: baseLayer.getViewport(view) })) : [],
        camera: pose?.transform.matrix ?? null, hit: hit?.transform.matrix ?? null,
        anchor: held ? { position: plain(held.transform.position), rotation: plain(held.transform.orientation) } : null, limited: Boolean(pose?.emulatedPosition),
      });
    };
    session.requestAnimationFrame(loop);

    return {
      gl,
      end: () => (closed ? Promise.resolve() : session.end()),
      /**
       * Закрепляет начало раскладки: дальше устройство само поправляет его, если уточнит карту комнаты.
       * @returns {Promise<string|null>} ключ, по которому якорь можно вернуть в другой раз, если браузер это умеет
       */
      async hold(pose) {
        const made = await new Promise((resolve) => { wanted = { pose, done: resolve }; });
        try { return await made?.requestPersistentHandle?.() ?? null; } catch (error) { console.warn('Якорь не сохранился', error); return null; }
      },
      /** Возвращает сохранённый якорь. @returns {Promise<boolean>} */
      async restore(handle) {
        if (!handle || !session.restorePersistentAnchor) return false;
        try { anchor = await session.restorePersistentAnchor(handle); return true; } catch (error) { console.warn('Якорь не вернулся', error); return false; }
      },
      letGo() { anchor?.delete?.(); anchor = null; },
    };
  } catch (error) {
    await session.end().catch(() => {}); throw error;
  }
}
