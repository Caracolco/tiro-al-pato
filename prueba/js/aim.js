// Orientación del celular -> punto en la pantalla (0..1).
import { CORNER } from './config.js?v=2612231555';
// gain: cuánto recorre la mira. base y extra: qué tan rápido responde. dead: movimiento mínimo, en grados.
const MIRA = { gain: 0.9, base: 0.7, extra: 0.14, dead: 0.16 };
const RAD = Math.PI / 180;

/** Dirección a la que apunta el borde superior del celular. No depende de cómo se gire la muñeca. */
export function direction(alpha, beta) {
  const a = alpha * RAD, b = beta * RAD;
  return { yaw: Math.atan2(Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a)) / RAD, pitch: Math.asin(Math.sin(b)) / RAD };
}
export const delta = (a, b) => ((a - b + 540) % 360) - 180;

export class Aimer {
  constructor() { this.zero = null; this.kx = DEFAULT.kx; this.ky = DEFAULT.ky; this.f = null; this.hist = []; }
  /** Quita el temblor de la mano: quieto o lento suaviza mucho; en un giro rápido casi no frena. */
  feed(yaw, pitch, t) {
    if (!this.f) { this.f = { yaw, pitch, t }; this.raw = { yaw, pitch }; this.v = { y: 0, p: 0 }; this.s = { yaw, pitch }; }
    const { f, raw, v, s } = this, dt = Math.max(0.004, Math.min(0.1, (t - f.t) / 1000)), low = (hz) => 1 - Math.exp(-6.283 * hz * dt);
    const jump = Math.hypot(delta(yaw, raw.yaw), pitch - raw.pitch);
    if (jump > 25 && !this.odd) { this.odd = true; return; } // brinco suelto del sensor
    this.odd = false;
    // velocidad promediada: el temblor va y viene y se cancela; un giro de verdad no
    v.y += (delta(yaw, raw.yaw) / dt - v.y) * low(1.6); v.p += ((pitch - raw.pitch) / dt - v.p) * low(1.6);
    raw.yaw = yaw; raw.pitch = pitch;
    const speed = Math.hypot(v.y, v.p), a = low(MIRA.base + speed * MIRA.extra);
    s.yaw += delta(yaw, s.yaw) * a; s.pitch += (pitch - s.pitch) * a;
    // zona muerta: los movimientos mínimos no mueven la mira
    const dy = delta(s.yaw, f.yaw), dp = s.pitch - f.pitch, d = Math.hypot(dy, dp), { dead } = MIRA, k = d > dead ? (d - dead) / d : 0;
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
    return { x: 0.5 + MIRA.gain * this.kx * delta(s.yaw, this.zero.yaw), y: 0.5 + MIRA.gain * this.ky * (s.pitch - this.zero.pitch) };
  }
  setCenter(s) { this.zero = { yaw: s.yaw, pitch: s.pitch }; }
  /** Segunda diana: mide cuánto hay que girar para llegar a la esquina. */
  setCorner(s) {
    const dy = delta(s.yaw, this.zero.yaw), dp = s.pitch - this.zero.pitch;
    if (dy < 3 || dy > 50 || dp < 1.5 || dp > 40) return false;
    // lejos del TV los ángulos son mínimos y todo se amplifica: se limita la sensibilidad
    this.kx = (CORNER.x - 0.5) / Math.max(15, dy); this.ky = (CORNER.y - 0.5) / Math.max(9, dp);
    return true;
  }
}
const DEFAULT = { kx: (CORNER.x - 0.5) / 17, ky: (CORNER.y - 0.5) / 10 };
