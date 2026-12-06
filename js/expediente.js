/* ==========================================================================
   Anfiteatro · Expediente académico de residentes
   Hojas de evaluación mensuales, exámenes, PUEM, promedio UNAM, tesis e
   historial de exámenes en vivo. Se guarda en este dispositivo y, cifrado,
   en el servidor (solo la docente lo puede leer) para verlo en cualquier equipo.
   Todas las calificaciones se manejan en escala 0–10 (como la UNAM).
   ========================================================================== */
import { ALL_RESIDENTS, RESIDENTS_BY_GRADE } from './perfil.js?v=20261205h';
import { adminExamAction } from './fx/exam-lockdown.js?v=20261205h';
import { isDemo } from './fx/demo-mode.js?v=20261205h';

const LS = 'bo:exp:v1';
export const TESIS_ETAPAS = ['Idea', 'Protocolo', 'Registro (SIRELCIS)', 'Aprobado por comité', 'Recolección de datos', 'Análisis', 'Redacción', 'Entregada'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const blank = () => ({ records: {}, history: [], weights: { evals: 50, exams: 25, puem: 25 }, updatedAt: 0 });
// En modo demostración el expediente se llena con datos de ejemplo y nunca se guarda
const DEMO = isDemo();
let state = (() => {
  if (DEMO) return demoState();
  try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && s.records) return { ...blank(), ...s }; } catch {}
  return blank();
})();
let syncState = 'local'; // local | saving | saved | error
let pushTimer = 0;
let pulled = false;
const listeners = new Set();

export const expState = () => state;
export const expSync = () => syncState;
export const onExp = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
// Copia de la lista: un oyente puede volver a montar la vista y re-suscribirse mientras se avisa
// (Set.forEach visitaría al recién agregado y se ciclaría). Además, un aviso por cuadro.
let emitQueued = false;
const emit = () => {
  if (emitQueued) return;
  emitQueued = true;
  const run = () => { emitQueued = false; [...listeners].forEach((fn) => { try { fn(); } catch {} }); };
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 0);
};

export function blankRecord() {
  return { evals: [], exams: [], puem: '', puemFecha: '', unamOficial: '', notas: '', tesis: { titulo: '', asesor: '', metodologico: '', etapa: -1, limite: '', notas: '' } };
}
export function rec(id) {
  if (!state.records[id]) state.records[id] = blankRecord();
  const r = state.records[id];
  r.tesis = { ...blankRecord().tesis, ...(r.tesis || {}) };
  r.evals = Array.isArray(r.evals) ? r.evals : [];
  r.exams = Array.isArray(r.exams) ? r.exams : [];
  return r;
}

function saveLocal() { if (DEMO) return; try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} }

export function updateExp(fn, { silent = false } = {}) {
  fn(state);
  state.updatedAt = Date.now();
  saveLocal();
  clearTimeout(pushTimer);
  syncState = 'saving';
  pushTimer = setTimeout(pushExp, 900);
  if (!silent) emit();
}

async function pushExp() {
  if (DEMO) { syncState = 'saved'; emit(); return; }
  try {
    await adminExamAction('exp_save', { data: state });
    syncState = 'saved';
  } catch {
    syncState = 'error';
  }
  emit();
}

export async function pullExp() {
  if (pulled || DEMO) return;
  pulled = true;
  try {
    const r = await adminExamAction('exp_get');
    const d = r?.data;
    if (d && d.records && (d.updatedAt || 0) > (state.updatedAt || 0)) {
      state = { ...blank(), ...d };
      saveLocal();
      syncState = 'saved';
      emit();
    } else if (state.updatedAt && (!d || (d.updatedAt || 0) < state.updatedAt)) {
      pushExp();
    } else {
      syncState = 'saved';
      emit();
    }
  } catch {
    syncState = 'local';
  }
}

/* ---------------- Historial automático de exámenes en vivo ---------------- */
let histSig = '';
export function recordExamHistory(board) {
  const exams = board?.exams;
  if (!exams) return;
  const entries = [];
  for (const g of ['R1', 'R2', 'R3', 'R4']) {
    const ex = exams[g];
    if (!ex || !ex.startedAt || !ex.sessionId || ex.sessionId === 'lobby-inicial') continue;
    const results = {};
    for (const m of RESIDENTS_BY_GRADE[g] || []) {
      const r = board.residents?.[m.id];
      if (!r || r.sessionId !== ex.sessionId || r.state !== 'entregado' || r.scorePct == null) continue;
      results[m.id] = { pct: r.scorePct, correct: r.correct || 0, total: r.total || ex.questionCount || 0, miss: (r.missTopics || []).slice(0, 12) };
    }
    if (Object.keys(results).length) entries.push({ key: `${ex.sessionId}:${g}`, sessionId: ex.sessionId, grade: g, topic: ex.topicLabel || ex.topic || 'Examen', date: ex.startedAt, results });
  }
  const sig = JSON.stringify(entries.map((e) => [e.key, Object.keys(e.results).length, Object.values(e.results).map((x) => x.pct).join(',')]));
  if (sig === histSig) return;
  histSig = sig;
  let changed = false;
  const next = [...state.history];
  for (const e of entries) {
    const i = next.findIndex((h) => h.key === e.key);
    if (i < 0) { next.push(e); changed = true; continue; }
    const prev = next[i];
    if (JSON.stringify(prev.results) !== JSON.stringify(e.results)) { next[i] = { ...prev, ...e }; changed = true; }
  }
  if (changed) updateExp((s) => { s.history = next.sort((a, b) => a.date - b.date).slice(-200); }, { silent: true });
}

// Detalle de cada examen: qué contestó cada residente, cuánto tardó por pregunta y
// qué preguntas fallan más. Se guarda junto al examen en el historial.
const DETAIL_KEEP = 40;
const clipT = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
export function recordQuestionStats(results, board) {
  if (!results || !board?.exams) return;
  for (const g of ['R1', 'R2', 'R3', 'R4']) {
    const ex = board.exams[g];
    if (!ex?.sessionId) continue;
    const h = state.history.find((x) => x.key === `${ex.sessionId}:${g}`);
    if (!h) continue;
    const content = results.contents?.[g] || null;
    const ids = (RESIDENTS_BY_GRADE[g] || []).map((m) => m.id);
    const picks = {};
    const times = {};
    for (const id of ids) {
      if (content && Array.isArray(results.picks?.[id])) picks[id] = results.picks[id].slice(0, content.questions.length);
      if (Array.isArray(results.times?.[id])) times[id] = results.times[id].map((v) => Math.max(0, Math.round(Number(v) || 0)));
    }
    if (!Object.keys(picks).length && !Object.keys(times).length) continue;
    const qstats = content ? content.questions.map((q, i) => {
      const ans = Object.values(picks).map((p) => p[i]).filter((v) => v != null);
      return { stem: clipT(q.stem, 150), n: ans.length, wrong: ans.filter((v) => v !== q.answer).length };
    }) : h.qstats;
    const detail = {
      qs: content ? content.questions.map((q) => ({ s: clipT(q.stem, 220), o: q.options.map((o) => clipT(o, 100)), a: q.answer })) : null,
      picks, times,
    };
    const sig = JSON.stringify([detail.picks, detail.times, detail.qs?.length || 0]);
    if (h._dsig === sig || JSON.stringify([h.detail?.picks || {}, h.detail?.times || {}, h.detail?.qs?.length || 0]) === sig) { h._dsig = sig; continue; }
    updateExp((st) => {
      h.qstats = qstats;
      h.detail = detail;
      h._dsig = sig;
      // Solo los últimos exámenes guardan el detalle completo (para no llenar el equipo)
      const withD = st.history.filter((x) => x.detail).sort((a, b) => b.date - a.date);
      withD.slice(DETAIL_KEEP).forEach((x) => { delete x.detail; });
    }, { silent: true });
  }
}

// Respaldo en un archivo de esta computadora (y restauración)
export function exportBackup() {
  const blob = new Blob([JSON.stringify({ app: 'Anfiteatro', kind: 'expediente', savedAt: Date.now(), data: state }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date();
  a.href = URL.createObjectURL(blob);
  a.download = `Anfiteatro-expediente-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
export async function importBackup(file) {
  const txt = await file.text();
  const j = JSON.parse(txt);
  const d = j?.data || j;
  if (!d || typeof d !== 'object' || !d.records || !Array.isArray(d.history)) throw new Error('Este archivo no es un respaldo del Expediente');
  updateExp((st) => { Object.assign(st, blank(), d); });
  return d;
}
// Pide al navegador que no borre los datos de este equipo
export async function keepLocalData() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {}
}
keepLocalData();

/* ---------------- Cálculos ---------------- */
export const to10 = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || String(v ?? '').trim() === '') return null;
  return n > 10 ? Math.round(n) / 10 : n;
};
const avg = (arr) => { const a = arr.filter((x) => x != null && Number.isFinite(x)); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
export const fmt1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1));

export function evalScore(e) {
  const parts = [to10(e.cog), to10(e.psi), to10(e.afe)].filter((x) => x != null);
  return to10(e.cal) ?? (parts.length ? avg(parts) : null);
}

export function residentSummary(id, st = state) {
  const r = st.records[id] ? { ...blankRecord(), ...st.records[id], tesis: { ...blankRecord().tesis, ...(st.records[id].tesis || {}) } } : blankRecord();
  const evals = (r.evals || []).map(evalScore);
  const live = st.history.filter((h) => h.results?.[id]).map((h) => ({ key: h.key, date: h.date, topic: h.topic, grade: h.grade, score: h.results[id].pct / 10, correct: h.results[id].correct, total: h.results[id].total, miss: h.results[id].miss || [], live: true, groupAvg: avg(Object.values(h.results).map((x) => x.pct / 10)), secs: h.detail?.times?.[id] ? h.detail.times[id].reduce((a, b) => a + b, 0) : null }));
  const manual = (r.exams || []).map((x) => ({ date: x.fecha ? Date.parse(x.fecha) : 0, topic: x.nombre || 'Examen', score: to10(x.cal), miss: [], live: false }));
  const exams = [...live, ...manual].sort((a, b) => a.date - b.date);
  const evalAvg = avg(evals);
  const examAvg = avg(exams.map((x) => x.score));
  const puem = to10(r.puem);
  const w = st.weights || { evals: 50, exams: 25, puem: 25 };
  const parts = [[evalAvg, w.evals], [examAvg, w.exams], [puem, w.puem]].filter(([v, k]) => v != null && k > 0);
  const wsum = parts.reduce((s, [, k]) => s + k, 0);
  const unamCalc = wsum ? parts.reduce((s, [v, k]) => s + v * k, 0) / wsum : null;
  const unam = to10(r.unamOficial) ?? unamCalc;
  const etapa = Number.isInteger(r.tesis?.etapa) ? r.tesis.etapa : -1;
  return {
    id, r, evals, evalAvg, exams, examAvg, puem, unamCalc, unam, unamOficial: to10(r.unamOficial) != null,
    tesisPct: etapa < 0 ? 0 : Math.round(((etapa + 1) / TESIS_ETAPAS.length) * 100), etapa,
    lastEval: (r.evals || []).map((e) => e.mes).filter(Boolean).sort().pop() || '',
  };
}

export function globalStats(st = state) {
  const res = ALL_RESIDENTS.map((m) => ({ m, s: residentSummary(m.id, st) }));
  const byGrade = {};
  for (const g of ['R1', 'R2', 'R3', 'R4']) {
    const list = res.filter((x) => x.m.grade === g);
    byGrade[g] = {
      n: list.length,
      unam: avg(list.map((x) => x.s.unam)),
      exam: avg(list.map((x) => x.s.examAvg)),
      evals: avg(list.map((x) => x.s.evalAvg)),
      tesis: avg(list.map((x) => x.s.tesisPct)),
      trend: st.history.filter((h) => h.grade === g).map((h) => ({ date: h.date, topic: h.topic, avg: avg(Object.values(h.results).map((x) => x.pct / 10)) })),
    };
  }
  const topicCount = new Map();
  for (const h of st.history) topicCount.set(h.topic, (topicCount.get(h.topic) || 0) + 1);
  const missCount = new Map();
  for (const h of st.history) for (const r of Object.values(h.results)) for (const t of r.miss || []) missCount.set(t, (missCount.get(t) || 0) + 1);
  const hardest = st.history.flatMap((h) => (h.qstats || []).filter((q) => q.n >= 2).map((q) => ({ ...q, topic: h.topic, grade: h.grade, rate: q.wrong / q.n })))
    .sort((a, b) => b.rate - a.rate || b.n - a.n).slice(0, 8);
  const ranked = res.filter((x) => x.s.unam != null).sort((a, b) => b.s.unam - a.s.unam);
  const atRisk = res.filter((x) => (x.s.unam != null && x.s.unam < 8) || (x.s.examAvg != null && x.s.examAvg < 7)).map((x) => x.m.id);
  const tesisStages = TESIS_ETAPAS.map((t, i) => ({ t, n: res.filter((x) => x.s.etapa === i).length }));
  const noTesis = res.filter((x) => x.s.etapa < 0).length;
  const monthNow = new Date().toISOString().slice(0, 7);
  const missingEval = res.filter((x) => !x.s.r.evals.some((e) => e.mes === monthNow)).length;
  return {
    res, byGrade, ranked, atRisk, tesisStages, noTesis, missingEval, monthNow,
    topics: [...topicCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8),
    miss: [...missCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10),
    hardest,
    exams: st.history.length,
    evalsCount: res.reduce((s, x) => s + x.s.r.evals.length, 0),
    globalUnam: avg(res.map((x) => x.s.unam)),
  };
}

/* ---------------- Datos de ejemplo (solo para ver cómo se ve; nunca se guardan) ---------------- */
export function demoState() {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const firmas = ['Dra. Contreras', 'Dr. Salgado', 'Dra. Hernández', 'Dr. Medina', 'Dra. Ruiz'];
  const rot = ['Cirugía General', 'Urgencias', 'Coloproctología', 'Cirugía Oncológica', 'Terapia Intensiva', 'Endoscopía'];
  const topics = { R1: ['Respuesta metabólica al trauma', 'Líquidos y electrolitos', 'Cicatrización'], R2: ['Colon y apéndice', 'Estómago', 'Pared abdominal'], R3: ['Hepatobiliar', 'Páncreas', 'Trauma abdominal'], R4: ['Oncología quirúrgica', 'Cirugía bariátrica', 'Esófago'] };
  const missPool = ['Clasificación de Hinchey', 'Criterios de Tokio', 'Manejo de fístulas de alto gasto', 'Escala de Alvarado', 'Ranson y APACHE II', 'Técnica de Lichtenstein', 'Clasificación de Forrest', 'Síndrome compartimental abdominal', 'Nutrición parenteral', 'Estadificación TNM de colon'];
  const st = blank();
  const now = new Date();
  for (const m of ALL_RESIDENTS) {
    const base = 7.2 + rnd() * 2.6;
    const r = blankRecord();
    for (let k = 5; k >= 0; k--) {
      const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
      if (k === 0 && rnd() < 0.4) continue;
      const v = () => Math.min(10, Math.max(6, base + (rnd() - 0.45) * 1.6));
      r.evals.push({ id: `d${k}`, mes: d.toISOString().slice(0, 7), firma: firmas[Math.floor(rnd() * firmas.length)], rotacion: rot[Math.floor(rnd() * rot.length)], cog: v().toFixed(1), psi: v().toFixed(1), afe: v().toFixed(1), cal: '', notas: '' });
    }
    r.puem = rnd() < 0.8 ? (base + (rnd() - 0.5)).toFixed(1) : '';
    const g = Number(m.grade.slice(1));
    r.tesis = { titulo: g >= 2 ? 'Factores asociados a complicaciones posoperatorias' : '', asesor: g >= 2 ? firmas[Math.floor(rnd() * firmas.length)] : '', metodologico: '', etapa: Math.min(7, Math.max(-1, Math.floor((g - 1) * 2 + rnd() * 2.4) - 1)), limite: '', notas: '' };
    st.records[m.id] = r;
  }
  for (const g of ['R1', 'R2', 'R3', 'R4']) {
    topics[g].forEach((t, i) => {
      const date = now.getTime() - (topics[g].length - i) * 21 * 86400000;
      const results = {};
      for (const m of RESIDENTS_BY_GRADE[g]) {
        const pct = Math.round(Math.min(100, Math.max(35, 55 + rnd() * 45 + i * 3)));
        results[m.id] = { pct, correct: Math.round(pct / 100 * 20), total: 20, miss: missPool.filter(() => rnd() < 0.18).slice(0, 4) };
      }
      st.history.push({
        key: `demo-${g}-${i}`, sessionId: `demo-${g}-${i}`, grade: g, topic: t, date, results,
        qstats: Array.from({ length: 6 }, (_, k) => { const n = RESIDENTS_BY_GRADE[g].length; return { stem: `${missPool[(k + i) % missPool.length]}: pregunta ${k + 1} del examen de ${t.toLowerCase()}`, n, wrong: Math.floor(rnd() * n) }; }),
      });
    });
  }
  st.history.sort((a, b) => a.date - b.date);
  return st;
}
