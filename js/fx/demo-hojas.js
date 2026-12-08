/* Hojas de evaluación en el modo demostración: mismas respuestas que /api/examen,
   guardadas en este navegador (sessionStorage). Arranca con capturas de ejemplo del
   mes en curso: unos residentes completos, otros a medias y algunos sin nada. */
import { ALL_RESIDENTS } from '../perfil.js?v=20261208c';

const KEY = 'anf:demo:hojas:v2';
const MAX = { expo_am: 10, atencion: 100, destreza: 100, taller: 10, valores: 100, rp: 100, biblio: 45, protocolo: 100 };
const EVALUADORES = ['Dr. Salinas', 'Dra. Ortega', 'Dr. Méndez', 'Dra. Ruiz', 'Dr. Cárdenas', 'Dra. Vega'];

const mesHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const rnd = (seed) => { let x = seed % 2147483647; return () => (x = (x * 48271) % 2147483647) / 2147483647; };

function seed() {
  const mes = mesHoy();
  const docs = {};
  ALL_RESIDENTS.forEach((r, i) => {
    const R = rnd(i * 7919 + 17);
    const share = R();
    if (share < 0.15) return;
    const doc = { hojas: {}, ex: {}, updatedAt: Date.now() };
    Object.keys(MAX).forEach((t) => {
      if (R() > 0.3 + share * 0.75) return;
      const max = MAX[t];
      const cal = max === 10 ? Math.round((7 + R() * 3) * 10) / 10 : Math.round(max * (0.7 + R() * 0.3));
      doc.hojas[t] = { cal, max, evaluador: EVALUADORES[Math.floor(R() * EVALUADORES.length)], at: Date.now() };
    });
    if (share > 0.5) ['am', 'edu', 'inv'].forEach((s) => { if (R() < 0.7) doc.ex[s] = Math.round((7 + R() * 3) * 10) / 10; });
    docs[`${mes}:${r.id}`] = doc;
  });
  return { docs };
}

let db = null;
function getDb() {
  if (db) return db;
  try { db = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch {}
  if (!db) db = seed();
  return db;
}
const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
const pub = (d) => ({ hojas: d.hojas || {}, ex: d.ex || {}, updatedAt: d.updatedAt || 0 });

// Devuelve [respuesta, status]
export function demoHojas(action, b) {
  const mes = String(b.mes || '');
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return [{ ok: false, error: 'bad_month' }, 400];
  const D = getDb();
  if (action === 'hojas_mes') {
    const byRid = {};
    ALL_RESIDENTS.forEach((r) => { const d = D.docs[`${mes}:${r.id}`]; if (d) byRid[r.id] = pub(d); });
    return [{ ok: true, mes, byRid }, 200];
  }
  const rid = String(b.rid || '');
  if (!ALL_RESIDENTS.some((r) => r.id === rid)) return [{ ok: false, error: 'bad_target' }, 400];
  const k = `${mes}:${rid}`;
  const d = D.docs[k] || (D.docs[k] = { hojas: {}, ex: {}, updatedAt: 0 });
  const raw = String(b.cal ?? '').replace(',', '.').trim();
  if (action === 'hojas_capturar') {
    const tipo = String(b.tipo || '');
    if (!MAX[tipo]) return [{ ok: false, error: 'bad_tipo' }, 400];
    if (raw === '') delete d.hojas[tipo];
    else {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > MAX[tipo]) return [{ ok: false, error: 'bad_cal' }, 400];
      d.hojas[tipo] = { cal: Math.round(n * 100) / 100, max: MAX[tipo], evaluador: String(b.evaluador || '').trim().slice(0, 80), at: Date.now() };
    }
  } else if (action === 'hojas_examen') {
    const sem = String(b.sem || '');
    if (!['am', 'edu', 'inv'].includes(sem)) return [{ ok: false, error: 'bad_sem' }, 400];
    if (raw === '') delete d.ex[sem];
    else {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > 100) return [{ ok: false, error: 'bad_cal' }, 400];
      d.ex[sem] = n > 10 ? Math.round(n) / 10 : Math.round(n * 10) / 10;
    }
  } else return [{ ok: false, error: 'bad_action' }, 400];
  d.updatedAt = Date.now();
  persist();
  return [{ ok: true, mes, rid, ...pub(d) }, 200];
}
