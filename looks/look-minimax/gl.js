// Plain WebGL2 helpers: programs, instanced layers, render targets, and the
// two textures this look draws with (a tileable noise, a sheet of letters),
// both made here in code.

export function createProgram(gl, vsSrc, fsSrc, name) {
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
      throw new Error(`shader ${name}: ${log}\n${lines}`);
    }
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link ${name}: ${gl.getProgramInfoLog(p)}`);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name);
  }
  return { p, u, name };
}

let quad = null;
// The corner every layer shares: (0,0) (1,0) (0,1) (1,1), drawn as a strip.
export function quadBuffer(gl) {
  if (!quad) {
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  }
  return quad;
}

// A layer of instances drawn with one program. layout: [floats per instance]
// from location 1 up (location 0 keeps the shared quad corner, and layout[0]
// is the space its data takes, so that push() and the layers agree).
// All are per-instance. data is refilled every frame.
export function createLayer(gl, layout, max) {
  const stride = layout.reduce((a, b) => a + b, 0);
  const data = new Float32Array(max * stride);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer(gl));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  let off = 0;
  // location 0 is the quad's corner, shared by every layer; the rest are ours
  for (let loc = 1; loc <= layout.length; loc++) {
    const size = layout[loc - 1];
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4);
    gl.vertexAttribDivisor(loc, 1);
    off += size;
  }
  gl.bindVertexArray(null);
  return {
    data, stride, max, count: 0, vao, buf,
    draw() {
      if (!this.count) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, this.count * stride);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
      gl.bindVertexArray(null);
    },
  };
}

export function createTarget(gl, w, h, hdr) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fbo, w, h };
}

// Tileable noise, four channels: R big soft clouds, G medium, B ridged
// filaments, A fine grain. Always the same: from a fixed sequence.
export function makeNoise(size = 512) {
  let seed = 0x2f6e2b1;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const chan = new Float32Array(size * size);
  const out = new Uint8Array(size * size * 4);
  const base = [4, 8, 4, 32];
  for (let c = 0; c < 4; c++) {
    chan.fill(0);
    let amp = 1;
    for (let o = 0; o < 6; o++) {
      const P = base[c] << o;
      if (P > size / 4) break;
      const lat = new Float32Array(P * P);
      for (let i = 0; i < lat.length; i++) lat[i] = rnd();
      const f = P / size;
      for (let y = 0; y < size; y++) {
        const fy = y * f, y0 = Math.floor(fy), ty = fy - y0, y1 = (y0 + 1) % P;
        const sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
        for (let x = 0; x < size; x++) {
          const fx = x * f, x0 = Math.floor(fx), tx = fx - x0, x1 = (x0 + 1) % P;
          const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
          const a = lat[y0 * P + x0], b = lat[y0 * P + x1], d = lat[y1 * P + x0], e = lat[y1 * P + x1];
          let v = a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy;
          if (c === 2) v = 1 - Math.abs(v * 2 - 1);
          chan[y * size + x] += v * amp;
        }
      }
      amp *= 0.5;
    }
    const sorted = Float32Array.from(chan).sort();
    const lo = sorted[Math.floor(chan.length * 0.02)], hi = sorted[Math.floor(chan.length * 0.98)];
    for (let i = 0; i < chan.length; i++) {
      const v = (chan[i] - lo) / (hi - lo);
      out[i * 4 + c] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  }
  return out;
}

// The letters and figures, drawn once into a texture with the browser's own
// canvas. R: the figure itself. G: the figure with a dark outline round it.
export function makeTextAtlas(gl) {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ ·+-%:';
  const px = 64, pad = 9, line = 7.5, W = 1024;
  const font = `800 ${px}px "Avenir Next", "Segoe UI", "Helvetica Neue", Roboto, "DejaVu Sans", Arial, sans-serif`;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const m = probe.measureText('0');
  const ascent = Math.ceil(m.actualBoundingBoxAscent);
  const rowH = px + pad * 2 + 4;
  let x = 0, y = 0;
  const glyphs = {};
  for (const ch of chars) {
    const w = Math.ceil(probe.measureText(ch).width);
    if (x + w + pad * 2 > W) { x = 0; y += rowH; }
    glyphs[ch] = { x: x + pad, y: y + pad, w: w + pad * 2, h: rowH, adv: probe.measureText(ch).width, shape: null };
    x += w + pad * 2;
  }
  // Two marks, drawn not typed: a smooth double ring, and a ring with teeth.
  const shapes = {
    '\u0001': (g, cx, cy) => { g.beginPath(); g.arc(cx, cy, 21, 0, 6.2832); g.stroke(); g.beginPath(); g.arc(cx, cy, 11, 0, 6.2832); g.stroke(); },
    '\u0002': (g, cx, cy) => {
      g.beginPath(); g.arc(cx, cy, 18, 0, 6.2832); g.stroke();
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.2832, w = 0.17;
        g.moveTo(cx + Math.cos(a - w) * 17, cy + Math.sin(a - w) * 17);
        g.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30);
        g.lineTo(cx + Math.cos(a + w) * 17, cy + Math.sin(a + w) * 17);
        g.closePath();
      }
      g.fill();
    },
  };
  const shapeLine = 5;
  for (const key of Object.keys(shapes)) {
    glyphs[key] = { x: x + pad, y: y + pad, w: px + pad * 2, h: rowH, adv: px, shape: key };
    x += px + pad * 2;
  }
  let H = 256;
  while (H < y + rowH) H *= 2;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const draw = (stroke) => {
    g.clearRect(0, 0, W, H);
    g.font = font; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = line;
    g.fillStyle = '#fff'; g.strokeStyle = '#fff';
    for (const ch of chars) {
      const q = glyphs[ch];
      if (stroke) { g.strokeText(ch, q.x, q.y + ascent); g.fillText(ch, q.x, q.y + ascent); } else g.fillText(ch, q.x, q.y + ascent);
    }
    for (const key of Object.keys(shapes)) {
      const q = glyphs[key];
      g.lineWidth = stroke ? shapeLine + line : shapeLine;
      shapes[key](g, q.x + px / 2, q.y + ascent * 0.5);
    }
    return g.getImageData(0, 0, W, H).data;
  };
  const fill = draw(false), edge = draw(true);
  const tex = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { tex[i * 4] = fill[i * 4 + 3]; tex[i * 4 + 1] = edge[i * 4 + 3]; tex[i * 4 + 3] = 255; }
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, tex);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  // size: em in texture px; cap: the figures' height from the base line; metrics for centring
  return { tex: t, glyphs, px, ascent, W, H };
}
