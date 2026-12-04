/* ==========================================================================
   CALOT-OS · Black Ops · Centro de Control de Examen R2 (Dra. Hernández)
   Monitoreo en tiempo real de los residentes R2 mientras navegan,
   botón de bloqueo simultáneo para lanzar el examen, vigilancia anti-trampa
   (salidas de pantalla, desbloqueo remoto) y descarga de calificaciones en CSV.
   ========================================================================== */

import { icon } from '../icons.js?v=20261122l';
import { ALL_RESIDENTS, RESIDENTS_BY_GRADE, isOwner, setPerfil, markBody } from '../perfil.js?v=20261203a';
import { esc, toast } from '../ui.js';
import { playUiSfx } from '../fx/audio.js?v=20261122l';
import { boSfx } from '../fx/bo-sfx.js?v=20261204a';
import { mountNeural } from '../fx/bo-neural.js?v=20261204b';
import { scrambleText } from '../fx/bo-scramble.js?v=20261204a';
import { fetchExamBoard, adminExamAction, currentBrowserInfo } from '../fx/exam-lockdown.js?v=20261203b';
import { parseExamFile, parseExamText, OPTION_LETTERS } from '../fx/exam-import.js?v=20261122l';
import { dashboardSectionHTML } from './adscrito-dashboard.js?v=20261122l';
import { say, setMuted as setVoiceMuted, isMuted as isVoiceMuted, isUnlocked as voiceUnlocked, unlockDocenteVoice, welcomeOnce, replayWelcome, onVoiceChange, stopAll as stopVoice } from '../fx/docente-voice.js?v=20261122l';

export const section = 'biblio';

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
let firstPullDone = false;
let gradeFilter = 'ALL'; // 'ALL' | 'R1' | 'R2' | 'R3' | 'R4'

function boardSig(b) {
  try {
    const ex = b?.exam || {};
    const rs = Object.values(b?.residents || {}).map((r) => `${r.id}:${r.state}:${r.section}:${r.answered}:${r.strikes}:${r.locked}:${r.scorePct}:${(r.events || []).length}:${r.browser?.label}:${r.browser?.allowed}`).sort().join('|');
    return `${ex.active}:${ex.sessionId}:${ex.topic}:${ex.questionCount}:${(ex.msgs || []).length}:${rs}`;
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
      qTotal: r?.qTotal || board.exam?.questionCount || 15,
      answered: r?.answered || 0,
      strikes: r?.strikes || 0,
      locked: Boolean(r?.locked),
      strikeLog: Array.isArray(r?.strikeLog) ? r.strikeLog : [],
      events: Array.isArray(r?.events) ? r.events : [],
      browser: r?.browser || null,
      scorePct: r?.scorePct ?? null,
      missTopics: Array.isArray(r?.missTopics) ? r.missTopics : [],
      correct: r?.correct || 0,
      total: r?.total || board.exam?.questionCount || 15,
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
    return `<span class="ads-badge is-riesgo">🔒 BLOQUEADO (${r.strikes} salidas)</span>`;
  }
  if (r.state === 'entregado') {
    return `<span class="ads-badge is-ok">✅ Entregado · ${r.scorePct ?? 0}%</span>`;
  }
  if (r.state === 'en_examen' || board.exam?.active) {
    return `<span class="ads-badge is-ok">✍️ En examen (${r.answered}/${r.qTotal})</span>`;
  }
  return `<span class="ads-badge is-ok">🟢 Navegando · ${esc(r.section)}</span>`;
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
  return `<span class="bo-browser-chip ${ok ? 'is-ok' : 'is-bad'}" title="${esc(r.browser.reason || '')}">${ok ? '✓' : '⛔'} ${esc(r.browser.label)}</span>`;
}

function antiCheatHTML(r) {
  const exits = r.events.filter((e) => e.k === 'salida' || e.k === 'recarga');
  const blinks = r.events.filter((e) => e.k === 'parpadeo');
  const ints = r.events.filter((e) => e.k === 'interrupcion');
  const changes = r.events.filter((e) => e.k === 'cambio' || e.k === 'pestana');
  const longest = exits.reduce((m, e) => (!m || e.s > m.s ? e : m), null);
  const parts = [];
  parts.push(exits.length === 0
    ? '<span class="mono" style="color:#3ccf8e">🟢 0 salidas (Limpio)</span>'
    : `<span class="mono" style="color:#ff4b66">⚠️ <b>${exits.length}</b> ${exits.length === 1 ? 'salida' : 'salidas'}${longest ? ` · más larga ${fmtS(longest.s)} en P${longest.q}` : ''}</span>`);
  const items = [
    ...exits.map((e) => `<li class="is-exit ${e === longest ? 'is-long' : ''}">🚪 ${esc(eventText(e))}</li>`),
    ...ints.map((e) => `<li class="is-interrupt">⚠ ${esc(eventText(e))}</li>`),
    ...changes.map((e) => `<li class="is-change">✎ ${esc(eventText(e))}</li>`),
  ];
  if (ints.length) parts.push(`<span class="mono" style="color:#e6a700;display:block">🟡 ${ints.length} ${ints.length === 1 ? 'interrupción' : 'interrupciones'}</span>`);
  if (items.length) parts.push(`<ul class="bo-log">${items.join('')}</ul>`);
  if (blinks.length) parts.push(`<small class="muted mono" style="display:block">${blinks.length} parpadeo${blinks.length === 1 ? '' : 's'} &lt;2 s (no cuentan)</small>`);
  return parts.join('');
}

function downloadCSV(rows, detail = null) {
  const ex = board.exam || {};
  const header = ['Residente', 'Grado', 'Estado', 'Navegador', 'Calificacion (%)', 'Aciertos', 'Total Reactivos', 'Salidas Detectadas', 'Detalle Anti-Trampa', 'Ultima Conexion'];
  if (detail?.content) header.push('Respuestas por pregunta');
  const lines = [header.join(',')];
  for (const r of rows) {
    const logTxt = r.events.filter((e) => e.k !== 'parpadeo').map((e) => `${KIND_TXT[e.k] || e.k} ${eventText(e)}`).join(' | ').replace(/"/g, "'") || 'Limpio';
    const vals = [
      `"${r.name}"`,
      'R2',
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
      vals.push(`"${detail.content.questions.map((q, i) => `P${i + 1}: ${picks[i] == null ? 'sin contestar' : `${cell(q.options[picks[i]])} ${picks[i] === q.answer ? '✓ correcta' : '✗ incorrecta'}`}`).join(' | ')}"`);
    }
    lines.push(vals.join(','));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `examen-r2-${ex.topic || 'general'}-${new Date().toISOString().slice(0, 10)}.csv`;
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

function importEditorHTML() {
  const d = importDraft;
  const missing = d.questions.filter((q) => !(q.answer >= 0)).length;
  return `
    <div class="bo-import-editor" data-bo-import>
      <label class="bo-field">
        <span class="mono">TÍTULO DEL EXAMEN</span>
        <input class="input" data-bo-imp="title" value="${esc(d.title)}" maxlength="80" />
      </label>
      <p class="mono bo-import-summary ${missing ? 'is-bad' : 'is-ok'}">
        ${d.questions.length} preguntas leídas · ${missing ? `<b>${missing} sin respuesta correcta</b> — tóquela abajo` : '✓ todas tienen respuesta correcta'}
      </p>
      ${d.globalKey ? `<p class="mono bo-import-summary is-ok">🔑 Clave global detectada: inciso ${esc(d.globalKey)}</p>` : ''}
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
            ${q.options.map((o, oi) => `
              <div class="bo-import-opt ${q.answer === oi ? 'is-correct' : ''}">
                <button type="button" class="bo-import-pick" data-bo-imp-pick="${qi}:${oi}" aria-label="Marcar ${OPTION_LETTERS[oi]} como correcta">${q.answer === oi ? '✓' : OPTION_LETTERS[oi]}</button>
                <input class="input" data-bo-imp="opt" data-q="${qi}" data-o="${oi}" value="${esc(o)}" />
              </div>`).join('')}
          </li>`).join('')}
      </ol>
      <div class="bo-import-actions">
        <button type="button" class="btn btn-ghost" data-bo-act="import-cancel">Cancelar</button>
        <button type="button" class="btn btn-glow" data-bo-act="import-save" ${!d.questions.length || importBusy ? 'disabled' : ''}>${importBusy ? 'Guardando…' : `🔒 Guardar examen (${d.questions.length} preguntas)`}</button>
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
        <p>📄 <b>${esc(c.title)}</b> · ${c.count} preguntas</p>
        <p class="mono muted">Cargado ${esc(fmtTime(c.uploadedAt))}${c.device ? ` desde ${esc(c.device)}` : ''} · guardado cifrado</p>
        <div class="bo-import-actions">
          <button type="button" class="btn btn-sm btn-ghost" data-bo-act="import-edit" ${ex.active ? 'disabled' : ''}>✎ Revisar / editar</button>
          <button type="button" class="btn btn-sm btn-ghost" data-bo-act="import-clear" ${ex.active && ex.source === 'custom' ? 'disabled' : ''}>🗑 Borrar examen</button>
        </div>
      </div>`;
  } else {
    body = `
      <div class="bo-import-empty" data-bo-import>
        <p class="muted">Sube el Word (.docx) con sus preguntas. La respuesta correcta se detecta si el inciso está en <b>negritas</b> o marcado con * o ✓, si hay una línea «Respuesta: C», una hoja de respuestas al final («1-A, 2-C») o una nota como «la respuesta correcta es siempre el inciso A». Antes de guardar podrá revisar y corregir todo.</p>
        <label class="btn btn-glow bo-file-btn">
          ${importBusy ? 'Leyendo…' : '📄 Elegir archivo Word (.docx)'}
          <input type="file" accept=".docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" data-bo-imp-file hidden />
        </label>
        <button type="button" class="btn btn-sm btn-ghost" data-bo-act="import-paste-toggle">${pasteOpen ? 'Ocultar' : 'o pegar el texto'}</button>
        ${pasteOpen ? `
          <textarea class="input bo-paste" rows="8" data-bo-imp-paste placeholder="1. Enunciado…&#10;A) …&#10;B) …&#10;C) …&#10;D) …&#10;Respuesta: B"></textarea>
          <button type="button" class="btn btn-sm btn-glow" data-bo-act="import-paste-read">Leer texto</button>` : ''}
      </div>`;
  }
  return `
  <section class="card bo-control-card bo-import-card" data-wing-enter>
    <div class="ads-sec-head">
      <div>
        <p class="mono ads-kicker">PREGUNTAS DE LA DRA. HERNÁNDEZ</p>
        <h2>Subir examen (Word)</h2>
      </div>
    </div>
    ${body}
  </section>`;
}

function resultsHTML(rowId) {
  const data = resultsData;
  if (!data) return '<p class="muted mono">Cargando respuestas…</p>';
  const content = data.content;
  const picks = data.picks?.[rowId];
  if (!content) return '<p class="muted mono">El detalle por pregunta solo está disponible con un examen cargado (Word).</p>';
  if (!picks) return '<p class="muted mono">Aún no hay respuestas de este residente.</p>';
  return `<ol class="bo-results-list">${content.questions.map((q, i) => {
    const p = picks[i];
    const ok = p === q.answer;
    const st = p == null ? 'is-none' : ok ? 'is-ok' : 'is-bad';
    return `<li class="${st}">
      <div class="bo-res-q"><b class="mono">P${i + 1}</b> ${esc(String(q.stem || '').replace(/\s+/g, ' ').slice(0, 160))}${String(q.stem || '').length > 160 ? '…' : ''}</div>
      <div class="bo-res-a">${p == null ? '<span class="mono">Sin contestar</span>' : `<span class="bo-res-tag">${ok ? '✓ Correcta' : '✗ Incorrecta'}</span> Eligió: «${esc(q.options[p])}»`}</div>
      ${p != null && !ok ? `<div class="bo-res-c">Respuesta correcta: «${esc(q.options[q.answer])}»</div>` : ''}
      <button type="button" class="btn btn-sm btn-ghost bo-res-frag" data-bo-frag="${i}">📕 Ver en la app</button>
    </li>`;
  }).join('')}</ol>`;
}

/* ------------------------------------------------------------------
   Sala de control · monitoreo en vivo en placas compactas
   ------------------------------------------------------------------ */
let openCardId = null;
let rosterShown = false;           // la entrada escalonada solo la primera vez
const prevRoster = new Map();      // id → { st, exits } para animar cambios de estado

const ST_LABEL = {
  idle: 'SIN ENTRAR', nav: 'EN LÍNEA', exam: 'CONTESTANDO', done: 'TERMINÓ', out: 'FUERA DE PANTALLA', locked: 'BLOQUEADO',
};

function rosterState(r, ex) {
  const exits = r.events.filter((e) => e.k === 'salida' || e.k === 'recarga').length || r.strikes || 0;
  const now = Date.now();
  const inExam = r.state === 'en_examen' || (ex.active && r.hasJoined && r.state !== 'entregado' && r.state !== 'bloqueado_trampa');
  let st = 'nav';
  if (r.state === 'sin_entrar') st = 'idle';
  else if (r.state === 'entregado') st = 'done';
  else if (r.state === 'bloqueado_trampa') st = 'locked';
  else if (inExam) st = r.lastSeen && now - r.lastSeen > 12000 ? 'out' : 'exam';
  else if (!r.isOnline) st = 'idle';
  const q = Math.min(r.qTotal, (r.qIndex || 0) + 1);
  const pct = st === 'done' ? 100 : r.qTotal ? Math.round((r.answered / r.qTotal) * 100) : 0;
  return { st, exits, q, pct };
}

function rosterCardHTML(r, ex, idx) {
  const { st, exits, q, pct } = rosterState(r, ex);
  const prev = prevRoster.get(r.id);
  const changed = prev && prev.st !== st;
  const newExit = prev && exits > prev.exits;
  prevRoster.set(r.id, { st, exits });
  let qTxt;
  if (st === 'done') qTxt = r.scorePct != null ? `${r.scorePct}%` : 'Terminó';
  else if (st === 'exam' || st === 'out' || st === 'locked') qTxt = `P ${q}/${r.qTotal}`;
  else if (st === 'nav') qTxt = esc(r.section || 'Explorando');
  else qTxt = '—';
  const open = openCardId === r.id;
  const badBrowser = r.browser && !r.browser.allowed;
  const cls = [`s-${st}`, exits ? 'has-exits' : '', changed ? 'is-changed' : '', newExit ? 'is-newexit' : '', open ? 'is-open' : ''].join(' ');
  return `
    <article class="bo-rc ${cls}" role="listitem" style="--i:${idx};--p:${pct}">
      <button type="button" class="bo-rc-main" data-bo-card="${esc(r.id)}" aria-expanded="${open}" aria-label="${esc(r.name)} · ${ST_LABEL[st]}">
        <span class="bo-rc-top">
          <span class="bo-rc-ini" aria-hidden="true">${esc(r.ini)}</span>
          <span class="bo-rc-id"><b>${badBrowser ? '⛔ ' : ''}${esc(r.name)}</b><small class="mono">EXP · R2-${String(idx + 1).padStart(2, '0')}</small></span>
          <i class="bo-rc-led" aria-hidden="true"></i>
        </span>
        <span class="bo-rc-mid mono">
          <span class="bo-rc-q">${qTxt}</span>
          <span class="bo-rc-ex" title="Salidas de pantalla">⚠ ${exits}</span>
        </span>
        <span class="bo-rc-bar" aria-hidden="true"><i></i></span>
        <span class="bo-rc-state mono">${ST_LABEL[st]}</span>
        ${st === 'out' ? '<span class="bo-rc-alert mono" aria-hidden="true">⚠ FUERA AHORA</span>' : ''}
      </button>
      ${open ? `
      <div class="bo-rc-more">
        <div class="bo-rc-row">${stateBadgeHTML(r)} ${r.hasJoined ? browserChipHTML(r) : ''}</div>
        <div class="bo-rc-row mono muted">Última señal: ${esc(r.lastSeenLabel)} · ${esc(r.tema)}</div>
        <div class="bo-rc-row">${antiCheatHTML(r)}</div>
        ${r.state === 'entregado' && r.missTopics?.length ? `<div class="bo-rc-row bo-rc-miss"><span class="mono">TEMAS A REPASAR</span><ul>${r.missTopics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
        <div class="bo-rc-actions">
          ${r.locked ? `<button type="button" class="btn btn-sm btn-glow" data-bo-unlock="${esc(r.id)}">🔓 Desbloquear</button>` : ''}
          ${r.state === 'entregado' && !ex.released?.[r.id] ? `<button type="button" class="btn btn-sm btn-ghost" data-bo-unlock="${esc(r.id)}" data-bo-release>🔓 Liberar sesión cerrada</button>` : ''}
          ${r.hasJoined && r.state !== 'entregado' && ex.active ? `<button type="button" class="btn btn-sm btn-ghost" data-bo-finish="${esc(r.id)}">⛔ Calificar así</button>` : ''}
          ${r.hasJoined && ex.source === 'custom' ? `<button type="button" class="btn btn-sm btn-ghost" data-bo-results="${esc(r.id)}">${resultsOpenFor === r.id ? 'Ocultar respuestas' : '📋 Ver respuestas'}</button>` : ''}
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
  const first = !rosterShown;
  rosterShown = true;
  const stat = (n, of, label, cls) => `<div class="bo-ctl-stat ${cls}"><b class="mono">${n}${of != null ? `<small>/${of}</small>` : ''}</b><span class="mono">${label}</span></div>`;
  return `
  <section class="card bo-ctl ${first ? 'is-first' : ''} ${ex.active ? 'is-live' : ''}" data-wing-enter>
    <div class="bo-ctl-bg" aria-hidden="true"><i class="bo-ctl-radar"></i><i class="bo-ctl-scan"></i><i class="bo-ctl-grid"></i></div>
    <header class="bo-ctl-head">
      <div class="bo-ctl-title">
        <span class="mono bo-ctl-kicker"><i class="bo-ctl-rec"></i>${ex.active ? 'SALA DE CONTROL · EXAMEN EN CURSO' : 'SALA DE CONTROL · EN ESPERA'}</span>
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
const PANO_LABEL = { idle: 'SIN ENTRAR', nav: 'EN SALA', exam: 'ACTIVO', out: 'FUERA', locked: 'BLOQUEADO', done: 'FINALIZADO' };
const fmtHMS = (ms) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
function panoClockText(ex) {
  if (ex.active && ex.startedAt) return fmtHMS(Date.now() - ex.startedAt);
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}
function panoSignal(r) {
  if (!r.lastSeen) return 0;
  const age = Date.now() - r.lastSeen;
  return age < 15000 ? 4 : age < 40000 ? 3 : age < 90000 ? 2 : 1;
}
const panoRing = (pct, label, cls = '') => `<span class="bo-pano-ring ${cls}" style="--p:${Math.max(0, Math.min(100, pct))}"><b class="mono">${pct}%</b><small class="mono">${label}</small></span>`;

function panoTileHTML(r, ex, idx) {
  const { st, exits, pct } = rosterState(r, ex);
  const alert = st === 'locked' ? 'red' : st === 'out' ? 'amber' : (st === 'exam' && exits) ? 'warn' : '';
  const sig = panoSignal(r);
  const first = String(r.short || r.name || '').replace(/^(Dra?\.)\s*/i, '').split(/\s+/);
  const shortName = `${first[0] || ''} ${first[1] ? `${first[1][0]}.` : ''}`.trim();
  const resp = st === 'idle' ? '— / —' : `${r.answered}/${r.qTotal}`;
  let alertTxt = '';
  if (st === 'locked') alertTxt = `ALERTA: BLOQUEADO · ${exits} ${exits === 1 ? 'SALIDA' : 'SALIDAS'}`;
  else if (st === 'out') alertTxt = 'ALERTA: PANTALLA FUERA DE FOCO';
  return `<button type="button" class="bo-pano-tile s-${st} ${alert ? `is-alert is-${alert}` : ''}" style="--i:${idx};--p:${pct}" data-bo-pano="${esc(r.id)}" aria-label="${esc(r.name)} · ${PANO_LABEL[st]}${alertTxt ? ` · ${alertTxt}` : ''}">
    <span class="bo-pano-top"><b class="mono">${String(idx + 1).padStart(2, '0')}</b> <span class="bo-pano-ini">${esc(r.ini)}</span> · <span class="bo-pano-name">${esc(shortName)}</span><i class="bo-pano-led" aria-hidden="true"></i></span>
    ${alertTxt ? `<span class="bo-pano-alert mono"><span class="bo-pano-scan" aria-hidden="true"><i></i></span>${alertTxt}</span>` : `
    <span class="bo-pano-mid"><span class="mono">${esc(r.grade || '')} · RESP ${resp}</span>
      <span class="bo-pano-sig" aria-hidden="true">${[1, 2, 3, 4].map((n) => `<i class="${n <= sig ? 'on' : ''}"></i>`).join('')}</span>
      ${st === 'done' ? '<span class="bo-pano-ok" aria-hidden="true">✓</span>' : `<span class="bo-pano-spin" aria-hidden="true"></span>`}</span>
    <span class="bo-pano-bar" aria-hidden="true"><i></i><em class="mono">${st === 'done' && r.scorePct != null ? `${r.scorePct}%` : `${pct}%`}</em></span>`}
    <span class="bo-pano-foot"><span class="bo-pano-eq" aria-hidden="true">${hudSpectrum(`p${r.id}`, 12, 'is-mini')}</span><span class="bo-pano-st mono">${st === 'done' ? 'FINALIZADO ✓' : PANO_LABEL[st]}</span></span>
  </button>`;
}

function panoramaHTML(rows, ex) {
  const states = rows.map((r) => ({ r, s: rosterState(r, ex) }));
  const total = rows.length || 1;
  const joined = states.filter((x) => x.s.st !== 'idle').length;
  const inExam = states.filter((x) => x.s.st === 'exam' || x.s.st === 'out').length;
  const done = states.filter((x) => x.s.st === 'done').length;
  const alerts = states.filter((x) => x.s.st === 'out' || x.s.st === 'locked').length;
  const shown = panoAlertsOnly ? states.filter((x) => ['out', 'locked'].includes(x.s.st) || (x.s.st === 'exam' && x.s.exits)) : states;
  const group = gradeFilter === 'ALL' ? 'GRUPO R1–R4' : `GRUPO ${gradeFilter}`;
  return `<section class="bo-pano ${ex.active ? 'is-live' : ''}">
    <header class="bo-pano-head">
      <div class="bo-pano-title">
        <button type="button" class="bo-bracket-btn bo-pano-back" data-bo-sec="inicio">← Inicio</button>
        <h2><i class="bo-pano-rec" aria-hidden="true"></i>MONITOREO EN VIVO · EVALUACIÓN GLOBAL · ${group}</h2>
      </div>
      <div class="bo-pano-sum">
        <b>${ex.active ? 'EXAMEN EN CURSO' : 'SALA DE ESPERA'}</b>
        <span class="mono">${ex.active ? 'EN EXAMEN' : 'CONECTADOS'}: <em>${ex.active ? inExam : joined}</em> RESIDENTES / ALERTAS ACTIVAS <em class="${alerts ? 'is-red' : ''}">[${String(alerts).padStart(2, '0')}]</em></span>
      </div>
      <div class="bo-pano-clockbox">
        <span class="bo-pano-clock mono" data-pano-clock>${panoClockText(ex)}</span>
        <small class="mono">${ex.active && ex.startedAt ? 'TIEMPO TRANSCURRIDO' : 'HORA LOCAL'}</small>
      </div>
      <div class="bo-pano-rings">
        ${panoRing(Math.round((joined / total) * 100), 'CONEX')}
        ${panoRing(Math.round((done / total) * 100), 'ENTREG', 'is-teal')}
        ${panoRing(alerts ? Math.round((alerts / total) * 100) : 0, 'ALERT', alerts ? 'is-red' : '')}
      </div>
    </header>
    <div class="bo-pano-grid" role="list">
      ${shown.length ? shown.map((x) => panoTileHTML(x.r, ex, rows.indexOf(x.r))).join('') : '<p class="bo-pano-empty mono">SIN ALERTAS ACTIVAS · TODO EN ORDEN</p>'}
    </div>
    <footer class="bo-pano-foot-bar mono">
      <span class="bo-pano-legend"><i class="l-exam"></i>ACTIVO <i class="l-done"></i>FINALIZADO <i class="l-out"></i>FUERA DE FOCO <i class="l-locked"></i>BLOQUEADO <i class="l-idle"></i>SIN ENTRAR</span>
      <button type="button" class="bo-bracket-btn ${panoAlertsOnly ? 'is-on' : ''}" data-bo-pano-filter>⚑ ${panoAlertsOnly ? 'VER TODOS' : 'FILTRAR ALERTAS'} <em>[${String(alerts).padStart(2, '0')}]</em></button>
      <span class="bo-pano-conn"><i></i>CONEXIÓN ESTABLE [HUD v4.1]</span>
    </footer>
  </section>`;
}

/* ------------------------------------------------------------------
   Menú grande del panel docente · secciones
   ------------------------------------------------------------------ */
const SEC_KEY = 'bo:panel-sec';
const SECTIONS = [
  { id: 'panorama', ico: '🛰', title: 'Vista panorámica', sub: 'Todos los residentes en una sola pantalla', c: '#6fe3e0' },
  { id: 'stats', ico: '📊', title: 'Estadísticas', sub: 'Promedio del grupo y qué contestó cada pregunta', c: 'var(--cyan)' },
  { id: 'progreso', ico: '⏱', title: 'Progreso', sub: 'En qué pregunta va cada residente, en vivo', c: '#3ccf8e' },
  { id: 'ranking', ico: '🏆', title: 'Ranking', sub: 'Podio y clasificación del grupo', c: '#ffc857' },
  { id: 'perfiles', ico: '🩺', title: 'Residentes', sub: 'Detalle, respuestas y temas de cada residente', c: '#8ab4ff' },
  { id: 'vigilancia', ico: '🚨', title: 'Vigilancia en vivo', sub: 'Salidas de pantalla, interrupciones y bloqueos', c: 'var(--crimson)' },
  { id: 'mensajes', ico: '✉️', title: 'Mensajes y alertas', sub: 'Escriba a todos o a un residente', c: '#c38bff' },
  { id: 'consola', ico: '🎛', title: 'Consola de examen', sub: 'Subir examen (Word), configurar y lanzar', c: '#ff8a5c' },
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

function tratadoCardHTML(compact = false) {
  return `<section class="card bo-tratado ${compact ? 'is-compact' : ''}" data-wing-enter>
    <div class="bo-tratado-ico" aria-hidden="true">📚</div>
    <div class="bo-tratado-body">
      <p class="mono ads-kicker">FUENTES DE LA APP</p>
      <h3>Tratado de Cirugía General y Schwartz</h3>
      <p>Todo el contenido de CALOT y las preguntas de repaso están basados en el <b>Tratado de Cirugía General</b> y en <b>Schwartz · Principios de Cirugía</b>. Puede consultar ahí la información de cada pregunta; en el detalle de cada residente, el botón <b>«Ver en la app»</b> abre el fragmento del resumen que corresponde.</p>
    </div>
  </section>`;
}

function voiceBarHTML() {
  const muted = isVoiceMuted();
  return `<div class="bo-voice-bar" data-bo-voicebar>
    <button type="button" class="btn btn-sm btn-ghost" data-bo-voice="toggle" aria-pressed="${muted ? 'false' : 'true'}">${muted ? '🔇 Voz guía apagada' : '🔊 Voz guía activa'}</button>
    <button type="button" class="btn btn-sm btn-ghost" data-bo-voice="replay">↻ Escuchar bienvenida</button>
    ${voiceUnlocked() || muted ? '' : '<span class="mono bo-voice-hint">Toque cualquier parte para activar la voz</span>'}
  </div>`;
}

/* ---------- Piezas del HUD (mini gráficas estables entre actualizaciones) ---------- */
const seeded = (key) => {
  let h = 2166136261;
  for (const ch of String(key)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000) / 1000; };
};
const hudMeter = (ratio, tone = 'red', segs = 24) => {
  const on = Math.round(Math.max(0, Math.min(1, ratio)) * segs);
  return `<span class="bo-hud-meter is-${tone}" aria-hidden="true">${Array.from({ length: segs }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</span>`;
};
const hudSpark = (key, cls = '') => {
  const rnd = seeded(key);
  let d = 'M0 30';
  for (let x = 6; x <= 120; x += 6) {
    const spike = rnd() > 0.82 ? rnd() * 22 : rnd() * 8;
    d += ` L${x} ${(30 - spike).toFixed(1)}`;
  }
  return `<svg class="bo-hud-spark ${cls}" viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true"><path class="base" d="${d}"/><path class="run" d="${d}"/></svg>`;
};
const HUD_EKG = 'M0 22 H22 L27 22 L31 12 L35 32 L39 4 L44 36 L48 22 H70 L74 18 L78 22 H100 L104 22 L108 12 L112 32 L116 4 L121 36 L125 22 H150';
const hudEkg = () => `<svg class="bo-hud-spark is-ekg" viewBox="0 0 150 40" preserveAspectRatio="none" aria-hidden="true"><path class="base" d="${HUD_EKG}"/><path class="run" d="${HUD_EKG}"/></svg>`;
const hudWave = () => {
  let d = 'M0 16';
  for (let x = 0; x <= 100; x += 2) {
    const env = Math.exp(-(((x - 50) / 22) ** 2));
    d += ` L${x} ${(16 + Math.sin(x * 1.3) * 13 * env).toFixed(1)}`;
  }
  return `<svg class="bo-hud-wave" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
};
const hudSpectrum = (key, n = 34, cls = '') => {
  const rnd = seeded(key);
  return `<span class="bo-hud-spec ${cls}" aria-hidden="true">${Array.from({ length: n }, (_, i) => {
    const env = Math.exp(-(((i - n * 0.45) / (n * 0.3)) ** 2));
    const h = Math.round(12 + env * 78 + rnd() * 18);
    return `<i style="--h:${Math.min(100, h)}%;--d:${(rnd() * 1.4).toFixed(2)}s"></i>`;
  }).join('')}</span>`;
};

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
  const card = (s, idx) => {
    const [big, label] = stat[s.id] || ['', ''];
    const hot = ((s.id === 'vigilancia' || s.id === 'panorama') && alerts) || (s.id === 'consola' && ex.active);
    const viz = s.id === 'panorama'
      ? `<span class="bo-hcard-tiles">${Array.from({ length: 21 }, (_, k) => `<i style="--k:${k}"></i>`).join('')}</span>`
      : s.id === 'consola' || s.id === 'vigilancia'
      ? `<span class="bo-hcard-streak"><i></i><i></i><i></i></span>`
      : hudSpectrum(s.id, 30);
    return `<button type="button" class="bo-hcard ${hot ? 'is-hot' : ''}" style="--c:${s.c};--i:${idx}" data-bo-sec="${s.id}">
      <span class="bo-hcard-head">
        <span class="bo-hcard-ico" aria-hidden="true">${s.ico}<i></i></span>
        <span class="bo-hcard-txt"><b>${s.title}</b><small>( ${esc(big)} · ${esc(label)} )</small></span>
      </span>
      <span class="bo-hcard-how">${MENU_HOW[s.id] || s.sub}</span>
      <span class="bo-hcard-viz">${viz}<em class="bo-hcard-go">ABRIR →</em></span>
    </button>`;
  };
  return `<nav class="bo-mgroups" aria-label="Secciones del panel">
    ${MENU_GROUPS.map((g) => `<section class="bo-mgroup">
      <header class="bo-mgroup-head"><span class="bo-mgroup-step">${g.step}</span><b>${g.title}</b><small>${g.hint}</small><i aria-hidden="true"></i></header>
      <div class="bo-mgroup-grid">${g.ids.map((id, i) => card(secById(id), i)).join('')}</div>
    </section>`).join('')}
  </nav>`;
}

function secHeadHTML(sec) {
  const s = secById(sec);
  return `<div class="bo-sec-bar" data-wing-enter>
    <button type="button" class="btn btn-sm btn-ghost bo-sec-back" data-bo-sec="inicio">← Inicio</button>
    <h2 class="bo-sec-title"><span aria-hidden="true">${s.ico}</span> ${s.title}</h2>
    <nav class="bo-sec-tabs" aria-label="Otras secciones">${SECTIONS.filter((x) => x.id !== sec).map((x) => `<button type="button" class="bo-sec-tab" data-bo-sec="${x.id}" title="${x.title}">${x.ico}<span>${x.title}</span></button>`).join('')}</nav>
  </div>`;
}

function messagesHTML(ex) {
  const list = (Array.isArray(ex.msgs) ? ex.msgs : []).slice().reverse();
  const nameOf = (id) => (id === 'all' ? 'Todos' : ALL_RESIDENTS.find((r) => r.id === id)?.name || id);
  const left = 280 - (msgDraft.text || '').length;
  return `<section class="card bo-msg-card" data-wing-enter data-bo-msgform>
    <p class="mono ads-kicker">ENVIAR</p>
    <div class="bo-msg-grid">
      <label class="bo-field"><span class="mono">PARA</span>
        <select class="input" data-bo-msg="to">
          <option value="all" ${msgDraft.to === 'all' ? 'selected' : ''}>Todos los residentes (R1–R4)</option>
          ${ALL_RESIDENTS.map((r) => `<option value="${r.id}" ${msgDraft.to === r.id ? 'selected' : ''}>[${esc(r.grade)}] ${esc(r.name)}</option>`).join('')}
        </select>
      </label>
      <div class="bo-field"><span class="mono">TIPO</span>
        <div class="bo-msg-kind" role="radiogroup">
          <button type="button" role="radio" aria-checked="${msgDraft.kind === 'mensaje'}" class="${msgDraft.kind === 'mensaje' ? 'is-on' : ''}" data-bo-msgkind="mensaje">✉ Mensaje<small>Banner arriba</small></button>
          <button type="button" role="radio" aria-checked="${msgDraft.kind === 'alerta'}" class="${msgDraft.kind === 'alerta' ? 'is-on is-alert' : ''}" data-bo-msgkind="alerta">⚠ Alerta<small>Ventana + tono suave</small></button>
        </div>
      </div>
    </div>
    <label class="bo-field"><span class="mono">TEXTO <small class="muted" data-bo-msg-left>${left}</small></span>
      <textarea class="input bo-msg-text" rows="3" maxlength="280" placeholder="Escriba su mensaje…" data-bo-msg="text">${esc(msgDraft.text || '')}</textarea>
    </label>
    <div class="bo-msg-tpl">${MSG_TEMPLATES.map((x, i) => `<button type="button" class="bo-chip" data-bo-msgtpl="${i}">${esc(x)}</button>`).join('')}</div>
    <button type="button" class="btn btn-glow bo-msg-send" data-bo-act="msg-send" ${msgBusy ? 'disabled' : ''}>${msgBusy ? 'Enviando…' : msgDraft.kind === 'alerta' ? '⚠ Enviar alerta' : '✉ Enviar mensaje'}</button>
  </section>
  <section class="card bo-msg-card" data-wing-enter>
    <p class="mono ads-kicker">ENVIADOS</p>
    ${list.length ? `<ul class="bo-msg-sent">${list.map((m) => `<li class="${m.kind === 'alerta' ? 'is-alert' : ''}">
      <span class="mono">${m.kind === 'alerta' ? '⚠' : '✉'} ${esc(nameOf(m.to))} · ${esc(fmtClockTime(m.at))}</span>
      <p>${esc(m.text)}</p></li>`).join('')}</ul>` : '<p class="muted mono">Todavía no ha enviado mensajes.</p>'}
  </section>`;
}

function fmtClockTime(ts) {
  try { return new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

function hudHeroHTML(rows, ex, gradeFilterBar) {
  const joined = rows.filter((r) => r.hasJoined).length;
  const blocked = rows.filter((r) => r.state === 'bloqueado_trampa').length;
  const total = rows.length;
  const owner = isOwner();
  return `<header class="bo-hud" data-wing-enter>
    <div class="bo-hud-top">
      <p class="bo-hud-kicker"><i aria-hidden="true"></i>CENTRO DE MANDO · COORDINACIÓN DOCENTE</p>
      <span class="bo-hud-id" aria-hidden="true"><i></i>USER: ACTIVE // ID-72<i></i></span>
      <div class="bo-hud-actions">
        ${owner ? `<button type="button" class="bo-bracket-btn" data-bo-act="switch-card">← Ver grupos</button>` : ''}
        <span class="bo-hud-tag" aria-hidden="true">MANDO // COR. DOCENTE</span>
        <button type="button" class="bo-logout" data-bo-act="logout" aria-label="Cerrar sesión del panel"><span aria-hidden="true">⏻</span> Salir</button>
      </div>
    </div>
    <h1 class="bo-hud-title">${owner
      ? '<span class="bo-chrome">Bienvenido, Dr.</span> <em><span data-hud-name>Mario</span><i class="bo-hud-flare" aria-hidden="true"></i></em>'
      : '<span class="bo-chrome">Bienvenida, Dra. Araceli</span> <em><span data-hud-name>Hernández</span><i class="bo-hud-flare" aria-hidden="true"></i></em>'}</h1>
    <div class="bo-hud-stats" role="list" aria-label="Estado en vivo">
      <div class="bo-hud-stat" role="listitem">
        <div class="bo-hud-num"><b>${joined}</b><small>CONECTADOS</small></div>
        <div class="bo-hud-viz">${hudMeter(total ? joined / total : 0, 'red')}<span class="bo-hud-micro">LINK ${String(joined).padStart(2, '0')}/${total} · SYNC</span></div>
      </div>
      <div class="bo-hud-stat" role="listitem">
        <div class="bo-hud-num"><b>${total}</b><small>RESIDENTES ${gradeFilter === 'ALL' ? 'R1–R4' : gradeFilter}</small></div>
        <div class="bo-hud-viz">${hudMeter(1, 'white')}<span class="bo-hud-micro">ROSTER · ${gradeFilter === 'ALL' ? '4 GRADOS' : gradeFilter}</span></div>
      </div>
      <div class="bo-hud-stat ${ex.active ? 'is-live' : ''}" role="listitem">
        <div class="bo-hud-num"><b>${ex.active ? 'EN VIVO' : 'LISTO'}</b><small>${ex.active ? esc(ex.topicLabel || 'EXAMEN') : 'SALA DE ESPERA'}</small></div>
        <div class="bo-hud-viz">${hudSpark('estado', 'is-teal')}</div>
      </div>
      <div class="bo-hud-stat ${blocked ? 'is-hot' : ''}" role="listitem">
        <div class="bo-hud-num"><b>${blocked}</b><small>BLOQUEADOS</small></div>
        <div class="bo-hud-viz">${hudEkg()}</div>
      </div>
    </div>
    <p class="bo-hud-lead">Elija una sección. Los residentes esperan en sala hasta que lance el examen desde la <b>Consola de examen</b>.</p>
    <div class="bo-hud-row">${gradeFilterBar}${hudWave()}</div>
    <div class="bo-hud-row">${voiceBarHTML()}${hudSpectrum('voz', 40, 'is-voice')}</div>
    <span class="bo-hud-ruler" aria-hidden="true"></span>
  </header>`;
}

let lastPaintSec = null;
export function render() {
  const rows = buildRows();
  // Las animaciones de entrada solo corren al llegar a una sección, no en cada actualización del tablero
  const introPaint = lastPaintSec !== getSec();
  lastPaintSec = getSec();
  const ex = board.exam || {};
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
  <div class="ads-kpis" data-wing-enter>
    <article class="card lamp" style="--c:var(--cyan)">
      <p class="mono">${gradeFilter === 'ALL' ? 'Residentes conectados' : `${gradeFilter} conectados`}</p>
      <div class="big"><span>${conectados}<small>/${rows.length}</small></span></div>
      <p class="muted"><b>${navegando}</b> en sala de espera · <b>${enExamen}</b> contestando</p>
    </article>
    <article class="card lamp" style="--c:var(--crimson)">
      <p class="mono">Estado del examen</p>
      <div class="big"><span>${ex.active ? 'ACTIVO' : 'EN ESPERA'}</span></div>
      <p class="muted">${ex.active ? `${esc(ex.topicLabel)} · ${ex.questionCount} preg.` : 'Los residentes están en sala de espera'}</p>
    </article>
    <article class="card lamp" style="--c:var(--repaso)">
      <p class="mono">Exámenes entregados</p>
      <div class="big"><span>${entregadosList.length}<small>/${conectados || rows.length}</small></span></div>
      <p class="muted">Promedio actual: <b>${prom}%</b></p>
    </article>
    <article class="card lamp ads-kpi-alert" style="--c:var(--crimson)">
      <p class="mono">Vigilancia Anti-Trampa</p>
      <div class="big"><span>${conSalidas}</span></div>
      <p class="muted"><b>${bloqueadosList.length}</b> bloqueados esperando su decisión${conInterrupciones ? ` · <b style="color:#e6a700">${conInterrupciones}</b> con interrupciones` : ''}</p>
    </article>
    <article class="card lamp" style="--c:${badBrowsers ? 'var(--crimson)' : 'var(--cyan)'}">
      <p class="mono">Navegadores</p>
      <div class="big"><span>${okBrowsers}<small>/${withBrowser.length}</small></span></div>
      <p class="muted bo-browser-summary">${okBrowsers} en Safari/Chrome · <b class="${badBrowsers ? 'is-bad' : ''}">${badBrowsers} ${badBrowsers === 1 ? 'navegador no permitido' : 'navegadores no permitidos'}</b></p>
    </article>
  </div>`;
  const targetGrade = formDraft.targetGrade || gradeFilter || 'ALL';
  const targetLabel = targetGrade === 'ALL' ? 'TODOS (R1–R4)' : `SOLO ${targetGrade}`;
  const activeTargetLabel = (ex.targetGrade && ex.targetGrade !== 'ALL') ? ex.targetGrade : 'R1–R4';
  const consoleHTML = () => `
  <section class="card bo-control-card" data-wing-enter>
    <div class="ads-sec-head">
      <div>
        <p class="mono ads-kicker">CONFIGURACIÓN Y DISPARO POR GRADO</p>
        <h2>Consola de Mando · Evaluación ${targetGrade === 'ALL' ? 'R1–R4' : targetGrade}</h2>
      </div>
      <div class="bo-control-actions">
        <button type="button" class="btn btn-sm btn-ghost" data-bo-act="csv">${icon('clipboard')} Descargar Excel (CSV)</button>
        <button type="button" class="btn btn-sm btn-ghost" data-bo-act="reset">${icon('trash')} Reiniciar sala en cero</button>
      </div>
    </div>

    <div class="bo-config-grid">
      <label class="bo-field">
        <span class="mono">GRADO A EVALUAR</span>
        <select class="input" data-bo-cfg="targetGrade">
          <option value="ALL" ${targetGrade === 'ALL' ? 'selected' : ''}>Todos los grados (R1–R4 · ${ALL_RESIDENTS.length})</option>
          <option value="R1" ${targetGrade === 'R1' ? 'selected' : ''}>Solo R1 · Primer Año (${RESIDENTS_BY_GRADE.R1.length})</option>
          <option value="R2" ${targetGrade === 'R2' ? 'selected' : ''}>Solo R2 · Segundo Año (${RESIDENTS_BY_GRADE.R2.length})</option>
          <option value="R3" ${targetGrade === 'R3' ? 'selected' : ''}>Solo R3 · Tercer Año (${RESIDENTS_BY_GRADE.R3.length})</option>
          <option value="R4" ${targetGrade === 'R4' ? 'selected' : ''}>Solo R4 · Cuarto Año (${RESIDENTS_BY_GRADE.R4.length})</option>
        </select>
      </label>
      <label class="bo-field">
        <span class="mono">PREGUNTAS</span>
        <select class="input" data-bo-cfg="source">
          <option value="banco" ${useCustomSource(ex) ? '' : 'selected'}>Banco CALOT (por tema)</option>
          ${ex.custom ? `<option value="custom" ${useCustomSource(ex) ? 'selected' : ''}>📄 ${esc(ex.custom.title)} (${ex.custom.count})</option>` : ''}
        </select>
      </label>
      ${useCustomSource(ex) ? '' : `<label class="bo-field">
        <span class="mono">MÓDULO DEL EXAMEN</span>
        <select class="input" data-bo-cfg="topic">
          ${TOPIC_OPTIONS.map((t) => `<option value="${t.id}" ${formDraft.topic === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}
        </select>
      </label>
      <label class="bo-field">
        <span class="mono">REACTIVOS</span>
        <select class="input" data-bo-cfg="questionCount">
          ${[10, 15, 20, 25, 30].map((n) => `<option value="${n}" ${Number(formDraft.questionCount) === n ? 'selected' : ''}>${n} preguntas</option>`).join('')}
        </select>
      </label>`}
      <label class="bo-field">
        <span class="mono">TIEMPO LÍMITE</span>
        <select class="input" data-bo-cfg="durationMin">
          ${[15, 20, 30, 45, 60, 90].map((m) => `<option value="${m}" ${Number(formDraft.durationMin) === m ? 'selected' : ''}>${m} minutos</option>`).join('')}
        </select>
      </label>
      <label class="bo-field">
        <span class="mono">CANDADO ANTI-TRAMPA</span>
        <select class="input" data-bo-cfg="strictMode">
          <option value="2strikes" ${formDraft.strictMode === '2strikes' ? 'selected' : ''}>Bloquear a la 2.ª salida de pantalla</option>
          <option value="1strike" ${formDraft.strictMode === '1strike' ? 'selected' : ''}>Muerte súbita (bloquear a la 1.ª salida)</option>
          <option value="warn" ${formDraft.strictMode === 'warn' ? 'selected' : ''}>Solo alertar y registrar salidas</option>
        </select>
      </label>
    </div>

    <div class="bo-launch-bar">
      ${!ex.active ? `
        <button type="button" class="btn btn-glow lg bo-launch-btn" data-bo-act="launch">
          🔴 INICIAR EXAMEN PARA ${targetLabel}
        </button>
      ` : `
        <button type="button" class="btn btn-glow lg bo-launch-btn is-running" data-bo-act="preview-lock">
          👁 VER EXAMEN EN VIVO (${activeTargetLabel})
        </button>
        <button type="button" class="btn btn-metal lg" data-bo-act="reopen">
          🔓 SUSPENDER EXAMEN (${activeTargetLabel})
        </button>
        <button type="button" class="btn btn-ghost lg" data-bo-act="stop">
          ⏹ CERRAR EXAMEN DEFINITIVO
        </button>
      `}
    </div>
  </section>`;

  let body = '';
  if (sec === 'inicio') {
    body = `${menuHTML(rows, ex)}${tratadoCardHTML()}`;
  } else if (sec === 'panorama') {
    body = panoramaHTML(rows, ex);
  } else if (sec === 'stats') {
    body = `${secHeadHTML(sec)}${kpisHTML()}${dashboardSectionHTML('stats', rows, ex, liveResults)}`;
  } else if (sec === 'progreso' || sec === 'ranking') {
    body = `${secHeadHTML(sec)}${dashboardSectionHTML(sec, rows, ex, liveResults)}`;
  } else if (sec === 'perfiles') {
    body = `${secHeadHTML(sec)}${controlRoomHTML(rows, ex)}${tratadoCardHTML(true)}`;
  } else if (sec === 'vigilancia') {
    body = `${secHeadHTML(sec)}${vigilanceSummaryHTML(rows, ex)}${dashboardSectionHTML('vigilancia', rows, ex, liveResults)}`;
  } else if (sec === 'mensajes') {
    body = `${secHeadHTML(sec)}${messagesHTML(ex)}`;
  } else if (sec === 'consola') {
    body = `${secHeadHTML(sec)}${customExamCardHTML(ex)}${consoleHTML()}`;
  }

  const gradeFilterBar = `
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px" role="group" aria-label="Filtrar por grado">
      ${['ALL', 'R1', 'R2', 'R3', 'R4'].map((g) => {
        const label = g === 'ALL' ? `Todos (${ALL_RESIDENTS.length})` : `${g} (${(RESIDENTS_BY_GRADE[g] || []).length})`;
        return `<button type="button" class="btn btn-sm ${gradeFilter === g ? 'btn-glow' : 'btn-ghost'}" data-bo-grade="${g}">${label}</button>`;
      }).join('')}
    </div>`;

  return `
<div class="ads-view bo-panel is-sec-${sec}${introPaint ? ' is-intro' : ''}">
  ${sec === 'inicio' ? hudHeroHTML(rows, ex, gradeFilterBar) : sec === 'panorama' ? '' : `<header class="page-head wing-hero is-stats ads-hero is-compact" data-wing-enter>
    <div class="wing-top-bar">
      ${isOwner() ? '<span class="mono wing-badge">PANEL DOCENTE R1–R4 · CONTROL</span>' : ''}
      <div class="wing-top-actions">
        <span class="mono wing-live-pill ads-private"><i class="wing-dot" aria-hidden="true"></i>${ex.active ? '🔴 EXAMEN EN CURSO' : '🟢 SALA DE ESPERA'}</span>
        ${isOwner() ? `<button type="button" class="btn btn-sm btn-ghost" data-bo-act="switch-card">${icon('arrowL')} Ver grupos R1–R4</button>` : ''}
        <button type="button" class="bo-logout" data-bo-act="logout" aria-label="Cerrar sesión del panel"><span aria-hidden="true">⏻</span> Cerrar sesión</button>
      </div>
    </div>
    ${gradeFilterBar}
    ${voiceBarHTML()}
  </header>`}

  ${body}
</div>`;
}

function vigilanceSummaryHTML(rows, ex) {
  const blocked = rows.filter((r) => r.state === 'bloqueado_trampa');
  const out = rows.filter((r) => r.strikes > 0);
  const tabs = rows.filter((r) => r.events.some((e) => e.k === 'pestana'));
  const ints = rows.filter((r) => r.events.some((e) => e.k === 'interrupcion'));
  const card = (r, why, cls) => `<li class="${cls}"><b>${esc(r.name)}</b><span class="mono">${why}</span>${r.state === 'bloqueado_trampa' ? `<button type="button" class="btn btn-sm btn-glow" data-bo-unlock="${r.id}">🔓 Autorizar</button>` : ''}</li>`;
  const items = [
    ...blocked.map((r) => card(r, `🔒 Bloqueado · ${r.strikes} salidas · necesita su autorización`, 'is-blocked')),
    ...out.filter((r) => r.state !== 'bloqueado_trampa').map((r) => card(r, `🚪 ${r.strikes} salida${r.strikes === 1 ? '' : 's'}`, 'is-out')),
    ...ints.filter((r) => !out.includes(r)).map((r) => card(r, '🟡 Interrupción (Siri, notificación…)', 'is-int')),
    ...tabs.map((r) => card(r, `🧪 ${r.events.filter((e) => e.k === 'pestana').length} cambio(s) de pestaña · modo prueba, no cuenta`, 'is-test')),
  ];
  return `<section class="card bo-vig" data-wing-enter>
    <div class="bo-vig-stats">
      <div class="${blocked.length ? 'is-hot' : ''}"><b>${blocked.length}</b><span class="mono">BLOQUEADOS</span></div>
      <div><b>${out.length}</b><span class="mono">CON SALIDAS</span></div>
      <div><b>${ints.length}</b><span class="mono">INTERRUPCIONES</span></div>
      <div><b>${rows.filter((r) => r.isOnline).length}</b><span class="mono">EN LÍNEA</span></div>
    </div>
    ${items.length ? `<ul class="bo-vig-list">${items.join('')}</ul>` : `<p class="muted mono">🟢 ${ex.active ? 'Nadie ha salido de la pantalla.' : 'Sin incidencias registradas.'}</p>`}
  </section>`;
}

/* ------------------------------------------------------------------
   Avisos de voz para la doctora (comparando con la lectura anterior)
   ------------------------------------------------------------------ */
let voiceWired = false;
let voiceSnap = null; // { sessionId, active, res: { id: { st, exits, locked } } }
const fiveMinSaid = new Set();
function snapOf(b) {
  const ex = b?.exam || {};
  const res = {};
  for (const r of ALL_RESIDENTS) {
    const x = b?.residents?.[r.id];
    const ev = Array.isArray(x?.events) ? x.events : [];
    res[r.id] = {
      st: x?.state || '',
      exits: ev.filter((e) => e.k === 'salida' || e.k === 'recarga' || e.k === 'pestana').length,
      locked: Boolean(x?.locked) || x?.state === 'bloqueado_trampa',
      joined: Number(x?.lastSeen) > 0 && x?.sessionId === ex.sessionId,
    };
  }
  return { sessionId: ex.sessionId, active: Boolean(ex.active), res };
}
function detectVoiceEvents(b) {
  const next = snapOf(b);
  const prev = voiceSnap;
  voiceSnap = next;
  if (!prev) return; // la primera lectura nunca dispara avisos
  const sameSession = prev.sessionId === next.sessionId;
  if (next.active && (!prev.active || !sameSession)) { say('examen-comenzo', { front: true }); return; }
  if (!next.active || !sameSession) return;
  let newlyDone = 0;
  for (const r of ALL_RESIDENTS) {
    const a = prev.res[r.id];
    const z = next.res[r.id];
    if (!a || !z) continue;
    if (z.locked && !a.locked) say(`bloqueado-${r.id}`, { front: true });
    else if (z.exits > a.exits) say(`salio-${r.id}`);
    if (z.st === 'entregado' && a.st !== 'entregado') { newlyDone += 1; say(`termino-${r.id}`); }
  }
  if (newlyDone) {
    const inExam = ALL_RESIDENTS.filter((r) => next.res[r.id].joined || next.res[r.id].st === 'entregado' || next.res[r.id].st === 'en_examen');
    if (inExam.length && inExam.every((r) => next.res[r.id].st === 'entregado')) say('todos-terminaron');
  }
}

// Fondo de red neuronal persistente: vive fuera de la vista para no reiniciarse
// en cada actualización del tablero; se retira al salir del panel.
let panelNeural = null;
function ensurePanelNeural() {
  if (panelNeural) return;
  const space = document.createElement('div');
  space.className = 'bo-space';
  space.setAttribute('aria-hidden', 'true');
  space.innerHTML = '<i class="neb n1"></i><i class="neb n2"></i><i class="neb n3"></i><i class="stars"></i><i class="stars s2"></i>'
    + Array.from({ length: 9 }, (_, i) => `<i class="bokeh b${i}"></i>`).join('');
  const canvas = document.createElement('canvas');
  canvas.className = 'bo-neural-canvas bo-panel-neural';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  document.body.prepend(space);
  const net = mountNeural(canvas, { rgb: '255, 31, 61', density: 0.8, focus: { x: 0.5, y: 0.3 } });
  const onHash = () => {
    if (/^#\/adscrito/.test(location.hash)) return;
    net.stop();
    canvas.remove();
    space.remove();
    window.removeEventListener('hashchange', onHash);
    panelNeural = null;
    lastPaintSec = null;
    heroScrambled = false;
  };
  window.addEventListener('hashchange', onHash);
  panelNeural = net;
}

let heroScrambled = false;

export function mount(root, rerender) {
  ensurePanelNeural();
  if (!heroScrambled) {
    heroScrambled = true;
    const em = root.querySelector('[data-hud-name]');
    if (em) scrambleText(em, em.textContent, { duration: 900, delay: 350 });
  }
  // Voz guía: se desbloquea con el primer gesto dentro del panel
  if (!voiceWired) {
    voiceWired = true;
    // Solo mientras el panel docente está en pantalla
    const onGesture = () => { if (document.querySelector('.bo-panel')) unlockDocenteVoice(); };
    document.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    document.addEventListener('keydown', onGesture, { capture: true });
    onVoiceChange(() => {
      const bar = document.querySelector('.bo-panel [data-bo-voicebar]');
      if (bar) bar.outerHTML = voiceBarHTML();
    });
    window.addEventListener('hashchange', () => { if (!/adscrito/.test(location.hash)) stopVoice(); });
  }
  welcomeOnce();

  const keep = () => {
    if (!root.isConnected) return;
    if (document.activeElement?.closest?.('[data-bo-msgform]') && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    // No redibujar si la doctora tiene abierto un <select> o está editando el examen
    if (document.activeElement && document.activeElement.tagName === 'SELECT') return;
    if (document.activeElement?.closest?.('[data-bo-import]') && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    rerender({ keepScroll: true });
  };

  const pull = async (forceRender = false) => {
    try {
      const data = await fetchExamBoard();
      if (data?.exam) {
        const nextSig = boardSig(data);
        const changed = nextSig !== lastSig;
        board = data;
        lastSig = nextSig;
        try { detectVoiceEvents(data); } catch {}
        let resChanged = false;
        const ex = data.exam;
        // Tablero en vivo: con examen cargado se traen las respuestas de todos cada ~6 s
        const wantResults = ex.source === 'custom' && ex.startedAt && (ex.active ? (pullCount++ % 2 === 0 || changed) : (!liveResults || changed));
        if (wantResults) {
          try {
            const r = await adminExamAction('results');
            const sig = JSON.stringify(r?.picks || {});
            if (sig !== liveSig) { liveSig = sig; resChanged = true; }
            liveResults = r;
          } catch {}
        } else if (ex.source !== 'custom' && liveResults) {
          liveResults = null;
          liveSig = '';
          resChanged = true;
        }
        if (changed || forceRender || resChanged) keep();
      }
    } catch {}
  };

  if (!firstPullDone) {
    firstPullDone = true;
    pull(true);
  }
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
    const ex5 = board.exam || {};
    if (ex5.active && ex5.startedAt && ex5.sessionId && !fiveMinSaid.has(ex5.sessionId)) {
      const left = ex5.startedAt + (Number(ex5.durationMin) || 20) * 60000 - Date.now();
      if (left > 0 && left <= 300000) {
        fiveMinSaid.add(ex5.sessionId);
        // Solo si ya lo veníamos siguiendo (no al abrir el panel con <4 min)
        if (voiceSnap && left > 240000) say('cinco-minutos', { front: true });
      }
    }
    const pc = root.querySelector('[data-pano-clock]');
    if (pc) pc.textContent = panoClockText(board.exam || {});
    root.querySelectorAll('[data-bo-clock]').forEach((el) => {
      const end = Number(el.dataset.boClock) || 0;
      if (!end || !board.exam?.active) return;
      const t = Math.max(0, Math.round((end - Date.now()) / 1000));
      el.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    });
  }, 1000);

  const loadDraft = (parsed, title) => {
    importDraft = {
      title: title || 'Examen departamental R2',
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
      gradeFilter = sel.value;
      rerenderNow();
      return;
    }
    if (key === 'source') rerenderNow();
  });

  root.addEventListener('click', async (e) => {
    const gradeBtn = e.target.closest('[data-bo-grade]');
    if (gradeBtn) {
      gradeFilter = gradeBtn.dataset.boGrade || 'ALL';
      formDraft.targetGrade = gradeFilter;
      boSfx('hover');
      rerenderNow();
      return;
    }
    const secBtn = e.target.closest('[data-bo-sec]');
    if (secBtn) {
      const v = secBtn.dataset.boSec;
      setSec(v);
      boSfx(v === 'inicio' ? 'back' : 'grade');
      if (v !== 'inicio') say(`sec-${v}`, { ttl: 6000 });
      rerender({ keepScroll: false });
      requestAnimationFrame(() => { try { window.scrollTo({ top: 0 }); root.closest('main, .main, #app')?.scrollTo?.({ top: 0 }); } catch {} });
      return;
    }
    const vBtn = e.target.closest('[data-bo-voice]');
    if (vBtn) {
      unlockDocenteVoice();
      if (vBtn.dataset.boVoice === 'toggle') {
        const m = !isVoiceMuted();
        setVoiceMuted(m);
        toast(m ? 'Voz guía apagada' : 'Voz guía activada');
      } else {
        if (isVoiceMuted()) setVoiceMuted(false);
        replayWelcome();
      }
      return;
    }
    const kBtn = e.target.closest('[data-bo-msgkind]');
    if (kBtn) { msgDraft.kind = kBtn.dataset.boMsgkind; rerenderNow(); return; }
    const tBtn = e.target.closest('[data-bo-msgtpl]');
    if (tBtn) { msgDraft.text = MSG_TEMPLATES[Number(tBtn.dataset.boMsgtpl)] || ''; rerenderNow(); return; }
    const fragBtn = e.target.closest('[data-bo-frag]');
    if (fragBtn) {
      const q = resultsData?.content?.questions?.[Number(fragBtn.dataset.boFrag)];
      if (!q) return;
      try {
        const rv = await import('../fx/exam-review.js?v=20261122l');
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
    const delBtn = e.target.closest('[data-bo-imp-del]');
    if (delBtn && importDraft) {
      importDraft.questions.splice(Number(delBtn.dataset.boImpDel), 1);
      rerenderNow();
      return;
    }
    const panoBtn = e.target.closest('[data-bo-pano]');
    if (panoBtn) {
      openCardId = panoBtn.dataset.boPano;
      resultsOpenFor = null;
      setSec('perfiles');
      boSfx('grade');
      rerender({ keepScroll: false });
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
      try { resultsData = await adminExamAction('results'); } catch { toast('No se pudieron cargar las respuestas'); }
      rerenderNow();
      return;
    }

    const unlockBtn = e.target.closest('[data-bo-unlock]');
    if (unlockBtn) {
      playUiSfx('click');
      const tid = unlockBtn.dataset.boUnlock;
      board = await adminExamAction('unlock_resident', { targetId: tid });
      toast(unlockBtn.hasAttribute('data-bo-release') ? 'Sesión liberada: el residente vuelve a la app' : 'Examen desbloqueado para el residente');
      keep();
      return;
    }

    const finBtn = e.target.closest('[data-bo-finish]');
    if (finBtn) {
      playUiSfx('click');
      const tid = finBtn.dataset.boFinish;
      board = await adminExamAction('force_finish_resident', { targetId: tid });
      toast('Examen cerrado y calificado');
      keep();
      return;
    }

    const actBtn = e.target.closest('[data-bo-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.boAct;
    playUiSfx('click');

    if (act === 'logout') {
      const live = Boolean(board.exam?.active);
      const msg = live
        ? '¿Cerrar sesión del panel?\n\nEl examen seguirá corriendo para los residentes. Podrá volver a entrar con su clave.'
        : '¿Cerrar sesión del panel?\n\nPodrá volver a entrar con su clave.';
      if (!window.confirm(msg)) return;
      boSfx('cancel');
      try { stopVoice(); } catch {}
      ['blackops:perfil', 'calot:perfil', 'calot:rol', 'blackops:booted:v4', 'blackops:booted:v3', 'calot:booted'].forEach((k) => {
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
      loadDraft(parseExamText(txt), 'Examen departamental R2');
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
        const r = await adminExamAction('get_exam');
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
      try { board = await adminExamAction('clear_exam'); lastSig = boardSig(board); toast('Examen borrado'); } catch { toast('No se pudo borrar'); }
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
      const qsList = importDraft.questions
        .map((q) => ({ stem: String(q.stem || '').trim(), options: q.options.map((o) => String(o || '').trim()), answer: q.answer }));
      if (board.exam?.active) {
        toast('Hay un examen en curso: finalízalo antes de guardar uno nuevo');
        return;
      }
      importBusy = true;
      rerenderNow();
      try {
        board = await adminExamAction('upload_exam', {
          title: importDraft.title,
          questions: qsList,
          device: currentBrowserInfo()?.label || '',
        });
        lastSig = boardSig(board);
        importDraft = null;
        formDraft.source = 'custom'; // la consola pasa sola a este examen
        toast(`🔒 Examen guardado cifrado (${qsList.length} preguntas) · listo en la Consola de Mando`);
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
        board = await adminExamAction('send_message', { to: msgDraft.to, kind: msgDraft.kind, text });
        lastSig = boardSig(board);
        const who = msgDraft.to === 'all' ? 'todos los residentes' : (ALL_RESIDENTS.find((r) => r.id === msgDraft.to)?.name || msgDraft.to);
        toast(`${msgDraft.kind === 'alerta' ? '⚠ Alerta' : '✉ Mensaje'} enviado a ${who}`);
        msgDraft.text = '';
      } catch (err) {
        toast(`No se pudo enviar (${String(err?.message || 'sin conexión')})`);
      }
      msgBusy = false;
      rerenderNow();
      return;
    }

    if (act === 'csv') {
      let detail = null;
      if (board.exam?.source === 'custom') {
        try { detail = await adminExamAction('results'); } catch {}
      }
      downloadCSV(buildRows(), detail);
      toast('Reporte CSV descargado');
      return;
    }

    if (act === 'preview-lock') {
      try { sessionStorage.setItem('bo:docente-preview', '1'); } catch {}
      location.hash = '#/inicio';
      return;
    }

    if (act === 'launch') {
      const topicObj = TOPIC_OPTIONS.find((t) => t.id === formDraft.topic) || TOPIC_OPTIONS[0];
      const custom = useCustomSource(board.exam || {});
      const tg = formDraft.targetGrade || gradeFilter || 'ALL';
      const whoLabel = tg === 'ALL' ? 'todos los grados (R1–R4)' : `el grupo ${tg}`;
      if (custom && !window.confirm(`¿Iniciar «${board.exam.custom.title}» (${board.exam.custom.count} preguntas) para ${whoLabel}?`)) return;
      board = await adminExamAction('launch', {
        source: custom ? 'custom' : 'banco',
        targetGrade: tg,
        topic: topicObj.id,
        topicLabel: custom ? board.exam?.custom?.title : `${topicObj.label}${tg !== 'ALL' ? ` · ${tg}` : ''}`,
        questionCount: Number(formDraft.questionCount) || 15,
        durationMin: Number(formDraft.durationMin) || 20,
        strictMode: formDraft.strictMode || '2strikes',
      });
      lastSig = boardSig(board);
      toast(`🔴 Examen iniciado para ${whoLabel}: ${custom ? board.exam?.topicLabel : topicObj.label}`);
      keep();
      return;
    }

    if (act === 'reopen') {
      board = await adminExamAction('reopen');
      lastSig = boardSig(board);
      toast('Bloqueo suspendido: los R2 pueden navegar de nuevo');
      keep();
      return;
    }

    if (act === 'stop') {
      board = await adminExamAction('stop');
      lastSig = boardSig(board);
      toast('Examen finalizado para todo el grupo');
      keep();
      return;
    }

    if (act === 'reset') {
      if (!window.confirm('¿Reiniciar la sala? Se borran los resultados y bitácoras de todos (el examen cargado se conserva).')) return;
      board = await adminExamAction('reset');
      lastSig = boardSig(board);
      toast('Sala de examen reiniciada en cero');
      keep();
    }
  });
}
