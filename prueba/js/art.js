// Dibujos del juego: pollos con el trazo grueso de El Gallo, y el corral con sus colores.
export const C = { ink: '#2b2729', yellow: '#fef153', sun: '#fbe22f', purple: '#5d3eb0', deep: '#35217a', night: '#17102e', pink: '#ff3ea5', red: '#c52c4f', skin: '#efd69c', beak: '#f06674', neon: '#93f581' };
export const HORIZON = 146;
export const DUCKS = {
  comun:  { body: '#ffffff', wing: '#e4dcf7', tail: C.purple, comb: C.red, pts: 500, speed: 1 },
  rosado: { body: '#ff8fca', wing: '#ffc4e3', tail: C.red, comb: C.purple, pts: 1000, speed: 1.2 },
  dorado: { body: C.neon, wing: '#d6ffcc', tail: C.pink, comb: C.pink, pts: 2000, speed: 1.45 }, // radiactivo
};
/** Lienzo de w x h unidades del juego, pintado a k veces su tamaño. */
function sheet(w, h, k, paint) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const g = c.getContext('2d'); g.scale(k, k); g.lineJoin = g.lineCap = 'round'; paint(g); c.lw = w; c.lh = h; return c;
}
const path = (g, d, fill, line = 1.7) => { const p = new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (line) { g.strokeStyle = C.ink; g.lineWidth = line; g.stroke(p); } };
const PW = 48, PH = 46;
function pollo(g, c, frame) { // mira a la derecha
  const hit = frame === 'hit';
  path(g, 'M12 27C3 28 1 22 3 19C6 18 10 21 13 24C6 19 6 12 10 11C14 12 16 18 17 23Z', c.tail);
  path(g, 'M19 35L16 42M16 42L12.5 42.5M16 42L18.5 44M25 35L23 43M23 43L19.8 44M23 43L26 44.6', null, 1.8);
  path(g, 'M27.5 9C24 6 25.5 1.5 28.5 2C30.5 2.5 31 5 31 6C31.5 3 34.5 1.5 36 3.5C37 5.5 35.5 8 34.5 9.5Z', c.comb, 1.5);
  path(g, 'M27 8.5L37 8L36.2 27C35.5 34 28 37 21.5 36.5C14 36 10.5 31 11.5 26C16 27.5 24 25.5 26 19Z', c.body);
  path(g, 'M36.5 18.5C39.5 19.5 39.8 25 37.6 26.2C35.2 26 34.5 22 34.8 18.5Z', c.comb, 1.4);
  path(g, hit ? 'M35 12L46 9.5L38.5 14.5L45 19.5L35 18Z' : 'M35 12.5C38 11.8 42 14 46.5 15.2C42 17.6 38 18.6 35 17.6Z', C.beak, 1.5);
  if (!hit) path(g, 'M36 15.4L42.5 15.4', null, 0.9);
  g.fillStyle = c.body === C.neon ? '#ffffff' : C.neon; g.beginPath(); g.ellipse(31.6, 13.6, 3.3, 2.7, 0, 0, 7); g.fill();
  if (hit) path(g, 'M29.8 11.8L33.2 15.4M33.2 11.8L29.8 15.4', null, 1.5);
  else { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 13.4, 1.9, 2, 0, 0, 7); g.fill(); g.strokeStyle = C.ink; g.lineWidth = 1; g.stroke(); g.fillStyle = C.ink; g.beginPath(); g.arc(32.5, 13.5, 0.95, 0, 7); g.fill(); }
  const wing = { 0: 'M15 27C8 21 5 11 8 4C12 5 13 8 14 10C15 8 18 8 19 11C21 11 24 18 24 27C22 30 17 30 15 27Z', 1: 'M23 26C15 21 6 21 1 26C3 29 6 29 8 28.5C7 31 10 33 12.5 31.5C15 34 22 32 24 28Z', 2: 'M15 26C11 31 9 38 12 44C15 43 16.5 41 17 39.5C18.5 41 21 40 21.5 37.5C24 36 25 31 24 26C21 23 17 23 15 26Z' }[hit ? 0 : frame];
  path(g, wing, c.wing);
}
export function buildSprites(k) {
  const ducks = {};
  for (const [n, c] of Object.entries(DUCKS)) {
    const one = (f) => sheet(PW, PH, k, (g) => pollo(g, c, f));
    ducks[n] = { fly: [0, 1, 2, 1].map(one), hit: one('hit'), fall: sheet(PH, PW, k, (g) => { g.translate(PH, 0); g.rotate(Math.PI / 2); pollo(g, c, 'hit'); }) };
  }
  return { ducks };
}
/** Cambia los dibujos por imágenes propias: ver SKIN en config.js. */
export function applySkin(sprites, skin) {
  for (const [key, src] of Object.entries(skin || {})) {
    const keys = key.split('.'), last = keys.pop(), at = keys.reduce((o, i) => o?.[i], sprites);
    if (!at?.[last]) { console.warn('SKIN: no existe', key); continue; }
    const im = new Image(), old = at[last]; im.onload = () => { im.lw = old.lw; im.lh = old.lh; at[last] = im; }; im.src = src;
  }
}

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
/** Corral al amanecer. Capas ya pintadas: fondo y pasto de adelante. */
export function buildScene(w, h, k) {
  const r = rng(77);
  const back = sheet(w, h, k, (g) => {
    g.fillStyle = C.yellow; g.fillRect(0, 0, w, h);
    const sx = w * 0.5, sy = HORIZON - 4; // sol con rayos
    g.fillStyle = C.sun; for (let i = 0; i < 18; i++) { const a = Math.PI + (i * Math.PI) / 17.5, b = a + Math.PI / 36; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a) * 500, sy + Math.sin(a) * 500); g.lineTo(sx + Math.cos(b) * 500, sy + Math.sin(b) * 500); g.fill(); }
    const hill = (y, a, f, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, y - Math.sin(x / f + a) * 7 - Math.sin(x / (f * 0.43)) * 3); g.lineTo(w, h); g.fill(); };
    hill(HORIZON - 14, 1, 38, '#c9a8e8');
    // antena de la emisora
    const ax = w * 0.86, ay = HORIZON + 4; g.strokeStyle = C.purple; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(ax - 13, ay); g.lineTo(ax, 58); g.lineTo(ax + 13, ay); for (let i = 0; i < 5; i++) { const y0 = ay - i * 18, y1 = y0 - 18, q = (y) => (13 * (y - 58)) / (ay - 58); g.moveTo(ax - q(y0), y0); g.lineTo(ax + q(y1), y1); g.moveTo(ax + q(y0), y0); g.lineTo(ax - q(y1), y1); } g.stroke();
    g.fillStyle = C.pink; g.beginPath(); g.arc(ax, 55, 4, 0, 7); g.fill(); g.strokeStyle = C.pink; g.lineWidth = 2.4;
    for (const R of [11, 18]) for (const s of [0, Math.PI]) { g.beginPath(); g.arc(ax, 55, R, s - 0.7, s + 0.7); g.stroke(); }
    // gallinero
    const gx = w * 0.13, gy = HORIZON + 6; path(g, `M${gx - 27} ${gy}V${gy - 34}H${gx + 27}V${gy}Z`, C.pink, 2.2); path(g, `M${gx - 34} ${gy - 31}L${gx} ${gy - 60}L${gx + 34} ${gy - 31}Z`, C.purple, 2.2);
    path(g, `M${gx - 9} ${gy}V${gy - 16}A9 9 0 0 1 ${gx + 9} ${gy - 16}V${gy}Z`, C.night, 2.2); path(g, `M${gx} ${gy - 48}m-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0`, C.yellow, 2);
    hill(HORIZON + 4, 3, 52, C.purple);
    for (let x = 4; x < w; x += 19) path(g, `M${x} ${HORIZON + 26}V${HORIZON - 3}L${x + 4} ${HORIZON - 8}L${x + 8} ${HORIZON - 3}V${HORIZON + 26}Z`, '#ffffff', 1.6); // cerca
    path(g, `M0 ${HORIZON + 5}H${w}V${HORIZON + 10}H0Z`, '#ffffff', 1.6);
  });
  const front = sheet(w, h, k, (g) => {
    g.fillStyle = C.deep; g.fillRect(0, HORIZON + 26, w, h);
    const row = (base, H, col, step) => { for (let x = -4; x < w + 4; x += step) { const hh = H * (0.65 + r() * 0.5), lean = (r() - 0.5) * 7; path(g, `M${x} ${base}Q${x + 1} ${base - hh * 0.6} ${x + 3 + lean} ${base - hh}Q${x + 7} ${base - hh * 0.5} ${x + 8} ${base}Z`, col, 1.2); } };
    row(HORIZON + 30, 26, C.purple, 6); row(HORIZON + 34, 17, '#7a57d6', 7); row(HORIZON + 38, 9, C.neon, 9);
    g.fillStyle = C.deep; g.fillRect(0, HORIZON + 37, w, h);
    for (let i = 0; i < w / 9; i++) { g.fillStyle = r() > 0.5 ? C.yellow : C.pink; g.save(); g.translate(r() * w, HORIZON + 41 + r() * 6); g.rotate(r() * 3); g.fillRect(0, 0, 3, 1.2); g.restore(); }
  });
  return { back, front };
}
