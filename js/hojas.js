/* ==========================================================================
   Anfiteatro · Hojas de evaluación mensuales
   El residente lleva sus hojas a su evaluador, las sube aquí ya firmadas
   (calificación + foto) y la Dra. Hernández las valida o se las regresa.
   Con las validadas se arma el concentrado mensual oficial:
     Atención Médica = Fundamentos 40% (examen, exposición)
                     + Transición a la práctica 40% (atención médica, destreza Qx, taller)
                     + Valores y ética 20%
     Educación       = examen 50% + residente como profesor 50%
     Investigación   = examen, sesión bibliográfica y protocolo (33.3% cada uno)
   Todo en escala 0–10. Lo que falta no cuenta (los pesos se reparten entre lo que sí hay).
   ========================================================================== */
import { adminExamAction } from './fx/exam-lockdown.js?v=20261205n';

const ENDPOINT = '/api/examen';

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
export const ESTADO_TXT = { pendiente: 'Por validar', validada: 'Validada', devuelta: 'Regresada' };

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

// doc = { hojas: { tipo: {cal, max, estado} }, ex: { am, edu, inv } }; solo cuentan las validadas
export function concentrado(doc, { soloValidadas = true } = {}) {
  const hj = doc?.hojas || {};
  const ex = doc?.ex || {};
  const v = (id) => { const h = hj[id]; if (!h || (soloValidadas && h.estado !== 'validada')) return null; return a10({ ...h, tipo: id }); };
  const fund = avg([ex.am ?? null, v('expo_am')]);
  const trans = avg([v('atencion'), v('destreza'), v('taller')]);
  const val = v('valores');
  const am = weighted([[fund, 40], [trans, 40], [val, 20]]);
  const edu = weighted([[ex.edu ?? null, 50], [v('rp'), 50]]);
  const inv = avg([ex.inv ?? null, v('biblio'), v('protocolo')]);
  const final = avg([am, edu, inv]);
  return { fund, trans, val, am, edu, inv, final };
}

// Resumen de entrega: cuántas subió, cuántas validadas, regresadas y faltantes
export function avance(doc) {
  const hj = doc?.hojas || {};
  const n = (e) => HOJAS.filter((h) => hj[h.id]?.estado === e).length;
  const subidas = HOJAS.filter((h) => hj[h.id]).length;
  return { subidas, pendientes: n('pendiente'), validadas: n('validada'), devueltas: n('devuelta'), faltan: HOJAS.length - subidas, total: HOJAS.length };
}

/* ---------------- Servidor ---------------- */
async function post(body) {
  const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  let j = null;
  try { j = await r.json(); } catch {}
  if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`);
  return j;
}
// Residente
export const misHojas = (id, mes) => post({ action: 'hojas_mias', id, mes });
export const subirHoja = (id, mes, tipo, { cal, evaluador, nota, foto }) => post({ action: 'hojas_subir', id, mes, tipo, cal, evaluador, nota, foto });
export const quitarHoja = (id, mes, tipo) => post({ action: 'hojas_quitar', id, mes, tipo });
export const fotoMia = (id, mes, tipo) => post({ action: 'hojas_foto', id, mes, tipo });
// Dra.
export const hojasDelMes = (mes) => adminExamAction('hojas_mes', { mes });
export const revisarHoja = (rid, mes, tipo, estado, nota = '') => adminExamAction('hojas_revisar', { rid, mes, tipo, estado, nota });
export const capturarExamen = (rid, mes, sem, cal) => adminExamAction('hojas_examen', { rid, mes, sem, cal });
export const verFoto = (rid, mes, tipo) => adminExamAction('hojas_foto_ver', { rid, mes, tipo });

export const ERR_TXT = {
  bad_cal: 'La calificación no corresponde a la escala de esa hoja.',
  falta_evaluador: 'Escribe quién te evaluó.',
  falta_foto: 'Toma o elige la foto de la hoja firmada.',
  too_large: 'La foto pesa demasiado. Intenta de nuevo.',
  ya_validada: 'Esa hoja ya la validó la Dra. y no se puede cambiar.',
  no_secret: 'El servidor no pudo guardar. Avisa a la Dra.',
};
export const errTxt = (e) => ERR_TXT[String(e?.message || '')] || 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.';

/* ---------------- Foto: se reduce en el teléfono antes de subir ----------------
   Lado largo 1400 px y JPEG; si aún pesa, se baja calidad y tamaño hasta caber. */
export async function prepararFoto(file, maxChars = 480000) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let side = 1400;
    let q = 0.72;
    for (let i = 0; i < 7; i++) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q);
      if (d.length <= maxChars) return d;
      q = Math.max(0.45, q - 0.08);
      side = Math.round(side * 0.85);
    }
    throw new Error('too_large');
  } finally {
    URL.revokeObjectURL(url);
  }
}
