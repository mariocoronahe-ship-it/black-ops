/* Anfiteatro · Línea de tiempo del residente (ficha)
   Un eje de fechas arriba; de él cuelgan, con un hilo, sus exámenes y sus hojas
   mensuales. Verde si va muy bien, rojo con aviso si quedó abajo de 7.
   Los exámenes en la app abren su detalle al tocarlos. */
import { esc } from '../ui.js?v=20261211hold';
import { evalScore, fmt1 } from '../expediente.js?v=20261211hold';

const DAY = 86400000;
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const ddmm = (t) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
const tono = (v) => (v == null ? '' : v >= 9 ? 'is-top' : v < 7 ? 'is-bad' : v < 8 ? 'is-mid' : '');

/** @param {object} s residentSummary  @param {string|null} openKey examen abierto */
export function lineaTiempoHTML(s, openKey = null) {
  const ev = [
    ...s.exams.filter((x) => x.date).map((x) => ({ t: x.date, kind: 'Examen', title: x.topic, score: x.score, key: x.live ? x.key : null, extra: x.groupAvg != null ? `grupo ${fmt1(x.groupAvg)}` : (x.live ? 'en la app' : 'capturado') })),
    ...(s.r.evals || []).filter((e) => /^\d{4}-\d{2}$/.test(e.mes || '')).map((e) => ({ t: Date.parse(`${e.mes}-28T12:00:00`), kind: 'Hoja', title: `Hoja de ${MES[Number(e.mes.slice(5)) - 1]}`, mesHoja: true, score: evalScore(e), key: null, extra: e.rotacion || e.firma || '' })),
  ].filter((x) => Number.isFinite(x.t)).map((x) => (x.mesHoja && x.t > Date.now() ? { ...x, t: Date.now() } : x)).sort((a, b) => a.t - b.t);
  if (!ev.length) return '';

  const now = Date.now();
  const t0 = Math.min(ev[0].t, now) - 12 * DAY;
  const t1 = Math.max(ev.at(-1).t, now) + 16 * DAY;
  const PXD = Math.max(5, Math.min(14, 900 / ((t1 - t0) / DAY)));
  const W = Math.max(760, Math.round(((t1 - t0) / DAY) * PXD) + 150);
  const X = (t) => Math.round(((t - t0) / DAY) * PXD);
  // Cada tarjeta mide ~170 px: se acomodan en la primera fila libre
  const CARD = 176;
  const rows = [];
  for (const e of ev) {
    const x = X(e.t);
    let r = rows.findIndex((end) => end < x - 8);
    if (r < 0) { r = rows.length; rows.push(0); }
    rows[r] = x + CARD;
    e.x = x; e.row = r;
  }
  const nRows = Math.max(1, rows.length);
  const H = 70 + nRows * 104;
  // Marcas de mes sobre el eje
  const ticks = [];
  const d = new Date(t0); d.setDate(1); d.setMonth(d.getMonth() + 1);
  for (; d.getTime() < t1; d.setMonth(d.getMonth() + 1)) ticks.push({ x: X(d.getTime()), l: `${MES[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` });

  return `
  <section class="fx-plate tl" data-nx-stagger>
    <h3>Línea de tiempo <small>exámenes y hojas mensuales · desliza para ver todo</small></h3>
    <div class="tl-scroll" data-tl-scroll><div class="tl-stage" style="width:${W}px;height:${H}px">
      <div class="tl-axis"></div>
      ${ticks.map((k) => `<span class="tl-tick" style="left:${k.x}px"><small>${k.l}</small></span>`).join('')}
      <span class="tl-now" style="left:${X(now)}px"><small>Hoy</small></span>
      ${ev.map((e, i) => {
        const top = 54 + e.row * 104;
        const cls = `tl-card ${tono(e.score)}${e.key && e.key === openKey ? ' is-open' : ''}`;
        const body = `<span class="tl-k">${e.kind}</span><b>${esc(e.title)}</b><small>${ddmm(e.t)}${e.extra ? ` · ${esc(e.extra)}` : ''}</small><em>${fmt1(e.score)}</em>${e.score != null && e.score < 7 ? '<i class="tl-alert" aria-label="Abajo de 7">!</i>' : ''}`;
        return `<span class="tl-thread ${tono(e.score)}" style="left:${e.x}px;height:${top - 34}px;--i:${i}"></span>
          ${e.key ? `<button type="button" class="${cls}" data-fx-exam="${esc(e.key)}" style="left:${e.x}px;top:${top}px;--i:${i}">${body}</button>` : `<div class="${cls}" style="left:${e.x}px;top:${top}px;--i:${i}">${body}</div>`}`;
      }).join('')}
    </div></div>
  </section>`;
}
