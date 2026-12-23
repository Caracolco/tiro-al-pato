// Pixel art dibujado por código, sin antialias: formas -> cuadrícula -> contorno.
const INK = '#1d1533';
class Grid {
  constructor(w, h) { this.w = w; this.h = h; this.p = new Array(w * h).fill(null); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.p[y * this.w + x] = c; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.p[y * this.w + x]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  ell(cx, cy, rx, ry, c, rot = 0) {
    const s = Math.sin(rot), k = Math.cos(rot);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = dx * k + dy * s, v = -dx * s + dy * k;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1) this.set(x, y, c);
    }
    return this;
  }
  poly(pts, c) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      let inside = false; const px = x + 0.5, py = y + 0.5;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) this.set(x, y, c);
    }
    return this;
  }
  outline(c = INK) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) add.push([x, y]);
    add.forEach(([x, y]) => this.set(x, y, c));
    return this;
  }
  canvas() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    const g = c.getContext('2d');
    this.p.forEach((v, i) => { if (v) { g.fillStyle = v; g.fillRect(i % this.w, Math.floor(i / this.w), 1, 1); } });
    return c;
  }
}

export const DUCKS = {
  comun:  { body: '#7a4a2b', dark: '#55301f', belly: '#f3e6c8', head: '#0f7a5a', wing: '#4bb3c9', tip: '#e9f7f2', pts: 500, speed: 1 },
  rosado: { body: '#d83a78', dark: '#96205a', belly: '#ffd0dc', head: '#a3225f', wing: '#ff86ac', tip: '#fff0f4', pts: 1000, speed: 1.25 },
  dorado: { body: '#f2b21b', dark: '#b06f10', belly: '#fff3b8', head: '#d98a0c', wing: '#ffe06a', tip: '#ffffff', pts: 2000, speed: 1.6 },
};
function duckGrid(c, frame) {
  const g = new Grid(36, 32);
  g.poly([[9, 15], [1, 11], [3, 16], [1, 19], [10, 20]], c.dark);            // cola
  g.ell(16, 18, 9, 5.2, c.body, -0.12);
  g.ell(17, 20.6, 7, 2.6, c.belly, -0.1);
  g.poly([[21, 14], [26, 9], [29, 13], [24, 19]], c.head);                   // cuello
  g.rect(23, 14, 3, 1, '#ffffff').rect(22, 15, 3, 1, '#ffffff');
  g.ell(27.5, 10, 4, 3.8, c.head);
  g.rect(31, 10, 4, 1, '#ffb52e').rect(31, 11, 4, 1, '#ff8a1f').rect(31, 12, 2, 1, '#ff8a1f');
  if (frame === 'hit') { g.rect(27, 7, 4, 4, '#ffffff').rect(28, 8, 2, 2, INK); g.rect(32, 9, 3, 1, '#ffb52e').rect(31, 13, 3, 1, '#ff8a1f').rect(31, 11, 4, 2, null); }
  else g.rect(28, 8, 2, 3, '#ffffff').rect(29, 9, 1, 2, INK);
  if (frame === 0 || frame === 'hit') { g.poly([[12, 17], [6, 2], [12, 4], [20, 15]], c.wing).poly([[6, 2], [12, 4], [13, 7], [8, 7]], c.tip); }
  if (frame === 1) { g.poly([[12, 14], [2, 12], [5, 17], [18, 19]], c.wing).poly([[2, 12], [6, 13], [7, 17], [5, 17]], c.tip); }
  if (frame === 2) { g.poly([[11, 16], [7, 29], [13, 27], [19, 17]], c.wing).poly([[7, 29], [13, 27], [14, 24], [8, 25]], c.tip); }
  return g.outline();
}
function fallGrid(c) { // cabeza abajo
  const src = duckGrid(c, 'hit'), g = new Grid(32, 36);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 36; x++) g.set(31 - y, x, src.get(x, y));
  return g;
}
function dogGrid(mood) { // sabueso asomado entre el pasto
  const g = new Grid(56, 46), A = '#b5682c', B = '#6b3518', C = '#f6e3c0', R = '#d8322f';
  g.ell(28, 46, 15, 13, A).ell(28, 47, 8, 11, C);                              // pecho
  g.rect(18, 33, 20, 3, R).rect(27, 35, 3, 3, '#ffd23e');                      // collar
  g.ell(28, 17, 12, 12, A).ell(28, 9, 8, 4, A);                                // cabeza
  g.poly([[18, 8], [11, 12], [8, 26], [13, 31], [18, 25]], B).poly([[38, 8], [45, 12], [48, 26], [43, 31], [38, 25]], B); // orejas
  g.poly([[26, 5], [30, 5], [31, 18], [25, 18]], C);
  g.ell(28, 25, 10, 7.5, C).ell(28, 19.5, 4, 2.6, INK).rect(26, 18, 2, 1, '#ffffff');
  if (mood === 'laugh') {
    [[20, 13], [31, 13]].forEach(([x, y]) => g.rect(x + 1, y, 3, 1, INK).rect(x, y + 1, 1, 1, INK).rect(x + 4, y + 1, 1, 1, INK));
    g.poly([[20, 24], [36, 24], [33, 32], [23, 32]], INK).rect(22, 24, 12, 2, '#ffffff').ell(28, 31, 4, 2.5, '#ef5a6f');
    g.ell(20, 39, 4.5, 3.5, A).ell(36, 39, 4.5, 3.5, A);
  } else {
    [[21, 11], [31, 11]].forEach(([x, y]) => g.rect(x, y, 4, 5, '#ffffff').rect(x + 1, y + 2, 2, 3, INK));
    g.rect(28, 22, 1, 4, INK).rect(23, 27, 10, 1, INK).rect(22, 26, 1, 1, INK).rect(33, 26, 1, 1, INK);
  }
  return g.outline();
}
export function buildSprites() {
  const ducks = {};
  for (const [k, c] of Object.entries(DUCKS)) ducks[k] = { fly: [0, 1, 2, 1].map((f) => duckGrid(c, f).canvas()), hit: duckGrid(c, 'hit').canvas(), fall: fallGrid(c).canvas() };
  return { ducks, dog: { laugh: dogGrid('laugh').canvas(), proud: dogGrid('proud').canvas() } };
}

/** Cambia los dibujos por imágenes propias: ver SKIN en config.js. */
export function applySkin(sprites, skin) {
  for (const [path, src] of Object.entries(skin || {})) {
    const keys = path.split('.'), last = keys.pop(), at = keys.reduce((o, k) => o?.[k], sprites);
    if (!at?.[last]) { console.warn('SKIN: no existe', path); continue; }
    const im = new Image(); im.onload = () => { at[last] = im; }; im.src = src;
  }
}

export const HORIZON = 146;
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

/** Campo de caza. Devuelve capas ya pintadas para ancho w. */
export function buildScene(w, h) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const [back, g] = mk(), [front, f] = mk(), r = rng(77);
  const dot = (c, x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
  const disc = (c, cx, cy, R, col) => { for (let y = -R; y <= R; y++) { const k = Math.round(Math.sqrt(R * R - y * y)); dot(c, cx - k, cy + y, k * 2, 1, col); } };
  dot(g, 0, 0, w, h, '#5fb8ff');
  const cloud = (x, y, s) => { [[0, 0, 7], [10, -4, 9], [22, -1, 8], [32, 2, 5]].forEach(([a, b, R]) => disc(g, x + a * s, y + b * s, Math.round(R * s), '#ffffff')); dot(g, x - 7 * s, y + 3 * s, 45 * s, 5 * s, '#ffffff'); dot(g, x - 4 * s, y + 6 * s, 38 * s, 2, '#c6e6ff'); };
  cloud(w * 0.33, 44, 0.8); cloud(w * 0.63, 28, 1); cloud(w * 0.86, 62, 0.65);
  for (let x = 0; x < w; x++) { const y = 15 + Math.sin(x / 31) * 7 + Math.sin(x / 13) * 2; dot(g, x, HORIZON - y, 1, y + 30, '#3f9d6b'); dot(g, x, HORIZON - y, 1, 2, '#6cc487'); }
  // follaje: discos con hojas claras arriba y oscuras abajo
  const leaves = (blobs) => {
    blobs.forEach(([x, y, R]) => disc(g, x, y, R + 1, '#0d3b2a'));
    blobs.forEach(([x, y, R]) => disc(g, x, y, R, '#1c7a3a'));
    blobs.forEach(([x, y, R]) => { for (let i = 0; i < R * 5; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * (R - 2), lx = x + Math.cos(a) * q, ly = y + Math.sin(a) * q; const up = Math.sin(a) * q < R * 0.1; dot(g, lx, ly, 3, 1, up ? '#5cc244' : '#12562f'); dot(g, lx + 1, ly - 1, 1, 1, up ? '#8fe05a' : '#12562f'); } });
  };
  // árbol
  const tx = w * 0.13;
  for (let y = 66; y < HORIZON + 8; y++) { const k = 4 + Math.max(0, y - 130) * 0.25; dot(g, tx - k - 1, y, k * 2 + 2, 1, '#3a1d12'); dot(g, tx - k, y, k * 2, 1, '#8a4b22'); dot(g, tx - k, y, 2, 1, '#c07a3a'); if (y % 7 < 3) dot(g, tx + 1, y, 1, 1, '#5c2f16'); }
  for (let i = 0; i < 22; i++) { dot(g, tx + 3 + i, 96 - i * 0.8, 2, 4, '#3a1d12'); dot(g, tx + 3 + i, 97 - i * 0.8, 2, 2, '#8a4b22'); }
  leaves([[tx - 20, 62, 15], [tx + 18, 60, 16], [tx, 44, 19], [tx - 9, 66, 14], [tx + 8, 70, 11], [tx + 30, 78, 9]]);
  // arbusto
  const bx = w * 0.88; leaves([[bx - 16, HORIZON - 6, 13], [bx + 16, HORIZON - 5, 14], [bx, HORIZON - 15, 16]]);
  // suelo y pasto alto: tapa la salida de los patos y al perro
  dot(f, 0, HORIZON + 26, w, h, '#a8652b');
  for (let i = 0; i < w * 1.2; i++) dot(f, r() * w, HORIZON + 34 + r() * 30, 2 + r() * 3, 1, r() > 0.5 ? '#c98644' : '#7f4419');
  const row = (base, H, cols, step) => { for (let x = -2; x < w + 2; x += step) { const hh = H * (0.6 + r() * 0.5), lean = (r() - 0.5) * 5, c = cols[Math.floor(r() * cols.length)]; for (let y = 0; y < hh; y++) dot(f, x + lean * (y / hh) ** 2, base - y, y < hh * 0.55 ? 3 : y < hh * 0.85 ? 2 : 1, 1, c); } };
  row(HORIZON + 26, 27, ['#14602f', '#1c7a3a'], 2);
  row(HORIZON + 30, 21, ['#2f9e3c', '#1c7a3a', '#49b83f'], 2);
  row(HORIZON + 33, 12, ['#8fe05a', '#49b83f', '#5cc244'], 3);
  return { back, front };
}
