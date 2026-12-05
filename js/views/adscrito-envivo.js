/* ==========================================================================
   Anfiteatro · Portada de «Examen en vivo» (láminas de atlas + red molecular)
   01 Preparar  → láminas: consola (grabado, sello, reloj, pasos) y mensajes.
   02 En vivo   → lámina grande con la red molecular de residentes (canvas),
                  vigilancia (electrocardiograma), progreso (vasos de tinta)
                  y medallones de conectados.
   03 Resultados→ histograma grabado con campana y podio en relieve.
   El panel se redibuja cada pocos segundos: la red, el ECG y las partículas
   viven en un motor de módulo que sobrevive al redibujado (el canvas y el
   ECG se reinsertan en su hueco), así nada parpadea ni vuelve a empezar.
   ========================================================================== */
import { esc } from '../ui.js?v=20261205e';
import { inkMark } from '../fx/atlas.js?v=20261205e';

const GC_LIGHT = { R1: '#3d5f86', R2: '#3f7a5c', R3: '#a8741a', R4: '#8e2440' };
const GC_DARK = { R1: '#5ba4f5', R2: '#34d399', R3: '#fbbf24', R4: '#fb5678' };
const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('anf-dark');
const GC = new Proxy(GC_LIGHT, {
  get(_, k) { return (isDark() ? GC_DARK : GC_LIGHT)[k]; },
});
const GRADES = ['R1', 'R2', 'R3', 'R4'];
const CENTERS = { R1: [0.2, 0.3], R2: [0.47, 0.6], R3: [0.19, 0.78], R4: [0.76, 0.33] };
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };
const firstName = (r) => String(r.short || r.name || '').replace(/^Dra?\.\s*/, '').split(' ')[0];
const initials = (r) => r.ini || String(r.short || r.name || '').replace(/^Dra?\.\s*/, '').split(' ').map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();

// Estado visual del residente para la red y los vasos
const vis = (r) => (r.state === 'sin_entrar' ? 'sin'
  : r.state === 'bloqueado_trampa' ? 'fuera'
    : r.state === 'entregado' ? 'entregado'
      : r.state === 'en_examen' ? 'contestando' : 'espera');
const frac = (r) => (r.state === 'entregado' ? 1 : r.qTotal ? Math.min(1, (r.answered || 0) / r.qTotal) : 0);

/* ======================= Motor persistente ======================= */
const E = {
  canvas: null, ctx: null, W: 0, H: 0, dpr: 1,
  nodes: new Map(), edges: [], key: '', rows: [], lanes: [],
  parts: [], flashes: [], hover: null, raf: 0,
  ecg: null, ecgPath: null, spikes: [], x0: 0, lastEcg: 0, lastArc: 0,
  prev: null, nums: new Map(), tip: null,
};

function ensureCanvas() {
  if (E.canvas) return;
  const c = document.createElement('canvas');
  c.className = 'hx-net';
  c.setAttribute('aria-label', 'Red de residentes en vivo');
  c.setAttribute('role', 'img');
  c.addEventListener('pointermove', onMove);
  c.addEventListener('pointerleave', () => setHover(null));
  E.canvas = c;
  E.ctx = c.getContext('2d');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'hx-ecg');
  svg.setAttribute('viewBox', '0 0 400 120');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<g class="hx-ecg-grid">${Array.from({ length: 21 }, (_, i) => `<line x1="${i * 20}" y1="0" x2="${i * 20}" y2="120"/>`).join('')}${Array.from({ length: 7 }, (_, i) => `<line x1="0" y1="${i * 20}" x2="400" y2="${i * 20}"/>`).join('')}</g><path/>`;
  E.ecg = svg;
  E.ecgPath = svg.querySelector('path');
}

function size() {
  const c = E.canvas;
  if (!c?.isConnected) return;
  const b = c.getBoundingClientRect();
  if (!b.width || !b.height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (Math.round(b.width) === Math.round(E.W) && Math.round(b.height) === Math.round(E.H) && dpr === E.dpr) return;
  E.W = b.width; E.H = b.height; E.dpr = dpr;
  c.width = Math.round(b.width * dpr); c.height = Math.round(b.height * dpr);
  E.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout(true);
}

// Centros por grado presentes; con un solo grado, al centro
function centers() {
  const present = GRADES.filter((g) => E.rows.some((r) => r.grade === g));
  if (present.length === 1) return { [present[0]]: [0.5, 0.5] };
  const narrow = (E.W || 700) < 560;
  const NC = { R1: [0.24, 0.18], R2: [0.5, 0.5], R3: [0.26, 0.82], R4: [0.76, 0.2] };
  return Object.fromEntries(present.map((g) => [g, (narrow ? NC : CENTERS)[g]]));
}

function layout(force = false) {
  const key = E.rows.map((r) => r.id).join(',') + '|' + E.lanes.join(',');
  if (!force && key === E.key) return;
  E.key = key;
  const C = centers();
  const S = Math.min(E.W || 700, (E.H || 420) * 1.5) / 640;
  const solo = Object.keys(C).length === 1;
  const keep = new Map(E.nodes);
  E.nodes.clear();
  for (const r of E.rows) {
    const [cxN, cyN] = C[r.grade] || [0.5, 0.5];
    const cx = cxN * (E.W || 700), cy = cyN * (E.H || 420);
    const big = solo || E.lanes.includes(r.grade);
    const a = hash(r.id) * Math.PI * 2;
    const d = ((big ? 62 : 34) + hash(r.id + 'd') * (big ? 108 : 62)) * S * (solo ? 1.25 : 1);
    const pad = 18;
    const hx = Math.max(pad, Math.min((E.W || 700) - pad, cx + Math.cos(a) * d));
    const hy = Math.max(pad, Math.min((E.H || 420) - 34, cy + Math.sin(a) * d * 0.82));
    const old = keep.get(r.id);
    E.nodes.set(r.id, { id: r.id, r, hx, hy, x: old ? old.x : hx, y: old ? old.y : hy, ph: hash(r.id + 'p') * 6.28 });
  }
  // Enlaces: cada nodo con sus 2 vecinos más cercanos del mismo grado
  E.edges = [];
  const seen = new Set();
  for (const g of GRADES) {
    const L = [...E.nodes.values()].filter((n) => n.r.grade === g);
    for (const n of L) {
      L.filter((m) => m !== n).map((m) => [m, Math.hypot(m.hx - n.hx, m.hy - n.hy)]).sort((p, q) => p[1] - q[1]).slice(0, 2).forEach(([m]) => {
        const k = n.id < m.id ? `${n.id}|${m.id}` : `${m.id}|${n.id}`;
        if (!seen.has(k)) { seen.add(k); E.edges.push([n, m]); }
      });
    }
  }
  E.hubs = Object.entries(C).map(([g, [x, y]]) => ({ g, x: x * (E.W || 700), y: y * (E.H || 420), live: E.lanes.includes(g) }));
}

function setHover(n) {
  E.hover = n;
  const c = E.canvas, tip = E.tip;
  if (!c) return;
  if (n && n.r.hasJoined) c.dataset.boMirror = n.id; else delete c.dataset.boMirror;
  c.style.cursor = n && n.r.hasJoined ? 'pointer' : '';
  if (!tip?.isConnected) return;
  if (!n) { tip.classList.remove('is-on'); return; }
  const r = n.r, v = vis(r);
  const line = v === 'sin' ? 'sin entrar'
    : v === 'fuera' ? `bloqueado · ${r.strikes} ${r.strikes === 1 ? 'salida' : 'salidas'}`
      : v === 'entregado' ? `entregó${r.scorePct != null ? ` · ${r.scorePct}%` : ''}`
        : v === 'contestando' ? `pregunta ${Math.min(r.qTotal, (r.qIndex || 0) + 1)} de ${r.qTotal} · ${r.answered} contestadas`
          : 'en sala de espera';
  tip.innerHTML = `<b>${esc(r.short || r.name)}</b> · ${esc(r.grade)}<br><em>${esc(line)}</em>${r.hasJoined ? '<small>Toque para verlo en vivo</small>' : ''}`;
  tip.style.left = `${n.x}px`;
  tip.style.top = `${n.y}px`;
  tip.classList.add('is-on');
}

function onMove(e) {
  const b = E.canvas.getBoundingClientRect();
  const mx = e.clientX - b.left, my = e.clientY - b.top;
  let best = null, bd = 14;
  for (const n of E.nodes.values()) { const d = Math.hypot(n.x - mx, n.y - my); if (d < bd) { bd = d; best = n; } }
  if (best !== E.hover) setHover(best);
}

function drawNet(t) {
  const x = E.ctx, W = E.W, H = E.H;
  if (!x || !W) return;
  const calm = reduced();
  const dark = isDark();
  x.clearRect(0, 0, W, H);
  // Halos de cada grupo
  for (const h of E.hubs) {
    const R = h.live ? Math.min(W, H) * 0.5 : Math.min(W, H) * 0.3;
    const rg = x.createRadialGradient(h.x, h.y, 0, h.x, h.y, R);
    rg.addColorStop(0, h.live ? hexA(GC[h.g], dark ? 0.2 : 0.11) : (dark ? 'rgba(255,255,255,.04)' : 'rgba(90,60,40,.045)'));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.beginPath(); x.arc(h.x, h.y, R, 0, 6.29); x.fill();
  }
  // Movimiento suave de cada átomo
  for (const n of E.nodes.values()) {
    if (!calm) n.ph += 0.018;
    const out = vis(n.r) === 'fuera';
    const tx = n.hx + Math.cos(n.ph) * 3 + (out ? 30 : 0), ty = n.hy + Math.sin(n.ph * 1.3) * 3 + (out ? -18 : 0);
    n.x += (tx - n.x) * 0.06; n.y += (ty - n.y) * 0.06;
  }
  // Enlaces
  for (const [a, b] of E.edges) {
    const va = vis(a.r), vb = vis(b.r);
    const on = va !== 'sin' && vb !== 'sin';
    const br = va === 'fuera' || vb === 'fuera';
    x.strokeStyle = br ? 'rgba(244,63,94,.55)' : on ? hexA(GC[a.r.grade] || '#8a7a6c', dark ? 0.55 : 0.45) : (dark ? 'rgba(255,255,255,.1)' : 'rgba(90,60,40,.13)');
    x.lineWidth = on ? 1.2 : 0.8;
    x.setLineDash(br ? [3, 5] : []);
    x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
  }
  x.setLineDash([]);
  // Radios del núcleo a quien contesta o entregó
  for (const n of E.nodes.values()) {
    const h = E.hubs.find((k) => k.g === n.r.grade);
    const v = vis(n.r);
    if (!h?.live || (v !== 'contestando' && v !== 'entregado')) continue;
    x.strokeStyle = v === 'entregado' ? 'rgba(251,191,36,.55)' : hexA(GC[n.r.grade], dark ? 0.36 : 0.26);
    x.lineWidth = 1;
    x.beginPath(); x.moveTo(h.x, h.y); x.lineTo(n.x, n.y); x.stroke();
  }
  // Núcleos
  for (const h of E.hubs) {
    const col = GC[h.g];
    if (h.live) {
      const hr = 24 + (calm ? 0 : Math.sin(t / 500) * 2);
      const hg = x.createRadialGradient(h.x - 7, h.y - 7, 2, h.x, h.y, hr * 2.2);
      hg.addColorStop(0, dark ? '#ffffff' : '#fff8ee'); hg.addColorStop(0.35, hexA(col, 0.85)); hg.addColorStop(1, hexA(col, 0));
      x.fillStyle = hg; x.beginPath(); x.arc(h.x, h.y, hr * 2.2, 0, 6.29); x.fill();
      x.fillStyle = dark ? '#ffffff' : '#1f1a17'; x.font = '600 15px Newsreader, Georgia, serif'; x.textAlign = 'center';
      x.fillText(h.g, h.x, h.y + 5);
    } else {
      x.strokeStyle = hexA(col, dark ? 0.55 : 0.35); x.setLineDash([2, 4]); x.lineWidth = 1;
      x.beginPath(); x.arc(h.x, h.y, 13, 0, 6.29); x.stroke(); x.setLineDash([]);
      x.fillStyle = dark ? 'rgba(244,244,246,.75)' : 'rgba(90,60,40,.55)'; x.font = 'italic 13px Newsreader, Georgia, serif'; x.textAlign = 'center';
      x.fillText(h.g, h.x, h.y + 4);
    }
  }
  // Partículas de respuesta (del átomo al núcleo)
  for (let i = E.parts.length - 1; i >= 0; i--) {
    const p = E.parts[i];
    const n = E.nodes.get(p.id); const h = E.hubs.find((k) => k.g === p.g);
    if (!n || !h) { E.parts.splice(i, 1); continue; }
    p.t += 0.02;
    const e = 1 - Math.pow(1 - Math.min(1, p.t), 3);
    const px = n.x + (h.x - n.x) * e + Math.sin(p.t * 6) * 8 * (1 - p.t), py = n.y + (h.y - n.y) * e;
    const rg = x.createRadialGradient(px, py, 0, px, py, 9);
    rg.addColorStop(0, 'rgba(255,236,200,1)'); rg.addColorStop(0.4, 'rgba(176,138,62,.8)'); rg.addColorStop(1, 'rgba(176,138,62,0)');
    x.fillStyle = rg; x.beginPath(); x.arc(px, py, 9, 0, 6.29); x.fill();
    if (p.t >= 1) E.parts.splice(i, 1);
  }
  // Átomos
  for (const n of E.nodes.values()) {
    const v = vis(n.r);
    const col = v === 'fuera' ? '#b3263e' : GC[n.r.grade] || '#8a7a6c';
    const r = v === 'sin' ? 4 : v === 'entregado' ? 7 : 6;
    if (v === 'contestando' && !calm) {
      const k = (t / 1400 + n.ph) % 1;
      x.strokeStyle = hexA(col, 0.5 * (1 - k)); x.lineWidth = 1.2;
      x.beginPath(); x.arc(n.x, n.y, r + k * 16, 0, 6.29); x.stroke();
    }
    if (v === 'fuera') {
      x.fillStyle = `rgba(179,38,62,${0.16 + (calm ? 0 : 0.1 * Math.sin(t / 220))})`;
      x.beginPath(); x.arc(n.x, n.y, 17, 0, 6.29); x.fill();
    }
    if (n.r.strikes > 0 && v !== 'fuera') {
      x.strokeStyle = 'rgba(179,38,62,.65)'; x.lineWidth = 1.2;
      x.beginPath(); x.arc(n.x, n.y, r + 4, 0, 6.29); x.stroke();
    }
    const ng = x.createRadialGradient(n.x - r * 0.4, n.y - r * 0.4, 0, n.x, n.y, r);
    ng.addColorStop(0, v === 'sin' ? '#fffaf2' : '#ffffff');
    ng.addColorStop(0.35, v === 'sin' ? '#efe4d4' : col);
    ng.addColorStop(1, v === 'sin' ? '#d8c8b2' : hexA(col, 0.85));
    x.fillStyle = ng; x.beginPath(); x.arc(n.x, n.y, r + (n === E.hover ? 2 : 0), 0, 6.29); x.fill();
    if (v === 'entregado') { x.strokeStyle = '#b08a3e'; x.lineWidth = 1.4; x.beginPath(); x.arc(n.x, n.y, r + 3, 0, 6.29); x.stroke(); }
  }
  // Destellos de salida de pantalla
  for (let i = E.flashes.length - 1; i >= 0; i--) {
    const f = E.flashes[i]; const n = E.nodes.get(f.id);
    f.t += 0.025;
    if (n) { x.strokeStyle = `rgba(179,38,62,${Math.max(0, 1 - f.t)})`; x.lineWidth = 2; x.beginPath(); x.arc(n.x, n.y, 8 + f.t * 60, 0, 6.29); x.stroke(); }
    if (f.t >= 1) E.flashes.splice(i, 1);
  }
  // El tooltip sigue al átomo
  if (E.hover && E.tip?.classList.contains('is-on')) { E.tip.style.left = `${E.hover.x}px`; E.tip.style.top = `${E.hover.y}px`; }
}

function drawEcg(t) {
  if (!E.ecgPath || t - E.lastEcg < 60) return;
  E.lastEcg = t;
  const live = E.lanes.length > 0;
  const pts = [];
  for (let i = 0; i <= 400; i += 4) {
    const k = (i + E.x0) % 100;
    let y = 70;
    if (live) {
      if (k > 40 && k < 44) y = 62; else if (k >= 44 && k < 47) y = 28; else if (k >= 47 && k < 50) y = 86; else if (k >= 50 && k < 54) y = 70; else if (k > 64 && k < 74) y = 66;
    }
    for (const s of E.spikes) { const d = Math.abs(i - (s - E.x0)); if (d < 8) y = 6 + d * 3; }
    pts.push(`${i},${y}`);
  }
  E.ecgPath.setAttribute('d', `M${pts.join(' L')}`);
  E.ecgPath.classList.toggle('is-hot', E.spikes.some((s) => s - E.x0 > 0 && s - E.x0 < 400));
  if (!reduced()) E.x0 += 3;
  E.spikes = E.spikes.filter((s) => s - E.x0 > -20);
}

function drawArcs(t) {
  if (t - E.lastArc < 1000) return;
  E.lastArc = t;
  document.querySelectorAll('[data-hx-arc]').forEach((a) => {
    const end = Number(a.dataset.end) || 0, dur = Number(a.dataset.dur) || 1;
    const left = Math.max(0, end - Date.now());
    a.setAttribute('stroke-dasharray', `${((left / dur) * 100).toFixed(1)} 100`);
  });
}

function frame(t) {
  E.raf = 0;
  if (!E.canvas?.isConnected) return; // el panel cambió de sección: se detiene
  if (!document.hidden) {
    size();
    drawNet(t);
    drawEcg(t);
    drawArcs(t);
  }
  E.raf = requestAnimationFrame(frame);
}

/* ======================= Utilidades de marcado ======================= */
const num = (key, value, cls = '') => `<b class="hx-num ${cls}" data-hx-num="${key}">${esc(String(value))}</b>`;

const sealSVG = (txt, center, color) => `<svg class="hx-seal" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="hx-sc" d="M60 60 m-44 0 a44 44 0 1 1 88 0 a44 44 0 1 1 -88 0"/></defs>
  <circle cx="60" cy="60" r="56" fill="none" stroke="${color}" stroke-width="1"/><circle cx="60" cy="60" r="33" fill="none" stroke="${color}" stroke-width=".8" stroke-dasharray="2 3"/>
  <text class="hx-seal-ring" style="fill:${color}"><textPath href="#hx-sc">${esc(txt)}</textPath></text>
  <text x="60" y="66" text-anchor="middle" class="hx-seal-mid" style="fill:${color}">${esc(center)}</text></svg>`;

const envelopeSVG = (ini) => `<svg class="hx-art hx-env" viewBox="0 0 160 120" aria-hidden="true"><defs><linearGradient id="hx-envg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf6ea"/><stop offset="1" stop-color="#eadbc4"/></linearGradient><radialGradient id="hx-wax" cx="40%" cy="35%"><stop offset="0" stop-color="#d1556b"/><stop offset="1" stop-color="#6e1426"/></radialGradient></defs>
  <rect x="8" y="18" width="144" height="92" rx="3" fill="url(#hx-envg)" stroke="#b9a184"/><path d="M8 20 L80 72 L152 20" fill="none" stroke="#b9a184"/><path d="M8 108 L64 62 M152 108 L96 62" stroke="#d7c3a5" fill="none"/>
  <circle cx="80" cy="70" r="15" fill="url(#hx-wax)"/><text x="80" y="75" text-anchor="middle" style="font:italic 600 13px Newsreader, Georgia, serif;fill:#f6d9df">${esc(ini)}</text></svg>`;

function vesselsSVG(rows) {
  const W = 400, top = 8, bot = 96, gap = 14;
  const groups = GRADES.filter((g) => rows.some((r) => r.grade === g));
  const n = rows.length;
  if (!n) return '';
  const step = n > 1 ? (W - 20 - gap * (groups.length - 1)) / (n - 1) : 0;
  let xs = n > 1 ? 10 : W / 2; let prevG = null;
  const out = []; const labels = {};
  for (const r of rows) {
    if (prevG && prevG !== r.grade) xs += gap;
    prevG = r.grade;
    const v = vis(r), c = GC[r.grade] || '#8a7a6c';
    (labels[r.grade] ||= []).push(xs);
    out.push(`<line class="hx-v-bg" x1="${xs.toFixed(1)}" y1="${top}" x2="${xs.toFixed(1)}" y2="${bot}"/>`);
    if (v !== 'sin') {
      const y = bot - (bot - top) * Math.max(0.05, frac(r));
      out.push(`<line class="hx-v-fill" x1="${xs.toFixed(1)}" y1="${y.toFixed(1)}" x2="${xs.toFixed(1)}" y2="${bot}" stroke="${v === 'fuera' ? '#b3263e' : c}"/><circle class="hx-v-node${v === 'contestando' ? ' is-live' : ''}" cx="${xs.toFixed(1)}" cy="${y.toFixed(1)}" r="${v === 'entregado' ? 3.6 : 3}" fill="${v === 'entregado' ? '#fffaf2' : v === 'fuera' ? '#b3263e' : c}" stroke="${v === 'fuera' ? '#b3263e' : c}" stroke-width="1.2"><title>${esc(r.short || r.name)} · ${r.answered}/${r.qTotal}</title></circle>`);
    }
    xs += step;
  }
  for (const g of groups) {
    const a = labels[g]; const m = (a[0] + a[a.length - 1]) / 2;
    out.push(`<path d="M${a[0].toFixed(1)} ${bot + 6} L${a[0].toFixed(1)} ${bot + 10} L${a[a.length - 1].toFixed(1)} ${bot + 10} L${a[a.length - 1].toFixed(1)} ${bot + 6}" stroke="${GC[g]}" fill="none" opacity=".6"/><text class="hx-v-lab${E.lanes.includes(g) ? ' is-on' : ''}" x="${m.toFixed(1)}" y="${bot + 24}" text-anchor="middle" style="${E.lanes.includes(g) ? `fill:${GC[g]}` : ''}">${g}</text>`);
  }
  return `<svg class="hx-vessels" viewBox="0 0 ${W} 124" preserveAspectRatio="none" aria-hidden="true">${out.join('')}</svg>`;
}

function histSVG(scores) {
  const W = 480, H = 176;
  const ghost = !scores.length;
  const ranges = [
    { lbl: '< 6.0', sub: 'Reprobado', col: 'var(--nx-bad, #b3263e)', match: (s) => s < 60, demo: 1 },
    { lbl: '6.0–6.9', sub: 'Suficiente', col: 'var(--nx-warn, #a8741a)', match: (s) => s >= 60 && s < 70, demo: 2 },
    { lbl: '7.0–7.9', sub: 'Regular', col: 'var(--nx-warn, #a8741a)', match: (s) => s >= 70 && s < 80, demo: 4 },
    { lbl: '8.0–8.9', sub: 'Bien', col: 'var(--nx-ok, #3f7a5c)', match: (s) => s >= 80 && s < 90, demo: 5 },
    { lbl: '9.0–10', sub: 'Excelente', col: 'var(--nx-ok, #3f7a5c)', match: (s) => s >= 90, demo: 3 },
  ];
  const counts = ranges.map((r) => (ghost ? r.demo : scores.filter(r.match).length));
  const max = Math.max(1, ...counts);
  const bw = 64, gapB = 22;
  const x0 = (W - (ranges.length * (bw + gapB) - gapB)) / 2;
  const bars = ranges.map((r, i) => {
    const b = counts[i];
    const h = Math.max(b ? 8 : 2, (b / max) * 124);
    const x = x0 + i * (bw + gapB);
    return `<g>
      <rect class="hx-bar" style="--d:${i}" x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="4" fill="${r.col}" fill-opacity="${b ? 0.85 : 0.16}"/>
      ${!ghost ? `<text class="hx-bar-n" x="${(x + bw / 2).toFixed(1)}" y="${(H - h - 7).toFixed(1)}" text-anchor="middle" style="fill:${r.col}">${b}</text>` : ''}
      <text x="${(x + bw / 2).toFixed(1)}" y="${H + 16}" text-anchor="middle" style="font-weight:600">${r.lbl}</text>
      <text x="${(x + bw / 2).toFixed(1)}" y="${H + 30}" text-anchor="middle" style="font-size:10.5px;font-style:italic">${r.sub}</text>
    </g>`;
  }).join('');
  return `<svg class="hx-hist${ghost ? ' is-ghost' : ''}" viewBox="0 0 ${W} 214" aria-hidden="true">${bars}<line x1="20" y1="${H}" x2="${W - 20}" y2="${H}" stroke="var(--nx-line2, rgb(90 60 40 / 28%))"/></svg>`;
}

function podiumSVG(top3) {
  const slot = (r, x, h, place, col, delay) => {
    const name = r ? firstName(r) : '—';
    const ini = r ? initials(r) : '?';
    const score = r ? `${r.scorePct}%` : '';
    return `<g class="${r ? '' : 'is-ghost'}"><defs><linearGradient id="hx-pd${place}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${col}" stop-opacity="${r ? 0.95 : 0.25}"/><stop offset="1" stop-color="${col}" stop-opacity="${r ? 0.6 : 0.12}"/></linearGradient></defs>
      <rect class="hx-step" style="animation-delay:${delay}ms" x="${x}" y="${230 - h}" width="120" height="${h}" fill="url(#hx-pd${place})" stroke="rgb(60 30 20 / 25%)"/><rect x="${x}" y="${230 - h}" width="120" height="6" fill="rgb(255 255 255 / 35%)"/>
      <text class="hx-pod-p" x="${x + 60}" y="${230 - h + 42}">${place}</text>
      <circle cx="${x + 60}" cy="${230 - h - 36}" r="22" fill="#fffaf2" stroke="${col}" stroke-width="1.5" ${r ? '' : 'stroke-dasharray="3 4"'}/><text x="${x + 60}" y="${230 - h - 31}" class="hx-pod-ini" style="fill:${col}">${esc(ini)}</text>
      <text class="hx-pod-name" x="${x + 60}" y="${230 - h - 68}">${esc(name)}</text>${r ? `<text class="hx-pod-s" x="${x + 60}" y="${230 - h + 64}">${esc(score)}</text>` : ''}</g>`;
  };
  const [a, b, c] = top3;
  return `<svg class="hx-podium${a ? '' : ' is-empty'}" viewBox="0 0 420 250" aria-hidden="true">${slot(b, 20, 110, 2, '#8a8f96', 150)}${slot(a, 150, 150, 1, '#b08a3e', 0)}${slot(c, 280, 80, 3, '#a8643a', 300)}<line x1="0" y1="230" x2="420" y2="230" stroke="rgb(90 60 40 / 28%)"/></svg>`;
}

/* ======================= Enlace temporal de la sala de examen ======================= */
export const salaUrl = (token) => `${location.origin}${location.pathname}?sala=${encodeURIComponent(token)}`;
export function salaStripHTML(sala, { compact = false } = {}) {
  if (!sala?.token) return '';
  const url = salaUrl(sala.token);
  const until = sala.until ? new Date(sala.until).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '';
  return `<div class="hx-sala${compact ? ' is-compact' : ''}" data-hx-sala>
    <span class="hx-sala-k">Enlace para los residentes${sala.grades?.length ? ` · ${esc(sala.grades.join(', '))}` : ''}</span>
    <code class="hx-sala-url" title="${esc(url)}">${esc(url.replace(/^https?:\/\//, ''))}</code>
    <span class="hx-sala-acts">
      <button type="button" class="nx-btn pri" data-hx-sala="copy">Copiar enlace</button>
      <button type="button" class="nx-btn" data-hx-sala="wa">WhatsApp</button>
      <button type="button" class="nx-btn" data-hx-sala="renew" title="Invalida el enlace anterior">Nuevo enlace</button>
    </span>
    <small>Vigente hasta las ${esc(until)} · solo con este enlace aparecen los grados R1–R4.</small>
  </div>`;
}

/* ======================= Marcado de la portada ======================= */
export function envivoHTML(rows, ex, { lanes = [], residentName = (id) => id, sala = null } = {}) {
  E.lanes = lanes.slice();
  const done = rows.filter((r) => r.state === 'entregado');
  const joined = rows.filter((r) => r.hasJoined).length;
  const online = rows.filter((r) => r.isOnline);
  const answering = rows.filter((r) => r.state === 'en_examen').length;
  const locked = rows.filter((r) => r.state === 'bloqueado_trampa').length;
  const exits = rows.reduce((a, r) => a + (r.strikes || 0), 0);
  const msgs = Array.isArray(ex.msgs) ? ex.msgs : [];
  const last = msgs[msgs.length - 1] || null;
  const live = lanes.length > 0 || ex.active;
  const scores = done.map((r) => r.scorePct).filter((s) => s != null);
  const prom = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const top3 = done.filter((r) => r.scorePct != null).sort((p, q) => q.scorePct - p.scorePct).slice(0, 3);
  const laneLabel = lanes.length ? lanes.join(' · ') : '—';
  const leadInk = GC[lanes[0]] || '#3f7a5c';

  // Consola: estado y pasos
  const end = ex.active && ex.startedAt ? ex.startedAt + (ex.durationMin || 20) * 60000 : 0;
  const leftS = end ? Math.max(0, Math.round((end - Date.now()) / 1000)) : 0;
  const clock = end ? `${Math.floor(leftS / 60)}:${String(leftS % 60).padStart(2, '0')}` : '—';
  const big = live ? 'En vivo' : ex.ended ? 'Cerrado' : ex.custom ? 'Listo' : 'En espera';
  const title = live ? `Examen de ${laneLabel} en curso` : ex.ended ? 'Sesión cerrada' : ex.custom ? `«${ex.custom.title}» está listo` : 'Aún no hay examen cargado';
  const sub = live ? `${ex.topicLabel || 'Examen'} · ${ex.questionCount || ex.custom?.count || '—'} preguntas · ${ex.durationMin || 20} min`
    : ex.ended ? `${done.length} entregados · revise resultados abajo`
      : ex.custom ? `${ex.custom.count} preguntas cargadas · elija grado y lance`
        : 'Suba el examen en Word, elija el grado y láncelo.';
  const st = (ok, now) => (ok ? 'is-ok' : now ? 'is-now' : '');
  const hasWord = Boolean(ex.custom) || live || ex.ended;
  const launched = live || ex.ended;
  const steps = [
    ['Subir Word', st(hasWord, !hasWord)],
    ['Elegir grado', st(launched, hasWord && !launched)],
    ['Lanzar', st(launched, false)],
    ['Vigilar', st(ex.ended && !live, live)],
    ['Calificar', st(false, ex.ended && !live)],
  ];
  const freeGrades = GRADES.filter((g) => !lanes.includes(g));

  // Medallones de conectados
  const medalsFrom = (online.length ? online : rows.filter((r) => r.hasJoined));
  const medals = medalsFrom.slice(0, 9).map((r, i) => `<button type="button" class="hx-medal${r.state === 'bloqueado_trampa' ? ' is-out' : ''}" style="--g:${GC[r.grade] || '#8a7a6c'};--d:${i}" data-bo-mirror="${esc(r.id)}" title="${esc(r.short || r.name)} · ver en vivo">${esc(initials(r))}</button>`).join('')
    + (medalsFrom.length > 9 ? `<span class="hx-medal is-more" style="--d:9">+${medalsFrom.length - 9}</span>` : '');

  const plate = (sec, d, ink, cls, inner) => `<article class="hx-plate hx-rv ${cls}" style="--d:${d};--g:${ink}" role="button" tabindex="0" data-bo-sec="${sec}">${inner}</article>`;
  const head = (n, t, s) => `<header class="hx-sec-h hx-rv"><i>${n}</i><h3>${t}</h3><em>${s}</em></header>`;

  return `<nav class="hx-hub" aria-label="Secciones del panel">
  <section class="hx-sec">${head('01', 'Preparar', 'Antes de empezar')}
    <div class="hx-row hx-prep">
      ${plate('consola', 1, leadInk, 'hx-console', `
        <img class="hx-art hx-liver" src="assets/atlas-higado.png" alt="" loading="lazy" decoding="async">
        <p class="hx-kick">Lám. I · Consola de examen</p>
        <h4>${esc(title)}</h4>
        <p class="hx-sub">${esc(sub)}</p>
        <div class="hx-status">
          ${sealSVG(live ? '· EXAMEN EN CURSO · HGR 72 · CIRUGÍA GENERAL ' : '· SALA DE ESPERA · HGR 72 · CIRUGÍA GENERAL ', live ? laneLabel : 'HGR', live ? '#8e2440' : '#8a7a6c')}
          <div><div class="hx-big" style="color:${live ? leadInk : '#8a7a6c'}">${big}</div>
            <p class="hx-sub">${live ? (freeGrades.length ? `${esc(freeGrades.join(', '))} libres para su propio examen.` : 'Los cuatro grados están en examen.') : 'Cada grado puede tener su propio examen al mismo tiempo.'}</p></div>
          <div class="hx-clock${end ? '' : ' is-idle'}"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" fill="none" stroke="rgb(90 60 40 / 12%)" stroke-width="2"/><circle data-hx-arc data-end="${end}" data-dur="${(ex.durationMin || 20) * 60000}" cx="22" cy="22" r="19" fill="none" stroke="#8e2440" stroke-width="2" stroke-linecap="round" pathLength="100" stroke-dasharray="${end ? ((leftS * 1000) / ((ex.durationMin || 20) * 60000) * 100).toFixed(1) : 0} 100"/></svg><b ${end ? `data-bo-clock="${end}"` : ''}>${clock}</b><small>restante</small></div>
        </div>
        <ol class="hx-steps">${steps.map(([t, c]) => `<li class="${c}">${t}</li>`).join('')}</ol>
        ${salaStripHTML(sala)}`)}
      ${plate('mensajes', 2, '#8e2440', 'hx-msg', `
        ${envelopeSVG('AH')}
        <p class="hx-kick">Lám. II · Correspondencia</p>
        <h4>${num('msgs', msgs.length)} ${msgs.length === 1 ? 'mensaje' : 'mensajes'}</h4>
        <p class="hx-sub">Un aviso a todos o una alerta a un residente; llega sellado a su pantalla.</p>
        <div class="hx-letter${last?.kind === 'alerta' ? ' is-alert' : ''}">«${esc(last ? last.text : 'Les quedan 10 minutos. Revisen sus respuestas antes de entregar.')}»
          <small>${last ? `${last.kind === 'alerta' ? 'Alerta' : 'Mensaje'} a ${esc(last.to === 'all' ? 'todos' : residentName(last.to))}${last.at ? ` · ${esc(new Date(last.at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }))}` : ''}` : 'Plantilla sugerida · se envía con un toque'}</small></div>
        <span class="hx-cta">Escribir aviso →</span>`)}
    </div>
  </section>
  <section class="hx-sec">${head('02', 'En vivo', 'Mientras contestan')}
    <div class="hx-row hx-live">
      ${plate('panorama', 3, leadInk, 'hx-pano', `
        <div class="hx-art hx-pano-art">${inkMark('chart', { size: 150, cls: 'hx-org' })}</div>
        <p class="hx-kick">Lám. III · Vista panorámica</p>
        <h4>${rows.length} residentes · ${live ? `núcleo ${esc(laneLabel)}` : 'sala de espera'}</h4>
        <p class="hx-sub">Cada residente es un átomo: late si contesta, cada respuesta viaja al núcleo y una salida rompe el enlace en rojo. Toque un átomo para verlo en vivo.</p>
        <div class="hx-net-wrap"><span data-hx-slot="net"></span><div class="hx-tip" data-hx-tip></div>
          <div class="hx-legend">${GRADES.filter((g) => rows.some((r) => r.grade === g)).map((g) => `<span style="--c:${GC[g]}">${g}</span>`).join('')}<span style="--c:#b3263e">bloqueado</span><span class="is-ring" style="--c:#b08a3e">entregó</span></div>
        </div>
        <div class="hx-callouts">
          <div style="--g:${leadInk}">${num('ans', answering)}<span>contestando ahora</span></div>
          <div style="--g:#3d5f86">${num('conn', online.length)}<span>conectados de ${rows.length}</span></div>
          <div style="--g:#a8741a">${num('done', done.length)}<span>entregaron</span></div>
          <div class="${locked ? 'is-hot' : ''}" style="--g:#8a7a6c">${num('locked', locked)}<span>${locked === 1 ? 'bloqueado' : 'bloqueados'}</span></div>
        </div>`)}
      <div class="hx-stack">
        ${plate('vigilancia', 4, '#b3263e', `hx-vig${locked || exits ? ' is-hot' : ''}`, `
          <p class="hx-kick">Lám. IV · Vigilancia</p>
          <h4>Pulso del examen</h4>
          <span data-hx-slot="ecg"></span>
          <div class="hx-vig-n">${num('exits', exits)}<span>${exits === 1 ? 'salida de pantalla' : 'salidas de pantalla'}${locked ? ` · <strong>${locked} por desbloquear</strong>` : ' · cada pico es un evento'}</span></div>`)}
        ${plate('progreso', 5, leadInk, 'hx-prog', `
          <p class="hx-kick">Lám. V · Progreso</p>
          <h4>Vasos de tinta</h4>
          ${vesselsSVG(rows)}
          <p class="hx-sub">Cada hilo se llena conforme contesta.</p>`)}
        ${plate('perfiles', 6, '#3d5f86', 'hx-res', `
          <p class="hx-kick">Lám. VI · Residentes</p>
          <h4>${num('joined', joined)} de ${rows.length} han entrado</h4>
          <div class="hx-medals">${medals || '<span class="hx-sub">Nadie ha entrado todavía.</span>'}</div>`)}
      </div>
    </div>
  </section>
  <section class="hx-sec">${head('03', 'Resultados', 'Al terminar')}
    <div class="hx-row hx-results">
      ${plate('stats', 7, '#8e2440', 'hx-stats', `
        <p class="hx-kick">Lám. VII · Estadísticas</p>
        <h4>Distribución de calificaciones</h4>
        <p class="hx-sub">${scores.length ? `${scores.length} ${scores.length === 1 ? 'entregado' : 'entregados'} · ${esc(ex.topicLabel || 'examen actual')}` : 'Aparecerá cuando entreguen; esta es una figura de muestra.'}</p>
        <div class="hx-avg">${prom != null ? `${num('prom', prom)}<small>%</small>` : '<b class="hx-num">—</b>'}<span>promedio</span></div>
        ${histSVG(scores)}`)}
      ${plate('ranking', 8, '#a8741a', 'hx-rank', `
        <p class="hx-kick">Lám. VIII · Ranking</p>
        <h4>${top3.length ? 'Podio del grupo' : 'Podio por decidir'}</h4>
        ${podiumSVG(top3)}`)}
    </div>
  </section>
</nav>`;
}

/* ======================= Montaje tras cada redibujado ======================= */
export function envivoMount(root, rows) {
  const hub = root.querySelector('.hx-hub');
  if (!hub) { if (E.raf) cancelAnimationFrame(E.raf); E.raf = 0; return; }
  ensureCanvas();
  // Reinsertar las piezas vivas en sus huecos
  hub.querySelector('[data-hx-slot="net"]')?.replaceWith(E.canvas);
  hub.querySelector('[data-hx-slot="ecg"]')?.replaceWith(E.ecg);
  E.tip = hub.querySelector('[data-hx-tip]');
  E.hover = null;
  delete E.canvas.dataset.boMirror;

  // Diferencias con el tablero anterior: partículas y destellos
  const prev = E.prev;
  E.prev = new Map(rows.map((r) => [r.id, { answered: r.answered || 0, strikes: r.strikes || 0, state: r.state }]));
  E.rows = rows;
  layout();
  if (prev) {
    for (const r of rows) {
      const p = prev.get(r.id);
      if (!p) continue;
      if ((r.answered || 0) > p.answered && E.lanes.includes(r.grade)) {
        for (let k = 0; k < Math.min(3, r.answered - p.answered); k++) E.parts.push({ id: r.id, g: r.grade, t: -k * 0.25 });
      }
      if ((r.strikes || 0) > p.strikes || (r.state === 'bloqueado_trampa' && p.state !== 'bloqueado_trampa')) {
        E.flashes.push({ id: r.id, t: 0 });
        E.spikes.push(E.x0 + 380);
      }
    }
  }

  // Números: ruedan solo si cambiaron
  hub.querySelectorAll('[data-hx-num]').forEach((el) => {
    const k = el.dataset.hxNum, v = el.textContent;
    if (E.nums.has(k) && E.nums.get(k) !== v) el.classList.add('is-roll');
    E.nums.set(k, v);
  });

  // Teclado: las láminas son botones
  hub.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.hx-plate[data-bo-sec]')) { e.preventDefault(); e.target.click(); }
  });

  if (!E.raf) E.raf = requestAnimationFrame(frame);
}
