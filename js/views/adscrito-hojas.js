// Expediente · pestaña «Hojas»: entregas mensuales de los residentes.
// La Dra. ve quién ya subió sus hojas firmadas, abre la foto, las valida o las
// regresa con una nota, captura las calificaciones de examen de cada seminario
// y el concentrado del mes pasa solo a la ficha del residente.
import { ALL_RESIDENTS } from '../perfil.js?v=20261205n';
import { esc, toast } from '../ui.js?v=20261205n';
import { boSfx } from '../fx/bo-sfx.js?v=20261205n';
import { rec, updateExp } from '../expediente.js?v=20261205n';
import {
  HOJAS, HOJA, SEMINARIOS, ESTADO_TXT, mesActual, mesAnterior, mesSiguiente, mesNombre,
  concentrado, avance, a10, hojasDelMes, revisarHoja, capturarExamen, verFoto,
} from '../hojas.js?v=20261205n';
import { showPhoto } from './hojas.js?v=20261205n';

const GRADES = ['R1', 'R2', 'R3', 'R4'];
const G_INK = { R1: 'var(--g-r1, #3d5f86)', R2: 'var(--g-r2, #3f7a5c)', R3: 'var(--g-r3, #a8741a)', R4: 'var(--g-r4, #8e2440)' };
const st = { mes: mesActual(), byRid: null, loading: false, error: '', sel: null, grade: 'ALL', filtro: 'todos', reqMes: '' };
const f1 = (x) => (x == null ? '—' : (Math.round(x * 10) / 10).toFixed(1));
const num = (x) => (Number.isInteger(x) ? String(x) : String(Math.round(x * 10) / 10));
const docOf = (rid) => st.byRid?.[rid] || { hojas: {}, ex: {} };

let redraw = () => {};
async function fetchMes() {
  const mes = st.mes;
  st.loading = true; st.error = ''; st.reqMes = mes;
  try {
    const j = await hojasDelMes(mes);
    if (st.mes !== mes) return;
    st.byRid = j.byRid || {};
  } catch (e) {
    if (st.mes !== mes) return;
    st.error = String(e?.message || 'error');
  }
  st.loading = false;
  redraw();
}

/* Concentrado → ficha del residente (una hoja de evaluación «del sistema» por mes) */
function syncExpediente(rid) {
  const c = concentrado(docOf(rid));
  const id = `hojas-${st.mes}`;
  updateExp(() => {
    const r = rec(rid);
    const i = r.evals.findIndex((e) => e.id === id);
    if (c.final == null) { if (i >= 0) r.evals.splice(i, 1); return; }
    const ev = {
      id, mes: st.mes, rotacion: 'Cirugía General', firma: 'Hojas validadas en Anfiteatro', cog: '', psi: '', afe: '',
      cal: (Math.round(c.final * 100) / 100).toString(),
      notas: `Atención médica ${f1(c.am)} · Educación ${f1(c.edu)} · Investigación ${f1(c.inv)}`, fuente: 'hojas',
    };
    if (i >= 0) r.evals[i] = ev; else r.evals.push(ev);
  }, { silent: true });
}

/* ---------------- Vista ---------------- */
const pip = (rid, h) => { const e = docOf(rid).hojas?.[h.id]?.estado || 'falta'; return `<i class="is-${e}" title="${esc(h.nombre)}: ${e === 'falta' ? 'falta' : ESTADO_TXT[e].toLowerCase()}"></i>`; };

function listHTML() {
  const rows = ALL_RESIDENTS.filter((r) => st.grade === 'ALL' || r.grade === st.grade).filter((r) => {
    const a = avance(docOf(r.id));
    if (st.filtro === 'revisar') return a.pendientes > 0;
    if (st.filtro === 'faltan') return a.subidas === 0;
    return true;
  });
  if (!rows.length) return `<p class="hj-empty">${st.filtro === 'revisar' ? 'No hay hojas por revisar con este filtro.' : 'Nadie en este filtro.'}</p>`;
  return `<ul class="ha-list">${rows.map((r) => {
    const d = docOf(r.id); const a = avance(d); const c = concentrado(d);
    return `<li><button type="button" class="ha-row${st.sel === r.id ? ' is-on' : ''}${a.pendientes ? ' has-pend' : ''}" data-ha-sel="${esc(r.id)}" style="--g:${G_INK[r.grade]}" aria-pressed="${st.sel === r.id}">
      <span class="bx-ava" style="--g:${G_INK[r.grade]}">${esc(r.ini)}</span>
      <span class="ha-who"><b>${esc(r.short)}</b><small>${r.grade} · ${a.subidas} de ${a.total} entregadas</small></span>
      <span class="ha-pips" aria-hidden="true">${HOJAS.map((h) => pip(r.id, h)).join('')}</span>
      <span class="ha-pend">${a.pendientes ? `${a.pendientes} por revisar` : a.devueltas ? `${a.devueltas} regresada${a.devueltas > 1 ? 's' : ''}` : ''}</span>
      <b class="ha-final">${f1(c.final)}</b>
    </button></li>${st.sel === r.id ? `<li class="ha-inline">${detailHTML()}</li>` : ''}`;
  }).join('')}</ul>`;
}

function hojaHTML(rid, h) {
  const it = docOf(rid).hojas?.[h.id];
  if (!it) return `<li class="ha-h is-falta"><div class="ha-h-name"><b>${esc(h.nombre)}</b><small>${esc(h.formato)}</small></div><span class="ha-h-st">Sin entregar</span></li>`;
  const v10 = a10({ ...it, tipo: h.id });
  return `<li class="ha-h is-${it.estado}">
    <div class="ha-h-name"><b>${esc(h.nombre)}</b><small>${esc(h.formato)}</small></div>
    <div class="ha-h-cal"><b>${num(it.cal)}</b><small>/${h.max}${h.max !== 10 ? ` · ${f1(v10)}` : ''}</small></div>
    <div class="ha-h-who"><small>Evaluó</small>${esc(it.evaluador || '—')}${it.nota ? `<em>«${esc(it.nota)}»</em>` : ''}</div>
    <div class="ha-h-act">
      ${it.foto ? `<button type="button" class="hj-link" data-ha-foto="${h.id}">Ver hoja</button>` : ''}
      ${it.estado === 'validada'
        ? `<span class="ha-h-st">Validada</span><button type="button" class="hj-link" data-ha-rev="${h.id}" data-estado="pendiente">Deshacer</button>`
        : `<button type="button" class="hj-btn" data-ha-rev="${h.id}" data-estado="validada">Validar</button><button type="button" class="hj-link is-bad" data-ha-rev="${h.id}" data-estado="devuelta">${it.estado === 'devuelta' ? 'Cambiar nota' : 'Regresar'}</button>`}
    </div>
    ${it.estado === 'devuelta' && it.notaDra ? `<p class="hj-note"><b>Regresada:</b> ${esc(it.notaDra)}</p>` : ''}
  </li>`;
}

function detailHTML() {
  const r = ALL_RESIDENTS.find((x) => x.id === st.sel);
  if (!r) return `<div class="ha-detail is-empty"><p>Elige un residente para ver sus hojas del mes, validarlas y capturar sus exámenes.</p></div>`;
  const d = docOf(r.id); const c = concentrado(d); const a = avance(d);
  return `<div class="ha-detail" style="--g:${G_INK[r.grade]}">
    <header class="ha-d-head">
      <span class="bx-ava" style="--g:${G_INK[r.grade]}">${esc(r.ini)}</span>
      <div><h3>${esc(r.name)}</h3><small>${r.grade} · ${esc(mesNombre(st.mes))} · ${a.validadas} validadas de ${a.total}</small></div>
      ${a.pendientes ? `<button type="button" class="hj-btn" data-ha-all>${a.pendientes === 1 ? 'Validar la pendiente' : `Validar las ${a.pendientes} pendientes`}</button>` : ''}
    </header>
    ${SEMINARIOS.map((s) => `
      <section class="ha-sem">
        <h4>${esc(s.nombre)} <b>${f1(c[s.id])}</b></h4>
        <ul>${HOJAS.filter((h) => h.sem === s.id).map((h) => hojaHTML(r.id, h)).join('')}</ul>
        <label class="ha-ex"><span>Examen de ${esc(s.nombre.toLowerCase())} <small>(0 a 10)</small></span>
          <input class="nx-input" type="number" inputmode="decimal" min="0" max="10" step="0.1" data-ha-ex="${s.id}" value="${d.ex?.[s.id] ?? ''}" placeholder="—"></label>
      </section>`).join('')}
    <dl class="ha-conc">
      <div><dt>Fundamentos</dt><dd>${f1(c.fund)}</dd></div>
      <div><dt>Transición a la práctica</dt><dd>${f1(c.trans)}</dd></div>
      <div><dt>Valores y ética</dt><dd>${f1(c.val)}</dd></div>
      <div class="is-final"><dt>Calificación del mes</dt><dd>${f1(c.final)}</dd></div>
    </dl>
    <p class="ha-foot">Solo cuentan hojas validadas y exámenes capturados. La calificación del mes se guarda sola en la ficha del residente.</p>
  </div>`;
}

export function hojasTabHTML() {
  if (!st.byRid && !st.loading && !st.error) fetchMes();
  if (st.byRid && st.reqMes !== st.mes && !st.loading) fetchMes();
  const all = Object.values(st.byRid || {}).map(avance);
  const pend = all.reduce((s, a) => s + a.pendientes, 0);
  const sinNada = ALL_RESIDENTS.length - all.filter((a) => a.subidas > 0).length;
  const valid = all.reduce((s, a) => s + a.validadas, 0);
  return `
  <section class="ha-view">
    <div class="ha-bar">
      <nav class="hj-month" aria-label="Mes">
        <button type="button" data-ha-mes="${mesAnterior(st.mes)}" aria-label="Mes anterior">‹</button>
        <b>${esc(mesNombre(st.mes))}</b>
        <button type="button" data-ha-mes="${mesSiguiente(st.mes)}" aria-label="Mes siguiente" ${st.mes === mesActual() ? 'disabled' : ''}>›</button>
      </nav>
      <div class="ha-stats">
        <button type="button" class="${st.filtro === 'revisar' ? 'is-on' : ''}" data-ha-filtro="revisar"><b>${pend}</b> por revisar</button>
        <button type="button" class="${st.filtro === 'faltan' ? 'is-on' : ''}" data-ha-filtro="faltan"><b>${sinNada}</b> sin entregar nada</button>
        <span class="ha-valid"><b>${valid}</b> hojas validadas</span>
      </div>
      <div class="bx-seg" role="group" aria-label="Filtrar por grado">${['ALL', ...GRADES].map((x) => `<button type="button" class="${x === st.grade ? 'is-on' : ''}" data-ha-grade="${x}" style="--g:${G_INK[x] || 'var(--fx-all, #1f1a17)'}">${x === 'ALL' ? 'Todos' : x}</button>`).join('')}</div>
    </div>
    ${st.loading && !st.byRid ? '<p class="hj-empty">Cargando entregas…</p>'
      : st.error ? `<p class="hj-empty">No se pudieron cargar las entregas. <button type="button" class="hj-link" data-ha-retry>Intentar de nuevo</button></p>`
      : `<div class="ha-grid">${listHTML()}<div class="ha-side">${detailHTML()}</div></div>`}
  </section>`;
}

/* ---------------- Eventos ---------------- */
export function bindHojasTab(root, go) {
  redraw = () => { if (root.isConnected && root.querySelector('.ha-view')) go(); };
  const apply = (rid, j) => { st.byRid = { ...(st.byRid || {}), [rid]: { hojas: j.hojas || {}, ex: j.ex || {}, updatedAt: j.updatedAt } }; };

  root.addEventListener('click', async (e) => {
    if (!root.querySelector('.ha-view')) return;
    const m = e.target.closest('[data-ha-mes]');
    if (m && !m.disabled) { boSfx('tab'); st.mes = m.dataset.haMes; st.byRid = null; fetchMes(); go(); return; }
    if (e.target.closest('[data-ha-retry]')) { st.error = ''; fetchMes(); go(); return; }
    const fl = e.target.closest('[data-ha-filtro]');
    if (fl) { boSfx('pick'); st.filtro = st.filtro === fl.dataset.haFiltro ? 'todos' : fl.dataset.haFiltro; go(); return; }
    const gr = e.target.closest('[data-ha-grade]');
    if (gr) { boSfx('pick'); st.grade = gr.dataset.haGrade; go(); return; }
    const sel = e.target.closest('[data-ha-sel]');
    if (sel) {
      boSfx('pick');
      st.sel = st.sel === sel.dataset.haSel ? null : sel.dataset.haSel;
      go();
      return;
    }
    const f = e.target.closest('[data-ha-foto]');
    if (f) {
      f.disabled = true;
      try { const j = await verFoto(st.sel, st.mes, f.dataset.haFoto); showPhoto(j.foto); } catch { toast('No se pudo abrir la foto'); }
      f.disabled = false;
      return;
    }
    const rv = e.target.closest('[data-ha-rev]');
    if (rv) {
      const tipo = rv.dataset.haRev; const estado = rv.dataset.estado;
      let nota = '';
      if (estado === 'devuelta') {
        nota = window.prompt(`¿Por qué regresas «${HOJA[tipo].nombre}»? El residente verá esta nota.`, docOf(st.sel).hojas?.[tipo]?.notaDra || '');
        if (nota == null) return;
      }
      rv.disabled = true;
      try {
        const rid = st.sel;
        apply(rid, await revisarHoja(rid, st.mes, tipo, estado, nota));
        syncExpediente(rid);
        boSfx(estado === 'validada' ? 'confirm' : 'cancel');
        toast(estado === 'validada' ? `${HOJA[tipo].nombre}: validada` : estado === 'devuelta' ? `${HOJA[tipo].nombre}: regresada al residente` : 'Validación deshecha');
      } catch { toast('No se pudo guardar. Intenta de nuevo.'); }
      go();
      return;
    }
    if (e.target.closest('[data-ha-all]')) {
      const rid = st.sel;
      const tipos = HOJAS.filter((h) => docOf(rid).hojas?.[h.id]?.estado === 'pendiente').map((h) => h.id);
      try {
        for (const t of tipos) apply(rid, await revisarHoja(rid, st.mes, t, 'validada'));
        syncExpediente(rid);
        boSfx('confirm');
        toast(`${tipos.length} hoja${tipos.length > 1 ? 's' : ''} validada${tipos.length > 1 ? 's' : ''}`);
      } catch { toast('Algunas no se pudieron validar. Intenta de nuevo.'); }
      go();
    }
  });

  root.addEventListener('change', async (e) => {
    const ex = e.target.closest('[data-ha-ex]');
    if (!ex || !root.querySelector('.ha-view')) return;
    const raw = ex.value.trim().replace(',', '.');
    const v = raw === '' ? '' : Number(raw);
    if (v !== '' && (!Number.isFinite(v) || v < 0 || v > 10)) { toast('El examen va de 0 a 10'); return; }
    const rid = st.sel;
    try {
      apply(rid, await capturarExamen(rid, st.mes, ex.dataset.haEx, v));
      syncExpediente(rid);
      boSfx('confirm');
      toast(v === '' ? 'Examen borrado' : `Examen guardado: ${f1(v)}`);
    } catch { toast('No se pudo guardar el examen.'); }
    go();
  });
}
