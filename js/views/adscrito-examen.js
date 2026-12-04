/* ==========================================================================
   Anfiteatro · Módulo de examen en tres pasos (panel de la Dra.)
   1 · Preparar       subir el examen, elegir grado y lanzarlo
   2 · Durante        cada residente con sus bloquecitos que se llenan al contestar
                      (sin mostrar si van bien o mal)
   3 · Resultados     generalidades de la evaluación, revisión de cada examen y
                      corrección de respuestas (se recalifica sola)
   ========================================================================== */
import { esc } from '../ui.js?v=20261209a';

const G_INK = { R1: '#3d5f86', R2: '#3f7a5c', R3: '#a8741a', R4: '#8e2440' };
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
  { id: 'durante', n: 2, title: 'Durante el examen', hint: 'Vea quién va contestando' },
  { id: 'resultados', n: 3, title: 'Resultados', hint: 'Calificaciones y revisión' },
];

export function stepperHTML(step, { live = 0, done = 0 } = {}) {
  const badge = { durante: live ? `<em class="is-live">${live} en examen</em>` : '', resultados: done ? `<em>${done} calificados</em>` : '' };
  return `<nav class="ex-steps" aria-label="Pasos del examen">
    ${STEPS.map((s) => `<button type="button" class="ex-step${s.id === step ? ' is-on' : ''}" data-ex-step="${s.id}" aria-current="${s.id === step ? 'step' : 'false'}">
      <i>${s.n}</i><span><b>${s.title}</b><small>${s.hint}</small></span>${badge[s.id] || ''}
    </button>`).join('<span class="ex-step-sep" aria-hidden="true"></span>')}
  </nav>`;
}

/* ---------------- 2 · Durante el examen ---------------- */
const ST_TXT = {
  idle: 'Sin entrar', nav: 'En espera', exam: 'Contestando', out: 'Salió de la pantalla', locked: 'Bloqueado', done: 'Terminó',
};

function blocksHTML(r, st) {
  const n = Math.max(1, Math.min(60, Number(r.qTotal) || 1));
  const filled = st === 'done' ? n : Math.min(n, Number(r.answered) || 0);
  const here = (st === 'exam' || st === 'out') ? Math.min(n - 1, Number(r.qIndex) || 0) : -1;
  return `<span class="ex-blocks" style="--n:${n}" aria-label="${filled} de ${n} contestadas">${Array.from({ length: n }, (_, i) => `<i class="${i < filled ? 'is-on' : ''}${i === here ? ' is-here' : ''}"></i>`).join('')}</span>`;
}

/**
 * @param rows   residentes (buildRows) de los grados con examen
 * @param ex     examen que se está viendo
 * @param o.stateOf  (r) => {st, exits}
 * @param o.lanes    [{g, topic, end, total, done, answering}]
 * @param o.msgOpen  mostrar el formulario de avisos
 * @param o.msgHTML  HTML del formulario de avisos
 */
export function duranteHTML(rows, ex, { stateOf, lanes = [], msgOpen = false, msgHTML = '' } = {}) {
  if (!lanes.length) {
    return `<section class="ex-empty">
      <h2>No hay ningún examen en curso</h2>
      <p>Cuando lance un examen en el paso 1, aquí verá a cada residente y sus bloquecitos llenándose conforme contesta.</p>
      <button type="button" class="nx-btn pri" data-ex-step="preparar">Ir a Preparar</button>
    </section>`;
  }
  const list = rows.map((r) => ({ r, s: stateOf(r) }));
  const count = (k) => list.filter((x) => x.s.st === k).length;
  const joined = list.filter((x) => x.s.st !== 'idle').length;
  const alerts = list.filter((x) => x.s.st === 'out' || x.s.st === 'locked');
  const laneCards = lanes.map((l) => `<div class="ex-lane" style="--g:${G_INK[l.g]}">
      <b>${l.g}</b><span>${esc(clip(l.topic, 60))}</span>
      <strong data-bo-clock="${l.end}">--:--</strong><small>restantes</small>
      <button type="button" class="nx-btn" data-bo-lane-stop="${l.g}">Terminar ${l.g}</button>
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
    <p class="ex-legend"><span><i class="is-on"></i>Pregunta contestada</span><span><i></i>Falta</span><span><i class="is-here"></i>Pregunta en la que va</span><span class="ex-legend-note">No se muestra si va bien o mal: eso lo ve al final, en Resultados.</span></p>
    <ul class="ex-roster">
      ${sorted.map(({ r, s }, i) => `<li class="ex-row s-${s.st}" style="--g:${G_INK[r.grade]};--i:${i}">
        <span class="ex-ini">${esc(r.ini)}</span>
        <span class="ex-name"><b>${esc(r.name)}</b><small>${r.grade}${s.exits ? ` · ${s.exits} ${s.exits === 1 ? 'salida' : 'salidas'} de pantalla` : ''}</small></span>
        ${blocksHTML(r, s.st)}
        <span class="ex-state">${s.st === 'exam' || s.st === 'out' ? `${ST_TXT[s.st]} · ${Math.min(r.qTotal, (r.qIndex || 0) + 1)} de ${r.qTotal}` : s.st === 'done' ? `Terminó · ${r.answered || r.qTotal} de ${r.qTotal}` : ST_TXT[s.st]}</span>
        <span class="ex-acts">
          ${r.locked ? `<button type="button" class="nx-btn pri" data-bo-unlock="${esc(r.id)}">Desbloquear</button>` : ''}
          ${(s.st === 'exam' || s.st === 'out' || s.st === 'locked') ? `<button type="button" class="nx-btn" data-ex-finish="${esc(r.id)}">Entregar ya</button>` : ''}
        </span>
      </li>`).join('')}
    </ul>
  </section>`;
}

/* ---------------- 3 · Resultados ---------------- */
function histSVG(scores) {
  const bins = Array(10).fill(0);
  scores.forEach((p) => { bins[Math.min(9, Math.floor((Number(p) || 0) / 10))]++; });
  const max = Math.max(1, ...bins);
  const W = 520; const H = 190; const P = 26; const bw = (W - P * 2) / 10;
  return `<svg class="ex-hist" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cuántos residentes sacaron cada calificación">
    <line x1="${P}" x2="${W - P}" y1="${H - P}" y2="${H - P}" class="ex-axis"/>
    ${bins.map((n, i) => {
      const h = (n / max) * (H - P * 2);
      const x = P + i * bw + 4;
      const c = i >= 8 ? '#3f7a5c' : i >= 6 ? '#a8741a' : '#8e2440';
      return `<g style="--i:${i}"><rect class="ex-hbar" x="${x}" y="${H - P - h}" width="${bw - 8}" height="${h}" rx="3" fill="${c}"/>${n ? `<text x="${x + (bw - 8) / 2}" y="${H - P - h - 6}" text-anchor="middle">${n}</text>` : ''}<text class="is-x" x="${x + (bw - 8) / 2}" y="${H - 8}" text-anchor="middle">${i === 9 ? '9–10' : `${i}`}</text></g>`;
    }).join('')}
  </svg>`;
}

/**
 * Modelo de resultados de los residentes con examen (rows ya filtradas).
 * results: respuesta de la acción 'results' ({content, contents, picks, times, edits})
 */
export function buildResults(rows, results, gradeOf) {
  const picks = results?.picks || {};
  const times = results?.times || {};
  const people = rows.filter((r) => r.state === 'entregado' || r.answered > 0 || picks[r.id]).map((r) => {
    const t = Array.isArray(times[r.id]) ? times[r.id] : null;
    return { r, done: r.state === 'entregado', pct: r.scorePct, correct: r.correct, total: r.total, secs: t ? sum(t) : null, times: t, picks: picks[r.id] || null };
  });
  const done = people.filter((p) => p.done && p.pct != null).sort((a, b) => b.pct - a.pct || (a.secs ?? 1e9) - (b.secs ?? 1e9));
  // Detalle por pregunta: solo con examen cargado (todos con las mismas preguntas)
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

export function resultadosHTML(rows, ex, results, { gradeOf, reviewId = null, reviewHTMLFor = () => '', saved = true } = {}) {
  const m = buildResults(rows, results, gradeOf);
  if (!m.people.length) {
    return `<section class="ex-empty">
      <h2>Todavía no hay resultados</h2>
      <p>Aparecen aquí en cuanto los residentes entregan su examen.</p>
    </section>`;
  }
  const best = m.done[0];
  const hard = m.perQ.filter((q) => q.pct != null).sort((a, b) => a.pct - b.pct).slice(0, 3);
  const kpi = (v, l, sub = '', cls = '') => `<div class="ex-kpi ${cls}"><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  return `<section class="ex-res">
    <header class="ex-res-head">
      <div><p class="ex-kick">Generalidades de la evaluación</p><h2>${esc(ex.topicLabel || 'Examen')}</h2>
        <p class="ex-sub">${ex.active ? 'El examen sigue abierto: los números se actualizan solos.' : 'Examen terminado.'} ${saved ? 'Todo se guarda solo en el Expediente de cada residente.' : ''}</p></div>
    </header>
    <div class="ex-kpis">
      ${kpi(m.avg == null ? '—' : `${(m.avg / 10).toFixed(1)}`, 'Promedio del grupo', m.avg == null ? '' : `${Math.round(m.avg)}% de aciertos`, tone(m.avg))}
      ${kpi(`${m.done.length}<small>/${rows.length}</small>`, 'Entregaron', m.pending ? `${m.pending} sin entregar` : 'todos entregaron')}
      ${kpi(fmtDur(m.avgSecs), 'Tiempo promedio', 'en todo el examen')}
      ${kpi(best ? `${(best.pct / 10).toFixed(1)}` : '—', 'Mejor calificación', best ? esc(best.r.short || best.r.name) : '')}
    </div>
    <div class="ex-res-grid">
      <section class="ex-card">
        <h3>¿Cómo les fue? <small>número de residentes por calificación</small></h3>
        ${histSVG(m.done.map((p) => p.pct))}
      </section>
      <section class="ex-card">
        <h3>Preguntas más difíciles</h3>
        ${hard.length ? `<ol class="ex-hard">${hard.map((q) => `<li><b class="${tone(q.pct)}">${q.pct}%</b><span>P${q.i + 1}. ${esc(clip(q.q.stem, 120))}</span></li>`).join('')}</ol>`
          : '<p class="ex-note">El detalle por pregunta existe cuando el examen se sube en Word (todos contestan las mismas preguntas).</p>'}
      </section>
    </div>

    <section class="ex-card">
      <h3>Calificaciones <small>toque «Revisar» para ver qué contestó y corregir</small></h3>
      <ol class="ex-rank">
        ${m.people.slice().sort((a, b) => (b.done - a.done) || ((b.pct ?? -1) - (a.pct ?? -1))).map((p, i) => `<li class="${reviewId === p.r.id ? 'is-open' : ''}" style="--g:${G_INK[p.r.grade]}">
          <div class="ex-rank-row">
            <span class="ex-pos">${p.done ? i + 1 : '—'}</span>
            <span class="ex-ini">${esc(p.r.ini)}</span>
            <span class="ex-name"><b>${esc(p.r.name)}</b><small>${p.r.grade}${p.done ? '' : ' · no ha entregado'}</small></span>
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
      <h3>Pregunta por pregunta <small>% que acertó · tiempo promedio · qué inciso eligieron</small></h3>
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
    return `<p class="ex-note">Con el banco CALOT cada residente tuvo preguntas distintas, así que no se puede revisar inciso por inciso. ${t.length ? 'Tiempo por pregunta:' : ''}</p>
      ${t.length ? `<ol class="ex-times">${t.map((s, i) => `<li><span>P${i + 1}</span><b>${fmtDur(s)}</b></li>`).join('')}</ol>` : ''}`;
  }
  const picks = p.picks || [];
  return `<p class="ex-note">Si una respuesta debe contar distinto (por ejemplo, una pregunta mal redactada), cambie el inciso: la calificación se recalcula sola y queda marcada como «corregida por usted».</p>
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
