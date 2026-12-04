/* ==========================================================================
   Black Ops · Sala de Espera OLED Rojo-Negro + Partículas
   Sin navegación ni voz de CALOT. Solo reacciona a exámenes dirigidos
   al grado del residente (o a todos los grados).
   ========================================================================== */

import * as S from '../scroll.js';
import { esc } from '../ui.js';
import { perfil, BOOT_KEY } from '../perfil.js?v=20261203a';
import { mountNeural, GRADE_RGB } from '../fx/bo-neural.js?v=20261204b';
import { scrambleText } from '../fx/bo-scramble.js?v=20261204a';

export const section = 'espera';

const EKG = 'M0 40 H120 L132 40 L140 22 L148 58 L156 6 L166 70 L176 40 H260 L270 34 L280 40 H400 L412 40 L420 22 L428 58 L436 6 L446 70 L456 40 H540 L550 34 L560 40 H600';

export function render() {
  const me = perfil();
  const grade = me.grade || me.ciclo || 'R2';
  const ini = me.ini || 'DR';
  const parts = String(me.short || me.name || 'Residente').trim().split(/\s+/);
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0];
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    const r1 = i % 5 === 0 ? 86 : 90;
    return `<line x1="${(100 + Math.cos(a) * r1).toFixed(1)}" y1="${(100 + Math.sin(a) * r1).toFixed(1)}" x2="${(100 + Math.cos(a) * 95).toFixed(1)}" y2="${(100 + Math.sin(a) * 95).toFixed(1)}"/>`;
  }).join('');
  return `
    <section class="bo-wait-screen bo-wait2" data-g="${esc(grade)}" aria-labelledby="bo-wait-title">
      <canvas class="bo-neural-canvas" data-bo-neural aria-hidden="true"></canvas>
      <div class="bo-wait2-vignette" aria-hidden="true"></div>

      <div class="bo-wait2-stage">
        <p class="bo-wait2-kicker"><i aria-hidden="true"></i>HGR 72 · CIRUGÍA GENERAL · ${esc(grade)}</p>

        <div class="bo-wait2-core" aria-hidden="true">
          <span class="bo-wait2-sweep"></span>
          <svg class="bo-wait2-ticks" viewBox="0 0 200 200">${ticks}</svg>
          <svg class="bo-wait2-progress" viewBox="0 0 200 200"><circle cx="100" cy="100" r="78"/></svg>
          <span class="bo-wait2-orbit"><i></i></span>
          <span class="bo-wait2-orbit o2"><i></i></span>
          <span class="bo-wait2-orbit o3"><i></i></span>
          <span class="bo-wait2-ini">${esc(ini)}</span>
        </div>

        <div class="bo-wait2-name">
          <span class="bo-wait2-first" data-wait-scramble>${esc(first)}</span>
          ${last ? `<span class="bo-wait2-last" data-wait-scramble>${esc(last)}</span>` : ''}
        </div>

        <h1 id="bo-wait-title" class="bo-wait2-title"><span data-wait-title>EN ESPERA DEL EXAMEN</span></h1>
        <p class="bo-wait2-type" aria-live="polite"><span data-wait-type></span><i class="bo-wait2-caret" aria-hidden="true"></i></p>

        <div class="bo-wait2-ekg" aria-hidden="true">
          <svg viewBox="0 0 600 80" preserveAspectRatio="none">
            <path class="bo-ekg-base" d="${EKG}"/>
            <path class="bo-ekg-beat" d="${EKG}"/>
          </svg>
        </div>

        <div class="bo-wait2-bar" aria-hidden="true"><i></i></div>

        <div class="bo-wait2-meta">
          <span class="bo-wait2-live" data-wait-live><i aria-hidden="true"></i><span data-wait-live-txt>EN LÍNEA</span></span>
          <span>HORA <b data-wait-clock>--:--:--</b></span>
          <span>ESPERANDO <b data-wait-elapsed>00:00</b></span>
        </div>

        <p class="bo-wait2-copy" data-wait-copy>No cierres esta pantalla. El examen aparecerá aquí solo en cuanto la Dra. Hernández lo inicie.</p>

        <button type="button" class="bo-wait-switch bo-wait2-switch" data-wait-switch>← Cambiar de perfil</button>
      </div>
    </section>
  `;
}

export function mount(root) {
  const myGrade = perfil()?.grade || perfil()?.ciclo || 'R2';
  const neural = mountNeural(root.querySelector('[data-bo-neural]'), { rgb: GRADE_RGB[myGrade] || GRADE_RGB.R4, focus: { x: 0.5, y: 0.36 } });
  const clockEl = root.querySelector('[data-wait-clock]');
  const elapsedEl = root.querySelector('[data-wait-elapsed]');
  const liveEl = root.querySelector('[data-wait-live]');
  const liveTxt = root.querySelector('[data-wait-live-txt]');
  const copyEl = root.querySelector('[data-wait-copy]');
  const titleEl = root.querySelector('[data-wait-title]');
  const typeEl = root.querySelector('[data-wait-type]');
  const screen = root.querySelector('.bo-wait2');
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
      neural.burst(10);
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
    neural.stop();
    stops.forEach((stop) => stop());
    window.clearInterval(clockTimer);
    window.clearInterval(netTimer);
    window.clearTimeout(typeTimer);
    switchBtn?.removeEventListener('click', onSwitch);
  });
}
