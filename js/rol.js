/* ==========================================================================
   Anfiteatro · Generador del rol mensual de piso y guardias
   Reglas (las del servicio):
   - Las guardias corren A → B → C → D día por día, sin cortar el fin de semana.
   - La posguardia es la letra del día anterior: ese día el residente falta.
   - Vacaciones por quincena (1 = días 1–15, 2 = del 16 al final).
   - Cada sector tiene su R1 titular; si falta (posguardia o vacaciones) lo cubre
     un R1/R2 de piso que ese día sí esté, repartiendo la carga lo más parejo posible
     y prefiriendo a quien está de guardia ese día (de todos modos está en el hospital).
   - Guardia nocturna de R3 según la letra del día; si el titular está de vacaciones,
     entra su par de la misma letra. Los R3 en Oncología no hacen guardia
     (los R2 en Oncología sí).
   La IA (servidor) solo revisa y sugiere cambios sobre esta propuesta.
   ========================================================================== */
import { ANCLA, LETRAS, SECTORES } from './data/rol-base.js?v=20261205t';

const DAY = 86400000;
const t0 = (iso) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function letraDe(iso) {
  const d = Math.round((t0(iso) - t0(ANCLA.fecha)) / DAY);
  return LETRAS[(((LETRAS.indexOf(ANCLA.letra) + d) % 4) + 4) % 4];
}
export const quincenaDe = (iso) => (Number(iso.slice(8, 10)) <= 15 ? '1' : '2');

export function diasDelMes(mes) {
  const [y, m] = mes.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => {
    const fecha = `${mes}-${String(i + 1).padStart(2, '0')}`;
    const dow = new Date(t0(fecha)).getUTCDay();
    return { fecha, dia: i + 1, dow, dowTxt: DOW[dow], letra: letraDe(fecha), post: letraDe(isoOf(t0(fecha) - DAY)) };
  });
}

// Por qué falta alguien ese día (o '' si está)
export function ausencia(p, d) {
  if (!p) return 'sin titular';
  if (p.vac && p.vac === quincenaDe(d.fecha)) return 'vacaciones';
  if (p.guardia && p.guardia === d.post) return 'posguardia';
  return '';
}

/**
 * @param {object} cfg  { piso:[{nombre, grado, guardia, vac, lugar, sector}], nocheR3 }
 * @param {string} mes  'AAAA-MM'
 * @param {object} fijos  { 'fecha|sector': nombre } cambios hechos a mano o aceptados de la IA
 */
// Quién puede cubrir camas: R1/R2 de piso y los R1 de Urgencias o Electiva
// (el programa operativo dice que ellos suplen al R1 de piso que falta).
export const cubrePiso = (p) => !!p?.nombre && (p.grado === 'R1' || p.grado === 'R2') && /^(piso|urgencias|electiva)$/i.test(String(p.lugar || '').trim());
const esPiso = (p) => /^piso$/i.test(String(p.lugar || '').trim());

export function generarRol(cfg, mes, fijos = {}) {
  const piso = (cfg.piso || []).filter(cubrePiso);
  const dias = diasDelMes(mes);
  const habiles = dias.filter((d) => d.dow >= 1 && d.dow <= 5);
  const carga = Object.fromEntries(piso.map((p) => [p.nombre, 0]));
  const byName = Object.fromEntries(piso.map((p) => [p.nombre, p]));
  const filas = [];
  const descubiertos = [];

  for (const d of habiles) {
    const usados = new Set();
    const celdas = {};
    // 1) titulares presentes
    const titulares = {};
    for (const s of SECTORES) {
      const cands = piso.filter((p) => esPiso(p) && Number(p.sector) === s.id);
      const presente = cands.find((p) => !ausencia(p, d));
      const titular = cands.find((p) => !(p.vac && p.vac === quincenaDe(d.fecha))) || cands[0] || null;
      titulares[s.id] = titular;
      if (presente) { celdas[s.id] = { nombre: presente.nombre, tipo: 'base' }; usados.add(presente.nombre); }
    }
    // 2) cambios fijados a mano
    for (const s of SECTORES) {
      const f = fijos[`${d.fecha}|${s.id}`];
      if (f && byName[f] && !ausencia(byName[f], d)) {
        if (celdas[s.id]?.nombre && celdas[s.id].nombre !== f) usados.delete(celdas[s.id].nombre);
        celdas[s.id] = { nombre: f, tipo: celdas[s.id]?.nombre === f ? 'base' : 'cubre', motivo: 'cambio de la Dra.', fijo: true };
        usados.add(f);
      }
    }
    // 3) cubrir los huecos
    for (const s of SECTORES) {
      if (celdas[s.id]) continue;
      const tit = titulares[s.id];
      const motivo = tit ? `${ausencia(tit, d)} de ${tit.nombre}` : 'sector sin titular';
      const libres = piso
        .filter((p) => !usados.has(p.nombre) && !ausencia(p, d))
        // quien tiene su propio sector y está presente ya está ocupado
        .filter((p) => !(p.sector && celdas[Number(p.sector)]?.nombre === p.nombre))
        .sort((a, b) => (carga[a.nombre] - carga[b.nombre])
          || ((b.guardia === d.letra) - (a.guardia === d.letra))
          || (esPiso(b) - esPiso(a))
          || ((a.grado === 'R2') ? -1 : 1));
      const quien = libres[0];
      if (quien) {
        celdas[s.id] = { nombre: quien.nombre, tipo: 'cubre', motivo };
        usados.add(quien.nombre);
        carga[quien.nombre] += 1;
      } else {
        celdas[s.id] = { nombre: '', tipo: 'descubierto', motivo };
        descubiertos.push({ fecha: d.fecha, sector: s.id, motivo });
      }
    }
    const fuera = piso.filter((p) => ausencia(p, d)).map((p) => ({ nombre: p.nombre, por: ausencia(p, d) }));
    filas.push({ ...d, celdas, fuera });
  }

  // Semanas de lunes a viernes
  const semanas = [];
  for (const f of filas) {
    if (!semanas.length || f.dow === 1 || (semanas.at(-1).at(-1)?.dow ?? 0) > f.dow) semanas.push([]);
    semanas.at(-1).push(f);
  }

  // Noches de R3: titular de la letra; con vacaciones entra su par
  const r3 = Object.fromEntries((cfg.piso || []).filter((p) => p.grado === 'R3').map((p) => [p.nombre, p]));
  // Con el programa, las noches salen de los R3 que ese mes están en Cirugía General del 72
  // (así un cambio de lugar o de letra en la tabla se refleja solo)
  const nocheR3 = cfg.nocheAuto
    ? Object.fromEntries(LETRAS.map((l) => [l, (cfg.piso || []).filter((p) => p.grado === 'R3' && p.guardia === l && /^cg hgr ?72$/i.test(String(p.lugar || '').trim())).map((p) => p.nombre)]))
    : cfg.nocheR3;
  const noches = dias.map((d) => {
    const lista = nocheR3?.[d.letra] || [];
    const q = quincenaDe(d.fecha);
    const hace = lista.filter((n) => !/onco/i.test(r3[n]?.lugar || ''));
    const pick = hace.find((n) => !(r3[n]?.vac === q)) || hace[0] || '';
    return { ...d, r3: pick };
  });

  return { mes, semanas, noches, descubiertos, carga };
}
