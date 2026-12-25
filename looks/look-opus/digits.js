// The numbers: our own ten digits, each a few strokes in a box 30 by 44.
// Red holds the digit, green the dark edge around it.

const STROKES = [
  'M10 0H20Q30 0 30 10V34Q30 44 20 44H10Q0 44 0 34V10Q0 0 10 0Z',
  'M6 8L17 0V44',
  'M0 10Q0 0 10 0H20Q30 0 30 10V13Q30 19 24 23L4 36Q0 39 0 44H30',
  'M0 7Q2 0 10 0H20Q30 0 30 9V13Q30 21 22 21H11M22 21Q30 21 30 29V34Q30 44 20 44H10Q2 44 0 37',
  'M22 44V0L0 29V32H31',
  'M28 0H3V19H20Q30 19 30 29V34Q30 44 20 44H10Q2 44 0 38',
  'M26 0H12Q0 0 0 12V34Q0 44 10 44H20Q30 44 30 34V28Q30 18 20 18H1',
  'M0 0H30L11 44',
  'M10 0H20Q28 0 28 7V14Q28 21 20 21H10Q2 21 2 14V7Q2 0 10 0ZM10 21H20Q30 21 30 30V35Q30 44 20 44H10Q0 44 0 35V30Q0 21 10 21Z',
  'M4 44H18Q30 44 30 32V10Q30 0 20 0H10Q0 0 0 10V16Q0 26 10 26H29',
];
export const CELL = { w: 56, h: 72, pad: 13 };

export function digits(gl) {
  const c = document.createElement('canvas'), k = 2;
  c.width = 1120; c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  STROKES.forEach((d, i) => {
    g.setTransform(k, 0, 0, k, (i * CELL.w + CELL.pad) * k, 14 * k);
    const p = new Path2D(d);
    g.strokeStyle = '#0f0'; g.lineWidth = 16.5; g.stroke(p);
    g.strokeStyle = '#f00'; g.lineWidth = 8.5; g.stroke(p);
  });
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
