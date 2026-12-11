/* Anfiteatro · Mapa del servicio (Residentes)
   El servicio al centro, los cuatro grados como nodos y, del grado elegido, sus
   residentes abiertos en abanico con su promedio UNAM y sus hojas del mes.
   Tocar un grado cambia el abanico; tocar un residente abre su ficha. */
import { ALL_RESIDENTS, RESIDENTS_BY_GRADE } from '../perfil.js?v=20261211hold';
import { esc } from '../ui.js?v=20261211hold';
import { residentSummary, fmt1 } from '../expediente.js?v=20261211hold';
import { gemaSVG, gemaVars } from '../fx/gemas.js?v=20261211hold';

const GRADES = ['R1', 'R2', 'R3', 'R4'];
const LABEL = { R1: 'Primer año', R2: 'Segundo año', R3: 'Tercer año', R4: 'Cuarto año' };
const W = 920;
let sel = 'R2';
export const setMapaGrado = (g) => { if (GRADES.includes(g)) sel = g; };

const avg = (a) => { const v = a.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const tono = (v) => (v == null ? 'is-none' : v >= 8.5 ? 'is-ok' : v >= 8 ? 'is-mid' : 'is-low');

export function mapaHTML() {
  const mes = new Date().toISOString().slice(0, 7);
  const list = RESIDENTS_BY_GRADE[sel] || [];
  const n = list.length;
  const H = Math.max(440, n * 38 + 60);
  const cy = H / 2;
  // Nodos de grado (columna central)
  const gy = (i) => cy + (i - 1.5) * 86;
  const NX = 368; // borde derecho de los nodos de grado
  const gIdx = GRADES.indexOf(sel);
  // Residentes en arco: los del medio quedan más a la derecha
  const pos = list.map((_, i) => {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const y = cy + t * (H / 2 - 30);
    const x = 590 + 150 * Math.cos((t * Math.PI) / 2.3);
    return { x, y };
  });
  const sx = NX;
  const sy = gy(gIdx);
  const lines = pos.map((p, i) => {
    const mx = (sx + p.x) / 2;
    return `<path d="M${sx},${sy} C${mx + 40},${sy} ${mx - 40},${p.y} ${p.x - 10},${p.y}" style="--i:${i}"/>`;
  }).join('');
  const gLines = GRADES.map((g, i) => `<path class="${g === sel ? 'is-on' : ''}" d="M150,${cy} C215,${cy} 175,${gy(i)} 214,${gy(i)}"/>`).join('');

  const pct = (x, y) => `left:${(x / W) * 100}%;top:${(y / H) * 100}%`;
  const sum = Object.fromEntries(ALL_RESIDENTS.map((r) => [r.id, residentSummary(r.id)]));
  const grados = GRADES.map((g, i) => {
    const ids = (RESIDENTS_BY_GRADE[g] || []).map((r) => r.id);
    const u = avg(ids.map((id) => sum[id].unam));
    return `<button type="button" class="mp-node${g === sel ? ' is-on' : ''}" data-mp-grade="${g}" style="${pct(214, gy(i))};${gemaVars(g)}" aria-pressed="${g === sel}">
      ${gemaSVG(g, 26)}<span><b>${ids.length}</b><small>${LABEL[g]}<br>UNAM ${fmt1(u)}</small></span></button>`;
  }).join('');
  const items = list.map((r, i) => {
    const s = sum[r.id];
    const hoja = (s.r.evals || []).some((e) => e.mes === mes);
    const ex = s.exams.slice(-3).map((x) => `<i class="${tono(x.score)}"></i>`).join('') || '<i class="is-none"></i>';
    return `<button type="button" class="mp-item" data-bx-ficha="${esc(r.id)}" style="${pct(pos[i].x, pos[i].y)};--i:${i}" title="Abrir ficha de ${esc(r.name)}">
      <b>${esc(r.short)}</b>
      <span class="mp-tags"><em class="${tono(s.unam)}">UNAM ${fmt1(s.unam)}</em><span class="mp-bars" aria-label="Últimos exámenes">${ex}</span>${hoja ? '<em class="is-ok">hoja ✓</em>' : '<em class="is-low">sin hoja</em>'}</span>
    </button>`;
  }).join('');
  const total = ALL_RESIDENTS.length;
  const uAll = avg(ALL_RESIDENTS.map((r) => sum[r.id].unam));

  return `
  <section class="mp" aria-label="Mapa del servicio">
    <header class="mp-head"><h3>Mapa del servicio</h3><p>Toque un grado para abrir a sus residentes; toque un nombre para ver su ficha.</p></header>
    <div class="mp-scroll"><div class="mp-stage" style="aspect-ratio:${W}/${H};${gemaVars(sel)}">
      <svg class="mp-lines" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><g class="mp-g">${gLines}</g><g class="mp-r">${lines}</g></svg>
      <div class="mp-orb" style="${pct(84, cy)}">
        <span class="mp-ring" aria-hidden="true"></span>
        <span class="mp-core" aria-hidden="true">${gemaSVG(sel, 54)}</span>
        <b>Cirugía General</b><small>${total} residentes · UNAM ${fmt1(uAll)}</small>
      </div>
      ${grados}
      ${items}
    </div></div>
  </section>`;
}
