/* Hojas de evaluación en el modo demostración: mismas respuestas que /api/examen,
   guardadas en este navegador (sessionStorage). Arranca con entregas de ejemplo
   del mes en curso: unas validadas, otras por revisar y alguna regresada. */
import { ALL_RESIDENTS } from '../perfil.js?v=20261205n';

const KEY = 'anf:demo:hojas:v1';
const MAX = { expo_am: 10, atencion: 100, destreza: 100, taller: 10, valores: 100, rp: 100, biblio: 45, protocolo: 100 };
const EVALUADORES = ['Dr. Salinas', 'Dra. Ortega', 'Dr. Méndez', 'Dra. Ruiz', 'Dr. Cárdenas', 'Dra. Vega'];

const mesHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const rnd = (seed) => { let x = seed % 2147483647; return () => (x = (x * 48271) % 2147483647) / 2147483647; };

// Foto de ejemplo: una hoja impresa con su calificación y una firma
export function demoSheet(nombre, cal, max, who) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="850" height="1100" viewBox="0 0 850 1100">
  <rect width="850" height="1100" fill="#fbfaf6"/>
  <text x="60" y="90" font-family="Arial" font-size="22" fill="#333">INSTITUTO MEXICANO DEL SEGURO SOCIAL · HGR 72</text>
  <text x="60" y="140" font-family="Arial" font-weight="bold" font-size="30" fill="#111">${nombre}</text>
  ${Array.from({ length: 14 }, (_, i) => `<rect x="60" y="${190 + i * 50}" width="730" height="40" fill="none" stroke="#bbb"/><text x="72" y="${216 + i * 50}" font-family="Arial" font-size="16" fill="#666">Criterio ${i + 1}</text><text x="740" y="${216 + i * 50}" font-family="Arial" font-size="18" fill="#1f3a8f">✓</text>`).join('')}
  <text x="60" y="935" font-family="Arial" font-size="22" fill="#333">Calificación:</text>
  <text x="220" y="940" font-family="Comic Sans MS, cursive" font-size="46" fill="#1f3a8f">${cal} / ${max}</text>
  <text x="60" y="1010" font-family="Arial" font-size="18" fill="#333">Evaluó: ${who}</text>
  <path d="M480 1010 c30 -40 50 10 80 -20 s40 30 70 -10 s30 20 60 0" fill="none" stroke="#1f3a8f" stroke-width="3"/>
  <line x1="470" y1="1025" x2="790" y2="1025" stroke="#999"/>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function seed() {
  const mes = mesHoy();
  const db = { docs: {}, fotos: {} };
  const tipos = Object.keys(MAX);
  ALL_RESIDENTS.forEach((r, i) => {
    const R = rnd(i * 7919 + 17);
    const share = R();
    if (share < 0.12) return; // algunos aún no suben nada
    const doc = { hojas: {}, ex: {}, updatedAt: Date.now() };
    tipos.forEach((t) => {
      if (R() > 0.35 + share * 0.6) return;
      const max = MAX[t];
      const cal = max === 10 ? Math.round((7 + R() * 3) * 10) / 10 : Math.round(max * (0.7 + R() * 0.3));
      const who = EVALUADORES[Math.floor(R() * EVALUADORES.length)];
      const p = R();
      const estado = p < 0.55 ? 'validada' : p < 0.9 ? 'pendiente' : 'devuelta';
      const fid = `${mes}:${r.id}:${t}`;
      doc.hojas[t] = { cal, max, evaluador: who, nota: '', foto: fid, estado, at: Date.now() - Math.floor(R() * 9) * 86400000,
        ...(estado === 'devuelta' ? { notaDra: 'No se lee la firma del evaluador. Vuelve a tomar la foto.' } : {}),
        ...(estado === 'validada' ? { revisadoAt: Date.now() - 3600000 } : {}) };
      db.fotos[fid] = { t, cal, max, who };
    });
    if (R() < 0.5) doc.ex.am = Math.round((7 + R() * 3) * 10) / 10;
    db.docs[`${mes}:${r.id}`] = doc;
  });
  return db;
}

let db = null;
const NAMES = { expo_am: 'Rúbrica de exposiciones', atencion: 'APC2 · Actividades clínicas', destreza: 'APC2 · Actividades quirúrgicas', taller: 'Rúbrica de taller', valores: 'VEP4 · Valores y ética', rp: 'RP3 · Residente como profesor', biblio: 'Lectura crítica', protocolo: 'ICC5 · Protocolo' };
function getDb() {
  if (db) return db;
  try { db = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch {}
  if (!db) db = seed();
  return db;
}
const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
const doc = (mes, rid) => getDb().docs[`${mes}:${rid}`] || { hojas: {}, ex: {}, updatedAt: 0 };
const pub = (d) => ({ hojas: Object.fromEntries(Object.entries(d.hojas || {}).map(([k, v]) => [k, { ...v, foto: Boolean(v.foto) }])), ex: d.ex || {}, updatedAt: d.updatedAt || 0 });
const fotoOf = (id) => {
  const f = getDb().fotos[id];
  if (!f) return null;
  return typeof f === 'string' ? f : demoSheet(NAMES[f.t] || f.t, f.cal, f.max, f.who);
};

// Devuelve [respuesta, status]
export function demoHojas(action, b) {
  const mes = String(b.mes || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return [{ ok: false, error: 'bad_mes' }, 400];
  const D = getDb();
  if (action === 'hojas_mes') {
    const byRid = {};
    ALL_RESIDENTS.forEach((r) => { const d = D.docs[`${mes}:${r.id}`]; if (d) byRid[r.id] = pub(d); });
    return [{ ok: true, mes, byRid }, 200];
  }
  const rid = String(b.rid || b.id || '');
  if (!ALL_RESIDENTS.some((r) => r.id === rid)) return [{ ok: false, error: 'bad_id' }, 400];
  const k = `${mes}:${rid}`;
  const d = D.docs[k] || (D.docs[k] = { hojas: {}, ex: {}, updatedAt: 0 });
  const tipo = String(b.tipo || '');
  const out = () => { d.updatedAt = Date.now(); persist(); return [{ ok: true, ...pub(d) }, 200]; };

  if (action === 'hojas_mias') return [{ ok: true, ...pub(d) }, 200];
  if (action === 'hojas_examen') {
    const sem = String(b.sem || '');
    if (!['am', 'edu', 'inv'].includes(sem)) return [{ ok: false, error: 'bad_sem' }, 400];
    const raw = b.cal;
    if (raw === '' || raw == null) delete d.ex[sem];
    else { let v = Number(raw); if (!Number.isFinite(v) || v < 0 || v > 100) return [{ ok: false, error: 'bad_cal' }, 400]; if (v > 10) v /= 10; d.ex[sem] = Math.round(v * 100) / 100; }
    return out();
  }
  if (!MAX[tipo]) return [{ ok: false, error: 'bad_tipo' }, 400];
  const h = d.hojas[tipo];
  if (action === 'hojas_foto' || action === 'hojas_foto_ver') {
    const f = h?.foto && fotoOf(h.foto);
    return f ? [{ ok: true, foto: f }, 200] : [{ ok: false, error: 'not_found' }, 404];
  }
  if (action === 'hojas_revisar') {
    if (!h) return [{ ok: false, error: 'not_found' }, 404];
    const estado = String(b.estado || '');
    if (!['pendiente', 'validada', 'devuelta'].includes(estado)) return [{ ok: false, error: 'bad_estado' }, 400];
    h.estado = estado; h.notaDra = String(b.nota || '').slice(0, 300); h.revisadoAt = Date.now();
    return out();
  }
  if (action === 'hojas_quitar') {
    if (h?.estado === 'validada') return [{ ok: false, error: 'ya_validada' }, 409];
    delete d.hojas[tipo];
    return out();
  }
  if (action === 'hojas_subir') {
    if (h?.estado === 'validada') return [{ ok: false, error: 'ya_validada' }, 409];
    const cal = Number(b.cal);
    if (!Number.isFinite(cal) || cal < 0 || cal > MAX[tipo]) return [{ ok: false, error: 'bad_cal' }, 400];
    const evaluador = String(b.evaluador || '').trim().slice(0, 80);
    if (!evaluador) return [{ ok: false, error: 'falta_evaluador' }, 400];
    let foto = h?.foto || null;
    if (b.foto) { foto = `${k}:${tipo}:${Date.now()}`; D.fotos[foto] = String(b.foto); }
    if (!foto) return [{ ok: false, error: 'falta_foto' }, 400];
    d.hojas[tipo] = { cal, max: MAX[tipo], evaluador, nota: String(b.nota || '').slice(0, 240), foto, estado: 'pendiente', at: Date.now() };
    return out();
  }
  return [{ ok: false, error: 'bad_action' }, 400];
}
