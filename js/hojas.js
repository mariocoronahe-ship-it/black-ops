/* ==========================================================================
   Anfiteatro · Hojas de evaluación mensuales
   El residente entrega sus hojas en papel, ya calificadas por su evaluador,
   y la Dra. Hernández las captura en su panel. Con ellas se arma el concentrado mensual oficial:
     Atención Médica = Fundamentos 40% (examen, exposición)
                     + Transición a la práctica 40% (atención médica, destreza Qx, taller)
                     + Valores y ética 20%
     Educación       = examen 50% + residente como profesor 50%
     Investigación   = examen, sesión bibliográfica y protocolo (33.3% cada uno)
   Todo en escala 0–10. Lo que falta no cuenta (los pesos se reparten entre lo que sí hay).
   ========================================================================== */
import { adminExamAction } from './fx/exam-lockdown.js?v=20261211hold';

export const SEMINARIOS = [
  { id: 'am', nombre: 'Atención Médica', corto: 'Atención Méd.' },
  { id: 'edu', nombre: 'Educación', corto: 'Educación' },
  { id: 'inv', nombre: 'Investigación', corto: 'Investigación' },
];

// Hojas que entrega el residente (con su escala tal como viene impresa)
export const HOJAS = [
  { id: 'expo_am', sem: 'am', bloque: 'Fundamentos científicos', nombre: 'Exposición', formato: 'Rúbrica de exposiciones', max: 10 },
  { id: 'atencion', sem: 'am', bloque: 'Transición a la práctica', nombre: 'Atención médica', formato: 'APC2 · actividades clínicas', max: 100 },
  { id: 'destreza', sem: 'am', bloque: 'Transición a la práctica', nombre: 'Destreza quirúrgica', formato: 'APC2 · actividades quirúrgicas', max: 100 },
  { id: 'taller', sem: 'am', bloque: 'Transición a la práctica', nombre: 'Taller', formato: 'Rúbrica de taller', max: 10 },
  { id: 'valores', sem: 'am', bloque: 'Valores y ética', nombre: 'Valores y ética', formato: 'VEP4', max: 100 },
  { id: 'rp', sem: 'edu', bloque: 'Residente como profesor', nombre: 'Exposición como profesor', formato: 'RP3 · rúbrica residente como profesor', max: 100 },
  { id: 'biblio', sem: 'inv', bloque: 'Sesión bibliográfica', nombre: 'Sesión bibliográfica', formato: 'Lectura crítica (máximo 45 puntos)', max: 45 },
  { id: 'protocolo', sem: 'inv', bloque: 'Protocolo', nombre: 'Protocolo', formato: 'ICC5 · avances del proyecto', max: 100 },
];
export const HOJA = Object.fromEntries(HOJAS.map((h) => [h.id, h]));

/* ---------------- Meses ---------------- */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const mesActual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const mesAnterior = (m = mesActual()) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const mesSiguiente = (m) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const mesNombre = (m) => { const [y, mo] = String(m).split('-').map(Number); return `${MESES[mo - 1] || ''} ${y}`; };
export const diasParaCierre = (m = mesActual()) => { const [y, mo] = m.split('-').map(Number); const fin = new Date(y, mo, 0, 23, 59); return Math.ceil((fin - Date.now()) / 86400000); };

/* ---------------- Cálculo del concentrado ---------------- */
export const a10 = (h) => (h && Number.isFinite(h.cal) ? (h.cal / (h.max || HOJA[h.tipo]?.max || 10)) * 10 : null);
const avg = (a) => { const v = a.filter((x) => x != null && Number.isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const weighted = (parts) => { const v = parts.filter(([x]) => x != null); const w = v.reduce((s, [, k]) => s + k, 0); return w ? v.reduce((s, [x, k]) => s + x * k, 0) / w : null; };

// doc = { hojas: { tipo: {cal, max, evaluador} }, ex: { am, edu, inv } }
export function concentrado(doc) {
  const hj = doc?.hojas || {};
  const ex = doc?.ex || {};
  const v = (id) => (hj[id] ? a10({ ...hj[id], tipo: id }) : null);
  const fund = avg([ex.am ?? null, v('expo_am')]);
  const trans = avg([v('atencion'), v('destreza'), v('taller')]);
  const val = v('valores');
  const am = weighted([[fund, 40], [trans, 40], [val, 20]]);
  const edu = weighted([[ex.edu ?? null, 50], [v('rp'), 50]]);
  const inv = avg([ex.inv ?? null, v('biblio'), v('protocolo')]);
  const final = avg([am, edu, inv]);
  return { fund, trans, val, am, edu, inv, final };
}

// Cuántas hojas del mes ya capturó la Dra.
export function avance(doc) {
  const hj = doc?.hojas || {};
  const capturadas = HOJAS.filter((h) => hj[h.id]).length;
  return { capturadas, faltan: HOJAS.length - capturadas, total: HOJAS.length };
}

/* ---------------- Servidor (solo la Dra.) ---------------- */
export const hojasDelMes = (mes) => adminExamAction('hojas_mes', { mes });
export const capturarHoja = (rid, mes, tipo, cal, evaluador = '') => adminExamAction('hojas_capturar', { rid, mes, tipo, cal, evaluador });
export const capturarExamen = (rid, mes, sem, cal) => adminExamAction('hojas_examen', { rid, mes, sem, cal });
