/* ==========================================================================
   Anfiteatro · Ficha del residente y Registro global (Expediente)
   - Ficha: datos que la Dra. edita (nombre, guardia, tema, cuándo expone),
     hojas de evaluación mensuales (quién firmó, dominios cognitivo,
     psicomotor y afectivo), exámenes, PUEM, promedio UNAM y tesis.
   - Registro global: estadística de todo el servicio, temas más evaluados,
     en qué fallan más, avance de tesis y reporte redactado por IA.
   ========================================================================== */
import { ALL_RESIDENTS, ROSTER_KEY, applyRoster, baseRoster } from '../perfil.js?v=20261208c';
import { esc, toast } from '../ui.js?v=20261208c';
import { gradeSeal, inkRing } from '../fx/atlas.js?v=20261208c';
import { boSfx } from '../fx/bo-sfx.js?v=20261208c';
import { isDemo } from '../fx/demo-mode.js?v=20261208c';
import { glowCols, pillRows } from '../fx/hyper.js?v=20261208c';
import { lineaTiempoHTML } from './linea-tiempo.js?v=20261208c';
import { gemaSVG, gemaVars } from '../fx/gemas.js?v=20261208c';
import { adminExamAction, perfilCode } from '../fx/exam-lockdown.js?v=20261208c';
import {
  expState, expSync, rec, updateExp, pullExp, residentSummary, globalStats, demoState,
  evalScore, fmt1, to10, TESIS_ETAPAS, MESES, exportBackup,
  importBackup,
} from '../expediente.js?v=20261208c';

const G_INK = { R1: 'var(--g-r1, #3d5f86)', R2: 'var(--g-r2, #3f7a5c)', R3: 'var(--g-r3, #a8741a)', R4: 'var(--g-r4, #8e2440)' };
const GRADES = ['R1', 'R2', 'R3', 'R4'];
const byId = (id) => ALL_RESIDENTS.find((r) => r.id === id);
const uid = () => Math.random().toString(36).slice(2, 9);
const monthLabel = (m) => { if (!/^\d{4}-\d{2}$/.test(m || '')) return m || '—'; const [y, mo] = m.split('-'); return `${MESES[Number(mo) - 1]} ${y}`; };
const fmtDate = (ts) => { try { return new Date(ts).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
const tone = (v) => (v == null ? '' : v >= 9 ? 'is-top' : v >= 8 ? 'is-ok' : v >= 7 ? 'is-mid' : 'is-low');
const pct10 = (v) => (v == null ? 0 : Math.max(0, Math.min(100, v * 10)));

let fichaId = null;
let demo = false;
let regGrade = 'ALL';
let reportBusy = false;
let fxExamKey = null;

export const getFicha = () => fichaId;
export function openFicha(id, examKey = null) { fichaId = id; fxExamKey = examKey; }
export function closeFicha() { fichaId = null; }
const st = () => (demo ? demoCache || (demoCache = demoState()) : expState());
let demoCache = null;

function rosterMap() {
  try { return JSON.parse(localStorage.getItem(ROSTER_KEY) || '{}') || {}; } catch { return {}; }
}

function syncBadge() {
  if (demo || isDemo()) return '<span class="fx-sync is-demo">Datos de ejemplo · no se guardan</span>';
  const s = expSync();
  const t = { local: 'Guardado en este equipo', saving: 'Guardando…', saved: 'Guardado y sincronizado (cifrado)', error: 'Guardado en este equipo · sin conexión al servidor' }[s] || '';
  return `<span class="fx-sync is-${s}">${t}</span>`;
}

/* ======================= FICHA DEL RESIDENTE ======================= */
export function fichaHTML() {
  pullExp();
  const m = byId(fichaId);
  if (!m) return '<p>Residente no encontrado</p>';
  const s = residentSummary(m.id, st());
  const r = s.r;
  const T = r.tesis;
  const ro = { ...baseRoster(m.id), ...(rosterMap()[m.id] || {}) };
  const ring = (v, max, label, sub, color) => `<div class="fx-ring">${inkRing(v ?? 0, max, color)}<b>${v == null ? '—' : max === 10 ? fmt1(v) : `${Math.round(v)}%`}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const evRows = [...r.evals].sort((a, b) => String(b.mes).localeCompare(String(a.mes)));
  const evals = [...r.evals].sort((a, b) => String(a.mes).localeCompare(String(b.mes)));

  return `<section class="fx-ficha" data-g="${m.grade}" style="--g:${G_INK[m.grade]};${gemaVars(m.grade)}">
    <nav class="fx-crumbs"><button type="button" class="nx-btn" data-fx-back>← Todos los residentes</button>${syncBadge()}</nav>

    <article class="fx-hero" data-nx-stagger>
      <div class="fx-hero-id">
        <span class="fx-medal gm-medal">${gemaSVG(m.grade, 62)}</span>
        <div>
          <p class="fx-kick">${m.grade} · Nº ${esc(m.num)} · Guardia ${esc(m.guardia || '—')}</p>
          <h2>${esc(m.name)}</h2>
          <p class="fx-tema">${esc(m.tema || 'Sin tema asignado')}</p>
        </div>
      </div>
      <div class="fx-rings">
        ${ring(s.unam, 10, 'Promedio UNAM', s.unamOficial ? 'oficial' : 'calculado', 'var(--fx-ink, #8e2440)')}
        ${ring(s.evalAvg, 10, 'Hojas mensuales', `${r.evals.length} registradas`, G_INK[m.grade])}
        ${ring(s.examAvg, 10, 'Exámenes', `${s.exams.length} presentados`, '#3d5f86')}
        ${ring(s.tesisPct, 100, 'Tesis', s.etapa >= 0 ? TESIS_ETAPAS[s.etapa] : 'Sin iniciar', '#a8741a')}
      </div>
      ${gradeSeal(m.grade, { size: 128, cls: 'fx-org' })}
    </article>

    ${lineaTiempoHTML(s, fxExamKey)}
    ${examsPlateHTML(m, s)}

    <div class="fx-grid">
      <form class="fx-plate" data-fx-datos data-nx-stagger>
        <h3>Datos del residente <small>los ve en su credencial y en el selector</small></h3>
        <div class="fx-fields">
          <label class="is-wide"><span>Nombre completo</span><input class="nx-input" name="name" value="${esc(ro.name || '')}" maxlength="80"></label>
          <label><span>Nombre corto</span><input class="nx-input" name="short" value="${esc(ro.short || '')}" maxlength="40"></label>
          <label><span>Iniciales</span><input class="nx-input" name="ini" value="${esc(ro.ini || '')}" maxlength="3"></label>
          <label><span>Grupo de guardia</span><select class="nx-input" name="guardia">${['A', 'B', 'C', 'D'].map((g) => `<option ${ro.guardia === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
          <label class="is-wide"><span>Temas asignados (separe con ·)</span><input class="nx-input" name="tema" value="${esc(ro.tema || '')}" maxlength="140" placeholder="Hernia inguinal · Esófago · Colon"></label>
          <label><span>Próxima exposición</span><input class="nx-input" type="date" name="expone" value="${esc(ro.expone || '')}"></label>
          <label><span>Tema que expone</span><input class="nx-input" name="exponeTema" value="${esc(ro.exponeTema || '')}" maxlength="140"></label>
        </div>
        <div class="fx-actions"><button type="button" class="nx-btn" data-fx-roster-reset>Restaurar original</button><button class="nx-btn pri" type="submit">Guardar cambios</button></div>
        <p class="fx-note">Si cambia la guardia o el tema por un ajuste del rol, se actualiza al momento en todos los equipos. La exposición también se agrega al programa académico.</p>
      </form>

      ${r.datos && Object.keys(r.datos).length ? `<section class="fx-plate fx-datos-forms" data-nx-stagger>
        <h3>Datos del formulario <small>de su base de Google Forms · solo usted los ve</small></h3>
        <dl class="fx-dl">${Object.entries(r.datos).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      </section>` : ''}

      <section class="fx-plate" data-nx-stagger>
        <h3>Calificaciones <small>escala 0–10 como la UNAM</small></h3>
        <div class="fx-scores">
          <div class="fx-score ${tone(s.evalAvg)}"><span>Promedio de hojas</span><b>${fmt1(s.evalAvg)}</b><i style="--w:${pct10(s.evalAvg)}%"></i></div>
          <div class="fx-score ${tone(s.examAvg)}"><span>Promedio de exámenes</span><b>${fmt1(s.examAvg)}</b><i style="--w:${pct10(s.examAvg)}%"></i></div>
          <div class="fx-score ${tone(s.puem)}"><span>PUEM (examen UNAM)</span><b>${fmt1(s.puem)}</b><i style="--w:${pct10(s.puem)}%"></i></div>
          <div class="fx-score is-unam ${tone(s.unam)}"><span>Promedio UNAM ${s.unamOficial ? '(oficial)' : '(calculado)'}</span><b>${fmt1(s.unam)}</b><i style="--w:${pct10(s.unam)}%"></i></div>
        </div>
        <div class="fx-fields">
          <label><span>Calificación PUEM</span><input class="nx-input" data-fx-field="puem" value="${esc(r.puem || '')}" inputmode="decimal" placeholder="0–10"></label>
          <label><span>Fecha del PUEM</span><input class="nx-input" type="date" data-fx-field="puemFecha" value="${esc(r.puemFecha || '')}"></label>
          <label><span>Promedio UNAM oficial</span><input class="nx-input" data-fx-field="unamOficial" value="${esc(r.unamOficial || '')}" inputmode="decimal" placeholder="Si ya lo tiene"></label>
        </div>
        <p class="fx-note">Cálculo: hojas ${st().weights.evals}% · exámenes ${st().weights.exams}% · PUEM ${st().weights.puem}% (se ajusta en Registro global). Si captura el oficial, ese manda.</p>
      </section>

      <section class="fx-plate is-wide" data-nx-stagger>
        <h3>Hojas de evaluación mensuales <small>${r.evals.length} registradas</small></h3>
        ${evals.length >= 2 ? sparkline(evals.map((e) => ({ x: e.mes, y: evalScore(e) })), G_INK[m.grade]) : ''}
        <form class="fx-evform" data-fx-evform>
          <label><span>Mes</span><input class="nx-input" type="month" name="mes" required value="${new Date().toISOString().slice(0, 7)}"></label>
          <label><span>Rotación / servicio</span><input class="nx-input" name="rotacion" placeholder="Cirugía General" maxlength="60"></label>
          <label><span>Firmó</span><input class="nx-input" name="firma" placeholder="Dra. Contreras" maxlength="60" list="fx-firmas"></label>
          <label><span>Cognitivo</span><input class="nx-input" name="cog" inputmode="decimal" placeholder="0–10"></label>
          <label><span>Psicomotor</span><input class="nx-input" name="psi" inputmode="decimal" placeholder="0–10"></label>
          <label><span>Afectivo</span><input class="nx-input" name="afe" inputmode="decimal" placeholder="0–10"></label>
          <label><span>Final</span><input class="nx-input" name="cal" inputmode="decimal" placeholder="auto"></label>
          <label class="is-wide"><span>Observaciones</span><input class="nx-input" name="notas" maxlength="200" placeholder="Opcional"></label>
          <button class="nx-btn pri" type="submit">Registrar hoja</button>
          <datalist id="fx-firmas">${[...new Set(Object.values(st().records).flatMap((x) => (x.evals || []).map((e) => e.firma)).filter(Boolean))].map((f) => `<option value="${esc(f)}">`).join('')}</datalist>
        </form>
        ${evRows.length ? `<table class="fx-table"><thead><tr><th>Mes</th><th>Rotación</th><th>Firmó</th><th>Cog.</th><th>Psic.</th><th>Afec.</th><th>Final</th><th></th></tr></thead><tbody>
          ${evRows.map((e) => { const v = evalScore(e); return `<tr><td>${esc(monthLabel(e.mes))}</td><td>${esc(e.rotacion || '—')}</td><td>${esc(e.firma || '—')}</td><td>${fmt1(to10(e.cog))}</td><td>${fmt1(to10(e.psi))}</td><td>${fmt1(to10(e.afe))}</td><td><b class="fx-pill ${tone(v)}">${fmt1(v)}</b></td><td><button type="button" class="bx-x" data-fx-delev="${esc(e.id)}">Quitar</button></td></tr>${e.notas ? `<tr class="fx-sub"><td colspan="8">${esc(e.notas)}</td></tr>` : ''}`; }).join('')}
        </tbody></table>` : '<p class="fx-empty">Aún no hay hojas registradas. Capture la del mes con los datos de la hoja firmada.</p>'}
      </section>

      <section class="fx-plate" data-nx-stagger>
        <h3>Protocolo de tesis <small>${s.tesisPct}%</small></h3>
        <ol class="fx-steps">${TESIS_ETAPAS.map((t, i) => `<li class="${i <= s.etapa ? 'is-done' : ''} ${i === s.etapa ? 'is-cur' : ''}"><button type="button" data-fx-etapa="${i}" aria-pressed="${i === s.etapa}"><i>${i + 1}</i><span>${esc(t)}</span></button></li>`).join('')}</ol>
        <div class="fx-fields">
          <label class="is-wide"><span>Título o idea</span><input class="nx-input" data-fx-tesis="titulo" value="${esc(T.titulo)}" maxlength="200"></label>
          <label><span>Asesor</span><input class="nx-input" data-fx-tesis="asesor" value="${esc(T.asesor)}" maxlength="80"></label>
          <label><span>Asesor metodológico</span><input class="nx-input" data-fx-tesis="metodologico" value="${esc(T.metodologico)}" maxlength="80"></label>
          <label><span>Fecha límite</span><input class="nx-input" type="date" data-fx-tesis="limite" value="${esc(T.limite)}"></label>
          <label class="is-wide"><span>Notas de avance</span><textarea class="nx-input" rows="2" data-fx-tesis="notas" maxlength="600">${esc(T.notas)}</textarea></label>
        </div>
      </section>
    </div>
  </section>`;
}

/* ---------- Exámenes del residente: evolución y desglose al elegir uno ---------- */
const LET = 'ABCDEFGH';
const fmtDur = (s) => { if (s == null) return '—'; s = Math.round(s); if (s < 60) return `${s} s`; const m = Math.floor(s / 60); return m < 60 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const clipX = (x, n) => { const t = String(x || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

function evoChart(exams, color) {
  const pts = exams.filter((x) => x.score != null);
  if (pts.length < 2) return '<p class="fx-empty">La gráfica de evolución aparece desde el segundo examen.</p>';
  const W = 680; const H = 200; const P = 30;
  const x = (i) => P + (i * (W - P * 2)) / (pts.length - 1);
  const y = (v) => H - P - (Math.max(0, Math.min(10, v)) / 10) * (H - P * 2);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.score).toFixed(1)}`).join(' ');
  const gp = pts.map((p, i) => (p.groupAvg != null ? [x(i), y(p.groupAvg)] : null));
  const gline = gp.filter(Boolean).map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ');
  return `<svg class="fx-chart fx-evo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de sus exámenes">
    ${[0, 2, 4, 6, 8, 10].map((v) => `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" class="fx-grid-l"/><text class="is-ax" x="${P - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${gline ? `<path d="${gline}" fill="none" stroke="#8b7d70" stroke-width="1.6" stroke-dasharray="5 5"/>` : ''}
    <path class="fx-spark-line" d="${line}" fill="none" style="stroke:${color}" stroke-width="2.4" pathLength="1"/>
    ${pts.map((p, i) => `<g><circle cx="${x(i)}" cy="${y(p.score)}" r="5" fill="#fffaf3" style="stroke:${color}" stroke-width="2.2"><title>${esc(p.topic)}: ${fmt1(p.score)}</title></circle><text x="${x(i)}" y="${y(p.score) - 11}" text-anchor="middle">${fmt1(p.score)}</text></g>`).join('')}
  </svg>
  <p class="fx-legend"><span style="--c:${color}">Su calificación</span><span style="--c:#8b7d70">Promedio de su grupo</span></p>`;
}

function examDetailHTML(m, x) {
  const h = (demo ? st() : expState()).history.find((e) => e.key === x.key);
  const d = h?.detail;
  const all = h ? Object.entries(h.results).map(([id, v]) => ({ id, pct: v.pct })).sort((a, b) => b.pct - a.pct) : [];
  const place = all.findIndex((v) => v.id === m.id) + 1;
  const picks = d?.picks?.[m.id];
  const times = d?.times?.[m.id] || [];
  const head = `<div class="fx-xd-kpis">
    <div><b class="${tone(x.score)}">${fmt1(x.score)}</b><span>Su calificación</span><small>${x.correct ?? '—'} de ${x.total ?? '—'} aciertos</small></div>
    <div><b>${fmt1(x.groupAvg)}</b><span>Promedio del grupo</span><small>${all.length} presentaron</small></div>
    <div><b>${place ? `${place}.º` : '—'}</b><span>Lugar</span><small>de ${all.length}</small></div>
    <div><b>${fmtDur(x.secs)}</b><span>Tiempo total</span><small>${times.length ? `${fmtDur(x.secs / times.length)} por pregunta` : ''}</small></div>
  </div>`;
  if (!d) return `${head}<p class="fx-note">Este examen no tiene el detalle por pregunta guardado.</p>`;
  if (!d.qs || !picks) {
    return `${head}${times.length ? `<h4>Tiempo en cada pregunta</h4><ol class="fx-xd-times">${times.map((t, i) => `<li><span>P${i + 1}</span><b>${fmtDur(t)}</b></li>`).join('')}</ol>` : ''}
      <p class="fx-note">En el banco CALOT cada residente tiene preguntas distintas: solo se guarda el tiempo.</p>`;
  }
  const maxT = Math.max(1, ...times);
  return `${head}
    <h4>Pregunta por pregunta</h4>
    <ol class="fx-xd-q">${d.qs.map((q, i) => {
      const v = picks[i];
      const ok = v != null && v === q.a;
      const rate = Object.values(d.picks).filter((p) => p[i] != null);
      const grp = rate.length ? Math.round((rate.filter((p) => p[i] === q.a).length / rate.length) * 100) : null;
      return `<li class="${v == null ? 'is-none' : ok ? 'is-ok' : 'is-bad'}">
        <span class="fx-xd-n">${i + 1}</span>
        <div><p>${esc(clipX(q.s, 200))}</p>
          <small>${v == null ? 'No contestó' : `Contestó ${LET[v]}) ${esc(clipX(q.o[v], 80))}`}${ok ? '' : ` · Correcta: ${LET[q.a]}) ${esc(clipX(q.o[q.a], 80))}`}${grp != null ? ` · el grupo acertó ${grp}%` : ''}</small></div>
        <em>${v == null ? '—' : ok ? 'Bien' : 'Mal'}</em>
        <span class="fx-xd-t"><i style="--w:${Math.round(((Number(times[i]) || 0) / maxT) * 100)}%"></i>${fmtDur(Number(times[i]) || null)}</span>
      </li>`;
    }).join('')}</ol>`;
}

function examsPlateHTML(m, s) {
  const list = s.exams.slice().reverse();
  const sel = list.find((x) => x.key && x.key === fxExamKey);
  return `<section class="fx-plate fx-exams-plate" data-nx-stagger>
    <h3>Exámenes <small>toque uno para ver qué contestó y cuánto tardó</small></h3>
    ${evoChart(s.exams, G_INK[m.grade])}
    <ul class="fx-exams">${list.map((x) => `<li class="${x.key && x.key === fxExamKey ? 'is-open' : ''}">
      ${x.live && x.key ? `<button type="button" class="fx-exam-btn" data-fx-exam="${esc(x.key)}" aria-expanded="${x.key === fxExamKey}">` : '<div class="fx-exam-btn is-static">'}
        <span><b>${esc(x.topic)}</b><small>${x.date ? esc(fmtDate(x.date)) : ''}${x.live ? ` · en la app${x.groupAvg != null ? ` · grupo ${fmt1(x.groupAvg)}` : ''}` : ' · capturado a mano'}</small></span>
        <em class="fx-pill ${tone(x.score)}">${fmt1(x.score)}</em><i style="--w:${pct10(x.score)}%"></i>
        ${x.live && x.key ? `<span class="fx-exam-go">${x.key === fxExamKey ? 'Cerrar' : 'Ver detalle'}</span></button>` : '</div>'}
      ${sel && x.key === fxExamKey ? `<div class="fx-xd">${examDetailHTML(m, x)}</div>` : ''}
    </li>`).join('') || '<li class="fx-empty">Sin exámenes todavía. Se agregan solos al terminar cada examen en la app.</li>'}</ul>
    <details class="fx-addexam"><summary>Agregar un examen hecho en papel</summary>
      <form class="fx-inline" data-fx-exform>
        <input class="nx-input" name="nombre" placeholder="Examen departamental…" required maxlength="80">
        <input class="nx-input" type="date" name="fecha">
        <input class="nx-input" name="cal" placeholder="0–10" inputmode="decimal" required>
        <button class="nx-btn" type="submit">Agregar</button>
      </form>
      ${s.r.exams.length ? `<p class="fx-note">Capturados a mano: ${s.r.exams.map((x) => `${esc(x.nombre)} <button type="button" class="bx-x" data-fx-delex="${esc(x.id)}">Quitar</button>`).join(' · ')}</p>` : ''}
    </details>
    ${s.exams.some((x) => x.miss.length) ? `<h4>Temas a reforzar</h4><div class="fx-tags">${[...new Set(s.exams.flatMap((x) => x.miss))].slice(0, 12).map((t) => `<em>${esc(t)}</em>`).join('')}</div>` : ''}
  </section>`;
}

function sparkline(points, color) {
  const W = 640; const H = 120; const P = 18;
  const pts = points.filter((p) => p.y != null);
  if (pts.length < 2) return '';
  const lo = Math.max(0, Math.min(...pts.map((p) => p.y)) - 0.6);
  const hi = Math.min(10, Math.max(...pts.map((p) => p.y)) + 0.4);
  const x = (i) => P + (i * (W - P * 2)) / (pts.length - 1);
  const y = (v) => H - P - ((v - lo) / Math.max(0.1, hi - lo)) * (H - P * 2);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`).join(' ');
  return `<svg class="fx-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución de las hojas de evaluación">
    <path d="${d} L${x(pts.length - 1)} ${H - P} L${P} ${H - P} Z" style="fill:${color}" opacity=".08"/>
    <path class="fx-spark-line" d="${d}" fill="none" style="stroke:${color}" stroke-width="2" pathLength="1"/>
    ${pts.map((p, i) => `<g><circle cx="${x(i)}" cy="${y(p.y)}" r="4" fill="#fffaf3" style="stroke:${color}" stroke-width="2"/><text x="${x(i)}" y="${y(p.y) - 10}" text-anchor="middle">${fmt1(p.y)}</text><text class="is-x" x="${x(i)}" y="${H - 2}" text-anchor="middle">${esc(monthLabel(p.x).slice(0, 3))}</text></g>`).join('')}
  </svg>`;
}

/* ======================= REGISTRO GLOBAL ======================= */
export function registroHTML() {
  pullExp();
  const S = globalStats(st());
  const w = st().weights;
  const rows = S.res.filter((x) => regGrade === 'ALL' || x.m.grade === regGrade).sort((a, b) => (b.s.unam ?? -1) - (a.s.unam ?? -1));
  const kpi = (v, l, sub = '', cls = '') => `<div class="fx-kpi ${cls}"><b>${v}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const empty = !S.exams && !S.evalsCount;
  return `<section class="fx-reg">
    <div class="fx-reg-bar">
      <div class="bx-seg" role="group" aria-label="Grado">${['ALL', ...GRADES].map((g) => `<button type="button" class="${g === regGrade ? 'is-on' : ''}" data-fx-rgrade="${g}" style="--g:${G_INK[g] || 'var(--fx-all, #1f1a17)'}">${g === 'ALL' ? 'Todos' : g}</button>`).join('')}</div>
      <label class="fx-toggle"><input type="checkbox" data-fx-demo ${demo ? 'checked' : ''}><span>Ver con datos de ejemplo</span></label>
      ${syncBadge()}
    </div>

    <article class="fx-ai" data-nx-stagger>
      <div class="fx-ai-art" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="fx-ai-copy">
        <p class="fx-kick">Inteligencia artificial</p>
        <h3>Reporte académico en un clic</h3>
        <p>La IA lee calificaciones, hojas mensuales, exámenes, PUEM y tesis, y redacta un informe con quién va bien, quién necesita apoyo y qué reforzar.</p>
      </div>
      <div class="fx-ai-go">
        <select class="nx-input" data-fx-rkind>
          <option value="global">Reporte global del servicio</option>
          ${GRADES.map((g) => `<option value="grado:${g}">Reporte del grupo ${g}</option>`).join('')}
          <option value="tesis">Avance de tesis</option>
          ${ALL_RESIDENTS.map((r) => `<option value="residente:${r.id}">${esc(r.grade)} · ${esc(r.short)}</option>`).join('')}
        </select>
        <button type="button" class="nx-btn pri" data-fx-report ${reportBusy ? 'disabled' : ''}>${reportBusy ? 'Redactando…' : 'Generar reporte'}</button>
      </div>
    </article>

    ${empty && !demo ? `<p class="fx-hint">Todavía no hay datos: el registro se llena solo con cada examen en vivo y con las hojas que capture en la ficha de cada residente. Active «Ver con datos de ejemplo» para ver cómo se verá.</p>` : ''}

    <div class="fx-kpis">
      ${kpi(fmt1(S.globalUnam), 'Promedio UNAM del servicio', `${S.ranked.length} con promedio`)}
      ${kpi(S.exams, 'Exámenes registrados', 'en el historial')}
      ${kpi(S.evalsCount, 'Hojas de evaluación', 'capturadas')}
      ${kpi(S.missingEval, `Hojas pendientes de ${MESES[Number(S.monthNow.slice(5)) - 1]}`, 'sin capturar', S.missingEval ? 'is-warn' : '')}
      ${kpi(S.atRisk.length, 'Necesitan apoyo', 'UNAM < 8 o examen < 7', S.atRisk.length ? 'is-hot' : '')}
      ${kpi(S.noTesis, 'Sin tesis iniciada', `de ${S.res.length}`)}
    </div>

    <div class="fx-charts">
      <section class="fx-plate is-wide hy-plate" data-nx-stagger>
        <h3>Promedio UNAM por residente <small>${regGrade === 'ALL' ? 'todo el servicio' : regGrade}; la línea marca 8.0</small></h3>
        ${glowCols(rows.map((x) => ({ label: x.m.short.split(' ')[0], value: x.s.unam, color: G_INK[x.m.grade], title: `${x.m.short} (${x.m.grade}): ${x.s.unam == null ? 'sin promedio' : fmt1(x.s.unam)}` })), { min: 5, max: 10, ref: 8 })}
      </section>
      <section class="fx-plate hy-plate" data-nx-stagger>
        <h3>Hojas de ${MESES[Number(S.monthNow.slice(5)) - 1]} <small>capturadas de cada grado</small></h3>
        ${pillRows(GRADES.map((g) => {
          const list = S.res.filter((x) => x.m.grade === g);
          const n = list.filter((x) => x.s.r.evals.some((e) => e.mes === S.monthNow)).length;
          return { label: g, n, total: list.length, color: G_INK[g], note: `${n}/${list.length}` };
        }))}
      </section>
      <section class="fx-plate" data-nx-stagger>
        <h3>Promedio por grado</h3>
        ${gradeBars(S)}
      </section>
      <section class="fx-plate" data-nx-stagger>
        <h3>Evolución de los exámenes <small>promedio de cada grado, examen tras examen</small></h3>
        ${trendChart(S)}
      </section>
      <section class="fx-plate" data-nx-stagger>
        <h3>Promedio por tema <small>de 0 a 10</small></h3>
        ${topicBars(st(), regGrade)}
      </section>
      <section class="fx-plate" data-nx-stagger>
        <h3>Temas más evaluados</h3>
        ${hbars(S.topics.map(([t, n]) => ({ t, n })), '#3d5f86', (n) => `${n} ${n === 1 ? 'examen' : 'exámenes'}`)}
      </section>
      <section class="fx-plate" data-nx-stagger>
        <h3>En qué fallan más</h3>
        ${hbars(S.miss.map(([t, n]) => ({ t, n })), 'var(--fx-ink, #8e2440)', (n) => `${n} ${n === 1 ? 'residente' : 'residentes'}`)}
      </section>
      <section class="fx-plate is-wide" data-nx-stagger>
        <h3>Preguntas más falladas <small>exámenes cargados en Word</small></h3>
        ${S.hardest.length ? `<ol class="fx-hard">${S.hardest.map((q) => `<li><span class="fx-hard-rate" style="--p:${Math.round(q.rate * 100)}"><b>${Math.round(q.rate * 100)}%</b></span><div><p>${esc(q.stem)}</p><small>${esc(q.grade)} · ${esc(q.topic)} · ${q.wrong} de ${q.n} fallaron</small></div></li>`).join('')}</ol>` : '<p class="fx-empty">Aparecerán al terminar un examen cargado en Word.</p>'}
      </section>
      <section class="fx-plate" data-nx-stagger>
        <h3>Tesis del servicio</h3>
        ${hbars(S.tesisStages.map((x) => ({ t: x.t, n: x.n })), '#a8741a', (n) => `${n}`, true)}
        <p class="fx-note">${S.noTesis} residentes sin tesis iniciada.</p>
      </section>
      <form class="fx-plate" data-fx-weights data-nx-stagger>
        <h3>Ponderación del promedio UNAM</h3>
        <div class="fx-fields">
          <label><span>Hojas mensuales %</span><input class="nx-input" name="evals" inputmode="numeric" value="${w.evals}"></label>
          <label><span>Exámenes %</span><input class="nx-input" name="exams" inputmode="numeric" value="${w.exams}"></label>
          <label><span>PUEM %</span><input class="nx-input" name="puem" inputmode="numeric" value="${w.puem}"></label>
        </div>
        <button class="nx-btn" type="submit" ${demo ? 'disabled' : ''}>Guardar ponderación</button>
        <p class="fx-note">Ajústela a la regla vigente de la UNAM o de la sede. Si un residente tiene su promedio oficial capturado, ese se respeta.</p>
      </form>
    </div>

    <section class="fx-plate fx-backup" data-nx-stagger>
      <h3>Sus datos <small>se guardan en esta computadora</small></h3>
      <p class="fx-note">Todo el Expediente vive en este equipo y además se guarda una copia cifrada que solo usted puede abrir. Para tener su propia copia, guarde un respaldo de vez en cuando.</p>
      <div class="fx-actions">
        <button type="button" class="nx-btn pri" data-fx-backup>Guardar respaldo en esta computadora</button>
        <label class="nx-btn fx-file">Cargar un respaldo<input type="file" accept="application/json,.json" data-fx-restore hidden></label>
      </div>
    </section>

    <section class="fx-plate fx-tablewrap" data-nx-stagger>
      <h3>Registro de residentes <small>toque un nombre para abrir su ficha</small></h3>
      <table class="fx-table is-reg"><thead><tr><th>Residente</th><th>Grado</th><th>Hojas</th><th>Exámenes</th><th>PUEM</th><th>UNAM</th><th>Tesis</th></tr></thead><tbody>
        ${rows.map(({ m, s }) => `<tr class="${S.atRisk.includes(m.id) ? 'is-risk' : ''}"><td><button type="button" class="fx-name" data-bx-ficha="${m.id}" style="--g:${G_INK[m.grade]}"><i>${esc(m.ini)}</i>${esc(m.short)}</button></td><td>${m.grade}</td>
          <td>${cell(s.evalAvg)}</td><td>${cell(s.examAvg)}</td><td>${cell(s.puem)}</td><td>${cell(s.unam, true)}</td>
          <td><span class="fx-mini" style="--w:${s.tesisPct}%"><i></i></span><small>${s.etapa >= 0 ? esc(TESIS_ETAPAS[s.etapa]) : '—'}</small></td></tr>`).join('')}
      </tbody></table>
    </section>
  </section>`;
}

const cell = (v, strong = false) => `<span class="fx-cell ${tone(v)} ${strong ? 'is-strong' : ''}" style="--w:${pct10(v)}%"><b>${fmt1(v)}</b><i></i></span>`;

function hbars(list, color, label, keepZero = false) {
  const items = keepZero ? list : list.filter((x) => x.n > 0);
  if (!items.length) return '<p class="fx-empty">Sin datos todavía.</p>';
  const max = Math.max(1, ...items.map((x) => x.n));
  return `<ul class="fx-hbars" style="--c:${color}">${items.map((x, i) => `<li style="--i:${i};--w:${(x.n / max) * 100}%"><span>${esc(x.t)}</span><i></i><b>${label(x.n)}</b></li>`).join('')}</ul>`;
}

function gradeBars(S) {
  const W = 520; const H = 220; const P = 30;
  const series = [['unam', 'UNAM', 'var(--fx-ink, #8e2440)'], ['evals', 'Hojas', 'var(--fx-ok, #3f7a5c)'], ['exam', 'Exámenes', 'var(--fx-blue, #3d5f86)']];
  const gw = (W - P * 2) / 4;
  const bw = gw / 4.4;
  const y = (v) => H - P - (Math.max(0, v - 5) / 5) * (H - P * 2);
  let any = false;
  const bars = GRADES.map((g, gi) => series.map(([k, , c], si) => {
    const v = S.byGrade[g][k];
    if (v == null) return '';
    any = true;
    const x = P + gi * gw + bw * 0.6 + si * bw * 1.1;
    return `<g class="fx-bar" style="--i:${gi * 3 + si}"><rect x="${x}" y="${y(v)}" width="${bw}" height="${H - P - y(v)}" rx="2" style="fill:${c}"/><text x="${x + bw / 2}" y="${y(v) - 5}" text-anchor="middle">${fmt1(v)}</text></g>`;
  }).join('')).join('');
  if (!any) return '<p class="fx-empty">Sin calificaciones todavía.</p>';
  return `<svg class="fx-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Promedio por grado">
    ${[6, 7, 8, 9, 10].map((v) => `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" class="fx-grid-l"/><text class="is-ax" x="${P - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${bars}
    ${GRADES.map((g, gi) => `<text class="is-g" x="${P + gi * gw + gw / 2}" y="${H - 8}" text-anchor="middle" style="fill:${G_INK[g]}">${g}</text>`).join('')}
  </svg>
  <p class="fx-legend">${series.map(([, l, c]) => `<span style="--c:${c}">${l}</span>`).join('')}</p>`;
}

function topicBars(state, grade) {
  const by = new Map();
  for (const h of state.history) {
    if (grade !== 'ALL' && h.grade !== grade) continue;
    const vals = Object.values(h.results || {}).map((x) => x.pct / 10);
    if (!vals.length) continue;
    const t = String(h.topic || 'Examen').replace(/\s·\sR[1-4]$/, '');
    const cur = by.get(t) || [];
    by.set(t, [...cur, ...vals]);
  }
  const list = [...by.entries()].map(([t, v]) => ({ t, v: v.reduce((a, b) => a + b, 0) / v.length, n: v.length })).sort((a, b) => a.v - b.v).slice(0, 10);
  if (!list.length) return '<p class="fx-empty">Aparece al terminar el primer examen.</p>';
  return `<ul class="fx-hbars fx-topics">${list.map((x, i) => `<li class="${tone(x.v)}" style="--i:${i};--w:${x.v * 10}%"><span>${esc(x.t)}</span><i></i><b>${fmt1(x.v)}</b></li>`).join('')}</ul>
  <p class="fx-note">Arriba los temas donde les va peor: ahí conviene reforzar.</p>`;
}

function trendChart(S) {
  const W = 520; const H = 220; const P = 30;
  const all = GRADES.flatMap((g) => S.byGrade[g].trend.filter((p) => p.avg != null));
  if (all.length < 2) return '<p class="fx-empty">Se dibuja con dos o más exámenes en vivo.</p>';
  const t0 = Math.min(...all.map((p) => p.date)); const t1 = Math.max(...all.map((p) => p.date));
  const x = (t) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - P * 2);
  const y = (v) => H - P - (Math.max(0, v - 4) / 6) * (H - P * 2);
  const lines = GRADES.map((g) => {
    const pts = S.byGrade[g].trend.filter((p) => p.avg != null);
    if (!pts.length) return '';
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.avg).toFixed(1)}`).join(' ');
    return `<path class="fx-spark-line" d="${d}" fill="none" style="stroke:${G_INK[g]}" stroke-width="2.2" pathLength="1"/>${pts.map((p) => `<circle cx="${x(p.date)}" cy="${y(p.avg)}" r="3.6" fill="#fffaf3" style="stroke:${G_INK[g]}" stroke-width="2"><title>${g} · ${p.topic}: ${fmt1(p.avg)}</title></circle>`).join('')}`;
  }).join('');
  return `<svg class="fx-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tendencia de exámenes por grado">
    ${[5, 6, 7, 8, 9, 10].map((v) => `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" class="fx-grid-l"/><text class="is-ax" x="${P - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${lines}
  </svg>
  <p class="fx-legend">${GRADES.filter((g) => S.byGrade[g].trend.length).map((g) => `<span style="--c:${G_INK[g]}">${g}</span>`).join('')}</p>`;
}

/* ======================= REPORTE CON IA ======================= */
function reportData(kind, target) {
  const S = globalStats(st());
  const pick = (x) => ({
    nombre: x.m.name, grado: x.m.grade, guardia: x.m.guardia,
    hojas: { promedio: x.s.evalAvg == null ? null : Number(fmt1(x.s.evalAvg)), registradas: x.s.r.evals.length, ultimoMes: x.s.lastEval || null, firmas: [...new Set(x.s.r.evals.map((e) => e.firma).filter(Boolean))] },
    examenes: x.s.exams.map((e) => ({ tema: e.topic, calificacion: Number(fmt1(e.score)), fallo: e.miss.slice(0, 5) })),
    puem: x.s.puem, promedioUNAM: x.s.unam == null ? null : Number(fmt1(x.s.unam)),
    tesis: { etapa: x.s.etapa >= 0 ? TESIS_ETAPAS[x.s.etapa] : 'sin iniciar', avance: `${x.s.tesisPct}%`, titulo: x.s.r.tesis.titulo || null, asesor: x.s.r.tesis.asesor || null },
  });
  const list = S.res.filter((x) => (kind === 'grado' ? x.m.grade === target : kind === 'residente' ? x.m.id === target : true));
  return {
    fecha: new Date().toLocaleDateString('es-MX', { dateStyle: 'long' }),
    ponderacion: st().weights,
    porGrado: Object.fromEntries(GRADES.map((g) => [g, { unam: S.byGrade[g].unam && Number(fmt1(S.byGrade[g].unam)), examen: S.byGrade[g].exam && Number(fmt1(S.byGrade[g].exam)), hojas: S.byGrade[g].evals && Number(fmt1(S.byGrade[g].evals)) }])),
    temasMasEvaluados: S.topics, temasMasFallados: S.miss, preguntasMasFalladas: S.hardest.map((q) => ({ pregunta: q.stem, grado: q.grade, fallaron: `${q.wrong}/${q.n}` })),
    residentes: list.map(pick),
  };
}

// Sin clave de OpenAI: redacción local con las mismas cifras (para ver cómo funcionaría)
function simulateReport(kind, target, data) {
  const S = globalStats(st());
  const L = [];
  const who = kind === 'residente' ? byId(target) : null;
  L.push(`## ${kind === 'residente' ? `Reporte individual · ${who?.name}` : kind === 'grado' ? `Reporte del grupo ${target}` : kind === 'tesis' ? 'Avance de tesis del servicio' : 'Reporte global del servicio'}`);
  L.push(`Cirugía General · HGR No. 72 · ${data.fecha}`);
  if (kind === 'residente' && who) {
    const s = residentSummary(who.id, st());
    L.push('## Resumen');
    L.push(`- Promedio UNAM: **${fmt1(s.unam)}** ${s.unamOficial ? '(oficial)' : '(calculado)'}`);
    L.push(`- Hojas de evaluación: **${fmt1(s.evalAvg)}** en ${s.r.evals.length} meses${s.lastEval ? `; la última es de ${monthLabel(s.lastEval)}` : ''}.`);
    L.push(`- Exámenes: **${fmt1(s.examAvg)}** de promedio en ${s.exams.length} exámenes. PUEM: **${fmt1(s.puem)}**.`);
    L.push(`- Tesis: ${s.etapa >= 0 ? `etapa «${TESIS_ETAPAS[s.etapa]}» (${s.tesisPct}%)` : 'sin iniciar'}${s.r.tesis.asesor ? `, asesor ${s.r.tesis.asesor}` : ''}.`);
    const miss = [...new Set(s.exams.flatMap((x) => x.miss))].slice(0, 5);
    L.push('## Recomendaciones');
    if (miss.length) L.push(`- Reforzar: ${miss.join(', ')}.`);
    if (s.examAvg != null && s.evalAvg != null && s.examAvg < s.evalAvg - 1) L.push('- Su desempeño práctico supera al teórico: conviene asignarle repasos dirigidos antes del siguiente examen.');
    if (s.etapa < 2) L.push('- Definir protocolo de tesis y fecha de registro con su asesor.');
    if (!s.r.evals.some((e) => e.mes === S.monthNow)) L.push(`- Capturar la hoja de evaluación de ${MESES[Number(S.monthNow.slice(5)) - 1]}.`);
    L.push('- Mantener seguimiento mensual en la próxima sesión de coordinación.');
    return L.join('\n');
  }
  const list = S.res.filter((x) => kind !== 'grado' || x.m.grade === target);
  const ranked = list.filter((x) => x.s.unam != null).sort((a, b) => b.s.unam - a.s.unam);
  if (kind === 'tesis') {
    L.push('## Panorama');
    S.tesisStages.filter((x) => x.n).forEach((x) => L.push(`- ${x.t}: **${x.n}** residentes`));
    L.push(`- Sin iniciar: **${S.noTesis}**`);
    const late = list.filter((x) => x.m.grade >= 'R3' && x.s.etapa < 3);
    L.push('## Atención');
    L.push(late.length ? `- R3 y R4 que aún no tienen aprobación de comité: ${late.map((x) => x.m.short).join(', ')}.` : '- Todos los R3 y R4 tienen su protocolo aprobado o más avanzado.');
    L.push('## Recomendaciones');
    L.push('- Revisar en la próxima sesión los protocolos que siguen en etapa de idea.\n- Fijar fechas límite por etapa con cada asesor.');
    return L.join('\n');
  }
  const gAvg = kind === 'grado' ? S.byGrade[target] : null;
  L.push('## Panorama');
  L.push(kind === 'grado'
    ? `- Promedio UNAM del grupo: **${fmt1(gAvg.unam)}** · exámenes **${fmt1(gAvg.exam)}** · hojas **${fmt1(gAvg.evals)}**.`
    : `- Promedio UNAM del servicio: **${fmt1(S.globalUnam)}**. Por grado: ${GRADES.map((g) => `${g} ${fmt1(S.byGrade[g].unam)}`).join(' · ')}.`);
  L.push(`- ${S.exams} exámenes en el historial y ${S.evalsCount} hojas de evaluación capturadas.`);
  if (ranked.length) {
    L.push('## Mejor desempeño');
    ranked.slice(0, 3).forEach((x) => L.push(`- ${x.m.short} (${x.m.grade}): **${fmt1(x.s.unam)}**`));
  }
  const risk = list.filter((x) => S.atRisk.includes(x.m.id));
  L.push('## Necesitan apoyo');
  L.push(risk.length ? risk.slice(0, 8).map((x) => `- ${x.m.short} (${x.m.grade}): UNAM ${fmt1(x.s.unam)}, exámenes ${fmt1(x.s.examAvg)}`).join('\n') : '- Nadie por debajo de los umbrales (UNAM < 8 o examen < 7).');
  if (S.miss.length) {
    L.push('## Temas débiles del grupo');
    S.miss.slice(0, 5).forEach(([t, n]) => L.push(`- ${t}: lo fallaron ${n} residentes`));
  }
  L.push('## Recomendaciones');
  if (S.miss[0]) L.push(`- Programar una sesión de repaso de «${S.miss[0][0]}» en el programa académico.`);
  if (risk.length) L.push(`- Tutoría breve con ${risk.slice(0, 3).map((x) => x.m.short).join(', ')} antes del siguiente examen.`);
  if (S.missingEval) L.push(`- Faltan ${S.missingEval} hojas de evaluación de este mes por capturar.`);
  L.push('- Repetir el examen de los temas con mayor tasa de error en 4 semanas para medir el avance.');
  return L.join('\n');
}

function mdToHTML(md) {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const out = [];
  let depth = -1; // nivel de lista abierta (-1 = ninguna)
  const closeTo = (d) => { while (depth > d) { out.push('</ul>'); depth -= 1; } };
  for (const raw of String(md || '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    const li = line.match(/^(\s*)(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (h) { closeTo(-1); out.push(h[1].length <= 2 ? `<h3>${inline(h[2])}</h3>` : `<h4>${inline(h[2])}</h4>`); continue; }
    if (li) {
      const d = Math.min(2, Math.floor(li[1].replace(/\t/g, '  ').length / 2));
      while (depth < d) { out.push('<ul>'); depth += 1; }
      closeTo(d);
      out.push(`<li>${inline(li[2])}</li>`);
      continue;
    }
    closeTo(-1);
    if (/^\s*(-{3,}|_{3,})\s*$/.test(line)) { out.push('<hr>'); continue; }
    if (line.trim()) out.push(`<p>${inline(line.trim())}</p>`);
  }
  closeTo(-1);
  return out.join('');
}

async function generateReport(value) {
  const [kind, target] = String(value || 'global').split(':');
  const data = reportData(kind, target);
  let text = '';
  const meta = { simulated: false, model: '', why: '' };
  try {
    const r = await fetch('/api/reporte', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: perfilCode(), kind, data }),
    });
    const j = await r.json().catch(() => null);
    if (j?.ok && j.report) { text = j.report; meta.model = j.model || ''; }
    else meta.why = j?.configured === false ? 'sin_clave' : (j?.error || `http_${r.status}`);
  } catch { meta.why = 'sin_conexion'; }
  if (!text) { text = simulateReport(kind, target, data); meta.simulated = true; }
  showReport(text, meta);
}

const WHY = {
  sin_clave: 'La IA no está configurada en el servidor; esta es una versión armada en el panel.',
  sin_conexion: 'No hubo conexión con el servidor; esta es una versión armada en el panel.',
  timeout: 'La IA tardó demasiado; esta es una versión armada en el panel. Intente de nuevo.',
};

function showReport(text, meta = {}) {
  const simulated = !!meta.simulated;
  document.querySelector('.fx-report')?.remove();
  const box = document.createElement('div');
  box.className = 'fx-report';
  box.innerHTML = `<div class="fx-report-sheet" role="dialog" aria-label="Reporte académico">
    <header><span class="fx-kick">${simulated ? 'Versión del panel, sin IA' : `Redactado por IA${meta.model ? ` (${esc(meta.model)})` : ''}`}</span>
      <div><button type="button" class="nx-btn" data-fx-copy>Copiar</button><button type="button" class="nx-btn" data-fx-print>Imprimir / PDF</button><button type="button" class="nx-btn" data-fx-close>Cerrar</button></div></header>
    ${simulated ? `<p class="fx-report-why">${esc(WHY[meta.why] || 'La IA no respondió; esta es una versión armada en el panel. Intente de nuevo en un momento.')}</p>` : ''}
    <article class="fx-report-body" data-fx-body></article>
    <footer>Revise las cifras antes de compartir el reporte. Los datos salen del Expediente de Anfiteatro.</footer>
  </div>`;
  document.body.appendChild(box);
  requestAnimationFrame(() => box.classList.add('is-in'));
  const body = box.querySelector('[data-fx-body]');
  const html = mdToHTML(text);
  // Escritura progresiva por bloques: se ve cómo "redacta"
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const blocks = [...tmp.children];
  let i = 0;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const next = () => {
    if (!box.isConnected || i >= blocks.length) return;
    const b = blocks[i++];
    b.classList.add('fx-type');
    body.appendChild(b);
    boSfx('examStep');
    setTimeout(next, reduced ? 0 : 140 + Math.min(420, b.textContent.length * 4));
  };
  next();
  box.addEventListener('click', (e) => {
    if (e.target === box || e.target.closest('[data-fx-close]')) { box.classList.remove('is-in'); setTimeout(() => box.remove(), 300); }
    if (e.target.closest('[data-fx-copy]')) { navigator.clipboard?.writeText(text).then(() => toast('Reporte copiado')); }
    if (e.target.closest('[data-fx-print]')) {
      const w = window.open('', '_blank');
      if (!w) { toast('Permita ventanas emergentes para imprimir'); return; }
      w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Reporte académico · HGR 72</title><style>body{font:15px/1.55 Georgia,serif;color:#1f1a17;max-width:720px;margin:40px auto;padding:0 24px}h3{font-size:1.15rem;margin:1.4em 0 .4em;border-bottom:1px solid #ccc;padding-bottom:4px}li{margin:.25em 0}</style></head><body>${html}</body></html>`);
      w.document.close();
      w.focus();
      w.print();
    }
  });
}

/* ======================= EVENTOS ======================= */
export function bindFicha(root, go, { addSession } = {}) {
  const redraw = () => go();
  const soft = () => setTimeout(() => {
    const a = document.activeElement;
    if (a && a.closest?.('.fx-ficha, .fx-reg') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    redraw();
  }, 60);

  root.addEventListener('click', async (e) => {
    if (!root.querySelector('.bx-view')) return;
    const f = e.target.closest('[data-bx-ficha]');
    if (f) { boSfx('reveal', byId(f.dataset.bxFicha)?.grade); openFicha(f.dataset.bxFicha); go({ keepScroll: false, transition: true }); return; }
    if (e.target.closest('[data-fx-back]')) { boSfx('back'); closeFicha(); go({ keepScroll: false, transition: true }); return; }
    const fe = e.target.closest('[data-fx-exam]');
    if (fe) { boSfx('pick'); fxExamKey = fxExamKey === fe.dataset.fxExam ? null : fe.dataset.fxExam; redraw(); return; }
    if (e.target.closest('[data-fx-backup]')) { exportBackup(); boSfx('confirm'); toast('Respaldo guardado en Descargas'); return; }
    const rg = e.target.closest('[data-fx-rgrade]');
    if (rg) { boSfx('pick'); regGrade = rg.dataset.fxRgrade; redraw(); return; }
    const et = e.target.closest('[data-fx-etapa]');
    if (et && fichaId && !demo) {
      const i = Number(et.dataset.fxEtapa);
      updateExp(() => { const t = rec(fichaId).tesis; t.etapa = t.etapa === i ? i - 1 : i; });
      boSfx(i === TESIS_ETAPAS.length - 1 ? 'unlocked' : 'pick');
      redraw();
      return;
    }
    const de = e.target.closest('[data-fx-delev]');
    if (de && fichaId) { updateExp(() => { const r = rec(fichaId); r.evals = r.evals.filter((x) => x.id !== de.dataset.fxDelev); }); boSfx('cancel'); redraw(); return; }
    const dx = e.target.closest('[data-fx-delex]');
    if (dx && fichaId) { updateExp(() => { const r = rec(fichaId); r.exams = r.exams.filter((x) => x.id !== dx.dataset.fxDelex); }); boSfx('cancel'); redraw(); return; }
    if (e.target.closest('[data-fx-roster-reset]') && fichaId) {
      if (!window.confirm('¿Restaurar nombre, guardia y tema originales de este residente?')) return;
      const map = rosterMap();
      delete map[fichaId];
      await saveRoster(map);
      redraw();
      return;
    }
    const rep = e.target.closest('[data-fx-report]');
    if (rep && !reportBusy) {
      reportBusy = true;
      redraw();
      boSfx('access');
      const sel = root.querySelector('[data-fx-rkind]')?.value || 'global';
      try { await generateReport(sel); } catch { toast('No se pudo generar el reporte'); }
      reportBusy = false;
      redraw();
    }
  });

  root.addEventListener('change', async (e) => {
    const rf = e.target.closest('[data-fx-restore]');
    if (rf && rf.files?.[0]) {
      if (!window.confirm('¿Cargar este respaldo? Reemplaza lo que hay ahora en el Expediente.')) { rf.value = ''; return; }
      try { await importBackup(rf.files[0]); boSfx('seal'); toast('Respaldo cargado'); } catch (err) { toast(err?.message || 'No se pudo leer el respaldo'); }
      rf.value = '';
      redraw();
      return;
    }
    if (e.target.matches('[data-fx-demo]')) { demo = e.target.checked; demoCache = null; boSfx('swap'); redraw(); return; }
    const fld = e.target.closest('[data-fx-field]');
    if (fld && fichaId && !demo) { updateExp(() => { rec(fichaId)[fld.dataset.fxField] = fld.value.trim(); }, { silent: true }); soft(); return; }
    const tf = e.target.closest('[data-fx-tesis]');
    if (tf && fichaId && !demo) { updateExp(() => { rec(fichaId).tesis[tf.dataset.fxTesis] = tf.value.trim(); }, { silent: true }); soft(); }
  });

  root.addEventListener('submit', async (e) => {
    const f = e.target;
    if (!f.closest?.('.fx-ficha, .fx-reg')) return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    if (f.matches('[data-fx-datos]') && fichaId) {
      const map = rosterMap();
      const base = baseRoster(fichaId) || {};
      const next = { name: d.name, short: d.short, ini: d.ini, guardia: d.guardia, tema: d.tema, expone: d.expone, exponeTema: d.exponeTema };
      // Solo se guarda lo que cambió respecto al original
      map[fichaId] = Object.fromEntries(Object.entries(next).filter(([k, v]) => String(v ?? '').trim() !== String(base[k] ?? '').trim()));
      if (!Object.keys(map[fichaId]).length) delete map[fichaId];
      const ok = await saveRoster(map);
      if (ok && d.expone && addSession) addSession({ fecha: d.expone, tema: d.exponeTema || d.tema || 'Exposición', ponente: fichaId });
      redraw();
      return;
    }
    if (demo) { toast('Está viendo datos de ejemplo: desactívelos para capturar'); return; }
    if (f.matches('[data-fx-evform]') && fichaId) {
      const vals = ['cog', 'psi', 'afe', 'cal'].map((k) => d[k]).filter((v) => String(v || '').trim());
      if (!vals.length) { toast('Capture al menos una calificación'); return; }
      if (vals.some((v) => to10(v) == null || to10(v) > 10 || to10(v) < 0)) { toast('Las calificaciones van de 0 a 10 (o 0 a 100)'); return; }
      updateExp(() => rec(fichaId).evals.push({ id: uid(), mes: d.mes, rotacion: d.rotacion.trim(), firma: d.firma.trim(), cog: d.cog.trim(), psi: d.psi.trim(), afe: d.afe.trim(), cal: d.cal.trim(), notas: d.notas.trim() }));
      boSfx('seal');
      toast(`Hoja de ${monthLabel(d.mes)} registrada`);
      redraw();
      return;
    }
    if (f.matches('[data-fx-exform]') && fichaId) {
      if (to10(d.cal) == null) { toast('Calificación inválida'); return; }
      updateExp(() => rec(fichaId).exams.push({ id: uid(), nombre: d.nombre.trim(), fecha: d.fecha, cal: d.cal.trim() }));
      boSfx('confirm');
      redraw();
      return;
    }
    if (f.matches('[data-fx-weights]')) {
      const w = { evals: Math.max(0, Number(d.evals) || 0), exams: Math.max(0, Number(d.exams) || 0), puem: Math.max(0, Number(d.puem) || 0) };
      if (w.evals + w.exams + w.puem !== 100) { toast(`La suma debe ser 100 (va en ${w.evals + w.exams + w.puem})`); return; }
      updateExp((s) => { s.weights = w; });
      boSfx('confirm');
      toast('Ponderación guardada');
      redraw();
    }
  });
}

async function saveRoster(map) {
  try {
    const r = await adminExamAction('roster_save', { roster: map });
    applyRoster(r?.roster || map);
    boSfx('seal');
    toast('Datos guardados · ya se ven en todos los equipos');
    return true;
  } catch {
    applyRoster(map);
    toast('Guardado solo en este equipo (sin conexión al servidor)');
    return false;
  }
}
