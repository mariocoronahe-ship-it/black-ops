/* Anfiteatro · Detalle de cada salida del residente
   A partir de la bitácora que manda su teléfono arma, para cada salida o interrupción,
   un relato corto: qué pasó, cuánto duró, en qué pregunta y qué hizo al volver
   (si cambió o dio una respuesta enseguida). No ve la pantalla del residente: lo deduce. */

const SALIDAS = new Set(['salida', 'recarga', 'interrupcion', 'pestana']);
const VENTANA = 180000; // un cambio de respuesta hasta 3 min después de volver se liga a la salida

export const durTxt = (s) => {
  const n = Math.round(Number(s) || 0);
  if (n < 60) return `${n} s`;
  const m = Math.floor(n / 60);
  const r = n % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
};

const horaTxt = (ts) => (ts ? new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '');

function queFue(e) {
  if (e.k === 'salida') return 'Salió de la app';
  if (e.k === 'recarga') return 'Cerró o recargó el examen';
  if (e.k === 'pestana') return 'Cambió de pestaña (modo prueba, no cuenta)';
  const w = String(e.why || '');
  if (/dividida|angosta/i.test(w)) return 'Abrió la pantalla dividida';
  if (/panel/i.test(w)) return 'Se le abrió un panel encima de la app';
  return 'Se le abrió algo encima sin salir (Siri, una notificación o el centro de control)';
}

/** @param {Array} events bitácora del residente  @returns {{items:Array, fuera:number, conCambio:number, n:number}} */
export function relatoSalidas(events) {
  const ev = (Array.isArray(events) ? events : []).filter((e) => e && e.ts).sort((a, b) => a.ts - b.ts);
  const exits = ev.filter((e) => SALIDAS.has(e.k));
  const cambios = ev.filter((e) => e.k === 'cambio');
  const usados = new Set();
  const items = exits.map((e, i) => {
    const hasta = Math.min(exits[i + 1]?.ts ?? Infinity, e.ts + VENTANA);
    const c = cambios.find((x) => !usados.has(x) && x.ts >= e.ts && x.ts <= hasta);
    if (c) usados.add(c);
    const q = e.d || e.q;
    let vuelta = '';
    if (c) {
      const tras = Math.max(0, (c.ts - e.ts) / 1000);
      const otra = (c.d || c.q) !== q ? ` en la pregunta ${c.d || c.q}` : '';
      vuelta = c.from
        ? `Al volver cambió su respuesta de ${c.from} a ${c.to}${otra}, ${tras < 1 ? 'de inmediato' : `a los ${durTxt(tras)}`}`
        : `Al volver contestó la ${c.to}${otra}, ${tras < 1 ? 'de inmediato' : `a los ${durTxt(tras)}`}`;
    } else if (e.k !== 'pestana') {
      vuelta = 'Al volver no cambió ninguna respuesta';
    }
    const cuenta = e.k === 'salida' || e.k === 'recarga';
    return {
      ts: e.ts,
      hora: horaTxt(e.ts - (e.s || 0) * 1000),
      que: queFue(e),
      dur: durTxt(e.s),
      q,
      vuelta,
      cambio: Boolean(c),
      cuenta,
      hot: Boolean(c) || (cuenta && (e.s || 0) >= 10),
    };
  });
  return {
    items,
    n: items.length,
    fuera: exits.reduce((a, e) => a + (e.k === 'pestana' ? 0 : Number(e.s) || 0), 0),
    conCambio: items.filter((x) => x.cambio).length,
  };
}

/** Una línea de resumen: «3 salidas · 1 min 12 s fuera · 2 veces cambió respuesta al volver» */
export function resumenSalidas(events) {
  const r = relatoSalidas(events);
  if (!r.n) return '';
  const sal = r.items.filter((x) => x.cuenta).length;
  const otras = r.n - sal;
  const que = [sal && `${sal} ${sal === 1 ? 'salida' : 'salidas'}`, otras && `${otras} ${otras === 1 ? 'interrupción' : 'interrupciones'}`].filter(Boolean).join(' y ');
  const partes = [que, `${durTxt(r.fuera)} fuera en total`];
  if (r.conCambio) partes.push(`${r.conCambio === 1 ? 'una vez' : `${r.conCambio} veces`} cambió respuesta al volver`);
  return partes.join(', ');
}

/** Lista HTML del relato, la más reciente arriba. esc = función de escape de la vista */
export function relatoHTML(events, esc, max = 12) {
  const r = relatoSalidas(events);
  if (!r.n) return '<p class="sx-empty">No ha salido de la pantalla.</p>';
  return `
    <p class="sx-sum">${esc(resumenSalidas(events))}</p>
    <ol class="sx-list">${r.items.slice(-max).reverse().map((x) => `
      <li class="sx-item${x.hot ? ' is-hot' : ''}${x.cuenta ? '' : ' is-soft'}">
        <span class="sx-time">${esc(x.hora)}</span>
        <b>${esc(x.que)}</b>
        <span class="sx-meta">${esc(x.dur)} fuera, en la pregunta ${esc(x.q)}</span>
        ${x.vuelta ? `<span class="sx-back${x.cambio ? ' is-change' : ''}">${esc(x.vuelta)}</span>` : ''}
      </li>`).join('')}</ol>`;
}
