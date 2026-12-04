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
    <div class="nx-boxes">${'<i></i>'.repeat(12)}</div>
    <i class="nx-room-floor"></i>
    <i class="nx-grain"></i>
    <i class="nx-vig"></i>`;
  document.body.prepend(room);

  const sync = () => {
    const on = NX_SECTIONS.has(document.body.dataset.section) || /^#\/adscrito/.test(location.hash) || document.body.classList.contains('is-exam-locked')
      || Boolean(document.querySelector('#boot-gate, .bo-lockdown, .bo-closed, .bo-dentry'));
    document.documentElement.classList.toggle('nx-panel', /^#\/adscrito/.test(location.hash));
    document.documentElement.classList.toggle('nx-on', on);
  };
  sync();
  window.addEventListener('hashchange', sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-section', 'class'], childList: true });
}
