import * as S from '../scroll.js?v=20261205n';
import { esc } from '../ui.js?v=20261205n';
import { perfil, BOOT_KEY, ALL_RESIDENTS } from '../perfil.js?v=20261205n';

export const section = 'espera';

export function render() {
  const me = perfil();
  const grade = me.grade || me.ciclo || 'R2';
  const ini = me.ini || 'DR';
  const name = String(me.short || me.name || 'Residente').trim();
  return `
    <section class="nx-wait" data-g="${esc(grade)}" aria-labelledby="bo-wait-title">
      <div class="nx-wait-top">
        <span class="nx-lbl nx-live">Sala de espera · ${esc(grade)}</span>
        <span class="nx-lbl"><span data-wait-conn>—</span> conectados</span>
      </div>

      <div class="nx-film nx-wait-stage">
        <div class="nx-radar" aria-hidden="true">
          <svg class="nx-radar-svg" viewBox="0 0 200 200">
            <circle class="r-ring" cx="100" cy="100" r="96"/>
            <circle class="r-ring is-dash" cx="100" cy="100" r="84"/>
            <g class="r-spin"><circle class="r-arc" cx="100" cy="100" r="96" pathLength="100"/></g>
            <g class="r-spin is-rev"><circle class="r-arc is-thin" cx="100" cy="100" r="84" pathLength="100"/></g>
            <g class="r-sweep"><path d="M100 100 L100 4 A96 96 0 0 1 168 32 Z"/></g>
          </svg>
          <div class="nx-mono nx-halo nx-wait-mono">${esc(ini)}</div>
        </div>
        <p class="nx-lbl">${esc(grade)} · #${esc(me.num || '')} · HGR 72 Cirugía General</p>
        <h1 class="nx-wait-name">${esc(name)}</h1>
        <p id="bo-wait-title" class="nx-wait-state" data-wait-title aria-live="polite">En espera del examen</p>
        <p class="nx-wait-type" data-wait-type>Esperando la señal de inicio…</p>
        <div class="nx-wait-light" aria-hidden="true"></div>
        <div class="nx-wait-meta nx-lbl">
          <span class="nx-live" data-wait-live><span data-wait-live-txt>En línea</span></span>
          <span>Hora <b data-wait-clock>--:--:--</b></span>
          <span>Esperando <b data-wait-elapsed>00:00</b></span>
        </div>

        <p class="nx-wait-copy" data-wait-copy>No cierres esta pantalla. El examen aparecerá aquí solo en cuanto la Dra. Hernández lo inicie.</p>

        <a class="nx-btn nx-wait-hojas" href="#/hojas">Mis hojas de evaluación</a>
        <button type="button" class="nx-btn" data-wait-switch style="font-size:12.5px;padding:9px 16px">← Cambiar de perfil</button>
      </div>
    </section>
  `;
}

export function mount(root) {
  const myGrade = perfil()?.grade || perfil()?.ciclo || 'R2';
  const connEl = root.querySelector('[data-wait-conn]');
  const clockEl = root.querySelector('[data-wait-clock]');
  const elapsedEl = root.querySelector('[data-wait-elapsed]');
  const liveEl = root.querySelector('[data-wait-live]');
  const liveTxt = root.querySelector('[data-wait-live-txt]');
  const copyEl = root.querySelector('[data-wait-copy]');
  const titleEl = root.querySelector('[data-wait-title]');
  const typeEl = root.querySelector('[data-wait-type]');
  const screen = root.querySelector('.nx-wait');
  const switchBtn = root.querySelector('[data-wait-switch]');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const startedAt = Date.now();
  let armed = false;

  const tickClock = () => {
    if (clockEl) clockEl.textContent = new Date().toLocaleTimeString('es-MX', { hour12: false });
    if (elapsedEl) {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      elapsedEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
  };
  tickClock();
  const clockTimer = window.setInterval(tickClock, 1000);

  const setArmed = (on) => {
    if (on === armed) return;
    armed = on;
    screen?.classList.toggle('is-armed', on);
    if (titleEl) titleEl.textContent = on ? 'Señal recibida' : 'En espera del examen';
    if (typeEl) {
      typeEl.textContent = on ? 'Preparando tu examen…' : 'Esperando la señal de inicio…';
      if (!reduced) typeEl.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: 300 });
    }
    if (copyEl) copyEl.textContent = on
      ? 'La evaluación está activa. Tu examen se abrirá en un momento.'
      : 'Mantén esta pantalla abierta. El examen aparecerá cuando la Dra. Hernández lo inicie.';
  };

  const checkServer = async () => {
    try {
      const r = await fetch(`/api/examen?grade=${encodeURIComponent(myGrade)}`, { cache: 'no-store' });
      if (!r.ok) throw new Error('offline');
      const data = await r.json();
      if (liveEl) liveEl.classList.remove('is-offline');
      const target = data?.exam?.targetGrade || 'ALL';
      const forMe = Boolean(data?.exam?.active && !data?.exam?.ended) && (target === 'ALL' || target === myGrade);
      if (liveTxt) liveTxt.textContent = forMe ? `EXAMEN ${myGrade} ACTIVO` : 'EN LÍNEA';
      if (connEl) {
        const now = Number(data?.serverNow) || Date.now();
        const res = data?.residents || {};
        const on = ALL_RESIDENTS.filter((r) => { const seen = Number(res[r.id]?.lastSeen) || 0; return seen > 0 && now - seen < 25000; }).length;
        connEl.textContent = `${on} de ${ALL_RESIDENTS.length}`;
      }
      setArmed(forMe);
    } catch {
      if (liveEl) liveEl.classList.add('is-offline');
      if (liveTxt) liveTxt.textContent = 'RECONECTANDO…';
    }
  };
  checkServer();
  const netTimer = window.setInterval(checkServer, 6000);

  const onSwitch = () => {
    try { sessionStorage.removeItem(BOOT_KEY); } catch {}
    location.hash = '#/portada';
  };
  switchBtn?.addEventListener('click', onSwitch);

  S.onCleanup(() => {
    window.clearInterval(clockTimer);
    window.clearInterval(netTimer);
    switchBtn?.removeEventListener('click', onSwitch);
  });
}
