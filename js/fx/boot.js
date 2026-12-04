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
import { mountRedParticles } from './bo-particles.js?v=20261203b';
import { boSfx, prefetchBoSfx, unlockBoSfx } from './bo-sfx.js?v=20261204a';
import { scrambleText } from './bo-scramble.js?v=20261204a';
import { playDocenteEntry } from './docente-entry.js?v=20261204a';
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

// Espectro decorativo estable por grado (no cambia entre pintadas)
function gradeSpecBars(key, n = 26) {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000) / 1000; };
  return Array.from({ length: n }, (_, i) => {
    const env = Math.exp(-(((i - n * 0.5) / (n * 0.32)) ** 2));
    return `<i style="--h:${Math.min(100, Math.round(14 + env * 70 + rnd() * 20))}%;--d:${(rnd() * 1.4).toFixed(2)}s"></i>`;
  }).join('');
}

function renderGradeCardsHTML() {
  return GRADE_META.map((g) => {
    const count = (RESIDENTS_BY_GRADE[g.key] || []).length;
    return `
      <button type="button" class="bo-grade-card" data-grade="${g.key}" data-g="${g.key}" aria-label="Entrar al módulo ${g.key} · ${g.label} · ${count} residentes">
        <span class="bo-grade-top">
          <span class="bo-grade-pill">${esc(g.tag)}</span>
          <span class="bo-grade-arrow" aria-hidden="true">→</span>
        </span>
        <span class="bo-grade-code">${g.key}<span class="bo-gems" aria-hidden="true">${g.gems}</span></span>
        <span class="bo-grade-meta">
          <span class="bo-grade-label">${esc(g.label)}</span>
          <span class="bo-grade-count">${count} residentes</span>
        </span>
        <span class="bo-grade-spec" aria-hidden="true">${gradeSpecBars(g.key)}</span>
        <span class="bo-grade-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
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
    return `<div class="bo-roster-status" style="grid-column:1/-1;padding:28px 0">Sin coincidencias para "${esc(query)}"</div>`;
  }

  return filtered.map((r, i) => {
    const sealed = sealedSet.has(r.id);
    const parts = String(r.short || r.name).trim().split(/\s+/);
    const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0];
    const last = parts.length > 1 ? parts[parts.length - 1] : '';
    return `
      <button type="button" class="bo-orb-node${sealed ? ' is-sealed' : ''}" style="--i:${i}" data-res-pick="${esc(r.id)}" aria-label="${esc(r.name)} · ${esc(r.grade)}">
        <span class="bo-big-wrap" aria-hidden="true">
          <span class="bo-orb-burst"></span>
          <span class="bo-big-flare"></span>
          <span class="bo-big-ini">${esc(r.ini)}</span>
          <span class="bo-orb-seal">EN USO</span>
        </span>
        <span class="bo-orb-name" aria-hidden="true">
          <span class="bo-orb-first" data-scramble>${esc(first)}</span>
          ${last ? `<span class="bo-orb-last" data-scramble>${esc(last)}</span>` : ''}
        </span>
        <span class="bo-orb-tag" aria-hidden="true"><i></i>${esc(r.grade)} · #${esc(r.num)}<i></i></span>
        <span class="bo-orb-full">${esc(r.name)}</span>
      </button>
    `;
  }).join('');
}

function renderRevealCardHTML(prof) {
  const g = gradeMeta(prof.grade);
  const tema = String(prof.tema || '').trim();
  return `
    <div class="bo-reveal-backdrop" data-reveal-cancel aria-hidden="true"></div>
    <div class="bo-reveal-stage" data-g="${esc(prof.grade)}">
      <span class="bo-reveal-rays" aria-hidden="true"></span>
      <span class="bo-reveal-shock" aria-hidden="true"></span>
      <article class="bo-card" data-card>
        <span class="bo-card-holo" aria-hidden="true"></span>
        <header class="bo-card-top">
          <span class="bo-card-num">#${esc(prof.num || '')}</span>
          <span class="bo-card-grade">${esc(prof.grade)} · ${esc(g.label)}</span>
        </header>
        <div class="bo-card-art">
          <span class="bo-card-ring" aria-hidden="true"></span>
          <span class="bo-card-ini" data-card-ini>${esc(prof.ini || '')}</span>
        </div>
        <h2 class="bo-card-name">${esc(prof.short || prof.name)}</h2>
        <p class="bo-card-full">${esc(prof.name)}</p>
        ${tema ? `<p class="bo-card-tema">${esc(tema)}</p>` : ''}
        <footer class="bo-card-foot">
          <span class="bo-card-rarity">${esc(g.gems)} ${esc(g.rarity)}</span>
          <span class="bo-card-org">HGR 72 · Cirugía General</span>
        </footer>
      </article>
      <div class="bo-reveal-actions">
        <button type="button" class="bo-reveal-ok" data-reveal-ok>Soy yo · Entrar →</button>
        <button type="button" class="bo-reveal-no" data-reveal-cancel>No soy yo</button>
      </div>
    </div>
  `;
}

export function renderBootPortadaHTML({ showDocente = false } = {}) {
  return `
    <section class="bo-portal is-hud" aria-labelledby="bo-portal-title">
      <div class="bo-space bo-portal-space" aria-hidden="true"><i class="neb n1"></i><i class="neb n2"></i><i class="neb n3"></i><i class="stars"></i><i class="stars s2"></i>${Array.from({ length: 9 }, (_, k) => `<i class="bokeh b${k}"></i>`).join('')}</div>
      <canvas class="bo-particles-canvas" data-bo-particles aria-hidden="true"></canvas>

      <div class="bo-portal-shell">
        <header class="bo-portal-head" data-portal-head>
          <div class="bo-ptop" aria-hidden="true">
            <span class="bo-ptop-l"><i></i>HGR 72 · CIRUGÍA GENERAL</span>
            <span class="bo-ptop-c"><i></i>SYSTEM: ONLINE // SELECT-GRADE<i></i></span>
            <span class="bo-ptop-r">BLACK OPS // EVAL R1–R4</span>
          </div>
          <span class="bo-kicker"><i aria-hidden="true"></i>HGR 72 · CIRUGÍA GENERAL</span>
          <h1 id="bo-portal-title" class="bo-portal-title"><span class="bo-chrome">EVALUACIÓN</span> <em>BLACK OPS<i class="bo-hud-flare" aria-hidden="true"></i></em></h1>
          <p class="bo-portal-sub" data-portal-sub>Elige tu grado para abrir tu módulo de residentes.</p>
        </header>

        <div data-grades-stage>
          <footer class="bo-docente-footer">
            <button type="button" class="bo-docente-cta is-cine" data-docente-toggle aria-expanded="${showDocente ? 'true' : 'false'}" aria-label="Panel de la Dra. Araceli Hernández Vargas · Acceso docente">
              <span class="bo-dc-scan" aria-hidden="true"></span>
              <span class="bo-dc-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
              <span class="bo-docente-cta-left">
                <span class="bo-dc-bio" aria-hidden="true">
                  <i class="bo-dc-ring"></i><i class="bo-dc-ring r2"></i>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 11c0 3.5-1 6.5-2.6 8.6"/><path d="M8.5 9.5A4 4 0 0 1 16 11c0 2.6-.4 5-1.2 7"/><path d="M5.6 15.5c.6-1.4.9-2.9.9-4.5a5.5 5.5 0 0 1 9.2-4.1"/><path d="M18.2 9.5c.2.5.3 1 .3 1.5 0 1.4-.1 2.8-.4 4.1"/><path d="M3.6 9.7A8.5 8.5 0 0 1 19.9 7.7"/><path d="M12 14.5c-.2 1.7-.7 3.3-1.3 4.7"/></svg>
                </span>
                <span class="bo-docente-cta-txt">
                  <small class="bo-dc-kicker">ACCESO RESTRINGIDO · NIVEL 5</small>
                  <strong>DRA. ARACELI <em>HERNÁNDEZ</em></strong>
                  <small class="bo-dc-sub">Coordinación docente · Control de examen</small>
                </span>
              </span>
              <span class="bo-docente-cta-go">Acceder <b aria-hidden="true">→</b></span>
            </button>

            <div class="bo-docente-panel" data-docente-panel ${showDocente ? '' : 'hidden'}>
              <span class="bo-docente-title">▸ INGRESE SU CLAVE DE COORDINACIÓN</span>
              <form class="bo-docente-form" data-boot-login autocomplete="off" novalidate>
                <input name="c" type="password" inputmode="numeric" class="bo-docente-input" placeholder="Contraseña" aria-label="Contraseña del Panel Dra. Hernández" autocomplete="off" autocapitalize="off" />
                <button type="submit" class="bo-docente-submit">Entrar →</button>
              </form>
              <p class="bo-docente-msg" data-boot-msg aria-live="polite"></p>
            </div>
          </footer>
          <div class="bo-grades-grid" role="list" aria-label="Grupos de residencia R1 a R4">
            ${renderGradeCardsHTML()}
          </div>

        </div>

        <div class="bo-grade-module" data-roster-stage hidden>
          <div class="bo-module-bar">
            <button type="button" class="bo-back-btn" data-grade-back>← Todos los grados</button>
            <div class="bo-module-id">
              <span class="bo-grade-chip" data-roster-grade-code>R1</span>
              <span class="bo-module-id-txt">
                <strong data-roster-grade-title>Módulo R1 · Primer Año</strong>
                <small data-roster-grade-meta>8 residentes · Selecciona tu perfil</small>
              </span>
            </div>
            <input type="search" class="bo-search-input" data-roster-search placeholder="Buscar residente…" aria-label="Buscar residente" autocomplete="off" />
          </div>

          <div class="bo-roster-status" data-roster-status aria-live="polite">SELECCIONA TU PERFIL PARA INGRESAR A LA SALA DE ESPERA</div>

          <div class="bo-game-grid" data-roster-list role="list"></div>
        </div>
      </div>

      <div class="bo-reveal" data-bo-reveal hidden role="dialog" aria-modal="true" aria-label="Confirma tu identidad"></div>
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

  const stopParticles = mountRedParticles(container.querySelector('[data-bo-particles]'));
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
      const nodes = [...rosterList.querySelectorAll('.bo-orb-node:not(.is-sealed)')];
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
    if (rosterTitle) rosterTitle.textContent = `Módulo ${grade} · ${meta.label}`;
    if (rosterMeta) rosterMeta.textContent = `${list.length} residentes · Cirugía General HGR 72`;
    if (rosterSearch) rosterSearch.value = '';
    if (rosterStatus) rosterStatus.textContent = 'SELECCIONA TU PERFIL PARA INGRESAR A LA SALA DE ESPERA';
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
    if (rosterStatus) rosterStatus.textContent = `ABRIENDO IDENTIFICACIÓN · ${prof.name.toUpperCase()}…`;
    try { navigator.vibrate?.([14, 40, 20]); } catch {}
    boSfx('pick');

    revealTimer = window.setTimeout(() => {
      reveal.innerHTML = renderRevealCardHTML(prof);
      reveal.hidden = false;
      reveal.classList.toggle('is-reduced', !!reduced);
      requestAnimationFrame(() => reveal.classList.add('is-open'));
      boSfx('reveal', prof.grade);
      const nm = reveal.querySelector('.bo-card-name');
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
    if (rosterStatus) rosterStatus.textContent = 'SELECCIONA TU PERFIL PARA INGRESAR A LA SALA DE ESPERA';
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
      msg.className = `bo-docente-msg ${cls}`;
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
    const hit = e.target.closest?.('.bo-grade-card, .bo-orb-node, .bo-docente-cta');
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
    stopParticles();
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
