/* ==========================================================================
   Black Ops · Portada Unificada OLED Rojo-Negro + Partículas
   - Pantalla 1: Grupos R1, R2, R3, R4 en grande + Botón destacado Panel Dra. Hernández
   - Pantalla 2 (Módulo por grado): Selector circular estilo videojuego con nombres llamativos
   - Al elegir perfil → directo a "En espera de examen" sin interfaz ni voz de CALOT
   ========================================================================== */

import { store } from '../store.js?v=20261122l';
import { esc } from '../ui.js';
import { playUiSfx } from './audio.js?v=20261122l';
import { unlockPortalAudio } from './portal-audio.js?v=20261122l';
import { NX_XRAY } from './nx-room.js?v=20261207a';
import { boSfx, prefetchBoSfx, unlockBoSfx } from './bo-sfx.js?v=20261204a';
import { scrambleText } from './bo-scramble.js?v=20261204a';
import { playDocenteEntry } from './docente-entry.js?v=20261207a';
import {
  RESIDENTS_BY_GRADE,
  ALL_RESIDENTS,
  profileByCode,
  setPerfil,
  markBody,
  doctorTitle,
  TEST_MULTI_TAB,
} from '../perfil.js?v=20261203c';

export const BOOT_KEY = 'blackops:booted:v4';
export const ROLE_KEY = 'calot:rol';
export const INTRO_PENDING = 'calot:intro-pendiente';
const setLS = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const GRADE_META = [
  { key: 'R1', label: 'Primer Año',  tag: 'MÓDULO · 1°', rarity: 'Común',       gems: '◆' },
  { key: 'R2', label: 'Segundo Año', tag: 'MÓDULO · 2°', rarity: 'Poco común',  gems: '◆◆' },
  { key: 'R3', label: 'Tercer Año',  tag: 'MÓDULO · 3°', rarity: 'Rara',        gems: '◆◆◆' },
  { key: 'R4', label: 'Cuarto Año',  tag: 'MÓDULO · 4°', rarity: 'Ultra rara',  gems: '★' },
];
const gradeMeta = (key) => GRADE_META.find((g) => g.key === key) || GRADE_META[0];

export function loadBootData() { return Promise.resolve(); }

export function getBootMetrics() {
  const rawName = String(store.state.settings?.name || 'Residente').trim();
  return { modulesCount: 0, dueCount: 0, modelsCount: 0, doctorLabel: doctorTitle(rawName) };
}

export function playBootSound() { playUiSfx('boot'); }

export function runAiHackSequence(onComplete) {
  sessionStorage.setItem(BOOT_KEY, '1');
  playBootSound();
  onComplete?.();
}

export function renderPulsingCoreHTML({ isOrbit = false } = {}) {
  return `<div class="boot-core${isOrbit ? ' is-orbit' : ''}" aria-hidden="true"><span class="boot-ring boot-ring-a"></span><span class="boot-ring boot-ring-b"></span></div>`;
}

function renderGradeCardsHTML() {
  return GRADE_META.map((g, i) => {
    const count = (RESIDENTS_BY_GRADE[g.key] || []).length;
    return `
      <button type="button" class="nx-film nx-gcard nx-rv" style="--i:${i + 2}" data-grade="${g.key}" data-g="${g.key}" data-mark="${g.key}-26" aria-label="Entrar al módulo ${g.key} · ${g.label} · ${count} residentes">
        <span class="gl" aria-hidden="true"></span>
        <span class="go" aria-hidden="true">ABRIR →</span>
        <span class="code">${g.key}</span>
        <span class="meta"><b>${esc(g.label)}</b><span class="nx-lbl">${count} residentes</span></span>
      </button>
    `;
  }).join('');
}

function renderCircularRosterHTML(grade, query = '', sealedSet = new Set()) {
  const list = RESIDENTS_BY_GRADE[grade] || [];
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? list.filter((r) => `${r.name} ${r.short} ${r.num}`.toLowerCase().includes(q))
    : list;

  if (!filtered.length) {
    return `<div class="nx-rstatus" style="grid-column:1/-1;padding:28px 0">Sin coincidencias para "${esc(query)}"</div>`;
  }

  return filtered.map((r, i) => {
    const sealed = sealedSet.has(r.id);
    return `
      <button type="button" class="nx-film nx-pcard nx-rv${sealed ? ' is-sealed' : ''}" style="--i:${i}" data-g="${esc(r.grade)}" data-res-pick="${esc(r.id)}" aria-label="${esc(r.name)} · ${esc(r.grade)}">
        <span class="nx-av" aria-hidden="true">${esc(r.ini)}</span>
        <span class="tx" aria-hidden="true">
          <b data-scramble>${esc(r.short || r.name)}</b>
          <small>${esc(r.grade)} · #${esc(r.num)}${r.guardia ? ` · GUARDIA ${esc(r.guardia)}` : ''}</small>
        </span>
        <span class="go" aria-hidden="true">ENTRAR →</span>
        <span class="seal" aria-hidden="true">EN USO</span>
      </button>
    `;
  }).join('');
}

function renderRevealCardHTML(prof) {
  const g = gradeMeta(prof.grade);
  const tema = String(prof.tema || '').trim();
  return `
    <div class="nx-reveal-bg" data-reveal-cancel aria-hidden="true"></div>
    <div class="nx-rstage" data-g="${esc(prof.grade)}">
      <article class="nx-film nx-idcard" data-card data-mark="HGR72 · ID">
        <header class="top">
          <span class="nx-lbl">#${esc(prof.num || '')}</span>
          <span class="nx-lbl" style="color:var(--g)">${esc(prof.grade)} · ${esc(g.label)}</span>
        </header>
        <div class="art">
          ${NX_XRAY}
          <span class="ring" aria-hidden="true"></span><span class="ring a" aria-hidden="true"></span>
          <span class="ini" data-card-ini>${esc(prof.ini || '')}</span>
        </div>
        <h2 class="nx-card-name">${esc(prof.short || prof.name)}</h2>
        <p class="full">${esc(prof.name)}</p>
        ${tema ? `<p class="tema">${esc(tema)}</p>` : ''}
        <footer class="foot">
          <span class="nx-lbl">Identificación</span>
          <span class="nx-lbl">HGR 72 · Cirugía General</span>
        </footer>
      </article>
      <div class="nx-ractions">
        <button type="button" class="nx-btn" data-reveal-cancel>No soy yo</button>
        <button type="button" class="nx-btn pri" data-reveal-ok>Soy yo · Entrar →</button>
      </div>
    </div>
  `;
}

export function renderBootPortadaHTML({ showDocente = false } = {}) {
  return `
    <section class="nx-portal" aria-labelledby="bo-portal-title">
      <div class="nx-pshell">
        <div class="nx-ptop">
          <span class="nx-lbl nx-live"><i aria-hidden="true"></i>HGR 72 · Cirugía General</span>
          <span class="nx-lbl">Evaluación de residentes · R1–R4</span>
        </div>

        <header class="nx-phead" data-portal-head>
          <h1 id="bo-portal-title" class="nx-title nx-rvt">Evaluación <em>Black Ops</em></h1>
          <p class="nx-lbl" data-portal-sub>Elige tu grado para entrar a tu módulo</p>
          <i class="nx-flare" aria-hidden="true"></i>
        </header>

        <div class="nx-stage" data-grades-stage>
          <button type="button" class="nx-film nx-dcta nx-rv" style="--i:1" data-docente-toggle aria-expanded="${showDocente ? 'true' : 'false'}" aria-label="Panel de la Dra. Araceli Hernández Vargas · Acceso docente">
            <span class="nx-dcta-l">
              <span class="nx-seal" aria-hidden="true">AH</span>
              <span>
                <span class="nx-lbl" style="font-size:10px">Acceso restringido · Coordinación</span>
                <strong>Dra. Araceli <em>Hernández</em></strong>
                <small class="sub">Panel docente · control del examen</small>
              </span>
            </span>
            <span class="nx-btn pri" aria-hidden="true">Acceder →</span>
          </button>

          <div class="nx-film nx-dpanel" data-docente-panel ${showDocente ? '' : 'hidden'}>
            <span class="nx-lbl">Ingrese su clave de coordinación</span>
            <form class="nx-dform" data-boot-login autocomplete="off" novalidate>
              <input name="c" type="password" inputmode="numeric" class="nx-input" placeholder="Contraseña" aria-label="Contraseña del Panel Dra. Hernández" autocomplete="off" autocapitalize="off" />
              <button type="submit" class="nx-btn red">Entrar →</button>
            </form>
            <p class="nx-dmsg" data-boot-msg aria-live="polite"></p>
          </div>

          <div class="nx-grades" role="list" aria-label="Grupos de residencia R1 a R4">
            ${renderGradeCardsHTML()}
          </div>
        </div>

        <div class="nx-roster" data-roster-stage hidden>
          <div class="nx-rbar">
            <div>
              <button type="button" class="nx-btn" data-grade-back style="font-size:12.5px;padding:8px 14px">← Cambiar grado</button>
              <h2 class="nx-title">¿Quién <em>eres</em>?</h2>
              <p class="nx-lbl"><span data-roster-grade-code>R1</span> · <span data-roster-grade-title>Primer Año</span> · <span data-roster-grade-meta>8 residentes</span></p>
            </div>
            <input type="search" class="nx-input nx-rsearch" data-roster-search placeholder="Buscar residente…" aria-label="Buscar residente" autocomplete="off" />
          </div>
          <div class="nx-rstatus" data-roster-status aria-live="polite">Toca tu nombre para entrar a la sala de espera</div>
          <div class="nx-plist" data-roster-list role="list"></div>
        </div>
      </div>

      <div class="nx-reveal" data-bo-reveal hidden role="dialog" aria-modal="true" aria-label="Confirma tu identidad"></div>
    </section>
  `;
}

export function wireBootPortada(container, onEnter) {
  if (!container) return () => {};
  let entered = false;
  let timerId = 0;
  let sealTimer = 0;
  let nextHash = null;
  let activeGrade = null;
  let sealedIds = new Set();

  prefetchBoSfx();
  let scrambleStops = [];

  const portalHead = container.querySelector('[data-portal-head]');
  const gradesStage = container.querySelector('[data-grades-stage]');
  const rosterStage = container.querySelector('[data-roster-stage]');
  const rosterList = container.querySelector('[data-roster-list]');
  const rosterCode = container.querySelector('[data-roster-grade-code]');
  const rosterTitle = container.querySelector('[data-roster-grade-title]');
  const rosterMeta = container.querySelector('[data-roster-grade-meta]');
  const rosterSearch = container.querySelector('[data-roster-search]');
  const rosterStatus = container.querySelector('[data-roster-status]');
  const docenteToggle = container.querySelector('[data-docente-toggle]');
  const docentePanel = container.querySelector('[data-docente-panel]');
  const form = container.querySelector('[data-boot-login]');
  const msg = container.querySelector('[data-boot-msg]');
  const reveal = container.querySelector('[data-bo-reveal]');
  let pendingProf = null;
  let pendingNode = null;
  let revealTimer = 0;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const go = () => {
    if (nextHash) {
      if (location.hash !== nextHash) location.hash = nextHash;
      else window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    onEnter?.();
  };

  const triggerEnter = () => {
    if (entered) return;
    entered = true;
    sessionStorage.setItem(BOOT_KEY, '1');
    timerId = window.setTimeout(go, 100);
  };

  // Foco de cámara: recorre los nombres uno por uno mientras nadie elige
  let spotTimer = 0;
  let spotIdx = -1;
  const stopSpotlight = () => {
    window.clearInterval(spotTimer);
    spotTimer = 0;
    rosterList?.querySelectorAll('.is-spot').forEach((n) => n.classList.remove('is-spot'));
  };
  const startSpotlight = () => {
    stopSpotlight();
    if (reduced || !rosterList) return;
    const step = () => {
      if (rosterList.classList.contains('has-pick') || rosterList.matches(':hover')) return;
      const nodes = [...rosterList.querySelectorAll('.nx-pcard:not(.is-sealed)')];
      if (!nodes.length) return;
      nodes.forEach((n) => n.classList.remove('is-spot'));
      spotIdx = (spotIdx + 1 + Math.floor(Math.random() * 2)) % nodes.length;
      nodes[spotIdx].classList.add('is-spot');
    };
    spotTimer = window.setInterval(step, 2200);
    window.setTimeout(step, 900);
  };

  const paintRoster = () => {
    if (!activeGrade || !rosterList) return;
    rosterList.innerHTML = renderCircularRosterHTML(activeGrade, rosterSearch?.value || '', sealedIds);
    startSpotlight();
    scrambleStops.forEach((stop) => stop());
    scrambleStops = [...rosterList.querySelectorAll('[data-scramble]')].map((el, i) =>
      scrambleText(el, el.textContent, { duration: 520, delay: 120 + i * 45 }));
  };

  const openGrade = (grade) => {
    const meta = GRADE_META.find((g) => g.key === grade);
    const list = RESIDENTS_BY_GRADE[grade] || [];
    if (!meta) return;
    activeGrade = grade;
    if (rosterStage) rosterStage.dataset.g = grade;
    if (rosterCode) rosterCode.textContent = grade;
    if (rosterTitle) rosterTitle.textContent = meta.label;
    if (rosterMeta) rosterMeta.textContent = `${list.length} residentes`;
    if (rosterSearch) rosterSearch.value = '';
    if (rosterStatus) rosterStatus.textContent = 'Toca tu nombre para entrar a la sala de espera';
    if (portalHead) portalHead.hidden = true;
    if (gradesStage) gradesStage.hidden = true;
    if (rosterStage) rosterStage.hidden = false;
    paintRoster();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
    try { container.scrollTo?.({ top: 0 }); } catch {}
    boSfx('grade');
  };

  const backToGrades = () => {
    activeGrade = null;
    stopSpotlight();
    if (rosterStage) rosterStage.hidden = true;
    if (portalHead) portalHead.hidden = false;
    if (gradesStage) gradesStage.hidden = false;
    boSfx('back');
  };

  const refreshSeals = async () => {
    if (!container.isConnected || entered) return;
    try {
      const r = await fetch('/api/examen', { cache: 'no-store' });
      const data = r.ok ? await r.json() : null;
      const now = Number(data?.serverNow) || Date.now();
      const res = data?.residents || {};
      const nextSealed = new Set();
      for (const item of ALL_RESIDENTS) {
        const seen = Number(res[item.id]?.lastSeen) || 0;
        if (seen > 0 && now - seen < 25000) nextSealed.add(item.id);
      }
      sealedIds = nextSealed;
      if (activeGrade && !rosterList?.classList.contains('has-pick')) {
        container.querySelectorAll('[data-res-pick]').forEach((node) => {
          node.classList.toggle('is-sealed', sealedIds.has(node.dataset.resPick));
        });
      }
    } catch {}
    sealTimer = window.setTimeout(refreshSeals, 8000);
  };
  refreshSeals();

  // Paso 1: tocar el orbe → destello circular y se "abre el sobre" con la carta del residente
  const pickResident = (resId, nodeEl) => {
    if (entered || rosterList?.classList.contains('has-pick')) return;
    const prof = profileByCode(resId);
    if (!prof || !reveal) return;
    if (nodeEl?.classList.contains('is-sealed') && !TEST_MULTI_TAB
      && !window.confirm(`${prof.name} ya aparece conectado en otro dispositivo.\n\n¿Eres tú y quieres entrar aquí?`)) return;

    pendingProf = prof;
    pendingNode = nodeEl;
    rosterList?.classList.add('has-pick');
    nodeEl?.classList.add('is-picked', 'is-bursting');
    if (rosterStatus) rosterStatus.textContent = `Abriendo identificación · ${prof.name}…`;
    try { navigator.vibrate?.([14, 40, 20]); } catch {}
    boSfx('pick');

    revealTimer = window.setTimeout(() => {
      reveal.innerHTML = renderRevealCardHTML(prof);
      reveal.hidden = false;
      reveal.classList.toggle('is-reduced', !!reduced);
      requestAnimationFrame(() => reveal.classList.add('is-open'));
      boSfx('reveal', prof.grade);
      const nm = reveal.querySelector('.nx-card-name');
      if (nm) scrambleStops.push(scrambleText(nm, nm.textContent, { duration: 650, delay: 260 }));
      setTimeout(() => reveal.querySelector('[data-reveal-ok]')?.focus({ preventScroll: true }), reduced ? 0 : 700);
    }, reduced ? 0 : 420);
  };

  const closeReveal = () => {
    window.clearTimeout(revealTimer);
    if (reveal) {
      reveal.classList.remove('is-open', 'is-confirmed');
      reveal.hidden = true;
      reveal.innerHTML = '';
    }
    pendingNode?.classList.remove('is-picked', 'is-bursting');
    rosterList?.classList.remove('has-pick');
    if (rosterStatus) rosterStatus.textContent = 'Toca tu nombre para entrar a la sala de espera';
    pendingProf = null;
    pendingNode = null;
    boSfx('cancel');
  };

  // Paso 2: confirmar la carta → se bloquea el perfil y se entra a la sala de espera
  const confirmResident = () => {
    const prof = pendingProf;
    if (entered || !prof) return;
    reveal?.classList.add('is-confirmed');
    const iniEl = reveal?.querySelector('[data-card-ini]');
    if (iniEl) iniEl.textContent = '✓';
    const okBtn = reveal?.querySelector('[data-reveal-ok]');
    if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Identidad confirmada ✓'; }
    try { navigator.vibrate?.(30); } catch {}

    setPerfil(prof.id);
    setLS(ROLE_KEY, 'residente');
    markBody();
    try {
      store.reloadProfile?.();
      store.setSettings?.({ name: prof.short || prof.name });
    } catch {}
    boSfx('confirm');
    nextHash = '#/espera';
    timerId = window.setTimeout(triggerEnter, reduced ? 180 : 650);
  };

  // Brillo holográfico que sigue el dedo / puntero sobre la carta
  const onHoloMove = (e) => {
    const card = e.target.closest?.('[data-card]');
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    card.style.setProperty('--rx', `${((0.5 - y) * 14).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${((x - 0.5) * 18).toFixed(2)}deg`);
  };

  const onKey = (e) => {
    if (e.key === 'Escape' && reveal && !reveal.hidden && !entered) closeReveal();
  };

  const say = (text, cls = '') => {
    if (msg) {
      msg.textContent = text;
      msg.className = `nx-dmsg ${cls}`;
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    unlockPortalAudio();
    if (entered || !form) return;
    const code = form.elements.c.value.trim();
    if (!code) { say('Ingresa la contraseña.', 'is-error'); boSfx('denied'); return; }
    const prof = profileByCode(code);
    if (!prof || prof.role !== 'adscrito') {
      say('Contraseña incorrecta.', 'is-error');
      boSfx('denied');
      form.classList.remove('is-shake');
      void form.offsetWidth;
      form.classList.add('is-shake');
      return;
    }
    setPerfil(prof.id);
    setLS(ROLE_KEY, 'adscrito');
    markBody();
    try { store.reloadProfile?.(); } catch {}
    say(`Acceso concedido · ${prof.title}`, 'is-ok');
    nextHash = '#/adscrito';
    // Secuencia cinematográfica; el panel se monta detrás mientras corre
    if (prof.id === 'hernandez') playDocenteEntry();
    else boSfx('confirm');
    triggerEnter();
  };

  const onClick = (e) => {
    const gradeBtn = e.target.closest('[data-grade]');
    if (gradeBtn) { e.preventDefault(); openGrade(gradeBtn.dataset.grade); return; }
    if (e.target.closest('[data-grade-back]')) { e.preventDefault(); backToGrades(); return; }
    const resBtn = e.target.closest('[data-res-pick]');
    if (resBtn) { e.preventDefault(); pickResident(resBtn.dataset.resPick, resBtn); return; }
    if (e.target.closest('[data-reveal-ok]')) { e.preventDefault(); confirmResident(); return; }
    if (e.target.closest('[data-reveal-cancel]')) { e.preventDefault(); if (!entered) closeReveal(); return; }
    if (e.target.closest('[data-docente-toggle]')) {
      e.preventDefault();
      if (!docentePanel) return;
      const willOpen = docentePanel.hidden;
      docentePanel.hidden = !willOpen;
      docenteToggle?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (willOpen) setTimeout(() => form?.elements?.c?.focus(), 40);
      boSfx(willOpen ? 'docenteOpen' : 'cancel');
    }
  };

  const onSearch = () => paintRoster();

  const onHover = (e) => {
    const hit = e.target.closest?.('.nx-gcard, .nx-pcard, .nx-dcta');
    if (!hit || hit.contains(e.relatedTarget)) return;
    if (rosterList?.classList.contains('has-pick')) return;
    boSfx('hover');
  };
  const onFirstGesture = () => unlockBoSfx();

  form?.addEventListener('submit', onSubmit);
  rosterSearch?.addEventListener('input', onSearch);
  container.addEventListener('click', onClick);
  container.addEventListener('mouseover', onHover);
  container.addEventListener('pointerdown', onFirstGesture, { once: true });
  reveal?.addEventListener('pointermove', onHoloMove);
  document.addEventListener('keydown', onKey);

  return () => {
    window.clearTimeout(revealTimer);
    stopSpotlight();
    scrambleStops.forEach((stop) => stop());
    container.removeEventListener('mouseover', onHover);
    container.removeEventListener('pointerdown', onFirstGesture);
    reveal?.removeEventListener('pointermove', onHoloMove);
    document.removeEventListener('keydown', onKey);
    window.clearTimeout(timerId);
    window.clearTimeout(sealTimer);
    form?.removeEventListener('submit', onSubmit);
    rosterSearch?.removeEventListener('input', onSearch);
    container.removeEventListener('click', onClick);
  };
}

function consumeDocenteLink() {
  let params;
  try { params = new URLSearchParams(location.search); } catch { return null; }
  const hashDocente = /^#\/docente\b/.test(location.hash);
  if (!params.has('docente') && !hashDocente) return null;
  const code = String(params.get('docente') || '').trim();
  params.delete('docente');
  const qs = params.toString();
  const prof = code ? profileByCode(code) : null;
  try {
    history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${prof?.role === 'adscrito' ? '#/adscrito' : hashDocente ? '#/' : location.hash}`);
  } catch {}
  if (!prof || prof.role !== 'adscrito') return 'form';
  setPerfil(prof.id);
  setLS(ROLE_KEY, 'adscrito');
  markBody();
  try { store.reloadProfile?.(); } catch {}
  sessionStorage.setItem(BOOT_KEY, '1');
  return 'entered';
}

const DOCENTE_LINK = consumeDocenteLink();
export const docenteFormRequested = () => DOCENTE_LINK === 'form';

export function mountInitialBootGate(onEnterApp) {
  const docente = DOCENTE_LINK;
  if (docente === 'entered') return;
  if (docente !== 'form' && sessionStorage.getItem(BOOT_KEY) === '1') return;
  if (document.getElementById('boot-gate')) return;

  const gate = document.createElement('div');
  gate.id = 'boot-gate';
  gate.className = 'boot-gate';
  gate.setAttribute('role', 'dialog');
  gate.setAttribute('aria-modal', 'true');
  gate.setAttribute('aria-label', 'Selección de grupo y perfil · HGR 72');
  gate.innerHTML = renderBootPortadaHTML({ showDocente: docente === 'form' });

  document.body.appendChild(gate);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  let cleanupWire = () => {};
  let closeTimer = 0;

  const finishGate = () => {
    cleanupWire();
    gate.classList.add('is-closing');
    closeTimer = window.setTimeout(() => {
      gate.remove();
      document.body.style.overflow = prevOverflow;
      onEnterApp?.();
    }, 120);
  };

  cleanupWire = wireBootPortada(gate, finishGate);

  return () => {
    window.clearTimeout(closeTimer);
    cleanupWire();
    gate.remove();
    document.body.style.overflow = prevOverflow;
  };
}

export function playRoleIntro() { return; }
