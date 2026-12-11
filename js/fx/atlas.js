/* ==========================================================================
   Anfiteatro · Atlas anatómico
   Láminas de órganos en SVG (volumen, trama de grabado y rótulos a, b, c)
   que se trazan solas, giran en 3D y laten o respiran. El panel de la Dra.
   se redibuja cada pocos segundos: el giro conserva su fase con un retraso
   negativo calculado del reloj y el trazo solo corre la primera vez que
   aparece cada lámina, así el refresco no reinicia nada.
   ========================================================================== */
let uid = 0;
const drawn = new Set();

const INK = '#3a1c18';
const tube = (d, w, base, dark, hi, extra = '') => `
  <path class="vol" d="${d}" stroke="${dark}" stroke-width="${w + 4}"/>
  <path class="vol" d="${d}" stroke="${base}" stroke-width="${w}"/>
  <path class="vol" d="${d}" stroke="${hi}" stroke-width="${Math.max(2, w * 0.28)}" opacity=".55" transform="translate(-${w * 0.14},-${w * 0.14})"/>
  ${extra}
  <path class="ln" pathLength="1" d="${d}" stroke="${INK}" stroke-width=".9"/>`;
const body = (i, d) => `
  <path class="vol" d="${d}" fill="url(#ax-sh${i})"/>
  <path class="vol ax-sss" d="${d}" fill="url(#ax-ss${i})"/>
  <path class="vol ax-hatch" d="${d}" fill="url(#ax-ht${i})" mask="url(#ax-mk${i})"/>
  <path class="ln" pathLength="1" d="${d}" stroke="${INK}" stroke-width="1.1"/>`;
const lab = (x1, y1, x2, y2, l) => `<g class="lab"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width=".6"/><circle cx="${x1}" cy="${y1}" r="1.6" fill="${INK}"/><text x="${x2 + (x2 >= x1 ? 3 : -3)}" y="${y2 + 4}" text-anchor="${x2 >= x1 ? 'start' : 'end'}">${l}</text></g>`;

const PINK = ['#c98a7f', '#6d3330', '#f2d4cb'];
const RED = ['#b5525a', '#5a1a24', '#f2c7c9'];
const BLUE = ['#5f6f93', '#2c3550', '#c9d2e6'];
const AIR = ['#e2c7b7', '#7a5a4a', '#ffffff'];

export const ORGANS = {
  estomago: { t: 'Estómago', n: 'IV', c: '#c98a7f', a: 'breathe', draw: (i) => `
    ${tube('M66 34 C66 22 70 12 74 2', 13, ...PINK)}
    ${body(i, 'M70 30 C60 30 56 42 60 54 C64 68 58 86 54 106 C48 138 66 170 104 174 C136 177 162 160 170 138 C176 120 166 106 152 110 C140 114 134 130 116 132 C98 134 90 118 92 100 C94 80 98 62 92 46 C88 36 80 30 70 30 Z')}
    ${tube('M168 128 C180 130 188 142 188 158', 12, ...PINK)}
    <g stroke="#7a3a35" stroke-width=".8" opacity=".7"><path class="ln" pathLength="1" d="M72 70 C70 100 78 140 104 156"/><path class="ln" pathLength="1" d="M80 64 C80 96 88 128 112 144"/><path class="ln" pathLength="1" d="M66 96 C64 124 80 156 112 164"/></g>
    ${lab(94, 40, 120, 18, 'a')}${lab(150, 150, 176, 176, 'b')}` },
  colon: { t: 'Colon y apéndice', n: 'VII', c: '#c07a6c', a: 'breathe', draw: () => {
    const d = 'M52 158 L50 72 C50 52 60 46 78 50 C98 56 110 58 128 52 C144 46 154 50 154 68 L154 138 C154 158 138 158 122 160 C106 162 102 172 100 188';
    return `
    <path class="vol" d="M84 92 C96 80 112 96 104 106 C96 116 112 128 120 118 C128 108 114 98 124 90" stroke="#e7c2b5" stroke-width="9" opacity=".55"/>
    ${tube(d, 22, '#c07a6c', '#6a2a2c', '#f0cfc4', `<path class="vol haus" d="${d}" stroke="#5e2228" stroke-width="22" stroke-dasharray="1.6 9" opacity=".4"/>`)}
    ${tube('M52 166 C50 178 42 184 34 178', 6, '#b8665a', '#5e2228', '#f0cfc4')}
    ${lab(36, 180, 14, 196, 'a')}${lab(100, 52, 102, 22, 'b')}${lab(154, 100, 184, 96, 'c')}`; } },
  corazon: { t: 'Corazón', n: 'II', c: '#b5525a', a: 'beat', draw: (i) => `
    ${tube('M70 70 L66 26', 14, ...BLUE)}
    ${tube('M94 66 C90 40 100 22 120 22 C140 22 148 36 148 54', 16, ...RED)}
    ${tube('M112 68 C114 52 122 46 134 44', 12, '#6a7aa3', '#2c3550', '#c9d2e6')}
    ${body(i, 'M100 184 C70 162 36 132 38 96 C40 70 60 56 82 60 C92 62 98 70 100 78 C104 64 116 56 132 58 C158 62 168 88 162 112 C156 138 128 162 100 184 Z')}
    <g stroke="#7a1f2b" stroke-width="2.2" opacity=".8"><path class="ln" pathLength="1" d="M98 82 C94 110 98 140 102 172"/><path class="ln" pathLength="1" d="M98 104 C84 112 70 116 58 112"/><path class="ln" pathLength="1" d="M100 128 C116 132 130 128 144 118"/></g>
    ${lab(148, 40, 176, 26, 'a')}${lab(56, 120, 22, 140, 'b')}` },
  pulmones: { t: 'Pulmones', n: 'III', c: '#c98d8c', a: 'breathe', draw: (i) => `
    ${tube('M100 4 L100 50', 12, ...AIR, '<path class="vol" d="M100 6 L100 48" stroke="#7a5a4a" stroke-width="12" stroke-dasharray="1.4 5" opacity=".45"/>')}
    ${tube('M100 50 C94 60 88 64 80 72', 8, ...AIR)}${tube('M100 50 C106 60 112 64 120 72', 8, ...AIR)}
    ${body(i, 'M88 40 C68 30 38 50 30 92 C22 132 28 168 50 172 C68 174 82 162 88 142 C92 112 94 70 88 40 Z')}
    ${body(i, 'M112 40 C132 30 162 50 170 92 C178 132 172 168 150 172 C132 174 116 162 112 146 C116 134 118 124 112 116 C110 90 106 64 112 40 Z')}
    <g stroke="#6d3a3a" stroke-width=".9" opacity=".7"><path class="ln" pathLength="1" d="M36 112 C54 104 70 96 86 78"/><path class="ln" pathLength="1" d="M44 140 C58 132 72 126 88 118"/><path class="ln" pathLength="1" d="M168 118 C150 112 132 100 116 80"/></g>
    ${lab(30, 92, 8, 70, 'a')}${lab(100, 20, 130, 10, 'b')}` },
  pancreas: { t: 'Páncreas y duodeno', n: 'IX', c: '#d9a77a', a: 'breathe', draw: (i) => `
    ${tube('M66 46 C44 54 34 90 40 122 C46 152 70 162 92 152', 18, ...PINK)}
    ${body(i, 'M64 98 C70 82 90 78 110 82 C130 86 150 78 170 70 C182 66 188 74 182 82 C170 98 142 104 120 106 C98 108 82 118 66 114 C58 110 60 102 64 98 Z')}
    <g class="vol" fill="#a8741a" opacity=".35">${Array.from({ length: 22 }, (_, k) => `<circle cx="${72 + k * 5}" cy="${96 - k * 0.9 + (k % 3)}" r="1.4"/>`).join('')}</g>
    ${tube('M100 60 C104 74 104 86 100 96', 4, '#6f9a6a', '#2f4d2c', '#d8ecd2')}
    ${lab(176, 74, 192, 50, 'a')}${lab(40, 120, 12, 136, 'b')}` },
  rinon: { t: 'Riñón', n: 'XI', c: '#a8524e', a: 'breathe', draw: (i) => `
    ${body(i, 'M118 28 C78 24 54 60 56 100 C58 142 82 178 118 174 C146 170 152 150 140 136 C130 124 128 112 132 100 C136 88 136 76 144 66 C156 50 146 30 118 28 Z')}
    <path class="ln" pathLength="1" d="M112 44 C84 46 72 74 72 100 C72 130 88 158 114 158" stroke="#5e1f22" stroke-width=".9" opacity=".6"/>
    ${tube('M136 92 C152 88 168 84 186 84', 7, ...RED)}
    ${tube('M134 108 C152 110 168 112 186 114', 8, ...BLUE)}
    ${tube('M132 122 C142 142 146 168 148 198', 5, ...AIR)}
    ${lab(186, 84, 192, 60, 'a')}${lab(148, 190, 176, 196, 'b')}` },
};

// Fase continua: el giro y el latido siguen donde iban aunque se redibuje.
const phase = (ms) => `-${((Date.now() % ms) / 1000).toFixed(2)}s`;

export function organ(key, { size = 140, cap = true, cls = '', label = true } = {}) {
  const o = ORGANS[key];
  if (!o) return '';
  const i = ++uid;
  const fresh = !drawn.has(`${key}:${cls}`);
  drawn.add(`${key}:${cls}`);
  // Volumen realista: degradado de tejido, dispersión bajo la superficie y una luz con
  // relieve (ruido fractal → mapa de alturas → luz difusa + brillo especular húmedo).
  const defs = `<defs>
    <radialGradient id="ax-sh${i}" cx="34%" cy="28%" r="85%"><stop offset="0" stop-color="#fff1ea"/><stop offset=".16" stop-color="${o.c}" stop-opacity=".92"/><stop offset=".55" stop-color="${o.c}"/><stop offset=".86" stop-color="#5a1c22"/><stop offset="1" stop-color="#2a0c10"/></radialGradient>
    <radialGradient id="ax-ss${i}" cx="70%" cy="78%" r="55%"><stop offset="0" stop-color="#ff9a8a" stop-opacity=".35"/><stop offset="1" stop-color="#ff9a8a" stop-opacity="0"/></radialGradient>
    <pattern id="ax-ht${i}" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><line x1="0" y1="0" x2="0" y2="3.2" stroke="#2a1210" stroke-width=".6"/></pattern>
    <linearGradient id="ax-mg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset=".45" stop-color="#000"/><stop offset="1" stop-color="#555"/></linearGradient>
    <mask id="ax-mk${i}"><rect width="200" height="200" fill="url(#ax-mg${i})"/></mask>
    <filter id="ax-fx${i}" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".055 .07" numOctaves="3" seed="${7 + (i % 5)}" result="tex"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="9" result="dome"/>
      <feComposite in="tex" in2="dome" operator="arithmetic" k1=".3" k2="0" k3="1" k4="0" result="relief"/>
      <feDiffuseLighting in="relief" surfaceScale="9" diffuseConstant="1" lighting-color="#fff" result="diff"><feDistantLight azimuth="225" elevation="48"/></feDiffuseLighting>
      <feComposite in="SourceGraphic" in2="diff" operator="arithmetic" k1="1.18" k2="0" k3="0" k4="0" result="lit"/>
      <feSpecularLighting in="relief" surfaceScale="10" specularConstant="1.1" specularExponent="26" lighting-color="#fff6f0" result="spec"><fePointLight x="40" y="20" z="140"/></feSpecularLighting>
      <feComposite in="spec" in2="SourceAlpha" operator="in" result="wet"/>
      <feComposite in="wet" in2="lit" operator="arithmetic" k1="0" k2=".65" k3="1" k4="0" result="shine"/>
      <feComposite in="shine" in2="SourceAlpha" operator="in"/>
    </filter>
  </defs>`;
  return `<figure class="ax-org ${fresh ? 'is-fresh' : ''} ax-${o.a} ${label ? '' : 'no-lab'} ${cls}" style="--s:${size}px" aria-hidden="true">
    <div class="ax-tilt"><div class="ax-spin" style="animation-delay:${phase(9000)}">
      <svg viewBox="0 0 200 200" fill="none" stroke-linecap="round" stroke-linejoin="round" focusable="false">${defs}<g class="ax-body" style="animation-delay:${phase(o.a === 'beat' ? 1150 : 4600)}"><g class="ax-real" filter="url(#ax-fx${i})">${o.draw(i)}</g></g></svg>
    </div><i class="ax-shadow" style="animation-delay:${phase(9000)}"></i></div>
    ${cap ? `<figcaption><em>Lám. ${o.n}</em> ${o.t}</figcaption>` : ''}
  </figure>`;
}

// Grabado del hígado (imagen) para portadas y la bienvenida de la Dra.
export const liverPlate = (cls = '') => `<img class="ax-engr ${cls}" src="assets/atlas-higado.png" alt="" aria-hidden="true" decoding="async">`;

// Anillo de proporción (dato real, sin inventar historia)
export function inkRing(value, max, color = '#8e2440') {
  const pct = max ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return `<svg class="ax-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" pathLength="100"/><circle class="is-fill" cx="22" cy="22" r="18" pathLength="100" style="stroke:${color}" stroke-dasharray="${pct} 100"/></svg>`;
}

// Inclinación con el mouse: todas las láminas siguen el puntero.
let tiltOn = false;
export function enableAtlasTilt() {
  if (tiltOn || typeof window === 'undefined') return;
  tiltOn = true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  let raf = 0;
  window.addEventListener('pointermove', (e) => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const root = document.documentElement;
      root.style.setProperty('--ax-mx', ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
      root.style.setProperty('--ax-my', ((e.clientY / innerHeight) * 2 - 1).toFixed(3));
    });
  }, { passive: true });
}

/* ---------- Trazos de tinta (reemplazan a los órganos 3D) ----------
   Íconos de línea que se dibujan solos al aparecer. Solo stroke-dasharray:
   ligeros, sin filtros de luz. */
const INK_PATHS = {
  exam: '<rect x="14" y="8" width="36" height="48" rx="4"/><path d="M22 20h20M22 30h14M22 40h18"/><path d="m40 31 3 3 6-7" class="ink-hot"/><path d="m40 42 3 3 6-7" class="ink-hot"/>',
  folder: '<path d="M8 18h18l5 6h25v28H8z"/><path d="M16 44l8-9 7 6 9-12 8 7" class="ink-hot"/>',
  chart: '<path d="M10 52V12M10 52h46"/><path d="M16 42l10-12 9 7 12-18 7 6" class="ink-hot"/>',
};
export function inkMark(kind, { size = 120, cls = '' } = {}) {
  const p = INK_PATHS[kind] || INK_PATHS.exam;
  return `<svg class="ink-mark ${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p.replace(/<(path|rect|circle)/g, '<$1 pathLength="1"')}</svg>`;
}
/* Sello de tinta por grado: anillos que se dibujan y el grado (o iniciales) al centro */
const SEAL_INK = { R1: 'var(--g-r1, #3d5f86)', R2: 'var(--g-r2, #3f7a5c)', R3: 'var(--g-r3, #a8741a)', R4: 'var(--g-r4, #8e2440)' };
export function gradeSeal(grade, { size = 120, text = '', cls = '' } = {}) {
  const c = SEAL_INK[grade] || '#8e2440';
  return `<svg class="ink-seal ${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true" style="--seal:${c}">
    <circle cx="50" cy="50" r="46" pathLength="1" class="ink-s1"/>
    <circle cx="50" cy="50" r="39" pathLength="1" class="ink-s2"/>
    <circle cx="50" cy="50" r="42.5" pathLength="1" class="ink-s3"/>
    <text x="50" y="57" text-anchor="middle">${String(text || grade || '').slice(0, 3)}</text>
  </svg>`;
}
