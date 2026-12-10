/* ==========================================================================
   Anfiteatro · Motor de bloqueo simultáneo y examen anti-trampa
   Mientras la Dra. Hernández prepara el examen, los R2 navegan libremente.
   En cuanto activa el examen, a todos se les bloquea la interfaz con una
   animación simultánea y entran al examen blindado bajo vigilancia en vivo.
   ========================================================================== */

import { perfil, perfilId, isAdscrito, setPerfil, markBody, profileByCode, ALL_RESIDENTS } from '../perfil.js?v=20261208o';
import { BOOT_KEY, ROLE_KEY } from './boot.js?v=20261208o';
import { boSfx, boSfxAllowed, unlockBoSfx } from './bo-sfx.js?v=20261208o';
import { nxTransition, nxTransitioning, nxSwap } from './nx-transition.js?v=20261208o';
import { esc, toast } from '../ui.js?v=20261208o';
import { detectCurrentBrowser } from './browser-check.js?v=20261208o';
import { gradeSeal } from './atlas.js?v=20261208o';
import { caseChains, caseOf } from './exam-cases.js?v=20261208o';
import { installExamGuard } from './exam-guard.js?v=20261208o';
const GRADE_INK = { R1: '#3d5f86', R2: '#3f7a5c', R3: '#a8741a', R4: '#8e2440' };

const ENDPOINT = '/api/examen';

const SECTION_LABELS = {
  espera: 'En espera de examen',
  portada: 'Selección de perfil',
};

function rng(seed) {
  let h = 2166136261;
  const s = String(seed || 'anfiteatro');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

function seededShuffle(arr, seed) {
  const out = [...arr];
  const rand = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}


/** Orden de preguntas que vio un residente (posición mostrada → pregunta original) en un examen cargado.
 *  Las preguntas de un mismo caso clínico se revuelven como un bloque y conservan su orden. */
export function examOrderFor(sessionId, residentId, n, list = null) {
  const chains = list && list.length === n ? caseChains(list) : Array.from({ length: n }, (_, i) => [i]);
  return seededShuffle(chains, `${sessionId}:${residentId}:questions`).flat();
}

/** Orden en que el residente ve los incisos de una pregunta (posición mostrada → inciso original). */
export function optionOrderFor(sessionId, residentId, orig, n) {
  return seededShuffle(Array.from({ length: n }, (_, i) => ({ i })), `${sessionId}:${residentId}:opts:${orig}`).map((o) => o.i);
}

function currentSectionLabel() {
  const h = (location.hash || '#/espera').replace(/^#\/?/, '').split('?')[0].toLowerCase() || 'espera';
  return SECTION_LABELS[h] || h;
}

async function apiPost(body) {
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (!r.ok) {
    let code = '';
    try { code = (await r.json())?.error || ''; } catch {}
    throw new Error(`HTTP ${r.status}${code ? ` ${code}` : ''}`);
  }
  return r.json();
}

export async function fetchExamBoard() {
  const r = await fetch(ENDPOINT, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export const perfilCode = () => (perfilId() === 'mario' ? '12' : '1234');
let entryShutFor = null;
export async function adminExamAction(action, extra = {}) {
  const code = perfilCode();
  return apiPost({ action, code, ...extra });
}

let mounted = false;
let activeSessionId = null;
let lockdownRoot = null;
let blockedRoot = null;
let pillEl = null;
let lockedHash = '';

const BROWSER = detectCurrentBrowser();
export const currentBrowserInfo = () => BROWSER;

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const MIN_EXIT_SEC = 2; // salidas más cortas = «parpadeo» (no cuentan)
const COUNTED = new Set(['salida', 'recarga']);
const ASSIST_SEC = 1.2; // foco perdido sin salir de la pestaña más que esto = abrió un asistente o panel encima

const storeKey = (sessionId, id) => `bo:exam:${sessionId}:${id}`;
function loadLocal(sessionId, id) {
  try { return JSON.parse(localStorage.getItem(storeKey(sessionId, id)) || 'null'); } catch { return null; }
}
function saveLocal(sessionId, id, data) {
  try { localStorage.setItem(storeKey(sessionId, id), JSON.stringify(data)); } catch {}
}

const fmtSec = (s) => (s < 10 ? `${(Math.round(s * 10) / 10).toString()} s` : `${Math.round(s)} s`);

/** Mientras el examen está activo, ninguna otra vista puede cambiar el hash. */
export function isExamLockActive() {
  return Boolean(lockdownRoot || blockedRoot || closedRoot);
}

/* ------------------------------------------------------------------
   Sesión cerrada permanente: tras entregar, el residente ya no regresa a la app.
   Solo se libera si la docente reinicia, lanza otro examen o lo libera desde su panel.
   ------------------------------------------------------------------ */
const CLOSED_KEY = 'bo:exam-closed'; // + ':<residente>' (cada pestaña/residente tiene el suyo)
let closedRoot = null;
function readClosed(id = perfilId()) {
  try { return JSON.parse(localStorage.getItem(`${CLOSED_KEY}:${id}`) || 'null'); } catch { return null; }
}
function writeClosed(data) {
  try { localStorage.setItem(`${CLOSED_KEY}:${data.id}`, JSON.stringify(data)); } catch {}
}
function clearClosed(id = perfilId()) {
  try { localStorage.removeItem(`${CLOSED_KEY}:${id}`); } catch {}
}
const closedFor = (id) => {
  const f = readClosed(id);
  return f && f.id === id ? f : null;
};

function showClosedScreen(f) {
  if (!f) return;
  if (closedRoot) return;
  closeLockdownOverlay();
  closeBlockedScreen();
  if (pillEl) pillEl.hidden = true;
  const at = new Date(Number(f.at) || Date.now());
  const hora = at.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
  const fecha = at.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  const root = document.createElement('div');
  root.className = 'bo-closed';
  root.setAttribute('role', 'alertdialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Examen entregado · Sesión cerrada');
  root.innerHTML = `
    <div class="bo-closed-card nx-film">
      <p class="bo-closed-kicker mono">Anfiteatro · Coordinación docente</p>
      <h1 class="bo-closed-title" data-bo-closed-title>${f.confirmed === false ? 'Respuestas guardadas' : 'Examen entregado'}<span>Sesión cerrada</span></h1>
      <div class="bo-closed-name">${esc(String(f.name || 'Residente'))}</div>
      <div class="bo-closed-meta mono">
        <div><span>Entregado</span><b>${esc(hora)} h</b></div>
        <div><span>Fecha</span><b>${esc(fecha)}</b></div>
        ${f.topic ? `<div><span>Examen</span><b>${esc(f.topic)}</b></div>` : ''}
      </div>
      <p class="bo-closed-msg" data-bo-closed-status>${f.confirmed === false ? 'Tus respuestas están guardadas en este dispositivo. Esperando confirmación del servidor.' : 'Tus respuestas quedaron selladas y enviadas a la Dra. Hernández.'}</p>
      ${f.pct != null ? `<p class="bo-closed-grade mono">Calificación: ${esc(f.pct)}%</p>` : ''}
      <p class="bo-closed-foot mono">Solo la coordinación docente puede reabrir la sesión.</p>
    </div>
  `;
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  root.addEventListener('contextmenu', stop);
  document.body.appendChild(root);
  document.body.classList.add('is-exam-locked', 'is-exam-closed');
  closedRoot = root;
  lockedHash = location.hash;
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    root.animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }], {
      duration: 280, easing: 'cubic-bezier(.22,.7,.25,1)',
    });
  }
}


function hideClosedScreen() {
  if (!closedRoot) return;
  closedRoot.remove();
  closedRoot = null;
  document.body.classList.remove('is-exam-closed');
  if (!lockdownRoot && !blockedRoot) document.body.classList.remove('is-exam-locked');
  lockedHash = '';
  try { history.replaceState(null, '', '#/espera'); } catch {}
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

async function confirmPendingDelivery(f) {
  const local = loadLocal(f.sessionId, f.id);
  if (!local?.submitted) return;
  try {
    const r = await apiPost({
      action: 'submit', id: f.id, name: f.name, browser: BROWSER,
      sessionId: f.sessionId, events: local.events || [], ...local.submitted,
    });
    if (r?.me?.state !== 'entregado') return;
    f.confirmed = true;
    f.pct = r.me.scorePct ?? f.pct;
    writeClosed(f);
    const title = closedRoot?.querySelector('[data-bo-closed-title]');
    if (title?.firstChild) title.firstChild.textContent = 'Examen entregado';
    const status = closedRoot?.querySelector('[data-bo-closed-status]');
    if (status) {
      status.textContent = 'Tus respuestas quedaron selladas y enviadas a la Dra. Hernández.';
      if (f.pct != null && !closedRoot.querySelector('.bo-closed-grade')) {
        const grade = document.createElement('p');
        grade.className = 'bo-closed-grade mono';
        grade.textContent = `Calificación: ${f.pct}%`;
        status.after(grade);
      }
    }
  } catch {}
}

/** El servidor manda: si reinició, lanzó otro examen o liberó al residente, se quita el cierre. */
function closedStillValid(f, exam) {
  if (!f || !exam) return Boolean(f);
  if (exam.sessionId !== f.sessionId) return false;
  const rel = exam.released?.[f.id];
  if (rel && rel !== f.released) return false;
  return true;
}

export function initExamLockdownMonitor() {
  if (mounted) return;
  mounted = true;
  const unlockResidentAudio = () => { if (boSfxAllowed('lockSeal')) unlockBoSfx(); };
  document.addEventListener('pointerdown', unlockResidentAudio, { passive: true, capture: true });
  document.addEventListener('keydown', unlockResidentAudio, true);
  if (!isAdscrito()) {
    const f0 = closedFor(perfilId());
    if (f0) showClosedScreen(f0);
  }

  const isOnAdscritoView = () => {
    const h = (location.hash || '').replace(/^#\/?/, '').split('?')[0].toLowerCase();
    return h === 'adscrito';
  };

  const effectiveResident = () => {
    const p = perfil();
    if (ALL_RESIDENTS.some((r) => r.id === p.id)) return p;
    return ALL_RESIDENTS.find((r) => r.id === 'r2_mario') || ALL_RESIDENTS[0];
  };

  // Si algo intenta mover el hash detrás del examen, se regresa al instante
  window.addEventListener('hashchange', () => {
    if (isExamLockActive() && lockedHash && location.hash !== lockedHash) {
      try { history.replaceState(null, '', lockedHash); } catch {}
    }
  }, true);

  // Píldora flotante en modo exploración para que el R2 vea quién es o pueda cambiar de tarjeta antes del examen
  const ensureExplorePill = (examActive) => {
    const inGate = Boolean(document.getElementById('boot-gate')) || document.body.classList.contains('is-landing');
    if (isOnAdscritoView() || examActive || inGate) {
      if (pillEl) pillEl.hidden = true;
      return;
    }
    if (!pillEl) {
      pillEl = document.createElement('div');
      pillEl.className = 'bo-explore-pill mono';
      document.body.appendChild(pillEl);
      pillEl.addEventListener('click', (e) => {
        if (e.target.closest('[data-bo-switch]')) {
          sessionStorage.removeItem(BOOT_KEY);
          location.hash = '#/';
          location.reload();
          return;
        }
        if (e.target.closest('[data-bo-docente]')) {
          if (isAdscrito()) {
            location.hash = '#/adscrito';
            return;
          }
          const code = window.prompt('Clave de Coordinación Docente (Dra. Hernández):', '');
          if (!code) return;
          const prof = profileByCode(code);
          if (!prof || prof.role !== 'adscrito') {
            toast('Contraseña inválida');
            return;
          }
          setPerfil(prof.id);
          sessionStorage.setItem(BOOT_KEY, '1');
          markBody();
          location.hash = '#/adscrito';
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      });
    }
    const p = effectiveResident();
    pillEl.hidden = false;
    pillEl.innerHTML = `
      <span>${esc(p.grade || p.ciclo || '')} · <b>${esc(p.name)}</b> · Exploración activa</span>
      ${BROWSER.allowed ? '' : `<span class="bo-pill-warn">${esc(BROWSER.name)}: para el examen usa Safari (iPhone) o Chrome (Android)</span>`}
      <button type="button" class="bo-pill-btn mono" data-bo-switch>Cambiar de perfil</button>
      <button type="button" class="bo-pill-btn mono" data-bo-docente style="border-color:rgba(255,58,82,.55);color:#ff8096">Control Docente (HE)</button>
    `;
  };

  let polling = false;
  const poll = async () => {
    if (polling) return;
    polling = true;
    try {
      // Sesión cerrada: solo se consulta al servidor para saber si la docente la liberó
      const fc = !isAdscrito() ? closedFor(perfilId()) : null;
      if (fc) {
        let exam0 = null;
        try {
          const r0 = await fetch(`${ENDPOINT}?grade=${encodeURIComponent(perfil()?.grade || '')}`, { cache: 'no-store' });
          if (r0.ok) {
            const j0 = await r0.json();
            exam0 = j0?.exam || null;
            showDocenteMessages(exam0?.msgs, perfilId(), Number(j0?.serverNow) || Date.now());
          }
        } catch {}
        if (exam0 && !closedStillValid(fc, exam0)) {
          clearClosed();
          hideClosedScreen();
        } else {
          if (lockdownRoot?.dataset.submitting) return;
          if (fc.confirmed === false && exam0?.active) await confirmPendingDelivery(fc);
          showClosedScreen(fc);
          return;
        }
      } else if (closedRoot) {
        hideClosedScreen();
      }
      const inGate = Boolean(document.getElementById('boot-gate')) || document.body.classList.contains('is-landing');
      if (inGate) {
        if (pillEl) pillEl.hidden = true;

        return;
      }
      // Si está dentro de la consola docente (#/adscrito), no se bloquea la consola en sí
      if (isAdscrito() && (isOnAdscritoView() || !sessionStorage.getItem(PREVIEW_KEY))) {
        ensureExplorePill(false);
        if (lockdownRoot) closeLockdownOverlay();
        if (blockedRoot) closeBlockedScreen();
        return;
      }

      const p = effectiveResident();
      const extra = lockdownRoot?._payload?.() || {};
      // Examen ya entregado en este dispositivo: se re-envía hasta que el servidor lo registre
      if (!lockdownRoot && activeSessionId) {
        const local = loadLocal(activeSessionId, p.id);
        if (local?.submitted) Object.assign(extra, { sessionId: activeSessionId, submitted: local.submitted, events: local.events || [] });
      }
      const res = await apiPost({
        action: 'heartbeat',
        id: p.id,
        name: p.name,
        section: lockdownRoot ? 'Examen' : currentSectionLabel(),
        browser: BROWSER,
        ...extra,
      });
      const exam = res?.exam;
      const me = res?.me;
      const myGrade = p?.grade || p?.ciclo || 'R2';
      const examTarget = exam?.targetGrade || 'ALL';
      const examForMe = Boolean(exam?.active) && (examTarget === 'ALL' || examTarget === myGrade);
      showDocenteMessages(exam?.msgs, p.id, Number(res?.serverNow) || Date.now());
      // Llegó tarde y la Dra. ya cerró el acceso: se le avisa una sola vez
      if (exam?.entryShut && entryShutFor !== exam.sessionId) {
        entryShutFor = exam.sessionId;
        toast('El examen ya empezó y la Dra. Hernández cerró el acceso. Si es un error, avísele.');
      }
      // Ya entregó en otro dispositivo (o en éste): el servidor lo sabe → sesión cerrada
      if (!isAdscrito() && examForMe && me?.state === 'entregado' && exam.sessionId && exam.sessionId !== 'lobby-inicial'
        && !exam.released?.[p.id] && !lockdownRoot) {
        const f = { sessionId: exam.sessionId, id: p.id, name: p.name, at: Number(me.submittedAt) || Date.now(), topic: exam.topicLabel || '', released: null };
        writeClosed(f);
        showClosedScreen(f);
        return;
      }
      ensureExplorePill(examForMe);


      const localDone = examForMe && loadLocal(exam.sessionId, p.id)?.submitted;
      if (examForMe && me?.state !== 'entregado' && !localDone) {
        if (!BROWSER.allowed) {
          activeSessionId = exam.sessionId;
          if (!blockedRoot) launchBlockedScreen(exam, p);
        } else if (activeSessionId !== exam.sessionId || !lockdownRoot) {
          activeSessionId = exam.sessionId;
          launchLockdownOverlay(exam, me, p);
        } else if (lockdownRoot && typeof lockdownRoot._syncRemoteMe === 'function') {
          lockdownRoot._syncRemoteMe(exam, me);
        }
      } else {
        if (exam?.active) activeSessionId = exam.sessionId;
        if (blockedRoot) closeBlockedScreen();
        if (lockdownRoot && !lockdownRoot.dataset.submitting) {
          if (exam?.active && me?.state === 'entregado' && typeof lockdownRoot._syncRemoteMe === 'function') {
            lockdownRoot._syncRemoteMe(exam, me); // cierre docente («Calificar así»)
          } else if (!exam?.active) {
            closeLockdownOverlay();
            if (exam?.ended) toast('La Dra. Hernández finalizó la sesión del examen.');
          }
        }
      }
    } catch {
      // Sin red temporal: sigue intentando en el siguiente ciclo
    } finally {
      polling = false;
    }
  };

  setInterval(poll, 2200);
  window.addEventListener('hashchange', () => setTimeout(poll, 80));
  setTimeout(poll, 300);
}

// ---------------- Mensajes y alertas de la docente ----------------
const MSG_MAX_AGE = 20 * 60 * 1000; // no se muestran avisos de hace más de 20 min
const msgSeenKey = (id) => `bo:msg-seen:${id}`;
function loadSeen(id) {
  try { return JSON.parse(localStorage.getItem(msgSeenKey(id)) || '[]'); } catch { return []; }
}
function markSeen(id, mid) {
  try {
    const s = loadSeen(id).filter((x) => x !== mid);
    s.push(mid);
    localStorage.setItem(msgSeenKey(id), JSON.stringify(s.slice(-40)));
  } catch {}
}
const msgShownNow = new Set();

function msgTime(at) {
  try { return new Date(at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

function showDocenteMessages(msgs, id, serverNow) {
  if (!Array.isArray(msgs) || !msgs.length || !id || isAdscrito()) return;
  const seen = new Set(loadSeen(id));
  const fresh = msgs.filter((m) => m && m.id && !seen.has(m.id) && !msgShownNow.has(m.id)
    && (m.to === 'all' || m.to === id) && serverNow - Number(m.at || 0) < MSG_MAX_AGE);
  for (const m of fresh) {
    msgShownNow.add(m.id);
    if (m.kind === 'alerta') showMsgModal(m, id); else showMsgBanner(m, id);
    boSfx('residentMessage', m.kind);
  }
}

function showMsgBanner(m, id) {
  let stack = document.querySelector('.bo-msg-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'bo-msg-stack';
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'bo-msg-banner';
  el.setAttribute('role', 'status');
  el.dataset.boMsg = m.id;
  el.innerHTML = `<div class="bo-msg-banner__body"><div class="bo-msg-banner__from">Mensaje de la Dra. Hernández · ${esc(msgTime(m.at))}</div>
    <div class="bo-msg-banner__text">${esc(m.text)}</div></div>
    <button type="button" class="bo-msg-banner__x" aria-label="Cerrar mensaje">Cerrar</button>`;
  const close = () => { markSeen(id, m.id); el.classList.add('is-out'); setTimeout(() => el.remove(), 260); };
  el.querySelector('.bo-msg-banner__x').addEventListener('click', close);
  stack.appendChild(el);
  setTimeout(close, 15000);
}

function showMsgModal(m, id) {
  const el = document.createElement('div');
  el.className = 'bo-msg-modal';
  el.setAttribute('role', 'alertdialog');
  el.setAttribute('aria-modal', 'true');
  el.dataset.boMsg = m.id;
  el.innerHTML = `<div class="bo-msg-modal__card">
    <div class="bo-msg-modal__tag">Alerta de la Dra. Hernández · ${esc(msgTime(m.at))}</div>
    <p class="bo-msg-modal__text">${esc(m.text)}</p>
    <button type="button" class="bo-msg-modal__ok">Entendido</button></div>`;
  el.querySelector('.bo-msg-modal__ok').addEventListener('click', () => { markSeen(id, m.id); el.remove(); });
  document.body.appendChild(el);
}

function closeLockdownOverlay() {
  if (!lockdownRoot) return;
  try { lockdownRoot._cleanup?.(); } catch {}
  lockdownRoot.remove();
  lockdownRoot = null;
  if (!blockedRoot) document.body.classList.remove('is-exam-locked');
}

function closeBlockedScreen() {
  if (!blockedRoot) return;
  blockedRoot.remove();
  blockedRoot = null;
  if (!lockdownRoot) document.body.classList.remove('is-exam-locked');
}

/* ------------------------------------------------------------------
   Pantalla para navegadores no permitidos (Edge, Opera, Chrome iOS…)
   ------------------------------------------------------------------ */
function launchBlockedScreen(exam, p) {
  closeLockdownOverlay();
  lockedHash = location.hash;
  document.body.classList.add('is-exam-locked');
  const root = document.createElement('div');
  root.className = 'bo-lockdown bo-blocked';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Navegador no permitido');
  const link = `${location.origin}${location.pathname}`;
  root.innerHTML = `
    <div class="nx-film bo-takeover-stage">
      <div class="bo-takeover-badge mono">Anfiteatro: este navegador no está permitido</div>
      <span class="nx-mono nx-halo" aria-hidden="true">${esc(p.ini || p.grade || '')}</span>
      <h1>Cambia de <em>navegador</em></h1>
      <p class="bo-takeover-lead">Este examen solo se puede presentar en <b>Safari (iPhone)</b> o <b>Chrome (Android)</b>. Copia el link y ábrelo ahí.</p>
      <div class="bo-takeover-rules mono">
        <div><span>Residente</span><b>${esc(p.name)} (${esc(p.grade || p.ciclo || '')})</b></div>
        <div><span>Detectado</span><b class="bo-browser-bad">${esc(BROWSER.label)}</b></div>
        <div><span>Examen</span><b>${esc(exam.topicLabel || 'Cirugía General')}</b></div>
      </div>
      ${BROWSER.reason ? `<p class="muted mono" style="margin:0;font-size:12px">${esc(BROWSER.reason)}</p>` : ''}
      <div class="bo-blocked-link mono">${esc(link)}</div>
      <button type="button" class="btn btn-glow lg" data-bo-copy-link>Copiar link</button>
      <p class="muted" style="margin:0;font-size:13px">La Dra. Hernández ya ve en su panel qué navegador estás usando.</p>
    </div>
  `;
  root.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-bo-copy-link]')) return;
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copiado. Ábrelo en Safari o Chrome.');
    } catch {
      toast('Mantén presionado el link para copiarlo.');
    }
  });
  document.body.appendChild(root);
  blockedRoot = root;
}

/* ------------------------------------------------------------------
   Texto dibujado en canvas: la pregunta no existe como texto en el DOM,
   así que los asistentes de IA del navegador no la pueden leer.
   ------------------------------------------------------------------ */
function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const para of String(text || '').split(/\n+/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (let w of words) {
      // Palabras más anchas que la línea: partir por letras
      while (ctx.measureText(w).width > maxW && w.length > 1) {
        let cut = w.length - 1;
        while (cut > 1 && ctx.measureText(w.slice(0, cut)).width > maxW) cut -= 1;
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, cut));
        w = w.slice(cut);
      }
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width <= maxW || !line) line = test;
      else { out.push(line); line = w; }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [''];
}

// Texto de cada canvas: vive aquí, fuera de la página, para que ningún script o extensión lo lea del elemento
const CANVAS_TEXT = new WeakMap();
function paintTextCanvas(canvas) {
  const text = CANVAS_TEXT.get(canvas);
  if (text == null) return;
  const host = canvas.parentElement;
  if (!host) return;
  const cs = getComputedStyle(canvas);
  const width = Math.max(40, Math.floor(canvas.getBoundingClientRect().width || host.clientWidth));
  const fontSize = parseFloat(cs.fontSize) || 16;
  const lineH = Math.round(fontSize * (parseFloat(canvas.dataset.lh || '1.5') || 1.5));
  const font = `${cs.fontWeight || 500} ${fontSize}px ${cs.fontFamily || 'system-ui, sans-serif'}`;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const ctx = canvas.getContext('2d');
  ctx.font = font;
  const lines = wrapLines(ctx, text, width - 1);
  const height = Math.ceil(lines.length * lineH + fontSize * 0.25);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.font = font;
  ctx.fillStyle = cs.color || '#f3edf0';
  ctx.textBaseline = 'top';
  const pad = Math.round((lineH - fontSize) / 2);
  lines.forEach((ln, i) => ctx.fillText(ln, 0, i * lineH + pad));
}

function paintAllCanvases(scope) {
  scope.querySelectorAll('canvas[data-bo-text]').forEach((c) => paintTextCanvas(c));
}

/* ------------------------------------------------------------------
   Examen blindado
   ------------------------------------------------------------------ */
const PREVIEW_KEY = 'bo:docente-preview';

function runLockIntro(root, timers, resuming) {
  const seal = root.querySelector('[data-bo-seal]');
  const rules = root.querySelector('[data-bo-rules]');
  if (resuming) return Promise.resolve();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    seal.hidden = true;
    rules.hidden = false;
  }
  const bar = rules.querySelector('progress');
  const count = rules.querySelector('[data-bo-count]');
  boSfx('lockSeal');
  return new Promise((resolve) => {
    const showRules = async () => {
      if (!root.isConnected) return;
      if (!reduced) await nxSwap(seal, rules);
      if (!root.isConnected) return;
      const start = performance.now();
      const duration = 4500;
      const tick = () => {
        const elapsed = Math.min(duration, performance.now() - start);
        bar.value = elapsed;
        const seconds = Math.ceil((duration - elapsed) / 1000);
        count.textContent = seconds ? `Primera pregunta en ${seconds} s` : 'Abriendo la primera pregunta…';
      };
      tick();
      timers.tick = setInterval(tick, 80);
      timers.done = setTimeout(() => {
        clearInterval(timers.tick);
        tick();
        resolve();
      }, duration);
    };
    timers.seal = setTimeout(showRules, reduced ? 0 : 2340);
  });
}

/* Revelación de la calificación (~7 s): suspenso y luego el número de golpe.
   0.0 s  la sala se oscurece y aparece «Examen entregado» letra por letra
   0.7 s  se dibujan las gradas del anfiteatro
   1.5 s  suspenso: el número oculto y borroso, el anillo gira, el latido se acelera
   6.4 s  apagón: silencio y oscuridad total un instante
   6.9 s  GOLPE: destello, temblor, el número cae completo y el anillo se llena
   7.7 s  veredicto, aciertos y el botón para continuar */
const REVEAL = { title: 0, arcs: 700, suspense: 1500, blackout: 6400, impact: 6900, after: 7700, close: 14000 };
function showScoreReveal(root, { pct, correct, total, name, confirmed }, onDone) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const g = root.dataset?.g || perfil()?.grade || 'R2';
  const gradeInk = GRADE_INK[g] || '#8e2440';
  const verdict = pct == null ? 'En revisión' : pct >= 90 ? 'Sobresaliente' : pct >= 80 ? 'Muy bien' : pct >= 60 ? 'Aprobado' : 'Por reforzar';
  const tone = pct == null ? 'is-wait' : pct >= 80 ? 'is-high' : pct >= 60 ? 'is-mid' : 'is-low';
  // El color cuenta el resultado: vino si hay que reforzar, ámbar si aprobó justo, el del grado si salió bien
  const ink = tone === 'is-low' ? '#8e2440' : tone === 'is-mid' ? '#a8741a' : gradeInk;
  // Letra por letra, pero cada palabra junta (para que nunca se corte a la mitad)
  const letters = (txt, base = 0, step = 38) => { let i = 0; return txt.split(' ').map((w) => { const h = [...w].map((ch) => `<span style="--d:${base + (i++) * step}ms">${esc(ch)}</span>`).join(''); i++; return `<span class="w">${h}</span>`; }).join(' '); };
  const drops = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.2;
    const d = 120 + (i * 37) % 110;
    return `<i style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d)}px;--s:${4 + (i * 7) % 10}px;--d:${(i % 6) * 40}ms"></i>`;
  }).join('');
  // Tres gradas que se dibujan alrededor del número (el logo de Anfiteatro, en grande)
  const arcs = [118, 104, 90].map((r, i) => `<path d="M${130 - r} 150A${r} ${r} 0 0 1 ${130 + r} 150" pathLength="1" style="--k:${i}"/>`).join('');
  root.innerHTML = `
    <section class="nx-film nx-score ax-score anf-reveal ${tone}" aria-label="Resultado del examen" style="--g:${ink}">
      <i class="anf-rv-flash" aria-hidden="true"></i><i class="anf-rv-vig" aria-hidden="true"></i>
      <p class="anf-rv-kick">Anfiteatro, entrega de ${esc(g)}</p>
      <h2 class="anf-rv-title" aria-label="${confirmed ? 'Examen entregado' : 'Respuestas guardadas'}"><span aria-hidden="true">${letters(confirmed ? 'Examen entregado' : 'Respuestas guardadas')}</span></h2>
      <p class="ax-score-name">${esc(name)}</p>
      <div class="ax-score-dial">
        <svg class="anf-rv-arcs" viewBox="0 0 260 160" aria-hidden="true">${arcs}</svg>
        <span class="ax-score-burst" aria-hidden="true">${reduced ? '' : drops}</span>
        <svg class="ax-score-ring" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" pathLength="100"/>
          <circle class="is-fill" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="0 100" data-bo-ring/>
        </svg>
        <span class="ax-score-org" aria-hidden="true">${gradeSeal(g, { size: 92, cls: 'ax-score-plate' })}</span>
        <p class="nx-score-value" data-bo-score aria-live="off">${pct == null ? '—' : reduced ? `${pct}%` : '0%'}</p>
      </div>
      <svg class="anf-rv-ecg" viewBox="0 0 300 40" aria-hidden="true"><path d="M0 22H96l8-12 8 24 9-30 9 32 7-14H300" pathLength="1"/></svg>
      <p class="anf-rv-status" aria-hidden="true" data-rv-status>Revisando tus respuestas…</p>
      <p class="ax-score-verdict" aria-label="${verdict}"><span aria-hidden="true">${letters(verdict, 0, 55)}</span></p>
      ${pct == null ? '<p class="anf-rv-late">Esperando la confirmación de la calificación.</p>' : `<p class="ax-score-hits anf-rv-late">${correct} de ${total} aciertos</p>
      <div class="ax-score-bar anf-rv-late" aria-hidden="true"><i style="--w:${total ? Math.round((correct / total) * 100) : 0}%"></i></div>`}
      <button class="nx-btn anf-rv-late" type="button" data-bo-view-review>Continuar</button>
      <p class="anf-rv-sr" role="status">${pct == null ? 'Calificación en revisión' : `Calificación: ${pct}%. ${verdict}. ${correct} de ${total} aciertos.`}</p>
    </section>`;
  root.classList.add('is-score');
  const card = root.querySelector('.anf-reveal');
  const value = root.querySelector('[data-bo-score]');
  const ring = root.querySelector('[data-bo-ring]');
  const button = root.querySelector('[data-bo-view-review]');
  let frame = 0;
  const timers = [];
  const finish = () => {
    timers.forEach(clearTimeout);
    cancelAnimationFrame(frame);
    if (root.isConnected) onDone();
  };
  button.addEventListener('click', finish, { once: true });
  const at = (ms, fn) => timers.push(setTimeout(fn, reduced ? 0 : ms));
  const showAll = () => {
    if (pct != null) { value.textContent = `${pct}%`; ring.setAttribute('stroke-dasharray', `${pct} 100`); }
    card.classList.add('is-arcs', 'is-counting', 'is-impact', 'is-after');
  };
  if (reduced || pct == null) {
    showAll();
    boSfx('scoreReveal', pct);
  } else {
    card.classList.add('is-dim');
    at(REVEAL.arcs, () => card.classList.add('is-arcs'));
    const status = root.querySelector('[data-rv-status]');
    const LINES = ['Revisando tus respuestas…', 'Comparando con la clave…', 'Sumando aciertos…', 'Tu calificación es…'];
    at(REVEAL.suspense, () => {
      card.classList.add('is-counting', 'is-suspense');
      boSfx('revealRise', (REVEAL.blackout - REVEAL.suspense) / 1000);
      // El número no se ve: cifras al azar, borrosas. El latido se acelera hasta el apagón.
      const dur = REVEAL.blackout - REVEAL.suspense;
      const t0 = performance.now();
      let lastBeat = -1e9, lastShuffle = 0, line = -1;
      const tick = (now) => {
        if (!root.isConnected || card.classList.contains('is-blackout')) return;
        const k = Math.min(1, (now - t0) / dur);
        if (now - lastShuffle > 70) { lastShuffle = now; value.textContent = `${10 + Math.floor(Math.random() * 90)}%`; }
        if (now - lastBeat > 900 - k * 640) {
          lastBeat = now; boSfx('revealHeart', k);
          card.classList.remove('is-beat'); void card.offsetWidth; card.classList.add('is-beat');
          try { navigator.vibrate?.(k > 0.7 ? 30 : 18); } catch {}
        }
        const li = Math.min(LINES.length - 1, Math.floor(k * LINES.length));
        if (li !== line && status) { line = li; status.textContent = LINES[li]; status.classList.remove('is-in'); void status.offsetWidth; status.classList.add('is-in'); }
        card.style.setProperty('--rv-k', k.toFixed(3));
        if (k < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    at(REVEAL.blackout, () => {
      cancelAnimationFrame(frame);
      card.classList.add('is-blackout');
      value.textContent = '';
    });
    at(REVEAL.impact, () => {
      card.classList.remove('is-suspense', 'is-blackout');
      value.textContent = `${pct}%`;
      card.classList.add('is-impact');
      boSfx('revealHit');
      boSfx('scoreReveal', pct);
      try { navigator.vibrate?.([90, 40, 160]); } catch {}
      // El anillo se llena de un tirón
      const t0 = performance.now();
      const fill = (now) => {
        const k = Math.min(1, (now - t0) / 520);
        ring.setAttribute('stroke-dasharray', `${(pct * (1 - (1 - k) ** 3)).toFixed(2)} 100`);
        if (k < 1 && root.isConnected) frame = requestAnimationFrame(fill);
      };
      frame = requestAnimationFrame(fill);
    });
    at(REVEAL.after, () => { card.classList.add('is-after'); button.focus({ preventScroll: true }); });
  }
  // Con o sin animación, la pantalla se queda lo suficiente para leer la calificación
  timers.push(setTimeout(finish, reduced ? 7000 : REVEAL.close));
}

function strikeRuleText(exam) {
  if (exam.strictMode === '1strike') return 'La 1.ª salida de pantalla bloquea tu examen';
  if (exam.strictMode === 'warn' || exam.strictMode === 'silent') return 'Cada salida de pantalla queda registrada con su tiempo';
  return 'A la 2.ª salida de pantalla tu examen se bloquea';
}

async function launchLockdownOverlay(exam, initialMe, residentProfile = null) {
  closeLockdownOverlay();
  closeBlockedScreen();
  document.body.classList.add('is-exam-locked');
  lockedHash = location.hash;
  try {
    document.getElementById('modal')?.classList.remove('open');
    document.getElementById('fab-menu')?.classList.remove('open');
  } catch {}

  const p = residentProfile || perfil();
  const canReturnToDocente = isAdscrito();
  const silentLock = isAdscrito();
  const persisted = loadLocal(exam.sessionId, p.id);
  const resuming = Boolean(persisted?.started);

  const root = document.createElement('div');
  root.id = 'bo-lockdown-root';
  root.className = 'bo-lockdown';
  root.dataset.g = p.grade || p.ciclo || '';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const grade = p.grade || p.ciclo || '';
  root.setAttribute('aria-label', `Examen departamental ${grade}`.trim());
  document.body.appendChild(root);
  lockdownRoot = root;

  const rules = [
    'La Dra. Hernández supervisa tu avance y los incidentes en vivo.',
    strikeRuleText(exam),
    'Las interrupciones del navegador quedan registradas.',
    'Cada residente recibe su propio orden de preguntas y opciones.',
  ];
  root.innerHTML = `
    ${canReturnToDocente ? '<button type="button" class="nx-btn bo-back-docente" data-bo-back-docente>Volver al panel docente</button>' : ''}
    ${resuming ? '' : `<div class="nx-lock-intro" data-bo-intro>
      <section class="nx-film nx-lock-sheet" data-bo-seal>
        <p class="nx-lbl">Anfiteatro · ${esc(grade)}</p>
        <span class="ax-seal-art" aria-hidden="true">${gradeSeal(grade, { size: 150, text: p.ini || grade, cls: 'ax-seal' })}</span>
        <h1>Evaluación en curso</h1>
        <p>La Dra. Araceli Hernández Vargas inició tu examen.</p>
      </section>
      <section class="nx-film nx-lock-sheet" data-bo-rules hidden>
        <p class="nx-lbl">${esc(exam.topicLabel || 'Cirugía General')} · ${esc(grade)}</p>
        <h1>Reglas del examen</h1>
        <ol class="nx-lock-rules">${rules.map((rule, i) => `
          <li><span class="mono" aria-hidden="true">0${i + 1}</span><span>${esc(rule)}</span></li>`).join('')}</ol>
        <progress class="nx-progress" max="4500" value="0" aria-label="Cuenta regresiva para iniciar el examen"></progress>
        <p class="nx-lbl" data-bo-count>Primera pregunta en 5 s</p>
      </section>
    </div>`}
    <div class="bo-exam-stage" data-bo-exam hidden></div>
    <div class="bo-cheat-modal" data-bo-cheat hidden></div>
  `;

  const introTimers = {};
  const clearIntro = () => {
    clearTimeout(introTimers.seal);
    clearTimeout(introTimers.done);
    clearInterval(introTimers.tick);
  };
  root._cleanup = clearIntro;
  const introDone = runLockIntro(root, introTimers, resuming);

  root.querySelector('[data-bo-back-docente]')?.addEventListener('click', () => {
    closeLockdownOverlay();
    try { sessionStorage.removeItem(PREVIEW_KEY); } catch {}
    location.hash = '#/adscrito';
  });

  const seedStr = `${exam.sessionId}:${p.id}`;
  const isCustom = exam.source === 'custom';
  let qs;
  if (isCustom) {
    // Examen cargado por la docente: el servidor manda enunciados e incisos SIN la respuesta correcta
    let list = null;
    for (let tries = 0; tries < 40 && root.isConnected && !list; tries++) {
      try {
        const r = await apiPost({ action: 'questions', id: p.id, name: p.name, sessionId: exam.sessionId, browser: BROWSER });
        if (Array.isArray(r?.questions) && r.questions.length) list = r.questions;
      } catch {}
      if (!list) await new Promise((res) => setTimeout(res, 1500));
    }
    if (!list) {
      toast('No se pudieron descargar las preguntas. Avisa a la Dra. Hernández.');
      closeLockdownOverlay();
      activeSessionId = null;
      return;
    }
    const order = examOrderFor(exam.sessionId, p.id, list.length, list);
    qs = order.map((orig) => {
      const q = list[orig];
      const caso = caseOf(list, orig);
      // A cada residente le salen los incisos en otro orden (aunque en el Word la correcta sea siempre la A)
      const opts = seededShuffle(q.options.map((txt, i) => ({ txt, i })), `${seedStr}:opts:${orig}`);
      return { orig, stem: q.stem, img: q.img || '', caso: caso ? { text: caso.text, img: q.img ? '' : caso.img } : null, options: opts.map((o) => o.txt), optMap: opts.map((o) => o.i), answer: -1, explanation: '' };
    });
  } else {
    // Ya no hay banco predeterminado: sin examen cargado no hay preguntas
    toast('Este examen no tiene preguntas cargadas. Avisa a la Dra. Hernández.');
    closeLockdownOverlay();
    activeSessionId = null;
    return;
  }
  if (!root.isConnected) return;
  const examStage = root.querySelector('[data-bo-exam]');
  const cheatModal = root.querySelector('[data-bo-cheat]');
  const N = qs.length;

  // ---- Estado del examen (persistido en el dispositivo para sobrevivir recargas) ----
  const st = {
    started: false,
    answers: Array(N).fill(null), // { i, ts }
    flags: Array(N).fill(false),
    secs: Array(N).fill(0), // segundos en cada pregunta
    qIdx: 0,
    events: [],
    pending: null, // { since, q } mientras la pestaña está oculta / recargando
    submitted: null,
    ...(persisted || {}),
  };
  if (!Array.isArray(st.answers) || st.answers.length !== N) st.answers = Array(N).fill(null);
  if (!Array.isArray(st.flags) || st.flags.length !== N) st.flags = Array(N).fill(false);
  if (!Array.isArray(st.secs) || st.secs.length !== N) st.secs = Array(N).fill(0);
  st.qIdx = Math.max(0, Math.min(N - 1, Number(st.qIdx) || 0));
  const persist = () => saveLocal(exam.sessionId, p.id, st);

  let pardoned = Number(initialMe?.pardonedStrikes || 0);
  let serverLocked = Boolean(initialMe?.locked);
  let examRunning = false;
  let clockInterval = 0;
  let blurSince = 0;
  let sawHiddenSinceBlur = false;
  let vpSince = 0;
  let vpWhy = '';
  let shownAt = Date.now();

  const countedEvents = () => st.events.filter((e) => COUNTED.has(e.k));
  const strikesCount = () => countedEvents().length;
  // El modo lo decide la Dra. y puede cambiarlo en pleno examen: se lee del servidor en cada pulso
  const limit = () => (exam.strictMode === '1strike' ? 1 : exam.strictMode === '2strikes' ? 2 : 999);
  const silent = () => exam.strictMode === 'silent';
  const isLockedByCheat = () => serverLocked || (strikesCount() - pardoned >= limit());
  const correctCount = () => st.answers.reduce((a, ans, i) => a + (ans && ans.i === qs[i]?.answer ? 1 : 0), 0);
  const answeredCount = () => st.answers.filter(Boolean).length;
  const curQ = () => st.qIdx + 1; // número que ve el residente
  // Número original de la pregunta (el del Word de la docente) para el panel
  const origQ = (idx = st.qIdx) => (isCustom ? (qs[idx]?.orig ?? idx) + 1 : idx + 1);
  const letterFor = (qi, i) => LETTERS[qs[qi]?.optMap ? qs[qi].optMap[i] : i];
  const picks = () => {
    const out = Array(N).fill(null);
    st.answers.forEach((a, i) => { if (a && qs[i]?.optMap) out[qs[i].orig] = qs[i].optMap[a.i]; });
    return out;
  };

  // Tiempo por pregunta en el orden original del Word
  const times = () => {
    const out = Array(N).fill(0);
    st.secs.forEach((t, i) => { const o = isCustom && qs[i]?.orig != null ? qs[i].orig : i; out[o] = Math.round(t || 0); });
    return out;
  };

  const payload = () => ({
    sessionId: exam.sessionId,
    qIndex: st.qIdx,
    qTotal: N,
    answered: answeredCount(),
    ...(isCustom ? { picks: picks() } : { correct: correctCount() }),
    times: times(),
    events: st.events.slice(-80),
  });
  root._payload = () => (st.started ? payload() : { sessionId: exam.sessionId });

  const syncNow = async () => {
    try {
      const r = await apiPost({ action: 'progress', id: p.id, name: p.name, browser: BROWSER, ...payload() });
      if (r?.me) applyMe(r.me);
    } catch {}
  };

  const applyMe = (me) => {
    const wasLocked = isLockedByCheat();
    pardoned = Number(me.pardonedStrikes || 0);
    serverLocked = Boolean(me.locked);
    const nowLocked = isLockedByCheat();
    if (wasLocked && !nowLocked) {
      cheatModal.hidden = true;
      toast('La Dra. Hernández desbloqueó tu examen. Continúa.');
      if (exam.exitSound !== false) boSfx('examUnlock');
    } else if (!wasLocked && nowLocked) {
      renderCheatWarning();
    }
    updateHud();
  };

  const addEvent = (ev) => {
    st.events.push({ ts: Date.now(), ...ev });
    if (st.events.length > 80) st.events = st.events.slice(-80);
    persist();
  };

  // ---- Detección de salidas, parpadeos, recargas e interrupciones ----
  const registerExit = (kind, sec, q, why, d) => {
    addEvent({ k: kind, q, d, s: sec, why });
    if (COUNTED.has(kind)) {
      // Sin aviso: no suena ni aparece nada; la Dra. igual recibe la alerta y el registro
      if (!silent() && exam.exitSound !== false) boSfx('examWarn');
      updateHud();
      renderCheatWarning();
    }
    syncNow();
  };

  const onVisibility = () => {
    if (!examRunning) return;
    if (document.hidden) {
      veil(true);
      // Si el audio se cortó justo antes por salir de la app, ya cuenta como salida de pestaña
      if (assistSince && Date.now() - assistSince < 2000) assistSince = 0;
      sawHiddenSinceBlur = true;
      if (!st.pending) { st.pending = { since: Date.now(), q: origQ(), d: curQ() }; persist(); }
    } else if (st.pending) {
      backAt = Date.now();
      if (document.hasFocus()) veil(false);
      const sec = (Date.now() - st.pending.since) / 1000;
      const { q, d } = st.pending;
      st.pending = null;
      if (sec >= MIN_EXIT_SEC) registerExit('salida', sec, q, 'Salió de la pestaña / cambió de app', d);
      else registerExit('parpadeo', sec, q, 'Pestaña oculta menos de 2 s', d);
    }
  };

  const onPageHide = () => {
    if (!examRunning || root.dataset.submitting) return;
    if (!st.pending) st.pending = { since: Date.now(), q: origQ(), d: curQ() };
    persist();
  };

  // Gemini, Círculo para buscar, capturas o paneles encima: la página pierde el foco aunque siga visible.
  // La pregunta se tapa al instante (lo que el asistente «lea» es la tapa) y, si dura, cuenta como salida.
  let arming = false; // al empezar, la pregunta espera el primer toque (sin toque no arranca la vigilancia de audio)
  const veil = (on) => {
    if (!examStage) return;
    on = on || arming;
    examStage.classList.toggle('is-arming', arming);
    examStage.classList.toggle('is-veiled', on);
    root.classList.toggle('is-veiled', on);
  };
  const onWindowBlur = () => {
    if (!examRunning) return;
    veil(true);
    blurSince = Date.now();
    sawHiddenSinceBlur = document.hidden;
  };
  const onWindowFocus = () => {
    veil(false);
    if (!examRunning || !blurSince) return;
    const sec = (Date.now() - blurSince) / 1000;
    blurSince = 0;
    if (sawHiddenSinceBlur) return; // ya se registró como salida de pestaña
    if (Date.now() < askingMicUntil) return; // fue el aviso de permiso del micrófono
    if (sec >= ASSIST_SEC) registerExit('salida', sec, origQ(), 'Abrió algo encima del examen (asistente como Gemini, Círculo para buscar o captura)', curQ());
    else if (sec >= 0.8) { addEvent({ k: 'interrupcion', q: origQ(), d: curQ(), s: sec, why: 'Perdió el foco un momento (algo se abrió encima)' }); syncNow(); }
  };
  // Respaldo: algunos teléfonos no avisan el cambio de foco; se revisa 4 veces por segundo
  const focusTick = setInterval(() => {
    if (!examRunning) return;
    const has = document.hasFocus();
    if (!has && !blurSince) onWindowBlur();
    else if (has && blurSince) onWindowFocus();
  }, 250);

  // Siri y Gemini: el teléfono les da el audio y el micrófono a ellos y se los quita a la página.
  // Tres señales, porque cada teléfono y versión se comporta distinto:
  //  1 · Un sonido casi inaudible en reproducción: el sistema lo pausa cuando abre el asistente
  //      (una notificación solo baja el volumen, no lo pausa).
  //  2 · Un audio silencioso del navegador que pasa a «interrumpido».
  //  3 · El micrófono abierto (no se graba nada): se silencia o se corta cuando el asistente escucha.
  // Si cualquiera salta con la pantalla a la vista, se tapa la pregunta y al volver cuenta como salida.
  let assistSince = 0;
  let assistWhy = '';
  let backAt = 0; // al volver a la app el audio tarda en reanudar: eso no es un asistente
  let askingMicUntil = 0; // mientras el teléfono pide permiso del micrófono, perder el foco no cuenta
  let stopping = false;
  const startAssist = (why) => {
    if (stopping || !examRunning || document.hidden || assistSince || Date.now() - backAt < 2500) return;
    assistSince = Date.now();
    assistWhy = why;
    veil(true);
  };
  const endAssist = () => {
    if (!assistSince) return;
    const sec = (Date.now() - assistSince) / 1000;
    assistSince = 0;
    if (!blurSince && !document.hidden) veil(false);
    if (examRunning && sec >= 0.5) registerExit('salida', sec, origQ(), `Abrió Siri, Gemini u otro asistente encima del examen (${assistWhy})`, curQ());
  };

  // 1 · Sonido casi inaudible (−90 dB), en bucle
  let hum = null;
  const humURL = (() => {
    const rate = 8000; const n = rate; const buf = new ArrayBuffer(44 + n * 2); const v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, (i % 2 ? 1 : -1), true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  })();
  const armHum = () => {
    try {
      if (!hum) {
        hum = new Audio(humURL);
        hum.loop = true;
        hum.playsInline = true;
        hum.setAttribute('playsinline', '');
        hum.addEventListener('pause', () => { if (!hum.ended) startAssist('se pausó el sonido'); });
        hum.addEventListener('playing', endAssist);
        if ('mediaSession' in navigator) {
          try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'Examen en curso', artist: 'Anfiteatro' }); } catch {}
        }
      }
      if (hum.paused) hum.play().catch(() => {});
    } catch { /* sin audio */ }
  };

  // 2 · Audio silencioso del navegador
  let sentinel = null;
  const onSentinel = () => {
    if (!sentinel) return;
    if (sentinel.state === 'running') { endAssist(); return; }
    startAssist('se interrumpió el audio');
  };
  const armSentinel = () => {
    try {
      if (!sentinel) {
        // En iPhone, «playback» hace que Siri sí interrumpa este audio
        try { if (navigator.audioSession && !mic) navigator.audioSession.type = 'playback'; } catch {}
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        sentinel = new AC();
        const osc = sentinel.createOscillator();
        const gain = sentinel.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(sentinel.destination);
        osc.start();
        sentinel.onstatechange = onSentinel;
      }
      if (sentinel.state !== 'running') sentinel.resume().then(onSentinel, () => {});
    } catch { /* sin audio */ }
  };

  // 3 · Micrófono abierto, sin grabar: solo se vigila si alguien más lo toma
  let mic = null;
  let micAsked = false;
  let micTick = 0;
  let zeroSince = 0;
  let heardOnce = false;
  const armMic = () => {
    if (micAsked || !navigator.mediaDevices?.getUserMedia) return;
    micAsked = true;
    askingMicUntil = Date.now() + 20000;
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      .then((stream) => {
        askingMicUntil = Date.now() + 1500;
        if (stopping) { stream.getTracks().forEach((t) => t.stop()); return; }
        mic = stream;
        const track = stream.getAudioTracks()[0];
        if (!track) return;
        track.addEventListener('mute', () => startAssist('el asistente tomó el micrófono'));
        track.addEventListener('unmute', endAssist);
        track.addEventListener('ended', () => startAssist('se cortó el micrófono'));
        // Android: el micrófono no avisa, pero entrega silencio digital perfecto mientras el asistente escucha
        try {
          if (!sentinel) armSentinel();
          const an = sentinel.createAnalyser();
          an.fftSize = 512;
          sentinel.createMediaStreamSource(stream).connect(an);
          const data = new Float32Array(an.fftSize);
          micTick = setInterval(() => {
            if (!examRunning || document.hidden || sentinel.state !== 'running') { zeroSince = 0; return; }
            an.getFloatTimeDomainData(data);
            let peak = 0;
            for (let i = 0; i < data.length; i++) { const a = Math.abs(data[i]); if (a > peak) peak = a; }
            if (peak > 0) {
              heardOnce = true;
              zeroSince = 0;
              if (assistSince && assistWhy === 'el micrófono quedó en silencio total') endAssist();
            } else if (heardOnce) {
              if (!zeroSince) zeroSince = Date.now();
              else if (Date.now() - zeroSince > 900) startAssist('el micrófono quedó en silencio total');
            }
          }, 250);
        } catch { /* sin análisis: quedan los avisos de mute */ }
      })
      .catch(() => {
        askingMicUntil = Date.now() + 1500;
        addEvent({ k: 'interrupcion', q: origQ(), d: curQ(), s: 0, why: 'No dio permiso del micrófono' });
        syncNow();
      });
  };

  // Cada toque mantiene todo vivo (el teléfono solo deja arrancar audio y micrófono con un toque)
  const onTouchArm = () => {
    if (!examRunning) return;
    if (arming) {
      arming = false;
      veil(Boolean(blurSince) || document.hidden);
    }
    if (assistSince) {
      const audioOk = (!hum || !hum.paused) && (!sentinel || sentinel.state === 'running');
      const micOk = !mic || mic.getAudioTracks().every((t) => !t.muted && t.readyState === 'live');
      if (audioOk && micOk && assistWhy !== 'el micrófono quedó en silencio total') endAssist();
    }
    armHum();
    armSentinel();
    armMic();
  };
  document.addEventListener('pointerdown', onTouchArm, true);
  document.addEventListener('touchend', onTouchArm, true);

  // Cambio grande del área visible: típico cuando se abre un panel de IA o pantalla dividida
  const vv = window.visualViewport;
  const layoutSize = () => {
    if (vv) return { w: vv.width * vv.scale, h: vv.height * vv.scale };
    return { w: window.innerWidth, h: window.innerHeight };
  };
  let base = layoutSize();
  const onViewport = () => {
    if (!examRunning) { base = layoutSize(); return; }
    const cur = layoutSize();
    const rotated = (cur.w > cur.h) !== (base.w > base.h);
    if (rotated) { base = cur; vpSince = 0; return; }
    if (cur.h > base.h) base.h = cur.h; // la barra de Safari al ocultarse agranda; se toma el máximo
    if (cur.w > base.w) base.w = cur.w;
    const dh = (base.h - cur.h) / base.h;
    const dw = (base.w - cur.w) / base.w;
    const shrunk = dh > 0.18 || dw > 0.15;
    if (shrunk && !vpSince) {
      vpSince = Date.now();
      veil(true);
      vpWhy = dw > 0.15 ? 'Pantalla dividida / ventana más angosta' : 'Área visible reducida (panel encima)';
    } else if (!shrunk && vpSince) {
      const sec = (Date.now() - vpSince) / 1000;
      vpSince = 0;
      if (!blurSince) veil(false);
      if (sec >= 0.8) {
        addEvent({ k: 'interrupcion', q: origQ(), d: curQ(), s: sec, why: vpWhy });
        syncNow();
      }
    }
    repaintSoon();
  };

  let repaintT = 0;
  let lastPaintW = 0;
  const repaintSoon = () => {
    clearTimeout(repaintT);
    repaintT = setTimeout(() => {
      const w = examStage.clientWidth;
      if (w && w !== lastPaintW) { lastPaintW = w; paintAllCanvases(examStage); }
    }, 120);
  };

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('beforeunload', onPageHide);
  window.addEventListener('blur', onWindowBlur);
  window.addEventListener('focus', onWindowFocus);
  window.addEventListener('resize', onViewport);
  vv?.addEventListener('resize', onViewport);

  // Bloquear copiar, pegar, seleccionar y clic derecho durante el examen
  // Copiar, pegar, menú, arrastrar, imprimir y atajos (con sus límites explicados en exam-guard.js)
  const removeGuard = installExamGuard(() => examRunning);

  // ---- UI ----
  const lastCountedEvent = () => countedEvents().slice(-1)[0] || null;

  const renderCheatWarning = () => {
    if (!cheatModal) return;
    if (silent() && !isLockedByCheat()) { cheatModal.hidden = true; return; }
    const n = strikesCount();
    const last = lastCountedEvent();
    const lastTxt = last
      ? `${last.k === 'recarga' ? 'recargó/cerró la página' : 'salió'} ${fmtSec(last.s)} en la Pregunta ${last.d || last.q}`
      : '';
    if (isLockedByCheat()) {
      cheatModal.hidden = false;
      cheatModal.innerHTML = `
        <div class="bo-cheat-card is-locked">
          <span class="bo-cheat-tag mono">Examen bloqueado por salir de la pantalla</span>
          <h2>Se detectó salida de la aplicación</h2>
          <p>Acumulaste <b>${n} ${n === 1 ? 'salida' : 'salidas'}</b> de pantalla${lastTxt ? ` (última: ${lastTxt})` : ''}.</p>
          <p class="muted">Tu pantalla ha quedado bloqueada y se notificó en vivo al monitor de la <b>Dra. Araceli Hernández Vargas</b>. Espera a que autorice tu desbloqueo desde su panel.</p>
          <div class="bo-cheat-pulse mono">Esperando que la Dra. Hernández te autorice…</div>
        </div>
      `;
    } else if (last) {
      cheatModal.hidden = false;
      cheatModal.innerHTML = `
        <div class="bo-cheat-card">
          <span class="bo-cheat-tag mono">Saliste de la pantalla: falta registrada (${n})</span>
          <h2>No salgas de la pantalla del examen</h2>
          <p>Se registró que ${esc(lastTxt)}. El incidente ya quedó registrado en el monitor en vivo de la Dra. Hernández.</p>
          <p class="muted">${exam.strictMode === 'warn' ? 'Cada salida queda grabada en tu reporte final.' : 'En la siguiente salida tu examen se bloqueará automáticamente.'}</p>
          <button type="button" class="btn btn-glow" data-bo-cheat-ack>Entendido, continuar examen</button>
        </div>
      `;
    }
  };

  root._syncRemoteMe = (remoteExam, remoteMe) => {
    if (remoteExam && remoteExam.sessionId === exam.sessionId) {
      const changed = remoteExam.strictMode !== exam.strictMode;
      if (remoteExam.strictMode) exam.strictMode = remoteExam.strictMode;
      if (typeof remoteExam.exitSound === 'boolean') exam.exitSound = remoteExam.exitSound;
      if (changed) { updateHud(); if (silent() && !isLockedByCheat() && cheatModal) cheatModal.hidden = true; }
    }
    if (!remoteMe) return;
    if (remoteMe.state === 'entregado' && !root.dataset.submitting) {
      finishAndEvaluate(true);
      return;
    }
    if (examRunning) applyMe(remoteMe);
  };

  const formatTimeLeft = () => {
    const endMs = (exam.startedAt || Date.now()) + (exam.durationMin || 20) * 60000;
    const remSec = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
    const m = String(Math.floor(remSec / 60)).padStart(2, '0');
    const s = String(remSec % 60).padStart(2, '0');
    return { remSec, text: `${m}:${s}` };
  };

  const updateHud = () => {
    const el = root.querySelector('[data-bo-strikes]');
    if (!el) return;
    const n = strikesCount();
    el.textContent = `Salidas: ${n}`;
    el.classList.toggle('is-warn', n > 0);
    el.hidden = silent();
  };

  const mapHTML = () => qs.map((_, i) => {
    const cls = [
      'bo-map-btn',
      st.answers[i] ? 'is-answered' : '',
      st.flags[i] ? 'is-flagged' : '',
      i === st.qIdx ? 'is-current' : '',
    ].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-bo-goto="${i}" aria-label="Pregunta ${i + 1}">${i + 1}</button>`;
  }).join('');

  const renderQuestion = () => {
    const q = qs[st.qIdx];
    if (!q) return;
    const { text: timeText } = formatTimeLeft();
    const n = strikesCount();
    const chosen = st.answers[st.qIdx]?.i;
    const answered = answeredCount();
    shownAt = Date.now();
    examStage.innerHTML = `
      <div class="bo-exam-shell">
        <header class="bo-exam-head">
          <div>
            <span class="mono bo-exam-kicker">Examen departamental ${esc(grade)} · ${esc(exam.topicLabel || 'Cirugía General')}</span>
            <h2>${esc(p.name)} <small class="mono muted">· Reactivo ${st.qIdx + 1} de ${N}</small></h2>
          </div>
          <div class="bo-exam-meta mono">
            <span class="bo-exam-strikes ${n > 0 ? 'is-warn' : ''}" data-bo-strikes${silent() ? ' hidden' : ''}>Salidas: ${n}</span>
            <span class="bo-exam-timer" data-bo-timer>${timeText}</span>
          </div>
        </header>

        <progress class="nx-progress bo-exam-progress" max="${N}" value="${answered}" aria-label="Preguntas contestadas"></progress>

        <nav class="bo-map" aria-label="Mapa de preguntas">${mapHTML()}</nav>

        <article class="card bo-question-card">
          <div class="bo-q-top mono">
            <span>Pregunta ${st.qIdx + 1}</span>
            <button type="button" class="bo-flag-btn ${st.flags[st.qIdx] ? 'is-on' : ''}" data-bo-flag aria-pressed="${st.flags[st.qIdx] ? 'true' : 'false'}">${st.flags[st.qIdx] ? 'Marcada para revisar' : 'Marcar para revisar'}</button>
          </div>
          ${q.caso ? `<section class="bo-q-case" aria-label="Caso clínico">
            <p class="mono">Caso clínico (las siguientes preguntas son sobre este paciente)</p>
            <canvas class="bo-text-canvas" data-bo-text data-bo-case data-lh="1.55" role="img" aria-label="Caso clínico"></canvas>
            ${q.caso.img ? `<figure class="bo-q-img"><img src="/api/examen?img=${encodeURIComponent(q.caso.img)}" alt="Imagen del caso" loading="eager" draggable="false" data-bo-qimg></figure>` : ''}
          </section>` : ''}
          <canvas class="bo-question-stem bo-text-canvas" data-bo-text data-bo-stem data-lh="1.6" role="img" aria-label="Enunciado de la pregunta"></canvas>
          ${q.img ? `<figure class="bo-q-img"><img src="/api/examen?img=${encodeURIComponent(q.img)}" alt="Imagen de la pregunta" loading="eager" draggable="false" data-bo-qimg></figure>` : ''}
          <div class="bo-options-list" role="radiogroup" aria-label="Opciones de respuesta">
            ${q.options.map((_, idx) => `
              <button type="button" class="bo-opt-btn ${chosen === idx ? 'is-chosen' : ''}" data-bo-opt="${idx}" role="radio" aria-checked="${chosen === idx ? 'true' : 'false'}" aria-label="Opción ${LETTERS[idx]}">
                <span class="bo-opt-letter mono" aria-hidden="true">${LETTERS[idx]}</span>
                <canvas class="bo-text-canvas" data-bo-text data-lh="1.5" aria-hidden="true"></canvas>
              </button>
            `).join('')}
          </div>
        </article>

        <div class="bo-nav-row">
          <button type="button" class="btn btn-ghost" data-bo-prev ${st.qIdx === 0 ? 'disabled' : ''}>← Anterior</button>
          <button type="button" class="btn btn-ghost" data-bo-next ${st.qIdx >= N - 1 ? 'disabled' : ''}>Siguiente →</button>
        </div>
        <button type="button" class="btn btn-glow lg bo-submit-btn" data-bo-review>Entregar examen (${answered}/${N} contestadas)</button>

        <footer class="bo-exam-foot mono muted">
          <span>Sin pistas · Selección de texto deshabilitada</span>
          <span>Vigilancia en vivo: Dra. Araceli Hernández Vargas</span>
        </footer>
      </div>
    `;
    const caseCanvas = examStage.querySelector('canvas[data-bo-case]');
    if (caseCanvas) CANVAS_TEXT.set(caseCanvas, q.caso.text);
    CANVAS_TEXT.set(examStage.querySelector('canvas[data-bo-stem]'), q.stem);
    examStage.querySelectorAll('.bo-opt-btn canvas[data-bo-text]').forEach((c, i) => { CANVAS_TEXT.set(c, q.options[i]); });
    // Si la red del hospital corta la imagen, se vuelve a pedir (hasta 4 veces)
    examStage.querySelectorAll('img[data-bo-qimg]').forEach((im) => {
      let tries = 0;
      im.addEventListener('error', () => {
        if (tries >= 4 || !im.isConnected) return;
        tries += 1;
        const base = im.src.replace(/&r=\d+$/, '');
        setTimeout(() => { if (im.isConnected) im.src = `${base}&r=${tries}`; }, 700 * tries);
      });
    });
    lastPaintW = examStage.clientWidth;
    paintAllCanvases(examStage);
    examStage.querySelector('.bo-map-btn.is-current')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  };

  const goTo = (i) => {
    const next = Math.max(0, Math.min(N - 1, i));
    if (next === st.qIdx || !examRunning || isLockedByCheat()) return;
    nxTransition(examStage, () => {
      if (!examRunning || isLockedByCheat()) return;
      st.qIdx = next;
      persist();
      renderQuestion();
      examStage.querySelector('.bo-question-card')?.classList.add('is-enter');
      examStage.scrollIntoView?.({ block: 'start' });
      syncNow();
    }, { sound: 'examStep' });
  };

  let autoAdvance;
  const chooseOption = (chosenIdx) => {
    const qi = st.qIdx;
    const prev = st.answers[qi];
    const now = Date.now();
    if (prev && prev.i === chosenIdx) return;
    // ¿Cambió (o dio) la respuesta justo después de una salida/interrupción?
    const exits = st.events.filter((e) => e.k === 'salida' || e.k === 'recarga' || e.k === 'interrupcion');
    if (prev) {
      const after = exits.filter((e) => e.ts > prev.ts).slice(-1)[0];
      if (after) {
        addEvent({ k: 'cambio', q: origQ(qi), d: qi + 1, from: letterFor(qi, prev.i), to: letterFor(qi, chosenIdx), s: after.s, ref: `${EXIT_VERB[after.k] || after.k} ${fmtSec(after.s)} en P${after.q}` });
      }
    } else {
      const recent = exits.filter((e) => e.q === origQ(qi) && now - e.ts < 120000).slice(-1)[0];
      if (recent) {
        addEvent({ k: 'cambio', q: origQ(qi), d: qi + 1, from: null, to: letterFor(qi, chosenIdx), s: recent.s, ref: `${EXIT_VERB[recent.k] || recent.k} ${fmtSec(recent.s)} en P${recent.q}` });
      }
    }
    st.answers[qi] = { i: chosenIdx, ts: now };
    persist();
    boSfx('examAnswer');
    // Avanza sola a la siguiente pregunta sin contestar (si hay)
    const nextUn = st.answers.findIndex((a, i) => !a && i > qi);
    const anyUn = st.answers.findIndex((a) => !a);
    const target = !prev ? (nextUn >= 0 ? nextUn : anyUn >= 0 ? anyUn : qi) : qi;
    const markJust = () => {
      examStage.querySelector(`[data-bo-opt="${chosenIdx}"]`)?.classList.add('is-just');
      examStage.querySelector('.bo-map-btn.is-current')?.classList.add('is-just');
    };
    if (target !== qi) {
      renderQuestion();
      markJust();
      syncNow();
      clearTimeout(autoAdvance);
      autoAdvance = setTimeout(() => { if (st.qIdx === qi && cheatModal.hidden) goTo(target); }, 520);
    } else {
      renderQuestion();
      markJust();
      syncNow();
    }
  };

  const renderSubmitConfirm = () => {
    const unanswered = st.answers.map((a, i) => (a ? null : i + 1)).filter(Boolean);
    const flagged = st.flags.map((f, i) => (f ? i + 1 : null)).filter(Boolean);
    const clean = !unanswered.length && !flagged.length;
    cheatModal.hidden = false;
    cheatModal.innerHTML = `
      <div class="bo-cheat-card bo-confirm-card">
        <span class="bo-cheat-tag mono">${clean ? 'Listo para entregar' : 'Revisa antes de entregar'}</span>
        <h2>${clean ? `Contestaste las ${N} preguntas` : '¿Entregar de todos modos?'}</h2>
        ${unanswered.length ? `<p>Sin contestar: ${unanswered.map((n) => `<button type="button" class="bo-chip" data-bo-goto="${n - 1}">P${n}</button>`).join(' ')}</p>` : ''}
        ${flagged.length ? `<p>Marcadas para revisar: ${flagged.map((n) => `<button type="button" class="bo-chip is-flag" data-bo-goto="${n - 1}">P${n}</button>`).join(' ')}</p>` : ''}
        <p class="muted">Al entregar ya no podrás cambiar respuestas.</p>
        <div class="bo-confirm-actions">
          <button type="button" class="btn btn-ghost" data-bo-cancel-submit>Seguir revisando</button>
          <button type="button" class="btn btn-glow" data-bo-submit-final>Confirmar entrega</button>
        </div>
      </div>
    `;
  };

  const finishAndEvaluate = async (forced = false) => {
    if (root.dataset.submitting) return;
    root.dataset.submitting = '1';
    examRunning = false;
    clearInterval(clockInterval);
    clearInterval(focusTick);
    removeGuard();
    stopping = true;
    document.removeEventListener('pointerdown', onTouchArm, true);
    document.removeEventListener('touchend', onTouchArm, true);
    clearInterval(micTick);
    try { hum?.pause(); } catch {}
    try { mic?.getTracks().forEach((t) => t.stop()); } catch {}
    try { sentinel?.close(); } catch {}
    try { URL.revokeObjectURL(humURL); } catch {}
    sentinel = null;
    mic = null;

    const total = N || 1;
    let correct = correctCount();
    st.pending = null;
    st.submitted = isCustom ? { picks: picks(), times: times(), total, answered: answeredCount() } : { correct, total, answered: answeredCount(), times: times() };
    persist();
    const closedFlag = silentLock ? null : {
      sessionId: exam.sessionId, id: p.id, name: p.name, at: Date.now(), confirmed: false, topic: exam.topicLabel || '', released: exam.released?.[p.id] || null,
    };
    if (closedFlag) writeClosed(closedFlag);
    let serverMe = null;
    for (let tries = 0; tries < 3 && !serverMe; tries++) {
      try {
        const r = await apiPost({ action: 'submit', id: p.id, name: p.name, browser: BROWSER, ...payload(), ...(isCustom ? {} : { correct }), total, answered: answeredCount() });
        serverMe = r?.me || null;
      } catch {
        await new Promise((res) => setTimeout(res, 800));
      }
    }
    // En el examen de la docente la calificación la calcula el servidor (el celular no conoce las respuestas)
    if (isCustom) correct = Number(serverMe?.correct || 0);
    if (!root.isConnected) return;
    const pct = isCustom ? (serverMe?.scorePct ?? null) : Math.round((correct / total) * 100);

    if (closedFlag) {
      closedFlag.pct = pct;
      closedFlag.confirmed = serverMe?.state === 'entregado';
      writeClosed(closedFlag);
    }
    showScoreReveal(root, { pct, correct, total, name: p.name, confirmed: serverMe?.state === 'entregado' }, () => {
      const saved = closedFlag && readClosed(p.id);
      if (saved?.sessionId === exam.sessionId) {
        showClosedScreen(saved);
        return;
      }
      closeLockdownOverlay();
      if (silentLock) {
        try { sessionStorage.removeItem(PREVIEW_KEY); } catch {}
        location.hash = '#/adscrito';
      }
    });
  };

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-bo-cheat-ack]') && !isLockedByCheat()) {
      cheatModal.hidden = true;
      return;
    }
    if (e.target.closest('[data-bo-cancel-submit]')) {
      cheatModal.hidden = true;
      return;
    }
    if (isLockedByCheat() || !examRunning || nxTransitioning(examStage)) return;

    const gotoBtn = e.target.closest('[data-bo-goto]');
    if (gotoBtn) {
      cheatModal.hidden = true;
      goTo(Number(gotoBtn.dataset.boGoto));
      return;
    }
    if (e.target.closest('[data-bo-prev]')) { goTo(st.qIdx - 1); return; }
    if (e.target.closest('[data-bo-next]')) { goTo(st.qIdx + 1); return; }
    if (e.target.closest('[data-bo-flag]')) {
      st.flags[st.qIdx] = !st.flags[st.qIdx];
      persist();
      renderQuestion();
      return;
    }
    const optBtn = e.target.closest('[data-bo-opt]');
    if (optBtn) {
      chooseOption(Number(optBtn.dataset.boOpt));
      return;
    }
    if (e.target.closest('[data-bo-review]')) {
      renderSubmitConfirm();
      return;
    }
    if (e.target.closest('[data-bo-submit-final]')) {
      e.preventDefault();
      finishAndEvaluate(false);
    }
  });

  const startExam = () => {
    const intro = root.querySelector('[data-bo-intro]');
    examRunning = true;
    base = layoutSize();
    if (!hum) { arming = true; veil(true); }
    if (!st.started) { st.started = true; persist(); }
    // ¿Venimos de una recarga / cierre de la página a media prueba? Cuenta como salida con su tiempo real.
    if (st.pending) {
      const sec = Math.max(0.1, (Date.now() - st.pending.since) / 1000);
      const { q, d } = st.pending;
      st.pending = null;
      addEvent({ k: 'recarga', q, d, s: sec, why: 'Recargó o cerró la página del examen' });
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (intro && !reduced) {
      renderQuestion();
      nxSwap(intro, examStage, {
        sound: 'examStep',
        onSwap: () => {
          intro.remove();
          paintAllCanvases(examStage);
        },
      });
    } else {
      intro?.remove();
      examStage.hidden = false;
      renderQuestion();
    }
    if (isLockedByCheat() || lastCountedEvent()?.ts > Date.now() - 5000) renderCheatWarning();
    syncNow();

    clockInterval = setInterval(() => {
      if (examRunning && !document.hidden) { st.secs[st.qIdx] = (st.secs[st.qIdx] || 0) + 1; if (st.secs[st.qIdx] % 10 === 0) persist(); }
      const { remSec, text } = formatTimeLeft();
      const tEl = root.querySelector('[data-bo-timer]');
      if (tEl) tEl.textContent = `${text}`;
      if (remSec <= 0 && examRunning) finishAndEvaluate(true);
    }, 1000);
    if (document.fonts?.ready) document.fonts.ready.then(() => { if (root.isConnected) paintAllCanvases(examStage); });
  };

  if (resuming) startExam();
  else introDone.then(() => {
    if (root.isConnected && !root.dataset.submitting) startExam();
  });

  root._cleanup = () => {
    examRunning = false;
    clearInterval(clockInterval);
    clearTimeout(repaintT);
    clearTimeout(autoAdvance);
    clearIntro();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('beforeunload', onPageHide);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('focus', onWindowFocus);
    window.removeEventListener('resize', onViewport);
    vv?.removeEventListener('resize', onViewport);
  };
}
