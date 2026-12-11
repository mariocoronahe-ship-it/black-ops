/* ==========================================================================
   Anfiteatro · Cargar la base de Google Forms de la Dra.
   Lee el archivo que se descarga de las respuestas del formulario (Google Sheets →
   Archivo → Descargar → Excel .xlsx o CSV), reconoce qué trae cada hoja y llena lo
   que corresponda:
     · Datos de residentes  → guardia, temas y exposición (se ven en la app) y el resto
                              de columnas (teléfono, correo, CURP…) en su expediente cifrado.
     · Calificaciones       → exámenes (Puntuación de un cuestionario de Forms), hojas
                              mensuales (cognitivo, psicomotor, afectivo), PUEM, promedio UNAM.
     · Tesis                → título, asesor y asesor metodológico.
     · Preguntas            → banco para «Examen en vivo» (pregunta, incisos y respuesta).
   Todo se lee en el navegador; nada se guarda hasta que la Dra. confirma.
   ========================================================================== */
import { ALL_RESIDENTS } from '../perfil.js?v=20261211hold';

const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
let xlsxPromise = null;
export function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxPromise) {
    xlsxPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = XLSX_URL;
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => { xlsxPromise = null; reject(new Error('No se pudo cargar el lector de Excel (revise internet)')); };
      document.head.appendChild(s);
    });
  }
  return xlsxPromise;
}

/* ---------------- Lectura del archivo ---------------- */
export function parseCSV(text) {
  const t = String(text || '').replace(/^﻿/, '');
  const first = t.split(/\r?\n/, 1)[0] || '';
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : (first.includes('\t') && !first.includes(',') ? '\t' : ',');
  const rows = [];
  let row = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
}

/** Devuelve [{ name, headers:[], rows:[[...]] }] (una por hoja) */
export async function readTables(file) {
  const name = String(file?.name || '').toLowerCase();
  // «Examen de colon (respuestas).xlsx» → «Examen de colon»
  const base = String(file?.name || '').replace(/\.[^.]+$/, '').replace(/\s*\((respuestas|responses)\)\s*/i, ' ').replace(/\s*-\s*(respuestas de formulario|form responses)\s*\d*\s*$/i, '').trim() || 'Formulario';
  const nombreHoja = (sn) => (/^(respuestas de formulario|form responses|hoja|sheet)\s*\d*$/i.test(sn.trim()) ? base : sn);
  if (/\.(xlsx|xlsm|xls|ods)$/.test(name)) {
    const XLSX = await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    return wb.SheetNames.map((sn) => {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' })
        .filter((r) => r.some((x) => String(x ?? '').trim() !== ''));
      return toTable(nombreHoja(sn), aoa);
    }).filter((t) => t.headers.length && t.rows.length);
  }
  if (/\.(csv|tsv|txt)$/.test(name) || /csv|text/.test(file?.type || '')) {
    const t = toTable(base, parseCSV(await file.text()));
    return t.headers.length && t.rows.length ? [t] : [];
  }
  throw new Error('Use el archivo que descarga de Google Sheets: Excel (.xlsx) o CSV');
}
function toTable(name, aoa) {
  // La primera fila con al menos 2 celdas de texto es el encabezado
  const hi = Math.max(0, aoa.findIndex((r) => r.filter((x) => typeof x === 'string' && x.trim()).length >= 2));
  const headers = (aoa[hi] || []).map((h) => String(h ?? '').replace(/\s+/g, ' ').trim());
  return { name, headers, rows: aoa.slice(hi + 1) };
}

/* ---------------- Utilidades ---------------- */
export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ@. ]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['dr', 'dra', 'de', 'del', 'la', 'las', 'los', 'y', 'el', 'r1', 'r2', 'r3', 'r4', 'residente', 'cirugia', 'general']);
const tokens = (s) => norm(s).replace(/\./g, ' ').split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
const cellStr = (v) => (v instanceof Date ? v.toISOString() : String(v ?? '').trim());
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Fecha de una celda (Date, número de Excel, «6/12/2026 13:45», «2026-12-06») → 'AAAA-MM-DD' o '' */
export function toISODate(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return isoOf(new Date(v.getTime() + 12 * 3600e3));
  if (typeof v === 'number' && v > 20000 && v < 80000) return isoOf(new Date(Date.UTC(1899, 11, 30) + v * 86400000 + 12 * 3600e3));
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    let [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y < 100) y += 2000;
    // En México es día/mes; si el segundo número pasa de 12, venía como mes/día
    const [d, mo] = b > 12 ? [b, a] : [a, b];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${pad(mo)}-${pad(d)}`;
  }
  return '';
}
/** Mes de una celda («noviembre 2026», «2026-11», «11/2026», fecha) → 'AAAA-MM' o '' */
export function toMonth(v) {
  const s = norm(cellStr(v));
  let m = s.match(/^(\d{4})[-/ ](\d{1,2})$/);
  if (m) return `${m[1]}-${pad(m[2])}`;
  m = s.match(/^(\d{1,2})[-/ ](\d{4})$/);
  if (m) return `${m[2]}-${pad(m[1])}`;
  const mi = MESES.findIndex((x) => s.includes(x) || s.includes(x.slice(0, 3)));
  if (mi >= 0) { const y = s.match(/\d{4}/)?.[0] || String(new Date().getFullYear()); return `${y}-${pad(mi + 1)}`; }
  return toISODate(v).slice(0, 7);
}
/** Calificación (8.5, «8,5», «85», «17 / 20» de un cuestionario de Forms) → 0–10 o null */
export function toScore(v) {
  if (typeof v === 'number') return v > 10 ? Math.round(v) / 10 : v;
  const s = String(v ?? '').trim().replace(',', '.');
  const f = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (f) { const [a, b] = [Number(f[1]), Number(f[2])]; return b > 0 ? Math.round((a / b) * 100) / 10 : null; }
  const n = Number(s.replace('%', ''));
  if (!s || !Number.isFinite(n) || n < 0) return null;
  return n > 10 ? Math.round(n) / 10 : n;
}
const r1 = (n) => (n == null ? '' : String(Math.round(n * 10) / 10));

/* ---------------- Qué es cada columna ---------------- */
const COLS = [
  ['ts', /^(marca temporal|timestamp|fecha y hora)$/],
  ['email', /^(direccion de correo|correo electronico|email|correo)( electronico)?$/],
  ['puntos', /^(puntuacion|puntaje|score|calificacion del examen|calificacion final|resultado)$/],
  ['nombre', /^(nombre( completo)?( del residente)?|residente|nombre y apellidos?|alumno|medico residente)$/],
  ['nombres', /^nombres?( s)?$/],
  ['ap1', /^(apellido paterno|primer apellido|apellidos?)$/],
  ['ap2', /^(apellido materno|segundo apellido)$/],
  ['grado', /^(grado|ano( de residencia)?|grado academico|nivel)$/],
  ['guardia', /^(grupo( de guardia)?|guardia|letra( de guardia)?)$/],
  ['temaRol', /^(temas?( asignados?)?( para exponer)?)$/],
  ['expone', /^(fecha (de|en que) expone|fecha de (la )?exposicion|expone|fecha de sesion)$/],
  ['exponeTema', /^(tema (que|a) expone|tema de (la )?exposicion)$/],
  ['examen', /^(examen|nombre del examen|evaluacion|modulo|tema del examen)$/],
  ['fecha', /^(fecha|fecha del examen|fecha de aplicacion)$/],
  ['mes', /^(mes|mes evaluado|periodo)$/],
  ['rotacion', /^(rotacion|servicio|sede)$/],
  ['firma', /^(firma|evaluador|adscrito|profesor|evaluo|quien evalua)$/],
  ['cog', /cognitiv/],
  ['psi', /psicomot/],
  ['afe', /afectiv/],
  ['calHoja', /^(calificacion( de la hoja)?|promedio de la hoja|final)$/],
  ['puem', /puem/],
  ['unam', /^promedio( unam| oficial| general)?$/],
  ['tesisTitulo', /(titulo.*tesis|^tesis$|^protocolo$|tema de tesis)/],
  ['tesisMetod', /asesor metodolog/],
  ['tesisAsesor', /^asesor( (clinico|de tesis))?$/],
  ['pregunta', /^(pregunta|reactivo|enunciado|planteamiento)$/],
  ['opcion', /^(opcion|inciso|respuesta)?\s*([a-h]|[1-8])\)?$/],
  ['correcta', /^(respuesta correcta|correcta|clave|respuesta)$/],
  ['tema', /^(tema|subtema|capitulo)$/],
];
function classify(headers) {
  const map = {};
  const opciones = [];
  headers.forEach((h, i) => {
    const n = norm(h);
    if (!n) return;
    for (const [k, re] of COLS) {
      if (!re.test(n)) continue;
      if (k === 'opcion') { opciones.push(i); return; }
      if (k === 'correcta' && map.correcta != null) continue;
      if (map[k] == null) { map[k] = i; return; }
    }
  });
  if (opciones.length) map.opciones = opciones;
  // «Calificación» sin dominios ni mes es la de un examen (Nombre · Examen · Fecha · Calificación)
  if (map.puntos == null && map.calHoja != null && map.cog == null && map.psi == null && map.afe == null && map.mes == null) { map.puntos = map.calHoja; delete map.calHoja; }
  return map;
}

/* ---------------- Encontrar al residente ---------------- */
const RES_TOK = () => ALL_RESIDENTS.map((r) => ({ r, t: new Set([...tokens(r.name), ...tokens(r.short)]) }));
/** @returns {{id:string|null, dudas:string[]}} */
export function matchResident(nombre, grado = '') {
  const tk = tokens(nombre);
  if (!tk.length) return { id: null, dudas: [] };
  const g = (String(grado).toUpperCase().match(/R?\s*([1-4])/) || [])[1];
  const pool = RES_TOK().filter((x) => !g || x.r.grade === `R${g}`);
  const scored = pool.map((x) => ({ id: x.r.id, s: tk.filter((w) => x.t.has(w)).length })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  if (!scored.length) return { id: null, dudas: [] };
  const [a, b] = scored;
  const unico = !b || a.s > b.s;
  if (unico && (a.s >= 2 || (a.s === 1 && tk.length === 1))) return { id: a.id, dudas: [] };
  return { id: null, dudas: scored.filter((x) => x.s === a.s).slice(0, 4).map((x) => x.id) };
}

/* ---------------- Análisis de cada hoja ---------------- */
/**
 * @returns {{ hojas:[{ name, tipo:[...], filas, residentes:[{fila, nombre, id, dudas, cambios}], preguntas:[...], columnasExtra:[...] }] }}
 */
export function analizar(tables) {
  const hojas = tables.map((t) => analizarHoja(t));
  return { hojas: hojas.filter((h) => h.tipo.length) , ignoradas: hojas.filter((h) => !h.tipo.length).map((h) => h.name) };
}

function analizarHoja({ name, headers, rows }) {
  const c = classify(headers);
  const tipo = [];
  const out = { name, headers, tipo, filas: rows.length, residentes: [], preguntas: [], columnasExtra: [] };

  // 1) Banco de preguntas
  if (c.pregunta != null && (c.opciones?.length || 0) >= 2) {
    tipo.push('preguntas');
    for (const row of rows) {
      const stem = cellStr(row[c.pregunta]);
      const opts = c.opciones.map((i) => cellStr(row[i])).filter(Boolean);
      if (!stem || opts.length < 2) continue;
      let answer = -1;
      const k = c.correcta != null ? cellStr(row[c.correcta]) : '';
      if (k) {
        const L = k.trim().match(/^\(?([A-Ha-h1-8])\)?\.?$/);
        if (L) answer = /\d/.test(L[1]) ? Number(L[1]) - 1 : L[1].toUpperCase().charCodeAt(0) - 65;
        else answer = opts.findIndex((o) => norm(o) === norm(k));
      }
      out.preguntas.push({
        stem, options: opts, answer: answer >= 0 && answer < opts.length ? answer : -1, answerFrom: answer >= 0 ? 'columna de respuesta' : '',
        tema: c.tema != null ? cellStr(row[c.tema]) : '', grado: c.grado != null ? cellStr(row[c.grado]).toUpperCase() : '',
      });
    }
    if (!out.preguntas.length) tipo.pop();
    return out;
  }

  // 2) Filas por residente
  const hayNombre = c.nombre != null || c.nombres != null || c.ap1 != null;
  if (!hayNombre) return out;
  const esCuestionario = c.puntos != null; // respuestas de un cuestionario con puntuación
  const usados = new Set(Object.entries(c).filter(([k]) => k !== 'opciones').map(([, i]) => i));
  // En un cuestionario, las demás columnas son las respuestas a cada pregunta: no son datos personales
  const extra = esCuestionario ? [] : headers.map((h, i) => ({ h, i })).filter((x) => x.h && !usados.has(x.i));
  out.columnasExtra = extra.map((x) => x.h);

  rows.forEach((row, fi) => {
    const nombre = c.nombre != null ? cellStr(row[c.nombre])
      : [c.nombres, c.ap1, c.ap2].filter((i) => i != null).map((i) => cellStr(row[i])).join(' ');
    if (!nombre.trim()) return;
    const grado = c.grado != null ? cellStr(row[c.grado]) : '';
    const m = matchResident(nombre, grado);
    const ts = c.ts != null ? toISODate(row[c.ts]) : '';
    const cambios = {};

    if (esCuestionario) {
      const cal = toScore(row[c.puntos]);
      if (cal != null) {
        const fecha = (c.fecha != null && toISODate(row[c.fecha])) || ts || isoOf(new Date());
        cambios.examen = { nombre: (c.examen != null && cellStr(row[c.examen])) || name, fecha, cal: r1(cal) };
      }
    }
    if (c.cog != null || c.psi != null || c.afe != null || (c.calHoja != null && c.mes != null)) {
      const v = (i) => (i == null ? '' : r1(toScore(row[i])));
      const hoja = { mes: (c.mes != null && toMonth(row[c.mes])) || ts.slice(0, 7), rotacion: c.rotacion != null ? cellStr(row[c.rotacion]) : '', firma: c.firma != null ? cellStr(row[c.firma]) : '', cog: v(c.cog), psi: v(c.psi), afe: v(c.afe), cal: v(c.calHoja), notas: '' };
      if (hoja.mes && (hoja.cog || hoja.psi || hoja.afe || hoja.cal)) cambios.hoja = hoja;
    }
    if (c.puem != null && toScore(row[c.puem]) != null) cambios.puem = r1(toScore(row[c.puem]));
    if (c.unam != null && toScore(row[c.unam]) != null) cambios.unam = r1(toScore(row[c.unam]));
    const tesis = {};
    if (c.tesisTitulo != null && cellStr(row[c.tesisTitulo])) tesis.titulo = cellStr(row[c.tesisTitulo]).slice(0, 200);
    if (c.tesisAsesor != null && cellStr(row[c.tesisAsesor])) tesis.asesor = cellStr(row[c.tesisAsesor]).slice(0, 80);
    if (c.tesisMetod != null && cellStr(row[c.tesisMetod])) tesis.metodologico = cellStr(row[c.tesisMetod]).slice(0, 80);
    if (Object.keys(tesis).length) cambios.tesis = tesis;
    const roster = {};
    const gl = c.guardia != null ? cellStr(row[c.guardia]).toUpperCase().match(/\b([ABCD])\b/)?.[1] : '';
    if (gl) roster.guardia = gl;
    if (c.temaRol != null && cellStr(row[c.temaRol])) roster.tema = cellStr(row[c.temaRol]).slice(0, 140);
    if (c.expone != null && toISODate(row[c.expone])) roster.expone = toISODate(row[c.expone]);
    if (c.exponeTema != null && cellStr(row[c.exponeTema])) roster.exponeTema = cellStr(row[c.exponeTema]).slice(0, 140);
    if (Object.keys(roster).length) cambios.roster = roster;
    const datos = {};
    if (c.email != null && cellStr(row[c.email])) datos['Correo'] = cellStr(row[c.email]);
    for (const x of extra) { const v = row[x.i]; const s = v instanceof Date ? toISODate(v) : cellStr(v); if (s) datos[x.h.slice(0, 80)] = s.slice(0, 400); }
    if (Object.keys(datos).length) cambios.datos = datos;
    if (!Object.keys(cambios).length) return;
    out.residentes.push({ fila: fi + 2, nombre: nombre.trim(), id: m.id, dudas: m.dudas, cambios, ts });
  });

  const has = (k) => out.residentes.some((r) => r.cambios[k]);
  if (has('examen')) tipo.push('examenes');
  if (has('hoja')) tipo.push('hojas');
  if (has('puem') || has('unam')) tipo.push('calificaciones');
  if (has('tesis')) tipo.push('tesis');
  if (has('roster')) tipo.push('rol');
  if (has('datos')) tipo.push('datos');
  return out;
}

export const TIPO_TXT = {
  preguntas: 'Preguntas para examen',
  examenes: 'Calificaciones de examen',
  hojas: 'Hojas de evaluación mensuales',
  calificaciones: 'PUEM y promedio UNAM',
  tesis: 'Datos de tesis',
  rol: 'Guardia, temas y exposiciones',
  datos: 'Datos personales del residente',
};

/* ---------------- Aplicar ---------------- */
/**
 * Pasa al expediente lo de cada fila reconocida.
 * @param {object} hoja  resultado de analizarHoja (con id ya elegido en las filas dudosas)
 * @param {{rec:Function}} exp  rec(id) del expediente (dentro de updateExp)
 * @param {object} rosterMap  mapa de datos públicos que se va a guardar
 * @returns {{examenes, hojas, calif, tesis, rol, datos, residentes:Set}}
 */
export function aplicarHoja(hoja, rec, rosterMap) {
  const n = { examenes: 0, hojas: 0, calif: 0, tesis: 0, rol: 0, datos: 0, residentes: new Set() };
  // Si alguien llenó el formulario dos veces, manda su respuesta más reciente
  const filas = [...hoja.residentes].filter((f) => f.id).sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  for (const f of filas) {
    const r = rec(f.id);
    const c = f.cambios;
    n.residentes.add(f.id);
    if (c.examen) {
      const dup = r.exams.some((x) => norm(x.nombre) === norm(c.examen.nombre) && x.fecha === c.examen.fecha);
      if (!dup) { r.exams.push({ id: Math.random().toString(36).slice(2, 9), ...c.examen, origen: 'Google Forms' }); n.examenes++; }
    }
    if (c.hoja) {
      const dup = r.evals.some((e) => e.mes === c.hoja.mes && e.cog === c.hoja.cog && e.psi === c.hoja.psi && e.afe === c.hoja.afe && e.cal === c.hoja.cal);
      if (!dup) { r.evals.push({ id: Math.random().toString(36).slice(2, 9), ...c.hoja }); n.hojas++; }
    }
    if (c.puem) { r.puem = c.puem; n.calif++; }
    if (c.unam) { r.unamOficial = c.unam; n.calif++; }
    if (c.tesis) { Object.assign(r.tesis, c.tesis); if (r.tesis.etapa == null || r.tesis.etapa < 0) r.tesis.etapa = 0; n.tesis++; }
    if (c.roster) { rosterMap[f.id] = { ...(rosterMap[f.id] || {}), ...c.roster }; n.rol++; }
    if (c.datos) { r.datos = { ...(r.datos || {}), ...c.datos }; n.datos++; }
  }
  return n;
}

/* Preguntas que esperan en «Examen en vivo» (se guardan solo en esta pestaña) */
const PEND = 'anf:forms:preguntas';
export function guardarPreguntas(titulo, preguntas) {
  try { sessionStorage.setItem(PEND, JSON.stringify({ titulo, preguntas })); } catch {}
}
export function preguntasPendientes() {
  try { return JSON.parse(sessionStorage.getItem(PEND) || 'null'); } catch { return null; }
}
export function olvidarPreguntas() { try { sessionStorage.removeItem(PEND); } catch {} }
