/* ==========================================================================
   Black Ops · Sonido cinematográfico de la portada y del acceso docente
   - AudioContext propio (como docente-voice.js): no depende del bus de residentes,
     así que también suena en el dispositivo de la Dra. Hernández al entrar.
   - Usa los efectos ElevenLabs de assets/sfx; si un archivo aún no está listo,
     toca un respaldo sintetizado para que nunca quede en silencio.
   - Respeta el silencio global de audio.js.
   ========================================================================== */

import { getAudioState } from './audio.js?v=20261122l';

const BASE = new URL('../../assets/sfx/', import.meta.url);
const FILES = {
  impacto: 'impacto-st.mp3',
  riser: 'riser-st.mp3',
  whsh: 'whsh-st.mp3',
  swoosh: 'swoosh-st.mp3',
  glitch: 'glitch-st.mp3',
  epicboom: 'epicboom-st.mp3',
  power: 'power-on.mp3',
  alert: 'alert.mp3',
};

// Tono de cada grado para el brillo de la carta (MIDI)
const GRADE_ROOT = { R1: 69, R2: 72, R3: 74, R4: 77 };

let ctx = null;
let master = null;
const raw = new Map();
const buffers = new Map();
let lastHover = 0;

const muted = () => {
  try { return Boolean(getAudioState()?.muted); } catch { return false; }
};

function fetchRaw(name) {
  if (!raw.has(name)) {
    raw.set(name, fetch(new URL(FILES[name], BASE)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  }
  return raw.get(name);
}

function engine() {
  if (ctx && ctx.state !== 'closed') {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.004;
  comp.release.value = 0.25;
  master = ctx.createGain();
  master.gain.value = 0.85;
  master.connect(comp);
  comp.connect(ctx.destination);
  Object.keys(FILES).forEach((name) => {
    fetchRaw(name)
      .then((b) => (b ? ctx.decodeAudioData(b.slice(0)) : null))
      .then((ab) => { if (ab) buffers.set(name, ab); })
      .catch(() => {});
  });
  return ctx;
}

/** Descarga los archivos sin crear audio (no requiere gesto). */
export function prefetchBoSfx() {
  Object.keys(FILES).forEach(fetchRaw);
}

/** Crea y desbloquea el contexto con el primer gesto. */
export function unlockBoSfx() {
  try { engine(); } catch {}
}

const midiHz = (n) => 440 * 2 ** ((n - 69) / 12);

function sample(name, t, { vol = 1, offset = 0, dur = null, fadeOut = 0.25, rate = 1, cutoff = null } = {}) {
  const buf = buffers.get(name);
  if (!buf) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  const len = Math.min(dur ?? Infinity, (buf.duration - offset) / rate);
  g.gain.setValueAtTime(vol, t);
  if (fadeOut > 0 && len > fadeOut) {
    g.gain.setValueAtTime(vol, t + len - fadeOut);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  }
  let node = src;
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    src.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(master);
  src.start(t, offset);
  src.stop(t + len + 0.05);
  return true;
}

function tone(freq, t, dur, vol, type = 'sine', { glideTo = null, cutoff = null } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o;
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    o.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(t, dur, vol, { from = 400, to = 4000, type = 'bandpass' } = {}) {
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t);
  src.stop(t + dur + 0.05);
}

const thump = (t, vol = 0.5) => tone(110, t, 0.5, vol, 'sine', { glideTo: 38 });

const CUES = {
  hover() {
    const now = performance.now();
    if (now - lastHover < 70) return;
    lastHover = now;
    const t = ctx.currentTime + 0.005;
    tone(midiHz(96), t, 0.05, 0.035, 'sine');
  },
  grade() {
    const t = ctx.currentTime + 0.01;
    if (!sample('whsh', t, { vol: 0.55 })) noise(t, 0.35, 0.18, { from: 300, to: 5000 });
    thump(t + 0.08, 0.45);
    tone(midiHz(57), t + 0.08, 0.9, 0.06, 'sawtooth', { cutoff: 900 });
  },
  back() {
    const t = ctx.currentTime + 0.01;
    if (!sample('whsh', t, { vol: 0.35, rate: 0.8 })) noise(t, 0.3, 0.12, { from: 4000, to: 300 });
  },
  pick() {
    const t = ctx.currentTime + 0.01;
    // Tramo final del riser: sube justo hasta que se abre la carta
    if (!sample('riser', t, { vol: 0.5, offset: 3.9, dur: 0.55, fadeOut: 0.05 })) noise(t, 0.5, 0.2, { from: 500, to: 7000 });
    tone(midiHz(81), t, 0.08, 0.06, 'square', { cutoff: 3000 });
  },
  reveal(grade = 'R2') {
    const t = ctx.currentTime + 0.01;
    if (!sample('impacto', t, { vol: 0.75, dur: 2.2, fadeOut: 0.8 })) thump(t, 0.8);
    const root = GRADE_ROOT[grade] || 72;
    [0, 4, 7, 12, 16].forEach((iv, i) => tone(midiHz(root + iv), t + 0.12 + i * 0.07, 1.4, 0.05, 'triangle'));
    if (grade === 'R4') [19, 24].forEach((iv, i) => tone(midiHz(root + iv), t + 0.5 + i * 0.09, 1.6, 0.04, 'sine'));
    noise(t + 0.05, 0.9, 0.05, { from: 6000, to: 12000, type: 'highpass' });
  },
  confirm() {
    const t = ctx.currentTime + 0.01;
    if (!sample('power', t, { vol: 0.55, dur: 1.6, fadeOut: 0.5 })) tone(midiHz(48), t, 1.2, 0.2, 'sawtooth', { glideTo: midiHz(60), cutoff: 1500 });
    [72, 76, 79, 84].forEach((n) => tone(midiHz(n), t + 0.15, 1.3, 0.045, 'triangle'));
  },
  cancel() {
    const t = ctx.currentTime + 0.01;
    tone(midiHz(64), t, 0.18, 0.08, 'triangle', { glideTo: midiHz(52) });
    noise(t, 0.25, 0.06, { from: 3000, to: 300, type: 'lowpass' });
  },
  docenteOpen() {
    const t = ctx.currentTime + 0.01;
    if (!sample('glitch', t, { vol: 0.4, dur: 0.5, fadeOut: 0.15 })) noise(t, 0.2, 0.15, { from: 800, to: 3000 });
    tone(midiHz(45), t, 0.7, 0.12, 'sawtooth', { cutoff: 700 });
  },
  denied() {
    const t = ctx.currentTime + 0.01;
    tone(midiHz(50), t, 0.16, 0.16, 'square', { cutoff: 1200 });
    tone(midiHz(50), t + 0.2, 0.22, 0.16, 'square', { cutoff: 1200 });
  },
  granted() {
    const t = ctx.currentTime + 0.01;
    if (!sample('glitch', t, { vol: 0.35, dur: 0.45, fadeOut: 0.1 })) noise(t, 0.3, 0.15);
    if (!sample('riser', t + 0.05, { vol: 0.45, offset: 3.2, dur: 1.2, fadeOut: 0.05 })) noise(t, 1.2, 0.2, { from: 300, to: 8000 });
    if (!sample('epicboom', t + 1.25, { vol: 0.8, dur: 3.6, fadeOut: 1.4 })) thump(t + 1.25, 0.9);
    [57, 64, 69, 72].forEach((n, i) => tone(midiHz(n), t + 1.3 + i * 0.03, 2.6, 0.045, 'sawtooth', { cutoff: 1400 }));
  },
};

/** Toca una señal de la portada: hover, grade, back, pick, reveal, confirm, cancel, docenteOpen, denied, granted. */
export function boSfx(kind, arg) {
  if (muted()) return;
  try {
    if (!engine()) return;
    CUES[kind]?.(arg);
  } catch {}
}
