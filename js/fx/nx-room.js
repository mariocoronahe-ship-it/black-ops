/* ==========================================================================
   Anfiteatro · Negatoscopio
   Sala de control: pared de monitores desenfocada al fondo, red neuronal
   viva (la de CALOT) que toma el color del grado, grano y viñeta.
   Una sola capa fija para todas las pantallas de Anfiteatro: portada,
   sala de espera, examen y panel de la Dra.
   Se activa sola según body[data-section].
   ========================================================================== */
import { mountNeural } from './bo-neural.js?v=20261209a';
import { enableAtlasTilt, organ } from './atlas.js?v=20261209a';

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

export function mountNxRoom() {
  if (document.querySelector('.nx-room')) return;
  const room = document.createElement('div');
  room.className = 'nx-room';
  room.setAttribute('aria-hidden', 'true');
  room.innerHTML = `
    <i class="nx-room-bg"></i>
    <div class="nx-boxes">${'<i></i>'.repeat(12)}</div>
    <canvas class="nx-neural"></canvas>
    ${ATLAS ? `<div class="ax-floats">${[['corazon', 96], ['pulmones', 120], ['estomago', 84], ['colon', 110], ['rinon', 70], ['pancreas', 92]].map(([k, z], i) => `<span class="ax-float f${i}">${organ(k, { size: z, cap: false, label: false, cls: 'ax-floater' })}</span>`).join('')}</div>` : ''}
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
    if (on && ATLAS) enableAtlasTilt();
  };
  sync();
  window.addEventListener('hashchange', sync);
  // La lista de residentes y la credencial cambian dentro del portal: revisa el color tras cada toque.
  document.addEventListener('click', () => setTimeout(sync, 420), true);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-section', 'class'], childList: true });
}
