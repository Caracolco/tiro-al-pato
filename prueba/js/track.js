// Reproduce la mira con fluidez aunque los datos lleguen a destiempo.
// Cada muestra trae la hora del celular: se dibuja un instante atrás, interpolando entre muestras,
// y ese instante se ajusta solo según lo irregular que esté la red.
const MIN = 18, MAX = 450, AHEAD = 45;

export class Track {
  constructor() { this.reset(); }
  reset() { this.q = []; this.offset = null; this.need = 40; this.delay = 40; this.gap = 17; this.at = 0; this.clock = -Infinity; }
  /** t: hora del celular (ms). now: hora de la pantalla (ms). */
  push(t, x, y, now) {
    const last = this.q[this.q.length - 1];
    if (last && Math.abs(t - last.t) > 3000) { this.reset(); return this.push(t, x, y, now); } // el celular volvió de una pausa
    if (last && t <= last.t) return; // llegó tarde: ya no sirve
    const d = now - t, dt = Math.min(1000, now - this.at) / 1000;
    this.offset = this.offset === null ? d : Math.min(this.offset + dt * 5, d);
    this.at = now;
    if (last) this.gap += (Math.min(80, t - last.t) - this.gap) * 0.1;
    const late = d - this.offset;
    this.need = Math.max(late, this.need - dt * 25); // sube de una, baja despacio
    this.q.push({ t, x, y });
    while (this.q.length > 60) this.q.shift();
  }
  /** Posición para este cuadro, o null si no hay datos. */
  sample(now, dt) {
    const { q } = this; if (!q.length) return null;
    const want = Math.max(MIN, Math.min(MAX, this.need + this.gap));
    this.delay += Math.max(-dt * 60, Math.min(dt * 250, want - this.delay)); // cambia de a poco para que no se note
    const t = (this.clock = Math.max(this.clock, now - this.offset - this.delay));
    while (q.length > 2 && q[1].t <= t) q.shift();
    const a = q[0], b = q[1];
    if (!b || t <= a.t) return { x: a.x, y: a.y };
    // si faltan datos, sigue un poquito el movimiento y espera
    const over = Math.max(0, t - b.t), u = over ? 1 + (AHEAD * (1 - Math.exp(-over / AHEAD))) / Math.max(12, b.t - a.t) * 0.6 : (t - a.t) / (b.t - a.t);
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }
}
