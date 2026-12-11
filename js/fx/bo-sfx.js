// Sonido compartido de Sala de Control. Los avisos del residente se silencian
// también en el dispositivo docente, incluso al previsualizar un examen.
import { getAudioState, onAudioChange } from './audio.js?v=20261211hold';
import { isAdscrito, isDocenteSilentDevice } from '../perfil.js?v=20261211hold';

// Solo suenan los avisos del panel docente; los residentes operan en silencio total (100% visual + háptico).
const docenteCues = new Set(['entrance', 'docenteOpen', 'granted', 'denied', 'launch', 'unlock', 'alertSoft', 'exitAlert', 'tab']);
const residentCues = new Set(['lockSeal', 'examStep', 'examAnswer', 'examWarn', 'examUnlock', 'scoreReveal', 'residentMessage', 'revealHeart', 'revealRise', 'revealHit', 'pick', 'reveal', 'confirm', 'cancel', 'grade', 'back', 'hover']);
const gradeNotes = { R1: 72, R2: 82, R3: 98, R4: 110 };
const muted = () => getAudioState().muted || getAudioState().fxVol === 0;
let ctx;
let input;
let lastHover = -Infinity;

export function boSfxAllowed(kind) {
  if (muted()) return false;
  if (residentCues.has(kind)) return false;
  if (docenteCues.has(kind)) return !(isDocenteSilentDevice()) && (kind === 'denied' || isAdscrito());
  return isAdscrito() && !isDocenteSilentDevice();
}

function impulse(audio, seconds = 2.2, decay = 3.2) {
  const rate = audio.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = audio.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

let noiseBuf;
function engine() {
  if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    ctx = new Audio();
    input = ctx.createGain();
    // Cadena limpia: brillo suave, compresión ligera y una sala con reverberación corta.
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 9500;
    tone.Q.value = 0.2;
    const dynamics = ctx.createDynamicsCompressor();
    dynamics.threshold.value = -16;
    dynamics.ratio.value = 2.5;
    dynamics.attack.value = 0.004;
    dynamics.release.value = 0.2;
    input.connect(tone);
    tone.connect(dynamics);
    // Espacio: una sala larga y un eco que se va apagando, como en el vacío.
    try {
      const room = ctx.createConvolver();
      room.buffer = impulse(ctx, 3.8, 2.4);
      const send = ctx.createGain();
      send.gain.value = 0.46;
      tone.connect(send);
      send.connect(room);
      room.connect(dynamics);
      const echo = ctx.createDelay(1);
      echo.delayTime.value = 0.34;
      const fb = ctx.createGain();
      fb.gain.value = 0.36;
      const dark = ctx.createBiquadFilter();
      dark.type = 'lowpass';
      dark.frequency.value = 3600;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      tone.connect(echo);
      echo.connect(dark);
      dark.connect(fb);
      fb.connect(echo);
      dark.connect(wet);
      wet.connect(dynamics);
    } catch {}
    dynamics.connect(ctx.destination);
    const len = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    onAudioChange(() => {
      const t = ctx.currentTime;
      input.gain.cancelScheduledValues(t);
      input.gain.setTargetAtTime(muted() ? 0 : (getAudioState().fxVol / 100), t, 0.012);
    });
    input.gain.value = getAudioState().fxVol / 100;
  }
  return ctx;
}

export function unlockBoSfx() {
  if (muted()) return;
  try {
    const audio = engine();
    if (audio?.state === 'suspended') audio.resume().catch(() => {});
  } catch {}
}

function voice(t, f, dur, vol, type = 'sine', attack = 0.004, glideTo = 0) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur * 0.8);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(input);
  o.onended = () => { o.disconnect(); g.disconnect(); };
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Campanita estelar: dos senos casi iguales que titilan, una octava de brillo y
// un parcial inarmónico muy corto; colas largas que se pierden en el eco.
function bell(t, f, dur = 0.9, vol = 0.05) {
  const d = dur * 1.5;
  voice(t, f, d, vol * 0.8, 'sine', 0.006);
  voice(t, f * 1.0035, d, vol * 0.55, 'sine', 0.01);
  voice(t, f * 2, d * 0.55, vol * 0.16, 'sine', 0.004);
  voice(t, f * 4.07, d * 0.16, vol * 0.05, 'sine', 0.002);
}
// Destellos: notas altas y breves, como estrellas que parpadean
function twinkle(t, n = 4, vol = 0.018) {
  const STARS = [1567.98, 1760, 2093, 2349.32, 2637.02, 3135.96];
  for (let i = 0; i < n; i++) bell(t + i * 0.085 + Math.random() * 0.03, STARS[(i * 2 + Math.floor(Math.random() * 2)) % STARS.length], 0.5, vol * (1 - i * 0.12));
}
function arp(t, freqs, gap = 0.07, dur = 1.1, vol = 0.045) {
  freqs.forEach((f, i) => bell(t + i * gap, f, dur, vol * (1 - i * 0.06)));
}
function pad(t, freqs, dur = 1.6, vol = 0.018) {
  freqs.forEach((f) => { voice(t, f, dur, vol, 'triangle', 0.25); voice(t, f * 1.004, dur, vol * 0.7, 'sine', 0.3); });
}
function air(t, dur = 0.35, vol = 0.05, from = 500, to = 2600) {
  if (!noiseBuf) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(from, t);
  bp.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(input);
  src.onended = () => { src.disconnect(); bp.disconnect(); g.disconnect(); };
  src.start(t);
  src.stop(t + dur + 0.02);
}
const tick = (t, f = 2600, vol = 0.02) => voice(t, f, 0.03, vol, 'sine', 0.002);
const sub = (t, from = 110, to = 55, dur = 0.8, vol = 0.12) => voice(t, from, dur, vol, 'sine', 0.01, to);

const GRADE_ROOT = { R1: 523.25, R2: 587.33, R3: 659.25, R4: 698.46 };
// Escala lidia: suena abierta, «espacial»
const swap = (t) => { air(t, 0.5, 0.028, 2600, 700); twinkle(t + 0.02, 2, 0.016); };
const access = (t) => {
  air(t, 1.2, 0.035, 200, 4200);
  arp(t + 0.08, [440, 554.37, 622.25, 659.25, 880, 1108.73], 0.08, 1.6, 0.04);
  pad(t, [220, 329.63, 493.88], 2.6, 0.012);
  twinkle(t + 0.6, 3, 0.014);
};
const warning = (t) => { bell(t, 987.77, 0.5, 0.07); bell(t + 0.18, 739.99, 0.7, 0.065); };
const seal = (t) => { sub(t, 98, 49, 1.4, 0.12); pad(t + 0.02, [293.66, 440, 622.25], 2.6, 0.015); air(t, 1.1, 0.035, 3200, 300); twinkle(t + 0.4, 3, 0.012); };
const unlocked = (t) => { arp(t, [659.25, 987.77, 1318.5, 1975.53], 0.08, 1.1, 0.04); };
// Entrada de la Dra. (5 s): el vacío se enciende, la luz se abre y aparecen las estrellas
const entrance = (t) => {
  sub(t, 82, 41, 2.6, 0.1);
  pad(t, [110, 164.81, 246.94], 4.6, 0.016);
  pad(t + 0.6, [329.63, 493.88], 4, 0.01);
  air(t + 0.1, 1.8, 0.03, 180, 2600);
  twinkle(t + 0.9, 3, 0.01);
  air(t + 1.9, 2.2, 0.03, 500, 5200);
  arp(t + 1.95, [440, 554.37, 659.25, 830.61, 987.77, 1318.51], 0.14, 2.2, 0.036);
  twinkle(t + 3.4, 5, 0.014);
  [1760, 2217.46, 2637.02].forEach((f, i) => bell(t + 4.1 + i * 0.04, f, 1.4, 0.02));
};
const CUES = {
  hover(t) {
    if (t - lastHover < 0.085) return;
    lastHover = t;
    tick(t, 3400, 0.01);
  },
  grade: swap, back: swap, tab: swap,
  pick: (t) => { bell(t, 1318.51, 0.35, 0.032); bell(t + 0.06, 1975.53, 0.35, 0.018); },
  entrance,
  reveal(t, grade) {
    const r = GRADE_ROOT[grade] ?? GRADE_ROOT.R2;
    air(t, 0.6, 0.04, 400, 3000);
    sub(t, 110, 55, 0.9, 0.08);
    arp(t + 0.08, [r, r * 1.26, r * 1.5, r * 2, r * 2.52], 0.09, 1.6, 0.045);
    twinkle(t + 0.5, 3, 0.012);
  },
  confirm: access, cancel: (t) => { bell(t, 659.25, 0.4, 0.04); bell(t + 0.08, 493.88, 0.55, 0.035); },
  docenteOpen: access, denied: warning, granted: access,
  launch: seal, unlock: unlocked, alertSoft: warning, lockSeal: seal,
  examStep: (t) => tick(t, 2200, 0.02),
  examAnswer: (t) => { bell(t, 1046.5, 0.35, 0.04); tick(t, 3000, 0.012); },
  examWarn: warning, examUnlock: unlocked,
  residentMessage: (t, kind) => (kind === 'alerta' ? warning(t) : arp(t, [783.99, 1174.66], 0.09, 0.8, 0.04)),
  scoreReveal(t, score) {
    air(t, 0.8, 0.045, 300, 3200);
    sub(t, 110, 55, 1.1, 0.09);
    const chord = score == null ? [523.25, 659.25, 783.99, 1046.5]
      : score >= 80 ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : score >= 60 ? [523.25, 698.46, 783.99, 1046.5]
      : [440, 523.25, 659.25];
    arp(t + 0.12, chord, 0.11, 1.9, 0.05);
    pad(t + 0.1, [chord[0] / 2, chord[2] / 2], 2.4, 0.014);
  },
  // Revelación: latido grave (lub-dub), ascenso de tensión y el golpe final
  revealHeart(t, k = 0) {
    sub(t, 72 + k * 18, 40, 0.22, 0.16 + k * 0.06);
    sub(t + 0.17, 62 + k * 14, 36, 0.2, 0.11 + k * 0.05);
  },
  revealRise(t, dur = 5) {
    air(t, dur, 0.05, 180, 5200);
    voice(t, 55, dur, 0.035, 'sawtooth', dur * 0.8, 110);
    voice(t, 82.4, dur, 0.02, 'triangle', dur * 0.9, 164.8);
  },
  revealHit(t) {
    sub(t, 120, 30, 1.6, 0.26);
    voice(t, 48, 1.2, 0.16, 'triangle', 0.004, 30);
    air(t, 0.5, 0.09, 6000, 300);
  },
  // Alguien salió de la pantalla: tres llamadas de dos notas, insistentes pero limpias.
  exitAlert(t, kind) {
    const hi = kind === 'lock' ? 880 : 1318.5;
    const lo = kind === 'lock' ? 622.25 : 987.77;
    for (let i = 0; i < 3; i++) {
      const at = t + i * 0.34;
      bell(at, hi, 0.4, 0.085);
      bell(at + 0.13, lo, 0.5, 0.075);
      sub(at, 140, 90, 0.25, 0.07);
    }
    air(t, 1.1, 0.03, 2400, 600);
  },
};

export function boSfx(kind, arg) {
  if (muted() || !boSfxAllowed(kind) || !CUES[kind]) return;
  try {
    const audio = engine();
    if (!audio) return;
    if (audio.state === 'running') {
      CUES[kind](audio.currentTime + 0.012, arg);
      return;
    }
    if (audio.state === 'suspended' && kind !== 'hover') {
      audio.resume().then(() => {
        if (!muted() && boSfxAllowed(kind) && audio.state === 'running') {
          CUES[kind](audio.currentTime + 0.012, arg);
        }
      }).catch(() => {});
    }
  } catch {}
}
