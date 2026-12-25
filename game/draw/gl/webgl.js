// The little of WebGL2 the battle needs: programs, targets, instanced quads.
//
//   program(vs, fs) -> {use({name: value})}   starts to compile; checked()
//                                             throws if any did not
//   target(w, h, how) -> {fb, tex, all, w, h, mip(), drop()}
//   into(target)      what is drawn next goes there; into(null, w, h) the canvas
//   full()            one triangle over the whole target
//   quads(n, most)    a list of instanced quads, each `n` vec4s
//   blend('off' | 'over' | 'add')             over is premultiplied

export function webgl(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || gl.isContextLost()) throw Object.assign(new Error('No WebGL2 here.'), { missing: true });
  const float = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  gl.disable(gl.DEPTH_TEST);

  // All are asked for before any is waited for, so that a browser can compile
  // them side by side.
  const asked = [];
  function program(vs, fs) {
    const p = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, body]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, `#version 300 es\nprecision highp float;\nprecision highp int;\n${body}`);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    let u = null;
    function check() {
      if (u) return;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const said = [...shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)].filter(Boolean).join('\n');
        throw new Error(`A shader does not compile:\n${said}`);
      }
      u = {};
      let unit = 0;
      gl.useProgram(p);
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const info = gl.getActiveUniform(p, i), name = info.name.replace('[0]', '');
        const at = gl.getUniformLocation(p, info.name);
        if (info.type === gl.SAMPLER_2D) { gl.uniform1i(at, unit); u[name] = { tex: unit++ }; } else u[name] = { at, type: info.type };
      }
    }
    asked.push(check);
    // use({name: value}): numbers, arrays, or textures for samplers. A name
    // the shader does not use is passed over.
    function use(values) {
      check();
      gl.useProgram(p);
      for (const k in values) {
        const it = u[k], v = values[k];
        if (!it) continue;
        if (it.tex !== undefined) { gl.activeTexture(gl.TEXTURE0 + it.tex); gl.bindTexture(gl.TEXTURE_2D, v); } else if (it.type === gl.FLOAT) gl.uniform1f(it.at, v);
        else if (it.type === gl.FLOAT_VEC2) gl.uniform2fv(it.at, v);
        else if (it.type === gl.FLOAT_VEC3) gl.uniform3fv(it.at, v);
        else gl.uniform4fv(it.at, v);
      }
    }
    return { use };
  }
  const checked = () => { for (const check of asked) check(); };

  function target(w, h, { hdr = true, count = 1, mips = false, repeat = false } = {}) {
    const fb = gl.createFramebuffer(), tex = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    for (let i = 0; i < count; i++) {
      const t = gl.createTexture();
      tex.push(t);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, hdr && float ? gl.RGBA16F : gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    }
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return {
      fb, tex: tex[0], all: tex, w, h,
      mip() { for (const t of tex) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } },
      drop() { gl.deleteFramebuffer(fb); for (const t of tex) gl.deleteTexture(t); },
    };
  }

  function into(t, w = t?.w, h = t?.h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, w, h);
  }

  const blank = gl.createVertexArray();
  const full = () => { gl.bindVertexArray(blank); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // `vec4s` vec4 attributes for each quad, at places 0, 1, 2... One more than
  // `most` is not drawn.
  function quads(vec4s, most) {
    const data = new Float32Array(most * vec4s * 4), vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < vec4s; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, vec4s * 16, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    let n = 0;
    return {
      clear() { n = 0; },
      add(...v) { if (n < most) { data.set(v, n * vec4s * 4); n++; } },
      send() { if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * vec4s * 4); } },
      draw() { if (n) { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } },
    };
  }

  function blend(how) {
    if (how === 'off') return gl.disable(gl.BLEND);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, how === 'add' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
  }
  return { gl, program, checked, target, into, full, quads, blend };
}
