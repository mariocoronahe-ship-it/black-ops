// Expediente · pestaña «Hojas»: la Dra. captura las hojas de evaluación mensuales
// que le entregan los residentes en papel (calificación y quién evaluó), más el
// examen de cada seminario. El concentrado del mes pasa solo a la ficha del residente.
import { ALL_RESIDENTS } from '../perfil.js?v=20261211hold';
import { esc, toast } from '../ui.js?v=20261211hold';
import { boSfx } from '../fx/bo-sfx.js?v=20261211hold';
import { rec, updateExp } from '../expediente.js?v=20261211hold';
import {
  HOJAS, SEMINARIOS, mesActual, mesAnterior, mesSiguiente, mesNombre,
  concentrado, avance, a10, hojasDelMes, capturarHoja, capturarExamen,
} from '../hojas.js?v=20261211hold';

const GRADES = ['R1', 'R2', 'R3', 'R4'];
const G_INK = { R1: 'var(--g-r1, #3d5f86)', R2: 'var(--g-r2, #3f7a5c)', R3: 'var(--g-r3, #a8741a)', R4: 'var(--g-r4, #8e2440)' };
const st = { mes: mesActual(), byRid: null, loading: false, error: '', sel: null, grade: 'ALL', filtro: 'todos', reqMes: '' };
const f1 = (x) => (x == null ? '—' : (Math.round(x * 10) / 10).toFixed(1));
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
      id, mes: st.mes, rotacion: 'Cirugía General', firma: 'Concentrado de hojas del mes', cog: '', psi: '', afe: '',
      cal: (Math.round(c.final * 100) / 100).toString(),
      notas: `Atención médica ${f1(c.am)} · Educación ${f1(c.edu)} · Investigación ${f1(c.inv)}`, fuente: 'hojas',
    };
    if (i >= 0) r.evals[i] = ev; else r.evals.push(ev);
  }, { silent: true });
}

// Evaluadores ya usados este mes, para no escribirlos dos veces
const evaluadores = () => [...new Set(Object.values(st.byRid || {}).flatMap((d) => Object.values(d.hojas || {}).map((h) => h.evaluador)).filter(Boolean))].sort();

/* ---------------- Vista ---------------- */
function listHTML() {
  const rows = ALL_RESIDENTS.filter((r) => st.grade === 'ALL' || r.grade === st.grade).filter((r) => {
    const a = avance(docOf(r.id));
    if (st.filtro === 'incompletos') return a.capturadas > 0 && a.faltan > 0;
    if (st.filtro === 'nada') return a.capturadas === 0;
    if (st.filtro === 'completos') return a.faltan === 0;
    return true;
  });
  if (!rows.length) return '<p class="hj-empty">Nadie en este filtro.</p>';
  return `<ul class="ha-list">${rows.map((r) => {
    const d = docOf(r.id); const a = avance(d); const c = concentrado(d);
    return `<li><button type="button" class="ha-row${st.sel === r.id ? ' is-on' : ''}" data-ha-sel="${esc(r.id)}" style="--g:${G_INK[r.grade]}" aria-expanded="${st.sel === r.id}">
      <span class="bx-ava" style="--g:${G_INK[r.grade]}">${esc(r.ini)}</span>
      <span class="ha-who"><b>${esc(r.short)}</b><small>${r.grade} · ${a.capturadas ? `${a.capturadas} de ${a.total} hojas` : 'sin hojas capturadas'}</small></span>
      <span class="ha-pips" aria-hidden="true">${HOJAS.map((h) => `<i class="${d.hojas?.[h.id] ? 'is-on' : ''}"></i>`).join('')}</span>
      <b class="ha-final">${f1(c.final)}</b>
    </button></li>${st.sel === r.id ? `<li class="ha-inline">${detailHTML()}</li>` : ''}`;
  }).join('')}</ul>`;
}

function hojaHTML(h, it) {
  const step = h.max <= 10 ? '0.1' : '1';
  return `<li class="ha-h${it ? ' is-on' : ''}">
    <div class="ha-h-name"><b>${esc(h.nombre)}</b><small>${esc(h.formato)}</small></div>
    <label class="ha-h-cal"><span class="sr-only">Calificación de ${esc(h.nombre)}</span>
      <input class="nx-input" type="number" inputmode="decimal" min="0" max="${h.max}" step="${step}" placeholder="—" value="${it ? esc(it.cal) : ''}" data-ha-cal="${h.id}">
      <small>/ ${h.max}${it && h.max !== 10 ? ` · ${f1(a10({ ...it, tipo: h.id }))}` : ''}</small></label>
    <label class="ha-h-who"><span class="sr-only">Evaluó ${esc(h.nombre)}</span>
      <input class="nx-input" type="text" maxlength="80" placeholder="Quién evaluó" autocomplete="off" list="ha-evals" value="${esc(it?.evaluador || '')}" data-ha-who="${h.id}"></label>
  </li>`;
}

function detailHTML() {
  const r = ALL_RESIDENTS.find((x) => x.id === st.sel);
  if (!r) return `<div class="ha-detail is-empty"><p>Elige un residente para capturar sus hojas de ${esc(mesNombre(st.mes))}.</p></div>`;
  const d = docOf(r.id); const c = concentrado(d); const a = avance(d);
  return `<div class="ha-detail" style="--g:${G_INK[r.grade]}">
    <header class="ha-d-head">
      <span class="bx-ava" style="--g:${G_INK[r.grade]}">${esc(r.ini)}</span>
      <div><h3>${esc(r.name)}</h3><small>${r.grade} · ${esc(mesNombre(st.mes))} · ${a.capturadas} de ${a.total} hojas</small></div>
      <b class="ha-d-final"><small>Mes</small>${f1(c.final)}</b>
    </header>
    ${SEMINARIOS.map((s) => `
      <section class="ha-sem">
        <h4>${esc(s.nombre)} <b>${f1(c[s.id])}</b></h4>
        <ul>
          ${HOJAS.filter((h) => h.sem === s.id).map((h) => hojaHTML(h, d.hojas?.[h.id])).join('')}
          <li class="ha-h is-exam${d.ex?.[s.id] != null ? ' is-on' : ''}">
            <div class="ha-h-name"><b>Examen</b><small>Calificación del examen del seminario</small></div>
            <label class="ha-h-cal"><span class="sr-only">Examen de ${esc(s.nombre)}</span>
              <input class="nx-input" type="number" inputmode="decimal" min="0" max="10" step="0.1" placeholder="—" value="${d.ex?.[s.id] ?? ''}" data-ha-ex="${s.id}"><small>/ 10</small></label>
          </li>
        </ul>
      </section>`).join('')}
    <dl class="ha-conc">
      <div><dt>Fundamentos</dt><dd>${f1(c.fund)}</dd></div>
      <div><dt>Transición a la práctica</dt><dd>${f1(c.trans)}</dd></div>
      <div><dt>Valores y ética</dt><dd>${f1(c.val)}</dd></div>
      <div class="is-final"><dt>Calificación del mes</dt><dd>${f1(c.final)}</dd></div>
    </dl>
    <p class="ha-foot">Se guarda al salir de cada casilla. Lo que falta no cuenta: los pesos se reparten entre lo capturado. La calificación del mes pasa sola a la ficha.</p>
  </div>`;
}

export function hojasTabHTML() {
  if (!st.byRid && !st.loading && !st.error) fetchMes();
  if (st.byRid && st.reqMes !== st.mes && !st.loading) fetchMes();
  const all = ALL_RESIDENTS.map((r) => avance(docOf(r.id)));
  const n = {
    completos: all.filter((a) => a.faltan === 0).length,
    incompletos: all.filter((a) => a.capturadas > 0 && a.faltan > 0).length,
    nada: all.filter((a) => a.capturadas === 0).length,
  };
  const chip = (k, t) => `<button type="button" class="${st.filtro === k ? 'is-on' : ''}" data-ha-filtro="${k}" aria-pressed="${st.filtro === k}"><b>${n[k]}</b> ${t}</button>`;
  return `
  <section class="ha-view">
    <div class="ha-bar">
      <nav class="hj-month" aria-label="Mes">
        <button type="button" data-ha-mes="${mesAnterior(st.mes)}" aria-label="Mes anterior">‹</button>
        <b>${esc(mesNombre(st.mes))}</b>
        <button type="button" data-ha-mes="${mesSiguiente(st.mes)}" aria-label="Mes siguiente" ${st.mes === mesActual() ? 'disabled' : ''}>›</button>
      </nav>
      ${st.byRid ? `<div class="ha-stats">${chip('completos', 'completos')}${chip('incompletos', 'incompletos')}${chip('nada', 'sin capturar')}</div>` : ''}
      <div class="bx-seg" role="group" aria-label="Filtrar por grado">${['ALL', ...GRADES].map((x) => `<button type="button" class="${x === st.grade ? 'is-on' : ''}" data-ha-grade="${x}" style="--g:${G_INK[x] || 'var(--fx-all, #1f1a17)'}">${x === 'ALL' ? 'Todos' : x}</button>`).join('')}</div>
    </div>
    <datalist id="ha-evals">${evaluadores().map((e) => `<option value="${esc(e)}">`).join('')}</datalist>
    ${st.loading && !st.byRid ? '<p class="hj-empty">Cargando hojas…</p>'
      : st.error ? `<p class="hj-empty">No se pudieron cargar las hojas. <button type="button" class="hj-link" data-ha-retry>Intentar de nuevo</button></p>`
      : `<div class="ha-grid">${listHTML()}<div class="ha-side">${detailHTML()}</div></div>`}
  </section>`;
}

/* ---------------- Eventos ---------------- */
export function bindHojasTab(root, go) {
  redraw = () => { if (root.isConnected && root.querySelector('.ha-view')) go(); };
  const apply = (rid, j) => { st.byRid = { ...(st.byRid || {}), [rid]: { hojas: j.hojas || {}, ex: j.ex || {}, updatedAt: j.updatedAt } }; };

  root.addEventListener('click', (e) => {
    if (!root.querySelector('.ha-view')) return;
    const m = e.target.closest('[data-ha-mes]');
    if (m && !m.disabled) { boSfx('tab'); st.mes = m.dataset.haMes; st.byRid = null; fetchMes(); go(); return; }
    if (e.target.closest('[data-ha-retry]')) { st.error = ''; fetchMes(); go(); return; }
    const fl = e.target.closest('[data-ha-filtro]');
    if (fl) { boSfx('pick'); st.filtro = st.filtro === fl.dataset.haFiltro ? 'todos' : fl.dataset.haFiltro; go(); return; }
    const gr = e.target.closest('[data-ha-grade]');
    if (gr) { boSfx('pick'); st.grade = gr.dataset.haGrade; go(); return; }
    const sel = e.target.closest('[data-ha-sel]');
    if (sel) { boSfx('pick'); st.sel = st.sel === sel.dataset.haSel ? null : sel.dataset.haSel; go(); }
  });

  // Guarda al salir de la casilla (calificación o evaluador). Vaciar la calificación quita la hoja.
  root.addEventListener('change', async (e) => {
    const t = e.target;
    if (!root.querySelector('.ha-view') || !st.sel) return;
    const rid = st.sel;
    const mes = st.mes;
    const inSide = Boolean(t.closest('.ha-side'));
    try {
      if (t.matches('[data-ha-ex]')) {
        const raw = t.value.trim().replace(',', '.');
        const v = raw === '' ? '' : Number(raw);
        if (v !== '' && (!Number.isFinite(v) || v < 0 || v > 10)) { toast('El examen va de 0 a 10'); go(); return; }
        apply(rid, await capturarExamen(rid, mes, t.dataset.haEx, v));
      } else if (t.matches('[data-ha-cal], [data-ha-who]')) {
        const tipo = t.dataset.haCal || t.dataset.haWho;
        const h = HOJAS.find((x) => x.id === tipo);
        const li = t.closest('.ha-h');
        const calEl = li?.querySelector('[data-ha-cal]');
        const whoEl = li?.querySelector('[data-ha-who]');
        const raw = String(calEl?.value || '').trim().replace(',', '.');
        if (raw === '' && t === whoEl) return; // el evaluador se guarda junto con la calificación
        const v = raw === '' ? '' : Number(raw);
        if (v !== '' && (!Number.isFinite(v) || v < 0 || v > h.max)) { toast(`${h.nombre} va de 0 a ${h.max}; no se guardó`); go(); return; }
        apply(rid, await capturarHoja(rid, mes, tipo, v, String(whoEl?.value || '').trim()));
      } else return;
    } catch { toast('No se pudo guardar. Revisa la conexión.'); return; }
    if (st.mes !== mes) return;
    syncExpediente(rid);
    boSfx('confirm');
    // Redibuja sin perder la casilla en la que va la Dra.
    const a = document.activeElement;
    const key = a && ['data-ha-cal', 'data-ha-who', 'data-ha-ex'].map((k) => a.hasAttribute?.(k) && `[${k}="${a.getAttribute(k)}"]`).find(Boolean);
    go();
    if (key) requestAnimationFrame(() => root.querySelector(`${inSide ? '.ha-side' : '.ha-inline'} ${key}`)?.focus({ preventScroll: true }));
  });
}
