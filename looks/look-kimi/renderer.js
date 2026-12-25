import {
  FULLSCREEN_VERTEX, BACKGROUND_FRAGMENT,
  PLANET_VERTEX, PLANET_FRAGMENT, SHIP_VERTEX, SHIP_FRAGMENT,
  SHOT_VERTEX, SHOT_FRAGMENT, EXPLOSION_VERTEX, EXPLOSION_FRAGMENT,
  BLOOM_FRAGMENT, COMPOSITE_FRAGMENT,
} from './shaders.js';

const TAU = Math.PI * 2;
const SIDE = { neutral: 0, blue: 1, red: 2 };
const COLOUR = { neutral: '#a4adbb', blue: '#35d9ff', red: '#ff6445' };

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log || 'Shader compilation failed');
  }
  return shader;
}

function program(gl, vertex, fragment) {
  const result = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, vertex);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(result, vs);
  gl.attachShader(result, fs);
  gl.linkProgram(result);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result) || 'Shader link failed');
  return result;
}

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function ownerMark(ctx, owner, x, y, radius) {
  ctx.strokeStyle = COLOUR[owner];
  ctx.fillStyle = COLOUR[owner];
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
  if (owner === 'blue') {
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, radius - 4, 0, TAU);
    ctx.stroke();
  } else if (owner === 'red') {
    for (let i = 0; i < 6; i++) {
      const angle = i * TAU / 6;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle - 0.18) * radius, y + Math.sin(angle - 0.18) * radius);
      ctx.lineTo(x + Math.cos(angle) * (radius + 7), y + Math.sin(angle) * (radius + 7));
      ctx.lineTo(x + Math.cos(angle + 0.18) * radius, y + Math.sin(angle + 0.18) * radius);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });
    if (!this.gl) throw new Error('WebGL2 is required for this look');
    const gl = this.gl;
    this.view = [0, 0, 1280, 720];
    this.backgroundDirty = true;
    this.programs = {
      background: program(gl, FULLSCREEN_VERTEX, BACKGROUND_FRAGMENT),
      planet: program(gl, PLANET_VERTEX, PLANET_FRAGMENT),
      ship: program(gl, SHIP_VERTEX, SHIP_FRAGMENT),
      shot: program(gl, SHOT_VERTEX, SHOT_FRAGMENT),
      explosion: program(gl, EXPLOSION_VERTEX, EXPLOSION_FRAGMENT),
      bloom: program(gl, FULLSCREEN_VERTEX, BLOOM_FRAGMENT),
      composite: program(gl, FULLSCREEN_VERTEX, COMPOSITE_FRAGMENT),
    };
    this.fullVao = gl.createVertexArray();
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.objects = {
      planet: this.makeObject(this.programs.planet, [3, 4, 4]),
      ship: this.makeObject(this.programs.ship, [3, 4]),
      shot: this.makeObject(this.programs.shot, [4, 4]),
      explosion: this.makeObject(this.programs.explosion, [4, 4]),
    };
    this.overlay = document.createElement('canvas');
    this.ctx = this.overlay.getContext('2d');
    this.overlayTexture = this.makeTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  }

  makeObject(shader, sizes) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const instances = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    const stride = sizes.reduce((sum, size) => sum + size, 0) * 4;
    let offset = 0;
    sizes.forEach((size, index) => {
      const location = index + 1;
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(location, 1);
      offset += size * 4;
    });
    gl.bindVertexArray(null);
    return { vao, instances, shader };
  }

  makeTexture() {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  makeTarget(width, height) {
    const gl = this.gl;
    const texture = this.makeTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete render target');
    return { texture, framebuffer, width, height };
  }

  freeTarget(target) {
    if (!target) return;
    this.gl.deleteTexture(target.texture);
    this.gl.deleteFramebuffer(target.framebuffer);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (this.canvas.width === width && this.canvas.height === height && this.scene) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.overlay.width = width;
    this.overlay.height = height;
    this.freeTarget(this.scene);
    this.freeTarget(this.background);
    this.freeTarget(this.bloomA);
    this.freeTarget(this.bloomB);
    this.scene = this.makeTarget(width, height);
    this.background = this.makeTarget(width, height);
    const bloomWidth = Math.min(640, Math.max(1, Math.round(width / 2)));
    const bloomHeight = Math.min(360, Math.max(1, Math.round(height / 2)));
    this.bloomA = this.makeTarget(bloomWidth, bloomHeight);
    this.bloomB = this.makeTarget(bloomWidth, bloomHeight);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.backgroundDirty = true;
  }

  look(x, y, width) {
    this.view = [x, y, width, width * 720 / 1280];
    this.backgroundDirty = true;
  }

  uniforms(shader, values) {
    const gl = this.gl;
    gl.useProgram(shader);
    for (const [name, value] of Object.entries(values)) {
      const location = gl.getUniformLocation(shader, name);
      if (location === null) continue;
      if (typeof value === 'number') gl.uniform1f(location, value);
      else if (value.length === 2) gl.uniform2fv(location, value);
      else gl.uniform4fv(location, value);
    }
  }

  drawInstances(object, data) {
    const gl = this.gl;
    const stride = object === this.objects.planet ? 11 : object === this.objects.ship ? 7 : 8;
    const values = data.length ? data : new Float32Array(stride).fill(-10000);
    gl.bindVertexArray(object.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, object.instances);
    gl.bufferData(gl.ARRAY_BUFFER, values, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.max(1, values.length / stride));
  }

  drawBackground() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.background.framebuffer);
    gl.viewport(0, 0, this.background.width, this.background.height);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.fullVao);
    this.uniforms(this.programs.background, { uView: this.view, uResolution: [this.canvas.width, this.canvas.height] });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.backgroundDirty = false;
  }

  drawOverlay(state, effects) {
    const ctx = this.ctx;
    const sx = this.canvas.width / 1280;
    const sy = this.canvas.height / 720;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    const scale = 1280 / this.view[2];
    ctx.translate(-this.view[0] * scale, -this.view[1] * scale);
    ctx.scale(scale, scale);
    const counts = state.planets.map(() => ({ blue: 0, red: 0, neutral: 0 }));
    for (const ship of state.ships) if (ship.planet !== null) counts[ship.planet][ship.side]++;
    for (const planet of state.planets) {
      const own = counts[planet.id][planet.owner];
      let attacker = null;
      let attackerCount = 0;
      for (const side of ['blue', 'red', 'neutral']) {
        if (side !== planet.owner && counts[planet.id][side] > attackerCount) {
          attacker = side;
          attackerCount = counts[planet.id][side];
        }
      }
      const lines = attacker ? [{ value: own, colour: '#f4fbff', y: -14 }, { value: attackerCount, colour: COLOUR[attacker], y: 15 }] : [{ value: own, colour: '#f4fbff', y: 0 }];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 26px Arial, sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(2, 5, 13, 0.94)';
      for (const line of lines) {
        ctx.strokeText(String(line.value), planet.x, planet.y + line.y);
        ctx.fillStyle = line.colour;
        ctx.fillText(String(line.value), planet.x, planet.y + line.y);
      }
      if (planet.owner !== 'neutral') {
        const capacity = 15 * planet.size;
        const full = own >= capacity;
        const pip = 8;
        const gap = 4;
        const width = planet.size * pip + (planet.size - 1) * gap + 12;
        const y = planet.y + planet.radius + 34;
        ctx.save();
        ctx.translate(planet.x, y);
        ctx.scale(1 / scale, 1 / scale);
        roundedRect(ctx, -width / 2, -8, width, 16, 8);
        ctx.fillStyle = 'rgba(2, 7, 16, 0.82)';
        ctx.fill();
        ctx.strokeStyle = COLOUR[planet.owner];
        ctx.lineWidth = 1.3;
        ctx.stroke();
        for (let i = 0; i < planet.size; i++) {
          const x = -width / 2 + 6 + pip / 2 + i * (pip + gap);
          ctx.beginPath();
          ctx.arc(x, 0, 3.1, 0, TAU);
          ctx.fillStyle = full ? COLOUR[planet.owner] : '#e6f8ff';
          ctx.fill();
        }
        ctx.restore();
      }
    }
    for (const event of effects.captures) {
      const age = state.tick - event.tick;
      if (age > 100) continue;
      const planet = state.planets[event.planet];
      const fade = Math.min(1, age / 10) * Math.min(1, (100 - age) / 25);
      ctx.globalAlpha = fade;
      ctx.font = '800 26px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const y = planet.y - planet.radius - 34;
      const text = 'WORLD TAKEN';
      const width = ctx.measureText(text).width + 30;
      ctx.save();
      ctx.translate(planet.x, y);
      ctx.scale(1 / scale, 1 / scale);
      roundedRect(ctx, -width / 2, -18, width, 36, 6);
      ctx.fillStyle = 'rgba(3, 8, 18, 0.88)';
      ctx.fill();
      ctx.strokeStyle = COLOUR[event.to];
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f5fbff';
      ctx.fillText(text, 0, 1);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    if (this.view[2] === 1280) this.drawCornerCounts(ctx, state);
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.overlay);
  }

  drawCornerCounts(ctx, state) {
    const panel = (side, x, align) => {
      const y = 22, width = 272, height = 90;
      ctx.save();
      ctx.beginPath();
      if (side === 'blue') {
        ctx.moveTo(x + 12, y); ctx.lineTo(x + width, y); ctx.lineTo(x + width - 12, y + height); ctx.lineTo(x, y + height); ctx.lineTo(x, y + 12);
      } else {
        ctx.moveTo(x, y); ctx.lineTo(x + width - 12, y); ctx.lineTo(x + width, y + 12); ctx.lineTo(x + width, y + height); ctx.lineTo(x + 12, y + height);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(3, 8, 20, 0.78)';
      ctx.fill();
      ctx.strokeStyle = COLOUR[side];
      ctx.globalAlpha = 0.58;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const iconX = side === 'blue' ? x + 35 : x + width - 35;
      ownerMark(ctx, side, iconX, y + 45, 13);
      const ships = state.ships.filter((ship) => ship.side === side).length;
      const worlds = state.planets.filter((planet) => planet.owner === side).length;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      const textX = side === 'blue' ? x + 65 : x + width - 65;
      ctx.font = '700 26px Arial, sans-serif';
      ctx.fillStyle = COLOUR[side];
      ctx.fillText(side === 'blue' ? 'YOU' : 'RIVAL', textX, y + 27);
      ctx.font = '800 38px Arial, sans-serif';
      ctx.fillStyle = '#f3f9ff';
      ctx.fillText(String(ships), textX, y + 61);
      const numberWidth = ctx.measureText(String(ships)).width;
      ctx.font = '700 26px Arial, sans-serif';
      ctx.fillStyle = '#a7b7cb';
      const worldX = side === 'blue' ? textX + numberWidth + 18 : textX - numberWidth - 18;
      ctx.fillText(`${worlds}W`, worldX, y + 64);
      ctx.restore();
    };
    panel('blue', 24, 'left');
    panel('red', 984, 'right');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 26px Arial, sans-serif';
    ctx.fillStyle = 'rgba(195, 215, 235, 0.70)';
    ctx.fillText('F L E E T S', 640, 40);
    if (state.over) {
      ctx.font = '800 30px Arial, sans-serif';
      ctx.fillStyle = state.over.winner === 'blue' ? COLOUR.blue : COLOUR.red;
      ctx.fillText(`${state.over.winner?.toUpperCase() || 'NO SIDE'} HOLDS THE SECTOR`, 640, 675);
    }
  }

  render(state, effects) {
    this.resize();
    const gl = this.gl;
    if (this.backgroundDirty) this.drawBackground();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.background.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.framebuffer);
    gl.blitFramebuffer(0, 0, this.canvas.width, this.canvas.height, 0, 0, this.canvas.width, this.canvas.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.framebuffer);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const planets = new Float32Array(state.planets.length * 11);
    let at = 0;
    for (const planet of state.planets) {
      const capture = effects.captures.findLast((event) => event.planet === planet.id);
      const captureAge = capture ? state.tick - capture.tick : 9999;
      const shield = planet.shield ? SIDE[planet.shield.side] : 0;
      planets.set([
        planet.x, planet.y, planet.radius,
        SIDE[planet.owner], planet.id, captureAge, shield,
        Math.max(0, planet.strength / planet.maxStrength), planet.size, planet.progress, 0,
      ], at);
      at += 11;
    }
    this.uniforms(this.programs.planet, { uView: this.view, uTick: state.tick });
    this.drawInstances(this.objects.planet, planets);

    const ships = new Float32Array(state.ships.length * 7);
    at = 0;
    for (const ship of state.ships) {
      ships.set([ship.x, ship.y, ship.heading, SIDE[ship.side], ship.id, ship.hp / 10, ship.planet === null ? 1 : 0], at);
      at += 7;
    }
    this.uniforms(this.programs.ship, { uView: this.view, uTick: state.tick });
    this.drawInstances(this.objects.ship, ships);

    gl.blendFunc(gl.ONE, gl.ONE);
    const shots = new Float32Array(effects.shots.length * 8);
    at = 0;
    for (const shot of effects.shots) {
      shots.set([shot.x, shot.y, shot.tx, shot.ty, SIDE[shot.side], state.tick - shot.tick, shot.ship, 0], at);
      at += 8;
    }
    this.uniforms(this.programs.shot, { uView: this.view });
    this.drawInstances(this.objects.shot, shots);

    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const explosions = new Float32Array(effects.explosions.length * 8);
    at = 0;
    for (const burst of effects.explosions) {
      explosions.set([burst.x, burst.y, 0, 0, SIDE[burst.side], state.tick - burst.tick, burst.capture || 0, burst.ship || burst.planet || 0], at);
      at += 8;
    }
    this.uniforms(this.programs.explosion, { uView: this.view });
    this.drawInstances(this.objects.explosion, explosions);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.framebuffer);
    gl.viewport(0, 0, this.bloomA.width, this.bloomA.height);
    gl.bindVertexArray(this.fullVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.texture);
    gl.useProgram(this.programs.bloom);
    gl.uniform1i(gl.getUniformLocation(this.programs.bloom, 'uTexture'), 0);
    gl.uniform2f(gl.getUniformLocation(this.programs.bloom, 'uDirection'), 1 / this.canvas.width, 0);
    gl.uniform1f(gl.getUniformLocation(this.programs.bloom, 'uExtract'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.framebuffer);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.texture);
    gl.uniform2f(gl.getUniformLocation(this.programs.bloom, 'uDirection'), 0, 1 / this.bloomA.height);
    gl.uniform1f(gl.getUniformLocation(this.programs.bloom, 'uExtract'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.drawOverlay(state, effects);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.programs.composite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomB.texture);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.overlayTexture);
    gl.uniform1i(gl.getUniformLocation(this.programs.composite, 'uScene'), 0);
    gl.uniform1i(gl.getUniformLocation(this.programs.composite, 'uBloom'), 1);
    gl.uniform1i(gl.getUniformLocation(this.programs.composite, 'uOverlay'), 2);
    gl.bindVertexArray(this.fullVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
