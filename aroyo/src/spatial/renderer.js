// Рисует карточки и метки в WebGL 2. Про заметки не знает: лицо карточки ему отдают готовой картинкой.

import { matrix, multiply, vec, turn, UP } from './math.js';

const THICKNESS = 0.008, RADIUS = 0.012, CORNER = 6;

const SLAB_VERTEX = `#version 300 es
layout(location=0) in vec3 aPosition; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv;
uniform mat4 uView, uModel; out vec3 vNormal; out vec2 vUv;
void main() { vNormal = mat3(uModel) * aNormal; vUv = aUv; gl_Position = uView * uModel * vec4(aPosition, 1.0); }`;
const SLAB_FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D uFace; uniform vec3 uColor, uAccent; uniform float uSelected; uniform vec2 uSize; in vec3 vNormal; in vec2 vUv; out vec4 color;
void main() {
  vec3 n = normalize(vNormal); float light = 0.78 + 0.22 * max(dot(n, normalize(vec3(0.3, 1.0, 0.5))), 0.0);
  if (vUv.x >= 0.0) {
    vec2 edge = min(vUv, 1.0 - vUv) * uSize; float rim = uSelected * (1.0 - step(0.0035, min(edge.x, edge.y)));
    float a = 0.94; color = vec4(mix(texture(uFace, vUv).rgb, uAccent, rim) * a, a);
  } else color = vec4(mix(uColor * 0.72, uAccent, uSelected) * light, 1.0);
}`;
const MARK_VERTEX = `#version 300 es
layout(location=0) in vec2 aPosition; uniform mat4 uView, uModel; out vec2 vAt;
void main() { vAt = aPosition; gl_Position = uView * uModel * vec4(aPosition.x, 0.0, aPosition.y, 1.0); }`;
const MARK_FRAGMENT = `#version 300 es
precision mediump float; uniform vec4 uColor; uniform int uKind; in vec2 vAt; out vec4 color;
void main() {
  float r = length(vAt), soft = fwidth(r) * 1.5, a = 1.0;
  if (uKind == 0) a = smoothstep(1.0, 1.0 - soft, r) * smoothstep(0.78 - soft, 0.78, r) + smoothstep(0.14 + soft, 0.14, r);
  if (uKind == 1) a = pow(max(0.0, 1.0 - r), 1.6);
  if (uKind == 2) a = smoothstep(1.0, 1.0 - soft, r);
  a *= uColor.a; if (a < 0.003) discard; color = vec4(uColor.rgb * a, a);
}`;
const KIND = { ring: 0, shadow: 1, dot: 2, line: 3 };

function program(gl, vertex, fragment) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(p, shader); gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Шейдер не собрался: ${gl.getProgramInfoLog(p)}`);
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i += 1) { const { name } = gl.getActiveUniform(p, i); uniforms[name] = gl.getUniformLocation(p, name); }
  return { p, uniforms };
}

/** Пластина со скруглёнными углами: x от −w/2 до w/2, y от 0 до h, лицом к +Z. У боков и спины u = −1. */
export function slabVertices(width, height) {
  const outline = [], r = Math.min(RADIUS, height / 3), z = THICKNESS / 2, out = [];
  for (const [cx, cy, from] of [[width / 2 - r, height - r, 0], [r - width / 2, height - r, 1], [r - width / 2, r, 2], [width / 2 - r, r, 3]]) {
    for (let i = 0; i <= CORNER; i += 1) { const a = (from + i / CORNER) * (Math.PI / 2); outline.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  }
  const front = ([x, y]) => out.push(x, y, z, 0, 0, 1, x / width + 0.5, 1 - y / height), back = ([x, y]) => out.push(x, y, -z, 0, 0, -1, -1, 0), side = ([x, y, nx, ny], s) => out.push(x, y, s * z, nx, ny, 0, -1, 0);
  const center = [0, height / 2];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    front(center); front(a); front(b); back(center); back(b); back(a);
    side(a, 1); side(a, -1); side(b, 1); side(b, 1); side(a, -1); side(b, -1);
  });
  return new Float32Array(out);
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export class Renderer {
  #gl; #slab; #mark; #quad; #meshes = new Map(); #faces = new Map(); #accent;

  /** @param {WebGL2RenderingContext} gl @param {string} accent цвет выделения и меток, #rrggbb */
  constructor(gl, accent) {
    this.#gl = gl; this.#accent = rgb(accent);
    this.#slab = program(gl, SLAB_VERTEX, SLAB_FRAGMENT); this.#mark = program(gl, MARK_VERTEX, MARK_FRAGMENT);
    this.#quad = this.#mesh(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), [2]);
  }

  #mesh(data, parts) {
    const gl = this.#gl, vao = gl.createVertexArray(), buffer = gl.createBuffer(), stride = parts.reduce((a, b) => a + b);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let offset = 0; parts.forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4); offset += size; });
    gl.bindVertexArray(null);
    return { vao, buffer, count: data.length / stride };
  }

  #slabFor(width, height) {
    const key = `${width}×${height}`; if (!this.#meshes.has(key)) this.#meshes.set(key, this.#mesh(slabVertices(width, height), [3, 3, 2]));
    return this.#meshes.get(key);
  }

  /** Текстура лица. Перерисовывается, когда меняется version. */
  #face({ id, version, paint }) {
    const gl = this.#gl; let face = this.#faces.get(id);
    if (!face) { face = { texture: gl.createTexture(), version: null }; this.#faces.set(id, face); }
    gl.bindTexture(gl.TEXTURE_2D, face.texture);
    if (face.version !== version) {
      face.version = version;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint()); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
  }

  /**
   * Рисует кадр.
   * @param {{framebuffer: WebGLFramebuffer|null, views: {projection: Float32Array, inverse: Float32Array, viewport: {x: number, y: number, width: number, height: number}}[]}} target
   * @param {{pose: object, base: {width: number, height: number}, scale: number, color: string, selected: boolean, standing: boolean, distance: number, face: {id: string, version: string, paint: () => HTMLCanvasElement}}[]} cards
   * @param {{kind: 'ring'|'dot'|'line', matrix: Float32Array}[]} marks
   */
  draw({ framebuffer, views }, cards, marks) {
    const gl = this.#gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const sorted = [...cards].sort((a, b) => b.distance - a.distance);   // полупрозрачное — от дальнего к ближнему
    for (const { projection, inverse, viewport } of views) {
      gl.viewport(viewport.x, viewport.y, viewport.width, viewport.height);
      const view = multiply(projection, inverse);
      gl.useProgram(this.#mark.p); gl.uniformMatrix4fv(this.#mark.uniforms.uView, false, view); gl.bindVertexArray(this.#quad.vao); gl.depthMask(false);
      for (const card of sorted) if (card.standing) this.#drawMark('shadow', matrix({ position: card.pose.position, rotation: turn(UP, 0) }, card.base.width * card.scale * 0.75), [0, 0, 0, 0.45]);
      for (const mark of marks) this.#drawMark(mark.kind, mark.matrix, [...this.#accent, 0.95]);
      gl.depthMask(true);
      const { p, uniforms } = this.#slab; gl.useProgram(p); gl.uniformMatrix4fv(uniforms.uView, false, view); gl.uniform3fv(uniforms.uAccent, this.#accent);
      for (const card of sorted) {
        const mesh = this.#slabFor(card.base.width, card.base.height);
        this.#face(card.face); gl.uniformMatrix4fv(uniforms.uModel, false, matrix(card.pose, card.scale));
        gl.uniform3fv(uniforms.uColor, rgb(card.color)); gl.uniform1f(uniforms.uSelected, card.selected ? 1 : 0); gl.uniform2f(uniforms.uSize, card.base.width, card.base.height);
        gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
      }
    }
    gl.bindVertexArray(null);
    this.#forget(new Set(cards.map((card) => card.face.id)));
  }

  #drawMark(kind, model, color) {
    const gl = this.#gl, { uniforms } = this.#mark;
    gl.uniformMatrix4fv(uniforms.uModel, false, model); gl.uniform4fv(uniforms.uColor, color); gl.uniform1i(uniforms.uKind, KIND[kind]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Освобождает текстуры карточек, которых больше нет. */
  #forget(alive) { for (const [id, { texture }] of this.#faces) if (!alive.has(id)) { this.#gl.deleteTexture(texture); this.#faces.delete(id); } }

  dispose() {
    const gl = this.#gl; this.#forget(new Set());
    for (const { vao, buffer } of [this.#quad, ...this.#meshes.values()]) { gl.deleteVertexArray(vao); gl.deleteBuffer(buffer); }
    gl.deleteProgram(this.#slab.p); gl.deleteProgram(this.#mark.p); this.#meshes.clear();
  }
}

/** Плоская полоска между двумя точками. */
export function lineMatrix(a, b) {
  const x = vec((b.x - a.x) / 2, (b.y - a.y) / 2, (b.z - a.z) / 2), size = Math.hypot(x.x, x.z) || 1, half = 0.004;
  return new Float32Array([x.x, x.y, x.z, 0, 0, 1, 0, 0, (-x.z / size) * half, 0, (x.x / size) * half, 0, a.x + x.x, a.y + x.y, a.z + x.z, 1]);
}
