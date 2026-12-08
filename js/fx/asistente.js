/* ==========================================================================
   Anfiteatro · Asistente de la Dra. (solo en el panel docente)
   Una carita: un cuerpo redondeado con dos ojos que parpadean, miran hacia
   donde va el cursor y «piensan» mientras la IA contesta. Al tocarla se abre
   un chat: la Dra. pregunta por un residente, por el rol o pide cambios
   («pon a Dulce en piso en enero»); los cambios llegan como propuestas que
   ella aplica con un botón.
   ========================================================================== */
import { esc, toast } from '../ui.js?v=20261208e';
import { boSfx } from './bo-sfx.js?v=20261208e';
import { perfilCode } from './exam-lockdown.js?v=20261208e';
import { isDemo } from './demo-mode.js?v=20261208e';
import { ALL_RESIDENTS } from '../perfil.js?v=20261208e';
import { expState, demoState, globalStats, residentSummary, TESIS_ETAPAS, fmt1 } from '../expediente.js?v=20261208e';
import { rolContexto, rolAplicar, rolMesActual } from '../views/adscrito-rol.js?v=20261208e';

const KEY = 'anf:asistente:v1';
const SUGERENCIAS = [
  '¿Quién necesita apoyo este mes?',
  '¿Qué días del rol tienen huecos?',
  '¿Cómo va la tesis de los R3?',
  '¿Quién está de guardia este sábado?',
];

let chat = (() => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { return []; } })();
let busy = false;
let root = null;
let navigate = null;
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(chat.slice(-30))); } catch {} };

// La carita: cuerpo y dos ojos. size en px; el brillo verde es parte de su identidad.
export const caritaHTML = (size = 56, cls = '') => `
  <span class="as-face ${cls}" style="--s:${size}px" aria-hidden="true">
    <span class="as-eyes"><i></i><i></i></span>
  </span>`;

/* ---------------- Contexto que se manda a la IA ---------------- */
function contexto() {
  const est = isDemo() ? demoState() : expState();
  const S = globalStats(est);
  const residentes = ALL_RESIDENTS.map((m) => {
    const s = residentSummary(m.id, est);
    return {
      id: m.id, nombre: m.name || m.short, corto: m.short, grado: m.grade,
      promedioUNAM: s.unam != null ? Number(fmt1(s.unam)) : null,
      examenes: s.exams.slice(-6).map((x) => ({ tema: x.topic, cal: x.score != null ? Number(fmt1(x.score)) : null, fallo: (x.miss || []).slice(0, 4) })),
      promedioExamenes: s.examAvg != null ? Number(fmt1(s.examAvg)) : null,
      hojas: (s.r.evals || []).slice(-6).map((e, i) => ({ mes: e.mes, cal: s.evals.slice(-6)[i] != null ? Number(fmt1(s.evals.slice(-6)[i])) : null })),
      puem: s.puem,
      tesis: s.etapa >= 0 ? TESIS_ETAPAS[s.etapa] : 'sin iniciar',
      necesitaApoyo: S.atRisk.includes(m.id),
    };
  });
  let rol = null;
  try { rol = rolContexto(rolMesActual()); } catch {}
  return {
    datosDeEjemplo: isDemo(),
    servicio: {
      promedioUNAM: S.globalUnam != null ? Number(fmt1(S.globalUnam)) : null,
      examenes: S.exams, hojasCapturadas: S.evalsCount, hojasPendientesDelMes: S.missingEval,
      temasMasFallados: S.miss.slice(0, 8).map(([t, n]) => ({ tema: t, residentes: n })),
    },
    residentes,
    rol,
  };
}

/* ---------------- Texto con formato sencillo ---------------- */
function mdLite(t) {
  const lines = String(t || '').split('\n');
  let html = '';
  let inList = false;
  for (const raw of lines) {
    const l = raw.trimEnd();
    const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    const h = l.match(/^#{1,4}\s+(.*)$/);
    if (h) { html += `<h4>${inline(h[1])}</h4>`; continue; }
    if (l.trim()) html += `<p>${inline(l)}</p>`;
  }
  if (inList) html += '</ul>';
  return html;
}

const ACC_TXT = {
  rol_lugar: (a) => `Poner a ${a.residente} en ${a.valor} (${a.mes})`,
  rol_guardia: (a) => `Cambiar la guardia de ${a.residente} a la ${a.valor} (${a.mes})`,
  rol_vacaciones: (a) => (a.valor === '1' || a.valor === '2' ? `Vacaciones de ${a.residente}: ${a.valor}.ª quincena (${a.mes})` : `Quitar vacaciones a ${a.residente} (${a.mes})`),
  rol_sector: (a) => (a.valor ? `Sector ${a.valor} para ${a.residente} (${a.mes})` : `Quitar sector a ${a.residente} (${a.mes})`),
  rol_cubre: (a) => `${a.residente} cubre el sector ${a.sector} el ${String(a.fecha).slice(8)}/${String(a.fecha).slice(5, 7)}`,
  abrir: (a) => ({ rol: 'Abrir el rol del mes', registro: 'Abrir estadísticas', hojas: 'Abrir hojas de evaluación', directorio: 'Abrir residentes', ficha: `Abrir la ficha de ${a.residente}` }[a.destino] || 'Abrir'),
};

function msgHTML(m, i) {
  if (m.role === 'user') return `<div class="as-msg is-user"><p>${esc(m.content)}</p></div>`;
  const acc = (m.acciones || []).filter((a) => ACC_TXT[a.tipo]);
  const pend = acc.filter((a) => a.tipo !== 'abrir' && !a.hecho).length;
  return `<div class="as-msg is-bot${m.error ? ' is-err' : ''}">
    ${caritaHTML(26, 'is-mini')}
    <div class="as-bubble">
      ${mdLite(m.content)}
      ${acc.length ? `<ul class="as-acts">${acc.map((a, j) => `<li class="${a.hecho ? 'is-done' : ''}${a.fallo ? ' is-bad' : ''}">
          <span>${esc(ACC_TXT[a.tipo](a))}${a.fallo ? `<small>${esc(a.fallo)}</small>` : ''}</span>
          ${a.hecho ? '<em>Hecho</em>' : `<button type="button" class="as-act" data-as-act="${i}:${j}">${a.tipo === 'abrir' ? 'Abrir' : 'Aplicar'}</button>`}
        </li>`).join('')}</ul>${pend > 1 ? `<button type="button" class="as-all" data-as-all="${i}">Aplicar los ${pend} cambios</button>` : ''}` : ''}
    </div>
  </div>`;
}

function panelHTML() {
  return `
  <div class="as-head">
    ${caritaHTML(40, busy ? 'is-think' : '')}
    <div><b>Asistente</b><small>${busy ? 'Pensando…' : 'Pregúnteme por un residente o pídame un cambio en el rol'}</small></div>
    ${chat.length ? '<button type="button" class="as-clear" data-as-clear title="Empezar de nuevo">Nueva charla</button>' : ''}
    <button type="button" class="as-x" data-as-close aria-label="Cerrar el asistente">×</button>
  </div>
  <div class="as-log" data-as-log aria-live="polite">
    ${chat.length ? chat.map(msgHTML).join('') : `
      <div class="as-hello">
        ${caritaHTML(84)}
        <p>Buen día, doctora. Tengo a la mano las calificaciones, las hojas, las tesis y el rol del mes.</p>
        <div class="as-sug">${SUGERENCIAS.map((s) => `<button type="button" data-as-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      </div>`}
    ${busy ? `<div class="as-msg is-bot is-typing">${caritaHTML(26, 'is-mini is-think')}<div class="as-bubble"><span class="as-dots"><i></i><i></i><i></i></span></div></div>` : ''}
  </div>
  <form class="as-form" data-as-form>
    <textarea name="q" rows="1" placeholder="Escriba su pregunta…" aria-label="Pregunta para el asistente" ${busy ? 'disabled' : ''}></textarea>
    <button type="submit" class="as-send" aria-label="Enviar" ${busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M13 6l6 6-6 6"/></svg></button>
  </form>`;
}

function paint({ focus = false } = {}) {
  const panel = root?.querySelector('.as-panel');
  if (!panel) return;
  const draft = panel.querySelector('textarea')?.value || '';
  panel.innerHTML = panelHTML();
  const ta = panel.querySelector('textarea');
  if (ta) { ta.value = draft; if (focus) ta.focus(); }
  const log = panel.querySelector('[data-as-log]');
  if (log) log.scrollTop = log.scrollHeight;
  root.querySelector('.as-fab .as-face')?.classList.toggle('is-think', busy);
}

async function preguntar(q) {
  if (busy || !q.trim()) return;
  chat.push({ role: 'user', content: q.trim() });
  busy = true; save(); paint(); boSfx('pick');
  let msg;
  try {
    const r = await fetch('/api/asistente', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: perfilCode(), messages: chat.map(({ role, content }) => ({ role, content })), contexto: contexto() }),
    });
    const j = await r.json().catch(() => null);
    if (j?.ok) msg = { role: 'assistant', content: j.respuesta, acciones: j.acciones || [] };
    else if (j?.error === 'ia_sin_configurar') msg = { role: 'assistant', error: true, content: 'La IA no está configurada en el servidor.' };
    else msg = { role: 'assistant', error: true, content: r.status === 404 || r.status === 501 ? 'Aquí no hay servidor de IA (copia local). En la app publicada sí le contesto.' : 'No pude contestar en este momento. Intente de nuevo.' };
  } catch {
    msg = { role: 'assistant', error: true, content: 'Sin conexión con el servidor. Revise el internet e intente de nuevo.' };
  }
  busy = false;
  chat.push(msg);
  save(); paint({ focus: true });
  boSfx(msg.error ? 'denied' : 'unlock');
}

function aplicar(i, j) {
  const a = chat[i]?.acciones?.[j];
  if (!a || a.hecho) return;
  if (a.tipo === 'abrir') {
    const dest = ['rol', 'registro', 'hojas', 'directorio'].includes(a.destino) ? a.destino : 'directorio';
    navigate?.(`base:${dest}`);
    cerrar();
    return;
  }
  const r = rolAplicar(a);
  if (r.ok) { a.hecho = true; delete a.fallo; boSfx('confirm'); toast(r.msg); navigate?.('refresh'); }
  else { a.fallo = r.msg; boSfx('denied'); }
  save(); paint();
}

function abrir() {
  if (!root) return;
  root.classList.add('is-open');
  root.querySelector('.as-fab')?.setAttribute('aria-expanded', 'true');
  boSfx('reveal');
  paint({ focus: true });
}
function cerrar() {
  root?.classList.remove('is-open');
  root?.querySelector('.as-fab')?.setAttribute('aria-expanded', 'false');
}

// Los ojos siguen un poco al cursor (solo con mouse y sin «reducir movimiento»)
function mirar(e) {
  if (!root || root.classList.contains('is-open')) return;
  const f = root.querySelector('.as-fab .as-eyes');
  const b = f?.getBoundingClientRect();
  if (!b) return;
  const dx = Math.max(-1, Math.min(1, (e.clientX - (b.left + b.width / 2)) / 300));
  const dy = Math.max(-1, Math.min(1, (e.clientY - (b.top + b.height / 2)) / 300));
  f.style.setProperty('--lx', `${(dx * 3).toFixed(1)}px`);
  f.style.setProperty('--ly', `${(dy * 2.5).toFixed(1)}px`);
}

/** Monta el asistente (una sola vez). nav(target): 'base:rol', 'refresh', etc. */
export function mountAsistente(nav) {
  navigate = nav;
  if (root?.isConnected) { root.hidden = false; return; }
  root = document.createElement('div');
  root.className = 'as-root';
  root.innerHTML = `
    <button type="button" class="as-fab" aria-label="Abrir el asistente" aria-expanded="false" title="Asistente">${caritaHTML(58)}</button>
    <section class="as-panel" role="dialog" aria-label="Asistente"></section>`;
  document.body.appendChild(root);

  root.addEventListener('click', (e) => {
    if (e.target.closest('.as-fab')) { root.classList.contains('is-open') ? cerrar() : abrir(); return; }
    if (e.target.closest('[data-as-close]')) { cerrar(); return; }
    if (e.target.closest('[data-as-clear]')) { chat = []; save(); paint({ focus: true }); return; }
    const s = e.target.closest('[data-as-sug]');
    if (s) { preguntar(s.dataset.asSug); return; }
    const act = e.target.closest('[data-as-act]');
    if (act) { const [i, j] = act.dataset.asAct.split(':').map(Number); aplicar(i, j); return; }
    const all = e.target.closest('[data-as-all]');
    if (all) {
      const i = Number(all.dataset.asAll);
      (chat[i]?.acciones || []).forEach((a, j) => { if (a.tipo !== 'abrir' && !a.hecho) aplicar(i, j); });
    }
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const ta = e.target.querySelector('textarea');
    const q = ta?.value || '';
    if (ta) ta.value = '';
    preguntar(q);
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { cerrar(); root.querySelector('.as-fab')?.focus(); return; }
    if (e.key === 'Enter' && !e.shiftKey && e.target.matches('textarea')) { e.preventDefault(); e.target.form?.requestSubmit(); }
  });
  root.addEventListener('input', (e) => {
    if (!e.target.matches('textarea')) return;
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`;
  });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(pointer: fine)').matches) window.addEventListener('pointermove', mirar, { passive: true });
  // Solo vive en el panel de la Dra.
  window.addEventListener('hashchange', () => { if (root) { const on = location.hash.startsWith('#/adscrito'); root.hidden = !on; if (!on) cerrar(); } });
}
