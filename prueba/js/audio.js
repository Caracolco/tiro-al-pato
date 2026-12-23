// Efectos sintetizados: no hay archivos de audio que cargar ni licenciar.
let ctx, master, noiseBuf, muted = false;
export function unlock() {
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
export const running = () => ctx?.state === 'running';
export function setMuted(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.5; }

function env(g, t, peak, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
function tone(f0, f1, dur, { type = 'square', vol = 0.2, at = 0 } = {}) {
  if (!running()) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, vol, dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { f0 = 3000, f1 = 300, vol = 0.5, type = 'lowpass', at = 0 } = {}) {
  if (!running()) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = type;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, vol, dur); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.02);
}
const tune = (notes, step, type) => notes.forEach((n, i) => n && tone(n, n, step * 0.9, { at: i * step, vol: 0.13, type }));
export const sfx = {
  shot() { noise(0.28, { f0: 7000, f1: 180, vol: 0.9 }); tone(190, 40, 0.16, { vol: 0.5 }); },
  empty() { tone(1400, 900, 0.04, { vol: 0.12 }); },
  quack() { [0, 0.11, 0.22].forEach((at) => tone(430, 620, 0.06, { type: 'sawtooth', vol: 0.11, at })); tone(520, 900, 0.2, { type: 'sawtooth', vol: 0.12, at: 0.34 }); }, // co-co-co-cóoo
  hit() { tone(900, 1500, 0.08, { vol: 0.15 }); tone(620, 240, 0.25, { type: 'sawtooth', vol: 0.14, at: 0.07 }); },
  fall() { tone(1300, 260, 0.6, { vol: 0.07 }); },
  thud() { noise(0.16, { f0: 700, f1: 90, vol: 0.7 }); tone(130, 50, 0.12, { type: 'sine', vol: 0.4 }); },
  laugh() { [0, 1, 2, 3, 4].forEach((i) => tone(420 - i * 25, 300 - i * 20, 0.09, { at: i * 0.13, vol: 0.16 })); },
  got() { tune([523, 659, 784, 1047], 0.08); },
  round() { [[520, 700, 0.14, 0], [700, 760, 0.1, 0.17], [760, 1050, 0.22, 0.3], [1050, 1120, 0.35, 0.53], [1100, 560, 0.4, 0.88]].forEach(([a, b, d, at]) => tone(a, b, d, { type: 'sawtooth', vol: 0.12, at })); }, // quiquiriquí
  perfect() { tune([523, 523, 659, 784, 659, 784, 1047], 0.1); },
  over() { tune([440, 415, 392, 370, 0, 294], 0.17); },
  ready() { tone(700, 700, 0.06); tone(1050, 1050, 0.1, { at: 0.08 }); },
};
