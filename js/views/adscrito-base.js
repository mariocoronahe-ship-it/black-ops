// Expediente de residentes · segundo módulo del panel de la Dra.
// Calendario, programa académico (quién expone), rol de guardias y directorio.
// Todo se guarda en este dispositivo (localStorage) y la Dra. lo puede editar.
import { ALL_RESIDENTS, RESIDENTS_BY_GRADE } from '../perfil.js?v=20261208e';
import { esc, toast, matchSearch } from '../ui.js?v=20261208e';
import { inkRing } from '../fx/atlas.js?v=20261208e';
import { boSfx } from '../fx/bo-sfx.js?v=20261208e';
import { isDemo } from '../fx/demo-mode.js?v=20261208e';
import { fichaHTML, registroHTML, bindFicha, getFicha, closeFicha } from './adscrito-ficha.js?v=20261208e';
import { onExp, residentSummary, fmt1, TESIS_ETAPAS } from '../expediente.js?v=20261208e';
import { topbarHTML } from './anf-topbar.js?v=20261208e';
import { hojasTabHTML, bindHojasTab } from './adscrito-hojas.js?v=20261208e';
import { rolTabHTML, bindRolTab } from './adscrito-rol.js?v=20261208e';
import { formsBotonHTML } from './forms-ui.js?v=20261208e';
import { mapaHTML, setMapaGrado } from './mapa-servicio.js?v=20261208e';
import { gemaSVG, gemaVars } from '../fx/gemas.js?v=20261208e';
import { ROL_NOV_2026, ANCLA } from '../data/rol-base.js?v=20261208e';

const KEY = 'bo:base:v2';
const TAB_KEY = 'bo:base-tab';
const GRADES = ['R1', 'R2', 'R3', 'R4'];
const GROUPS = ['A', 'B', 'C', 'D'];
const G_INK = { R1: 'var(--g-r1, #3d5f86)', R2: 'var(--g-r2, #3f7a5c)', R3: 'var(--g-r3, #a8741a)', R4: 'var(--g-r4, #8e2440)' };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const TIPOS = {
  examen: { label: 'Examen', c: 'var(--fx-ink, #8e2440)' },
  sesion: { label: 'Sesión académica', c: 'var(--fx-blue, #3d5f86)' },
  puem: { label: 'PUEM', c: 'var(--g-r3, #a8741a)' },
  clase: { label: 'Clase', c: 'var(--fx-ok, #3f7a5c)' },
  limite: { label: 'Fecha límite', c: 'var(--fx-mut, #76675a)' },
  otro: { label: 'Otro', c: 'var(--fx-mut2, #5a4c40)' },
};
const TEMAS = [
  'Abdomen agudo', 'Apendicitis aguda', 'Colecistitis y coledocolitiasis', 'Pancreatitis aguda', 'Hernia inguinal',
  'Oclusión intestinal', 'Enfermedad diverticular', 'Cáncer de colon', 'Cáncer gástrico', 'Trauma abdominal',
  'Sangrado de tubo digestivo', 'Enfermedad hemorroidal', 'Quemaduras', 'Infecciones de tejidos blandos',
  'Hernia hiatal y ERGE', 'Cáncer de recto', 'Pared abdominal y eventraciones', 'Choque y reanimación',
];

export const TABS = [
  { id: 'directorio', title: 'Residentes', hint: 'Ficha y exámenes de cada uno', organ: 'rinon' },
  { id: 'hojas', title: 'Hojas', hint: 'Captura mensual y concentrado', organ: 'higado' },
  { id: 'registro', title: 'Estadísticas', hint: 'Cómo va todo el servicio', organ: 'pancreas' },
  { id: 'resumen', title: 'Hoy', hint: 'Guardia y exposiciones', organ: 'corazon' },
  { id: 'calendario', title: 'Calendario', hint: 'Fechas importantes', organ: 'colon' },
  { id: 'programa', title: 'Programa', hint: 'Sesiones académicas', organ: 'estomago' },
  { id: 'guardias', title: 'Guardias', hint: 'Rol de grupos', organ: 'pulmones' },
  { id: 'rol', title: 'Rol del mes', hint: 'Piso y guardias del siguiente mes', organ: 'corazon' },
];

/* ---------------- Fechas ---------------- */
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => iso(new Date());
const fromISO = (s) => new Date(`${s}T12:00:00`);
const plus = (s, n) => { const d = fromISO(s); d.setDate(d.getDate() + n); return iso(d); };
const dayNum = (s) => Math.round(fromISO(s).getTime() / 86400000);
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => fromISO(s).toLocaleDateString('es-MX', o);
const fmtLong = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long' });
const daysTo = (s) => dayNum(s) - dayNum(todayISO());
const inDays = (s) => { const n = daysTo(s); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n > 0 ? `en ${n} días` : `hace ${-n} días`; };
const byId = (id) => ALL_RESIDENTS.find((r) => r.id === id);
const uid = () => Math.random().toString(36).slice(2, 9);

/* ---------------- Estado ---------------- */
function seedSessions() {
  // Programa sugerido: martes y jueves a las 7:00, temas en orden y ponentes rotando por grado.
  const out = [];
  // Ponentes intercalados por grado (R1, R2, R3, R4, R1…) para repartir las exposiciones.
  const order = [];
  const longest = Math.max(...GRADES.map((g) => RESIDENTS_BY_GRADE[g].length));
  for (let i = 0; i < longest; i++) GRADES.forEach((g) => { const r = RESIDENTS_BY_GRADE[g][i]; if (r) order.push(r); });
  let d = plus(todayISO(), -14);
  let k = 0;
  while (dayNum(d) <= dayNum(todayISO()) + 56) {
    const wd = fromISO(d).getDay();
    if (wd === 2 || wd === 4) {
      out.push({ id: uid(), fecha: d, hora: '07:00', tema: TEMAS[k % TEMAS.length], ponente: order[k % order.length].id });
      k++;
    }
    d = plus(d, 1);
  }
  return out;
}
function seedEvents() {
  return [
    { id: uid(), fecha: '2026-12-09', titulo: 'Examen módulo de recto y ano', tipo: 'examen', grado: 'R2' },
    { id: uid(), fecha: '2027-01-04', titulo: 'Captura de calificaciones', tipo: 'limite', grado: 'ALL' },
    { id: uid(), fecha: '2027-03-01', titulo: 'Cambio de grado · inicio del ciclo', tipo: 'otro', grado: 'ALL' },
  ];
}
let state = null;
function load() {
  if (state) return state;
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
  state = s && Array.isArray(s.sessions) ? s : { sessions: seedSessions(), events: seedEvents(), anchor: null, puem: '' };
  // Sin ajuste manual de la Dra., el grupo del día sale del ancla del rol (antes se suponía «hoy = A»)
  if (!state.anchor?.manual) state.anchor = { date: ANCLA.fecha, group: ANCLA.letra };
  if (!s) save();
  return state;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }

let ui = { month: null, day: null, q: '', grade: 'ALL' };
export function getTab() { try { const t = sessionStorage.getItem(TAB_KEY); return TABS.some((x) => x.id === t) ? t : 'directorio'; } catch { return 'directorio'; } }
export function setTab(t) { try { sessionStorage.setItem(TAB_KEY, t); } catch {} }
export function setBaseGrade(g) { ui.grade = g || 'ALL'; }

/* ---------------- Guardias A–D (cada 4 días) ---------------- */
export function groupOn(s) {
  const st = load();
  const base = GROUPS.indexOf(st.anchor.group);
  const n = ((dayNum(s) - dayNum(st.anchor.date)) % 4 + 4) % 4;
  return GROUPS[(base + n) % 4];
}
// Bajas y residentes en La Quebrada no hacen guardia aquí (ver rol-base.js)
const fuera = (r) => ROL_NOV_2026.noCuentan.some((x) => x.grado === r.grade && matchSearch(`${r.name} ${r.short}`, x.nombre));
const membersOf = (g) => ALL_RESIDENTS.filter((r) => r.guardia === g && !fuera(r));
function statusOf(r, s = todayISO()) {
  if (r.guardia === groupOn(s)) return 'guardia';
  if (r.guardia === groupOn(plus(s, -1))) return 'post';
  return 'servicio';
}
const ST_TXT = { guardia: 'De guardia', post: 'Postguardia', servicio: 'En servicio' };

/* ---------------- Datos derivados ---------------- */
function agenda() {
  const st = load();
  const ses = st.sessions.map((x) => ({ ...x, tipo: 'sesion', titulo: x.tema, grado: byId(x.ponente)?.grade || 'ALL' }));
  const ev = [...st.events];
  if (st.puem) ev.push({ id: 'puem', fecha: st.puem, titulo: 'Examen PUEM', tipo: 'puem', grado: 'ALL' });
  return [...ses, ...ev].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || '').localeCompare(b.hora || ''));
}
const upcoming = (tipo) => agenda().filter((e) => (!tipo || e.tipo === tipo) && daysTo(e.fecha) >= 0);
const nextTalkOf = (r) => load().sessions.filter((s) => s.ponente === r.id && daysTo(s.fecha) >= 0).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];

/* ---------------- Piezas ---------------- */
const avatar = (r) => `<span class="bx-ava" style="--g:${G_INK[r.grade]}">${esc(r.ini)}</span>`;
const chip = (t) => `<span class="bx-tipo" style="--c:${TIPOS[t]?.c || 'var(--fx-mut2, #5a4c40)'}">${esc(TIPOS[t]?.label || t)}</span>`;
const gradeTag = (g) => (g && g !== 'ALL' ? `<span class="bx-grade" style="--g:${G_INK[g]}">${g}</span>` : '<span class="bx-grade">R1–R4</span>');

function headHTML(tab, nav = {}) {
  return `${topbarHTML({ where: 'Expediente', nav: { mode: 'base', baseTab: tab, grade: nav.grade || ui.grade, ...nav } })}
  <nav class="bx-tabs anf-tabs" aria-label="Secciones del expediente">
    ${TABS.map((x) => `<button type="button" class="bx-tab${x.id === tab ? ' is-on' : ''}" data-bx-tab="${x.id}" aria-pressed="${x.id === tab}"><b>${esc(x.title)}</b><small>${esc(x.hint)}</small></button>`).join('')}
  </nav>`;
}

/* ---------------- 1 · Hoy en el servicio ---------------- */
function resumenHTML() {
  const t = todayISO();
  const g = groupOn(t);
  const gp = groupOn(plus(t, -1));
  const on = membersOf(g);
  const post = membersOf(gp);
  const talks = upcoming('sesion').slice(0, 4);
  const exams = upcoming().filter((e) => e.tipo === 'examen' || e.tipo === 'puem').slice(0, 3);
  const st = load();
  const byGrade = GRADES.map((gr) => ({ gr, n: RESIDENTS_BY_GRADE[gr].length, on: on.filter((r) => r.grade === gr).length }));
  const week = Array.from({ length: 7 }, (_, i) => plus(t, i));
  const evDays = new Set(agenda().map((e) => e.fecha));
  return `
  <section class="bx-today">
    <article class="bx-plate is-guard" data-nx-stagger>
      <p class="bx-kick">De guardia hoy</p>
      <div class="bx-bigrow"><span class="bx-letter">${g}</span><div><b>Grupo ${g}</b><small>${on.length} residentes · postguardia: grupo ${gp}</small></div></div>
      <ul class="bx-people">${on.map((r) => `<li>${avatar(r)}<span>${esc(r.short)}</span>${gradeTag(r.grade)}</li>`).join('')}</ul>
      <p class="bx-note">Postguardia: ${post.map((r) => esc(r.short)).join(', ')}. No les asigne sesión ni cirugía larga hoy.</p>
    </article>
    <article class="bx-plate is-talk" data-nx-stagger>
      <p class="bx-kick">Próximas exposiciones</p>
      <ol class="bx-talks">${talks.map((s, i) => { const r = byId(s.ponente); return `<li class="${i === 0 ? 'is-next' : ''}">
        <time><b>${esc(fmt(s.fecha, { day: 'numeric' }))}</b><small>${esc(fmt(s.fecha, { month: 'short' }))}</small></time>
        <div><b>${esc(s.tema)}</b><small>${r ? `${esc(r.short)} · ${r.grade}` : 'Ponente por asignar'} · ${esc(s.hora || '')} · ${esc(inDays(s.fecha))}</small></div>
      </li>`; }).join('') || '<li class="bx-empty">Sin sesiones programadas.</li>'}</ol>
      <button type="button" class="nx-btn" data-bx-tab="programa">Ver programa completo</button>
    </article>
    <article class="bx-plate is-exam" data-nx-stagger>
      <p class="bx-kick">Exámenes y fechas clave</p>
      <div class="bx-puem">
        <span>PUEM</span>
        ${st.puem ? `<b>${esc(fmtLong(st.puem))}</b><small>${esc(inDays(st.puem))}</small>` : '<b>Fecha por definir</b><small>Captúrela en Calendario</small>'}
      </div>
      <ul class="bx-list">${exams.map((e) => `<li>${chip(e.tipo)}<b>${esc(e.titulo)}</b><small>${esc(fmt(e.fecha))} · ${esc(inDays(e.fecha))} · ${e.grado === 'ALL' ? 'R1–R4' : esc(e.grado)}</small></li>`).join('') || '<li class="bx-empty">Sin exámenes próximos.</li>'}</ul>
    </article>
  </section>

  <section class="bx-row2">
    <article class="bx-plate" data-nx-stagger>
      <p class="bx-kick">Esta semana</p>
      <div class="bx-week">${week.map((d) => { const gg = groupOn(d); const n = agenda().filter((e) => e.fecha === d).length; return `<button type="button" class="bx-wday${d === t ? ' is-today' : ''}" data-bx-day="${d}">
        <small>${esc(fmt(d, { weekday: 'short' }))}</small><b>${esc(fmt(d, { day: 'numeric' }))}</b>
        <span class="bx-gl" title="Guardia grupo ${gg}">${gg}</span>${evDays.has(d) ? `<i class="bx-dots">${'<em></em>'.repeat(Math.min(n, 3))}</i>` : ''}
      </button>`; }).join('')}</div>
    </article>
    <article class="bx-plate bx-rings" data-nx-stagger>
      <p class="bx-kick">Guardia hoy por grado</p>
      <div class="bx-ringrow">${byGrade.map((x) => `<figure>${inkRing(x.on, x.n || 1, G_INK[x.gr])}<figcaption><b>${x.gr}</b><small>${x.on} de ${x.n}</small></figcaption></figure>`).join('')}</div>
    </article>
  </section>`;
}

/* ---------------- 2 · Calendario ---------------- */
function calendarioHTML() {
  const t = todayISO();
  const st = load();
  const m = ui.month || t.slice(0, 7);
  const [y, mo] = m.split('-').map(Number);
  const first = new Date(y, mo - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const total = new Date(y, mo, 0).getDate();
  const all = agenda();
  const sel = ui.day || (t.slice(0, 7) === m ? t : `${m}-01`);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<div class="bx-cell is-pad"></div>');
  for (let d = 1; d <= total; d++) {
    const s = `${m}-${pad(d)}`;
    const evs = all.filter((e) => e.fecha === s);
    cells.push(`<button type="button" class="bx-cell${s === t ? ' is-today' : ''}${s === sel ? ' is-sel' : ''}" data-bx-day="${s}" style="--i:${d}">
      <span class="bx-cn">${d}</span><span class="bx-gl">${groupOn(s)}</span>
      <span class="bx-cev">${evs.slice(0, 3).map((e) => `<i style="--c:${TIPOS[e.tipo]?.c}" title="${esc(e.titulo)}">${esc(e.titulo)}</i>`).join('')}${evs.length > 3 ? `<i class="is-more">+${evs.length - 3}</i>` : ''}</span>
    </button>`);
  }
  const dayEv = all.filter((e) => e.fecha === sel);
  const prev = iso(new Date(y, mo - 2, 1)).slice(0, 7);
  const next = iso(new Date(y, mo, 1)).slice(0, 7);
  return `
  <section class="bx-cal">
    <article class="bx-plate bx-month" data-nx-stagger>
      <header class="bx-month-head">
        <button type="button" class="nx-btn" data-bx-month="${prev}" aria-label="Mes anterior">‹</button>
        <h2>${MESES[mo - 1]} <em>${y}</em></h2>
        <button type="button" class="nx-btn" data-bx-month="${next}" aria-label="Mes siguiente">›</button>
      </header>
      <div class="bx-grid">${DIAS.map((d) => `<span class="bx-dow">${d}</span>`).join('')}${cells.join('')}</div>
      <p class="bx-legend">${Object.entries(TIPOS).map(([k, v]) => `<span style="--c:${v.c}"><i></i>${v.label}</span>`).join('')}<span class="bx-gl-leg"><b>A</b> grupo de guardia</span></p>
    </article>
    <aside class="bx-plate bx-dayside" data-nx-stagger>
      <p class="bx-kick">${esc(fmtLong(sel))}</p>
      <p class="bx-dayguard">Guardia: <b>grupo ${groupOn(sel)}</b> · ${membersOf(groupOn(sel)).length} residentes</p>
      <ul class="bx-list">${dayEv.map((e) => `<li>${chip(e.tipo)}<b>${esc(e.titulo)}</b><small>${e.tipo === 'sesion' ? `Expone ${esc(byId(e.ponente)?.short || 'por asignar')} · ${esc(e.hora || '')}` : (e.grado === 'ALL' ? 'R1–R4' : esc(e.grado))}${e.nota ? ` · ${esc(e.nota)}` : ''}</small>
        ${e.tipo !== 'sesion' ? `<button type="button" class="bx-x" data-bx-delev="${esc(e.id)}" aria-label="Quitar">Quitar</button>` : ''}</li>`).join('') || '<li class="bx-empty">Nada programado este día.</li>'}</ul>
      <form class="bx-form" data-bx-evform>
        <p class="bx-kick">Agregar al calendario</p>
        <input class="nx-input" name="titulo" placeholder="Ej. Examen departamental, simulacro PUEM" required>
        <div class="bx-form-row">
          <input class="nx-input" type="date" name="fecha" value="${sel}" required>
          <select class="nx-input" name="tipo">${Object.entries(TIPOS).filter(([k]) => k !== 'sesion').map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select>
          <select class="nx-input" name="grado"><option value="ALL">R1–R4</option>${GRADES.map((g) => `<option>${g}</option>`).join('')}</select>
        </div>
        <button type="submit" class="nx-btn pri">Guardar fecha</button>
      </form>
      <form class="bx-form" data-bx-puemform>
        <p class="bx-kick">Fecha del PUEM</p>
        <div class="bx-form-row"><input class="nx-input" type="date" name="puem" value="${esc(st.puem || '')}"><button type="submit" class="nx-btn">Fijar</button></div>
      </form>
    </aside>
  </section>`;
}

/* ---------------- 3 · Programa académico ---------------- */
function programaHTML() {
  const st = load();
  const list = st.sessions.slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
  const t = todayISO();
  const fut = list.filter((s) => s.fecha >= t);
  const past = list.filter((s) => s.fecha < t).slice(-4);
  const counts = GRADES.map((g) => ({ g, n: list.filter((s) => byId(s.ponente)?.grade === g).length }));
  const max = Math.max(1, ...counts.map((c) => c.n));
  const row = (s, done) => { const r = byId(s.ponente); return `<li class="${done ? 'is-past' : ''}${s.fecha === t ? ' is-today' : ''}" style="--g:${G_INK[r?.grade] || 'var(--fx-mut2, #5a4c40)'}">
    <time><b>${esc(fmt(s.fecha, { day: 'numeric' }))}</b><small>${esc(fmt(s.fecha, { weekday: 'short', month: 'short' }))}</small></time>
    <div class="bx-prog-main"><b>${esc(s.tema)}</b><small>${esc(s.hora || '')} · ${esc(inDays(s.fecha))}</small></div>
    <label class="bx-ponente">${r ? avatar(r) : ''}<select class="nx-input" data-bx-ponente="${esc(s.id)}" aria-label="Ponente">
      ${ALL_RESIDENTS.map((x) => `<option value="${x.id}" ${x.id === s.ponente ? 'selected' : ''}>${x.grade} · ${esc(x.short)}</option>`).join('')}
    </select></label>
    <button type="button" class="bx-x" data-bx-delses="${esc(s.id)}" aria-label="Quitar sesión">Quitar</button>
  </li>`; };
  return `
  <section class="bx-prog">
    <article class="bx-plate" data-nx-stagger>
      <header class="bx-plate-head"><p class="bx-kick">Próximas sesiones · ${fut.length}</p><span class="bx-hint">Programa sugerido: martes y jueves 7:00. Cambie ponente o tema cuando quiera.</span></header>
      <ol class="bx-proglist">${fut.map((s) => row(s, false)).join('') || '<li class="bx-empty">Sin sesiones.</li>'}</ol>
      ${past.length ? `<p class="bx-kick" style="margin-top:18px">Recientes</p><ol class="bx-proglist">${past.reverse().map((s) => row(s, true)).join('')}</ol>` : ''}
    </article>
    <aside class="bx-side">
      <form class="bx-plate bx-form" data-bx-sesform data-nx-stagger>
        <p class="bx-kick">Programar sesión</p>
        <input class="nx-input" name="tema" list="bx-temas" placeholder="Tema de la sesión" required>
        <datalist id="bx-temas">${TEMAS.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <div class="bx-form-row"><input class="nx-input" type="date" name="fecha" value="${plus(t, 7)}" required><input class="nx-input" type="time" name="hora" value="07:00"></div>
        <select class="nx-input" name="ponente">${GRADES.map((g) => `<optgroup label="${g}">${RESIDENTS_BY_GRADE[g].map((x) => `<option value="${x.id}">${esc(x.short)}</option>`).join('')}</optgroup>`).join('')}</select>
        <button type="submit" class="nx-btn pri">Agregar al programa</button>
      </form>
      <article class="bx-plate" data-nx-stagger>
        <p class="bx-kick">Exposiciones por grado</p>
        <div class="bx-bars">${counts.map((c) => `<div class="bx-bar" style="--g:${G_INK[c.g]};--h:${Math.round((c.n / max) * 100)}%"><i></i><b>${c.n}</b><small>${c.g}</small></div>`).join('')}</div>
      </article>
    </aside>
  </section>`;
}

/* ---------------- 4 · Rol de guardias ---------------- */
function guardiasHTML() {
  const t = todayISO();
  const st = load();
  const days = Array.from({ length: 14 }, (_, i) => plus(t, i));
  return `
  <section class="bx-guard">
    <article class="bx-plate bx-guard-ctl" data-nx-stagger>
      <p class="bx-kick">Ciclo de 4 días · grupos A, B, C y D</p>
      <form class="bx-form-row" data-bx-anchor>
        <label class="nx-lbl">Hoy está de guardia el grupo
          <select class="nx-input" name="group">${GROUPS.map((g) => `<option ${g === groupOn(t) ? 'selected' : ''}>${g}</option>`).join('')}</select>
        </label>
        <button type="submit" class="nx-btn">Ajustar rol</button>
      </form>
      <div class="bx-strip">${days.map((d) => { const g = groupOn(d); return `<div class="bx-sday g-${g}${d === t ? ' is-today' : ''}"><small>${esc(fmt(d, { weekday: 'short' }))}</small><b>${esc(fmt(d, { day: 'numeric' }))}</b><span>${g}</span></div>`; }).join('')}</div>
      <p class="bx-hint">Ajuste el grupo de hoy y el resto del rol se recalcula. Se guarda en este dispositivo${st.anchor ? '' : ''}.</p>
    </article>
    <div class="bx-groups">${GROUPS.map((g) => { const ms = membersOf(g); const isOn = g === groupOn(t); const isPost = g === groupOn(plus(t, -1)); return `
      <article class="bx-plate bx-group g-${g}${isOn ? ' is-on' : ''}${isPost ? ' is-post' : ''}" data-nx-stagger>
        <header><span class="bx-letter">${g}</span><div><b>Grupo ${g}</b><small>${isOn ? 'De guardia hoy' : isPost ? 'Postguardia' : `Próxima guardia ${esc(inDays(days.find((d) => groupOn(d) === g) || t))}`}</small></div><em>${ms.length}</em></header>
        <ul class="bx-people">${GRADES.map((gr) => ms.filter((r) => r.grade === gr).map((r) => `<li>${avatar(r)}<span>${esc(r.short)}</span>${gradeTag(r.grade)}</li>`).join('')).join('')}</ul>
      </article>`; }).join('')}</div>
  </section>`;
}

/* ---------------- 5 · Directorio ---------------- */
function directorioHTML() {
  const g = ui.grade;
  const list = ALL_RESIDENTS.filter((r) => g === 'ALL' || r.grade === g);
  if (g !== 'ALL') setMapaGrado(g);
  return `
  ${mapaHTML()}
  <section class="bx-dir">
    <div class="bx-dir-bar">
      <input class="nx-input" type="search" placeholder="Buscar residente" data-bx-q value="${esc(ui.q)}" aria-label="Buscar residente">
      <div class="bx-seg" role="group" aria-label="Filtrar por grado">${['ALL', ...GRADES].map((x) => `<button type="button" class="${x === g ? 'is-on' : ''}" data-bx-grade="${x}" style="--g:${G_INK[x] || 'var(--fx-all, #1f1a17)'}">${x === 'ALL' ? 'Todos' : x}</button>`).join('')}</div>
      ${formsBotonHTML()}
    </div>
    <div class="bx-cards">${list.map((r, i) => { const s = statusOf(r); const nt = nextTalkOf(r); return `
      <article class="bx-card gm-depth s-${s} is-link" data-bx-name="${esc(`${r.name} ${r.short} ${r.num}`)}" data-bx-ficha="${esc(r.id)}" role="button" tabindex="0" aria-label="Abrir ficha de ${esc(r.name)}" style="--g:${G_INK[r.grade]};--i:${i};${gemaVars(r.grade)}">
        <header><span class="gm-badge">${gemaSVG(r.grade, 34)}</span><div><b>${esc(r.short)}</b><small>${esc(r.name)}</small></div><span class="gm-grade">${r.grade}</span></header>
        ${(() => { const x = residentSummary(r.id); const t = (v) => (v == null ? '' : v >= 9 ? 'is-top' : v < 8 ? 'is-low' : ''); return `<div class="bx-card-nums"><span class="${t(x.unam)}"><b>${fmt1(x.unam)}</b>UNAM</span><span class="${t(x.evalAvg)}"><b>${fmt1(x.evalAvg)}</b>hojas</span><span><b>${x.tesisPct}%</b>tesis</span></div>`; })()}
        <dl>
          <div><dt>Grado</dt><dd>${r.grade} · #${esc(r.num)}</dd></div>
          <div><dt>Guardia</dt><dd>Grupo ${esc(r.guardia)}</dd></div>
          <div><dt>Hoy</dt><dd class="bx-st">${ST_TXT[s]}</dd></div>
          <div><dt>Expone</dt><dd>${nt ? `${esc(fmt(nt.fecha))} · ${esc(nt.tema)}` : 'Sin sesión asignada'}</dd></div>
        </dl>
        <span class="bx-card-go">Abrir ficha →</span>
      </article>`; }).join('')}</div>
  </section>`;
}

export function baseHTML(nav = {}) {
  load();
  const tab = getTab();
  const ficha = getFicha();
  const body = ficha ? fichaHTML() : { resumen: resumenHTML, calendario: calendarioHTML, programa: programaHTML, guardias: guardiasHTML, directorio: directorioHTML, registro: registroHTML, hojas: hojasTabHTML, rol: rolTabHTML }[tab]();
  return `<div class="ads-view bo-panel bx-view is-tab-${tab}${ficha ? ' is-ficha' : ''}">${headHTML(tab, nav)}${body}</div>`;
}

/* Sesión agregada desde la ficha del residente (su próxima exposición) */
export function addSession({ fecha, tema, ponente }) {
  const st = load();
  if (st.sessions.some((x) => x.fecha === fecha && x.ponente === ponente)) return;
  st.sessions.push({ id: uid(), fecha, hora: '07:00', tema, ponente });
  save();
}

/* Tarjeta resumen para el selector de módulos */
export function baseTeaser() {
  load();
  const t = todayISO();
  const g = groupOn(t);
  const s = upcoming('sesion')[0];
  const r = s && byId(s.ponente);
  return { group: g, count: membersOf(g).length, talk: s ? `${s.tema} · ${r ? r.short : 'por asignar'} · ${inDays(s.fecha)}` : 'Sin sesiones próximas' };
}

/* ---------------- Eventos ---------------- */
let expOff = null;
export function bindBase(root, go) {
  const redraw = () => go();
  bindFicha(root, go, { addSession });
  bindHojasTab(root, go);
  bindRolTab(root, go);
  // Al llegar datos del servidor (o confirmarse el guardado) se refresca, salvo que la Dra. esté escribiendo
  expOff?.();
  expOff = onExp(() => {
    if (!root.isConnected || !root.querySelector('.bx-view')) return;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('.bx-view')) {
      if (!isDemo()) root.querySelectorAll('.fx-sync').forEach((el) => { el.className = 'fx-sync is-saved'; el.textContent = 'Guardado y sincronizado (cifrado)'; });
      return;
    }
    go();
  });
  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-bx-ficha][role="button"]')) { e.preventDefault(); e.target.click(); }
  });
  root.addEventListener('click', (e) => {
    if (!root.querySelector('.bx-view')) return;
    const tab = e.target.closest('[data-bx-tab]');
    if (tab) { boSfx('tab'); closeFicha(); setTab(tab.dataset.bxTab); go({ keepScroll: false, transition: true }); return; }
    const day = e.target.closest('[data-bx-day]');
    if (day) { boSfx('pick'); ui.day = day.dataset.bxDay; ui.month = ui.day.slice(0, 7); if (getTab() !== 'calendario') { setTab('calendario'); go({ keepScroll: false, transition: true }); } else redraw(); return; }
    const mo = e.target.closest('[data-bx-month]');
    if (mo) { boSfx('tab'); ui.month = mo.dataset.bxMonth; ui.day = null; redraw(); return; }
    const mg = e.target.closest('[data-mp-grade]');
    if (mg) { boSfx('pick'); setMapaGrado(mg.dataset.mpGrade); redraw(); return; }
    const gr = e.target.closest('[data-bx-grade]');
    if (gr) { boSfx('pick'); ui.grade = gr.dataset.bxGrade; redraw(); return; }
    const de = e.target.closest('[data-bx-delev]');
    if (de) {
      const st = load();
      if (de.dataset.bxDelev === 'puem') st.puem = ''; else st.events = st.events.filter((x) => x.id !== de.dataset.bxDelev);
      save(); boSfx('cancel'); redraw(); return;
    }
    const ds = e.target.closest('[data-bx-delses]');
    if (ds) { const st = load(); st.sessions = st.sessions.filter((x) => x.id !== ds.dataset.bxDelses); save(); boSfx('cancel'); toast('Sesión quitada del programa'); redraw(); }
  });
  root.addEventListener('change', (e) => {
    const p = e.target.closest('[data-bx-ponente]');
    if (!p) return;
    const st = load();
    const s = st.sessions.find((x) => x.id === p.dataset.bxPonente);
    if (s) { s.ponente = p.value; save(); boSfx('confirm'); toast(`Expone ${byId(p.value)?.short || ''}`); redraw(); }
  });
  root.addEventListener('input', (e) => {
    const q = e.target.closest('[data-bx-q]');
    if (!q) return;
    ui.q = q.value;
    root.querySelectorAll('[data-bx-name]').forEach((c) => { c.hidden = !matchSearch(c.dataset.bxName, q.value); });
  });
  root.addEventListener('submit', (e) => {
    const f = e.target;
    if (!f.closest?.('.bx-view')) return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    const st = load();
    if (f.matches('[data-bx-evform]')) {
      st.events.push({ id: uid(), fecha: d.fecha, titulo: d.titulo.trim(), tipo: d.tipo, grado: d.grado });
      ui.day = d.fecha; ui.month = d.fecha.slice(0, 7);
      toast('Fecha agregada al calendario');
    } else if (f.matches('[data-bx-puemform]')) {
      st.puem = d.puem || '';
      toast(st.puem ? `PUEM: ${fmtLong(st.puem)}` : 'Fecha del PUEM borrada');
    } else if (f.matches('[data-bx-sesform]')) {
      st.sessions.push({ id: uid(), fecha: d.fecha, hora: d.hora, tema: d.tema.trim(), ponente: d.ponente });
      toast(`Sesión programada · ${byId(d.ponente)?.short || ''}`);
    } else if (f.matches('[data-bx-anchor]')) {
      st.anchor = { date: todayISO(), group: d.group, manual: true };
      toast(`Rol ajustado: hoy grupo ${d.group}`);
    } else return;
    save(); boSfx('confirm'); redraw();
  });
}
