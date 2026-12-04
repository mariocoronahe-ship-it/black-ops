/* ==========================================================================
   Anfiteatro · Barra superior sencilla del panel de la Dra.
   Solo lo indispensable: logo, Módulos, Sonido, Claro/Oscuro y Cerrar sesión.
   También guarda las preferencias de tema y sonido en este equipo.
   ========================================================================== */
import { esc } from '../ui.js?v=20261209a';
import { getAudioState, setMuted } from '../fx/audio.js?v=20261209a';

const THEME_KEY = 'anf:theme';

/* Logo: gradas del anfiteatro anatómico vistas de frente, con la mesa al centro */
export function anfLogo(size = 34, cls = 'anf-logo') {
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="15" fill="#8e2440"/>
    <g fill="none" stroke="#f6efe6" stroke-linecap="round">
      <path d="M11 43a21 21 0 0 1 42 0" stroke-width="3.2"/>
      <path d="M18 43a14 14 0 0 1 28 0" stroke-width="3.2" opacity=".85"/>
      <path d="M25 43a7 7 0 0 1 14 0" stroke-width="3.2" opacity=".7"/>
      <path d="M9 50h46" stroke-width="3.2"/>
    </g>
    <circle cx="32" cy="43" r="3" fill="#f6efe6"/>
  </svg>`;
}

export const getTheme = () => { try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } };
export function applyTheme(t = getTheme()) {
  document.documentElement.classList.toggle('anf-dark', t === 'dark');
}
export function toggleTheme() {
  const t = getTheme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, t); } catch {}
  applyTheme(t);
  return t;
}
export const soundOn = () => !getAudioState().muted;
export function toggleSound() { return !setMuted(!getAudioState().muted).muted; }

const ICON = {
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
  on: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  off: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="m16 9 5 6M21 9l-5 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  out: '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M18 12H9"/>',
};
const ico = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

/**
 * @param {object} o
 * @param {string} o.where  Texto pequeño junto al nombre ("Examen", "Expediente"…)
 * @param {boolean} o.showHome  Mostrar el botón «Módulos»
 */
export function topbarHTML({ where = '', showHome = true } = {}) {
  const on = soundOn();
  const dark = getTheme() === 'dark';
  return `<header class="anf-top" role="banner">
    <div class="anf-top-brand">${anfLogo(34)}<b>Anfiteatro</b>${where ? `<span>${esc(where)}</span>` : ''}</div>
    <nav class="anf-top-btns" aria-label="Opciones">
      ${showHome ? `<button type="button" class="anf-tb" data-bo-mode="hub" aria-label="Módulos">${ico('home')}<span>Módulos</span></button>` : ''}
      <button type="button" class="anf-tb" data-bo-act="sound" aria-pressed="${on}" title="${on ? 'Quitar los sonidos' : 'Activar los sonidos'}">${ico(on ? 'on' : 'off')}<span>${on ? 'Sonido' : 'Sin sonido'}</span></button>
      <button type="button" class="anf-tb" data-bo-act="theme" aria-pressed="${dark}" title="${dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}">${ico(dark ? 'sun' : 'moon')}<span>${dark ? 'Modo claro' : 'Modo oscuro'}</span></button>
      <button type="button" class="anf-tb is-out" data-bo-act="logout" title="Cerrar sesión" aria-label="Cerrar sesión">${ico('out')}<span>Salir</span></button>
    </nav>
  </header>`;
}

applyTheme();
