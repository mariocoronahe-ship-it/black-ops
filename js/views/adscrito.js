import { ALL_RESIDENTS, RESIDENTS_BY_GRADE, isOwner, setPerfil, markBody } from '../perfil.js?v=20261205f';
import { esc, toast } from '../ui.js?v=20261205f';
import { nxTransition, nxTransitioning } from '../fx/nx-transition.js?v=20261205f';
import { boSfx, unlockBoSfx } from '../fx/bo-sfx.js?v=20261205f';
import { fetchExamBoard, adminExamAction, currentBrowserInfo } from '../fx/exam-lockdown.js?v=20261205f';
import { parseExamFile, parseExamText, OPTION_LETTERS } from '../fx/exam-import.js?v=20261205f';
import { dashboardSectionHTML } from './adscrito-dashboard.js?v=20261205f';
import { inkMark } from '../fx/atlas.js?v=20261205f';
import { baseHTML, baseTeaser, bindBase, setTab, getTab, setBaseGrade } from './adscrito-base.js?v=20261205f';
import { openFicha, closeFicha } from './adscrito-ficha.js?v=20261205f';
import { recordExamHistory, recordQuestionStats } from '../expediente.js?v=20261205f';
import { topbarHTML, toggleTheme, toggleSound, toggleDrawer, setDrawerOpen, LIVE_VIEWS } from './anf-topbar.js?v=20261205f';
import { stepperHTML, duranteHTML, resultadosHTML, reviewHTML } from './adscrito-examen.js?v=20261205f';
import { envivoHTML, envivoMount } from './adscrito-envivo.js?v=20261205f';
import { openMirror, mirrorFromHash } from './adscrito-mirror.js?v=20261205f';
import { isDemo, demoSim, startDemoSim } from '../fx/demo-mode.js?v=20261205f';
export const section = 'adscrito';

const TOPIC_OPTIONS = [
  { id: 'colon',        label: 'Colon y apéndice (R2)' },
  { id: 'recto',        label: 'Recto y ano (R2)' },
  { id: 'delgado',      label: 'Intestino delgado (R2)' },
  { id: 'estomago',     label: 'Estómago y duodeno (R2)' },
  { id: 'esofago',      label: 'Esófago y hiato (R2)' },
  { id: 'pared',        label: 'Pared abdominal y hernias (R2)' },
  { id: 'neoplasias',   label: 'Oncología quirúrgica (R2)' },
  { id: 'piel',         label: 'Piel y tejidos blandos (R2)' },
  { id: 'quemaduras',   label: 'Quemaduras (R2)' },
  { id: 'hepatobiliar', label: 'Hepatobiliar (R2)' },
  { id: 'trauma',       label: 'Trauma y abdomen agudo (R2)' },
  { id: 'todos_r2',     label: 'Examen Departamental R2 (Todos los módulos)' },
];

let board = {
  configured: true,
  exam: {
    active: false,
    ended: false,
    sessionId: 'lobby-inicial',
    topic: 'colon',
    topicLabel: 'Colon y apéndice (R2)',
    questionCount: 15,
    durationMin: 20,
    strictMode: '2strikes',
    startedAt: 0,
  },
  residents: {},
};

// Examen de la docente en edición (solo vive en esta pestaña hasta que se guarda)
let importDraft = null; // { title, questions:[{stem, options[], answer, answerFrom}], warnings[] }
let importBusy = false;
let pasteOpen = false;
let resultsData = null; // respuesta de la acción 'results'
let resultsOpenFor = null;
let liveResults = null; // respuestas de todos en vivo (examen cargado) para el tablero
let liveSig = '';
let clockTimer = null;
let pullCount = 0;

let formDraft = {
  targetGrade: 'ALL', // 'ALL' | 'R1' | 'R2' | 'R3' | 'R4'
  topic: 'colon',
  questionCount: 15,
  durationMin: 20,
  strictMode: '2strikes',
  source: 'auto', // 'auto' usa el examen cargado si existe
};
let pollTimer = null;
let lastSig = '';
let lastPanelPullAt = 0;
let gradeFilter = 'ALL'; // 'ALL' | 'R1' | 'R2' | 'R3' | 'R4'
const LANES = ['R1', 'R2', 'R3', 'R4'];
// Cada grado corre su propio examen (carril). La vista usa el del grado filtrado o el principal.
const laneEx = (g) => board.exams?.[g] || board.exam || {};
const viewEx = () => (gradeFilter !== 'ALL' && board.exams?.[gradeFilter]) || board.exam || {};
const liveLanes = () => LANES.filter((g) => board.exams?.[g]?.active);
// Enlace temporal de la sala (lo genera el servidor al lanzar; aquí solo se consulta)
// Paso del examen: lo elige solo (en curso → Durante; terminado → Resultados) salvo que la Dra. cambie
let stepManual = null;
let stepKey = '';
let reviewId = null;
let msgOpen = false;
const LIVE_VIEW_KEY = 'bo:live-view';
const getLiveView = () => {
  try {
    const v = sessionStorage.getItem(LIVE_VIEW_KEY);
    return LIVE_VIEWS.some((x) => x.id === v) ? v : 'bloques';
  } catch { return 'bloques'; }
};
const setLiveView = (v) => {
  try { sessionStorage.setItem(LIVE_VIEW_KEY, v); } catch {}
};
const gradeOf = (id) => ALL_RESIDENTS.find((x) => x.id === id)?.grade || 'R1';
const examGrades = () => LANES.filter((g) => (gradeFilter === 'ALL' || g === gradeFilter) && board.exams?.[g]?.startedAt && board.exams[g].sessionId !== 'lobby-inicial');
// Acciones docentes: siempre sobre el carril que se está viendo (o todos)
const adm = (action, extra = {}) => adminExamAction(action, { grade: gradeFilter, ...extra });
// Con «Todos» y exámenes distintos por grado, el tablero solo cruza respuestas del examen mostrado
function normalizeResults(r) {
  if (!r) return r;
  const content = r.content;
  if (!content || gradeFilter !== 'ALL') return r;
  const ok = new Set(LANES.filter((g) => r.contents?.[g]?.uploadedAt === content.uploadedAt));
  const picks = {};
  for (const [id, v] of Object.entries(r.picks || {})) {
    const g = ALL_RESIDENTS.find((x) => x.id === id)?.grade;
    if (ok.has(g)) picks[id] = v;
  }
  return { ...r, picks };
}

function boardSig(b) {
  try {
    const ex = b?.exam || {};
    const rs = Object.values(b?.residents || {}).map((r) => `${r.id}:${r.state}:${r.section}:${r.answered}:${r.strikes}:${r.locked}:${r.scorePct}:${(r.events || []).length}:${r.browser?.label}:${r.browser?.allowed}`).sort().join('|');
    const ls = LANES.map((g) => { const x = b?.exams?.[g] || {}; return `${x.active}:${x.sessionId}:${x.ended}:${(x.msgs || []).length}:${x.custom?.uploadedAt || 0}`; }).join(',');
    return `${ex.active}:${ex.sessionId}:${ex.topic}:${ex.questionCount}:${(ex.msgs || []).length}:${ls}:${JSON.stringify(b?.roster || {}).length}:${rs}`;
  } catch {
    return '';
  }
}

function formatAgo(ts) {
  if (!ts) return 'Sin entrar aún';
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 35) return 'En línea ahora';
  if (sec < 60) return `hace ${sec} s`;
  const min = Math.round(sec / 60);
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.round(min / 60)} h`;
}

function buildRows(ignoreFilter = false) {
  const now = Date.now();
  const list = (!ignoreFilter && gradeFilter !== 'ALL' && RESIDENTS_BY_GRADE[gradeFilter])
    ? RESIDENTS_BY_GRADE[gradeFilter]
    : ALL_RESIDENTS;
  return list.map((meta) => {
    const r = board.residents?.[meta.id] || null;
    const lastSeen = Number(r?.lastSeen) || 0;
    const isOnline = lastSeen > 0 && (now - lastSeen) < 90000;
    const hasJoined = lastSeen > 0;
    const state = !hasJoined
      ? 'sin_entrar'
      : r.locked || r.state === 'bloqueado_trampa'
        ? 'bloqueado_trampa'
        : r.state || 'navegando';
    return {
      ...meta,
      hasJoined,
      isOnline,
      lastSeen,
      lastSeenLabel: formatAgo(lastSeen),
      state,
      section: r?.section || 'En espera',
      qIndex: r?.qIndex || 0,
      qTotal: r?.qTotal || laneEx(meta.grade).questionCount || 15,
      answered: r?.answered || 0,
      strikes: r?.strikes || 0,
      locked: Boolean(r?.locked),
      strikeLog: Array.isArray(r?.strikeLog) ? r.strikeLog : [],
      events: Array.isArray(r?.events) ? r.events : [],
      browser: r?.browser || null,
      scorePct: r?.scorePct ?? null,
      missTopics: Array.isArray(r?.missTopics) ? r.missTopics : [],
      correct: r?.correct || 0,
      total: r?.total || laneEx(meta.grade).questionCount || 15,
      submittedAt: r?.submittedAt || 0,
    };
  });
}

export function cohort() {
  return buildRows(true).map((r) => ({
    id: r.id,
    name: r.name,
    grade: r.grade || 'R2',
    avance: r.scorePct ?? 0,
    weeks: [0, 0, 0, 0, 0, 0, 0, 0],
    topics: {},
    st: {
      key: r.locked ? 'riesgo' : r.hasJoined ? 'ok' : 'atencion',
      label: r.locked ? 'Bloqueado' : r.hasJoined ? 'Conectado' : 'Pendiente',
    },
  }));
}

function stateBadgeHTML(r) {
  if (r.state === 'sin_entrar') {
    return `<span class="ads-badge is-atencion">Sin entrar aún</span>`;
  }
  if (r.state === 'bloqueado_trampa') {
    return `<span class="ads-badge is-riesgo">Bloqueado (${r.strikes} ${r.strikes === 1 ? 'salida' : 'salidas'})</span>`;
  }
  if (r.state === 'entregado') {
    return `<span class="ads-badge is-ok">Entregado · ${r.scorePct ?? 0}%</span>`;
  }
  if (r.state === 'en_examen' || laneEx(r.grade).active) {
    return `<span class="ads-badge is-ok">En examen (${r.answered}/${r.qTotal})</span>`;
  }
  return `<span class="ads-badge is-ok">Navegando · ${esc(r.section)}</span>`;
}

const fmtS = (s) => (s < 10 ? `${Math.round(s * 10) / 10} s` : `${Math.round(s)} s`);
const KIND_TXT = { salida: 'salió', recarga: 'recargó/cerró', parpadeo: 'parpadeo', interrupcion: 'interrupción', cambio: 'cambio', pestana: 'pestaña' };

function eventText(e) {
  if (e.k === 'cambio') {
    const what = e.from ? 'cambió su respuesta' : 'contestó';
    return `${e.ref || 'salida'} y ${what} en P${e.q}`;
  }
  if (e.k === 'pestana') return `P${e.q} · ${fmtS(e.s)} · cambió de pestaña (modo prueba, no cuenta)`;
  if (e.k === 'interrupcion') return `P${e.q} · ${fmtS(e.s)} · ${e.why || 'interrupción'}`;
  return `P${e.q} · ${fmtS(e.s)}${e.k === 'recarga' ? ' (recargó/cerró)' : ''}`;
}

function browserChipHTML(r) {
  if (!r.browser) return '<span class="bo-browser-chip is-none">Navegador: —</span>';
  const ok = Boolean(r.browser.allowed);
  return `<span class="bo-browser-chip ${ok ? 'is-ok' : 'is-bad'}" title="${esc(r.browser.reason || '')}">${esc(r.browser.label)}${ok ? '' : ' · No permitido'}</span>`;
}

function antiCheatHTML(r) {
  const exits = r.events.filter((e) => e.k === 'salida' || e.k === 'recarga');
  const blinks = r.events.filter((e) => e.k === 'parpadeo');
  const ints = r.events.filter((e) => e.k === 'interrupcion');
  const changes = r.events.filter((e) => e.k === 'cambio' || e.k === 'pestana');
  const longest = exits.reduce((m, e) => (!m || e.s > m.s ? e : m), null);
  const parts = [];
  parts.push(exits.length === 0
    ? '<span class="mono" style="color:#3ccf8e">0 salidas (Limpio)</span>'
    : `<span class="mono" style="color:#ff4b66"><b>${exits.length}</b> ${exits.length === 1 ? 'salida' : 'salidas'}${longest ? ` · más larga ${fmtS(longest.s)} en P${longest.q}` : ''}</span>`);
  const items = [
    ...exits.map((e) => `<li class="is-exit ${e === longest ? 'is-long' : ''}">${esc(eventText(e))}</li>`),
    ...ints.map((e) => `<li class="is-interrupt">${esc(eventText(e))}</li>`),
    ...changes.map((e) => `<li class="is-change">${esc(eventText(e))}</li>`),
  ];
  if (ints.length) parts.push(`<span class="mono" style="color:#e6a700;display:block">${ints.length} ${ints.length === 1 ? 'interrupción' : 'interrupciones'}</span>`);
  if (items.length) parts.push(`<ul class="bo-log">${items.join('')}</ul>`);
  if (blinks.length) parts.push(`<small class="muted mono" style="display:block">${blinks.length} parpadeo${blinks.length === 1 ? '' : 's'} &lt;2 s (no cuentan)</small>`);
  return parts.join('');
}

function downloadCSV(rows, detail = null) {
  const ex = board.exam || {};
  const header = ['Residente', 'Grado', 'Estado', 'Navegador', 'Calificacion (%)', 'Aciertos', 'Total Reactivos', 'Salidas Detectadas', 'Detalle Anti-Trampa', 'Ultima Conexion'];
  if (detail?.content) header.push('Respuestas por pregunta');
  const lines = [header.join(',')];
  const group = gradeFilter !== 'ALL' ? gradeFilter : (ex.targetGrade || 'ALL');
  for (const r of rows) {
    if (group !== 'ALL' && r.grade !== group) continue;
    const logTxt = r.events.filter((e) => e.k !== 'parpadeo').map((e) => `${KIND_TXT[e.k] || e.k} ${eventText(e)}`).join(' | ').replace(/"/g, "'") || 'Limpio';
    const vals = [
      `"${r.name}"`,
      r.grade || 'R2',
      `"${r.state}"`,
      `"${r.browser ? `${r.browser.label}${r.browser.allowed ? '' : ' (NO PERMITIDO)'}` : ''}"`,
      r.scorePct != null ? r.scorePct : '',
      r.state === 'entregado' ? r.correct : r.answered,
      r.qTotal,
      r.strikes,
      `"${logTxt}"`,
      `"${r.lastSeenLabel}"`,
    ];
    if (detail?.content) {
      const picks = detail.picks?.[r.id] || [];
      const cell = (s) => String(s || '').replace(/\s+/g, ' ').replace(/"/g, "'").trim();
      vals.push(`"${detail.content.questions.map((q, i) => `P${i + 1}: ${picks[i] == null ? 'sin contestar' : `${cell(q.options[picks[i]])} ${picks[i] === q.answer ? 'correcta' : 'incorrecta'}`}`).join(' | ')}"`);
    }
    lines.push(vals.join(','));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `examen-${group === 'ALL' ? 'r1-r4' : group.toLowerCase()}-${ex.topic || 'general'}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Por defecto: si hay examen cargado, se usa ese
function useCustomSource(ex) {
  if (ex.active) return ex.source === 'custom';
  return Boolean(ex.custom) && formDraft.source !== 'banco';
}

function fmtTime(ts) {
  if (!ts) return '';
  try { return new Date(ts).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

// Imagen de pregunta: se reduce en el navegador (JPEG, máx. 1400 px) antes de subirla
function readAsDataURL(file) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(file); });
}
async function compressImage(src) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  for (const [max, q] of [[1400, 0.84], [1100, 0.78], [900, 0.72], [700, 0.66]]) {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    const out = c.toDataURL('image/jpeg', q);
    if (out.length < 380000) return out;
  }
  throw new Error('La imagen es demasiado grande');
}

function importEditorHTML() {
  const d = importDraft;
  const missing = d.questions.filter((q) => !(q.answer >= 0)).length;
  return `
    <div class="bo-import-editor" data-bo-import>
      <label class="bo-field">
        <span class="mono">Título del examen</span>
        <input class="input" data-bo-imp="title" value="${esc(d.title)}" maxlength="80" />
      </label>
      <p class="mono bo-import-summary ${missing ? 'is-bad' : 'is-ok'}">
        ${d.questions.length} preguntas leídas · ${missing ? `<b>${missing} sin respuesta correcta</b> — tóquela abajo` : 'todas tienen respuesta correcta'}
      </p>
      ${d.globalKey ? `<p class="mono bo-import-summary is-ok">Clave global detectada: inciso ${esc(d.globalKey)}</p>` : ''}
      ${missing ? `<div class="bo-import-actions"><button type="button" class="btn btn-sm btn-ghost" data-bo-act="import-fill-a">Marcar A como correcta en las ${missing} que faltan</button></div>` : ''}
      ${d.warnings.length ? `<ul class="bo-import-warn mono">${d.warnings.slice(0, 6).map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
      <ol class="bo-import-list">
        ${d.questions.map((q, qi) => `
          <li class="bo-import-q ${q.answer >= 0 ? '' : 'is-missing'}">
            <div class="bo-import-qhead mono">
              <span>Pregunta ${qi + 1}${q.answerFrom ? ` · respuesta por ${esc(q.answerFrom)}` : ''}</span>
              <button type="button" class="btn btn-sm btn-ghost" data-bo-imp-del="${qi}">Quitar</button>
            </div>
            <textarea class="input" rows="3" data-bo-imp="stem" data-q="${qi}">${esc(q.stem)}</textarea>
            ${q.imgData || q.img ? `<figure class="bo-imp-img"><img src="${q.imgData ? esc(q.imgData) : `/api/examen?img=${esc(q.img)}`}" alt="Imagen de la pregunta ${qi + 1}"><figcaption><span>Imagen de la pregunta</span><button type="button" class="btn btn-sm btn-ghost" data-bo-imp-imgdel="${qi}">Quitar imagen</button></figcaption></figure>`
              : `<label class="bo-imp-addimg"><span>＋ Agregar imagen (radiografía, foto clínica, TAC…)</span><input type="file" accept="image/*" data-bo-imp-img="${qi}" hidden></label>`}
            ${q.options.map((o, oi) => `
              <div class="bo-import-opt ${q.answer === oi ? 'is-correct' : ''}">
                <button type="button" class="bo-import-pick" aria-pressed="${q.answer === oi}" data-bo-imp-pick="${qi}:${oi}" aria-label="Marcar ${OPTION_LETTERS[oi]} como correcta">${OPTION_LETTERS[oi]}</button>
                <input class="input" data-bo-imp="opt" data-q="${qi}" data-o="${oi}" value="${esc(o)}" />
              </div>`).join('')}
          </li>`).join('')}
      </ol>
      <div class="bo-import-actions">
        <button type="button" class="btn btn-ghost" data-bo-act="import-cancel">Cancelar</button>
        <button type="button" class="btn btn-glow" data-bo-act="import-save" ${!d.questions.length || importBusy ? 'disabled' : ''}>${importBusy ? 'Guardando…' : `Guardar examen (${d.questions.length} preguntas)`}</button>
      </div>
    </div>`;
}

function customExamCardHTML(ex) {
  const c = ex.custom;
  let body;
  if (importDraft) {
    body = importEditorHTML();
  } else if (c) {
    body = `
      <div class="bo-import-loaded">
        <p><b>${esc(c.title)}</b> · ${c.count} preguntas</p>
        <p class="mono muted">Cargado ${esc(fmtTime(c.uploadedAt))}${c.device ? ` desde ${esc(c.device)}` : ''} · guardado cifrado</p>
        <div class="bo-import-actions">
          <button type="button" class="btn btn-sm btn-ghost" data-bo-act="import-edit" ${ex.active ? 'disabled' : ''}>Revisar / editar</button>
          <button type="button" class="btn btn-sm btn-ghost" data-bo-act="import-clear" ${ex.active && ex.source === 'custom' ? 'disabled' : ''}>Borrar examen</button>
        </div>
      </div>`;
  } else {
    body = `
      <div class="bo-import-empty" data-bo-import>
        <p class="muted">Sube el Word (.docx) con sus preguntas. La respuesta correcta se detecta si el inciso está en <b>negritas</b> o con una marca al lado, si hay una línea «Respuesta: C», una hoja de respuestas al final («1-A, 2-C») o una nota como «la respuesta correcta es siempre el inciso A». Antes de guardar podrá revisar y corregir todo.</p>
        <label class="btn btn-glow bo-file-btn">
          ${importBusy ? 'Leyendo…' : 'Elegir archivo Word (.docx)'}
          <input type="file" accept=".docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" data-bo-imp-file hidden />
        </label>
        <button type="button" class="btn btn-sm btn-ghost" data-bo-act="import-paste-toggle">${pasteOpen ? 'Ocultar' : 'o pegar el texto'}</button>
        ${pasteOpen ? `
          <textarea class="input bo-paste" rows="8" data-bo-imp-paste placeholder="1. Enunciado…&#10;A) …&#10;B) …&#10;C) …&#10;D) …&#10;Respuesta: B"></textarea>
          <button type="button" class="btn btn-sm btn-glow" data-bo-act="import-paste-read">Leer texto</button>` : ''}
      </div>`;
  }
  return `
  <section class="card bo-control-card bo-import-card">
    <div class="ads-sec-head">
      <div>
        <p class="mono ads-kicker">Preguntas de la Dra. Hernández ${gradeFilter === 'ALL' ? 'para R1–R4' : `solo para ${gradeFilter}`}</p>
        <h2>Subir examen (Word)</h2>
      </div>
    </div>
    ${body}
  </section>`;
}

function resultsHTML(rowId) {
  const data = resultsData;
  if (!data) return '<p class="muted mono">Cargando respuestas…</p>';
  const g = ALL_RESIDENTS.find((x) => x.id === rowId)?.grade;
  const content = data.contents?.[g] || data.content;
  const picks = data.picks?.[rowId];
  if (!content) return '<p class="muted mono">El detalle por pregunta solo está disponible con un examen cargado (Word).</p>';
  if (!picks) return '<p class="muted mono">Aún no hay respuestas de este residente.</p>';
  return `<ol class="bo-results-list">${content.questions.map((q, i) => {
    const p = picks[i];
    const ok = p === q.answer;
    const st = p == null ? 'is-none' : ok ? 'is-ok' : 'is-bad';
    return `<li class="${st}">
      <div class="bo-res-q"><b class="mono">P${i + 1}</b> ${esc(String(q.stem || '').replace(/\s+/g, ' ').slice(0, 160))}${String(q.stem || '').length > 160 ? '…' : ''}</div>
      <div class="bo-res-a">${p == null ? '<span class="mono">Sin contestar</span>' : `<span class="bo-res-tag">${ok ? 'Correcta' : 'Incorrecta'}</span> Eligió: «${esc(q.options[p])}»`}</div>
      ${p != null && !ok ? `<div class="bo-res-c">Respuesta correcta: «${esc(q.options[q.answer])}»</div>` : ''}
      <button type="button" class="btn btn-sm btn-ghost bo-res-frag" data-bo-frag="${i}">Ver en la app</button>
    </li>`;
  }).join('')}</ol>
    <p class="muted">Los temas de repaso se basan en el Tratado de Cirugía General y en Schwartz · Principios de Cirugía.</p>`;
}

/* ------------------------------------------------------------------
   Sala de control · monitoreo en vivo en placas compactas
   ------------------------------------------------------------------ */
let openCardId = null;
// Las animaciones de entrada solo corren justo después de cambiar de sección o módulo.
let enterUntil = Date.now() + 1800;

/* ---------- Alerta de salida de pantalla ----------
   En cada consulta se comparan las salidas de cada residente con las anteriores.
   Una salida nueva (o un bloqueo, o perder la señal en pleno examen) dispara un aviso
   grande con sonido y resalta su tarjeta en la vista panorámica unos segundos. */
const exitSeen = new Map();
const freshExit = new Map();
let exitPrimed = false;
const FRESH_MS = 12000;
function detectExits(rows, ex) {
  const hits = [];
  for (const r of rows) {
    const { st, exits } = rosterState(r, ex);
    const prev = exitSeen.get(r.id);
    const cur = { exits, st };
    exitSeen.set(r.id, cur);
    if (!exitPrimed || !prev) continue;
    if (st === 'locked' && prev.st !== 'locked') hits.push({ r, why: exits ? `Se bloqueó tras ${exits} ${exits === 1 ? 'salida' : 'salidas'} de la pantalla` : 'Bloqueado por el candado anti-trampa', kind: 'lock' });
    else if (exits > prev.exits) hits.push({ r, why: `${exits} ${exits === 1 ? 'salida' : 'salidas'} de pantalla`, kind: 'exit' });
    else if (st === 'out' && prev.st !== 'out') hits.push({ r, why: 'Perdió la señal durante el examen', kind: 'out' });
  }
  exitPrimed = true;
  if (!hits.length) return;
  const now = Date.now();
  hits.forEach((h) => freshExit.set(h.r.id, now));
  boSfx('exitAlert', hits.some((h) => h.kind === 'lock') ? 'lock' : 'exit');
  showExitAlert(hits);
}
const ALERT_INK = { R1: '#3d5f86', R2: '#3f7a5c', R3: '#a8741a', R4: '#8e2440' };
const ALERT_ICON = {
  exit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.4-6 9-6 9 6 9 6-3.4 6-9 6-9-6-9-6z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 19.5 19.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10.2 16.4a3 3 0 0 1 3.6 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M4 4l16 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
const ALERT_KICK = { exit: 'Salió de la pantalla', lock: 'Examen bloqueado', out: 'Sin señal' };
// Aviso de salida o bloqueo: tarjeta de papel con el residente, qué pasó y qué hacer
function showExitAlert(hits) {
  let stack = document.querySelector('.anf-alert-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'anf-alert-stack';
    stack.setAttribute('role', 'alert');
    stack.setAttribute('aria-live', 'assertive');
    document.body.appendChild(stack);
  }
  const worst = hits.some((h) => h.kind === 'lock') ? 'lock' : 'exit';
  const flash = document.createElement('div');
  flash.className = `anf-alert-flash is-${worst}`;
  document.body.appendChild(flash);
  setTimeout(() => flash.remove(), 1600);
  for (const h of hits.slice(0, 4)) {
    stack.querySelectorAll(`[data-alert-rid="${CSS.escape(h.r.id)}"]`).forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = `anf-alert is-${h.kind}`;
    el.dataset.alertRid = h.r.id;
    el.style.setProperty('--g', ALERT_INK[h.r.grade] || '#8e2440');
    const q = Math.min(h.r.qTotal || 0, (h.r.qIndex || 0) + 1);
    el.innerHTML = `<span class="anf-alert-ava"><span>${esc(h.r.ini)}</span><i>${ALERT_ICON[h.kind] || ALERT_ICON.exit}</i></span>
      <span class="anf-alert-txt">
        <small>${ALERT_KICK[h.kind] || 'Aviso'}<em>${esc(h.r.grade)}${q ? ` · pregunta ${q}` : ''}</em></small>
        <b>${esc(h.r.name)}</b>
        <span>${esc(h.why)}</span>
        <span class="anf-alert-acts">
          <button type="button" data-alert-mirror>Ver su pantalla</button>
          ${h.kind === 'lock' ? '<button type="button" class="is-pri" data-alert-unlock>Desbloquear</button>' : ''}
        </span>
      </span>
      <button type="button" class="anf-alert-x" aria-label="Cerrar aviso"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>
      <i class="anf-alert-timer" aria-hidden="true"></i>`;
    const close = () => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 450); };
    el.querySelector('.anf-alert-x').addEventListener('click', close);
    // Los botones usan los mismos controles del tablero (si la fila está a la vista)
    const proxy = (sel) => { const t = document.querySelector(`#view ${sel}`); if (t) { t.click(); close(); } else toast('Abra «Durante el examen» para atenderlo'); };
    el.querySelector('[data-alert-mirror]').addEventListener('click', () => proxy(`[data-bo-mirror="${CSS.escape(h.r.id)}"]`));
    el.querySelector('[data-alert-unlock]')?.addEventListener('click', () => proxy(`[data-bo-unlock="${CSS.escape(h.r.id)}"]`));
    let left = 10000;
    let since = Date.now();
    let timer = setTimeout(close, left);
    el.addEventListener('mouseenter', () => { clearTimeout(timer); left -= Date.now() - since; el.classList.add('is-held'); });
    el.addEventListener('mouseleave', () => { since = Date.now(); timer = setTimeout(close, Math.max(1500, left)); el.classList.remove('is-held'); });
    stack.prepend(el);
  }
  while (stack.children.length > 4) stack.lastElementChild.remove();
}

const ST_LABEL = {
  idle: 'Sin entrar', nav: 'En línea', exam: 'Contestando', done: 'Terminó', out: 'Fuera de pantalla', locked: 'Bloqueado',
};

function rosterState(r, ex) {
  const exits = r.events.filter((e) => e.k === 'salida' || e.k === 'recarga').length || r.strikes || 0;
  const now = Date.now();
  const lx = board.exams?.[r.grade] || ex;
  const inExam = r.state === 'en_examen' || (lx.active && (!lx.targetGrade || lx.targetGrade === 'ALL' || lx.targetGrade === r.grade)
    && r.hasJoined && r.state !== 'entregado' && r.state !== 'bloqueado_trampa');
  let st = 'nav';
  if (r.state === 'sin_entrar') st = 'idle';
  else if (r.state === 'entregado') st = 'done';
  else if (r.state === 'bloqueado_trampa') st = 'locked';
  else if (inExam) st = r.lastSeen && now - r.lastSeen > 12000 ? 'out' : 'exam';
  else if (!r.isOnline) st = 'idle';
  const q = Math.min(r.qTotal, (r.qIndex || 0) + 1);
  const pct = r.qTotal ? Math.round((r.answered / r.qTotal) * 100) : 0;
  return { st, exits, q, pct };
}

function rosterCardHTML(r, ex, idx) {
  const { st, exits, q, pct } = rosterState(r, ex);
  let qTxt;
  if (st === 'done') qTxt = r.scorePct != null ? `${r.scorePct}%` : 'Terminó';
  else if (st === 'exam' || st === 'out' || st === 'locked') qTxt = `P ${q}/${r.qTotal}`;
  else if (st === 'nav') qTxt = esc(r.section || 'Explorando');
  else qTxt = '—';
  const open = openCardId === r.id;
  const fresh = Date.now() - (freshExit.get(r.id) || 0) < FRESH_MS;
  const cls = [`s-${st}`, exits ? 'has-exits' : '', open ? 'is-open' : '', fresh ? 'is-newexit' : ''].join(' ');
  ex = board.exams?.[r.grade] || ex;
  return `
    <article class="bo-rc ${cls}" role="listitem" style="--i:${idx};--p:${pct}">
      <button type="button" class="bo-rc-main" data-bo-card="${esc(r.id)}" aria-expanded="${open}" aria-label="${esc(r.name)} · ${ST_LABEL[st]}">
        <span class="bo-rc-top">
          <span class="bo-rc-ini" aria-hidden="true">${esc(r.ini)}</span>
          <span class="bo-rc-id"><b>${esc(r.name)}</b><small class="mono">${esc(r.grade)} · #${esc(r.num)}</small></span>
        </span>
        <span class="bo-rc-mid mono">
          <span class="bo-rc-q">${qTxt}</span>
          <span class="bo-rc-ex" title="Salidas de pantalla">${exits} ${exits === 1 ? 'salida' : 'salidas'}</span>
        </span>
        <span class="bo-rc-bar" aria-hidden="true"><i></i></span>
        <span class="bo-rc-state mono">${ST_LABEL[st]}</span>
      </button>
      ${open ? `
      <div class="bo-rc-more">
        <div class="bo-rc-row">${stateBadgeHTML(r)} ${r.hasJoined ? browserChipHTML(r) : ''}</div>
        <div class="bo-rc-row mono muted">Última señal: ${esc(r.lastSeenLabel)} · ${esc(r.tema)}</div>
        <div class="bo-rc-row">${antiCheatHTML(r)}</div>
        ${r.state === 'entregado' && r.missTopics?.length ? `<div class="bo-rc-row bo-rc-miss"><span class="mono">Temas a repasar</span><ul>${r.missTopics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
        <div class="bo-rc-actions">
          ${r.locked ? `<button type="button" class="btn btn-sm btn-glow" data-bo-unlock="${esc(r.id)}">Desbloquear</button>` : ''}
          ${r.state === 'entregado' && !ex.released?.[r.id] ? `<button type="button" class="btn btn-sm btn-ghost" data-bo-unlock="${esc(r.id)}" data-bo-release>Liberar sesión cerrada</button>` : ''}
          ${r.hasJoined && r.state !== 'entregado' && ex.active ? `<button type="button" class="btn btn-sm btn-ghost" data-bo-finish="${esc(r.id)}">Calificar así</button>` : ''}
          ${r.hasJoined && ex.source === 'custom' ? `<button type="button" class="btn btn-sm btn-ghost" data-bo-results="${esc(r.id)}">${resultsOpenFor === r.id ? 'Ocultar respuestas' : 'Ver respuestas'}</button>` : ''}
        </div>
        ${resultsOpenFor === r.id ? `<div class="bo-results">${resultsHTML(r.id)}</div>` : ''}
      </div>` : ''}
    </article>`;
}

function controlRoomHTML(rows, ex) {
  const states = rows.map((r) => rosterState(r, ex));
  const total = rows.length;
  const online = states.filter((x) => x.st !== 'idle').length;
  const answering = states.filter((x) => x.st === 'exam').length;
  const done = states.filter((x) => x.st === 'done').length;
  const alerts = states.filter((x) => x.st === 'out' || x.st === 'locked').length + states.reduce((a, x) => a + (x.st === 'exam' && x.exits ? 1 : 0), 0);
  const stat = (n, of, label, cls) => `<div class="bo-ctl-stat ${cls}"><b class="mono">${n}${of != null ? `<small>/${of}</small>` : ''}</b><span class="mono">${label}</span></div>`;
  return `
  <section class="card bo-ctl ${ex.active ? 'is-live' : ''}">
    <header class="bo-ctl-head">
      <div class="bo-ctl-title">
        <span class="mono bo-ctl-kicker">${ex.active ? 'Sala de control, examen en curso' : 'Sala de control, en espera'}</span>
        <h2>Monitoreo en vivo</h2>
        <span class="mono muted bo-ctl-hint">Toca una placa para ver detalles</span>
      </div>
      <div class="bo-ctl-stats">
        ${stat(online, total, 'CONECTADOS', 'is-cyan')}
        ${stat(answering, null, 'CONTESTANDO', 'is-green')}
        ${stat(done, null, 'TERMINADOS', 'is-blue')}
        ${stat(alerts, null, 'ALERTAS', alerts ? 'is-red is-hot' : 'is-red')}
      </div>
    </header>
    <div class="bo-roster" role="list">
      ${rows.map((r, i) => rosterCardHTML(r, ex, i)).join('')}
    </div>
  </section>`;
}

/* ------------------------------------------------------------------
   Vista panorámica global · todos los residentes en una sola pantalla
   ------------------------------------------------------------------ */
let panoAlertsOnly = false;
const PANO_LABEL = { idle: 'Sin entrar', nav: 'En sala', exam: 'Contestando', out: 'Fuera de pantalla', locked: 'Bloqueado', done: 'Terminó' };
const fmtHMS = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
function panoClockText(ex) {
  if (ex.active && ex.startedAt) return fmtHMS(Date.now() - ex.startedAt);
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}
function panoTileHTML(r, ex) {
  const { st, exits, pct } = rosterState(r, ex);
  const alert = st === 'locked' ? 'red' : st === 'out' ? 'amber' : (st === 'exam' && exits) ? 'warn' : '';
  const fresh = Date.now() - (freshExit.get(r.id) || 0) < FRESH_MS;
  const live = ['exam', 'out', 'locked'].includes(st);
  return `<button type="button" class="nx-film bo-pano-tile s-${st} ${alert ? `is-${alert}` : ''}${fresh ? ' is-newexit' : ''}" data-bo-pano="${esc(r.id)}"${live ? ` data-bo-live="1" title="Ver en vivo a ${esc(r.short || r.name)}"` : ''}>
    ${live ? '<span class="bo-pano-eye" aria-hidden="true">Ver en vivo</span>' : ''}
    ${fresh ? '<span class="bo-pano-flag">Salió de la pantalla</span>' : ''}
    <span class="bo-pano-top"><b class="mono">${esc(r.grade)} · #${esc(r.num)}</b> <span>${esc(r.short || r.name)}</span></span>
    <span class="mono">${PANO_LABEL[st]}${exits ? ` · ${exits} ${exits === 1 ? 'salida' : 'salidas'}` : ''}</span>
    ${st === 'idle' ? '' : `<span class="mono">${r.answered}/${r.qTotal} contestadas</span>
      <progress class="nx-progress" max="100" value="${pct}" aria-label="Preguntas contestadas"></progress>`}
  </button>`;
}

function panoramaHTML(rows, ex) {
  const states = rows.map((r) => ({ r, s: rosterState(r, ex) }));
  const joined = states.filter((x) => x.s.st !== 'idle').length;
  const inExam = states.filter((x) => x.s.st === 'exam' || x.s.st === 'out').length;
  const alerts = states.filter((x) => x.s.st === 'out' || x.s.st === 'locked').length;
  const shown = panoAlertsOnly ? states.filter((x) => ['out', 'locked'].includes(x.s.st) || (x.s.st === 'exam' && x.s.exits)) : states;
  const group = gradeFilter === 'ALL' ? 'grupo R1–R4' : `grupo ${gradeFilter}`;
  return `<section class="bo-pano ${ex.active ? 'is-live' : ''}">
    <header class="bo-pano-head">
      <div class="bo-pano-title">

        <h2>Monitoreo en vivo, evaluación global de ${group}</h2>
      </div>
      <div class="bo-pano-sum">
        <b>${ex.active ? 'Examen en curso' : 'Sala de espera'}</b>
        <span class="mono"><em>${ex.active ? inExam : joined}</em> ${ex.active ? 'en examen' : 'conectados'}, <em class="${alerts ? 'is-red' : ''}">${alerts}</em> ${alerts === 1 ? 'alerta' : 'alertas'}</span>
      </div>
      <div class="bo-pano-clockbox">
        <span class="bo-pano-clock mono" data-pano-clock>${panoClockText(ex)}</span>
        <small class="mono">${ex.active && ex.startedAt ? 'Tiempo transcurrido' : 'Hora local'}</small>
      </div>
    </header>
    <div class="bo-pano-grid" role="list">
      ${shown.length ? shown.map((x) => panoTileHTML(x.r, ex)).join('') : '<p class="bo-pano-empty mono">Sin alertas: todo en orden</p>'}
    </div>
    <footer class="bo-pano-foot-bar mono">
      <button type="button" class="nx-btn ${panoAlertsOnly ? 'is-on' : ''}" data-bo-pano-filter>${panoAlertsOnly ? 'Ver todos' : 'Solo alertas'} <em>[${String(alerts).padStart(2, '0')}]</em></button>
    </footer>
  </section>`;
}

/* ------------------------------------------------------------------
   Menú grande del panel docente · secciones
   ------------------------------------------------------------------ */
const SEC_KEY = 'bo:panel-sec';
// Módulo activo: selector (hub), evaluación/examen (eval) o expediente de residentes (base)
const MODE_KEY = 'bo:panel-mode';
function getMode() { try { const m = sessionStorage.getItem(MODE_KEY); return ['hub', 'eval', 'base'].includes(m) ? m : 'hub'; } catch { return 'hub'; } }
function setMode(m) { try { sessionStorage.setItem(MODE_KEY, m); } catch {} }
const SECTIONS = [
  { id: 'panorama', title: 'Vista panorámica', sub: 'Todos los residentes en una sola pantalla', c: '#6fe3e0' },
  { id: 'stats', title: 'Estadísticas', sub: 'Promedio del grupo y qué contestó cada pregunta', c: 'var(--cyan)' },
  { id: 'progreso', title: 'Progreso', sub: 'En qué pregunta va cada residente, en vivo', c: '#3ccf8e' },
  { id: 'ranking', title: 'Ranking', sub: 'Podio y clasificación del grupo', c: '#ffc857' },
  { id: 'perfiles', title: 'Residentes', sub: 'Detalle, respuestas y temas de cada residente', c: '#8ab4ff' },
  { id: 'vigilancia', title: 'Vigilancia en vivo', sub: 'Salidas de pantalla, interrupciones y bloqueos', c: 'var(--crimson)' },
  { id: 'mensajes', title: 'Mensajes y alertas', sub: 'Escriba a todos o a un residente', c: '#c38bff' },
  { id: 'consola', title: 'Consola de examen', sub: 'Subir examen (Word), configurar y lanzar', c: '#ff8a5c' },
];
const secById = (id) => SECTIONS.find((x) => x.id === id) || null;
function getSec() {
  try { const v = sessionStorage.getItem(SEC_KEY); return secById(v) ? v : 'inicio'; } catch { return 'inicio'; }
}
function setSec(v) {
  try { sessionStorage.setItem(SEC_KEY, v); } catch {}
}

let msgDraft = { to: 'all', kind: 'mensaje', text: '' };
let msgBusy = false;
const MSG_TEMPLATES = [
  'Quedan 5 minutos: revisen sus respuestas.',
  'Regresen a la pantalla del examen, por favor.',
  'Pueden entregar cuando terminen.',
  'Todo en orden, sigan contestando.',
];

const MENU_GROUPS = [
  { step: '01', title: 'Preparar', hint: 'Antes de empezar', ids: ['consola', 'mensajes'] },
  { step: '02', title: 'En vivo', hint: 'Mientras contestan', ids: ['panorama', 'progreso', 'vigilancia', 'perfiles'] },
  { step: '03', title: 'Resultados', hint: 'Al terminar', ids: ['stats', 'ranking'] },
];
// Qué hace cada sección, en palabras simples
const MENU_HOW = {
  consola: 'Suba el examen en Word, elija el grado y lance el examen.',
  mensajes: 'Mande un aviso o una alerta a todos o a un residente.',
  panorama: 'Todos los residentes en una sola pantalla, con alertas en vivo.',
  progreso: 'Vea en qué pregunta va cada residente, en tiempo real.',
  vigilancia: 'Quién salió de la pantalla y a quién hay que desbloquear.',
  perfiles: 'Abra la ficha de cada residente: respuestas y temas.',
  stats: 'Promedio del grupo y cómo contestaron cada pregunta.',
  ranking: 'Podio y lugar de cada residente.',
};

// Trazos SVG de cada sección (línea neón, sin relleno)
const NAV_GLYPH = {
  consola: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M12 17v-6m-3 3 3-3 3 3"/>',
  mensajes: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  panorama: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  progreso: '<path d="M4 20V14M10 20V9M16 20V12M22 20V4"/><path d="M2 20h21"/>',
  vigilancia: '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  perfiles: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  stats: '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>',
  ranking: '<path d="M8 21V11h8v10M2 21v-6h6M16 21v-8h6M1 21h22"/><path d="m12 3 1 2 2 .3-1.5 1.4.4 2.1L12 7.8 10.1 8.8l.4-2.1L9 5.3l2-.3z"/>',
};
const navGlyph = (id) => `<svg class="nx-mglyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_GLYPH[id] || ''}</svg>`;
const GROUP_TONE = { '01': 'prep', '02': 'live', '03': 'done' };

function menuHTML(rows, ex) {
  const done = rows.filter((r) => r.state === 'entregado').length;
  const joined = rows.filter((r) => r.hasJoined).length;
  const answering = rows.filter((r) => r.state === 'en_examen').length;
  const alerts = rows.filter((r) => r.state === 'bloqueado_trampa').length;
  const exits = rows.reduce((a, r) => a + r.strikes, 0);
  const prom = done ? Math.round(rows.filter((r) => r.state === 'entregado').reduce((a, r) => a + (r.scorePct || 0), 0) / done) : null;
  const msgs = Array.isArray(ex.msgs) ? ex.msgs.length : 0;
  // Dato grande + etiqueta de cada tarjeta
  const stat = {
    consola: ex.active ? ['EN VIVO', 'examen en curso'] : ex.custom ? [String(ex.custom.count), 'preguntas listas'] : ['—', 'sin examen cargado'],
    mensajes: [String(msgs), msgs === 1 ? 'mensaje enviado' : 'mensajes enviados'],
    panorama: [`${joined}/${rows.length}`, alerts ? `${alerts} alertas activas` : 'vista global'],
    progreso: ex.active ? [String(answering), 'contestando ahora'] : [String(done), 'entregados'],
    vigilancia: alerts ? [String(alerts), alerts === 1 ? 'bloqueado · requiere acción' : 'bloqueados · requieren acción'] : [String(exits), exits === 1 ? 'salida de pantalla' : 'salidas de pantalla'],
    perfiles: [`${joined}/${rows.length}`, 'conectados'],
    stats: prom != null ? [`${prom}%`, 'promedio del grupo'] : ['—', 'aún sin calificaciones'],
    ranking: done ? [String(done), 'calificados'] : ['—', 'aún sin podio'],
  };
  const ratios = { panorama: joined, perfiles: joined, progreso: ex.active ? answering : done, ranking: done };
  const card = (s) => {
    const [value, label] = stat[s.id];
    const attention = s.id === 'vigilancia' && alerts;
    const ratio = ratios[s.id];
    return `<button type="button" class="nx-film nx-mcard${attention ? ' needs-attention' : ''}" data-nx-stagger data-bo-sec="${s.id}">
      <span class="nx-mcard-top">${navGlyph(s.id)}<strong>${s.title}</strong></span>
      <span class="nx-mcard-value">${esc(value)}</span>
      <span class="nx-lbl">${esc(label)}</span>
      ${ratio != null && rows.length ? `<progress class="nx-progress" max="${rows.length}" value="${ratio}" aria-label="${esc(label)}"></progress>` : ''}
      <span class="nx-mcard-copy">${MENU_HOW[s.id] || s.sub}</span>
    </button>`;
  };
  return `<nav class="bo-mgroups" aria-label="Secciones del panel">
    ${MENU_GROUPS.map((g) => `<section class="bo-mgroup" data-tone="${GROUP_TONE[g.step] || ''}" data-count="${g.ids.length}">
      <header class="bo-mgroup-head"><span class="bo-mgroup-step">${g.step}</span><b>${g.title}</b><small>${g.hint}</small></header>
      <div class="bo-mgroup-grid">${g.ids.map((id) => card(secById(id))).join('')}</div>
    </section>`).join('')}
  </nav>`;
}

function messagesHTML(ex) {
  const list = (Array.isArray(ex.msgs) ? ex.msgs : []).slice().reverse();
  const nameOf = (id) => (id === 'all' ? 'Todos' : ALL_RESIDENTS.find((r) => r.id === id)?.name || id);
  const left = 280 - (msgDraft.text || '').length;
  return `<section class="card bo-msg-card" data-bo-msgform>
    <p class="mono ads-kicker">Enviar</p>
    <div class="bo-msg-grid">
      <label class="bo-field"><span class="mono">Para</span>
        <select class="input" data-bo-msg="to">
          <option value="all" ${msgDraft.to === 'all' ? 'selected' : ''}>Todos los residentes (R1–R4)</option>
          ${ALL_RESIDENTS.map((r) => `<option value="${r.id}" ${msgDraft.to === r.id ? 'selected' : ''}>[${esc(r.grade)}] ${esc(r.name)}</option>`).join('')}
        </select>
      </label>
      <div class="bo-field"><span class="mono">Tipo</span>
        <div class="bo-msg-kind" role="radiogroup">
          <button type="button" role="radio" aria-checked="${msgDraft.kind === 'mensaje'}" class="${msgDraft.kind === 'mensaje' ? 'is-on' : ''}" data-bo-msgkind="mensaje">Mensaje<small>Banner arriba</small></button>
          <button type="button" role="radio" aria-checked="${msgDraft.kind === 'alerta'}" class="${msgDraft.kind === 'alerta' ? 'is-on is-alert' : ''}" data-bo-msgkind="alerta">Alerta<small>Ventana + tono suave</small></button>
        </div>
      </div>
    </div>
    <label class="bo-field"><span class="mono">Texto <small class="muted" data-bo-msg-left>${left}</small></span>
      <textarea class="input bo-msg-text" rows="3" maxlength="280" placeholder="Escriba su mensaje…" data-bo-msg="text">${esc(msgDraft.text || '')}</textarea>
    </label>
    <div class="bo-msg-tpl">${MSG_TEMPLATES.map((x, i) => `<button type="button" class="bo-chip" data-bo-msgtpl="${i}">${esc(x)}</button>`).join('')}</div>
    <button type="button" class="btn btn-glow bo-msg-send" data-bo-act="msg-send" ${msgBusy ? 'disabled' : ''}>${msgBusy ? 'Enviando…' : msgDraft.kind === 'alerta' ? 'Enviar alerta' : 'Enviar mensaje'}</button>
  </section>
  <section class="card bo-msg-card">
    <p class="mono ads-kicker">Enviados</p>
    ${list.length ? `<ul class="bo-msg-sent">${list.map((m) => `<li class="${m.kind === 'alerta' ? 'is-alert' : ''}">
      <span class="mono">${m.kind === 'alerta' ? 'Alerta' : 'Mensaje'} ${esc(nameOf(m.to))} · ${esc(fmtClockTime(m.at))}</span>
      <p>${esc(m.text)}</p></li>`).join('')}</ul>` : '<p class="muted mono">Todavía no ha enviado mensajes.</p>'}
  </section>`;
}

function fmtClockTime(ts) {
  try { return new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días,' : h < 19 ? 'Buenas tardes,' : 'Buenas noches,'; };

function hubHTML(rows, ex) {
  const joined = rows.filter((r) => r.hasJoined).length;
  const done = rows.filter((r) => r.state === 'entregado').length;
  const alerts = rows.filter((r) => r.state === 'bloqueado_trampa').length + rows.filter((r) => r.strikes > 0).length;
  const b = baseTeaser();
  const anyLive = liveLanes().length;
  const evalLine = anyLive ? `Examen en curso · ${esc(ex.topicLabel || '')}` : (ex.ended || done) ? `Examen terminado · toque para ver las generalidades` : 'Listo para preparar un examen';
  return `<section class="bx-hub" aria-label="Módulos del panel">
    <button type="button" class="bx-door is-eval${ex.active ? ' is-live' : ''}" data-bo-mode="eval" data-nx-stagger>
      <span class="bx-door-art">${inkMark('exam', { size: 150, cls: 'ink-door' })}</span>
      <span class="bx-door-num">I</span>
      <span class="bx-door-kick">Modo evaluación</span>
      <strong>Examen en vivo</strong>
      <span class="bx-door-line">${evalLine}</span>
      <span class="bx-door-stats"><span><b>${joined}</b> conectados</span><span><b>${done}</b> entregados</span><span class="${alerts ? 'is-hot' : ''}"><b>${alerts}</b> alertas</span></span>
      <span class="bx-door-copy">1 · Preparar  ·  2 · Ver quién va contestando  ·  3 · Resultados y revisión.</span>
      <span class="bx-door-go">Entrar</span>
    </button>
    <button type="button" class="bx-door is-base" data-bo-mode="base" data-nx-stagger>
      <span class="bx-door-art">${inkMark('folder', { size: 150, cls: 'ink-door' })}</span>
      <span class="bx-door-num">II</span>
      <span class="bx-door-kick">Residentes y estadísticas</span>
      <strong>Expediente del servicio</strong>
      <span class="bx-door-line">Hoy de guardia: grupo ${b.group} · ${b.count} residentes</span>
      <span class="bx-door-stats"><span><b>41</b> residentes</span><span><b>4</b> grados</span><span><b>${b.group}</b> guardia</span></span>
      <span class="bx-door-copy">Próxima exposición: ${esc(b.talk)}</span>
      <span class="bx-door-go">Entrar</span>
    </button>
  </section>`;
}

// Solo con datos de ejemplo: ensayar un examen en vivo con residentes simulados
function demoSimCardHTML() {
  const cur = demoSim();
  return `<section class="anf-simcard" aria-label="Ensayo de examen con datos de ejemplo">
    <div class="anf-simcard-copy">
      <strong>Ensayar un examen en vivo</strong>
      <p>${cur ? `Hay una simulación en curso (${cur.mode === 'R2' ? 'solo R2' : 'R1 a R4'}). Entre a Examen en vivo para seguirla o empiece otra.` : 'Los residentes de ejemplo entran a la sala, contestan, algunos se salen de la pantalla y le escriben. Nada se guarda.'}</p>
    </div>
    <div class="anf-simcard-btns">
      <button type="button" class="nx-btn pri" data-demo-sim="R2">Demo examen solo R2</button>
      <button type="button" class="nx-btn" data-demo-sim="ALL">Demo examen R1–R4</button>
    </div>
  </section>`;
}

/* ---------- Carriles: un examen por grado, al mismo tiempo ---------- */
function laneStatus(g) {
  const lx = board.exams?.[g] || {};
  const rows = (RESIDENTS_BY_GRADE[g] || []).map((m) => board.residents?.[m.id]).filter(Boolean).filter((r) => r.sessionId === lx.sessionId);
  const done = rows.filter((r) => r.state === 'entregado').length;
  const answering = rows.filter((r) => r.state === 'en_examen' || r.state === 'bloqueado_trampa').length;
  const left = lx.active && lx.startedAt ? Math.max(0, lx.startedAt + (lx.durationMin || 20) * 60000 - Date.now()) : 0;
  return { lx, done, answering, left, total: (RESIDENTS_BY_GRADE[g] || []).length };
}

function lanesBarHTML() {
  const live = liveLanes();
  const chip = (g) => {
    if (g === 'ALL') {
      return `<button type="button" class="bx-lane is-all ${gradeFilter === 'ALL' ? 'is-on' : ''}" data-bo-grade="ALL" aria-pressed="${gradeFilter === 'ALL'}">
        <b>Todos</b><small>${live.length ? `${live.length} en vivo` : `${ALL_RESIDENTS.length} residentes`}</small></button>`;
    }
    const { lx, done, answering, total } = laneStatus(g);
    const sub = lx.active ? `${esc(String(lx.topicLabel || 'Examen').slice(0, 26))}` : lx.ended ? 'Cerrado' : `${total} residentes`;
    return `<button type="button" class="bx-lane ${lx.active ? 'is-live' : ''} ${gradeFilter === g ? 'is-on' : ''}" data-g="${g}" data-bo-grade="${g}" aria-pressed="${gradeFilter === g}">
      <b>${g}${lx.active ? '<i class="bx-lane-dot" aria-hidden="true"></i>' : ''}</b><small>${sub}</small>
      ${lx.active ? `<span class="bx-lane-meta">${answering} contestando · ${done} entregados</span>` : ''}
    </button>`;
  };
  return `<div class="bx-lanes" role="group" aria-label="Grado y examen">${['ALL', ...LANES].map(chip).join('')}</div>`;
}

function lanesConsoleHTML() {
  const tile = (g) => {
    const { lx, done, answering, left, total } = laneStatus(g);
    const mm = Math.floor(left / 60000);
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    return `<article class="bx-lane-card ${lx.active ? 'is-live' : ''} ${gradeFilter === g ? 'is-on' : ''}" data-g="${g}">
      <header><b>${g}</b><span>${lx.active ? 'En vivo' : lx.ended ? 'Cerrado' : 'Libre'}</span></header>
      <p class="bx-lane-topic">${lx.active || lx.ended ? esc(lx.topicLabel || 'Examen') : (lx.custom ? `Listo: ${esc(lx.custom.title)}` : 'Sin examen en curso')}</p>
      ${lx.active ? `<div class="bx-lane-nums"><span><b>${answering}</b> contestando</span><span><b>${done}</b>/${total} entregados</span><span><b data-bo-clock="${lx.startedAt + (lx.durationMin || 20) * 60000}">${mm}:${ss}</b> restantes</span></div>
        <progress class="nx-progress" max="${total}" value="${done}"></progress>` : ''}
      <footer>
        ${gradeFilter !== g ? `<button type="button" class="nx-btn" data-bo-grade="${g}">${lx.active ? 'Ver' : 'Preparar'} ${g}</button>` : '<span class="bx-lane-here">Consola abierta abajo</span>'}
        ${lx.active ? `<button type="button" class="nx-btn" data-bo-lane-stop="${g}">Cerrar ${g}</button>` : ''}
      </footer>
    </article>`;
  };
  return `<section class="bx-lanes-console" aria-label="Exámenes por grado">
    <header class="bx-lc-head"><h2>Exámenes por grado</h2><p>Cada grado tiene su propio examen: puede correr uno de R1, otro de R2 y otro de R3 al mismo tiempo. Elija el grado, prepare y lance.</p></header>
    <div class="bx-lc-grid">${LANES.map(tile).join('')}</div>
  </section>`;
}

export function render() {
  const html = renderInner();
  return Date.now() < enterUntil ? html.replace('class="ads-view bo-panel', 'class="ads-view bo-panel is-enter') : html;
}

function renderInner() {
  const mode = getMode();
  const allRows = buildRows(true);
  const allLiveCount = allRows.filter((r) => r.state === 'en_examen').length;
  const allDoneCount = allRows.filter((r) => r.state === 'entregado').length;
  const allAlertCount = allRows.filter((r) => r.state === 'bloqueado_trampa' || r.strikes > 0).length;
  const liveView = getLiveView();

  if (mode === 'base') {
    return baseHTML({
      mode: 'base',
      liveView,
      grade: gradeFilter,
      liveCount: allLiveCount,
      doneCount: allDoneCount,
      alertCount: allAlertCount,
    });
  }
  const rows = buildRows();
  const ex = viewEx();
  const conectados = rows.filter((r) => r.hasJoined).length;
  const navegando = rows.filter((r) => r.hasJoined && r.state === 'navegando').length;
  const enExamen = rows.filter((r) => r.state === 'en_examen').length;
  const entregadosList = rows.filter((r) => r.state === 'entregado');
  const bloqueadosList = rows.filter((r) => r.state === 'bloqueado_trampa');
  const conSalidas = rows.filter((r) => r.strikes > 0).length;
  const withBrowser = rows.filter((r) => r.hasJoined && r.browser);
  const okBrowsers = withBrowser.filter((r) => r.browser.allowed).length;
  const badBrowsers = withBrowser.length - okBrowsers;
  const conInterrupciones = rows.filter((r) => r.events.some((e) => e.k === 'interrupcion')).length;
  const prom = entregadosList.length
    ? Math.round(entregadosList.reduce((a, r) => a + (r.scorePct || 0), 0) / entregadosList.length)
    : 0;

  const sec = getSec();
  const kpisHTML = () => `
  <div class="nx-doc-metrics nx-stats-kpis">
    <div class="nx-film nx-metric">
      <span class="nx-lbl">${gradeFilter === 'ALL' ? 'Residentes conectados' : `${gradeFilter} conectados`}</span>
      <strong>${conectados}<small class="nx-lbl"> / ${rows.length}</small></strong>
      <small class="muted">${navegando} en espera · ${enExamen} contestando</small>
    </div>
    <div class="nx-film nx-metric">
      <span class="nx-lbl">Estado del examen</span>
      <strong>${ex.active ? 'En curso' : 'En espera'}</strong>
      <small class="muted">${ex.active ? `${esc(ex.topicLabel)} · ${ex.questionCount} preg.` : 'Los residentes están en sala de espera'}</small>
    </div>
    <div class="nx-film nx-metric">
      <span class="nx-lbl">Exámenes entregados</span>
      <strong>${entregadosList.length}<small class="nx-lbl"> / ${conectados || rows.length}</small></strong>
      <small class="muted">Promedio actual: ${prom}%</small>
    </div>
    <div class="nx-film nx-metric${bloqueadosList.length ? ' needs-attention' : ''}">
      <span class="nx-lbl">Vigilancia anti-trampa</span>
      <strong>${conSalidas}</strong>
      <small class="muted">${bloqueadosList.length} bloqueados${conInterrupciones ? ` · ${conInterrupciones} interrupciones` : ''}</small>
    </div>
    <div class="nx-film nx-metric${badBrowsers ? ' needs-attention' : ''}">
      <span class="nx-lbl">Navegadores</span>
      <strong>${okBrowsers}<small class="nx-lbl"> / ${withBrowser.length}</small></strong>
      <small class="muted">${okBrowsers} en Safari/Chrome · ${badBrowsers} no ${badBrowsers === 1 ? 'permitido' : 'permitidos'}</small>
    </div>
  </div>`;
  const targetGrade = formDraft.targetGrade || gradeFilter || 'ALL';
  const targetLabel = targetGrade === 'ALL' ? 'TODOS (R1–R4)' : `SOLO ${targetGrade}`;
  const activeTargetLabel = (ex.targetGrade && ex.targetGrade !== 'ALL') ? ex.targetGrade : 'R1–R4';
  const consoleHTML = () => `
  <section class="card bo-control-card">
    <div class="ads-sec-head">
      <div>
        <p class="mono ads-kicker">Configuración y lanzamiento por grado</p>
        <h2>Consola de Mando · Evaluación ${targetGrade === 'ALL' ? 'R1–R4' : targetGrade}</h2>
      </div>
      <div class="bo-control-actions">
        <button type="button" class="btn btn-sm btn-ghost" data-bo-act="reset">Reiniciar sala en cero</button>
      </div>
    </div>

    <div class="bo-config-grid${useCustomSource(ex) ? ' is-4' : ''}">
      <label class="bo-field">
        <span class="mono">Grado a evaluar</span>
        <select class="input" data-bo-cfg="targetGrade">
          <option value="ALL" ${targetGrade === 'ALL' ? 'selected' : ''}>Todos los grados (R1–R4 · ${ALL_RESIDENTS.length})</option>
          <option value="R1" ${targetGrade === 'R1' ? 'selected' : ''}>Solo R1 · Primer Año (${RESIDENTS_BY_GRADE.R1.length})</option>
          <option value="R2" ${targetGrade === 'R2' ? 'selected' : ''}>Solo R2 · Segundo Año (${RESIDENTS_BY_GRADE.R2.length})</option>
          <option value="R3" ${targetGrade === 'R3' ? 'selected' : ''}>Solo R3 · Tercer Año (${RESIDENTS_BY_GRADE.R3.length})</option>
          <option value="R4" ${targetGrade === 'R4' ? 'selected' : ''}>Solo R4 · Cuarto Año (${RESIDENTS_BY_GRADE.R4.length})</option>
        </select>
      </label>
      <label class="bo-field">
        <span class="mono">Preguntas</span>
        <select class="input" data-bo-cfg="source">
          <option value="banco" ${useCustomSource(ex) ? '' : 'selected'}>Banco CALOT (por tema)</option>
          ${ex.custom ? `<option value="custom" ${useCustomSource(ex) ? 'selected' : ''}>${esc(ex.custom.title)} (${ex.custom.count})</option>` : ''}
        </select>
      </label>
      ${useCustomSource(ex) ? '' : `<label class="bo-field">
        <span class="mono">Módulo del examen</span>
        <select class="input" data-bo-cfg="topic">
          ${TOPIC_OPTIONS.map((t) => `<option value="${t.id}" ${formDraft.topic === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}
        </select>
      </label>
      <label class="bo-field">
        <span class="mono">Reactivos</span>
        <select class="input" data-bo-cfg="questionCount">
          ${[10, 15, 20, 25, 30].map((n) => `<option value="${n}" ${Number(formDraft.questionCount) === n ? 'selected' : ''}>${n} preguntas</option>`).join('')}
        </select>
      </label>`}
      <label class="bo-field">
        <span class="mono">Tiempo límite</span>
        <select class="input" data-bo-cfg="durationMin">
          ${[15, 20, 30, 45, 60, 90].map((m) => `<option value="${m}" ${Number(formDraft.durationMin) === m ? 'selected' : ''}>${m} minutos</option>`).join('')}
        </select>
      </label>
      <label class="bo-field">
        <span class="mono">Candado contra salidas</span>
        <select class="input" data-bo-cfg="strictMode">
          <option value="2strikes" ${formDraft.strictMode === '2strikes' ? 'selected' : ''}>Bloquear a la 2.ª salida de pantalla</option>
          <option value="1strike" ${formDraft.strictMode === '1strike' ? 'selected' : ''}>Muerte súbita (bloquear a la 1.ª salida)</option>
          <option value="warn" ${formDraft.strictMode === 'warn' ? 'selected' : ''}>Solo alertar y registrar salidas</option>
        </select>
      </label>
    </div>

    <div class="bo-launch-bar">
      ${!ex.active ? `
        ${(() => { const busy = liveLanes().filter((g) => targetGrade === 'ALL' || g === targetGrade); return busy.length ? `<p class="bx-lane-warn">Ya hay examen en curso en ${busy.join(', ')}. ${targetGrade === 'ALL' ? 'Si lo inicia para todos, se reemplaza.' : ''}</p>` : (liveLanes().length ? `<p class="bx-lane-ok">Corre al mismo tiempo que ${liveLanes().join(', ')} · cada grado tiene su propio examen.</p>` : ''); })()}
        <button type="button" class="btn btn-glow lg bo-launch-btn" data-bo-act="launch">
          INICIAR EXAMEN PARA ${targetLabel}
        </button>
      ` : `
        <p class="bx-lane-ok">El examen de ${activeTargetLabel} está en curso. Vea el avance en el paso 2 · Durante el examen.</p>
        <button type="button" class="btn btn-metal lg" data-bo-act="reopen">
          SUSPENDER EXAMEN (${activeTargetLabel})
        </button>
        <button type="button" class="btn btn-ghost lg" data-bo-act="stop">
          CERRAR EXAMEN DEFINITIVO
        </button>
      `}
    </div>
  </section>`;

  const msgHTMLNow = () => messagesHTML(ex);
  const greetName = isOwner() ? 'Dr. Mario' : 'Dra. Hernández';

  const baseNav = {
    mode,
    liveView,
    baseTab: getTab(),
    grade: gradeFilter,
    liveCount: allLiveCount,
    doneCount: allDoneCount,
    alertCount: allAlertCount,
  };

  if (mode === 'hub') {
    return `
<div class="ads-view bo-panel is-hub">
  ${topbarHTML({ where: 'HGR 72', showHome: false, nav: { ...baseNav, mode: 'hub' } })}
  <header class="anf-hello"><p>${greeting()}</p><h1>${greetName}</h1><span>¿Qué quiere hacer hoy?</span></header>
  ${hubHTML(rows, ex)}
  ${isDemo() ? demoSimCardHTML() : ''}
</div>`;
  }

  // ---------- Módulo de examen: 3 pasos + cambio entre vistas en vivo ----------
  const grades = examGrades();
  const liveG = grades.filter((g) => board.exams[g].active);
  const sig = `${gradeFilter}|${grades.map((g) => `${g}:${board.exams[g].sessionId}:${board.exams[g].active ? 1 : 0}`).join(',')}`;
  if (sig !== stepKey) { stepKey = sig; stepManual = null; reviewId = null; }
  const autoStep = liveG.length ? 'durante' : grades.length ? 'resultados' : 'preparar';
  const step = stepManual || autoStep;
  const examRows = rows.filter((r) => grades.includes(r.grade) && (liveG.length ? liveG.includes(r.grade) || r.state === 'entregado' : true));
  const doneCount = examRows.filter((r) => r.state === 'entregado').length;

  const liveViewBarHTML = () => `
    <nav class="ex-views" aria-label="Cambiar vista durante el examen">
      <span class="ex-views-lbl">Vista en vivo:</span>
      <div class="ex-views-list">
        ${LIVE_VIEWS.map((v) => `
          <button type="button" class="ex-vbtn${liveView === v.id ? ' is-on' : ''}" data-live-view="${v.id}" aria-pressed="${liveView === v.id}" title="${esc(v.hint)}">
            <b>${esc(v.label)}</b>
            ${v.id === 'vigilancia' && conSalidas ? `<em class="is-alert">${conSalidas}</em>` : ''}
          </button>
        `).join('')}
      </div>
    </nav>
  `;

  let body = '';
  if (step === 'preparar') {
    body = `${lanesConsoleHTML()}${customExamCardHTML(ex)}${consoleHTML()}`;
  } else if (step === 'durante') {
    const liveRows = liveG.length ? rows.filter((r) => liveG.includes(r.grade)) : rows;
    const lanesMeta = liveG.map((g) => {
      const lx = board.exams[g];
      return { g, topic: lx.topicLabel || 'Examen', end: lx.startedAt + (lx.durationMin || 20) * 60000 };
    });
    let liveInner = '';
    if (liveView === 'panorama') {
      liveInner = `${msgOpen ? `<div class="ex-msg">${msgHTMLNow()}</div>` : ''}${panoramaHTML(liveRows, ex)}`;
    } else if (liveView === 'red') {
      liveInner = envivoHTML(liveRows, ex, {
        lanes: liveG,
        residentName: (id) => ALL_RESIDENTS.find((x) => x.id === id)?.short || id,
      });
    } else if (liveView === 'matriz') {
      liveInner = `${kpisHTML()}${dashboardSectionHTML('progreso', liveRows, ex, liveResults)}`;
    } else if (liveView === 'tarjetas') {
      liveInner = controlRoomHTML(liveRows, ex);
    } else if (liveView === 'vigilancia') {
      liveInner = `${vigilanceSummaryHTML(liveRows, ex)}${dashboardSectionHTML('vigilancia', liveRows, ex, liveResults)}`;
    } else {
      liveInner = duranteHTML(liveG.length ? liveRows : [], ex, {
        stateOf: (r) => rosterState(r, ex),
        lanes: lanesMeta,
        msgOpen,
        msgHTML: msgHTMLNow(),
      });
    }
    body = `${liveViewBarHTML()}${liveInner}`;
  } else if (step === 'mensajes') {
    body = msgHTMLNow();
  } else {
    const resRows = grades.length ? rows.filter((r) => grades.includes(r.grade)) : rows;
    body = resultadosHTML(resRows, ex, liveResults, {
      gradeOf,
      reviewId,
      reviewHTMLFor: (p) => reviewHTML(p, liveResults, gradeOf),
    });
    if (gradeFilter === 'ALL' && new Set(grades.map((g) => liveResults?.contents?.[g]?.uploadedAt || g)).size > 1) {
      body = `<p class="ex-tip">Hay exámenes distintos por grado: elija el grado arriba para ver el detalle de cada uno.</p>${body}`;
    }
  }

  return `
<div class="ads-view bo-panel is-exam is-step-${step}">
  ${topbarHTML({ where: 'Examen', nav: { ...baseNav, mode: 'eval', step } })}
  <div class="ex-top">
    <div class="ex-grade"><span>Grado</span>${lanesBarHTML()}</div>
    ${stepperHTML(step, { live: examRows.filter((r) => r.state === 'en_examen').length, done: doneCount })}
  </div>
  ${body}
</div>`;
}

function vigilanceSummaryHTML(rows, ex) {
  const blocked = rows.filter((r) => r.state === 'bloqueado_trampa');
  const out = rows.filter((r) => r.strikes > 0);
  const tabs = rows.filter((r) => r.events.some((e) => e.k === 'pestana'));
  const ints = rows.filter((r) => r.events.some((e) => e.k === 'interrupcion'));
  const card = (r, why, cls) => `<li class="${cls}"><b>${esc(r.name)}</b><span class="mono">${why}</span>${r.state === 'bloqueado_trampa' ? `<button type="button" class="btn btn-sm btn-glow" data-bo-unlock="${r.id}">Autorizar reingreso</button>` : ''}</li>`;
  const items = [
    ...blocked.map((r) => card(r, `Bloqueado · ${r.strikes} ${r.strikes === 1 ? 'salida' : 'salidas'} · necesita su autorización`, 'is-blocked')),
    ...out.filter((r) => r.state !== 'bloqueado_trampa').map((r) => card(r, `${r.strikes} salida${r.strikes === 1 ? '' : 's'}`, 'is-out')),
    ...ints.filter((r) => !out.includes(r)).map((r) => card(r, 'Interrupción (Siri, notificación…)', 'is-int')),
    ...tabs.map((r) => card(r, `${r.events.filter((e) => e.k === 'pestana').length} cambio(s) de pestaña · modo prueba, no cuenta`, 'is-test')),
  ];
  return `<section class="card bo-vig">
    <div class="bo-vig-stats">
      <div class="${blocked.length ? 'is-hot' : ''}"><b>${blocked.length}</b><span class="mono">Bloqueados</span></div>
      <div><b>${out.length}</b><span class="mono">Con salidas</span></div>
      <div><b>${ints.length}</b><span class="mono">Interrupciones</span></div>
      <div><b>${rows.filter((r) => r.isOnline).length}</b><span class="mono">En línea</span></div>
    </div>
    ${items.length ? `<ul class="bo-vig-list">${items.join('')}</ul>` : `<p class="muted mono">${ex.active ? 'Nadie ha salido de la pantalla.' : 'Sin incidencias registradas.'}</p>`}
  </section>`;
}

export function mount(root, rerender) {
  const visual = root.querySelector('.bo-panel');
  let nextRender;
  const transitionPanel = (update, options = {}) => {
    update();
    enterUntil = Date.now() + 1800;
    // Conserva ambos cambios si se eligen el grado y la sección durante la misma transición.
    if (!nextRender || options.keepScroll === false) nextRender = options;
    if (nxTransitioning(visual)) return;
    unlockBoSfx();
    nxTransition(visual, () => {
      const { keepScroll = true, after } = nextRender;
      nextRender = null;
      rerender({ keepScroll });
      after?.();
    }, { sound: 'tab', target: () => document.querySelector('#view .bo-panel') });
  };
  const navigateSection = (sec, after) => {
    if (sec !== getSec()) transitionPanel(() => setSec(sec), { keepScroll: false, after });
  };

  const keep = () => {
    if (!root.isConnected || nxTransitioning(visual)) return;
    if (getMode() === 'base') return;
    if (document.activeElement?.closest?.('[data-bo-msgform]') && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    // No redibujar si la doctora tiene abierto un <select> o está editando el examen
    if (document.activeElement && document.activeElement.tagName === 'SELECT') return;
    if (document.activeElement?.closest?.('[data-bo-import]') && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    rerender({ keepScroll: true });
  };

  const pull = async (forceRender = false) => {
    lastPanelPullAt = Date.now();
    try {
      const data = await fetchExamBoard();
      if (data?.exam) {
        const nextSig = boardSig(data);
        const changed = nextSig !== lastSig;
        board = data;
        lastSig = nextSig;
        try { detectExits(buildRows(true), viewEx()); } catch {}
        try { recordExamHistory(board); } catch {}
        let resChanged = false;
        const ex = viewEx();
        // Tablero en vivo: con examen cargado se traen las respuestas de todos cada ~6 s
        const wantResults = examGrades().length > 0 && (liveLanes().length ? (pullCount++ % 2 === 0 || changed) : (!liveResults || changed));
        if (wantResults) {
          try {
            const r = normalizeResults(await adm('results'));
            const sig = JSON.stringify(r?.picks || {});
            if (sig !== liveSig) { liveSig = sig; resChanged = true; }
            liveResults = r;
            try { recordQuestionStats(r, board); } catch {}
          } catch {}
        } else if (!examGrades().length && liveResults) {
          liveResults = null;
          liveSig = '';
          resChanged = true;
        }
        if (changed || forceRender || resChanged) keep();
      }
    } catch {}
  };

  if (Date.now() - lastPanelPullAt >= 3000) pull(true);
  clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (!root.isConnected) { clearInterval(pollTimer); pollTimer = null; return; }
    pull(false);
  }, 3000);

  const rerenderNow = () => rerender({ keepScroll: true });

  // Reloj del tablero (sin redibujar todo el panel)
  clearInterval(clockTimer);
  clockTimer = setInterval(() => {
    if (!root.isConnected) { clearInterval(clockTimer); clockTimer = null; return; }
    const pc = root.querySelector('[data-pano-clock]');
    if (pc) pc.textContent = panoClockText(viewEx());
    root.querySelectorAll('[data-bo-clock]').forEach((el) => {
      const end = Number(el.dataset.boClock) || 0;
      if (!end) return;
      const t = Math.max(0, Math.round((end - Date.now()) / 1000));
      el.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    });
  }, 1000);

  const loadDraft = (parsed, title) => {
    importDraft = {
      title: title || 'Examen departamental',
      questions: parsed.questions.map((q) => ({ ...q, options: [...q.options] })),
      warnings: parsed.warnings || [],
      globalKey: parsed.globalKey || null,
    };
    if (!importDraft.questions.length) {
      toast('No encontré preguntas. Revisa que cada inciso empiece con A), B), C)…');
      importDraft = null;
    }
  };

  root.addEventListener('input', (e) => {
    const mEl = e.target.closest('[data-bo-msg]');
    if (mEl) {
      msgDraft[mEl.dataset.boMsg] = mEl.value;
      const left = root.querySelector('[data-bo-msg-left]');
      if (left) left.textContent = String(280 - (msgDraft.text || '').length);
      return;
    }
    const el = e.target.closest('[data-bo-imp]');
    if (!el || !importDraft) return;
    const kind = el.dataset.boImp;
    if (kind === 'title') importDraft.title = el.value;
    else if (kind === 'stem') importDraft.questions[Number(el.dataset.q)].stem = el.value;
    else if (kind === 'opt') importDraft.questions[Number(el.dataset.q)].options[Number(el.dataset.o)] = el.value;
  });

  root.addEventListener('change', async (e) => {
    const rv = e.target.closest('[data-rv-pick]');
    if (rv) {
      const id = rv.dataset.id;
      const q = Number(rv.dataset.q);
      const pick = rv.value === '' ? null : Number(rv.value);
      rv.disabled = true;
      try {
        const r = await adm('set_pick', { id, q, pick, grade: gradeOf(id) });
        if (liveResults) {
          liveResults.picks = { ...(liveResults.picks || {}), [id]: r.picks };
          liveResults.edits = { ...(liveResults.edits || {}), [id]: r.edits };
        }
        const res = board.residents?.[id];
        if (res) { res.correct = r.correct; if (r.scorePct != null) res.scorePct = r.scorePct; }
        boSfx('confirm');
        toast(r.scorePct != null ? `Respuesta cambiada · nueva calificación ${(r.scorePct / 10).toFixed(1)}` : 'Respuesta cambiada');
        try { recordExamHistory(board); recordQuestionStats(liveResults, board); } catch {}
      } catch { toast('No se pudo cambiar la respuesta'); }
      rerenderNow();
      return;
    }
    if (e.target.matches('[data-bo-section-picker]')) {
      navigateSection(e.target.value);
      return;
    }
    const imgIn = e.target.closest('[data-bo-imp-img]');
    if (imgIn && imgIn.files?.[0] && importDraft) {
      try {
        const data = await compressImage(await readAsDataURL(imgIn.files[0]));
        importDraft.questions[Number(imgIn.dataset.boImpImg)].imgData = data;
        delete importDraft.questions[Number(imgIn.dataset.boImpImg)].img;
      } catch (err) { toast(err?.message || 'No se pudo leer la imagen'); }
      rerenderNow();
      return;
    }
    const fileIn = e.target.closest('[data-bo-imp-file]');
    if (fileIn && fileIn.files?.[0]) {
      const file = fileIn.files[0];
      importBusy = true;
      rerenderNow();
      try {
        const parsed = await parseExamFile(file);
        loadDraft(parsed, file.name.replace(/\.(docx|txt|md)$/i, ''));
      } catch (err) {
        toast(err?.message || 'No se pudo leer el archivo');
      }
      importBusy = false;
      rerenderNow();
      return;
    }
    const mSel = e.target.closest('select[data-bo-msg]');
    if (mSel) { msgDraft[mSel.dataset.boMsg] = mSel.value; return; }
    const sel = e.target.closest('[data-bo-cfg]');
    if (!sel) return;
    const key = sel.dataset.boCfg;
    formDraft[key] = sel.value;
    if (key === 'targetGrade') {
      if (gradeFilter !== sel.value) transitionPanel(() => { gradeFilter = sel.value; });
      return;
    }
    if (key === 'source') rerenderNow();
  });

  const mirrorDeps = { getBoard: () => board, adm };
  envivoMount(root, buildRows());
  mirrorFromHash(mirrorDeps);

  if (!window.__anfEscDrawerWired) {
    window.__anfEscDrawerWired = true;
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && document.documentElement.classList.contains('anf-drawer-open')) {
        setDrawerOpen(false);
        document.querySelector('.anf-drawer')?.classList.remove('is-open');
        const bd = document.querySelector('.anf-drawer-backdrop');
        if (bd) bd.hidden = true;
      }
    });
  }

  // Expediente de residentes: pestañas, calendario, programa, guardias y directorio
  bindBase(root, (opts = {}) => {
    if (opts.transition) transitionPanel(() => {}, { keepScroll: false });
    else rerender({ keepScroll: opts.keepScroll ?? true });
  });

  root.addEventListener('click', async (e) => {
    unlockBoSfx();
    const navBtn = e.target.closest('[data-anf-nav]');
    if (navBtn) {
      const target = navBtn.dataset.anfNav || 'hub';
      boSfx('tab');
      if (window.innerWidth < 1180) setDrawerOpen(false);
      transitionPanel(() => {
        if (target === 'hub') {
          setMode('hub');
        } else if (target.startsWith('base:')) {
          const tab = target.split(':')[1] || 'directorio';
          closeFicha();
          setMode('base');
          setTab(tab);
        } else if (target.startsWith('eval:')) {
          const [, st, lv] = target.split(':');
          setMode('eval');
          stepManual = st || 'preparar';
          if (lv) setLiveView(lv);
          reviewId = null;
        }
      }, { keepScroll: false });
      return;
    }
    const lvBtn = e.target.closest('[data-live-view]');
    if (lvBtn) {
      const lv = lvBtn.dataset.liveView || 'bloques';
      boSfx('tab');
      setLiveView(lv);
      rerender({ keepScroll: true });
      return;
    }
    const mirBtn = e.target.closest('[data-bo-mirror]');
    if (mirBtn && mirBtn.dataset.boMirror) {
      boSfx('pick');
      openMirror(mirBtn.dataset.boMirror, mirrorDeps);
      return;
    }
    const stepBtn = e.target.closest('[data-ex-step]');
    if (stepBtn) {
      const st = stepBtn.dataset.exStep;
      boSfx('tab');
      transitionPanel(() => { stepManual = st; reviewId = null; }, { keepScroll: false });
      return;
    }
    if (e.target.closest('[data-ex-msg]')) { msgOpen = !msgOpen; boSfx('pick'); rerenderNow(); return; }
    const revBtn = e.target.closest('[data-ex-review]');
    if (revBtn) {
      const id = revBtn.dataset.exReview;
      reviewId = reviewId === id ? null : id;
      boSfx('pick');
      rerenderNow();
      if (reviewId) requestAnimationFrame(() => root.querySelector('.ex-rank li.is-open')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      return;
    }
    const fichaBtn = e.target.closest('[data-ex-ficha]');
    if (fichaBtn) {
      boSfx('confirm');
      const fid = fichaBtn.dataset.exFicha;
      const fg = gradeOf(fid);
      const fkey = board.exams?.[fg]?.sessionId ? `${board.exams[fg].sessionId}:${fg}` : null;
      transitionPanel(() => { setMode('base'); setTab('directorio'); openFicha(fid, fkey); }, { keepScroll: false });
      return;
    }
    const exFin = e.target.closest('[data-ex-finish]');
    if (exFin) {
      const who = ALL_RESIDENTS.find((x) => x.id === exFin.dataset.exFinish)?.name || '';
      if (!window.confirm(`¿Entregar ya el examen de ${who}?\n\nSe califica con lo que lleva contestado.`)) return;
      try { board = await adm('force_finish_resident', { targetId: exFin.dataset.exFinish }); lastSig = boardSig(board); toast('Examen entregado y calificado'); } catch { toast('No se pudo entregar'); }
      keep();
      return;
    }
    const laneStop = e.target.closest('[data-bo-lane-stop]');
    if (laneStop) {
      const g = laneStop.dataset.boLaneStop;
      if (!window.confirm(`¿Cerrar el examen de ${g}? Los que no hayan entregado quedan con lo que llevan.`)) return;
      try { board = await adm('stop', { grade: g }); lastSig = boardSig(board); toast(`Examen de ${g} cerrado`); } catch { toast('No se pudo cerrar'); }
      keep();
      return;
    }
    const gradeBtn = e.target.closest('[data-bo-grade]');
    if (gradeBtn) {
      const next = gradeBtn.dataset.boGrade || 'ALL';
      if (window.innerWidth < 1180) setDrawerOpen(false);
      if (gradeFilter !== next) transitionPanel(() => {
        gradeFilter = next;
        formDraft.targetGrade = next;
        setBaseGrade(next);
      });
      return;
    }
    const secBtn = e.target.closest('[data-bo-sec]');
    if (secBtn) {
      const s = secBtn.dataset.boSec;
      boSfx('tab');
      transitionPanel(() => {
        setMode('eval');
        if (s === 'consola') stepManual = 'preparar';
        else if (s === 'mensajes') stepManual = 'mensajes';
        else if (s === 'stats' || s === 'ranking') stepManual = 'resultados';
        else {
          stepManual = 'durante';
          const map = { panorama: 'panorama', progreso: 'matriz', perfiles: 'tarjetas', vigilancia: 'vigilancia' };
          if (map[s]) setLiveView(map[s]);
        }
      }, { keepScroll: false });
      return;
    }
    const simBtn = e.target.closest('[data-demo-sim]');
    if (simBtn) {
      const m = simBtn.dataset.demoSim === 'R2' ? 'R2' : 'ALL';
      boSfx('confirm');
      await startDemoSim(m);
      liveResults = null; liveSig = ''; lastSig = '';
      transitionPanel(() => { gradeFilter = m; setMode('eval'); setLiveView('bloques'); stepManual = 'durante'; reviewId = null; }, { keepScroll: false });
      pull(true);
      toast(m === 'R2' ? 'Simulación: examen de R2 en curso' : 'Simulación: examen de R1 a R4 en curso');
      return;
    }
    const modeBtn = e.target.closest('[data-bo-mode]');
    if (modeBtn) {
      const m = modeBtn.dataset.boMode;
      if (m !== getMode()) { boSfx(m === 'hub' ? 'back' : 'confirm'); transitionPanel(() => { setMode(m); if (m === 'eval') setSec('inicio'); }, { keepScroll: false }); }
      return;
    }
    if (nxTransitioning(visual)) return;

    const kBtn = e.target.closest('[data-bo-msgkind]');
    if (kBtn) { msgDraft.kind = kBtn.dataset.boMsgkind; rerenderNow(); return; }
    const tBtn = e.target.closest('[data-bo-msgtpl]');
    if (tBtn) { msgDraft.text = MSG_TEMPLATES[Number(tBtn.dataset.boMsgtpl)] || ''; rerenderNow(); return; }
    const fragBtn = e.target.closest('[data-bo-frag]');
    if (fragBtn) {
      const q = resultsData?.content?.questions?.[Number(fragBtn.dataset.boFrag)];
      if (!q) return;
      try {
        const rv = await import('../fx/exam-review.js?v=20261205f');
        const frag = rv.matchFragment(q.stem, q.options[q.answer], (resultsData._topic ??= rv.dominantTopic(resultsData.content.questions.map((x) => ({ stem: x.stem, right: x.options[x.answer] }))) || ''));
        if (!frag) { toast('No encontré esta pregunta en los resúmenes de la app'); return; }
        if (!frag.confident) toast('Sin coincidencia exacta: se abre el tema más cercano del resumen');
        rv.openTopicReader({ frag }, { allowNavigate: false, closeLabel: '← Volver al panel' });
      } catch (err) {
        console.error('[panel] Ver en la app falló:', err);
        toast('No se pudo abrir el resumen');
      }
      return;
    }
    const pickBtn = e.target.closest('[data-bo-imp-pick]');
    if (pickBtn && importDraft) {
      const [qi, oi] = pickBtn.dataset.boImpPick.split(':').map(Number);
      importDraft.questions[qi].answer = oi;
      importDraft.questions[qi].answerFrom = 'selección manual';
      rerenderNow();
      return;
    }
    const imgDel = e.target.closest('[data-bo-imp-imgdel]');
    if (imgDel && importDraft) {
      const q = importDraft.questions[Number(imgDel.dataset.boImpImgdel)];
      delete q.imgData;
      delete q.img;
      rerenderNow();
      return;
    }
    const delBtn = e.target.closest('[data-bo-imp-del]');
    if (delBtn && importDraft) {
      importDraft.questions.splice(Number(delBtn.dataset.boImpDel), 1);
      rerenderNow();
      return;
    }
    const panoBtn = e.target.closest('[data-bo-pano]');
    if (panoBtn) {
      if (panoBtn.dataset.boLive === '1') {
        boSfx('pick');
        openMirror(panoBtn.dataset.boPano, mirrorDeps);
        return;
      }
      openCardId = panoBtn.dataset.boPano;
      resultsOpenFor = null;
      setLiveView('tarjetas');
      rerenderNow();
      requestAnimationFrame(() => document.querySelector('.bo-rc.is-open')?.scrollIntoView({ block: 'center' }));
      return;
    }
    if (e.target.closest('[data-bo-pano-filter]')) {
      panoAlertsOnly = !panoAlertsOnly;
      boSfx('hover');
      rerenderNow();
      return;
    }
    const cardBtn = e.target.closest('[data-bo-card]');
    if (cardBtn) {
      const id = cardBtn.dataset.boCard;
      openCardId = openCardId === id ? null : id;
      if (openCardId !== resultsOpenFor) resultsOpenFor = null;
      rerenderNow();
      return;
    }
    const resBtn = e.target.closest('[data-bo-results]');
    if (resBtn) {
      const id = resBtn.dataset.boResults;
      if (resultsOpenFor === id) { resultsOpenFor = null; rerenderNow(); return; }
      resultsOpenFor = id;
      resultsData = null;
      rerenderNow();
      try { resultsData = await adm('results', { grade: ALL_RESIDENTS.find((x) => x.id === id)?.grade || gradeFilter }); } catch { toast('No se pudieron cargar las respuestas'); }
      rerenderNow();
      return;
    }

    const unlockBtn = e.target.closest('[data-bo-unlock]');
    if (unlockBtn) {
      boSfx('pick');
      const tid = unlockBtn.dataset.boUnlock;
      board = await adm('unlock_resident', { targetId: tid });
      boSfx('unlock');
      toast(unlockBtn.hasAttribute('data-bo-release') ? 'Sesión liberada: el residente vuelve a la app' : 'Examen desbloqueado para el residente');
      keep();
      return;
    }

    const finBtn = e.target.closest('[data-bo-finish]');
    if (finBtn) {
      boSfx('pick');
      const tid = finBtn.dataset.boFinish;
      board = await adm('force_finish_resident', { targetId: tid });
      toast('Examen cerrado y calificado');
      keep();
      return;
    }

    const actBtn = e.target.closest('[data-bo-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.boAct;
    if (act !== 'launch') boSfx('pick');

    if (act === 'drawer') {
      toggleDrawer();
      rerender({ keepScroll: true });
      return;
    }
    if (act === 'drawer-close') {
      setDrawerOpen(false);
      rerender({ keepScroll: true });
      return;
    }
    if (act === 'base-quick') {
      boSfx('tab');
      transitionPanel(() => { closeFicha(); setMode('base'); setTab('directorio'); }, { keepScroll: false });
      return;
    }
    if (act === 'sound') {
      const on = toggleSound();
      if (on) boSfx('confirm');
      toast(on ? 'Sonidos activados' : 'Sonidos apagados');
      rerenderNow();
      return;
    }
    if (act === 'theme') {
      const t = toggleTheme();
      toast(t === 'dark' ? 'Modo oscuro' : 'Modo claro');
      rerenderNow();
      return;
    }
    if (act === 'logout') {
      const live = Boolean(viewEx().active);
      const msg = live
        ? '¿Cerrar sesión del panel?\n\nEl examen seguirá corriendo para los residentes. Podrá volver a entrar con su clave.'
        : '¿Cerrar sesión del panel?\n\nPodrá volver a entrar con su clave.';
      if (!window.confirm(msg)) return;
      boSfx('cancel');
      ['blackops:perfil', 'calot:perfil', 'calot:rol', 'bo:panel-mode', 'blackops:booted:v4', 'blackops:booted:v3', 'calot:booted'].forEach((k) => {
        try { sessionStorage.removeItem(k); } catch {}
        try { localStorage.removeItem(k); } catch {}
      });
      location.replace(`${location.pathname}#/`);
      location.reload();
      return;
    }
    if (act === 'switch-card') {
      sessionStorage.removeItem('blackops:booted:v4');
      sessionStorage.removeItem('blackops:booted:v3');
      sessionStorage.removeItem('calot:booted');
      try { localStorage.removeItem('calot:rol'); } catch {}
      setPerfil('r2_mario');
      markBody();
      location.hash = '#/inicio';
      location.reload();
      return;
    }

    if (act === 'import-paste-toggle') { pasteOpen = !pasteOpen; rerenderNow(); return; }
    if (act === 'import-paste-read') {
      const txt = root.querySelector('[data-bo-imp-paste]')?.value || '';
      loadDraft(parseExamText(txt), 'Examen departamental');
      pasteOpen = false;
      rerenderNow();
      return;
    }
    if (act === 'import-cancel') {
      if (!window.confirm('¿Descartar los cambios del examen?')) return;
      importDraft = null;
      rerenderNow();
      return;
    }
    if (act === 'import-edit') {
      try {
        const r = await adm('get_exam');
        if (!r?.content) { toast('No se pudo abrir el examen guardado'); return; }
        importDraft = {
          title: r.content.title,
          questions: r.content.questions.map((q) => ({ ...q, options: [...q.options], answerFrom: 'guardada' })),
          warnings: [],
        };
      } catch { toast('No se pudo abrir el examen guardado'); }
      rerenderNow();
      return;
    }
    if (act === 'import-clear') {
      if (!window.confirm('¿Borrar el examen cargado del servidor? No se puede deshacer.')) return;
      try { board = await adm('clear_exam'); lastSig = boardSig(board); toast('Examen borrado'); } catch { toast('No se pudo borrar'); }
      rerenderNow();
      return;
    }
    if (act === 'import-fill-a' && importDraft) {
      importDraft.questions.forEach((q) => {
        if (!(q.answer >= 0)) { q.answer = 0; q.answerFrom = 'A en las que faltaban'; }
      });
      rerenderNow();
      return;
    }

    if (act === 'import-save' && importDraft) {
      const goTo = (qi, msg) => {
        toast(msg);
        const li = root.querySelectorAll('.bo-import-q')[qi];
        if (li) {
          li.scrollIntoView({ behavior: 'smooth', block: 'center' });
          li.classList.add('is-flash');
          setTimeout(() => li.classList.remove('is-flash'), 1600);
        }
      };
      const missingIdx = importDraft.questions.map((q, i) => (q.answer >= 0 ? -1 : i)).filter((i) => i >= 0);
      if (missingIdx.length) {
        goTo(missingIdx[0], `Faltan ${missingIdx.length} respuesta${missingIdx.length === 1 ? '' : 's'} correcta${missingIdx.length === 1 ? '' : 's'} · toca el inciso correcto o usa «Marcar A»`);
        return;
      }
      const badIdx = importDraft.questions.findIndex((q) => !String(q.stem || '').trim() || q.options.filter((o) => String(o || '').trim()).length < 2 || q.options.some((o) => !String(o || '').trim()));
      if (badIdx >= 0) {
        goTo(badIdx, `La pregunta ${badIdx + 1} tiene el enunciado o algún inciso vacío`);
        return;
      }
      if (viewEx().active) {
        toast('Hay un examen en curso: finalízalo antes de guardar uno nuevo');
        return;
      }
      importBusy = true;
      rerenderNow();
      try {
        // Primero suben las imágenes (cada una con su id); el examen solo guarda la referencia
        const withImg = importDraft.questions.filter((q) => q.imgData);
        for (const [k, q] of withImg.entries()) {
          if (withImg.length > 1) toast(`Subiendo imágenes ${k + 1}/${withImg.length}…`);
          const small = await compressImage(q.imgData);
          const up = await adm('upload_img', { data: small });
          q.img = up.id;
          delete q.imgData;
        }
        const qsList = importDraft.questions
          .map((q) => ({ stem: String(q.stem || '').trim(), options: q.options.map((o) => String(o || '').trim()), answer: q.answer, ...(q.img ? { img: q.img } : {}) }));
        board = await adm('upload_exam', {
          title: importDraft.title,
          questions: qsList,
          device: currentBrowserInfo()?.label || '',
        });
        lastSig = boardSig(board);
        importDraft = null;
        formDraft.source = 'custom'; // la consola pasa sola a este examen
        toast(`Examen guardado cifrado (${qsList.length} preguntas) · listo en la Consola de Mando`);
      } catch (err) {
        const m = String(err?.message || '');
        console.error('[examen] upload_exam falló:', m);
        toast(m.includes('no_secret') ? 'El servidor no tiene configurada la clave de cifrado'
          : m.includes('exam_active') ? 'Hay un examen en curso: finalízalo antes de guardar uno nuevo'
            : m.includes('bad_questions') ? 'El servidor rechazó alguna pregunta (revisa incisos y respuesta)'
              : m.includes('413') ? 'El examen es demasiado grande para guardarse'
                : `No se pudo guardar el examen (${m || 'sin conexión'}). Intenta de nuevo.`);
      }
      importBusy = false;
      rerenderNow();
      return;
    }

    if (act === 'msg-send') {
      const text = String(msgDraft.text || '').trim();
      if (!text) { toast('Escriba el mensaje primero'); root.querySelector('[data-bo-msg="text"]')?.focus(); return; }
      msgBusy = true;
      rerenderNow();
      try {
        board = await adm('send_message', { to: msgDraft.to, kind: msgDraft.kind, text });
        lastSig = boardSig(board);
        const who = msgDraft.to === 'all' ? 'todos los residentes' : (ALL_RESIDENTS.find((r) => r.id === msgDraft.to)?.name || msgDraft.to);
        if (msgDraft.kind === 'alerta') boSfx('alertSoft');
        toast(`${msgDraft.kind === 'alerta' ? 'Alerta' : 'Mensaje'} enviado a ${who}`);
        msgDraft.text = '';
      } catch (err) {
        toast(`No se pudo enviar (${String(err?.message || 'sin conexión')})`);
      }
      msgBusy = false;
      rerenderNow();
      return;
    }

    if (act === 'preview-lock') {
      try { sessionStorage.setItem('bo:docente-preview', '1'); } catch {}
      location.hash = '#/inicio';
      return;
    }

    if (act === 'launch') {
      const topicObj = TOPIC_OPTIONS.find((t) => t.id === formDraft.topic) || TOPIC_OPTIONS[0];
      const tg = formDraft.targetGrade || gradeFilter || 'ALL';
      const tex = tg === 'ALL' ? viewEx() : laneEx(tg);
      const custom = useCustomSource(tex);
      const busy = liveLanes().filter((g) => tg === 'ALL' || g === tg);
      if (busy.length && !window.confirm(`Ya hay un examen en curso en ${busy.join(', ')}. ¿Reemplazarlo con el nuevo?`)) return;
      const whoLabel = tg === 'ALL' ? 'todos los grados (R1–R4)' : `el grupo ${tg}`;
      if (custom && !window.confirm(`¿Iniciar «${tex.custom.title}» (${tex.custom.count} preguntas) para ${whoLabel}?`)) return;
      try {
      board = await adm('launch', {
        grade: tg,
        source: custom ? 'custom' : 'banco',
        targetGrade: tg,
        topic: topicObj.id,
        topicLabel: custom ? tex.custom?.title : `${topicObj.label}${tg !== 'ALL' ? ` · ${tg}` : ''}`,
        questionCount: Number(formDraft.questionCount) || 15,
        durationMin: Number(formDraft.durationMin) || 20,
        strictMode: formDraft.strictMode || '2strikes',
      });
      } catch (err) {
        toast(String(err?.message || '').includes('no_custom_exam') ? 'Algún grado elegido no tiene el examen cargado: súbalo para ese grado o para todos' : 'No se pudo iniciar el examen');
        return;
      }
      lastSig = boardSig(board);
      boSfx('launch');
      toast(`Examen iniciado para ${whoLabel}: ${custom ? tex.custom?.title : topicObj.label}`);
      keep();
      return;
    }

    if (act === 'reopen') {
      board = await adm('reopen');
      lastSig = boardSig(board);
      toast('Bloqueo suspendido. Los residentes pueden navegar de nuevo.');
      keep();
      return;
    }

    if (act === 'stop') {
      board = await adm('stop');
      lastSig = boardSig(board);
      toast(gradeFilter === 'ALL' ? 'Examen finalizado en todos los grados' : `Examen de ${gradeFilter} finalizado`);
      keep();
      return;
    }

    if (act === 'reset') {
      if (!window.confirm('¿Reiniciar la sala? Se borran los resultados y bitácoras de todos (el examen cargado se conserva).')) return;
      board = await adm('reset');
      lastSig = boardSig(board);
      toast('Sala de examen reiniciada en cero');
      keep();
    }
  });
}
