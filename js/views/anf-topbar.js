/* ==========================================================================
   Anfiteatro · Barra superior + Panel lateral izquierdo desplegable (Drawer)
   Permite ir en un toque a cualquier vista del examen en vivo, resultados,
   registro/expediente de residentes, guardias, calendario y ajustes.
   ========================================================================== */
import { esc } from '../ui.js?v=20261208e';
import { getAudioState, setMuted } from '../fx/audio.js?v=20261208e';

const THEME_KEY = 'anf:theme';
const DRAWER_KEY = 'anf:drawer';
// Al abrir el panel se anima una sola vez (el render siguiente ya no lo repite)
let enterOnce = false;

/* Logo: hígado visto de frente, con la vesícula bajo el lóbulo derecho y la vía biliar
   (hepáticos derecho e izquierdo, cístico y colédoco) */
export function anfLogo(size = 34, cls = 'anf-logo') {
  const bg = 'var(--nx-acc, #8e2440)';
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="15" fill="${bg}"/>
    <path class="anf-logo-liver" d="M7 26C6 17 14 12 24 12.5c6 .3 9 1.8 11.5 1.7 7.5-.4 16.5-1.2 21.5 2.3 3 2.2 1.5 5.3-3 7.1-8 3.2-14 5.4-20 9.9-5 3.7-10 7-16.5 6.7C11 39.9 7.6 34.5 7 26Z" fill="#f6efe6"/>
    <path class="anf-logo-gb" d="M25 35.2c-4.5 1.8-6.8 6.8-6 11.3.8 4.3 5.4 5.7 8.6 3.3 2.8-2.2 3-6.8 2-10.3-.5-1.7-1.4-3.2-2.6-4.4Z" fill="#f6efe6" stroke="${bg}" stroke-width="2"/>
    <g class="anf-logo-ducts" fill="none" stroke="${bg}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">
      <path d="M16 24.5c6 1 11 3.5 15 7" pathLength="1" style="--k:0"/>
      <path d="M48 19.5c-7 1.8-12.6 5.6-17 12" pathLength="1" style="--k:0"/>
      <path d="M31 31.5l1 5.5" pathLength="1" style="--k:1"/>
    </g>
    <g class="anf-logo-ducts" fill="none" stroke="#f6efe6" stroke-linecap="round" stroke-width="2.2">
      <path d="M28.3 39.2c1.3-.9 2.6-1.6 3.8-2" pathLength="1" style="--k:2"/>
      <path d="M32.1 37.2c1 5.2 1.6 10.4 1.8 16.8" pathLength="1" style="--k:2"/>
    </g>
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

export const isDrawerOpen = () => {
  try { return sessionStorage.getItem(DRAWER_KEY) === '1'; } catch { return false; }
};
export function setDrawerOpen(open) {
  const v = Boolean(open);
  if (v && !isDrawerOpen()) enterOnce = true;
  try { sessionStorage.setItem(DRAWER_KEY, v ? '1' : '0'); } catch {}
  document.documentElement.classList.toggle('anf-drawer-open', v);
  return v;
}
export function toggleDrawer() {
  return setDrawerOpen(!isDrawerOpen());
}
// Cierra el panel con su salida (deslizar) y luego deja que la vista se vuelva a pintar
export function closeDrawerSmooth(done = () => {}) {
  const dr = document.querySelector('.anf-drawer.is-open');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setDrawerOpen(false);
  if (!dr || calm) { done(); return; }
  dr.classList.add('is-leaving');
  document.querySelector('.anf-drawer-backdrop')?.classList.add('is-leaving');
  setTimeout(done, 200);
}

export const soundOn = () => !getAudioState().muted;
export function toggleSound() { return !setMuted(!getAudioState().muted).muted; }

const ICON = {
  menu: '<path d="M4 7h16M4 12h16M4 17h12"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
  prep: '<path d="M12 3v12"/><path d="m8 11 4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  live: '<circle cx="12" cy="12" r="3"/><path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4"/>',
  chart: '<path d="M4 19h16"/><path d="M7 16v-5M12 16V7M17 16v-8"/>',
  grid: '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/>',
  net: '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="7" r="2.2"/><circle cx="12" cy="17" r="2.6"/><path d="M7.8 7.3 10.6 15M16.2 8.4 13.4 15M8.2 6.2l7.6.6"/>',
  shield: '<path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6z"/><path d="M12 8v4M12 15h.01"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 19a4.5 4.5 0 0 1 5-4.4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5.5V20"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  msg: '<path d="M4 5h16v11H8l-4 4z"/>',
  on: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  off: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="m16 9 5 6M21 9l-5 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  out: '<path d="M10 4H5v16h5"/><path d="M14 8l4 4-4 4M18 12H9"/>',
  sheet: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h4"/>',
};
const ico = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ICON.grid}</svg>`;

export const LIVE_VIEWS = [
  { id: 'bloques', label: 'Bloques de avance', hint: 'Progreso pregunta a pregunta', ic: 'grid' },
  { id: 'panorama', label: 'Panorámica y espejo', hint: 'Mosaico y pantalla en vivo', ic: 'live' },
  { id: 'red', label: 'Red en vivo', hint: 'Cada residente como un punto que late', ic: 'net' },
  { id: 'matriz', label: 'Matriz por pregunta', hint: 'Tabla residente × reactivo', ic: 'chart' },
  { id: 'tarjetas', label: 'Tarjetas detalladas', hint: 'Navegador y bitácora individual', ic: 'users' },
  { id: 'vigilancia', label: 'Vigilancia y salidas', hint: 'Bloqueos e interrupciones', ic: 'shield' },
];

/**
 * Panel lateral izquierdo: grado activo arriba, el examen como pasos y el
 * registro de residentes. Las vistas «durante» solo aparecen cuando aplican.
 */
export function drawerHTML({
  mode = 'hub',
  step = '',
  liveView = 'bloques',
  baseTab = 'directorio',
  grade = 'ALL',
  liveCount = 0,
  doneCount = 0,
  alertCount = 0,
} = {}) {
  const open = isDrawerOpen();
  const enter = open && enterOnce;
  enterOnce = false;
  const on = soundOn();
  const dark = getTheme() === 'dark';
  let n = 0;
  const d = () => ` style="--i:${n++}"`;
  const item = (nav, label, icName, active, badge = '') => `
    <button type="button" class="anf-nv-item${active ? ' is-on' : ''}" data-anf-nav="${nav}"${active ? ' aria-current="page"' : ''}${d()}>
      ${ico(icName)}<span>${esc(label)}</span>${badge}
    </button>`;
  const inEval = mode === 'eval';
  const steps = [
    { id: 'preparar', nav: 'eval:preparar', label: 'Preparar y lanzar', badge: '' },
    { id: 'durante', nav: 'eval:durante:bloques', label: 'Durante el examen', badge: liveCount ? `<em class="anf-nv-badge is-live">${liveCount} en vivo</em>` : '' },
    { id: 'resultados', nav: 'eval:resultados', label: 'Resultados y gráficas', badge: doneCount ? `<em class="anf-nv-badge">${doneCount}</em>` : '' },
  ];
  const base = [
    ['directorio', 'Residentes y fichas', 'users'],
    ['hojas', 'Hojas de evaluación', 'sheet'],
    ['registro', 'Estadísticas del servicio', 'chart'],
    ['resumen', 'Hoy en el servicio', 'clock'],
    ['calendario', 'Calendario académico', 'cal'],
    ['programa', 'Programa de sesiones', 'book'],
    ['guardias', 'Rol de guardias', 'shield'],
    ['rol', 'Rol del mes (con IA)', 'cal'],
  ];

  return `
    <button type="button" class="anf-rail-tab" data-bo-act="drawer" aria-label="Abrir el panel" title="Abrir el panel">
      ${ico('menu')}
      ${liveCount ? `<em class="is-live">${liveCount}</em>` : alertCount ? `<em class="is-alert">${alertCount}</em>` : ''}
    </button>
    <div class="anf-drawer-backdrop${enter ? ' is-enter' : ''}" data-bo-act="drawer-close" ${open ? '' : 'hidden'}></div>
    <aside class="anf-drawer${open ? ' is-open' : ''}${enter ? ' is-enter' : ''}" aria-label="Panel de navegación"${open ? '' : ' inert'}>
      <header class="anf-nv-head">
        ${anfLogo(30)}
        <div><b>Anfiteatro</b><small>Cirugía General, HGR 72</small></div>
        <button type="button" class="anf-nv-x" data-bo-act="drawer-close" aria-label="Cerrar el panel" title="Cerrar (Esc)">${ico('close')}</button>
      </header>

      <div class="anf-nv-grades" role="group" aria-label="Grado que estás viendo">
        ${['ALL', 'R1', 'R2', 'R3', 'R4'].map((g) => `<button type="button" class="${grade === g ? 'is-on' : ''}" data-bo-grade="${g}"${g === 'ALL' ? '' : ` data-g="${g}"`} aria-pressed="${grade === g}">${g === 'ALL' ? 'Todos' : g}</button>`).join('')}
      </div>

      <nav class="anf-nv-body">
        ${item('hub', 'Inicio', 'home', mode === 'hub')}

        <section class="anf-nv-group">
          <h3${d()}>Examen</h3>
          <ol class="anf-nv-steps">
            ${steps.map((s, i) => {
              const active = inEval && step === s.id;
              return `<li class="${active ? 'is-on' : ''}"${d()}>
                <button type="button" data-anf-nav="${s.nav}"${active ? ' aria-current="step"' : ''}>
                  <i aria-hidden="true">${i + 1}</i><span>${esc(s.label)}</span>${s.badge}
                </button>
                ${s.id === 'durante' && active ? `<div class="anf-nv-views" role="group" aria-label="Vistas durante el examen">
                  ${LIVE_VIEWS.map((v) => `<button type="button" class="${liveView === v.id ? 'is-on' : ''}" data-anf-nav="eval:durante:${v.id}" title="${esc(v.hint)}">${ico(v.ic)}<span>${esc(v.label.split(' ')[0])}</span>${v.id === 'vigilancia' && alertCount ? `<em class="anf-nv-badge is-alert">${alertCount}</em>` : ''}</button>`).join('')}
                </div>` : ''}
              </li>`;
            }).join('')}
          </ol>
          ${item('eval:mensajes', 'Enviar aviso o alerta', 'msg', false)}
        </section>

        <section class="anf-nv-group">
          <h3${d()}>Residentes</h3>
          ${base.map(([id, label, ic]) => item(`base:${id}`, label, ic, mode === 'base' && baseTab === id)).join('')}
        </section>
      </nav>

      <footer class="anf-nv-foot">
        <button type="button" data-bo-act="theme" aria-pressed="${dark}" title="${dark ? 'Cambiar a modo claro' : 'Cambiar a Negro OLED'}">${ico(dark ? 'sun' : 'moon')}<span>${dark ? 'Claro' : 'OLED'}</span></button>
        <button type="button" data-bo-act="sound" aria-pressed="${on}" title="${on ? 'Quitar los sonidos' : 'Activar los sonidos'}">${ico(on ? 'on' : 'off')}<span>${on ? 'Sonido' : 'Mudo'}</span></button>
        <button type="button" class="is-out" data-bo-act="logout" title="Cerrar sesión">${ico('out')}<span>Salir</span></button>
      </footer>
    </aside>
  `;
}

/**
 * @param {object} o
 * @param {string} o.where  Texto pequeño junto al nombre ("Examen", "Expediente"…)
 * @param {boolean} o.showHome  Mostrar el botón «Módulos»
 * @param {object} o.nav  Estado actual para resaltar en el menú lateral izquierdo
 */
export function topbarHTML({ where = '', showHome = true, nav = {} } = {}) {
  const on = soundOn();
  const dark = getTheme() === 'dark';
  const open = isDrawerOpen();
  return `${drawerHTML(nav)}<header class="anf-top" role="banner">
    <div class="anf-top-brand">
      <button type="button" class="anf-tb anf-menu-trigger${open ? ' is-on' : ''}" data-bo-act="drawer" aria-expanded="${open}" title="Abrir o cerrar panel lateral izquierdo">
        ${ico('menu')}<span>Panel</span>
      </button>
      ${anfLogo(34)}<b>Anfiteatro</b>${where ? `<span>${esc(where)}</span>` : ''}
    </div>
    <nav class="anf-top-btns" aria-label="Opciones rápidas">
      ${showHome ? `<button type="button" class="anf-tb" data-bo-mode="hub" aria-label="Módulos">${ico('home')}<span>Módulos</span></button>` : ''}
      <button type="button" class="anf-tb" data-bo-act="base-quick" aria-label="Registro de residentes">${ico('users')}<span>Residentes</span></button>
      <button type="button" class="anf-tb" data-bo-act="sound" aria-pressed="${on}" title="${on ? 'Quitar los sonidos' : 'Activar los sonidos'}">${ico(on ? 'on' : 'off')}<span>${on ? 'Sonido' : 'Sin sonido'}</span></button>
      <button type="button" class="anf-tb" data-bo-act="theme" aria-pressed="${dark}" title="${dark ? 'Cambiar a modo claro' : 'Cambiar a modo Negro OLED'}">${ico(dark ? 'sun' : 'moon')}<span>${dark ? 'Modo claro' : 'Negro OLED'}</span></button>
      <button type="button" class="anf-tb is-out" data-bo-act="logout" title="Cerrar sesión" aria-label="Cerrar sesión">${ico('out')}<span>Salir</span></button>
    </nav>
  </header>`;
}

applyTheme();
setDrawerOpen(isDrawerOpen());
