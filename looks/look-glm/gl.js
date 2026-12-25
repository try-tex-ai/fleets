// The little WebGL2 toolkit this look is drawn with: programs, buffers,
// instanced quads, render targets. Nothing here knows about the game.

export function createContext(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!gl) throw new Error('This look needs WebGL2, and this browser has none');
  return gl;
}

const numbered = (src) => src.split('\n').map((l, i) => `${String(i + 1).padStart(3)}  ${l}`).join('\n');

function compile(gl, type, src, name) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`${name} does not compile:\n${log}\n${numbered(src)}`);
  }
  return shader;
}

// A program and a map from a uniform's name to its location, so that
// setting one that does not exist is a no-op instead of an error.
export function program(gl, vertex, fragment, name) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vertex, `${name}.vert`));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fragment, `${name}.frag`));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw new Error(`${name} does not link:\n${log}`);
  }
  const at = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(p, i);
    at[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name);
  }
  return { p, at, name };
}

export function use(gl, prog) {
  gl.useProgram(prog.p);
  return prog.at;
}

export function buffer(gl, data, usage = gl.STATIC_DRAW) {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  return b;
}

export function subData(gl, target, array) {
  gl.bindBuffer(gl.ARRAY_BUFFER, target);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, array);
}

const CORNERS = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
const ORDER = new Uint16Array([0, 1, 2, 2, 1, 3]);

// One instanced quad: corner 0 is the quad's corner, and every other
// attribute is one value per instance. Returns the VAO and its buffers.
export function quadVAO(gl, instances) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const corner = buffer(gl, CORNERS);
  gl.enableVertexAttribArray(0);
  gl.bindBuffer(gl.ARRAY_BUFFER, corner);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const index = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ORDER, gl.STATIC_DRAW);
  const list = [];
  for (const { location, size, data } of instances) {
    const b = buffer(gl, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(location, 1);
    list.push({ location, size, buffer: b });
  }
  gl.bindVertexArray(null);
  return { vao, buffers: list };
}

export function drawQuads(gl, q, count, mode = gl.TRIANGLES) {
  if (count <= 0) return;
  gl.bindVertexArray(q.vao);
  gl.drawElementsInstanced(mode, 6, gl.UNSIGNED_SHORT, 0, count);
  gl.bindVertexArray(null);
}

export function drawFullscreen(gl) {
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

// A render target: a texture and a framebuffer over it. Half float when the
// browser can render to one, bytes otherwise.
export function makeTarget(gl, width, height, float = true) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const useFloat = float && gl.getExtension('EXT_color_buffer_float');
  gl.texImage2D(gl.TEXTURE_2D, 0, useFloat ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, tex, width: w, height: h, float: useFloat };
}

export function freeTarget(gl, t) {
  if (!t) return;
  gl.deleteFramebuffer(t.fb);
  gl.deleteTexture(t.tex);
}

export function bindTarget(gl, t) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
  if (t) gl.viewport(0, 0, t.width, t.height);
}

// Binds a texture to a unit and returns the unit, for a sampler uniform.
export function bindTexture(gl, unit, tex) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  return unit;
}

export function depthOf(gl) {
  return gl.getParameter(gl.DEPTH_BITS);
}
