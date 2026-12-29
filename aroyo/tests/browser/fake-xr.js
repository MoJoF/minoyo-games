// Поддельный телефон с AR для проверки на компьютере: стол на высоте 0,75 м и стена. Рисует в обычный холст.
// Управление: fakeXR.camera (откуда смотрим), fakeXR.aim, fakeXR.lost, fakeXR.anchors, fakeXR.keepAnchors, fakeXR.denied.

import { column, cross, matrix, meetPlane, mulQuat, screenRay, toLocal, turn, unit, UP, vec } from '/src/spatial/math.js';

const TABLE = 0.75, WALL = -1.6, X = vec(1, 0, 0), listeners = () => new EventTarget();
export const look = (x, y, z, yaw, pitch) => ({ position: vec(x, y, z), rotation: mulQuat(turn(UP, yaw), turn(X, pitch)) });
const state = { camera: look(0, 1.25, 0.15, 0, -0.75), lost: false, denied: false, anchors: true, saved: new Map(), session: null, frames: 0 };
window.fakeXR = Object.assign(state, { look });

const inverse = (pose) => matrix(toLocal(pose, { position: vec(0, 0, 0), rotation: turn(UP, 0) }));
const transform = (pose) => ({ matrix: matrix(pose), position: { ...pose.position, w: 1 }, orientation: pose.rotation, inverse: { matrix: inverse(pose) } });
const projection = () => { const f = 1 / Math.tan(0.55), near = 0.01, far = 50; return new Float32Array([f / (innerWidth / innerHeight), 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]); };

function hitMatrix() {
  const ray = screenRay(projection(), matrix(state.camera), 0, 0), table = meetPlane(ray, vec(0, TABLE, 0), UP), wall = meetPlane(ray, vec(0, 0, WALL), vec(0, 0, 1));
  const onTable = table && table.z > WALL && Math.abs(table.x) < 2, point = onTable ? table : wall; if (!point) return null;
  const y = onTable ? UP : vec(0, 0, 1), x = onTable ? unit(cross(UP, vec(0.3, 0, 1))) : X, z = cross(x, y);
  return new Float32Array([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, point.x, point.y, point.z, 1]);
}

const makeAnchor = (pose, key) => ({ anchorSpace: { pose }, delete() {}, async requestPersistentHandle() { if (!state.keepAnchors) return null; const id = key ?? `anchor-${state.saved.size}`; state.saved.set(id, pose); return id; } });

class Session extends EventTarget {
  renderState = {}; #canvas; over = false;
  updateRenderState(change) { Object.assign(this.renderState, change); }
  async requestReferenceSpace(type) { const space = listeners(); space.type = type; if (type === 'local') this.local = space; return space; }
  async requestHitTestSource() { return { cancel() {} }; }
  async restorePersistentAnchor(id) { if (!state.saved.has(id)) throw new DOMException('нет якоря', 'InvalidStateError'); return makeAnchor(state.saved.get(id), id); }
  requestAnimationFrame(run) {
    return requestAnimationFrame((time) => {
      if (this.over) return; state.frames += 1;
      const pose = transform(state.camera), hit = hitMatrix();
      run(time, {
        getViewerPose: () => (state.lost ? null : { transform: pose, emulatedPosition: false, views: [{ projectionMatrix: projection(), transform: pose }] }),
        getHitTestResults: () => (hit && !state.lost ? [{ getPose: () => ({ transform: { matrix: hit } }) }] : []),
        getPose: (space) => ({ transform: transform(space.pose) }),
        createAnchor: async (rigid) => { if (!state.anchors) throw new DOMException('нет', 'NotSupportedError'); return makeAnchor({ position: rigid.position, rotation: rigid.orientation }); },
      });
    });
  }
  async end() { if (this.over) return; this.over = true; state.session = null; document.querySelector('#fake-camera')?.remove(); this.dispatchEvent(new Event('end')); }
}

window.XRRigidTransform = class { constructor(position, orientation) { this.position = position; this.orientation = orientation; } };
window.XRWebGLLayer = class {
  framebuffer = null;
  constructor(session, gl) {
    this.canvas = gl.canvas; this.canvas.id = 'fake-camera'; this.canvas.width = innerWidth; this.canvas.height = innerHeight;
    Object.assign(this.canvas.style, { position: 'fixed', inset: '0', zIndex: '-1', background: 'linear-gradient(#b9b2a6 0 38%, #8d6f52 38.2%, #6f5540)' }); document.body.prepend(this.canvas);
  }
  getViewport() { return { x: 0, y: 0, width: this.canvas.width, height: this.canvas.height }; }
};
Object.defineProperty(navigator, 'xr', { configurable: true, value: {
  isSessionSupported: async (mode) => mode === 'immersive-ar',
  async requestSession(mode, options) {
    if (state.denied) throw new DOMException('камера запрещена', 'NotAllowedError');
    if (!navigator.userActivation.isActive) throw new DOMException('нужно нажатие', 'SecurityError');
    state.options = options; state.session = new Session(); return state.session;
  },
} });
/** Навести камеру из точки eye на точку p. */
window.fakeXR.aim = (p, eye = { x: 0, y: 1.3, z: 0.1 }) => { const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z }; state.camera = look(eye.x, eye.y, eye.z, Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))); };
/** Точка экрана в пикселях, куда попадает точка мира. */
window.fakeXR.project = (p) => { const m = inverse(state.camera), q = projection(), v = [0, 1, 2].map((r) => m[r] * p.x + m[4 + r] * p.y + m[8 + r] * p.z + m[12 + r]); return { x: ((q[0] * v[0]) / -v[2] + 1) / 2 * innerWidth, y: (1 - (q[5] * v[1]) / -v[2]) / 2 * innerHeight }; };
window.fakeXR.hit = () => column(hitMatrix(), 3);
