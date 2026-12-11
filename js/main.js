/* ==========================================================================
   Anfiteatro · Cirugía General HGR 72
   Tres pantallas: portada (elegir perfil), sala de espera del residente
   y panel de la Dra. Hernández. El examen se abre encima cuando ella lo lanza.
   ========================================================================== */
import { mountInitialBootGate, BOOT_KEY } from './fx/boot.js?v=20261210g';
import { markBody, isOwner, isAdscrito } from './perfil.js?v=20261210g';
import * as S from './scroll.js?v=20261210g';
import { toast } from './ui.js?v=20261210g';
import * as portada from './views/portada.js?v=20261210g';
import * as espera from './views/espera.js?v=20261210g';
import { mountNxRoom } from './fx/nx-room.js?v=20261210g';
import { startInkFx } from './fx/ink-fx.js?v=20261210g';

mountNxRoom();
startInkFx();
markBody();

const VIEWS = { '': portada, portada, espera };
const LAZY_VIEWS = { adscrito: () => import('./views/adscrito.js?v=20261210g') };
const loadedViews = {};
const isView = (p) => Object.hasOwn(VIEWS, p) || Object.hasOwn(LAZY_VIEWS, p);
const canTeach = () => isAdscrito() || isOwner();

const root = document.getElementById('view');
let current = null;
let routeSeq = 0;

function navigate(href) {
  if (location.hash === href) route(); else location.hash = href;
}

function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [rawSegment, qs] = h.split('?');
  const seg = (rawSegment || '').trim().toLowerCase();
  return { path: isView(seg) ? seg : null, params: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function loadLazyView(path, opts, seq) {
  document.body.classList.remove('is-landing');
  if (current === null) root.innerHTML = '<div class="view-root"><p class="muted mono" style="padding:32px">Cargando…</p></div>';
  LAZY_VIEWS[path]()
    .then((mod) => { loadedViews[path] = mod; if (seq === routeSeq) route(opts); })
    .catch(() => { if (seq === routeSeq) toast('No se pudo cargar el panel. Revise su conexión.'); });
}

function route(opts = {}) {
  // El monitor canjea estos enlaces; el router no puede descartar el fragmento antes.
  if (/^#\/final-r2\/[A-Za-z0-9_-]{32}$/.test(location.hash)) return;
  // Con el examen activo no se dibuja ninguna otra vista detrás del bloqueo (salvo el panel docente)
  if (document.body.classList.contains('is-exam-locked') && !(isAdscrito() && parse().path === 'adscrito')) return;
  let { path, params } = parse();
  const booted = sessionStorage.getItem(BOOT_KEY) === '1';
  if (path === 'adscrito' && !canTeach()) path = booted ? 'espera' : 'portada';
  if (path === null) path = canTeach() && booted ? 'adscrito' : booted ? 'espera' : 'portada';
  if (path === 'espera' && !booted) path = 'portada';
  if (path === '') path = booted ? (canTeach() ? 'adscrito' : 'espera') : 'portada';
  const wanted = `#/${path}`;
  if (!location.hash.startsWith(wanted)) {
    try { history.replaceState(null, '', wanted); } catch { location.hash = wanted; }
  }
  const seq = ++routeSeq;
  if (LAZY_VIEWS[path] && !loadedViews[path]) return loadLazyView(path, opts, seq);
  const view = VIEWS[path] || loadedViews[path];
  const sameView = current === view;
  const y = window.scrollY;
  current = view;

  document.body.dataset.section = view.section;
  document.body.classList.toggle('is-landing', view === portada);
  document.body.classList.toggle('is-resident-wait', view === espera);
  document.title = view === espera ? 'En espera de examen · Cirugía General HGR 72' : view === portada ? 'Anfiteatro · Cirugía General HGR 72' : 'Panel · Anfiteatro HGR 72';

  S.teardown();
  const el = document.createElement('div');
  el.className = 'view-root';
  el.innerHTML = view.render(params);
  root.replaceChildren(el);
  view.mount(el, (o = {}) => route({ ...o, rerender: true }), params);

  if (opts.keepScroll && sameView) {
    if (S.lenis) S.lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y);
    S.refresh();
  } else {
    S.toTop();
  }
}

S.init();
// Vigilancia del examen: sala de espera y bloqueo simultáneo cuando la Dra. Hernández lanza el examen
import('./fx/exam-lockdown.js?v=20261210g').then((m) => m.initExamLockdownMonitor()).catch(() => {});
window.addEventListener('hashchange', () => route());
route();
if (!/^#\/final-r2\/[A-Za-z0-9_-]{32}$/.test(location.hash) && !document.body.classList.contains('is-landing')) {
  mountInitialBootGate(() => navigate(isAdscrito() ? '#/adscrito' : '#/espera'));
}
document.fonts?.ready.then(() => S.refresh());
