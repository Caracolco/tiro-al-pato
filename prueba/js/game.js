// Lógica y dibujo del juego en una cuadrícula de W x 216 pixeles.
import { buildSprites, buildScene, applySkin, DUCKS, HORIZON } from './art.js?v=2612231517';
import { SKIN } from './config.js?v=2612231517';
import { sfx } from './audio.js?v=2612231517';

export const H = 216;
export const PER_ROUND = 10;
const HIT = 19; // radio de acierto, generoso a propósito: se apunta con el pulso
const rand = (a, b) => a + Math.random() * (b - a);
const roundCfg = (r) => ({
  wave: r === 1 ? 1 : r < 5 ? 2 : 3,
  speed: 58 + r * 11,
  time: Math.max(4.5, 8.5 - r * 0.45),
  need: Math.min(9, 5 + Math.floor(r / 2)),
});

export class Game {
  /** hooks: change(), pop(x,y,text), banner(title,text), ammo(n), over(), shotResult */
  constructor(canvas, hooks) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.hooks = hooks;
    this.sprites = buildSprites(); applySkin(this.sprites, SKIN); this.t = 0; this.phase = 'lobby'; this.round = 0;
    this.ducks = []; this.fx = []; this.log = []; this.dog = null; this.timer = 0;
  }
  resize(w) {
    if (w === this.W) return;
    this.W = w; this.cv.width = w; this.cv.height = H; this.scene = buildScene(w, H);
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
    const pts = DUCKS[best.kind].pts * (1 + Math.floor((this.round - 1) / 3));
    this.hooks.pop(best.x / this.W, (best.y - 20) / H, `+${pts}`);
    sfx.hit(); this.hooks.change();
    return pts;
  }
  /** Se acabaron los cartuchos de todos: los patos escapan. */
  escape() {
    if (this.phase !== 'play') return;
    for (const d of this.ducks) if (d.state === 'fly') { d.state = 'away'; d.vy = -150; d.vx *= 0.5; this.log[d.slot] = 'miss'; }
    this.hooks.change();
  }
  update(dt) {
    this.t += dt;
    this.fx = this.fx.filter((f) => (f.t += dt) < (f.k === 'thud' ? 0.7 : 0.16));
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
        this.dog = { mood: good ? 'proud' : 'laugh', x: good ? this.lastDrop : this.W / 2, t: 0 };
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
    else if (this.passed) { this.hooks.banner('¡Bien hecho!', `${hits} patos abajo`); sfx.got(); }
    else { this.hooks.banner('Se escaparon', `Tumbaste ${hits} y necesitabas ${this.cfg.need}`); sfx.over(); this.dog = { mood: 'laugh', x: this.W / 2, t: 0 }; }
  }
  draw() {
    const { g, W, t } = this, S = this.sprites, blit = (im, x, y) => g.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height / 2));
    g.drawImage(this.scene.back, 0, 0);
    if (this.phase === 'lobby') { // patos decorativos de paso
      [['comun', 34, 0, 46], ['rosado', 27, 160, 74], ['dorado', 48, 300, 30]].forEach(([k, v, o, y], i) => blit(S.ducks[k].fly[Math.floor(t * 9 + i) % 4], ((t * v + o) % (W + 60)) - 30, y + Math.sin(t * 2 + i) * 4));
    }
    for (const d of this.ducks) {
      const s = S.ducks[d.kind];
      const im = d.state === 'hit' ? s.hit : d.state === 'fall' ? s.fall : s.fly[Math.floor(d.t * 11) % 4];
      const flip = d.state === 'fall' ? Math.floor(d.t * 9) % 2 : d.vx < 0;
      g.save(); g.translate(Math.round(d.x), Math.round(d.y)); if (flip) g.scale(-1, 1);
      if (d.state === 'fall') { g.beginPath(); g.rect(-40, -200, 80, 200 + HORIZON + 18 - d.y); g.clip(); }
      g.drawImage(im, -im.width / 2, -im.height / 2); g.restore();
    }
    if (this.dog) {
      const c = this.dog, up = Math.min(1, c.t / 0.25, Math.max(0, (1.9 - c.t) / 0.25)), im = S.dog[c.mood];
      const x = Math.max(40, Math.min(W - 40, c.x)), base = HORIZON + 30, y = base - 54 * up + (c.mood === 'laugh' ? Math.abs(Math.sin(c.t * 14)) * 2 : 0);
      g.save(); g.beginPath(); g.rect(0, 0, W, base); g.clip();
      g.drawImage(im, Math.round(x - im.width / 2), Math.round(y)); g.restore();
    }
    g.drawImage(this.scene.front, 0, 0);
    for (const f of this.fx) {
      if (f.k === 'thud') {
        for (let i = 0; i < 9; i++) { const a = Math.PI * (0.15 + i * 0.0875), v = 60 + (i % 3) * 18; g.fillStyle = i % 3 ? '#8fe05a' : '#ffffff'; g.fillRect(Math.round(f.x + Math.cos(a) * v * f.t), Math.round(f.y - 14 - Math.sin(a) * v * f.t * 1.4 + 120 * f.t * f.t), 2, 2); }
      } else {
        const r = Math.round(3 + f.t * 60); g.fillStyle = f.t < 0.06 ? '#ffffff' : '#ffd166';
        [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].forEach(([a, b]) => g.fillRect(Math.round(f.x + a * r) - 1, Math.round(f.y + b * r) - 1, 2, 2));
      }
    }
  }
}
