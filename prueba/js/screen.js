import { Game, H, PER_ROUND } from './game.js?v=2612231550';
import { createHost, randomId } from './net.js?v=2612231550';
import { MAX_PLAYERS, CORNER } from './config.js?v=2612231550';
import { Track } from './track.js?v=2612231550';
import * as audio from './audio.js?v=2612231550';

const $ = (id) => document.getElementById(id);
const stage = $('stage'), COLORS = ['#5d3eb0', '#c9156f', '#0b7a4b', '#b3203f'];
const players = new Map(); // id -> jugador (se conserva el puntaje si se reconecta)
let U = 1, SW = 0, SH = 0, muted = false;

/* ---------- jugadores ---------- */
const connected = () => [...players.values()].filter((p) => p.on);
const ready = () => connected().filter((p) => !p.calib);
const crosshair = (c) => `<svg viewBox="0 0 26 26" fill="none" stroke-linecap="round"><g stroke="#fff" stroke-width="5.4"><circle cx="13" cy="13" r="8"/><path d="M13 1.5v5M13 19.500v5M1.5 13h5M19.5 13h5"/></g><g stroke="${c}" stroke-width="2.8"><circle cx="13" cy="13" r="8"/><path d="M13 1.500v5M13 19.500v5M1.5 13h5M19.5 13h5"/></g><circle cx="13" cy="13" r="2.2" fill="${c}" stroke="#fff"/></svg>`;
const bullseye = (c) => `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#17102e"/><circle cx="20" cy="20" r="17" fill="#fff"/><circle cx="20" cy="20" r="12" fill="${c}"/><circle cx="20" cy="20" r="7" fill="#fff"/><circle cx="20" cy="20" r="3" fill="${c}"/></svg>`;

function addPlayer(id, link) {
  let p = players.get(id);
  if (!p) {
    const used = new Set([...players.values()].map((q) => q.n));
    let n = 0; while (used.has(n)) n++;
    if (n >= MAX_PLAYERS) { // libera el puesto de alguien que ya se fue
      const gone = [...players.values()].find((q) => !q.on);
      if (!gone) return null;
      n = gone.n; removePlayer(gone.id);
    }
    const el = document.createElement('div');
    el.className = 'aim'; el.innerHTML = crosshair(COLORS[n]); $('aims').append(el);
    p = { id, n, color: COLORS[n], score: 0, hits: 0, ammo: game.phase === 'play' ? game.shells : 0, x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, el, calib: null, track: new Track() };
    players.set(id, p);
  }
  if (p.link !== link) p.track.reset();
  p.link = link; p.on = true; p.seen = performance.now();
  return p;
}
function removePlayer(id) { players.get(id)?.el.remove(); players.delete(id); }
function tell(p, extra) {
  p.link?.send({ t: 'st', phase: game.phase, n: p.n + 1, color: p.color, ammo: p.ammo, max: game.round ? game.shells : 3, score: p.score, ...extra });
}

/* ---------- juego ---------- */
const game = new Game($('art'), {
  change: () => refresh(),
  ammo: (n) => { players.forEach((p) => { p.ammo = n; }); },
  bonus: (n) => { ready().forEach((p) => { p.score += n; }); refresh(); },
  banner(title, text = '') {
    const b = $('banner'); b.hidden = !title;
    if (title) { b.children[0].textContent = title; b.children[1].textContent = text; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
  },
  pop(x, y, text) {
    const e = document.createElement('div'); e.className = 'pop'; e.textContent = text;
    e.style.left = `${x * 100}%`; e.style.top = `${y * 100}%`; stage.append(e); setTimeout(() => e.remove(), 900);
  },
  over: showResults,
});

function startGame() {
  audio.unlock();
  if (!connected().length) addPlayer('mouse', null);
  for (const [id, p] of players) { if (p.on) { p.score = 0; p.hits = 0; } else removePlayer(id); }
  $('results').hidden = true; game.start(); refresh();
}
function showResults() {
  const list = [...players.values()].sort((a, b) => b.score - a.score), top = list[0]?.score || 0;
  let best = 0; try { best = Number(localStorage.getItem('pato-record')) || 0; } catch {}
  const record = top > best;
  if (record) { best = top; try { localStorage.setItem('pato-record', best); } catch {} }
  $('banner').hidden = true; $('results').hidden = false;
  $('results').querySelector('h2').textContent = record ? '¡Nuevo récord!' : list.length > 1 ? `Gana el jugador ${list[0].n + 1}` : 'Fin del juego';
  $('table').replaceChildren(...list.map((p) => {
    const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
    b.textContent = `Jugador ${p.n + 1}`; b.style.setProperty('--c', p.color); s.textContent = `${p.hits} pollos · ${p.score}`; d.append(b, s); return d;
  }), Object.assign(document.createElement('div'), { textContent: `Récord en esta pantalla: ${best}` }));
  refresh();
}
$('play').onclick = $('again').onclick = startGame;

function shoot(p, x, y) {
  if (!p.link) { p.x = p.sx = x; p.y = p.sy = y; } // la mira del celular no brinca al disparar
  p.el.classList.remove('kick'); void p.el.offsetWidth; p.el.classList.add('kick');
  // carteles que también son blancos
  const r = stage.getBoundingClientRect(), px = r.left + x * r.width, py = r.top + y * r.height;
  const sign = [...document.querySelectorAll('[data-target]')].find((b) => {
    if (!b.offsetParent) return false;
    const q = b.getBoundingClientRect(), m = 8 * U;
    return px > q.left - m && px < q.right + m && py > q.top - m && py < q.bottom + m;
  });
  if (sign) { audio.sfx.shot(); game.fire(x, y, p.color); sign.click(); return tell(p, { shot: 1 }); }
  if (game.phase === 'play') {
    if (p.ammo <= 0) { audio.sfx.empty(); return tell(p, { shot: 0 }); }
    p.ammo--; audio.sfx.shot();
    const pts = game.fire(x, y, p.color);
    if (pts) { p.score += pts; p.hits++; }
    refresh(pts ? p : null);
    if (ready().every((q) => q.ammo <= 0)) game.escape();
  } else { audio.sfx.shot(); game.fire(x, y, p.color); tell(p, { shot: 1 }); }
}

/* ---------- interfaz ---------- */
function refresh(hitter) {
  stage.dataset.phase = game.phase;
  $('round').textContent = game.round && game.phase !== 'lobby' ? `Ronda ${game.round}` : 'De 1 a 4 jugadores';
  const inGame = game.phase !== 'lobby';
  $('players').replaceChildren(...[...players.values()].sort((a, b) => a.n - b.n).map((p) => {
    const c = document.createElement('div'); c.className = `chip${p.on ? '' : ' off'}`; c.style.setProperty('--c', p.color);
    c.append(inGame ? `J${p.n + 1}  ${p.score}` : `Jugador ${p.n + 1}${p.calib ? ' calibrando' : ' listo'}`);
    if (inGame) { const s = document.createElement('span'); s.className = 'shells'; for (let i = 0; i < game.shells; i++) { const e = document.createElement('i'); if (i >= p.ammo) e.className = 'used'; s.append(e); } c.append(s); }
    return c;
  }));
  $('ducks').replaceChildren(...(inGame ? Array.from({ length: PER_ROUND }, (_, i) => { const e = document.createElement('i'); e.className = `${game.log[i] || ''}${i === game.cfg.need ? ' need' : ''}`; return e; }) : []));
  $('ducks').setAttribute('aria-label', inGame ? `${game.log.filter((s) => s === 'hit').length} de ${PER_ROUND} pollos` : '');
  drawCalib(); updatePause(); updateNet();
  players.forEach((p) => p.on && tell(p, p === hitter ? { hit: 1 } : null));
}
function drawCalib() {
  $('calib').replaceChildren(...connected().filter((p) => p.calib).map((p) => {
    const corner = p.calib === 'corner', e = document.createElement('div'), s = document.createElement('span');
    e.className = `bull${corner ? ' corner' : ''}`; e.style.setProperty('--c', p.color);
    e.style.left = `${(corner ? CORNER.x : 0.5) * 100}%`; e.style.top = `${(corner ? CORNER.y : 0.5) * 100}%`;
    e.innerHTML = bullseye(p.color); s.textContent = `Jugador ${p.n + 1}: apunta aquí y dispara`; e.append(s); return e;
  }));
}
let paused = false, net = { peer: false, relay: false };
function updatePause() {
  const live = !['lobby', 'over'].includes(game.phase);
  paused = live && !ready().length;
  stage.classList.toggle('paused', live && !connected().length);
  stage.classList.toggle('mouse', live && !!players.get('mouse')?.on);
}
function updateNet() {
  const n = connected().filter((p) => p.link).length, up = net.peer || net.relay;
  $('net').textContent = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'En localhost el celular no puede entrar'
    : stage.classList.contains('paused') ? 'Se desconectó el celular. Escanea para seguir.'
    : !up ? 'Conectando la sala…' : n >= MAX_PLAYERS ? 'Sala llena' : n ? `${n} de ${MAX_PLAYERS} pistolas listas` : 'Escanéame con tu celular';
}
function drawQR(room) {
  const url = new URL('control.html', location.href); url.search = new URL(import.meta.url).search; // misma versión en el celular
  url.hash = room;
  const q = qrcode(0, 'M'); q.addData(url.href); q.make();
  $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  $('qr').dataset.url = url.href;
}

/* ---------- red ---------- */
let room; try { room = sessionStorage.getItem('pato-sala'); } catch {}
if (!/^[a-z0-9]{10}$/.test(room || '')) room = randomId();
const saveRoom = (r) => { try { sessionStorage.setItem('pato-sala', r); } catch {} drawQR(r); };
saveRoom(room);
const unit = (v) => Math.max(-0.1, Math.min(1.1, v));
createHost({
  room, onRoom: saveRoom,
  onStatus: (s) => { net = s; updateNet(); },
  onMessage(id, m, link) {
    if (id === 'mouse') return;
    let p = players.get(id);
    if (m.t === 'hi') {
      p = addPlayer(id, link);
      if (!p) return link.send({ t: 'full' });
      link.send({ t: 'welcome', fast: !!link.fast }); audio.sfx.ready(); return refresh();
    }
    if (!p) return;
    if (p.link !== link) { p.link = link; p.track.reset(); } // responde siempre por donde el celular esté hablando
    p.seen = performance.now(); if (m.t === 'a') p.got = (p.got || 0) + (Array.isArray(m.b) ? m.b.length : 1);
    if (!p.on) { p.on = true; refresh(); }
    if (m.t === 'ping') return link.send({ t: 'pong', k: m.k, got: p.got || 0 });
    if (m.t === 'c') { p.calib = ['center', 'corner'].includes(m.step) ? m.step : null; if (!p.calib) audio.sfx.ready(); return refresh(); }
    if (m.t === 'a' && Array.isArray(m.b)) {
      for (const s of m.b.slice(0, 12)) if (Array.isArray(s) && s.every(Number.isFinite) && s.length === 3) p.track.push(s[0], unit(s[1]), unit(s[2]), performance.now());
      return;
    }
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    if (m.t === 'a') p.track.push(Number.isFinite(m.k) ? m.k : performance.now(), unit(m.x), unit(m.y), performance.now());
    if (m.t === 's' && !p.calib) {
      // el tiro sale de donde se ve la mira, no de donde el dedo movió el celular
      if (!p.el.hidden && game.phase === 'play' && p.track.q.length) return shoot(p, p.sx, p.sy);
    }
    if (m.t === 's' && !p.calib) {
      if (p.link && performance.now() - p.track.at > 500) p.track.push(Number.isFinite(m.k) ? m.k : performance.now(), unit(m.x), unit(m.y), performance.now()); // si la mira no llega, al menos sigue al disparo
      shoot(p, unit(m.x), unit(m.y));
    }
  },
});

/* ---------- mouse, sonido, tamaño ---------- */
const local = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
addEventListener('pointermove', (e) => { const p = players.get('mouse'); if (p) [p.x, p.y] = [p.sx, p.sy] = local(e); });
stage.addEventListener('pointerdown', (e) => {
  audio.unlock(); syncTools();
  if (e.target.closest('button')) return;
  const p = players.get('mouse'); if (p?.on) shoot(p, ...local(e));
});
addEventListener('keydown', () => { audio.unlock(); syncTools(); });
function syncTools() {
  setTimeout(() => { $('mute').textContent = !audio.running() ? 'Activar sonido' : muted ? 'Activar sonido' : 'Silenciar'; }, 120);
}
$('mute').onclick = () => { if (audio.running()) { muted = !muted; if ($('mute').textContent === 'Activar sonido') muted = false; } audio.setMuted(muted); audio.unlock(); syncTools(); };
$('full').hidden = !document.documentElement.requestFullscreen;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });

function fit() {
  const w = Math.round(Math.max(380, Math.min(480, (H * innerWidth) / innerHeight)));
  U = Math.min(innerWidth / w, innerHeight / H);
  SW = w * U; SH = H * U;
  stage.style.setProperty('--w', w); stage.style.setProperty('--u', `${U}px`); game.resize(w, Math.max(2, Math.min(4, Math.round(U * (devicePixelRatio || 1)))));
}
addEventListener('resize', fit); fit(); refresh();

/* ---------- ciclo ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  if (!paused) game.update(dt);
  game.draw();
  for (const p of players.values()) {
    const s = p.link && p.track.sample(performance.now(), dt); if (s) { const a = game.assist(s.x, s.y), k = 1 - Math.exp(-dt * 14); p.ax = (p.ax || 0) + (a.x - s.x - (p.ax || 0)) * k; p.ay = (p.ay || 0) + (a.y - s.y - (p.ay || 0)) * k; p.sx = s.x + p.ax; p.sy = s.y + p.ay; }
    p.el.hidden = !p.on || !!p.calib || (p.id === 'mouse' && game.phase === 'over');
    p.el.style.transform = `translate3d(${(p.sx * SW).toFixed(2)}px, ${(p.sy * SH).toFixed(2)}px, 0)`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
setInterval(() => {
  let changed = false;
  for (const p of players.values()) if (p.link && p.on && performance.now() - p.seen > 6000) { p.on = false; changed = true; }
  if (changed) { refresh(); if (game.phase === 'play' && ready().length && ready().every((q) => q.ammo <= 0)) game.escape(); }
}, 1000);
