import { boSfx } from './bo-sfx.js?v=20261205g';
import { ALL_RESIDENTS } from '../perfil.js?v=20261205g';

export function playDocenteEntry({ onReveal } = {}) {
  document.querySelector('.bo-dentry')?.remove();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const entry = document.createElement('div');
  entry.className = 'bo-dentry';
  entry.setAttribute('role', 'dialog');
  entry.setAttribute('aria-modal', 'true');
  entry.setAttribute('aria-label', 'Acceso al panel docente');
  entry.innerHTML = `
    <div class="nx-entry-curtains" aria-hidden="true"></div>
    <div class="nx-film nx-entry-content">
      <span class="nx-lbl">HGR 72 · Coordinación docente</span>
      <span class="nx-mono nx-halo" aria-hidden="true">AH</span>
      <h2>Bienvenida, Dra. Araceli Hernández</h2>
      <p class="nx-lbl">${ALL_RESIDENTS.length} residentes · R1–R4</p>
      <button class="nx-btn" type="button">Omitir entrada</button>
    </div>`;
  let timer;
  const openedAt = performance.now();
  const finish = () => {
    clearTimeout(timer);
    if (!entry.isConnected || entry.classList.contains('is-out')) return;
    entry.classList.add('is-out');
    onReveal?.();
    if (reduced) entry.remove();
    else setTimeout(() => entry.remove(), 420);
  };
  entry.addEventListener('click', (e) => {
    if (e.target.closest('button') || performance.now() - openedAt > 420) finish();
  });
  entry.addEventListener('keydown', (e) => { if (e.key === 'Escape') finish(); });
  document.body.appendChild(entry);
  entry.querySelector('button').focus({ preventScroll: true });
  boSfx('granted');
  timer = setTimeout(finish, reduced ? 0 : 2700);
}
