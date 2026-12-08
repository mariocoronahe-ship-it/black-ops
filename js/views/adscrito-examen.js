/* ==========================================================================
   Anfiteatro · Módulo de examen en tres pasos (panel de la Dra.)
   1 · Preparar       subir el examen, elegir grado y lanzarlo
   2 · Durante        múltiples vistas en vivo + bloquecitos de avance
   3 · Resultados     gráficos claros (Semáforo grupal, Comparativa por residente
                      con línea de promedio, Radiografía de preguntas difíciles),
                      tabla de calificaciones y revisión / recalificación
   ========================================================================== */
import { esc } from '../ui.js?v=20261208e';

export const G_INK = { R1: 'var(--g-r1, #3d5f86)', R2: 'var(--g-r2, #3f7a5c)', R3: 'var(--g-r3, #a8741a)', R4: 'var(--g-r4, #8e2440)' };
const LETTERS = 'ABCDEFGH';
const clip = (s, n = 140) => { const x = String(s || '').replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n - 1)}…` : x; };
const sum = (a) => a.reduce((s, x) => s + (Number(x) || 0), 0);
const mean = (a) => { const v = a.filter((x) => Number.isFinite(x)); return v.length ? sum(v) / v.length : null; };
export const fmtDur = (s) => {
  if (s == null || !Number.isFinite(s)) return '—';
  s = Math.round(s);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
const tone = (p) => (p == null ? '' : p >= 80 ? 'is-good' : p >= 60 ? 'is-mid' : 'is-low');

/* ---------------- Pasos ---------------- */
export const STEPS = [
  { id: 'preparar', n: 1, title: 'Preparar', hint: 'Suba el examen y láncelo' },
  { id: 'durante', n: 2, title: 'Durante el examen', hint: 'Cambie entre vistas en vivo' },
  { id: 'resultados', n: 3, title: 'Resultados', hint: 'Gráficas claras y revisión' },
];

export function stepperHTML(step, { live = 0, done = 0 } = {}) {
  const badge = { durante: live ? `<em class="is-live">${live} en examen</em>` : '', resultados: done ? `<em>${done} calificados</em>` : '' };
  return `<nav class="ex-steps" aria-label="Pasos del examen">
    ${STEPS.map((s) => `<button type="button" class="ex-step${s.id === step ? ' is-on' : ''}" data-ex-step="${s.id}" aria-current="${s.id === step ? 'step' : 'false'}">
      <i>${s.n}</i><span><b>${s.title}</b><small>${s.hint}</small></span>${badge[s.id] || ''}
    </button>`).join('<span class="ex-step-sep" aria-hidden="true"></span>')}
  </nav>`;
}

/* ---------------- 2 · Durante el examen (Vista Bloques) ---------------- */

function blocksHTML(r, st) {
  const n = Math.max(1, Math.min(60, Number(r.qTotal) || 1));
  const filled = st === 'done' ? n : Math.min(n, Number(r.answered) || 0);
  const here = (st === 'exam' || st === 'out') ? Math.min(n - 1, Number(r.qIndex) || 0) : -1;
  return `<span class="ex-blocks" style="--n:${n}" aria-label="${filled} de ${n} contestadas">${Array.from({ length: n }, (_, i) => `<i class="${i < filled ? 'is-on' : ''}${i === here ? ' is-here' : ''}"></i>`).join('')}</span>`;
}

export const LV_ICON = {
  exam: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.4"/></svg>',
  out: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8s2.3-4.2 6-4.2S14 8 14 8s-2.3 4.2-6 4.2S2 8 2 8z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 13 13 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  locked: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.2" y="7" width="9.6" height="7" rx="2" fill="currentColor"/><path d="M5.3 7V5.2a2.7 2.7 0 0 1 5.4 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  done: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.4 3 3 6-6.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  nav: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 5v3.3l2.1 1.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  idle: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.4 2.2"/></svg>',
};
export const LV_STATE = { idle: 'Sin entrar', nav: 'En sala de espera', exam: 'Contestando', out: 'Fuera de la pantalla', locked: 'Bloqueado', done: 'Entregó' };

// Fila de un residente durante el examen: aro de avance, nombre grande y estado con color
function liveRowHTML(r, s, i) {
  const n = Math.max(1, Number(r.qTotal) || 1);
  const ans = s.st === 'done' ? n : Math.min(n, Number(r.answered) || 0);
  const pct = Math.round((ans / n) * 100);
  const q = Math.min(n, (r.qIndex || 0) + 1);
  const live = s.st === 'exam' || s.st === 'out' || s.st === 'locked';
  const score = s.st === 'done' && r.scorePct != null ? (r.scorePct / 10).toFixed(1) : null;
  const scoreTone = r.scorePct == null ? '' : r.scorePct >= 80 ? 'is-good' : r.scorePct >= 60 ? 'is-mid' : 'is-low';
  const sub = live ? `Pregunta ${q} de ${n}` : s.st === 'done' ? `${r.correct ?? '—'} de ${r.total || n} aciertos` : s.st === 'nav' ? 'Esperando que empiece' : 'Todavía no entra';
  return `<li class="ex-row lv-row s-${s.st}" data-rid="${esc(r.id)}" style="--g:${G_INK[r.grade]};--i:${i};--p:${pct}">
    <button type="button" class="lv-ava" data-bo-mirror="${esc(r.id)}" title="Ver pantalla en vivo de ${esc(r.name)}" aria-label="Ver pantalla de ${esc(r.name)}">
      <span>${esc(r.ini)}</span>${s.st === 'locked' || s.st === 'done' || s.st === 'out' ? `<i class="lv-ava-badge">${LV_ICON[s.st]}</i>` : ''}
    </button>
    <span class="lv-id">
      <b class="lv-name">${esc(r.name)}</b>
      <span class="lv-meta"><em class="lv-grade">${r.grade}</em><span>${sub}</span>${s.exits ? `<em class="lv-exits">${s.exits} ${s.exits === 1 ? 'salida' : 'salidas'}</em>` : ''}</span>
    </span>
    <span class="lv-prog">
      ${blocksHTML(r, s.st)}
      <small>${s.st === 'idle' ? '' : `${ans} de ${n} contestadas`}</small>
    </span>
    ${score ? `<span class="lv-score ${scoreTone}" title="Calificación"><b>${score}</b><small>de 10</small></span>` : `<span class="lv-pill is-${s.st}">${LV_ICON[s.st]}<span>${LV_STATE[s.st]}</span></span>`}
    <span class="ex-acts lv-acts">
      ${s.st !== 'idle' ? `<button type="button" class="nx-btn" data-bo-mirror="${esc(r.id)}">Pantalla</button>` : ''}
      ${r.locked ? `<button type="button" class="nx-btn pri lv-unlock" data-bo-unlock="${esc(r.id)}">Desbloquear</button>` : ''}
      ${live ? `<button type="button" class="nx-btn" data-ex-finish="${esc(r.id)}">Entregar ya</button>` : ''}
    </span>
  </li>`;
}

export function duranteHTML(rows, ex, { stateOf, lanes = [], msgOpen = false, msgHTML = '' } = {}) {
  if (!lanes.length) {
    return `<section class="ex-empty">
      <h2>No hay ningún examen activo en este momento</h2>
      <p>Puede explorar arriba las otras vistas en vivo (Panorámica, Red, Tarjetas o Vigilancia) para ver quién está en sala de espera, o ir al paso 1 para lanzar un examen.</p>
      <button type="button" class="nx-btn pri" data-ex-step="preparar">Ir a 1 · Preparar examen</button>
    </section>`;
  }
  const list = rows.map((r) => ({ r, s: stateOf(r) }));
  const count = (k) => list.filter((x) => x.s.st === k).length;
  const joined = list.filter((x) => x.s.st !== 'idle').length;
  const alerts = list.filter((x) => x.s.st === 'out' || x.s.st === 'locked');
  const laneCards = lanes.map((l) => `<div class="ex-lane" style="--g:${G_INK[l.g]}">
      <b>${l.g}</b><span>${esc(clip(l.topic, 60))}</span>
      <strong data-bo-clock="${l.end}">${(() => { const t = Math.max(0, Math.round((l.end - Date.now()) / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; })()}</strong><small>restantes</small>
      <span class="ex-gate ${l.closed ? 'is-closed' : ''}">${l.closed ? `Acceso cerrado · <b>${l.done}</b> de ${l.inside} entregaron` : `Acceso abierto · <b>${l.inside}</b> adentro`}</span>
      <span class="ex-lane-acts">
        ${l.closed ? `<button type="button" class="nx-btn" data-ex-gate="${l.g}" data-open="1">Abrir acceso</button>` : `<button type="button" class="nx-btn" data-ex-gate="${l.g}">Cerrar acceso</button>`}
        ${l.pending ? `<button type="button" class="nx-btn pri" data-ex-finish-all="${l.g}" data-pending="${l.pending}">Terminar y calificar a todos</button>`
          : l.done ? `<button type="button" class="nx-btn pri" data-ex-step="resultados">Ver resultados</button><button type="button" class="nx-btn" data-bo-lane-stop="${l.g}">Cerrar sesión ${l.g}</button>`
          : `<button type="button" class="nx-btn" data-bo-lane-stop="${l.g}">Terminar ${l.g}</button>`}
      </span>
    </div>`).join('');
  const order = { locked: 0, out: 1, exam: 2, nav: 3, done: 4, idle: 5 };
  const sorted = list.slice().sort((a, b) => (a.r.grade.localeCompare(b.r.grade)) || (order[a.s.st] - order[b.s.st]) || a.r.name.localeCompare(b.r.name));
  return `<section class="ex-live">
    <div class="ex-live-head">
      <div class="ex-lanes">${laneCards}</div>
      <div class="ex-counts">
        <span><b>${joined}</b> de ${list.length} entraron</span>
        <span><b>${count('exam') + count('out')}</b> contestando</span>
        <span><b>${count('done')}</b> terminaron</span>
        <span class="${alerts.length ? 'is-hot' : ''}"><b>${alerts.length}</b> con alerta</span>
      </div>
      <div class="ex-live-actions">
        <button type="button" class="nx-btn" data-ex-msg aria-expanded="${msgOpen}">${msgOpen ? 'Ocultar avisos' : 'Mandar un aviso'}</button>
      </div>
    </div>
    ${msgOpen ? `<div class="ex-msg">${msgHTML}</div>` : ''}
    <p class="ex-legend"><span><i class="is-on"></i>Pregunta contestada</span><span><i></i>Falta</span><span><i class="is-here"></i>Pregunta actual</span><span class="ex-legend-note">Toque las iniciales de un residente para espiar su pantalla en vivo.</span></p>
    <ul class="ex-roster lv">
      ${sorted.map(({ r, s }, i) => liveRowHTML(r, s, i)).join('')}
    </ul>
  </section>`;
}

/* ---------------- 3 · Resultados: Gráficos Claros y Autoexplicativos ---------------- */

/** Gráfico 1: Dona con promedio central + semáforo explicativo por niveles */
function donutSummaryHTML(doneList, pendingCount, avgPct) {
  const total = doneList.length;
  const high = doneList.filter((p) => p.pct >= 80).length;
  const mid = doneList.filter((p) => p.pct >= 60 && p.pct < 80).length;
  const low = doneList.filter((p) => p.pct < 60).length;
  const pctOf = (n) => (total ? Math.round((n / total) * 100) : 0);

  const pHigh = total ? (high / total) * 100 : 0;
  const pMid = total ? (mid / total) * 100 : 0;
  const pLow = total ? (low / total) * 100 : 0;

  const avgGrade = avgPct == null ? '—' : (avgPct / 10).toFixed(1);

  const bandRow = (cls, dotLabel, rangeTxt, count, pctVal) => `
    <div class="ex-band-row ${cls}">
      <div class="ex-band-top">
        <span class="ex-band-name"><i></i><b>${dotLabel}</b> <small>(${rangeTxt})</small></span>
        <span class="ex-band-val"><b>${count}</b> ${count === 1 ? 'residente' : 'residentes'} ${total ? `<em>· ${pctVal}%</em>` : ''}</span>
      </div>
      <div class="ex-band-track"><span style="width:${pctVal}%"></span></div>
    </div>`;

  return `
    <div class="ex-donut-wrap">
      <div class="ex-donut-fig">
        <svg viewBox="0 0 120 120" class="ex-donut-svg" role="img" aria-label="Promedio general ${avgGrade} sobre 10">
          <circle cx="60" cy="60" r="46" class="ex-donut-bg" pathLength="100"/>
          ${pHigh > 0 ? `<circle cx="60" cy="60" r="46" class="ex-donut-seg is-good" pathLength="100" stroke-dasharray="${pHigh.toFixed(2)} 100" stroke-dashoffset="0"/>` : ''}
          ${pMid > 0 ? `<circle cx="60" cy="60" r="46" class="ex-donut-seg is-mid" pathLength="100" stroke-dasharray="${pMid.toFixed(2)} 100" stroke-dashoffset="${(-pHigh).toFixed(2)}"/>` : ''}
          ${pLow > 0 ? `<circle cx="60" cy="60" r="46" class="ex-donut-seg is-low" pathLength="100" stroke-dasharray="${pLow.toFixed(2)} 100" stroke-dashoffset="${(-(pHigh + pMid)).toFixed(2)}"/>` : ''}
        </svg>
        <div class="ex-donut-center">
          <b>${avgGrade}</b>
          <small>de 10 · promedio</small>
        </div>
      </div>

      <div class="ex-bands">
        ${bandRow('is-good', 'Sobresaliente', '8.0 a 10.0', high, pctOf(high))}
        ${bandRow('is-mid', 'Aprobado / Regular', '6.0 a 7.9', mid, pctOf(mid))}
        ${bandRow('is-low', 'Por reforzar', 'menor a 6.0', low, pctOf(low))}
        ${pendingCount ? `<p class="ex-band-pending">Faltan <b>${pendingCount}</b> ${pendingCount === 1 ? 'residente' : 'residentes'} por entregar su examen.</p>` : ''}
      </div>
    </div>
  `;
}

/** Gráfico 2: Barras horizontales comparativas por residente (escala clara 0 a 10 + línea de promedio) */
function residentBarsHTML(doneList, avgPct) {
  if (!doneList.length) {
    return `<p class="ex-note">En cuanto entregue el primer residente aparecerá aquí su barra de calificación comparada con el promedio del grupo.</p>`;
  }
  const avgVal = avgPct != null ? Math.max(0, Math.min(100, avgPct)) : null;
  return `
    <div class="ex-rbars-wrap">
      <div class="ex-rbars-scale" aria-hidden="true">
        <span class="ex-rbars-lbl-pad">Residente</span>
        <div class="ex-rbars-ticks">
          <span style="left:0%">0</span>
          <span style="left:60%" class="is-pass">6.0 mín.</span>
          <span style="left:80%">8.0</span>
          <span style="left:100%">10</span>
        </div>
        <span class="ex-rbars-val-pad">Calif.</span>
      </div>
      <ol class="ex-rbars">
        ${doneList.map((p, idx) => {
          const pct = Math.max(0, Math.min(100, Number(p.pct) || 0));
          const grade10 = (pct / 10).toFixed(1);
          const tCls = tone(pct);
          return `<li class="ex-rbar-row ${tCls}" style="--i:${idx}">
            <span class="ex-rbar-who">
              <em>${idx + 1}.º</em>
              <b>${esc(p.r.short || p.r.name)}</b>
              <small>${esc(p.r.grade)}</small>
            </span>
            <div class="ex-rbar-track" title="${esc(p.r.name)}: ${grade10} (${p.correct}/${p.total} aciertos)">
              <i class="ex-rbar-guide" style="left:60%" aria-hidden="true"></i>
              ${avgVal != null ? `<i class="ex-rbar-avg" style="left:${avgVal}%" title="Promedio grupal: ${(avgVal / 10).toFixed(1)}"></i>` : ''}
              <span class="ex-rbar-fill" style="width:${Math.max(2, pct)}%"></span>
            </div>
            <span class="ex-rbar-num ${tCls}">
              <b>${grade10}</b>
              <small>${p.correct}/${p.total}</small>
            </span>
          </li>`;
        }).join('')}
      </ol>
      ${avgVal != null ? `<p class="ex-rbars-legend">
        <span><i class="is-pass"></i>Mínimo aprobatorio (6.0)</span>
        <span><i class="is-avg"></i>Promedio del grupo (${(avgVal / 10).toFixed(1)})</span>
      </p>` : ''}
    </div>
  `;
}

/** Gráfico 3: Radiografía de reactivos (más difíciles primero) o temas con errores */
function questionDifficultyHTML(perQ, rows) {
  const validQ = perQ.filter((q) => q.pct != null && q.n > 0);
  if (validQ.length) {
    const sortedHard = validQ.slice().sort((a, b) => a.pct - b.pct).slice(0, 8);
    return `
      <p class="ex-card-lead">Ordenadas de mayor a menor porcentaje de error para identificar qué repasar en sesión:</p>
      <ol class="ex-qbars">
        ${sortedHard.map((q) => {
          const okPct = q.pct;
          const errPct = 100 - okPct;
          // Buscar el distractor equivocado más votado
          let topWrongIdx = -1;
          let topWrongN = 0;
          q.dist.forEach((cnt, k) => {
            if (k !== q.q.answer && cnt > topWrongN) { topWrongN = cnt; topWrongIdx = k; }
          });
          return `<li class="ex-qbar-item ${tone(okPct)}">
            <div class="ex-qbar-head">
              <span class="ex-qbar-badge">Pregunta ${q.i + 1}</span>
              <span class="ex-qbar-stem">${esc(clip(q.q.stem, 135))}</span>
              <span class="ex-qbar-stat ${tone(okPct)}"><b>${okPct}%</b> acertó <small>(${q.ok}/${q.n})</small></span>
            </div>
            <div class="ex-qbar-dual" aria-label="${okPct}% aciertos, ${errPct}% errores">
              <span class="is-ok" style="width:${okPct}%"></span>
              <span class="is-err" style="width:${errPct}%"></span>
            </div>
            <div class="ex-qbar-meta">
              <span class="is-ans">✓ Correcta: <b>${LETTERS[q.q.answer]})</b> ${esc(clip(q.q.options[q.q.answer], 65))}</span>
              ${topWrongIdx >= 0 ? `<span class="is-trap">✗ Error más común (${topWrongN}): <b>${LETTERS[topWrongIdx]})</b> ${esc(clip(q.q.options[topWrongIdx], 55))}</span>` : ''}
            </div>
          </li>`;
        }).join('')}
      </ol>
    `;
  }

  // Respaldo cuando se usó el banco aleatorio (preguntas distintas por residente): mostrar temas fallados
  const topicCounts = new Map();
  rows.forEach((r) => (r.missTopics || []).forEach((t) => topicCounts.set(t, (topicCounts.get(t) || 0) + 1)));
  const topTopics = [...topicCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (topTopics.length) {
    const maxC = Math.max(1, ...topTopics.map((x) => x[1]));
    return `
      <p class="ex-card-lead">Temas con más errores registrados en este examen:</p>
      <ol class="ex-qbars">
        ${topTopics.map(([tName, cnt]) => `
          <li class="ex-qbar-item is-low">
            <div class="ex-qbar-head">
              <span class="ex-qbar-stem"><b>${esc(tName)}</b></span>
              <span class="ex-qbar-stat is-low"><b>${cnt}</b> ${cnt === 1 ? 'residente falló' : 'residentes fallaron'}</span>
            </div>
            <div class="ex-qbar-dual"><span class="is-err" style="width:${Math.round((cnt / maxC) * 100)}%"></span></div>
          </li>
        `).join('')}
      </ol>
    `;
  }

  return `<p class="ex-note">El análisis detallado por reactivo se muestra automáticamente cuando los residentes entregan su evaluación.</p>`;
}

export function buildResults(rows, results, gradeOf) {
  const picks = results?.picks || {};
  const times = results?.times || {};
  const people = rows.filter((r) => r.state === 'entregado' || r.answered > 0 || picks[r.id]).map((r) => {
    const t = Array.isArray(times[r.id]) ? times[r.id] : null;
    return { r, done: r.state === 'entregado', pct: r.scorePct, correct: r.correct, total: r.total, secs: t ? sum(t) : null, times: t, picks: picks[r.id] || null };
  });
  const done = people.filter((p) => p.done && p.pct != null).sort((a, b) => b.pct - a.pct || (a.secs ?? 1e9) - (b.secs ?? 1e9));
  const g0 = rows[0] ? gradeOf(rows[0].id) : null;
  const content = (g0 && results?.contents?.[g0]) || results?.content || null;
  let perQ = [];
  if (content?.questions) {
    const withPicks = people.filter((p) => Array.isArray(p.picks) && (results?.contents?.[gradeOf(p.r.id)]?.uploadedAt ?? content.uploadedAt) === content.uploadedAt);
    perQ = content.questions.map((q, i) => {
      const ans = withPicks.map((p) => p.picks[i]).filter((v) => v != null);
      const dist = q.options.map((_, k) => ans.filter((v) => v === k).length);
      const ok = dist[q.answer] || 0;
      const tt = withPicks.map((p) => Number(p.times?.[i])).filter((v) => v > 0);
      return { i, q, n: ans.length, ok, pct: ans.length ? Math.round((ok / ans.length) * 100) : null, dist, avgT: mean(tt) };
    });
  }
  return {
    people, done, content, perQ,
    avg: mean(done.map((p) => p.pct)),
    avgSecs: mean(done.map((p) => p.secs).filter((x) => x != null)),
    pending: people.filter((p) => !p.done).length,
  };
}

export function resultadosHTML(rows, ex, results, { gradeOf, reviewId = null, reviewHTMLFor = () => '', saved = true, title = null } = {}) {
  const m = buildResults(rows, results, gradeOf);
  if (!m.people.length) {
    return `<section class="ex-empty">
      <h2>Todavía no hay resultados entregados</h2>
      <p>En cuanto los residentes terminen su examen, aquí verá el semáforo del grupo, la comparativa de calificaciones por residente y las preguntas con más errores.</p>
    </section>`;
  }
  const best = m.done[0];
  const approvedCount = m.done.filter((p) => p.pct >= 60).length;
  const approvalRate = m.done.length ? Math.round((approvedCount / m.done.length) * 100) : null;
  const kpi = (v, l, sub = '', cls = '') => `<div class="ex-kpi ${cls}"><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;

  return `<section class="ex-res">
    <header class="ex-res-head">
      <div>
        <p class="ex-kick">Resultados y análisis visual</p>
        <h2>${esc(title || ex.topicLabel || 'Evaluación')}</h2>
        <p class="ex-sub">${ex.active ? 'Examen en curso: las gráficas se actualizan en tiempo real conforme entregan.' : 'Evaluación finalizada.'} ${saved ? 'Las calificaciones quedan registradas automáticamente en el Expediente de cada residente.' : ''}</p>
      </div>
    </header>

    <div class="ex-kpis">
      ${kpi(m.avg == null ? '—' : `${(m.avg / 10).toFixed(1)}`, 'Promedio grupal (0–10)', m.avg == null ? '' : `${Math.round(m.avg)}% de aciertos`, tone(m.avg))}
      ${kpi(approvalRate == null ? '—' : `${approvalRate}%`, 'Índice de aprobación', m.done.length ? `${approvedCount} de ${m.done.length} aprobaron (≥ 6.0)` : '', approvalRate != null && approvalRate >= 80 ? 'is-good' : approvalRate != null && approvalRate >= 60 ? 'is-mid' : 'is-low')}
      ${kpi(`${m.done.length}<small>/${rows.length}</small>`, 'Exámenes entregados', m.pending ? `${m.pending} aún contestando` : 'grupo completo')}
      ${kpi(best ? `${(best.pct / 10).toFixed(1)}` : '—', 'Calificación más alta', best ? `${esc(best.r.short || best.r.name)} (${best.correct}/${best.total})` : '', 'is-good')}
    </div>

    <div class="ex-res-grid">
      <section class="ex-card">
        <h3>1 · Panorama del grupo <small>promedio y distribución por nivel</small></h3>
        ${donutSummaryHTML(m.done, m.pending, m.avg)}
      </section>

      <section class="ex-card">
        <h3>2 · Calificación por residente <small>escala 0 a 10 vs promedio grupal</small></h3>
        ${residentBarsHTML(m.done, m.avg)}
      </section>
    </div>

    <section class="ex-card">
      <h3>3 · Preguntas donde más se equivocaron <small>prioridad de retroalimentación</small></h3>
      ${questionDifficultyHTML(m.perQ, rows)}
    </section>

    <section class="ex-card">
      <h3>Listado completo y revisión individual <small>toque «Revisar» para ver respuestas o recalificar</small></h3>
      <ol class="ex-rank">
        ${m.people.slice().sort((a, b) => (b.done - a.done) || ((b.pct ?? -1) - (a.pct ?? -1))).map((p, i) => `<li class="${reviewId === p.r.id ? 'is-open' : ''}" style="--g:${G_INK[p.r.grade]}">
          <div class="ex-rank-row">
            <span class="ex-pos">${p.done ? i + 1 : '—'}</span>
            <span class="ex-ini">${esc(p.r.ini)}</span>
            <span class="ex-name"><b>${esc(p.r.name)}</b><small>${p.r.grade}${p.done ? '' : ' · contestando aún'}</small></span>
            <span class="ex-score ${tone(p.pct)}">${p.pct == null ? '—' : (p.pct / 10).toFixed(1)}<small>${p.pct == null ? '' : `${p.correct}/${p.total} aciertos`}</small></span>
            <span class="ex-time">${fmtDur(p.secs)}</span>
            <span class="ex-acts">
              <button type="button" class="nx-btn${reviewId === p.r.id ? ' pri' : ''}" data-ex-review="${esc(p.r.id)}">${reviewId === p.r.id ? 'Cerrar' : 'Revisar'}</button>
              <button type="button" class="nx-btn" data-ex-ficha="${esc(p.r.id)}">Expediente</button>
            </span>
          </div>
          ${reviewId === p.r.id ? `<div class="ex-review">${reviewHTMLFor(p)}</div>` : ''}
        </li>`).join('')}
      </ol>
    </section>

    ${m.perQ.length ? `<section class="ex-card">
      <h3>Desglose de todas las preguntas <small>% de acierto · tiempo promedio · votos por inciso</small></h3>
      <ol class="ex-perq">${m.perQ.map((q) => `<li>
        <span class="ex-pq-n">P${q.i + 1}</span>
        <span class="ex-pq-stem">${esc(clip(q.q.stem, 150))}</span>
        <span class="ex-pq-pct ${tone(q.pct)}"><b>${q.pct == null ? '—' : `${q.pct}%`}</b><i style="--w:${q.pct || 0}%"></i></span>
        <span class="ex-pq-t">${fmtDur(q.avgT)}</span>
        <span class="ex-pq-dist">${q.dist.map((n, k) => `<em class="${k === q.q.answer ? 'is-ok' : ''}" title="${esc(clip(q.q.options[k], 90))}">${LETTERS[k]} <b>${n}</b></em>`).join('')}</span>
      </li>`).join('')}</ol>
    </section>` : ''}
  </section>`;
}

/* Revisión de un examen: qué contestó en cada pregunta, cuánto tardó y corrección */
export function reviewHTML(p, results, gradeOf) {
  const content = results?.contents?.[gradeOf(p.r.id)] || results?.content || null;
  const edits = results?.edits?.[p.r.id] || {};
  const t = p.times || [];
  if (!content?.questions) {
    return `<p class="ex-note">Con el banco aleatorio cada residente contestó preguntas distintas. ${t.length ? 'Tiempo empleado por pregunta:' : ''}</p>
      ${t.length ? `<ol class="ex-times">${t.map((s, i) => `<li><span>P${i + 1}</span><b>${fmtDur(s)}</b></li>`).join('')}</ol>` : ''}`;
  }
  const picks = p.picks || [];
  return `<p class="ex-note">Si una pregunta debe calificarse distinto, cambie el inciso: la calificación se recalcula al instante y queda marcada como «corregida por usted».</p>
    <ol class="ex-rv">${content.questions.map((q, i) => {
      const v = picks[i];
      const ok = v != null && v === q.answer;
      const ed = edits[i];
      return `<li class="${v == null ? 'is-none' : ok ? 'is-ok' : 'is-bad'}">
        <span class="ex-rv-n">P${i + 1}</span>
        <div class="ex-rv-q"><p>${esc(clip(q.stem, 220))}</p>
          <small>${v == null ? 'No contestó' : `Contestó ${LETTERS[v]}) ${esc(clip(q.options[v], 90))}`}${ok ? '' : ` · Correcta: ${LETTERS[q.answer]}) ${esc(clip(q.options[q.answer], 90))}`}</small>
          ${ed ? `<small class="ex-rv-ed">Corregida por usted (antes: ${ed.from == null ? 'sin contestar' : LETTERS[ed.from]})</small>` : ''}
        </div>
        <span class="ex-rv-mark">${v == null ? '—' : ok ? 'Bien' : 'Mal'}</span>
        <span class="ex-rv-t">${fmtDur(Number(t[i]) || null)}</span>
        <label class="ex-rv-pick"><span>Respuesta</span><select class="nx-input" aria-label="Respuesta de la pregunta ${i + 1}" data-rv-pick data-id="${esc(p.r.id)}" data-q="${i}">
          <option value="" ${v == null ? 'selected' : ''}>Sin contestar</option>
          ${q.options.map((o, k) => `<option value="${k}" ${v === k ? 'selected' : ''}>${LETTERS[k]}${k === q.answer ? ' ✓' : ''}</option>`).join('')}
        </select></label>
      </li>`;
    }).join('')}</ol>`;
}
