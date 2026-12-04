// Sonido compartido de Sala de Control. Los avisos del residente se silencian
// también en el dispositivo docente, incluso al previsualizar un examen.
import { getAudioState, onAudioChange } from './audio.js?v=20261208a';
import { isAdscrito, isDocenteSilentDevice } from '../perfil.js?v=20261208a';

const residentCues = new Set(['lockSeal', 'examStep', 'examAnswer', 'examWarn', 'examUnlock', 'scoreReveal', 'residentMessage']);
const gradeNotes = { R1: 72, R2: 82, R3: 98, R4: 110 };
const muted = () => getAudioState().muted || getAudioState().fxVol === 0;
let ctx;
let input;
let lastHover = -Infinity;

export function boSfxAllowed(kind) {
  return !muted() && (!residentCues.has(kind) || !(isAdscrito() || isDocenteSilentDevice()));
}

function engine() {
  if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    ctx = new Audio();
    input = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    filter.Q.value = 0.35;
    const dynamics = ctx.createDynamicsCompressor();
    dynamics.threshold.value = -18;
    dynamics.ratio.value = 3;
    input.connect(filter);
    filter.connect(dynamics);
    dynamics.connect(ctx.destination);
    for (const [delay, pan] of [[0.19, -0.35], [0.27, 0.35]]) {
      const echo = ctx.createDelay(0.3);
      echo.delayTime.value = delay;
      const level = ctx.createGain();
      level.gain.value = 0.12;
      filter.connect(echo);
      echo.connect(level);
      if (ctx.createStereoPanner) {
        const stereo = ctx.createStereoPanner();
        stereo.pan.value = pan;
        level.connect(stereo);
        stereo.connect(dynamics);
      } else level.connect(dynamics);
    }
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

function pulse(t, from, to, duration, volume, type = 'sine') {
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, t);
  oscillator.frequency.exponentialRampToValueAtTime(to, t + duration * 0.75);
  envelope.gain.setValueAtTime(0.0001, t);
  envelope.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.045, duration / 3));
  envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  oscillator.connect(envelope);
  envelope.connect(input);
  oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  oscillator.start(t);
  oscillator.stop(t + duration);
}

function notes(t, frequencies, duration = 0.7, volume = 0.065) {
  frequencies.forEach((f, i) => pulse(t + i * 0.052, f, f, duration, volume));
}

const swap = (t) => {
  pulse(t, 96, 44, 0.26, 0.10);
  pulse(t, 260, 180, 0.12, 0.018);
};
const seal = (t) => pulse(t, 92, 36, 0.78, 0.28);
const warning = (t) => {
  pulse(t, 140, 110, 0.22, 0.10, 'triangle');
  pulse(t + 0.21, 125, 90, 0.28, 0.08);
};
const access = (t) => {
  seal(t);
  notes(t + 0.12, [73.4, 110, 164.8], 0.98);
};
const unlocked = (t) => notes(t, [98, 146.8], 0.6);
const CUES = {
  hover(t) {
    if (t - lastHover < 0.085) return;
    lastHover = t;
    pulse(t, 130, 64, 0.036, 0.028);
  },
  grade: swap, back: swap, tab: swap,
  pick: (t) => pulse(t, 72, 128, 0.26, 0.10),
  reveal(t, grade) {
    const root = gradeNotes[grade] ?? gradeNotes.R2;
    seal(t);
    notes(t + 0.12, [root, root * 1.5, root * 2], 0.9);
  },
  confirm: access, cancel: (t) => pulse(t, 96, 54, 0.22, 0.08),
  docenteOpen: access, denied: warning, granted: access,
  launch: seal, unlock: unlocked, alertSoft: warning, lockSeal: seal,
  examStep: (t) => pulse(t, 110, 72, 0.075, 0.035),
  examAnswer: (t) => pulse(t, 72, 105, 0.12, 0.055),
  examWarn: warning, examUnlock: unlocked,
  residentMessage: (t, kind) => (kind === 'alerta' ? warning(t) : notes(t, [98, 119], 0.34, 0.048)),
  scoreReveal(t, score) {
    seal(t);
    const third = score == null ? 110 : (score < 60 ? 87.3 : (score >= 80 ? 92.5 : 110));
    notes(t + 0.15, [73.4, third, 146.8], 1.45);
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
