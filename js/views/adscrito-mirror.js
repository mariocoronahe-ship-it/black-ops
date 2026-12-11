/* ==========================================================================
   Anfiteatro · Vista en vivo del residente (pantalla dividida)
   La Dra. ve, sin tocar la pantalla del residente, la pregunta en la que va,
   los incisos en el mismo orden en que él los ve, lo que marcó, su mapa de
   avance, sus salidas de pantalla y el tiempo. Se actualiza cada ~2.5 s.
   También abre en otra pestaña (#/adscrito?espejo=ID) a pantalla completa.
   ========================================================================== */
import { esc } from '../ui.js?v=20261210f';
import { ALL_RESIDENTS } from '../perfil.js?v=20261210f';
import { examOrderFor, optionOrderFor, adminExamAction } from '../fx/exam-lockdown.js?v=20261210f';
import { caseOf } from '../fx/exam-cases.js?v=20261210f';
import { boSfx } from '../fx/bo-sfx.js?v=20261210f';
import { relatoHTML } from './salidas.js?v=20261210f';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
let el = null;
let timer = 0;
let curId = null;
let deps = null;
let res = null;
let showKey = false;
let lastQ = -1;

const ST = { navegando: 'En sala de espera', en_examen: 'Contestando', entregado: 'Entregó', bloqueado_trampa: 'Bloqueado', sin_entrar: 'Sin entrar' };

export function mirrorFromHash(d) {
  const m = (location.hash || '').match(/[?&]espejo=([a-z0-9_]+)/i);
  if (!m) return;
  openMirror(m[1], d, { full: true });
}

export function openMirror(id, d, { full = false } = {}) {
  deps = d;
  curId = id;
  res = null;
  lastQ = -1;
  if (!el || !el.isConnected) {
    el = document.createElement('aside');
    el.className = 'bo-mirror';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Vista en vivo del residente');
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => el.classList.add('is-in'));
  }
  el.classList.toggle('is-full', full);
  document.documentElement.classList.add('has-mirror');
  paint();
  clearTimeout(timer);
  poll();
}

function closeMirror() {
  clearTimeout(timer);
  document.removeEventListener('keydown', onKey);
  document.documentElement.classList.remove('has-mirror');
  if (!el) return;
  const node = el;
  el = null;
  if (/[?&]espejo=/.test(location.hash || '')) history.replaceState(null, '', '#/adscrito');
  node.classList.remove('is-in');
  setTimeout(() => node.remove(), 420);
  boSfx('back');
}

function onKey(e) {
  if (e.key === 'Escape') closeMirror();
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') step(e.key === 'ArrowRight' ? 1 : -1);
}

function peers() {
  const b = deps?.getBoard?.() || {};
  const me = ALL_RESIDENTS.find((x) => x.id === curId);
  return ALL_RESIDENTS.filter((x) => x.grade === me?.grade && b.residents?.[x.id]?.lastSeen);
}
function step(dir) {
  const list = peers();
  if (list.length < 2) return;
  const i = list.findIndex((x) => x.id === curId);
  openMirror(list[(i + dir + list.length) % list.length].id, deps, { full: el?.classList.contains('is-full') });
  boSfx('swap');
}

function onClick(e) {
  if (e.target.closest('[data-mx-close]')) { closeMirror(); return; }
  if (e.target.closest('[data-mx-key]')) { showKey = !showKey; paint(); return; }
  if (e.target.closest('[data-mx-prev]')) { step(-1); return; }
  if (e.target.closest('[data-mx-next]')) { step(1); return; }
  if (e.target.closest('[data-mx-reset]')) {
    const meta = ALL_RESIDENTS.find((x) => x.id === curId);
    if (!window.confirm(`¿Reiniciar el examen de ${meta?.name || curId} desde la pregunta 1?`)) return;
    adminExamAction('reset_resident', { targetId: curId }).then(() => poll()).catch(() => {});
    return;
  }
  if (e.target.closest('[data-mx-tab]')) {
    window.open(`${location.pathname}#/adscrito?espejo=${encodeURIComponent(curId)}`, '_blank', 'noopener');
  }
}

async function poll() {
  if (!el) return;
  const meta = ALL_RESIDENTS.find((x) => x.id === curId);
  const b = deps.getBoard() || {};
  const lx = b.exams?.[meta?.grade] || b.exam || {};
  if (lx.source === 'custom' && lx.startedAt) {
    try { res = await deps.adm('results', { grade: meta.grade }); } catch {}
  } else {
    res = null;
  }
  paint();
  timer = setTimeout(poll, 2500);
}

function fmtLeft(lx) {
  if (!lx.active || !lx.startedAt) return '—';
  const t = Math.max(0, Math.round((lx.startedAt + (lx.durationMin || 20) * 60000 - Date.now()) / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function paint() {
  if (!el) return;
  const meta = ALL_RESIDENTS.find((x) => x.id === curId);
  if (!meta) { el.innerHTML = '<p>Residente no encontrado</p>'; return; }
  const b = deps?.getBoard?.() || {};
  const lx = b.exams?.[meta.grade] || b.exam || {};
  const r = b.residents?.[curId] || {};
  const sameSession = r.sessionId === lx.sessionId;
  const content = res?.contents?.[meta.grade] || res?.content || null;
  const picks = sameSession ? res?.picks?.[curId] || null : null;
  const n = content?.questions?.length || r.qTotal || lx.questionCount || 0;
  const order = n ? examOrderFor(lx.sessionId, curId, n, content?.questions || null, Boolean(lx.test)) : [];
  const cur = Math.max(0, Math.min(n - 1, Number(r.qIndex) || 0));
  const orig = order[cur] ?? cur;
  const q = content?.questions?.[orig] || null;
  const optOrder = q ? optionOrderFor(lx.sessionId, curId, orig, q.options.length, Boolean(lx.test), q.answer) : [];
  const picked = picks ? picks[orig] : null;
  const answered = picks ? picks.filter((v) => v != null).length : (r.answered || 0);
  const events = Array.isArray(r.events) ? r.events : [];
  const exits = events.filter((e) => e.k === 'salida' || e.k === 'recarga').length;
  const online = r.lastSeen && Date.now() - r.lastSeen < 12000;
  const state = r.locked ? 'bloqueado_trampa' : (r.state || 'sin_entrar');
  const moved = cur !== lastQ && lastQ !== -1;
  lastQ = cur;

  const mapCells = order.map((o, i) => {
    const pk = picks ? picks[o] : null;
    const cls = [i === cur ? 'is-cur' : '', pk != null ? 'is-ans' : '', showKey && pk != null && content ? (pk === content.questions[o].answer ? 'is-ok' : 'is-bad') : ''].join(' ');
    return `<i class="${cls}" title="Pregunta ${i + 1}">${i + 1}</i>`;
  }).join('');

  const questionHTML = q ? `
    <div class="mx-q ${moved ? 'is-moved' : ''}">
      <p class="mx-q-num">Pregunta ${cur + 1} de ${n}</p>
      ${(() => { const c = caseOf(content.questions, orig); return c ? `<div class="mx-q-case"><b>Caso clínico (pregunta ${c.from + 1} del Word)</b>\n${esc(c.text)}</div>` : ''; })()}
      <p class="mx-q-stem">${esc(q.stem)}</p>
      ${q.img ? `<figure class="mx-q-img"><img src="/api/examen?img=${esc(q.img)}" alt=""></figure>` : ''}
      <ol class="mx-opts">${optOrder.map((oi, pos) => {
        const isPick = picked === oi;
        const isRight = showKey && q.answer === oi;
        return `<li class="${isPick ? 'is-pick' : ''} ${isRight ? 'is-right' : ''} ${showKey && isPick && !isRight ? 'is-wrong' : ''}"><b>${LETTERS[pos]}</b><span>${esc(q.options[oi])}</span>${isPick ? '<em>Marcó</em>' : ''}</li>`;
      }).join('')}</ol>
    </div>` : `
    <div class="mx-q is-empty">
      <p class="mx-q-num">${lx.active ? `Pregunta ${Math.min(n, cur + 1)} de ${n || '—'}` : 'Sin examen en curso'}</p>
      <p class="mx-q-stem">${lx.active ? (lx.source === 'custom' ? 'Cargando la pregunta…' : 'Examen del banco: el detalle de cada pregunta solo se ve con examen cargado en Word. Aquí ve su avance y vigilancia en vivo.') : 'Cuando la Dra. lance un examen para este grado, aquí aparecerá la pantalla del residente.'}</p>
    </div>`;

  el.innerHTML = `
    <div class="mx-shell" data-g="${esc(meta.grade)}">
      <header class="mx-head">
        <div class="mx-who">
          <span class="mx-live ${online ? 'is-on' : ''}">${online ? 'En vivo' : 'Sin señal'}</span>
          <h2>${esc(meta.short || meta.name)}</h2>
          <p>${esc(meta.grade)} · Nº ${esc(meta.num)} · ${esc(ST[state] || state)}${r.browser?.label ? ` · ${esc(r.browser.label)}` : ''}</p>
        </div>
        <div class="mx-tools">
          <button type="button" class="nx-btn" data-mx-prev aria-label="Residente anterior">←</button>
          <button type="button" class="nx-btn" data-mx-next aria-label="Siguiente residente">→</button>
          <button type="button" class="nx-btn ${showKey ? 'is-on' : ''}" data-mx-key>${showKey ? 'Ocultar clave' : 'Ver clave'}</button>
          <button type="button" class="nx-btn" data-mx-reset title="Reiniciar el examen de este residente">Reiniciar examen</button>
          ${el.classList.contains('is-full') ? '' : '<button type="button" class="nx-btn" data-mx-tab>Otra pestaña</button>'}
          <button type="button" class="nx-btn" data-mx-close>Cerrar</button>
        </div>
      </header>
      <div class="mx-stats">
        <div><b>${answered}<small>/${n || '—'}</small></b><span>contestadas</span></div>
        <div><b>${sameSession && lx.active ? cur + 1 : '—'}</b><span>pregunta actual</span></div>
        <div class="${exits ? 'is-hot' : ''}"><b>${exits}</b><span>salidas</span></div>
        <div class="${(r.retries || 0) > 0 ? 'is-hot' : ''}"><b>${Number(r.retries) || 0}</b><span>reintentos</span></div>
        <div><b>${fmtLeft(lx)}</b><span>restante</span></div>
        ${state === 'entregado' && r.scorePct != null ? `<div class="is-done"><b>${r.scorePct}%</b><span>calificación</span></div>` : ''}
      </div>
      <div class="mx-stage">
        <div class="mx-phone"><div class="mx-notch"></div><div class="mx-screen">${questionHTML}</div></div>
        <aside class="mx-side">
          <h3>Mapa del examen</h3>
          <div class="mx-map">${mapCells || '<span class="mx-muted">Aún no empieza</span>'}</div>
          <h3>Qué pasó en cada salida</h3>
          <div class="sx">${relatoHTML(events, esc)}</div>
          <p class="sx-note">No se ve su pantalla fuera de la app: esto se deduce de cuándo salió, cuánto tardó y qué respondió al volver.</p>
        </aside>
      </div>
      <footer class="mx-foot">Solo lectura · el residente no ve que lo está observando · ← → cambia de residente · Esc cierra</footer>
    </div>`;
}
