/* ==========================================================================
   Anfiteatro · Pestaña «Rol del mes» del expediente (solo la Dra.)
   Cada mes parte del programa operativo 2026-2027 (rotaciones, vacaciones y
   letras); la Dra. ajusta quién está en piso, su letra, sus vacaciones y su
   sector (se guarda por mes), y el generador arma el rol del mes que elija:
   cobertura de sectores día por día (posguardias y vacaciones) y noches de R3.
   «Revisar con IA» manda la propuesta al servidor y regresa cambios sugeridos
   con su motivo; ella decide cuáles acepta.
   ========================================================================== */
import { esc } from '../ui.js?v=20261205t';
import { boSfx } from '../fx/bo-sfx.js?v=20261205t';
import { adminExamAction } from '../fx/exam-lockdown.js?v=20261205t';
import { ROL_NOV_2026, SECTORES, LETRAS } from '../data/rol-base.js?v=20261205t';
import { generarRol, ausencia, diasDelMes, cubrePiso } from '../rol.js?v=20261205t';
import { cfgDelPrograma } from '../data/programa-2026.js?v=20261205t';
import { mesActual, mesSiguiente, mesAnterior, mesNombre } from '../hojas.js?v=20261205t';

const KEY = 'anf:rol:v3';
const clone = (o) => JSON.parse(JSON.stringify(o));
// Configuración de partida de un mes: el programa operativo; fuera del ciclo, el rol vigente
const cfgBase = (mes) => cfgDelPrograma(mes) || { ...clone(ROL_NOV_2026), mes, fuente: 'vigente' };
const st = (() => {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
  return s || { cfgs: {}, mes: mesSiguiente(mesActual()), fijos: {}, ia: null, iaBusy: false };
})();
st.iaBusy = false;
st.cfgs ||= {};
// st.cfg siempre apunta a la configuración del mes que se está viendo
Object.defineProperty(st, 'cfg', {
  enumerable: false,
  get() { return (st.cfgs[st.mes] ||= cfgBase(st.mes)); },
  set(v) { st.cfgs[st.mes] = v; },
});
const ORDEN = { R1: 1, R2: 2, R3: 3, R4: 4 };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...st, iaBusy: false })); } catch {} };
const fijosMes = () => Object.fromEntries(Object.entries(st.fijos || {}).filter(([k]) => k.startsWith(st.mes)));

const GRADOS = ['R1', 'R2', 'R3', 'R4'];
const opt = (v, cur, label = v) => `<option value="${esc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${esc(label)}</option>`;

function pisoHTML() {
  const rows = st.cfg.piso.map((p, i) => [p, i]).sort((a, b) => (ORDEN[a[0].grado] || 9) - (ORDEN[b[0].grado] || 9)).map(([p, i]) => `
    <tr data-rl-row="${i}" class="${cubrePiso(p) ? 'is-piso' : 'is-fuera'}">
      <td><input class="nx-input" data-rl-f="nombre" value="${esc(p.nombre)}" aria-label="Nombre"></td>
      <td><select class="nx-input" data-rl-f="grado">${GRADOS.map((g) => opt(g, p.grado)).join('')}</select></td>
      <td><select class="nx-input" data-rl-f="guardia">${opt('', p.guardia, '—')}${LETRAS.map((l) => opt(l, p.guardia)).join('')}</select></td>
      <td><select class="nx-input" data-rl-f="vac">${opt('', p.vac, 'Sin')}${opt('1', p.vac, '1.ª quincena')}${opt('2', p.vac, '2.ª quincena')}</select></td>
      <td><input class="nx-input" data-rl-f="lugar" value="${esc(p.lugar || '')}" aria-label="Dónde está" list="rl-lugares"></td>
      <td><select class="nx-input" data-rl-f="sector">${opt('', p.sector, '—')}${SECTORES.map((s) => opt(s.id, p.sector, `${s.id} · ${s.camas}`)).join('')}</select></td>
      <td><button type="button" class="rl-x" data-rl-del="${i}" aria-label="Quitar a ${esc(p.nombre)}">×</button></td>
    </tr>`).join('');
  return `
  <details class="rl-box" ${st.cfg.piso.length ? '' : 'open'}>
    <summary><b>Quién está dónde este mes</b><small>${st.cfg.piso.filter(cubrePiso).length} pueden cubrir piso de ${st.cfg.piso.length} · ${st.cfg.fuente === 'programa' ? 'según el programa operativo' : 'mes fuera del programa: parte del rol vigente'} · toque para editar</small></summary>
    <div class="rl-scroll"><table class="rl-piso">
      <thead><tr><th>Nombre</th><th>Grado</th><th>Guardia</th><th>Vacaciones</th><th>Dónde está</th><th>Sector</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <datalist id="rl-lugares"><option value="Piso"></option><option value="Urgencias"></option><option value="Electiva"></option><option value="CG HGR 72"></option><option value="Onco"></option></datalist>
    <div class="rl-row-btns">
      <button type="button" class="nx-btn" data-rl-add>Agregar residente</button>
      <button type="button" class="hj-link" data-rl-reset>${st.cfg.fuente === 'programa' ? 'Volver al programa operativo' : 'Volver al rol vigente'}</button>
    </div>
    <p class="rl-hint">«Dónde está»: <b>Piso</b> cubre sectores (el R1 con su sector; el R2 de comodín). Los R1 de <b>Urgencias</b> o <b>Electiva</b> suplen cuando falta el de piso. Cualquier otro lugar (Onco, una rotación externa) queda fuera de las camas. Los R3 en <b>CG HGR 72</b> entran a la guardia nocturna, salvo en Oncología.</p>
  </details>`;
}

function semanasHTML(r) {
  const fueraTxt = (d) => d.fuera.map((x) => `${x.nombre} (${x.por})`).join(', ');
  return r.semanas.map((w) => `
    <div class="rl-week">
      <table class="rl-grid">
        <thead><tr><th>Sector</th>${w.map((d) => `<th><b>${d.dowTxt} ${d.dia}</b><small>Guardia ${d.letra} · posguardia ${d.post}</small></th>`).join('')}</tr></thead>
        <tbody>${SECTORES.map((s) => `<tr><th><b>${s.id}</b><small>${s.camas}${s.nota ? ` (${s.nota})` : ''}</small></th>${w.map((d) => {
          const c = d.celdas[s.id];
          return `<td class="is-${c.tipo}${c.fijo ? ' is-fijo' : ''}" title="${esc(c.motivo || 'Titular del sector')}">${c.nombre ? esc(c.nombre) : 'Sin cubrir'}${c.tipo === 'cubre' ? `<small>${esc(c.motivo)}</small>` : ''}</td>`;
        }).join('')}</tr>`).join('')}
        <tr class="rl-out"><th>Faltan</th>${w.map((d) => `<td>${esc(fueraTxt(d)) || '—'}</td>`).join('')}</tr>
        </tbody>
      </table>
    </div>`).join('');
}

function nochesHTML(r) {
  return `<div class="rl-nights">${r.noches.map((n) => `<span class="${n.dow === 0 || n.dow === 6 ? 'is-we' : ''}${n.r3 ? '' : ' is-empty'}" ${n.r3 ? '' : 'title="Ningún R3 de esta letra está en Cirugía General este día"'}><small>${n.dowTxt} ${n.dia}</small><b>${n.letra}</b><em>${esc(n.r3 || 'Sin R3')}</em></span>`).join('')}</div>`;
}

function iaHTML() {
  if (st.iaBusy) return '<div class="rl-ia is-busy">La IA está revisando el rol…</div>';
  const ia = st.ia && st.ia.mes === st.mes ? st.ia : null;
  if (!ia) return '';
  if (ia.error) return `<div class="rl-ia is-err">${esc(ia.error)}</div>`;
  return `<div class="rl-ia">
    <h4>Revisión de la IA</h4>
    ${ia.notas?.length ? `<ul class="rl-notas">${ia.notas.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    ${ia.cambios?.length ? `<ul class="rl-cambios">${ia.cambios.map((c, i) => `<li class="${c.ok ? '' : 'is-bad'}">
        <span><b>${esc(c.fecha.slice(8))} · sector ${c.sector}</b>: ${esc(c.residente)}<small>${esc(c.motivo)}${c.ok ? '' : ` · no se puede: ${esc(c.why)}`}</small></span>
        ${c.ok ? (c.aplicado ? '<em>Aplicado</em>' : `<button type="button" class="nx-btn" data-rl-apply="${i}">Aplicar</button>`) : ''}
      </li>`).join('')}</ul>` : '<p class="rl-hint">No sugirió cambios: el rol cumple las reglas.</p>'}
  </div>`;
}

export function rolTabHTML() {
  const r = generarRol(st.cfg, st.mes, fijosMes());
  const cargas = Object.entries(r.carga).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return `
  <section class="rl-view">
    <div class="rl-bar">
      <div class="hj-month" role="group" aria-label="Mes del rol">
        <button type="button" data-rl-mes="${mesAnterior(st.mes)}" aria-label="Mes anterior">‹</button>
        <b>${esc(mesNombre(st.mes))}</b>
        <button type="button" data-rl-mes="${mesSiguiente(st.mes)}" aria-label="Mes siguiente">›</button>
      </div>
      <div class="rl-sum">
        <span class="${r.descubiertos.length ? 'is-bad' : 'is-ok'}"><b>${r.descubiertos.length}</b> ${r.descubiertos.length === 1 ? 'hueco' : 'huecos'} sin cubrir</span>
        ${cargas.map(([n, c]) => `<span><b>${c}</b> ${esc(n)} suple</span>`).join('')}
      </div>
      <button type="button" class="nx-btn rl-ia-btn" data-rl-ia ${st.iaBusy ? 'disabled' : ''}>Revisar con IA</button>
    </div>
    ${iaHTML()}
    ${pisoHTML()}
    <h3 class="rl-h">Cobertura de sectores, días hábiles</h3>
    <p class="rl-hint">En gris, el titular. En color, quien suple y por qué. En rojo, lo que nadie puede cubrir ese día.</p>
    ${semanasHTML(r)}
    <h3 class="rl-h">Guardia nocturna de R3</h3>
    ${nochesHTML(r)}
    ${st.cfg.notas?.length ? `<ul class="rl-notes">${st.cfg.notas.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
  </section>`;
}

// Revisa que un cambio de la IA respete las reglas antes de ofrecerlo
function validar(c) {
  const p = st.cfg.piso.find((x) => x.nombre === c.residente && cubrePiso(x));
  if (!p) return 'no puede cubrir piso este mes';
  const d = diasDelMes(st.mes).find((x) => x.fecha === c.fecha);
  if (!d || d.dow === 0 || d.dow === 6) return 'no es día hábil del mes';
  if (!SECTORES.some((s) => s.id === c.sector)) return 'sector inexistente';
  const a = ausencia(p, d);
  if (a) return `ese día está de ${a}`;
  return '';
}

export function bindRolTab(root, go) {
  root.addEventListener('click', async (e) => {
    if (!root.querySelector('.rl-view')) return;
    const m = e.target.closest('[data-rl-mes]');
    if (m) { boSfx('tab'); st.mes = m.dataset.rlMes; save(); go(); return; }
    if (e.target.closest('[data-rl-add]')) { st.cfg.piso.push({ nombre: '', grado: 'R1', guardia: '', vac: null, lugar: 'Piso', sector: null }); save(); go(); return; }
    const del = e.target.closest('[data-rl-del]');
    if (del) { st.cfg.piso.splice(Number(del.dataset.rlDel), 1); save(); go(); return; }
    if (e.target.closest('[data-rl-reset]')) {
      if (!window.confirm(`¿Volver a la propuesta original de ${mesNombre(st.mes)}? Se pierden los cambios de este mes.`)) return;
      st.cfg = cfgBase(st.mes);
      for (const k of Object.keys(st.fijos || {})) if (k.startsWith(st.mes)) delete st.fijos[k];
      st.ia = null; save(); go(); return;
    }
    const ap = e.target.closest('[data-rl-apply]');
    if (ap && st.ia?.cambios) {
      const c = st.ia.cambios[Number(ap.dataset.rlApply)];
      if (c?.ok) { st.fijos[`${c.fecha}|${c.sector}`] = c.residente; c.aplicado = true; boSfx('pick'); save(); go(); }
      return;
    }
    if (e.target.closest('[data-rl-ia]')) {
      const r = generarRol(st.cfg, st.mes, fijosMes());
      st.iaBusy = true; go();
      try {
        const res = await adminExamAction('rol_ia', {
          mes: st.mes,
          piso: st.cfg.piso.filter(cubrePiso).map(({ nombre, grado, guardia, vac, lugar, sector }) => ({ nombre, grado, guardia, vac, lugar, sector })),
          propuesta: r.semanas.flat().map((d) => ({ fecha: d.fecha, guardia: d.letra, posguardia: d.post, sectores: Object.fromEntries(Object.entries(d.celdas).map(([k, c]) => [k, c.nombre || null])) })),
          descubiertos: r.descubiertos,
          carga: r.carga,
          nochesSinR3: r.noches.filter((n) => !n.r3).map((n) => n.fecha),
        });
        if (!res?.ok) throw new Error(res?.error || 'error');
        st.ia = { mes: st.mes, notas: res.notas || [], cambios: (res.cambios || []).map((c) => { const why = validar(c); return { ...c, ok: !why, why }; }) };
        boSfx('unlock');
      } catch (err) {
        const msg = String(err?.message || '');
        st.ia = { mes: st.mes, error: msg.includes('ia_sin_configurar') ? 'La IA no está configurada en el servidor.' : msg.includes('demo') ? 'En modo de ejemplo la IA no se consulta.' : 'No se pudo consultar a la IA. Intente de nuevo.' };
      }
      st.iaBusy = false; save(); go();
    }
  });

  root.addEventListener('change', (e) => {
    const t = e.target.closest('[data-rl-f]');
    if (!t || !root.querySelector('.rl-view')) return;
    const i = Number(t.closest('[data-rl-row]')?.dataset.rlRow);
    const p = st.cfg.piso[i];
    if (!p) return;
    const f = t.dataset.rlF;
    let v = t.value.trim();
    if (f === 'sector') v = v ? Number(v) : null;
    if ((f === 'vac' || f === 'guardia') && !v) v = null;
    p[f] = v;
    save();
    go();
    // Que la tabla siga abierta tras recalcular
    requestAnimationFrame(() => root.querySelector('.rl-box')?.setAttribute('open', ''));
  });
}

