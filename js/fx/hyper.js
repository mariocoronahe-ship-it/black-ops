/* Anfiteatro · gráficas «con brillo»
   - glowCols: columnas delgadas que brillan (en Negro OLED) con su valor encima.
   - pillRows: filas de cápsulas, una por unidad (como un contador de días).
   Solo HTML/CSS: se ven igual en el celular y respetan «reducir movimiento». */
import { esc } from '../ui.js?v=20261211hold';

const fmt = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1));

/**
 * @param {{label:string, value:number|null, color?:string, title?:string}[]} items
 * @param {{max?:number, min?:number, unit?:string, ref?:number}} opt  ref = línea de referencia (p. ej. 8)
 */
export function glowCols(items, { max = 10, min = 0, ref = null, unit = '' } = {}) {
  if (!items.length) return '<p class="hy-empty">Sin datos todavía.</p>';
  const pct = (v) => Math.max(2, Math.min(100, ((v - min) / (max - min)) * 100));
  return `
  <div class="hy-cols" style="--n:${items.length}" role="img" aria-label="${esc(items.map((x) => `${x.label}: ${fmt(x.value)}${unit}`).join(', '))}">
    ${ref != null ? `<span class="hy-ref" style="--y:${pct(ref)}%"><small>${fmt(ref)}</small></span>` : ''}
    ${items.map((x, i) => `
      <span class="hy-col${x.value == null ? ' is-null' : ''}${ref != null && x.value != null && x.value < ref ? ' is-low' : ''}" style="--h:${x.value == null ? 0 : pct(x.value)}%;--c:${x.color || 'var(--hy-c)'};--i:${i}" title="${esc(x.title || `${x.label}: ${fmt(x.value)}${unit}`)}">
        <b>${x.value == null ? '' : fmt(x.value)}</b><i></i><small>${esc(x.label)}</small>
      </span>`).join('')}
  </div>`;
}

/**
 * @param {{label:string, n:number, total:number, hot?:number, color?:string, note?:string}[]} rows
 *   n = cápsulas encendidas, hot = cuántas de ellas van en otro tono (p. ej. fin de semana)
 */
export function pillRows(rows, { legend = '' } = {}) {
  if (!rows.length) return '<p class="hy-empty">Sin datos todavía.</p>';
  return `
  <div class="hy-pills">
    ${rows.map((r, i) => `
      <div class="hy-prow" style="--c:${r.color || 'var(--hy-c)'};--i:${i}">
        <span class="hy-plabel">${esc(r.label)}</span>
        <span class="hy-ptrack" aria-label="${esc(`${r.label}: ${r.n} de ${r.total}`)}">${Array.from({ length: r.total }, (_, k) => `<i class="${k < r.n ? (k >= r.n - (r.hot || 0) ? 'is-hot' : 'is-on') : ''}"></i>`).join('')}</span>
        <b class="hy-pnum">${r.note ?? r.n}</b>
      </div>`).join('')}
    ${legend ? `<p class="hy-legend">${legend}</p>` : ''}
  </div>`;
}
