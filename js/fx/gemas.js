/* Anfiteatro · Gemas por grado (SVG facetado, sin imágenes)
   R1 zafiro en gota · R2 esmeralda · R3 topacio brillante · R4 rubí hexagonal.
   Cada faceta toma un tono según hacia dónde «mira» (luz desde arriba a la izquierda). */

export const GEMA = {
  R1: { h: 214, s: 92, a: '#2c3ee0', b: '#22c3ff', name: 'Zafiro' },
  R2: { h: 152, s: 72, a: '#0b7a5e', b: '#36e0a0', name: 'Esmeralda' },
  R3: { h: 36, s: 96, a: '#f2780c', b: '#f5486a', name: 'Topacio' },
  R4: { h: 346, s: 82, a: '#c2124a', b: '#a24bf2', name: 'Rubí' },
};

const P = (pts) => pts.map((p) => p.join(',')).join(' ');
// tono de una faceta: más clara la que mira hacia la luz
function tono(g, pts, base = 0) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const ang = Math.atan2(cy - 50, cx - 50);
  const luz = 0.5 + 0.5 * Math.cos(ang - (-2.3)); // luz arriba-izquierda
  const l = Math.round(26 + luz * 44 + base);
  return `hsl(${g.h} ${g.s}% ${Math.max(14, Math.min(88, l))}%)`;
}

// Bandas entre un contorno y un contorno interior (corte en escalera / cojín)
function bandas(g, ext, int) {
  const out = [];
  for (let i = 0; i < ext.length; i++) {
    const j = (i + 1) % ext.length;
    const q = [ext[i], ext[j], int[j], int[i]];
    out.push(`<polygon points="${P(q)}" fill="${tono(g, q)}"/>`);
  }
  return out.join('');
}

const FORMAS = {
  // gota (pera)
  R1: () => {
    const ext = [[50, 2], [74, 28], [84, 56], [74, 84], [50, 98], [26, 84], [16, 56], [26, 28]];
    const int = [[50, 22], [64, 38], [68, 58], [62, 76], [50, 82], [38, 76], [32, 58], [36, 38]];
    return { ext, int };
  },
  // esmeralda (octágono en escalera)
  R2: () => {
    const ext = [[30, 4], [70, 4], [86, 20], [86, 80], [70, 96], [30, 96], [14, 80], [14, 20]];
    const int = [[37, 20], [63, 20], [71, 28], [71, 72], [63, 80], [37, 80], [29, 72], [29, 28]];
    return { ext, int };
  },
  // rubí hexagonal
  R4: () => {
    const ext = [[28, 8], [72, 8], [96, 50], [72, 92], [28, 92], [4, 50]];
    const int = [[39, 28], [61, 28], [73, 50], [61, 72], [39, 72], [27, 50]];
    return { ext, int };
  },
};

function brillante(g, id) {
  // vista lateral de un brillante: corona arriba, pabellón abajo
  const cor = [
    [[18, 14], [34, 34], [2, 34]], [[18, 14], [50, 14], [34, 34]], [[50, 14], [66, 34], [34, 34]],
    [[50, 14], [82, 14], [66, 34]], [[82, 14], [98, 34], [66, 34]],
  ];
  const pab = [[[2, 34], [34, 34], [50, 92]], [[34, 34], [66, 34], [50, 92]], [[66, 34], [98, 34], [50, 92]]];
  const f = (t, b) => `<polygon points="${P(t)}" fill="${tono(g, t, b)}"/>`;
  return `${cor.map((t, i) => f(t, i === 2 ? 22 : 10)).join('')}${pab.map((t, i) => f(t, i === 1 ? 4 : -6)).join('')}
    <polygon points="34,34 66,34 50,92" fill="url(#gm-sh-${id})"/>`;
}

let seq = 0;
/** @param {'R1'|'R2'|'R3'|'R4'} grade  @param {number} size px */
export function gemaSVG(grade, size = 64, cls = '') {
  const g = GEMA[grade] || GEMA.R1;
  const id = `${grade}${++seq}`;
  let cuerpo;
  if (grade === 'R3') cuerpo = brillante(g, id);
  else {
    const { ext, int } = FORMAS[grade]();
    cuerpo = `${bandas(g, ext, int)}<polygon points="${P(int)}" fill="url(#gm-t-${id})"/><polygon points="${P(int)}" fill="url(#gm-sh-${id})"/>`;
  }
  return `<svg class="gm-gem ${cls}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="gm-t-${id}" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="hsl(${g.h} ${g.s}% 92%)"/><stop offset=".45" stop-color="hsl(${g.h} ${g.s}% 66%)"/><stop offset="1" stop-color="hsl(${g.h} ${g.s}% 40%)"/></radialGradient>
      <linearGradient id="gm-sh-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs>
    <g stroke="hsl(${g.h} ${g.s}% 88% / .35)" stroke-width=".7" stroke-linejoin="round">${cuerpo}</g>
  </svg>`;
}

/** Variables CSS de la tarjeta según el grado */
export const gemaVars = (grade) => { const g = GEMA[grade] || GEMA.R1; return `--gm-a:${g.a};--gm-b:${g.b};--gm-h:${g.h}`; };
