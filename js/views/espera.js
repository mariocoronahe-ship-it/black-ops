/* ==========================================================================
   Black Ops · Sala de Espera OLED Rojo-Negro + Partículas
   Sin navegación ni voz de CALOT. Solo reacciona a exámenes dirigidos
   al grado del residente (o a todos los grados).
   ========================================================================== */

import * as S from '../scroll.js';
import { esc } from '../ui.js';
import { perfil, BOOT_KEY, ALL_RESIDENTS } from '../perfil.js?v=20261203a';
import { NX_XRAY } from '../fx/nx-room.js?v=20261207a';
import { scrambleText } from '../fx/bo-scramble.js?v=20261204a';

export const section = 'espera';

const EKG = 'M0 40 H120 L132 40 L140 22 L148 58 L156 6 L166 70 L176 40 H260 L270 34 L280 40 H400 L412 40 L420 22 L428 58 L436 6 L446 70 L456 40 H540 L550 34 L560 40 H600';

export function render() {
  const me = perfil();
  const grade = me.grade || me.ciclo || 'R2';
  const ini = me.ini || 'DR';
  const name = String(me.short || me.name || 'Residente').trim();
  return `
    <section class="nx-wait" data-g="${esc(grade)}" aria-labelledby="bo-wait-title">
      <div class="nx-wait-top">
        <span class="nx-lbl nx-live"><i aria-hidden="true"></i>Sala de espera · ${esc(grade)}</span>
        <span class="nx-lbl"><span data-wait-conn>—</span> conectados</span>
      </div>

      <div class="nx-wait-stage">
        <div class="nx-core nx-rv" aria-hidden="true">
          ${NX_XRAY}
          <i class="ring"></i><i class="ring b"></i><i class="ring a"></i>
          <span class="ini">${esc(ini)}</span>
        </div>
        <p class="nx-lbl" style="color:var(--g)">${esc(grade)} · #${esc(me.num || '')} · HGR 72 Cirugía General</p>
        <h1 class="nx-wait-name nx-rvt" data-wait-scramble>${esc(name)}</h1>
        <p id="bo-wait-title" class="nx-wait-state"><span data-wait-title>EN ESPERA DEL EXAMEN</span></p>
        <p class="nx-wait-type" aria-live="polite"><span data-wait-type></span><i class="nx-caret" aria-hidden="true"></i></p>

        <svg class="nx-ekg" viewBox="0 0 600 80" preserveAspectRatio="none" aria-hidden="true">
          <path class="base" d="${EKG}"/>
          <path class="beat" d="${EKG}"/>
        </svg>

        <div class="nx-film nx-wait-meta nx-lbl nx-rv" style="--i:3" data-mark="HGR72">
          <span class="nx-live" data-wait-live><i aria-hidden="true"></i><span data-wait-live-txt>EN LÍNEA</span></span>
          <span>Hora <b data-wait-clock>--:--:--</b></span>
          <span>Esperando <b data-wait-elapsed>00:00</b></span>
        </div>

        <p class="nx-wait-copy" data-wait-copy>No cierres esta pantalla. El examen aparecerá aquí solo en cuanto la Dra. Hernández lo inicie.</p>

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

  const stops = [...root.querySelectorAll('[data-wait-scramble]')].map((el, i) =>
    scrambleText(el, el.textContent, { duration: 900, delay: 200 + i * 220 }));

  const tickClock = () => {
    if (clockEl) clockEl.textContent = new Date().toLocaleTimeString('es-MX', { hour12: false });
    if (elapsedEl) {
      const s = Math.floor((Date.now() - startedAt) / 1000);
      elapsedEl.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
  };
  tickClock();
  const clockTimer = window.setInterval(tickClock, 1000);

  // Mensajes que se escriben solos, como una terminal
  const LINES = [
    'Canal seguro con la Dra. Hernández establecido',
    `Identificación ${myGrade} verificada`,
    'Sincronizando reloj del examen…',
    'Esperando la señal de inicio…',
    'Mantén esta pantalla abierta',
  ];
  let lineIdx = 0;
  let typeTimer = 0;
  const typeLine = (text, onDone) => {
    if (!typeEl) return;
    if (reduced) { typeEl.textContent = text; typeTimer = window.setTimeout(onDone, 3200); return; }
    let i = 0;
    const step = () => {
      typeEl.textContent = text.slice(0, i);
      i += 1;
      if (i <= text.length) typeTimer = window.setTimeout(step, 28 + Math.random() * 40);
      else typeTimer = window.setTimeout(() => erase(text, onDone), 2200);
    };
    step();
  };
  const erase = (text, onDone) => {
    let i = text.length;
    const step = () => {
      typeEl.textContent = text.slice(0, i);
      i -= 2;
      if (i >= 0) typeTimer = window.setTimeout(step, 14);
      else typeTimer = window.setTimeout(onDone, 260);
    };
    step();
  };
  const cycle = () => {
    if (armed) return;
    typeLine(LINES[lineIdx % LINES.length], cycle);
    lineIdx += 1;
  };
  typeTimer = window.setTimeout(cycle, 900);

  const setArmed = (on) => {
    if (on === armed) return;
    armed = on;
    screen?.classList.toggle('is-armed', on);
    window.clearTimeout(typeTimer);
    if (on) {
      if (titleEl) scrambleText(titleEl, 'SEÑAL RECIBIDA', { duration: 600 });
      if (typeEl) typeEl.textContent = 'Preparando tu examen…';
      if (copyEl) copyEl.textContent = 'La evaluación está activa. Tu examen se abrirá en un momento.';
    } else {
      if (titleEl) scrambleText(titleEl, 'EN ESPERA DEL EXAMEN', { duration: 500 });
      if (copyEl) copyEl.textContent = 'No cierres esta pantalla. El examen aparecerá aquí solo en cuanto la Dra. Hernández lo inicie.';
      cycle();
    }
  };

  const checkServer = async () => {
    try {
      const r = await fetch('/api/examen', { cache: 'no-store' });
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
    stops.forEach((stop) => stop());
    window.clearInterval(clockTimer);
    window.clearInterval(netTimer);
    window.clearTimeout(typeTimer);
    switchBtn?.removeEventListener('click', onSwitch);
  });
}
