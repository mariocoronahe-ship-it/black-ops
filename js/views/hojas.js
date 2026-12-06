// Mis hojas de evaluación · el residente sube cada hoja ya calificada y firmada
// por su evaluador (calificación + foto). La Dra. Hernández las valida o las regresa.
import * as S from '../scroll.js?v=20261205n';
import { esc, toast } from '../ui.js?v=20261205n';
import { perfil, perfilId } from '../perfil.js?v=20261205n';
import {
  HOJAS, SEMINARIOS, ESTADO_TXT, mesActual, mesAnterior, mesSiguiente, mesNombre, diasParaCierre,
  concentrado, avance, misHojas, subirHoja, quitarHoja, fotoMia, prepararFoto, errTxt,
} from '../hojas.js?v=20261205n';

export const section = 'espera';

const ui = { mes: mesActual(), open: null, doc: null, loading: true, error: '', busy: false, foto: null };
let repaint = null;
let inflight = '';
const isCurrent = (id) => ui.doc?.__id === id && ui.doc?.__mes === ui.mes;
const setDoc = (j, id, mes = ui.mes) => { ui.doc = { hojas: j.hojas || {}, ex: j.ex || {}, __mes: mes, __id: id }; };

// Una sola petición por residente y mes; al terminar redibuja la vista que esté montada
async function load(id) {
  const key = `${id}:${ui.mes}`;
  if (inflight === key) return;
  inflight = key;
  const mes = ui.mes;
  ui.loading = true; ui.error = '';
  try {
    const j = await misHojas(id, mes);
    if (mes === ui.mes) setDoc(j, id, mes);
  } catch (e) {
    if (mes === ui.mes) ui.error = String(e?.message || 'error');
  } finally {
    if (inflight === key) inflight = '';
  }
  if (mes !== ui.mes) return;
  ui.loading = false;
  repaint?.();
}
const f1 = (x) => (x == null ? '—' : (Math.round(x * 10) / 10).toFixed(1));
const num = (x) => (Number.isInteger(x) ? String(x) : String(Math.round(x * 10) / 10));

function hojaRow(h) {
  const it = ui.doc?.hojas?.[h.id];
  const st = it?.estado || 'falta';
  const open = ui.open === h.id;
  const locked = st === 'validada';
  const meta = it
    ? `<span class="hj-cal"><b>${num(it.cal)}</b>/${h.max}</span><span class="hj-who">${esc(it.evaluador || '')}</span>`
    : `<span class="hj-scale">Escala de 0 a ${h.max}</span>`;
  const action = locked
    ? '<span class="hj-lock">Validada por la Dra.</span>'
    : `<button type="button" class="hj-btn${it ? ' is-ghost' : ''}" data-hj-open="${h.id}" aria-expanded="${open}">${open ? 'Cerrar' : it ? 'Corregir' : 'Subir hoja'}</button>`;
  return `
  <li class="hj-row is-${st}${open ? ' is-open' : ''}" data-hj-row="${h.id}">
    <div class="hj-main">
      <span class="hj-dot" aria-hidden="true"></span>
      <div class="hj-name"><b>${esc(h.nombre)}</b><small>${esc(h.formato)}</small></div>
      <div class="hj-meta">${meta}</div>
      <span class="hj-state">${it ? ESTADO_TXT[st] : 'Falta'}</span>
      <div class="hj-act">${it?.foto ? `<button type="button" class="hj-link" data-hj-ver="${h.id}">Ver foto</button>` : ''}${action}</div>
    </div>
    ${st === 'devuelta' && it?.notaDra ? `<p class="hj-note"><b>La Dra. te la regresó:</b> ${esc(it.notaDra)}</p>` : ''}
    ${open ? formHTML(h, it) : ''}
  </li>`;
}

function formHTML(h, it) {
  const step = h.max <= 10 ? '0.1' : '1';
  return `
  <form class="hj-form" data-hj-form="${h.id}" novalidate>
    <label class="hj-f"><span>Calificación que te puso <small>(0 a ${h.max})</small></span>
      <input class="nx-input" name="cal" type="number" inputmode="decimal" min="0" max="${h.max}" step="${step}" required value="${it ? esc(it.cal) : ''}"></label>
    <label class="hj-f"><span>¿Quién te evaluó?</span>
      <input class="nx-input" name="evaluador" type="text" maxlength="80" autocomplete="off" placeholder="Dr. o Dra. que firmó" required value="${esc(it?.evaluador || '')}"></label>
    <label class="hj-f hj-f-photo"><span>Foto de la hoja firmada ${it?.foto ? '<small>(ya hay una; elige otra solo si quieres cambiarla)</small>' : ''}</span>
      <input name="foto" type="file" accept="image/*" capture="environment" data-hj-file>
      <span class="hj-drop">${ui.foto ? `<img src="${ui.foto}" alt="Vista previa de la hoja">` : '<i aria-hidden="true">＋</i> Tomar foto o elegir imagen'}</span></label>
    <label class="hj-f hj-f-wide"><span>Nota para la Dra. <small>(opcional)</small></span>
      <input class="nx-input" name="nota" type="text" maxlength="240" value="${esc(it?.nota || '')}"></label>
    <p class="hj-err" data-hj-err role="alert"></p>
    <div class="hj-form-act">
      ${it && !ui.busy ? `<button type="button" class="hj-link is-bad" data-hj-del="${h.id}">Quitar hoja</button>` : ''}
      <button type="button" class="hj-link" data-hj-cancel>Cancelar</button>
      <button type="submit" class="hj-btn" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Enviando…' : 'Enviar a la Dra.'}</button>
    </div>
  </form>`;
}

function bodyHTML() {
  if (ui.loading || !isCurrent(perfilId())) return ui.error ? '' : '<p class="hj-empty">Cargando tus hojas…</p>';
  if (ui.error) return `<p class="hj-empty">No se pudieron cargar tus hojas. <button type="button" class="hj-link" data-hj-retry>Intentar de nuevo</button></p>`;
  const c = concentrado(ui.doc);
  return `
    ${SEMINARIOS.map((s) => `
      <section class="hj-sem" aria-labelledby="hj-s-${s.id}">
        <h2 id="hj-s-${s.id}">${esc(s.nombre)}</h2>
        <ul class="hj-list">${HOJAS.filter((h) => h.sem === s.id).map(hojaRow).join('')}</ul>
      </section>`).join('')}
    <section class="hj-conc" aria-labelledby="hj-conc-t">
      <h2 id="hj-conc-t">Tu concentrado de ${esc(mesNombre(ui.mes))}</h2>
      <p class="hj-conc-sub">Solo cuentan las hojas validadas y las calificaciones de examen que captura la Dra.</p>
      <dl class="hj-conc-grid">
        ${SEMINARIOS.map((s) => `<div><dt>${esc(s.nombre)}</dt><dd>${f1(c[s.id])}</dd></div>`).join('')}
        <div class="is-final"><dt>Calificación del mes</dt><dd>${f1(c.final)}</dd></div>
      </dl>
    </section>`;
}

export function render() {
  const me = perfil();
  const a = avance(ui.doc);
  const cierre = diasParaCierre(ui.mes);
  const esActual = ui.mes === mesActual();
  return `
  <section class="hj-view" data-g="${esc(me.grade || 'R2')}" aria-labelledby="hj-title">
    <a class="hj-back" href="#/espera">← Sala de espera</a>
    <header class="hj-head">
      <div>
        <h1 id="hj-title">Mis hojas de evaluación</h1>
        <p class="hj-lead">Lleva cada hoja a quien te evalúa. Cuando te la firme, súbela aquí con su calificación y una foto; la Dra. Hernández la revisa.</p>
      </div>
      <nav class="hj-month" aria-label="Mes">
        <button type="button" data-hj-mes="${mesAnterior(ui.mes)}" aria-label="Mes anterior">‹</button>
        <b>${esc(mesNombre(ui.mes))}</b>
        <button type="button" data-hj-mes="${mesSiguiente(ui.mes)}" aria-label="Mes siguiente" ${esActual ? 'disabled' : ''}>›</button>
      </nav>
    </header>
    ${ui.loading || ui.error || !isCurrent(me.id) ? '' : `
    <div class="hj-progress" role="status">
      <div class="hj-bar" aria-hidden="true">${HOJAS.map((h) => `<i class="is-${ui.doc?.hojas?.[h.id]?.estado || 'falta'}"></i>`).join('')}</div>
      <p><b>${a.subidas} de ${a.total}</b> entregadas · ${a.validadas} validadas${a.pendientes ? ` · ${a.pendientes} por revisar` : ''}${a.devueltas ? ` · <span class="is-bad">${a.devueltas} regresada${a.devueltas > 1 ? 's' : ''}</span>` : ''}${esActual && cierre >= 0 ? ` · cierre en ${cierre === 0 ? 'hoy' : `${cierre} día${cierre > 1 ? 's' : ''}`}` : ''}</p>
    </div>`}
    <div class="hj-body" data-hj-body>${bodyHTML()}</div>
  </section>`;
}

export function mount(root, rerender) {
  const id = perfilId();
  document.title = 'Mis hojas de evaluación · HGR 72';
  // El redibujo siempre va a la instancia montada en ese momento (cada redibujo monta de nuevo)
  const self = (o = {}) => rerender({ keepScroll: true, ...o });
  repaint = self;
  const paint = () => repaint?.();
  if (!isCurrent(id) && !ui.error) load(id);

  const onClick = async (e) => {
    const m = e.target.closest('[data-hj-mes]');
    if (m && !m.disabled) { ui.mes = m.dataset.hjMes; ui.open = null; ui.foto = null; ui.error = ''; ui.loading = true; paint(); return; }
    if (e.target.closest('[data-hj-retry]')) { ui.error = ''; ui.loading = true; paint(); return; }
    const o = e.target.closest('[data-hj-open]');
    if (o) { ui.open = ui.open === o.dataset.hjOpen ? null : o.dataset.hjOpen; ui.foto = null; paint(); return; }
    if (e.target.closest('[data-hj-cancel]')) { ui.open = null; ui.foto = null; paint(); return; }
    const v = e.target.closest('[data-hj-ver]');
    if (v) {
      v.disabled = true;
      try { const j = await fotoMia(id, ui.mes, v.dataset.hjVer); showPhoto(j.foto); } catch (err) { toast(errTxt(err)); }
      v.disabled = false;
      return;
    }
    const d = e.target.closest('[data-hj-del]');
    if (d) {
      if (!window.confirm('¿Quitar esta hoja? Tendrás que subirla otra vez.')) return;
      try { const j = await quitarHoja(id, ui.mes, d.dataset.hjDel); setDoc(j, id); ui.open = null; toast('Hoja quitada'); } catch (err) { toast(errTxt(err)); }
      paint();
    }
  };

  const onChange = async (e) => {
    const inp = e.target.closest('[data-hj-file]');
    if (!inp || !inp.files?.[0]) return;
    const drop = inp.parentElement.querySelector('.hj-drop');
    if (drop) drop.textContent = 'Preparando foto…';
    try {
      ui.foto = await prepararFoto(inp.files[0]);
      if (drop) drop.innerHTML = `<img src="${ui.foto}" alt="Vista previa de la hoja">`;
    } catch (err) {
      ui.foto = null;
      if (drop) drop.textContent = 'No se pudo leer esa imagen. Prueba con otra.';
    }
  };

  const onSubmit = async (e) => {
    const f = e.target.closest('[data-hj-form]');
    if (!f) return;
    e.preventDefault();
    const tipo = f.dataset.hjForm;
    const h = HOJAS.find((x) => x.id === tipo);
    const it = ui.doc?.hojas?.[tipo];
    const err = f.querySelector('[data-hj-err]');
    const fd = new FormData(f);
    const cal = Number(String(fd.get('cal') || '').replace(',', '.'));
    const evaluador = String(fd.get('evaluador') || '').trim();
    const say = (t) => { if (err) err.textContent = t; };
    if (!String(fd.get('cal') || '').trim() || !Number.isFinite(cal) || cal < 0 || cal > h.max) return say(`Escribe una calificación entre 0 y ${h.max}.`);
    if (!evaluador) return say('Escribe quién te evaluó.');
    if (!ui.foto && !it?.foto) return say('Toma o elige la foto de la hoja firmada.');
    ui.busy = true;
    const btn = f.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
    try {
      const j = await subirHoja(id, ui.mes, tipo, { cal, evaluador, nota: String(fd.get('nota') || '').trim(), foto: ui.foto || undefined });
      setDoc(j, id);
      ui.open = null; ui.foto = null;
      toast(`${h.nombre}: enviada a la Dra.`);
    } catch (er) {
      say(errTxt(er));
      if (btn) { btn.disabled = false; btn.textContent = 'Enviar a la Dra.'; }
      ui.busy = false;
      return;
    }
    ui.busy = false;
    paint();
  };

  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('submit', onSubmit);
  S.onCleanup(() => {
    if (repaint === self) repaint = null;
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
    root.removeEventListener('submit', onSubmit);
  });
}

function showPhoto(src) {
  if (!src) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'hj-photo';
  dlg.innerHTML = `<img src="${src}" alt="Hoja de evaluación firmada"><form method="dialog"><button class="hj-btn">Cerrar</button></form>`;
  document.body.appendChild(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.showModal();
}
export { showPhoto };
