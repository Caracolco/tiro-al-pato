// Orientación del celular -> punto en la pantalla (0..1).
import { CORNER } from './config.js?v=2612231522';
const RAD = Math.PI / 180;

/** Dirección a la que apunta el borde superior del celular. No depende de cómo se gire la muñeca. */
export function direction(alpha, beta) {
  const a = alpha * RAD, b = beta * RAD;
  return { yaw: Math.atan2(Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a)) / RAD, pitch: Math.asin(Math.sin(b)) / RAD };
}
export const delta = (a, b) => ((a - b + 540) % 360) - 180;

export class Aimer {
  constructor() { this.zero = null; this.kx = DEFAULT.kx; this.ky = DEFAULT.ky; this.f = null; this.hist = []; }
  /** Filtro adaptable: quieto suaviza el pulso, rápido no agrega retraso. */
  feed(yaw, pitch, t) {
    if (!this.f) this.f = { yaw, pitch, t };
    const f = this.f, dy = delta(yaw, f.yaw), dp = pitch - f.pitch, dt = Math.max(0.004, Math.min(0.1, (t - f.t) / 1000));
    const speed = Math.hypot(dy, dp) / dt;
    if (Math.hypot(dy, dp) > 25 && !this.odd) { this.odd = true; return; } // brinco suelto del sensor
    this.odd = false;
    const k = 1 - Math.exp(-dt * (12 + speed * 1.2));
    f.yaw += dy * k; f.pitch += dp * k; f.t = t;
    this.hist.push({ yaw: f.yaw, pitch: f.pitch, t });
    while (this.hist.length > 1 && t - this.hist[0].t > 250) this.hist.shift();
  }
  /** Lectura de hace unos ms: el toque del dedo mueve el celular y desvía el tiro. */
  before(ms, now) {
    let r = this.hist[0];
    for (const h of this.hist) if (h.t <= now - ms) r = h;
    return r;
  }
  point(s = this.f) {
    if (!this.zero || !s) return { x: 0.5, y: 0.5 };
    return { x: 0.5 + this.kx * delta(s.yaw, this.zero.yaw), y: 0.5 + this.ky * (s.pitch - this.zero.pitch) };
  }
  setCenter(s) { this.zero = { yaw: s.yaw, pitch: s.pitch }; }
  /** Segunda diana: mide cuánto hay que girar para llegar a la esquina. */
  setCorner(s) {
    const dy = delta(s.yaw, this.zero.yaw), dp = s.pitch - this.zero.pitch;
    if (dy < 3 || dy > 50 || dp < 1.5 || dp > 40) return false;
    this.kx = (CORNER.x - 0.5) / dy; this.ky = (CORNER.y - 0.5) / dp;
    return true;
  }
}
const DEFAULT = { kx: (CORNER.x - 0.5) / 14, ky: (CORNER.y - 0.5) / 8 };
