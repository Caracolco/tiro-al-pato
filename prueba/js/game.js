// Lógica y dibujo del juego en una cuadrícula de W x 216 pixeles.
import { buildSprites, buildScene, applySkin, C, DUCKS, HORIZON } from './art.js?v=2612231552';
import { SKIN } from './config.js?v=2612231552';
import { sfx } from './audio.js?v=2612231552';

export const H = 216;
export const PER_ROUND = 10;
const MASCOTA = new Image(); MASCOTA.src = new URL('../img/el-gallo.webp', import.meta.url).href;
const MAGNET = 40; // hasta dónde ayuda la mira
const HIT = 25; // radio de acierto, generoso a propósito: se apunta con el pulso
const rand = (a, b) => a + Math.random() * (b - a);
const roundCfg = (r) => ({
  wave: r === 1 ? 1 : r < 5 ? 2 : 3,
  speed: 40 + r * 8,
  time: Math.max(5.5, 10.4 - r * 0.4),
  need: Math.min(9, 4 + Math.floor(r / 2)),
});

export class Game {
  /** hooks: change(), pop(x,y,text), banner(title,text), ammo(n), over(), shotResult */
  constructor(canvas, hooks) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.hooks = hooks;
    this.t = 0; this.phase = 'lobby'; this.round = 0;
    this.ducks = []; this.fx = []; this.log = []; this.dog = null; this.timer = 0;
  }
  /** w: ancho en unidades del juego. k: pixeles reales por unidad. */
  resize(w, k) {
    if (w === this.W && k === this.k) return;
    if (k !== this.k) { this.k = k; this.sprites = buildSprites(k); applySkin(this.sprites, SKIN); }
    this.W = w; this.cv.width = Math.round(w * k); this.cv.height = Math.round(H * k); this.scene = buildScene(w, H, k);
  }
  get cfg() { return roundCfg(this.round); }
  get shells() { return this.cfg.wave === 1 ? 3 : this.cfg.wave + 2; }
  start() { this.round = 0; this.nextRound(); }
  toLobby() { this.phase = 'lobby'; this.ducks = []; this.log = []; this.dog = null; }
  nextRound() {
    this.round++; this.log = []; this.ducks = []; this.phase = 'intro'; this.timer = 2.4;
    this.hooks.banner(`Ronda ${this.round}`, `Tumba al menos ${this.cfg.need} de ${PER_ROUND}`);
    sfx.round(); this.hooks.change();
  }
  spawnWave() {
    const n = Math.min(this.cfg.wave, PER_ROUND - this.log.length);
    this.waveHits = 0; this.phase = 'play'; this.timer = this.cfg.time; this.hooks.banner(null);
    for (let i = 0; i < n; i++) {
      const roll = Math.random(), kind = roll > 0.93 ? 'dorado' : roll > 0.68 ? 'rosado' : 'comun';
      const x = this.W * ((i + rand(0.2, 0.8)) / n) * 0.7 + this.W * 0.15, a = rand(0.5, 1.1) * (Math.random() < 0.5 ? -1 : 1);
      const v = this.cfg.speed * DUCKS[kind].speed;
      this.ducks.push({ kind, x, y: HORIZON + 6, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, v, turn: rand(0.7, 1.4), state: 'fly', t: rand(0, 1), slot: this.log.length });
      this.log.push('live');
    }
    sfx.quack(); this.hooks.ammo(this.shells); this.hooks.change();
  }
  /** Disparo en coordenadas 0..1. Devuelve puntos ganados. */
  fire(nx, ny, color) {
    const x = nx * this.W, y = ny * H;
    this.fx.push({ k: 'shot', x, y, t: 0, color });
    if (this.phase !== 'play') return 0;
    let best = null, bd = HIT;
    for (const d of this.ducks) { const q = Math.hypot(d.x - x, d.y - y); if (d.state === 'fly' && q < bd) { bd = q; best = d; } }
    if (!best) return 0;
    best.state = 'hit'; best.t = 0; this.log[best.slot] = 'hit'; this.waveHits++;
    this.fx.push({ k: 'plumas', x: best.x, y: best.y, t: 0, color: DUCKS[best.kind].body }); this.lastKind = best.kind;
    const pts = DUCKS[best.kind].pts * (1 + Math.floor((this.round - 1) / 3));
    this.hooks.pop(best.x / this.W, (best.y - 20) / H, `+${pts}`);
    sfx.hit(); this.hooks.change();
    return pts;
  }
  /** Se acabaron los cartuchos de todos: los pollos escapan. */
  escape() {
    if (this.phase !== 'play') return;
    for (const d of this.ducks) if (d.state === 'fly') { d.state = 'away'; d.vy = -150; d.vx *= 0.5; this.log[d.slot] = 'miss'; }
    this.hooks.change();
  }
  update(dt) {
    this.t += dt;
    this.fx = this.fx.filter((f) => (f.t += dt) < (f.k === 'shot' ? 0.16 : 0.7));
    if (this.dog && (this.dog.t += dt) > 1.9) this.dog = null;
    if (this.phase === 'lobby' || this.phase === 'over') return;
    this.timer -= dt;
    if (this.phase === 'intro' && this.timer <= 0) return this.spawnWave();
    if (this.phase === 'play') {
      if (this.timer <= 0) this.escape();
      for (const d of this.ducks) this.move(d, dt);
      this.ducks = this.ducks.filter((d) => { if (d.state === 'gone' && d.dropX) this.lastDrop = d.dropX; return d.state !== 'gone'; });
      if (!this.ducks.length) {
        const good = this.waveHits > 0;
        this.dog = { mood: good ? 'proud' : 'laugh', x: good && this.lastDrop ? this.lastDrop : this.W / 2, t: 0, kind: this.lastKind };
        good ? sfx.got() : sfx.laugh();
        this.phase = 'between'; this.timer = 2;
      }
    } else if (this.phase === 'between' && this.timer <= 0) {
      this.log.length < PER_ROUND ? this.spawnWave() : this.endRound();
    } else if (this.phase === 'end' && this.timer <= 0) {
      if (this.passed) this.nextRound(); else { this.phase = 'over'; this.hooks.over(); }
    }
  }
  move(d, dt) {
    d.t += dt;
    if (d.state === 'fly') {
      d.x += d.vx * dt; d.y += d.vy * dt;
      if ((d.turn -= dt) <= 0) {
        const a = rand(0, Math.PI * 2);
        d.vx = Math.cos(a) * d.v; d.vy = Math.sin(a) * d.v * 0.75; d.turn = rand(0.5, 1.3);
        if (Math.abs(d.vx) < d.v * 0.35) d.vx = d.v * 0.5 * (Math.random() < 0.5 ? -1 : 1);
      }
      if (d.x < 18) d.vx = Math.abs(d.vx); if (d.x > this.W - 18) d.vx = -Math.abs(d.vx);
      if (d.y < 18) d.vy = Math.abs(d.vy); if (d.y > HORIZON - 26) d.vy = -Math.abs(d.vy);
    } else if (d.state === 'hit') {
      if (d.t > 0.38) { d.state = 'fall'; d.v = 40; sfx.fall(); }
    } else if (d.state === 'fall') {
      d.v += 260 * dt; d.y += d.v * dt;
      if (d.y > HORIZON + 14) { d.state = 'gone'; d.dropX = d.x; this.fx.push({ k: 'thud', x: d.x, y: HORIZON + 18, t: 0 }); sfx.thud(); }
    } else if (d.state === 'away') {
      d.x += d.vx * dt; d.y += d.vy * dt; if (d.y < -24) d.state = 'gone';
    }
  }
  endRound() {
    const hits = this.log.filter((s) => s === 'hit').length;
    this.passed = hits >= this.cfg.need; this.phase = 'end'; this.timer = 3;
    if (hits === PER_ROUND) { this.hooks.banner('¡Ronda perfecta!', '+10000 para cada jugador'); this.hooks.bonus(10000); sfx.perfect(); }
    else if (this.passed) { this.hooks.banner('¡Bien hecho!', `${hits} pollos abajo`); sfx.got(); }
    else { this.hooks.banner('Se escaparon', `Tumbaste ${hits} y necesitabas ${this.cfg.need}`); sfx.over(); this.dog = { mood: 'laugh', x: this.W / 2, t: 0 }; }
  }
  draw() {
    const { g, W, t, k } = this, S = this.sprites;
    const put = (im, x, y, rot = 0, flip = false) => { g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (flip) g.scale(-1, 1); g.drawImage(im, -im.lw / 2, -im.lh / 2, im.lw, im.lh); g.restore(); };
    g.setTransform(k, 0, 0, k, 0, 0);
    g.drawImage(this.scene.back, 0, 0, W, H);
    for (const d of this.ducks) {
      const s = S.ducks[d.kind], down = d.state === 'fall';
      const im = d.state === 'hit' ? s.hit : down ? s.fall : s.fly[Math.floor(d.t * 11) % 4];
      g.save(); if (down) { g.beginPath(); g.rect(0, 0, W, HORIZON + 18); g.clip(); }
      put(im, d.x, d.y, down ? Math.sin(d.t * 14) * 0.25 : 0, !down && d.vx < 0); g.restore();
    }
    if (this.dog && MASCOTA.complete && MASCOTA.naturalWidth) { // El Gallo se asoma entre el pasto
      const c = this.dog, e = Math.min(1, c.t / 0.3, Math.max(0, (1.9 - c.t) / 0.25)), up = e * (2 - e), laugh = c.mood === 'laugh';
      const hh = 150, ww = (hh * MASCOTA.naturalWidth) / MASCOTA.naturalHeight, x = Math.max(60, Math.min(W - 40, c.x)), base = HORIZON + 30;
      g.save(); g.beginPath(); g.rect(0, 0, W, base); g.clip();
      g.translate(x, base + 26 + (1 - up) * 132 - (laugh ? Math.abs(Math.sin(c.t * 13)) * 5 : 0)); g.rotate(laugh ? Math.sin(c.t * 13) * 0.05 : -0.03);
      if (!laugh) put(S.ducks[c.kind || 'comun'].fall, -ww * 0.5 - 14, -hh * 0.52, Math.sin(c.t * 6) * 0.12);
      g.drawImage(MASCOTA, -ww / 2, -hh, ww, hh); g.restore();
      if (laugh && c.t > 0.3 && c.t < 1.7) {
        g.save(); g.translate(x + 66, HORIZON - 80); g.rotate(-0.1 + Math.sin(c.t * 13) * 0.04); g.font = '20px Bowlby, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = C.ink; g.strokeText('¡Ja, ja!', 0, 0); g.fillStyle = '#fff'; g.fillText('¡Ja, ja!', 0, 0); g.restore();
      }
    }
    g.drawImage(this.scene.front, 0, 0, W, H);
    for (const f of this.fx) {
      if (f.k === 'thud') {
        for (let i = 0; i < 9; i++) { const a = Math.PI * (0.15 + i * 0.0875), v = 60 + (i % 3) * 18; g.fillStyle = i % 3 ? C.neon : '#ffffff'; g.fillRect(f.x + Math.cos(a) * v * f.t, f.y - 14 - Math.sin(a) * v * f.t * 1.4 + 120 * f.t * f.t, 2.5, 2.5); }
      } else if (f.k === 'plumas') {
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.3, q = 1 - Math.exp(-f.t * 6), x = f.x + Math.cos(a) * 30 * q, y = f.y + Math.sin(a) * 24 * q + f.t * f.t * 40; g.save(); g.globalAlpha = Math.min(1, (0.7 - f.t) * 4); g.translate(x, y); g.rotate(a + f.t * 5); g.fillStyle = f.color; g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); g.ellipse(0, 0, 4.2, 1.8, 0, 0, 7); g.fill(); g.stroke(); g.restore(); }
      } else {
        const r = 4 + f.t * 70; g.strokeStyle = f.t < 0.06 ? '#ffffff' : f.color || C.pink; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
        for (let i = 0; i < 8; i++) { const a = i * 0.785; g.moveTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r); g.lineTo(f.x + Math.cos(a) * (r + 4), f.y + Math.sin(a) * (r + 4)); } g.stroke();
      }
    }
  }
  /** Mira con imán suave: cerca de un pollo se acerca un poco a él. */
  assist(nx, ny) {
    if (this.phase !== 'play') return { x: nx, y: ny };
    const x = nx * this.W, y = ny * H; let best = null, bd = MAGNET;
    for (const d of this.ducks) { const q = Math.hypot(d.x - x, d.y - y); if (d.state === 'fly' && q < bd) { bd = q; best = d; } }
    if (!best) return { x: nx, y: ny };
    const m = 0.55 * (1 - (bd / MAGNET) ** 2);
    return { x: nx + ((best.x - x) * m) / this.W, y: ny + ((best.y - y) * m) / H };
  }
}
