import { store } from '../store.js?v=20261209a';
import { esc } from '../ui.js?v=20261209a';
import { nxSwap, nxTransitioning } from './nx-transition.js?v=20261209a';
import { boSfx, unlockBoSfx } from './bo-sfx.js?v=20261209a';
import { scrambleText } from './bo-scramble.js?v=20261209a';
import { playDocenteEntry } from './docente-entry.js?v=20261209a';
import { organ } from './atlas.js?v=20261209a';

const GRADE_ORGAN = { R1: 'pulmones', R2: 'estomago', R3: 'colon', R4: 'corazon' };
import {
  RESIDENTS_BY_GRADE,
  ALL_RESIDENTS,
  applyRoster,
  profileByCode,
  setPerfil,
  markBody,
  doctorTitle,
  TEST_MULTI_TAB,
} from '../perfil.js?v=20261209a';

export const BOOT_KEY = 'blackops:booted:v4';
export const ROLE_KEY = 'calot:rol';
export const INTRO_PENDING = 'calot:intro-pendiente';
const setLS = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const GRADE_META = [
  { key: 'R1', label: 'Primer Año' },
  { key: 'R2', label: 'Segundo Año' },
  { key: 'R3', label: 'Tercer Año' },
  { key: 'R4', label: 'Cuarto Año' },
];
const gradeMeta = (key) => GRADE_META.find((g) => g.key === key) || GRADE_META[0];

export function loadBootData() { return Promise.resolve(); }

export function getBootMetrics() {
  const rawName = String(store.state.settings?.name || 'Residente').trim();
  return { modulesCount: 0, dueCount: 0, modelsCount: 0, doctorLabel: doctorTitle(rawName) };
}

export function playBootSound() { boSfx('confirm'); }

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
      <button type="button" class="nx-film nx-gcard" data-nx-stagger style="--i:${i + 2}" data-grade="${g.key}" data-g="${g.key}" data-mark="${g.key}-26" aria-label="Entrar al módulo ${g.key} · ${g.label} · ${count} residentes">

        <span class="nx-gtop" aria-hidden="true"><span class="nx-gchip">Módulo · ${i + 1}°</span><span class="go">ABRIR →</span></span>
        <span class="code">${g.key}</span>
        <span class="nx-grank" aria-hidden="true">${'<i></i>'.repeat(i + 1)}</span>
        <span class="meta"><b>${esc(g.label)}</b><span class="nx-lbl">${count} residentes</span></span>
        <span class="nx-gbars" aria-hidden="true">${'<i></i>'.repeat(26)}</span>
        ${organ(GRADE_ORGAN[g.key], { size: 128, cap: false, label: false, cls: 'ax-grade' })}
      </button>
    `;
  }).join('');
}

function renderRosterHTML(grade, query = '', sealedSet = new Set()) {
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
    const tema = String(r.tema || '').split('·').map((t) => t.trim()).filter(Boolean).slice(0, 3);
    const first = String(r.name || '').replace(/^dra?\.\s*/i, '');
    return `
      <button type="button" class="nx-film nx-pcard ax-ficha${sealed ? ' is-sealed' : ''}" data-nx-stagger style="--i:${i}" data-g="${esc(r.grade)}" data-res-pick="${esc(r.id)}" aria-label="${esc(r.name)} · ${esc(r.grade)}">
        <span class="ax-f-top" aria-hidden="true">
          <span class="ax-f-num">Nº ${esc(r.num)}</span>
          ${r.guardia ? `<span class="ax-f-guard">Guardia <b>${esc(r.guardia)}</b></span>` : ''}
        </span>
        <span class="ax-f-medal nx-av" aria-hidden="true"><i>${esc(r.ini)}</i><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30"/><circle cx="32" cy="32" r="25.5"/></svg></span>
        <span class="tx" aria-hidden="true">
          <b data-scramble>${esc(r.short || r.name)}</b>
          <small>${esc(first)}</small>
        </span>
        ${tema.length ? `<span class="ax-f-tema" aria-hidden="true">${tema.map((t) => `<em>${esc(t)}</em>`).join('')}</span>` : '<span class="ax-f-tema is-empty" aria-hidden="true"><em>Cirugía General · HGR 72</em></span>'}
        <span class="ax-f-foot" aria-hidden="true">
          <span class="ax-f-rule"></span>
          <span class="go">Entrar <i>→</i></span>
          <span class="seal">En uso</span>
        </span>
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
          <span class="nx-mono nx-halo">${esc(prof.ini || '')}</span>
          ${organ(GRADE_ORGAN[prof.grade] || 'corazon', { size: 112, cap: false, label: false, cls: 'ax-id' })}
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

// Enlace temporal de examen (?sala=TOKEN): solo con él aparecen los grados R1–R4
const SALA_KEY = 'anf:sala';
function readSalaToken() {
  let t = '';
  try {
    const params = new URLSearchParams(location.search);
    t = String(params.get('sala') || '').trim();
    if (t) {
      sessionStorage.setItem(SALA_KEY, t);
      params.delete('sala');
      const qs = params.toString();
      history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
    } else {
      t = sessionStorage.getItem(SALA_KEY) || '';
    }
  } catch {}
  return /^[A-Za-z0-9_-]{8,40}$/.test(t) ? t : '';
}
const SALA_TOKEN = readSalaToken();
export const salaTokenFromLink = () => SALA_TOKEN;

function renderOrbitHTML() {
  return GRADE_META.map((g, i) => `
    <span class="anf-sat" style="--a:${i * 90 + 45}deg" data-g="${g.key}">
      <span class="anf-sat-in">
        ${organ(GRADE_ORGAN[g.key], { size: 70, cap: false, label: false, cls: 'anf-sat-org' })}
        <b>${g.key}</b><small>${esc(g.label)}</small>
      </span>
    </span>`).join('');
}

export function renderBootPortadaHTML({ showDocente = false } = {}) {
  const sala = Boolean(SALA_TOKEN) && !showDocente;
  return `
    <section class="nx-portal anf-portal${sala ? ' is-sala' : ''}" aria-labelledby="bo-portal-title">
      <div class="nx-pshell">
        <div class="nx-ptop">
          <span class="nx-lbl nx-live">HGR 72 · Cirugía General</span>
          <span class="nx-lbl" data-portal-top>${sala ? 'Sala de examen · enlace temporal' : 'Coordinación de enseñanza'}</span>
        </div>

        <div class="anf-docente" data-docente-stage ${sala ? 'hidden' : ''}>
          <header class="anf-brand"><h1 id="bo-portal-title" class="nx-title"><em>Anfiteatro</em></h1>
            <p>Evaluación de residentes · Cirugía General</p></header>
          <div class="anf-orbit">
            <div class="anf-rings" aria-hidden="true"><i></i><i></i><i></i></div>
            <div class="anf-spin" aria-hidden="true">${renderOrbitHTML()}</div>
            <div class="anf-center">
              <span class="anf-seal" aria-hidden="true">AH</span>
              <span class="anf-kick">Coordinación de enseñanza</span>
              <h2 class="anf-name">Dra. Araceli<em>Hernández Vargas</em></h2>
              <span class="anf-role">Profesora titular · HGR 72</span>
            </div>
          </div>
          <div class="nx-film anf-login" data-docente-panel>
            <form class="anf-form" data-boot-login novalidate>
              <label class="anf-field"><span>Usuario</span>
                <input name="u" class="nx-input" value="Dra. Araceli Hernández" readonly autocomplete="username" aria-label="Usuario" /></label>
              <label class="anf-field"><span>Contraseña</span>
                <input name="c" type="password" class="nx-input" placeholder="Contraseña" aria-label="Contraseña de la Dra. Hernández" autocomplete="current-password" autocapitalize="off" /></label>
              <button type="submit" class="nx-btn pri anf-go">Entrar →</button>
            </form>
            <p class="nx-dmsg" data-boot-msg aria-live="polite"></p>
          </div>
          <p class="anf-note" data-sala-note hidden></p>
        </div>

        <div class="anf-sala" data-sala-stage ${sala ? '' : 'hidden'}>
          <header class="nx-phead" data-portal-head>
            <h2 class="nx-title nx-rvt">Sala de <em>examen</em></h2>
            <p class="nx-lbl" data-portal-sub>Verificando el enlace…</p>
          </header>

          <div class="nx-stage" data-grades-stage>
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
  const form = container.querySelector('[data-boot-login]');
  const msg = container.querySelector('[data-boot-msg]');
  const reveal = container.querySelector('[data-bo-reveal]');
  let pendingProf = null;
  let pendingNode = null;
  let revealTimer = 0;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const docenteStage = container.querySelector('[data-docente-stage]');
  const salaStage = container.querySelector('[data-sala-stage]');
  const portalSub = container.querySelector('[data-portal-sub]');
  const salaNote = container.querySelector('[data-sala-note]');

  // Con enlace de examen: se verifica; si ya no vale, se vuelve a la portada de la Dra.
  const showDocenteStage = (note = '') => {
    if (salaStage) salaStage.hidden = true;
    if (docenteStage) docenteStage.hidden = false;
    container.querySelector('.anf-portal')?.classList.remove('is-sala');
    const top = container.querySelector('[data-portal-top]');
    if (top) top.textContent = 'Coordinación de enseñanza';
    if (salaNote) { salaNote.textContent = note; salaNote.hidden = !note; }
  };
  if (SALA_TOKEN && salaStage && !salaStage.hidden) {
    fetch(`/api/examen?sala=${encodeURIComponent(SALA_TOKEN)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!container.isConnected) return;
        if (!d?.ok) {
          try { sessionStorage.removeItem(SALA_KEY); } catch {}
          showDocenteStage('Este enlace de examen ya no está vigente. Pida uno nuevo a la coordinación.');
          return;
        }
        const open = new Set(d.grades || []);
        if (portalSub) portalSub.textContent = `Elige tu grado · examen abierto para ${[...open].join(', ')}`;
        container.querySelectorAll('[data-grade]').forEach((b) => b.classList.toggle('is-open-exam', open.has(b.dataset.grade)));
      })
      .catch(() => { if (portalSub) portalSub.textContent = 'Elige tu grado para entrar a tu módulo'; });
  }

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

  const paintRoster = () => {
    if (!activeGrade || !rosterList) return;
    rosterList.innerHTML = renderRosterHTML(activeGrade, rosterSearch?.value || '', sealedIds);
    scrambleStops.forEach((stop) => stop());
    scrambleStops = [...rosterList.querySelectorAll('[data-scramble]')].map((el, i) =>
      scrambleText(el, el.textContent, { duration: 520, delay: 120 + i * 45 }));
  };

  const openGrade = (grade) => {
    if (nxTransitioning(gradesStage)) return;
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
    nxSwap(gradesStage, rosterStage, { sound: 'grade', onSwap: () => {
      if (portalHead) portalHead.hidden = true;
      paintRoster();
      container.scrollTo?.({ top: 0 });
      window.scrollTo(0, 0);
      rosterStage.querySelector('[data-grade-back]')?.focus({ preventScroll: true });
    } });
  };

  const backToGrades = () => {
    activeGrade = null;
    nxSwap(rosterStage, gradesStage, { sound: 'back', onSwap: () => {
      if (portalHead) portalHead.hidden = false;
      gradesStage.querySelector('[data-grade]')?.focus({ preventScroll: true });
    } });
  };

  const refreshSeals = async () => {
    if (!container.isConnected || entered) return;
    try {
      const r = await fetch('/api/examen', { cache: 'no-store' });
      const data = r.ok ? await r.json() : null;
      const now = Number(data?.serverNow) || Date.now();
      const res = data?.residents || {};
      // Cambios de la Dra. (nombre, guardia, tema): se ven al momento en el selector
      if (data?.roster && applyRoster(data.roster) && activeGrade && !rosterList?.classList.contains('has-pick')) paintRoster();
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
  if (SALA_TOKEN) refreshSeals();

  // Seleccionar el perfil abre la credencial para confirmar la identidad.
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
    const okBtn = reveal?.querySelector('[data-reveal-ok]');
    if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Identidad confirmada'; }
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
    unlockBoSfx();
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
    unlockBoSfx();
    const gradeBtn = e.target.closest('[data-grade]');
    if (gradeBtn) { e.preventDefault(); openGrade(gradeBtn.dataset.grade); return; }
    if (e.target.closest('[data-grade-back]')) { e.preventDefault(); backToGrades(); return; }
    const resBtn = e.target.closest('[data-res-pick]');
    if (resBtn) { e.preventDefault(); pickResident(resBtn.dataset.resPick, resBtn); return; }
    if (e.target.closest('[data-reveal-ok]')) { e.preventDefault(); confirmResident(); return; }
    if (e.target.closest('[data-reveal-cancel]')) { e.preventDefault(); if (!entered) closeReveal(); return; }
  };

  const onSearch = () => paintRoster();

  const onHover = (e) => {
    const hit = e.target.closest?.('.nx-gcard, .nx-pcard, .anf-go');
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
