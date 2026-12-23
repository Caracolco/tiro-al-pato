// Conexión pantalla <-> celular. Vía principal: WebRTC (PeerJS). Respaldo: MQTT por WebSocket.
import { CONFIG } from './config.js?v=2612231550';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function randomId(n = 10) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (v) => ALPHABET[v % ALPHABET.length]).join('');
}
const peerId = (room) => `tiro-al-pato-${room}`;
const topic = (room) => `tiro-al-pato/${room}`;
const newPeer = (id) => (id ? new Peer(id, CONFIG.peer || {}) : new Peer(CONFIG.peer || {}));

let mqttLib;
function loadMqtt() {
  mqttLib ||= new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/mqtt.min.js';
    s.onload = () => ok(globalThis.mqtt);
    s.onerror = () => { mqttLib = null; fail(new Error('mqtt')); };
    document.head.append(s);
  });
  return mqttLib;
}
// Canal aparte para la mira: sin orden ni reenvíos. En el canal normal, un dato perdido frena a todos los que vienen detrás.
function fastChannel(conn, onData) {
  try {
    const ch = conn.peerConnection.createDataChannel('mira', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 });
    if (onData) ch.onmessage = (e) => { const m = parse(e.data); if (m && typeof m === 'object') onData(m); };
    return ch;
  } catch { return null; }
}
const parse = (raw) => { try { return JSON.parse(raw); } catch { return null; } };

/** Pantalla. onMessage(cid, msg, link); onStatus({peer, relay}); onRoom(room) si hay que cambiar de sala. */
export function createHost({ room, onMessage, onStatus, onRoom }) {
  const status = { peer: false, relay: false };
  const set = (k, v) => { status[k] = v; onStatus({ ...status }); };
  let peer, relay, retry;

  function openPeer() {
    peer = newPeer(peerId(room));
    peer.on('open', () => set('peer', true));
    peer.on('disconnected', () => {
      set('peer', false);
      clearTimeout(retry);
      retry = setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000);
    });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { // la pestaña anterior sigue ocupando la sala
        peer.destroy(); relay?.end(true);
        room = randomId(); onRoom(room); openPeer(); openRelay();
      } else if (['network', 'server-error', 'socket-error'].includes(e.type) && peer.destroyed) {
        clearTimeout(retry); retry = setTimeout(openPeer, 4000);
      }
    });
    peer.on('connection', (conn) => {
      let cid = null;
      const link = { kind: 'p2p', fast: false, send: (m) => { if (conn.open) conn.send(m); }, close: () => conn.close() };
      conn.on('open', () => {
        let ackAt = 0;
        const ch = fastChannel(conn, (m) => {
          const now = performance.now();
          if (now - ackAt > 300 && ch.readyState === 'open') { ackAt = now; ch.send('{"t":"ok"}'); } // confirma que sí está llegando
          if (cid && m.t === 'a') onMessage(cid, m, link);
        });
        link.fast = !!ch;
      });
      conn.on('data', (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'hi' && typeof m.cid === 'string') cid = m.cid.slice(0, 24);
        if (cid) onMessage(cid, m, link);
      });
    });
  }
  async function openRelay() {
    if (!CONFIG.mqttUrl) return;
    const myRoom = room;
    try {
      const lib = await loadMqtt();
      if (myRoom !== room) return;
      relay = lib.connect(CONFIG.mqttUrl, { reconnectPeriod: 5000, connectTimeout: 8000 });
    } catch { return; }
    const client = relay, links = new Map();
    client.on('connect', () => client.subscribe(`${topic(myRoom)}/up`, (e) => { if (!e) set('relay', true); }));
    client.on('close', () => { if (client === relay) set('relay', false); });
    client.on('error', () => {});
    client.on('message', (_, raw) => {
      const p = parse(raw.toString());
      if (!p || typeof p.c !== 'string' || !/^[a-z0-9]{1,24}$/.test(p.c) || !p.m) return;
      if (!links.has(p.c)) {
        links.set(p.c, { kind: 'relay', close() {}, send: (m) => client.publish(`${topic(myRoom)}/down/${p.c}`, JSON.stringify(m)) });
      }
      onMessage(p.c, p.m, links.get(p.c));
    });
  }
  openPeer(); openRelay();
}

/** Celular. Se reconecta solo. onState('connecting'|'online'|'lost'); onMessage(msg). */
export function createClient({ room, cid, onMessage, onState, onPing }) {
  let active = null, attempt = 0, peer, relay, timers = [], lastSeen = 0;
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const cleanup = () => {
    timers.forEach(clearTimeout); timers = [];
    try { peer?.destroy(); } catch {}
    try { relay?.end(true); } catch {}
    peer = relay = active = null;
  };
  // La conexión directa siempre le gana al servidor de respaldo, aunque llegue después.
  function adopt(link) {
    if (active === link) return true;
    if (active?.direct) { active.send({ t: 'hi', cid }); return false; } // la pantalla se pasó al respaldo: que vuelva
    active = link; onState('online', link.direct);
    if (link.direct && relay) { const r = relay; relay = null; setTimeout(() => r.end(true), 500); }
    return true;
  }
  function receive(link, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'welcome' && !adopt(link)) return;
    if (!active) return m.t === 'full' ? onMessage(m) : undefined;
    if (m.t === 'welcome') link.fastOk = !!m.fast;
    if (m.t === 'pong' && m.k) onPing?.(Math.round(performance.now() - m.k), link.direct, m.got, link.quick);
    lastSeen = Date.now(); onMessage(m);
  }
  function start() {
    cleanup();
    const mine = ++attempt;
    const hello = { t: 'hi', cid };
    onState('connecting');
    if (globalThis.Peer) {
      const p = (peer = newPeer());
      p.on('open', () => {
        const conn = p.connect(peerId(room), { reliable: true, serialization: 'json' });
        let ch = null, okAt = -Infinity, probeAt = 0;
        const link = {
          direct: true, rate: 16, send: (m) => { if (conn.open) conn.send(m); },
          aim(m) {
            // El canal rápido solo se usa mientras la pantalla confirme que recibe; si no, va por el normal.
            const now = performance.now(), open = link.fastOk && ch?.readyState === 'open', works = (link.quick = open && now - okAt < 1200);
            if (works) { if (ch.bufferedAmount < 400) ch.send(JSON.stringify(m)); return; }
            if (open && now - probeAt > 500) { probeAt = now; try { ch.send('{"t":"f"}'); } catch {} }
            if (conn.open && !(conn.dataChannel?.bufferedAmount > 400)) conn.send(m); // no acumular posiciones viejas
          },
        };
        conn.on('open', () => { ch = fastChannel(conn, (m) => { if (m.t === 'ok') okAt = performance.now(); }); conn.send(hello); });
        conn.on('data', (m) => mine === attempt && receive(link, m));
        conn.on('close', () => { if (mine === attempt && active === link) start(); });
      });
      p.on('error', () => {});
    }
    if (CONFIG.mqttUrl) later(async () => {
      if (active || mine !== attempt) return;
      let lib; try { lib = await loadMqtt(); } catch { return; }
      if (active || mine !== attempt) return;
      const c = (relay = lib.connect(CONFIG.mqttUrl, { reconnectPeriod: 3000, connectTimeout: 8000 }));
      const link = { rate: 33, send: (m) => c.publish(`${topic(room)}/up`, JSON.stringify({ c: cid, m })) };
      // El servidor público deja pasar pocos mensajes por segundo: van pocos paquetes con varias posiciones cada uno.
      let batch = [], flushAt = 0;
      link.aim = (m) => {
        const now = performance.now(); batch.push([m.k, m.x, m.y]); if (batch.length > 12) batch.shift();
        if (now - flushAt < 125 || !c.connected || c.stream?.socket?.bufferedAmount > 1500) return;
        flushAt = now; link.send({ t: 'a', b: batch }); batch = [];
      };
      c.on('connect', () => c.subscribe(`${topic(room)}/down/${cid}`, () => { if (!active) link.send(hello); }));
      c.on('message', (_, raw) => mine === attempt && receive(link, parse(raw.toString())));
      c.on('error', () => {});
    }, CONFIG.fallbackMs);
    later(() => { if (!active && mine === attempt) { onState('lost'); later(start, 3000); } }, 16000);
  }
  setInterval(() => {
    if (!active) return;
    if (Date.now() - lastSeen > 7000) start(); else active.send({ t: 'ping', k: performance.now() });
  }, 1500);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && active) { lastSeen = Date.now() - 4500; active.send({ t: 'ping' }); }
  });
  start();
  return { send: (m) => active?.send(m), aim: (m) => active?.aim(m), get rate() { return active?.rate ?? 50; }, retry: start };
}
