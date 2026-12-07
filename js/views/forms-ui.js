/* ==========================================================================
   Anfiteatro · Ventana «Cargar base de Google Forms»
   La Dra. elige el archivo, ve qué se encontró en cada hoja, corrige a quién
   corresponde cada fila dudosa y confirma. Solo entonces se guarda.
   ========================================================================== */
import { ALL_RESIDENTS, ROSTER_KEY, applyRoster } from '../perfil.js?v=20261206j';
import { esc, toast } from '../ui.js?v=20261206j';
import { boSfx } from '../fx/bo-sfx.js?v=20261206j';
import { isDemo } from '../fx/demo-mode.js?v=20261206j';
import { adminExamAction } from '../fx/exam-lockdown.js?v=20261206j';
import { updateExp, rec } from '../expediente.js?v=20261206j';
import { readTables, analizar, aplicarHoja, guardarPreguntas, TIPO_TXT } from '../fx/forms-import.js?v=20261206j';

const byId = (id) => ALL_RESIDENTS.find((r) => r.id === id);
let plan = null; // { archivo, hojas, ignoradas }
let goNav = null;

export const formsBotonHTML = () => `
  <label class="nx-btn fm-open" title="Cargue el Excel o CSV que descarga de las respuestas de su formulario">
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6M9 9h2"/></svg>
    Cargar base de Google Forms
    <input type="file" accept=".xlsx,.xls,.ods,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-fm-file hidden>
  </label>`;

/* ---------------- Ventana ---------------- */
function opcionesResidente(sel, dudas) {
  const prim = dudas.map(byId).filter(Boolean);
  const rest = ALL_RESIDENTS.filter((r) => !dudas.includes(r.id));
  const opt = (r) => `<option value="${esc(r.id)}" ${sel === r.id ? 'selected' : ''}>${esc(r.short)} · ${r.grade}</option>`;
  return `<option value="">No cargar esta fila</option>
    ${prim.length ? `<optgroup label="Se parece a">${prim.map(opt).join('')}</optgroup>` : ''}
    <optgroup label="Todos">${rest.map(opt).join('')}</optgroup>`;
}

function hojaHTML(h, hi) {
  const ok = h.residentes.filter((f) => f.id);
  const dud = h.residentes.filter((f) => !f.id);
  const nP = h.preguntas.length;
  const sinClave = h.preguntas.filter((q) => q.answer < 0).length;
  return `
  <section class="fm-sheet">
    <label class="fm-sheet-head">
      <input type="checkbox" data-fm-use="${hi}" ${h.usar !== false ? 'checked' : ''}>
      <span><b>${esc(h.name)}</b><small>${h.filas} ${h.filas === 1 ? 'fila' : 'filas'}</small></span>
    </label>
    <ul class="fm-chips">${h.tipo.map((t) => `<li>${esc(TIPO_TXT[t] || t)}</li>`).join('')}</ul>
    ${nP ? `<p class="fm-line">${nP} ${nP === 1 ? 'pregunta' : 'preguntas'} con sus incisos${sinClave ? `; ${sinClave} sin respuesta marcada (las podrá marcar antes de guardar el examen)` : ''}. Se abren en <b>Examen en vivo → Preparar</b>.</p>` : ''}
    ${h.residentes.length ? `<p class="fm-line"><b>${ok.length}</b> de ${h.residentes.length} filas ya tienen residente.${dud.length ? ` Elija a quién corresponden las otras ${dud.length}:` : ''}</p>` : ''}
    ${dud.length ? `<ul class="fm-doubt">${dud.map((f) => `
      <li><span>Fila ${f.fila}: <b>${esc(f.nombre)}</b></span>
        <select class="nx-input" data-fm-pick="${hi}:${h.residentes.indexOf(f)}" aria-label="Residente de la fila ${f.fila}">${opcionesResidente(f.id, f.dudas)}</select></li>`).join('')}</ul>` : ''}
    ${ok.length ? `<details class="fm-who"><summary>Ver a quién se asignó cada fila</summary><ul>${ok.map((f) => `<li><span>${esc(f.nombre)}</span><b>${esc(byId(f.id)?.short || '')} · ${byId(f.id)?.grade || ''}</b></li>`).join('')}</ul></details>` : ''}
    ${h.columnasExtra.length ? `<p class="fm-note">Columnas que se guardan como datos del residente: ${h.columnasExtra.map(esc).join(', ')}.</p>` : ''}
  </section>`;
}

function ventanaHTML() {
  const p = plan;
  return `
  <div class="fm-back" data-fm-close></div>
  <div class="fm-card" role="dialog" aria-modal="true" aria-labelledby="fm-title">
    <header class="fm-head">
      <div><h2 id="fm-title">Esto encontré en su archivo</h2><p>${esc(p.archivo)}</p></div>
      <button type="button" class="fm-x" data-fm-close aria-label="Cerrar">×</button>
    </header>
    <div class="fm-body">
      ${p.hojas.length ? p.hojas.map(hojaHTML).join('') : '<p class="fm-empty">No encontré columnas que reconozca. Revise que la primera fila tenga los encabezados del formulario (por ejemplo «Nombre completo», «Puntuación», «Pregunta», «A», «B»…).</p>'}
      ${p.ignoradas.length ? `<p class="fm-note">Hojas sin datos que reconozca: ${p.ignoradas.map(esc).join(', ')}.</p>` : ''}
      <p class="fm-note">Los datos personales (teléfono, correo, CURP…) quedan en el expediente de cada residente, que solo usted ve y se guarda cifrado. La guardia, los temas y la fecha en que expone sí los ven los residentes.</p>
    </div>
    <footer class="fm-foot">
      <button type="button" class="nx-btn" data-fm-close>Cancelar</button>
      <button type="button" class="nx-btn pri" data-fm-apply ${p.hojas.length ? '' : 'disabled'}>Cargar a la app</button>
    </footer>
  </div>`;
}

function abrir() {
  cerrar();
  const el = document.createElement('div');
  el.className = 'fm-root';
  el.innerHTML = ventanaHTML();
  document.body.appendChild(el);
  el.querySelector('[data-fm-apply]')?.focus();
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);
}
function cerrar() {
  document.querySelector('.fm-root')?.remove();
  document.removeEventListener('keydown', onKey);
}
const onKey = (e) => { if (e.key === 'Escape') cerrar(); };

function onChange(e) {
  const u = e.target.closest('[data-fm-use]');
  if (u) { plan.hojas[Number(u.dataset.fmUse)].usar = u.checked; return; }
  const p = e.target.closest('[data-fm-pick]');
  if (p) {
    const [hi, fi] = p.dataset.fmPick.split(':').map(Number);
    plan.hojas[hi].residentes[fi].id = p.value || null;
  }
}

async function onClick(e) {
  if (e.target.closest('[data-fm-close]')) { cerrar(); return; }
  if (!e.target.closest('[data-fm-apply]')) return;
  if (isDemo()) { toast('Está viendo datos de ejemplo: salga de ellos para cargar su base'); return; }
  const hojas = plan.hojas.filter((h) => h.usar !== false);
  const tot = { examenes: 0, hojas: 0, calif: 0, tesis: 0, rol: 0, datos: 0, residentes: new Set() };
  let roster = null;
  try { roster = JSON.parse(localStorage.getItem(ROSTER_KEY) || '{}') || {}; } catch { roster = {}; }
  const antes = JSON.stringify(roster);
  updateExp(() => {
    for (const h of hojas) {
      if (!h.residentes.length) continue;
      const n = aplicarHoja(h, rec, roster);
      for (const k of Object.keys(tot)) if (k !== 'residentes') tot[k] += n[k];
      n.residentes.forEach((id) => tot.residentes.add(id));
    }
  });
  if (JSON.stringify(roster) !== antes) {
    applyRoster(roster);
    adminExamAction('roster_save', { roster }).then((r) => r?.roster && applyRoster(r.roster)).catch(() => toast('La guardia y los temas quedaron solo en este equipo (sin conexión)'));
  }
  const preguntas = hojas.flatMap((h) => h.preguntas);
  if (preguntas.length) guardarPreguntas(hojas.find((h) => h.preguntas.length)?.name || 'Examen de Google Forms', preguntas);

  const partes = [
    tot.examenes && `${tot.examenes} ${tot.examenes === 1 ? 'examen' : 'exámenes'}`,
    tot.hojas && `${tot.hojas} ${tot.hojas === 1 ? 'hoja mensual' : 'hojas mensuales'}`,
    tot.calif && `${tot.calif} calificaciones PUEM/UNAM`,
    tot.tesis && `${tot.tesis} tesis`,
    tot.rol && `${tot.rol} guardias o temas`,
    tot.datos && `datos de ${tot.datos} residentes`,
    preguntas.length && `${preguntas.length} preguntas`,
  ].filter(Boolean);
  cerrar();
  boSfx('seal');
  toast(partes.length ? `Cargado: ${partes.join(', ')}` : 'No había nada nuevo que cargar (ya estaba todo)');
  if (preguntas.length && goNav) goNav('eval:preparar'); else goNav?.('refresh');
}

/* ---------------- Enlace con la vista ---------------- */
/** @param {Element} root  @param {(target:string)=>void} nav  'refresh' o un destino data-anf-nav */
export function bindFormsImport(root, nav) {
  goNav = nav;
  root.addEventListener('change', async (e) => {
    const inp = e.target.closest('[data-fm-file]');
    if (!inp?.files?.[0]) return;
    const file = inp.files[0];
    inp.value = '';
    toast('Leyendo su archivo…');
    try {
      const tablas = await readTables(file);
      const a = analizar(tablas);
      plan = { archivo: file.name, ...a };
      boSfx('pick');
      abrir();
    } catch (err) {
      toast(err?.message || 'No se pudo leer el archivo');
    }
  });
}
