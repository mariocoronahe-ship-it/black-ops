/* ==========================================================================
   Anfiteatro · Negatoscopio
   Sala de control: pared de monitores desenfocada al fondo, red neuronal
   viva (la de CALOT) que toma el color del grado, grano y viñeta.
   Una sola capa fija para todas las pantallas de Anfiteatro: portada,
   sala de espera, examen y panel de la Dra.
   Se activa sola según body[data-section].
   ========================================================================== */
import { mountNeural } from './bo-neural.js?v=20261206a';

// Atlas anatómico: fondo de papel, sin la red neuronal de neón.
const ATLAS = true;

const NX_SECTIONS = new Set(['portada', 'espera', 'adscrito']);
const GRADE_RGB = {
  R1: '77, 163, 255',
  R2: '47, 245, 168',
  R3: '255, 194, 61',
  R4: '255, 45, 85',
};
const DEFAULT_RGB = '255, 31, 61';

function currentGrade() {
  const el = document.querySelector('#bo-lockdown-root[data-g], .nx-wait[data-g], .nx-stage[data-g]:not([hidden]), .nx-rstage[data-g]');
  return el?.dataset.g || '';
}

// Fondo ligero: líneas de grabado (curvas de nivel) que se desplazan muy despacio.
// Solo trazos SVG animados con transform y stroke-dashoffset: nada de filtros.
function inkContours() {
  const lines = Array.from({ length: 9 }, (_, i) => {
    const y = 80 + i * 92;
    const a = 26 + (i % 3) * 12;
    return `<path d="M-40 ${y} C 220 ${y - a}, 420 ${y + a}, 720 ${y} S 1220 ${y - a}, 1480 ${y + a / 2}" style="--k:${i}"/>`;
  }).join('');
  return `<svg class="anf-ink" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g class="anf-ink-a">${lines}</g>
    <g class="anf-ink-b"><circle cx="1180" cy="210" r="120"/><circle cx="1180" cy="210" r="168"/><circle cx="1180" cy="210" r="222"/><circle cx="230" cy="760" r="90"/><circle cx="230" cy="760" r="140"/></g>
  </svg>`;
}

export function mountNxRoom() {
  if (document.querySelector('.nx-room')) return;
  const room = document.createElement('div');
  room.className = 'nx-room';
  room.setAttribute('aria-hidden', 'true');
  room.innerHTML = `
    <i class="nx-room-bg"></i>
    <div class="nx-boxes">${'<i></i>'.repeat(12)}</div>
    <canvas class="nx-neural"></canvas>
    ${ATLAS ? inkContours() : ''}
    <i class="nx-room-floor"></i>
    <i class="nx-grain"></i>
    <i class="nx-vig"></i>`;
  document.body.prepend(room);

  let neural = null;
  let rgb = '';
  const syncNeural = (on) => {
    if (!on) { neural?.stop(); neural = null; rgb = ''; return; }
    const next = GRADE_RGB[currentGrade()] || DEFAULT_RGB;
    if (!neural) {
      neural = mountNeural(room.querySelector('.nx-neural'), { rgb: next, density: 0.85, focus: { x: 0.5, y: 0.32 } });
    } else if (next !== rgb) {
      neural.setColor(next);
    }
    rgb = next;
  };

  const sync = () => {
    const on = NX_SECTIONS.has(document.body.dataset.section) || /^#\/adscrito/.test(location.hash) || document.body.classList.contains('is-exam-locked')
      || Boolean(document.querySelector('#boot-gate, .bo-lockdown, .bo-closed, .bo-dentry'));
    document.documentElement.classList.toggle('nx-panel', /^#\/adscrito/.test(location.hash));
    document.documentElement.classList.toggle('nx-on', on);
    syncNeural(on && !ATLAS);
    // (Ya no se inclinan las piezas con el mouse: recalculaba estilos de toda la página en cada movimiento.)
  };
  sync();
  window.addEventListener('hashchange', sync);
  // La lista de residentes y la credencial cambian dentro del portal: revisa el color tras cada toque.
  document.addEventListener('click', () => setTimeout(sync, 420), true);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-section', 'class'], childList: true });
}
