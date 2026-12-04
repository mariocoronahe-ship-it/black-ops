/* ==========================================================================
   Black Ops · Negatoscopio
   Sala de control: pared de monitores desenfocada al fondo,
   barrido de pantalla, grano y viñeta. Una sola capa fija para todas las pantallas
   de Black Ops: portada, sala de espera, examen y panel de la Dra.
   Se activa sola según body[data-section].
   ========================================================================== */

const NX_SECTIONS = new Set(['portada', 'espera', 'adscrito']);

export function mountNxRoom() {
  if (document.querySelector('.nx-room')) return;
  const room = document.createElement('div');
  room.className = 'nx-room';
  room.setAttribute('aria-hidden', 'true');
  room.innerHTML = `
    <i class="nx-room-bg"></i>
    <i class="nx-aurora"></i>
    <div class="nx-boxes">${'<i></i>'.repeat(12)}</div>
    <i class="nx-room-floor"></i>
    <i class="nx-scan"></i>
    <div class="nx-motes">${Array.from({ length: 22 }, (_, k) => `<i style="--x:${(k * 37) % 100}%;--d:${14 + (k * 7) % 16}s;--dl:${-(k * 3.1) % 20}s;--s:${2 + (k % 3)}px"></i>`).join('')}</div>
    <i class="nx-grain"></i>
    <i class="nx-vig"></i>`;
  document.body.prepend(room);

  const sync = () => {
    const on = NX_SECTIONS.has(document.body.dataset.section) || /^#\/adscrito/.test(location.hash) || Boolean(document.getElementById('boot-gate'));
    document.documentElement.classList.toggle('nx-panel', /^#\/adscrito/.test(location.hash));
    document.documentElement.classList.toggle('nx-on', on);
  };
  sync();
  window.addEventListener('hashchange', sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-section'], childList: true });
}

/** Silueta de tórax en rayos X (costillas y columna) para fondos decorativos. */
export const NX_XRAY = `<svg class="nx-xray" viewBox="0 0 300 300" aria-hidden="true" fill="none" stroke="#dff0ff" stroke-width="3" stroke-linecap="round">
  <path d="M150 30 V270" stroke-width="7" opacity=".7"/>
  ${[0, 1, 2, 3, 4, 5, 6].map((k) => `<path d="M146 ${70 + k * 26} C ${110 - k * 4} ${60 + k * 26}, ${70 - k * 3} ${78 + k * 28}, ${62 - k * 2} ${112 + k * 28}"/><path d="M154 ${70 + k * 26} C ${190 + k * 4} ${60 + k * 26}, ${230 + k * 3} ${78 + k * 28}, ${238 + k * 2} ${112 + k * 28}"/>`).join('')}
  <path d="M80 52 Q150 30 220 52" stroke-width="5"/>
</svg>`;

/** Colores de grado (los mismos en toda la app). */
export const NX_GRADE = { R1: '#5aa2ff', R2: '#2fd39a', R3: '#f5b631', R4: '#ff3d55' };
