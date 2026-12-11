import { esc, matchSearch } from '../ui.js?v=20261210h';
import { nxSwap, nxTransitioning } from './nx-transition.js?v=20261210h';
import { boSfx, unlockBoSfx } from './bo-sfx.js?v=20261210h';
import { scrambleText } from './bo-scramble.js?v=20261210h';
import { playAssemble } from './anf-assemble.js?v=20261210h';
import { playResidentEntrance } from './resident-cine.js?v=20261210h';
import { gradeSeal } from './atlas.js?v=20261210h';
import { gemaSVG, gemaVars } from './gemas.js?v=20261210h';
import { anfLogo, getTheme, toggleTheme } from '../views/anf-topbar.js?v=20261210h';

import {
  RESIDENTS_BY_GRADE,
  ALL_RESIDENTS,
  applyRoster,
  profileByCode,
  setPerfil,
  markBody,
} from '../perfil.js?v=20261210h';

export const BOOT_KEY = 'blackops:booted:v4';
export const ROLE_KEY = 'anf:rol';
const setLS = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const GRADE_META = [
  { key: 'R1', label: 'Primer Año' },
  { key: 'R2', label: 'Segundo Año' },
  { key: 'R3', label: 'Tercer Año' },
  { key: 'R4', label: 'Cuarto Año' },
];
const ENABLED_GRADES = new Set(['R2', 'R3']);
const EXAM_COUNTDOWN_TARGET = new Date('2026-12-11T07:00:00-06:00').getTime();
const isRosterLocked = () => Date.now() < EXAM_COUNTDOWN_TARGET;
const gradeMeta = (key) => GRADE_META.find((g) => g.key === key) || GRADE_META[0];

function formatCountdown(ms) {
  if (ms <= 0) return 'Disponible ahora';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}


function renderRosterHTML(grade, query = '', sealedSet = new Set()) {
  const list = RESIDENTS_BY_GRADE[grade] || [];
  const q = String(query || '').trim();
  const filtered = q ? list.filter((r) => matchSearch(`${r.name} ${r.short} ${r.num}`, q)) : list;

  if (!filtered.length) {
    return `<div class="nx-rstatus" style="grid-column:1/-1;padding:28px 0">Sin coincidencias para "${esc(query)}"</div>`;
  }

  return filtered.map((r, i) => {
    const sealed = sealedSet.has(r.id);
    const tema = String(r.tema || '').split('·').map((t) => t.trim()).filter(Boolean).slice(0, 3);
    const first = String(r.name || '').replace(/^dra?\.\s*/i, '');
    return `
      <button type="button" class="nx-pcard gm-card gm-person${sealed ? ' is-sealed' : ''}" data-nx-stagger style="--i:${i};${gemaVars(r.grade)}" data-g="${esc(r.grade)}" data-res-pick="${esc(r.id)}" aria-label="${esc(r.name)} · ${esc(r.grade)}">
        ${gemaSVG(r.grade, 50)}
        <span class="gm-meta" aria-hidden="true">Nº ${esc(r.num)}</span>
        <span class="tx" aria-hidden="true">
          <b data-scramble>${esc(r.short || r.name)}</b>
          <small>${esc(first)}</small>
        </span>
        <span class="gm-status" aria-hidden="true">${esc(gradeMeta(r.grade).label)}${r.guardia ? ` · Guardia ${esc(r.guardia)}` : ''}</span>
        ${tema.length ? `<span class="gm-tema" aria-hidden="true">${tema.map((t) => `<em>${esc(t)}</em>`).join('')}</span>` : '<span class="gm-tema is-empty" aria-hidden="true"><em>Cirugía General · HGR 72</em></span>'}
        <span class="gm-foot" aria-hidden="true"><span class="go">Entrar</span><span class="seal">En uso</span></span>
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
          ${gradeSeal(prof.grade, { size: 104, text: prof.ini || prof.grade, cls: 'ax-id' })}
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

/* Portada: el anfiteatro visto de frente. Cada grada es un grado (R4 junto a la mesa,
   R1 hasta arriba) y cada asiento es un residente. Nada gira: las gradas se dibujan,
   los asientos se van ocupando y la lámpara respira. */
const TIER_R = { R4: 104, R3: 160, R2: 216, R1: 272 };
const CX = 300, CY = 352;
const arc = (r) => `M${CX - r} ${CY}A${r} ${r} 0 0 1 ${CX + r} ${CY}`;

function renderTheatreHTML() {
  let seatN = 0;
  const tiers = GRADE_META.slice().reverse().map((g, t) => {
    const r = TIER_R[g.key];
    const n = Math.max(1, (RESIDENTS_BY_GRADE[g.key] || []).length);
    const seats = Array.from({ length: n }, (_, i) => {
      const a = Math.PI * (1.06 + 0.88 * (n === 1 ? 0.5 : i / (n - 1)));
      const x = (CX + r * Math.cos(a)).toFixed(1), y = (CY + r * Math.sin(a)).toFixed(1);
      return `<circle class="anf-seat" cx="${x}" cy="${y}" r="7.5" style="--i:${seatN++};--j:${i}"/>`;
    }).join('');
    const enabled = ENABLED_GRADES.has(g.key);
    return `<g class="anf-tier${enabled ? ' is-featured' : ' is-censored'}" data-g="${g.key}"${enabled ? ` data-grade="${g.key}"` : ''} style="--t:${t}">
        <path class="anf-tier-band" d="${arc(r)}"/>
        <path class="anf-tier-line" d="${arc(r + 24)}" pathLength="1"/>
        ${seats}
        <text class="anf-tier-tag" x="${CX + r}" y="${CY + 26}">${g.key}</text>
      </g>`;
  }).join('');
  return `
    <svg class="anf-theatre" viewBox="0 0 600 420" aria-hidden="true">
      <defs>
        <radialGradient id="anfBeam" cx="50%" cy="0%" r="100%">
          <stop offset="0" stop-color="#fff6dc" stop-opacity=".95"/>
          <stop offset="1" stop-color="#fff6dc" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g class="anf-par" data-depth="6">
        <path class="anf-floor" d="M8 ${CY}H592" pathLength="1"/>
        ${tiers}
      </g>
      <g class="anf-par" data-depth="14">
        <path class="anf-beam" d="M282 196L222 ${CY - 6}H378L318 196Z" fill="url(#anfBeam)"/>
        <g class="anf-lamp">
          <path d="M300 150V184" />
          <path d="M270 200Q300 176 330 200Z" class="anf-lamp-head"/>
        </g>
        <g class="anf-table">
          <rect x="250" y="${CY - 22}" width="100" height="12" rx="6"/>
          <path d="M268 ${CY - 10}V${CY}M332 ${CY - 10}V${CY}"/>
        </g>
        <path class="anf-ecg" d="M150 398H262l7-10 6 18 7-28 7 30 6-10H392" pathLength="1"/>
      </g>
    </svg>`;
}

function renderGradeButtons() {
  return GRADE_META.map((g, i) => {
    const count = (RESIDENTS_BY_GRADE[g.key] || []).length;
    const enabled = ENABLED_GRADES.has(g.key);
    if (!enabled) {
      return `
        <button type="button" class="anf-grade gm-card is-censored" data-g="${g.key}" style="--i:${i};${gemaVars(g.key)}" disabled aria-disabled="true" aria-label="${g.key} · ${esc(g.label)} · No disponible">
          <span class="rc-censor-blur" aria-hidden="true">
            ${gemaSVG(g.key, 58)}
            <b>${g.key}</b><span>${esc(g.label)}</span><small><i data-count="anf-${g.key}">${count}</i> residentes</small>
          </span>
          <span class="rc-censor-tag">No disponible</span>
        </button>`;
    }
    const rem = formatCountdown(EXAM_COUNTDOWN_TARGET - Date.now());
    return `
      <button type="button" class="anf-grade gm-card is-featured" data-g="${g.key}" data-grade="${g.key}" style="--i:${i};${gemaVars(g.key)}" aria-label="Entrar como residente de ${g.key} · ${esc(g.label)} · ${count} residentes">
        ${gemaSVG(g.key, 58)}
        <b>${g.key}</b><span>${esc(g.label)}</span><small><i data-count="anf-${g.key}">${count}</i> residentes</small>
        <span class="rc-grade-timer" aria-live="off">
          <em>Examen disponible en</em>
          <strong data-exam-countdown>${esc(rem)}</strong>
        </span>
      </button>`;
  }).join('');
}

const splitLetters = (s) => [...s].map((ch, i) => `<span style="--l:${i}">${ch}</span>`).join('');

export function renderBootPortadaHTML() {
  const dark = getTheme() === 'dark';
  return `
    <section class="nx-portal anf-portal" aria-labelledby="bo-portal-title">
      <button type="button" class="anf-tb" data-portada-theme style="position:fixed;top:14px;right:16px;z-index:25" aria-pressed="${dark}" title="Cambiar entre modo claro y Negro OLED">
        <span data-portada-theme-lbl>${dark ? 'Modo claro' : 'Negro OLED'}</span>
      </button>
      <div class="nx-pshell">
        <div class="anf-docente anf-cover" data-docente-stage>
          <div class="anf-side">
          <header class="anf-brand">${anfLogo(64, 'anf-logo-big')}<h1 id="bo-portal-title" class="nx-title" aria-label="Anfiteatro"><em aria-hidden="true">${splitLetters('Anfiteatro')}</em></h1>
            <p>Evaluación de residentes de Cirugía General, HGR 72</p></header>
          <div class="anf-center">
            <span class="anf-seal" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="1"/><circle cx="50" cy="50" r="40" pathLength="1"/></svg><b>AH</b></span>
            <div>
              <span class="anf-kick">Coordinación de enseñanza</span>
              <h2 class="anf-name">Dra. Araceli <em>Hernández Vargas</em></h2>
              <span class="anf-role">Profesora titular del HGR 72</span>
            </div>
          </div>
          <div class="nx-film anf-login anf-vault" data-docente-panel>
            <div class="anf-lock" aria-hidden="true">
              <svg viewBox="0 0 120 150">
                <defs>
                  <linearGradient id="anfLockShackle" x1="0" x2="1"><stop offset="0" stop-color="#2a3350"/><stop offset=".45" stop-color="#8d97b8"/><stop offset=".6" stop-color="#3a4466"/><stop offset="1" stop-color="#151a2c"/></linearGradient>
                  <linearGradient id="anfLockBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2238"/><stop offset="1" stop-color="#080a12"/></linearGradient>
                  <radialGradient id="anfLockSheen" cx=".3" cy=".1" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient>
                </defs>
                <path class="anf-lock-shackle" d="M34 74V46a26 26 0 0 1 52 0v28" fill="none" stroke="url(#anfLockShackle)" stroke-width="11" stroke-linecap="round"/>
                <rect class="anf-lock-body" x="14" y="66" width="92" height="78" rx="12" fill="url(#anfLockBody)"/>
                <rect x="14" y="66" width="92" height="78" rx="12" fill="url(#anfLockSheen)"/>
                <rect x="14.5" y="66.5" width="91" height="77" rx="11.5" fill="none" stroke="#fff" stroke-opacity=".08"/>
                <g class="anf-lock-mark" transform="translate(60 105)"><path d="M0-16 8-8 0 0-8-8Z M0 0 8 8 0 16-8 8Z M-16 0-8-8 0 0-8 8Z M16 0 8-8 0 0 8 8Z" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.6" stroke-linejoin="round"/></g>
              </svg>
            </div>
            <p class="anf-login-k">Acceso de la Dra. Hernández</p>
            <p class="anf-vault-s">Escriba su clave para abrir el panel</p>
            <form class="anf-form" data-boot-login novalidate>
              <input name="u" class="anf-vault-user" value="Dra. Araceli Hernández" readonly autocomplete="username" aria-hidden="true" tabindex="-1" />
              <label class="anf-pin">
                <input name="c" type="password" inputmode="numeric" maxlength="12" class="anf-pin-in" aria-label="Clave de la Dra. Hernández" autocomplete="current-password" autocapitalize="off" spellcheck="false" />
                <span class="anf-pin-boxes" data-pin-boxes aria-hidden="true">${'<i></i>'.repeat(4)}</span>
              </label>
              <button type="submit" class="nx-btn pri anf-go">Entrar</button>
            </form>
            <p class="nx-dmsg" data-boot-msg aria-live="polite"></p>
          </div>
          </div>
          <div class="anf-stage" data-anf-stage>
            ${renderTheatreHTML()}
            <p class="anf-hint">¿Eres residente? <b>Elige tu grado</b> para entrar.</p>
            <div class="anf-grades">${renderGradeButtons()}</div>
          </div>
        </div>

        <div class="anf-sala" data-sala-stage hidden>
          <div class="nx-roster" data-roster-stage>
            <div class="nx-rbar">
              <div>
                <button type="button" class="nx-btn" data-grade-back style="font-size:12.5px;padding:8px 14px">← Regresar</button>
                <h2 class="nx-title">¿Quién <em>eres</em>?</h2>
                <p class="nx-lbl"><span data-roster-grade-code>R1</span> · <span data-roster-grade-title>Primer Año</span> · <span data-roster-grade-meta>8 residentes</span></p>
              </div>
              <input type="search" class="nx-input nx-rsearch" data-roster-search placeholder="Buscar residente…" aria-label="Buscar residente" autocomplete="off" />
            </div>
            <div class="nx-rstatus" data-roster-status aria-live="polite">Toca tu nombre para entrar a la sala de espera</div>
            <div class="rc-roster-lock" data-roster-lock hidden>
              <span class="rc-roster-lock-kicker">Acceso programado · 11 de diciembre · 07:00 h</span>
              <h3>Lista habilitada al terminar temporizador</h3>
              <strong class="rc-roster-lock-clock" data-exam-countdown>--:--:--</strong>
            </div>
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

  const rosterStage = container.querySelector('[data-roster-stage]');
  const rosterList = container.querySelector('[data-roster-list]');
  const rosterCode = container.querySelector('[data-roster-grade-code]');
  const rosterTitle = container.querySelector('[data-roster-grade-title]');
  const rosterMeta = container.querySelector('[data-roster-grade-meta]');
  const rosterSearch = container.querySelector('[data-roster-search]');
  const rosterStatus = container.querySelector('[data-roster-status]');
  const rosterLockBanner = container.querySelector('[data-roster-lock]');
  const form = container.querySelector('[data-boot-login]');
  const msg = container.querySelector('[data-boot-msg]');
  const reveal = container.querySelector('[data-bo-reveal]');
  let pendingProf = null;
  let pendingNode = null;
  let revealTimer = 0;

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const docenteStage = container.querySelector('[data-docente-stage]');
  const salaStage = container.querySelector('[data-sala-stage]');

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

  const syncRosterLockUI = () => {
    const locked = isRosterLocked();
    rosterStage?.classList.toggle('is-roster-censored', locked);
    if (rosterLockBanner) rosterLockBanner.hidden = !locked;
    if (rosterSearch) rosterSearch.disabled = locked;
    if (rosterStatus && activeGrade) {
      rosterStatus.textContent = locked
        ? 'Lista habilitada al terminar temporizador'
        : 'Toca tu nombre para entrar a la sala de espera';
    }
  };

  const paintRoster = () => {
    if (!activeGrade || !rosterList) return;
    rosterList.innerHTML = renderRosterHTML(activeGrade, rosterSearch?.value || '', sealedIds);
    syncRosterLockUI();
    scrambleStops.forEach((stop) => stop());
    if (!isRosterLocked()) {
      scrambleStops = [...rosterList.querySelectorAll('[data-scramble]')].map((el, i) =>
        scrambleText(el, el.textContent, { duration: 520, delay: 120 + i * 45 }));
    }
  };

  const openGrade = (grade) => {
    if (!ENABLED_GRADES.has(grade)) return;
    if (nxTransitioning(docenteStage)) return;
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
    nxSwap(docenteStage, salaStage, { sound: 'grade', onSwap: () => {
      paintRoster();
      container.scrollTo?.({ top: 0 });
      window.scrollTo(0, 0);
      rosterStage.querySelector('[data-grade-back]')?.focus({ preventScroll: true });
    } });
  };

  const backToGrades = () => {
    activeGrade = null;
    nxSwap(salaStage, docenteStage, { sound: 'back', onSwap: () => {
      docenteStage.querySelector('[data-grade]')?.focus({ preventScroll: true });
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
  refreshSeals();

  // Seleccionar el perfil abre la credencial para confirmar la identidad.
  const pickResident = (resId, nodeEl) => {
    if (isRosterLocked()) return;
    if (entered || rosterList?.classList.contains('has-pick')) return;
    const prof = profileByCode(resId);
    if (!prof || !reveal) return;
    if (nodeEl?.classList.contains('is-sealed')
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

  // Paso 2: confirmar la carta → cinemática de entrada y paso a la sala de espera
  const confirmResident = () => {
    const prof = pendingProf;
    if (entered || !prof) return;
    entered = true;
    reveal?.classList.add('is-confirmed');
    const okBtn = reveal?.querySelector('[data-reveal-ok]');
    if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Identidad confirmada'; }
    try { navigator.vibrate?.(30); } catch {}

    setPerfil(prof.id);
    setLS(ROLE_KEY, 'residente');
    markBody();
    sessionStorage.setItem(BOOT_KEY, '1');
    nextHash = '#/espera';
    playResidentEntrance(prof, go);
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

  // Clave en cajitas (como un candado): un punto por dígito, la cajita activa se ilumina
  const pinIn = form?.elements.c;
  const pinBoxes = form?.querySelector('[data-pin-boxes]');
  const paintPin = () => {
    if (!pinIn || !pinBoxes) return;
    const n = pinIn.value.length;
    const total = Math.max(4, n + (n >= 4 ? 0 : 1));
    if (pinBoxes.children.length !== total) pinBoxes.innerHTML = '<i></i>'.repeat(total);
    [...pinBoxes.children].forEach((b, i) => {
      b.classList.toggle('is-full', i < n);
      b.classList.toggle('is-cur', i === Math.min(n, total - 1) && document.activeElement === pinIn);
    });
  };
  const onPinInput = () => {
    paintPin();
    form.classList.remove('is-shake');
    msg?.classList.remove('is-error');
    if (pinIn.value.length === 4 && !entered) form.requestSubmit?.();
  };
  pinIn?.addEventListener('input', onPinInput);
  pinIn?.addEventListener('focus', paintPin);
  pinIn?.addEventListener('blur', paintPin);
  paintPin();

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
      form.closest('.anf-vault')?.classList.add('is-denied');
      setTimeout(() => { form.closest('.anf-vault')?.classList.remove('is-denied'); if (pinIn) { pinIn.value = ''; paintPin(); } }, 650);
      return;
    }
    setPerfil(prof.id);
    setLS(ROLE_KEY, 'adscrito');
    markBody();
    say(`Acceso concedido · ${prof.title}`, 'is-ok');
    nextHash = '#/adscrito';
    // Se enciende la lámpara y el panel se abre (5 s), con su sonido de entrada
    boSfx('entrance');
    if (entered) return;
    entered = true;
    sessionStorage.setItem(BOOT_KEY, '1');
    // El candado se abre y luego se enciende la lámpara
    form.closest('.anf-vault')?.classList.add('is-open');
    setTimeout(() => playAssemble(go), reduced ? 0 : 520);
  };

  const onClick = (e) => {
    unlockBoSfx();
    const thBtn = e.target.closest('[data-portada-theme]');
    if (thBtn) {
      e.preventDefault();
      const next = toggleTheme();
      thBtn.setAttribute('aria-pressed', String(next === 'dark'));
      const lbl = thBtn.querySelector('[data-portada-theme-lbl]');
      if (lbl) lbl.textContent = next === 'dark' ? 'Modo claro' : 'Negro OLED';
      return;
    }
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
    const hit = e.target.closest?.('.anf-grade, .anf-tier, .nx-pcard, .anf-go');
    if (!hit || hit.contains(e.relatedTarget)) return;
    if (rosterList?.classList.contains('has-pick')) return;
    boSfx('hover');
  };
  const onFirstGesture = () => unlockBoSfx();

  // Anfiteatro de la portada: profundidad al mover el cursor y residentes que "llegan" a su asiento
  const stage = container.querySelector('[data-anf-stage]');
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let parRaf = 0, pingTimer = 0;
  const onStageMove = (e) => {
    if (calm || parRaf) return;
    parRaf = requestAnimationFrame(() => {
      parRaf = 0;
      const b = stage.getBoundingClientRect();
      const dx = (e.clientX - b.left) / b.width - 0.5, dy = (e.clientY - b.top) / b.height - 0.5;
      stage.querySelectorAll('.anf-par').forEach((g) => {
        const d = Number(g.dataset.depth) || 0;
        g.style.transform = `translate(${(dx * d).toFixed(1)}px, ${(dy * d * 0.6).toFixed(1)}px)`;
      });
    });
  };
  const onStageLeave = () => stage.querySelectorAll('.anf-par').forEach((g) => { g.style.transform = ''; });
  const ping = () => {
    const seats = stage?.querySelectorAll('.anf-seat');
    if (seats?.length && !document.hidden && stage.offsetParent) {
      const s = seats[Math.floor(Math.random() * seats.length)];
      s.classList.remove('is-ping'); void s.getBoundingClientRect(); s.classList.add('is-ping');
    }
    pingTimer = window.setTimeout(ping, 900 + Math.random() * 900);
  };
  if (stage) {
    stage.addEventListener('pointermove', onStageMove);
    stage.addEventListener('pointerleave', onStageLeave);
    if (!calm) pingTimer = window.setTimeout(ping, 3200);
  }

  // Cuenta regresiva en vivo para R2 y R3 (11 de diciembre · 07:00 h)
  const updateCountdown = () => {
    const rem = EXAM_COUNTDOWN_TARGET - Date.now();
    const text = formatCountdown(rem);
    container.querySelectorAll('[data-exam-countdown]').forEach((el) => { el.textContent = text; });
    syncRosterLockUI();
  };
  updateCountdown();
  const countdownTimer = window.setInterval(updateCountdown, 1000);

  form?.addEventListener('submit', onSubmit);
  rosterSearch?.addEventListener('input', onSearch);
  container.addEventListener('click', onClick);
  container.addEventListener('mouseover', onHover);
  container.addEventListener('pointerdown', onFirstGesture, { once: true });
  reveal?.addEventListener('pointermove', onHoloMove);
  document.addEventListener('keydown', onKey);

  return () => {
    window.clearInterval(countdownTimer);
    window.clearTimeout(pingTimer);
    cancelAnimationFrame(parRaf);
    stage?.removeEventListener('pointermove', onStageMove);
    stage?.removeEventListener('pointerleave', onStageLeave);
    window.clearTimeout(revealTimer);
    scrambleStops.forEach((stop) => stop());
    container.removeEventListener('mouseover', onHover);
    container.removeEventListener('pointerdown', onFirstGesture);
    reveal?.removeEventListener('pointermove', onHoloMove);
    document.removeEventListener('keydown', onKey);
    window.clearTimeout(timerId);
    window.clearTimeout(sealTimer);
    form?.removeEventListener('submit', onSubmit);
    pinIn?.removeEventListener('input', onPinInput);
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
  gate.innerHTML = renderBootPortadaHTML();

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

