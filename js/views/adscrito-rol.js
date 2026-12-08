/* ==========================================================================
   Anfiteatro · Pestaña «Rol del mes» del expediente (solo la Dra.)
   Cada mes parte del programa operativo 2026-2027 (rotaciones, vacaciones y
   letras); la Dra. ajusta quién está en piso, su letra, sus vacaciones y su
   sector (se guarda por mes), y el generador arma el rol del mes que elija:
   cobertura de sectores día por día (posguardias y vacaciones) y noches de R3.
   «Revisar con IA» manda la propuesta al servidor y regresa cambios sugeridos
   con su motivo; ella decide cuáles acepta.
   ========================================================================== */
import { esc } from '../ui.js?v=20261208c';
import { boSfx } from '../fx/bo-sfx.js?v=20261208c';
import { adminExamAction } from '../fx/exam-lockdown.js?v=20261208c';
import { ROL_NOV_2026, SECTORES, LETRAS } from '../data/rol-base.js?v=20261208c';
import { generarRol, ausencia, diasDelMes, cubrePiso } from '../rol.js?v=20261208c';
import { cfgDelPrograma } from '../data/programa-2026.js?v=20261208c';
import { pillRows } from '../fx/hyper.js?v=20261208c';
import { mesActual, mesSiguiente, mesAnterior, mesNombre } from '../hojas.js?v=20261208c';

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

const DOW_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fechaLarga = (d) => `${DOW_LARGO[d.dow]} ${d.dia} de ${MES_LARGO[Number(d.fecha.slice(5, 7)) - 1]}`;
// «Nadie» en rojo solo donde sí hace falta alguien (R1, R2 y R3 de guardia)
const lista = (xs, falta = false) => (xs.length ? xs.map(esc).join(', ') : `<span class="${falta ? 'rl-none' : 'rl-mute'}">Nadie</span>`);

// Mes completo, de lunes a domingo: cada día dice su letra de guardia y si tiene pendientes
function calendarioHTML(r, sel) {
  const lead = (r.calendario[0].dow + 6) % 7; // lunes = 0
  const cells = [
    ...Array.from({ length: lead }, () => '<span class="rl-day is-blank" aria-hidden="true"></span>'),
    ...r.calendario.map((d) => {
      const who = [...d.guardia.R1, ...d.guardia.R2, ...d.guardia.R3].join(' · ');
      const warn = d.avisos.length;
      return `<button type="button" class="rl-day is-${d.letra}${d.finde ? ' is-we' : ''}${warn ? ' has-warn' : ''}${d.fecha === sel ? ' is-sel' : ''}" data-rl-dia="${d.fecha}"
        aria-pressed="${d.fecha === sel}" aria-label="${esc(fechaLarga(d))}, guardia ${d.letra}${warn ? `, ${warn} pendiente${warn > 1 ? 's' : ''}` : ''}">
        <span class="rl-dn">${d.dia}</span><span class="rl-lt">${d.letra}</span>
        <span class="rl-who">${esc(who)}</span>
        ${warn ? `<span class="rl-flag" aria-hidden="true">${warn}</span>` : ''}
      </button>`;
    }),
  ];
  return `
  <div class="rl-legend" aria-hidden="true">
    ${LETRAS.map((l) => `<span class="rl-key is-${l}"><b>${l}</b>Guardia ${l}</span>`).join('')}
    <span class="rl-key is-warn"><b>!</b>Algo por resolver</span>
  </div>
  <div class="rl-cal" role="group" aria-label="Calendario de guardias de ${esc(mesNombre(r.mes))}">
    ${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((x, i) => `<span class="rl-dow${i > 4 ? ' is-we' : ''}">${x}</span>`).join('')}
    ${cells.join('')}
  </div>`;
}

// Lo que pasa el día elegido, en lenguaje de pase de visita
function detalleHTML(d) {
  const piso = d.piso
    ? `<ol class="rl-sectors">${SECTORES.map((s) => {
        const c = d.piso.celdas[s.id];
        const quien = c.tipo === 'descubierto' ? '<b class="rl-bad">Sin cubrir</b>' : `<b>${esc(c.nombre)}</b>`;
        const nota = c.tipo === 'base' ? (c.fijo ? 'cambio de la Dra.' : 'titular') : esc(c.motivo || '');
        return `<li class="is-${c.tipo}"><span class="rl-sec">Sector ${s.id}<small>Camas ${s.camas}</small></span><span>${quien}<small>${c.tipo === 'cubre' ? `Cubre por ${nota}` : nota}</small></span></li>`;
      }).join('')}</ol>`
    : `<p class="rl-hint">Fin de semana: el piso lo lleva la guardia ${d.letra}.</p>`;
  return `
  <article class="rl-detail" aria-live="polite">
    <header>
      <span class="rl-lt is-${d.letra}">${d.letra}</span>
      <div><h3>${esc(fechaLarga(d))}</h3><small>Guardia ${d.letra}. Sale de posguardia la ${d.post}.</small></div>
    </header>
    ${d.avisos.length ? `<ul class="rl-avisos">${d.avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p class="rl-ok">Todo cubierto este día.</p>'}
    <div class="rl-cols">
      <section>
        <h4>De guardia</h4>
        <dl class="rl-team">
          <div><dt>R1</dt><dd>${lista(d.guardia.R1, true)}</dd></div>
          <div><dt>R2</dt><dd>${lista(d.guardia.R2, true)}</dd></div>
          <div><dt>R3 (noche)</dt><dd>${lista(d.guardia.R3, true)}</dd></div>
          <div><dt>R4</dt><dd>${lista(d.guardia.R4)}</dd></div>
        </dl>
        <h4>No están</h4>
        <dl class="rl-team">
          <div><dt>Posguardia</dt><dd>${lista(d.posguardia)}</dd></div>
          <div><dt>Vacaciones</dt><dd>${lista(d.vacaciones)}</dd></div>
        </dl>
      </section>
      <section>
        <h4>Piso por sector</h4>
        ${piso}
      </section>
    </div>
  </article>`;
}

// Cuántas guardias le tocan a cada quien en el mes (con las de sábado y domingo)
function guardiasHTML(r) {
  const filas = Object.entries(r.guardias).sort((a, b) => a[1].grado.localeCompare(b[1].grado) || a[1].letra.localeCompare(b[1].letra));
  if (!filas.length) return '';
  const tope = Math.max(...filas.map(([, g]) => g.total), 1);
  const G = { R1: 'var(--g-r1, #3d5f86)', R2: 'var(--g-r2, #3f7a5c)', R3: 'var(--g-r3, #a8741a)', R4: 'var(--g-r4, #8e2440)' };
  return `
  <section class="rl-guards hy-plate">
    <h3 class="rl-h">Guardias del mes por residente</h3>
    ${pillRows(filas.map(([n, g]) => ({ label: `${n} · ${g.letra}`, n: g.total, hot: g.finde, total: tope, color: G[g.grado] })), { legend: 'Cada cápsula es una guardia; las brillantes caen en sábado o domingo.' })}
  </section>
  <details class="rl-box">
    <summary><b>Tabla de guardias</b><small>Con las de fin de semana y cuántas veces suple en piso</small></summary>
    <div class="rl-scroll"><table class="rl-tally">
      <thead><tr><th>Residente</th><th>Grado</th><th>Letra</th><th>Guardias</th><th>En fin de semana</th><th>Suple en piso</th></tr></thead>
      <tbody>${filas.map(([n, g]) => `<tr><td>${esc(n)}</td><td>${g.grado}</td><td><span class="rl-lt is-${g.letra}">${g.letra}</span></td><td><b>${g.total}</b></td><td>${g.finde}</td><td>${r.carga[n] || '—'}</td></tr>`).join('')}</tbody>
    </table></div>
  </details>`;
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
  const conAviso = r.calendario.filter((d) => d.avisos.length);
  const sel = r.calendario.find((d) => d.fecha === st.dia) || conAviso[0] || r.calendario[0];
  const sinR3 = r.calendario.filter((d) => !d.guardia.R3.length).length;
  return `
  <section class="rl-view">
    <div class="rl-bar">
      <div class="hj-month" role="group" aria-label="Mes del rol">
        <button type="button" data-rl-mes="${mesAnterior(st.mes)}" aria-label="Mes anterior">‹</button>
        <b>${esc(mesNombre(st.mes))}</b>
        <button type="button" data-rl-mes="${mesSiguiente(st.mes)}" aria-label="Mes siguiente">›</button>
      </div>
      <div class="rl-sum">
        <span class="${conAviso.length ? 'is-bad' : 'is-ok'}"><b>${conAviso.length}</b> ${conAviso.length === 1 ? 'día' : 'días'} con algo por resolver</span>
        <span class="${r.descubiertos.length ? 'is-bad' : ''}"><b>${r.descubiertos.length}</b> huecos de piso</span>
        <span class="${sinR3 ? 'is-bad' : ''}"><b>${sinR3}</b> ${sinR3 === 1 ? 'noche' : 'noches'} sin R3</span>
      </div>
      <button type="button" class="nx-btn rl-ia-btn" data-rl-ia ${st.iaBusy ? 'disabled' : ''}>Revisar con IA</button>
    </div>
    ${iaHTML()}
    ${calendarioHTML(r, sel.fecha)}
    ${detalleHTML(sel)}
    ${guardiasHTML(r)}
    ${pisoHTML()}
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
    const dia = e.target.closest('[data-rl-dia]');
    if (dia) {
      boSfx('pick'); st.dia = dia.dataset.rlDia; save(); go();
      // En el celular el detalle queda abajo: se lleva la vista hasta él
      if (window.matchMedia('(max-width: 760px)').matches) requestAnimationFrame(() => root.querySelector('.rl-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      return;
    }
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
          guardias: r.calendario.map((d) => ({ fecha: d.fecha, letra: d.letra, ...d.guardia, avisos: d.avisos })),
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


/* ---------------- Para el asistente: leer y cambiar el rol ---------------- */
const cfgDe = (mes) => (st.cfgs[mes] ||= cfgBase(mes));

/** Resumen del rol de un mes, en el formato que lee la IA del asistente. */
export function rolContexto(mes = st.mes) {
  const cfg = cfgDe(mes);
  const r = generarRol(cfg, mes, Object.fromEntries(Object.entries(st.fijos || {}).filter(([k]) => k.startsWith(mes))));
  return {
    mes,
    fuente: cfg.fuente === 'programa' ? 'programa operativo 2026-2027' : 'rol vigente',
    residentes: cfg.piso.map(({ nombre, grado, guardia, vac, lugar, sector }) => ({ nombre, grado, guardia, vacaciones: vac ? `${vac}.ª quincena` : null, lugar, sector })),
    dias: r.calendario.map((d) => ({
      fecha: d.fecha, dia: d.dowTxt, guardia: d.letra, posguardia: d.post, equipo: d.guardia,
      noEstan: { posguardia: d.posguardia, vacaciones: d.vacaciones },
      piso: d.piso ? Object.fromEntries(Object.entries(d.piso.celdas).map(([k, c]) => [`sector ${k}`, c.nombre ? `${c.nombre}${c.tipo === 'cubre' ? ` (cubre: ${c.motivo})` : ''}` : 'SIN CUBRIR'])) : 'fin de semana: piso con la guardia',
      avisos: d.avisos,
    })),
    guardiasPorResidente: r.guardias,
  };
}

const ROL_CAMPO = { rol_lugar: 'lugar', rol_guardia: 'guardia', rol_vacaciones: 'vac', rol_sector: 'sector' };

/** Aplica una acción que propuso el asistente. Devuelve { ok, msg }. */
export function rolAplicar(a) {
  if (!a) return { ok: false, msg: 'Acción vacía' };
  if (a.tipo === 'rol_cubre') {
    const mes = String(a.fecha || '').slice(0, 7);
    const sec = Number(a.sector);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.fecha)) || !SECTORES.some((s) => s.id === sec)) return { ok: false, msg: 'Fecha o sector inválido' };
    const p = cfgDe(mes).piso.find((x) => x.nombre === a.residente);
    if (!p || !cubrePiso(p)) return { ok: false, msg: `${a.residente || 'Ese residente'} no puede cubrir piso ese mes` };
    const d = diasDelMes(mes).find((x) => x.fecha === a.fecha);
    const aus = d && ausencia(p, d);
    if (aus) return { ok: false, msg: `${p.nombre} está de ${aus} ese día` };
    st.fijos[`${a.fecha}|${sec}`] = p.nombre;
    st.mes = mes; // que el rol abra en el mes que se cambió
    save();
    return { ok: true, msg: `${p.nombre} cubre el sector ${sec} el ${a.fecha.slice(8)}` };
  }
  const campo = ROL_CAMPO[a.tipo];
  if (!campo) return { ok: false, msg: 'Ese cambio no lo sé hacer' };
  const mes = /^\d{4}-\d{2}$/.test(String(a.mes)) ? a.mes : st.mes;
  const p = cfgDe(mes).piso.find((x) => x.nombre === a.residente);
  if (!p) return { ok: false, msg: `No encontré a ${a.residente || 'ese residente'} en ${mesNombre(mes)}` };
  let v = a.valor;
  if (campo === 'guardia') { v = String(v || '').toUpperCase(); if (!LETRAS.includes(v)) return { ok: false, msg: 'Letra inválida' }; }
  if (campo === 'vac') v = v === '1' || v === 1 ? '1' : v === '2' || v === 2 ? '2' : null;
  if (campo === 'sector') { v = v == null || v === '' ? null : Number(v); if (v != null && !SECTORES.some((s) => s.id === v)) return { ok: false, msg: 'Sector inválido' }; }
  if (campo === 'lugar') { v = String(v || '').trim(); if (!v) return { ok: false, msg: 'Lugar vacío' }; }
  p[campo] = v;
  if (campo === 'lugar' && p.grado === 'R1' && !/^piso$/i.test(v)) p.sector = null;
  st.mes = mes;
  save();
  const que = { lugar: `ahora en ${v}`, guardia: `guardia ${v}`, vac: v ? `vacaciones ${v}.ª quincena` : 'sin vacaciones', sector: v ? `sector ${v}` : 'sin sector' }[campo];
  return { ok: true, msg: `${p.nombre}: ${que} (${mesNombre(mes)})` };
}

export const rolMesActual = () => st.mes;
