import { createClient, randomId } from './net.js?v=2612231552';
import { Aimer, LEVELS, direction } from './aim.js?v=2612231552';
import * as audio from './audio.js?v=2612231552';

const $ = (id) => document.getElementById(id), body = document.body;
const room = location.hash.slice(1);
let cid; try { cid = sessionStorage.getItem('pato-cid'); } catch {}
if (!cid) { cid = randomId(12); try { sessionStorage.setItem('pato-cid', cid); } catch {} }

const aimer = new Aimer();
let mode = 'start';          // start | center | corner | recenter | aim | touch | dead
let online = false, state = null, misses = 0, samples = 0, sentAt = 0, client;
let holdUntil = 0; // al disparar la mira se queda quieta un instante: el toque mueve el celular
const touch = { x: 0.5, y: 0.5 };

const TEXT = {
  start: ['Cargar pistola', 'Toca para activar los sensores de movimiento.'],
  wait: ['Un momento', 'Buscando los sensores del celular…'],
  center: ['Apunta al centro', 'Sostén el celular como un control remoto, con la punta hacia la diana, y toca.'],
  corner: ['Ahora la esquina', 'Apunta a la diana de arriba a la izquierda y toca.'],
  recenter: ['Apunta al centro', 'Apunta a la diana de la pantalla y toca.'],
  touch: ['Desliza y toca', 'Este celular no comparte su giroscopio. Desliza para mover la mira y toca para disparar.'],
};
function render(title, help) {
  body.dataset.mode = mode;
  let [t, h] = TEXT[mode] || ['Dispara', ''];
  if (mode === 'aim' || (mode === 'touch' && state && state.phase !== 'lobby')) {
    const p = state?.phase;
    t = p === 'play' ? (state.ammo ? 'Dispara' : 'Sin balas') : p === 'over' ? 'Fin' : p === 'lobby' ? '¡Listo!' : 'Recargando';
    h = p === 'play' ? '' : p === 'over' ? 'Dispárale a OTRA VEZ para jugar de nuevo.' : p === 'lobby' ? 'Dispárale al cartel de JUGAR.' : 'Prepárate, ya vienen los pollos.';
  }
  $('title').textContent = title || t; $('help').textContent = help ?? h;
  $('center').hidden = $('level').hidden = mode !== 'aim';
  if (state) {
    body.style.setProperty('--c', state.color); $('who').textContent = `Jugador ${state.n}`; $('score').textContent = `${state.score} puntos`;
    const show = state.phase === 'play' && (mode === 'aim' || mode === 'touch');
    $('shells').replaceChildren(...(show ? Array.from({ length: Math.min(8, state.max) }, (_, i) => { const e = document.createElement('i'); if (i >= state.ammo) e.className = 'used'; return e; }) : []));
  }
}
function go(m) { mode = m; announce(); render(); }
function announce() {
  client?.send({ t: 'c', step: { start: 'center', center: 'center', recenter: 'center', corner: 'corner' }[mode] || null });
}

function dead(title, help) { mode = 'dead'; client = null; render(title, help); $('link').textContent = 'Sin conexión'; }
if (!/^[a-z0-9]{10}$/.test(room)) dead('Falta el código', 'Abre el juego en un computador o TV y escanea el QR con la cámara.');
else client = createClient({
  room, cid,
  onState(s) {
    online = s === 'online';
    $('link').textContent = { connecting: 'Conectando con la pantalla…', online: 'Conectado', lost: 'No encuentro la pantalla. Revisa que siga abierta; vuelvo a intentar.' }[s];
    if (online) announce();
  },
  onPing(ms, direct) { if (online) $('link').textContent = direct ? `Conexión directa, ${ms} ms` : `Conexión lenta, ${ms} ms. Usa el mismo wifi del PC.`; },
  onMessage(m) {
    if (m.t === 'full') return $('link').textContent = 'La sala está llena (4 jugadores).';
    if (m.t !== 'st') return;
    state = { ...m, color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#1b6f8f' };
    if (m.hit) { navigator.vibrate?.([30, 40, 90]); audio.sfx.got(); }
    render();
  },
});

/* ---------- sensores ---------- */
function onOrientation(e) {
  if (e.alpha === null || e.beta === null) return;
  samples++;
  const now = performance.now(), d = direction(e.alpha, e.beta);
  aimer.feed(d.yaw, d.pitch, now);
  if (mode === 'aim' && client && now > holdUntil && now - sentAt >= client.rate - 2) { sentAt = now; sendAim(aimer.point()); }
}
const round = (v) => Math.round(v * 1e4) / 1e4;
const sendAim = (p, t = 'a') => (t === 'a' ? client.aim : client.send)({ t, x: round(p.x), y: round(p.y), k: Math.round(performance.now()) });

let starting = false;
async function begin() {
  if (starting) return; starting = true;
  let ok = isSecureContext && 'DeviceOrientationEvent' in window;
  // iOS exige pedir el permiso dentro del toque, antes de cualquier otra espera
  if (ok && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { ok = (await DeviceOrientationEvent.requestPermission()) === 'granted'; } catch { ok = false; }
    if (!ok) { starting = false; return render('Falta permiso', 'Sin sensores no hay puntería. Cierra esta pestaña, escanea el QR otra vez y elige Permitir.'); }
  }
  keepAwake();
  if (ok) {
    addEventListener('deviceorientation', onOrientation);
    render(...TEXT.wait);
    for (let i = 0; i < 20 && samples < 3; i++) await new Promise((r) => setTimeout(r, 100));
  }
  starting = false;
  go(samples >= 3 ? 'center' : 'touch');
}
let lock;
async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && mode !== 'start') { keepAwake(); audio.unlock(); } });

/* ---------- gatillo ---------- */
function bang() {
  navigator.vibrate?.(35); audio.sfx.shot();
  body.classList.add('flash'); setTimeout(() => body.classList.remove('flash'), 70);
}
function pull() {
  if (!online) return;
  const s = aimer.before(60, performance.now());
  if (mode === 'center') { bang(); aimer.setCenter(s); go('corner'); }
  else if (mode === 'recenter') { bang(); aimer.setCenter(s); go('aim'); }
  else if (mode === 'corner') {
    if (aimer.setCorner(s) || ++misses >= 3) { bang(); misses = 0; go('aim'); }
    else render('Casi', 'Gira el celular hasta la diana de arriba a la izquierda y toca otra vez.');
  } else if (mode === 'aim' || mode === 'touch') {
    if (state?.phase === 'play' && state.ammo <= 0) { audio.sfx.empty(); navigator.vibrate?.(10); return; }
    holdUntil = performance.now() + 160; bang(); sendAim(mode === 'aim' ? aimer.point(s) : touch, 's');
  }
}
let finger = null;
const trigger = $('trigger');
trigger.addEventListener('pointerdown', (e) => {
  if (mode === 'start' || mode === 'dead' || finger) return;
  audio.unlock();
  finger = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
  trigger.setPointerCapture(e.pointerId);
  if (mode !== 'touch') pull();
});
trigger.addEventListener('pointermove', (e) => {
  if (!finger || finger.id !== e.pointerId || mode !== 'touch') return;
  const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
  finger.x = e.clientX; finger.y = e.clientY; finger.moved += Math.hypot(dx, dy);
  touch.x = Math.max(0, Math.min(1, touch.x + (dx / innerWidth) * 1.3)); touch.y = Math.max(0, Math.min(1, touch.y + (dy / innerWidth) * 1.6));
  const now = performance.now(); if (now - sentAt > client.rate) { sentAt = now; sendAim(touch); }
});
const release = (fire) => (e) => {
  if (!finger || finger.id !== e.pointerId) return;
  const tap = finger.moved < 12; finger = null;
  if (fire && mode === 'touch' && tap) pull();
};
trigger.addEventListener('pointerup', release(true));
trigger.addEventListener('pointercancel', release(false));
trigger.addEventListener('click', () => { if (mode === 'start') { audio.unlock(); begin(); } }); // el permiso de iOS necesita un click
let level; try { level = localStorage.getItem('pollo-mira'); } catch {}
function setLevel(k) { level = Object.hasOwn(LEVELS, k || '') ? k : 'normal'; aimer.level = LEVELS[level]; $('level').textContent = `Mira: ${LEVELS[level].name}`; try { localStorage.setItem('pollo-mira', level); } catch {} }
setLevel(level);
$('level').addEventListener('click', () => { const k = Object.keys(LEVELS); setLevel(k[(k.indexOf(level) + 1) % k.length]); navigator.vibrate?.(15); });
$('center').addEventListener('click', () => go('recenter'));
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
if (mode === 'start') render();
