/* ==========================================================================
   Anfiteatro / Black Ops · Motor Cinemático para Residentes
   1) playResidentEntrance : Soy yo · Entrar → Sala de espera (~2.4 s)
   2) mountWaitAmbient     : Partículas ambientales ligeras en Sala de espera
   3) playExamLaunchCine   : Señal de examen → Sello → Reglas → 3·2·1 (~5.5 s)
   4) playScoreRevealCine  : Entrega → Suspenso → Apagón → Golpe con shake (~8 s)
   5) animateClosedStamp   : Caída de timbre SESIÓN CERRADA con micro-shake
   Silencio total de audio (100% visual + vibración háptica).
   ========================================================================== */

import { GEMA, gemaSVG } from './gemas.js?v=20261211hold';
import { esc } from '../ui.js?v=20261211hold';

const isReduced = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const isDark = () => document.documentElement.classList.contains('anf-dark');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const vibrate = (pattern) => { try { navigator.vibrate?.(pattern); } catch {} };

const GRADE_RGB = {
  R1: '34, 195, 255',
  R2: '54, 224, 160',
  R3: '245, 166, 35',
  R4: '226, 68, 120',
};

function paletteFor(grade, tier = null) {
  const g = GEMA[grade] || GEMA.R2;
  if (tier === 'high') {
    return { a: '#d99b00', b: '#ffd65c', rgb: '245, 200, 76', colors: ['#ffe27a', '#f5c84c', '#ffffff', g.b] };
  }
  if (tier === 'low') {
    return { a: '#9e193d', b: '#ff5f7e', rgb: '255, 95, 126', colors: ['#ff5f7e', '#b81d45', '#6b1830', '#999099'] };
  }
  if (tier === 'mid') {
    return { a: '#b57a14', b: '#f6bb4d', rgb: '246, 187, 77', colors: ['#f6bb4d', g.b, '#ffffff'] };
  }
  return {
    a: g.a,
    b: g.b,
    rgb: GRADE_RGB[grade] || GRADE_RGB.R2,
    colors: [g.b, g.a, '#ffffff'],
  };
}

function applyPalette(el, pal) {
  if (!el || !pal) return;
  el.style.setProperty('--rc-a', pal.a);
  el.style.setProperty('--rc-b', pal.b);
  el.style.setProperty('--rc-rgb', pal.rgb);
}

/* ------------------------------------------------------------------
   Camera Shake físico con decaimiento orgánico (sin saltos robóticos)
   ------------------------------------------------------------------ */
export function shakeElement(el, { intensity = 10, duration = 380, rotation = 0.8 } = {}) {
  if (!el || isReduced()) return () => {};
  let raf = 0;
  const t0 = performance.now();
  const baseTransform = el.style.transform || '';
  const step = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    if (p >= 1 || !el.isConnected) {
      el.style.transform = baseTransform;
      return;
    }
    const damper = (1 - p) * (1 - p);
    const amp = intensity * damper;
    const dx = (Math.sin(now * 0.085) * 0.65 + (Math.random() * 2 - 1) * 0.35) * amp;
    const dy = (Math.cos(now * 0.097) * 0.65 + (Math.random() * 2 - 1) * 0.35) * amp;
    const rot = Math.sin(now * 0.071) * rotation * damper;
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(raf);
    if (el.isConnected) el.style.transform = baseTransform;
  };
}

/* ------------------------------------------------------------------
   Motor ligero de partículas, ondas de choque y rayos en Canvas 2D
   ------------------------------------------------------------------ */
function createCineCanvas(host, { fixed = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'rc-canvas';
  if (fixed) canvas.style.position = 'fixed';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const ctx = canvas.getContext('2d');
  let w = 1;
  let h = 1;
  let dpr = 1;
  let raf = 0;
  let dead = false;
  const particles = [];
  const waves = [];
  let rays = { on: false, alpha: 0, angle: 0, color: '#ffd65c' };
  let vortex = { on: false, cx: 0, cy: 0, strength: 0 };

  const resize = () => {
    const rect = fixed ? { width: window.innerWidth, height: window.innerHeight } : host.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width || window.innerWidth));
    h = Math.max(1, Math.round(rect.height || window.innerHeight));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const spawnConverge = (cx, cy, count, colors) => {
    const maxD = Math.hypot(w, h) * 0.58;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * maxD;
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      const spd = 0.045 + Math.random() * 0.045;
      particles.push({
        mode: 'converge',
        x, y, tx: cx, ty: cy,
        spd,
        r: 1.4 + Math.random() * 2.8,
        color: pick(colors),
        alpha: 0.9,
        life: 0,
        maxLife: 55 + Math.random() * 35,
      });
    }
  };

  const spawnBurst = (cx, cy, count, colors, { speed = 9, gravity = 0.08, drag = 0.965, sizeMax = 4.2, life = 72 } = {}) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.28 + Math.random() * 0.95) * speed;
      particles.push({
        mode: 'burst',
        x: cx, y: cy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        gravity,
        drag,
        r: 1.3 + Math.random() * sizeMax,
        color: pick(colors),
        alpha: 1,
        life: 0,
        maxLife: life * (0.65 + Math.random() * 0.55),
      });
    }
  };

  const spawnVortex = (cx, cy, count, colors) => {
    vortex = { on: true, cx, cy, strength: 1 };
    const maxR = Math.min(w, h) * 0.48;
    for (let i = 0; i < count; i++) {
      particles.push({
        mode: 'vortex',
        angle: Math.random() * Math.PI * 2,
        radius: 56 + Math.random() * maxR,
        angVel: 0.018 + Math.random() * 0.032,
        radVel: 0.35 + Math.random() * 0.65,
        r: 1.2 + Math.random() * 2.4,
        color: pick(colors),
        alpha: 0.85,
        life: 0,
        maxLife: 340,
      });
    }
  };

  const spawnEmbers = (count, colors, dir = -1) => {
    for (let i = 0; i < count; i++) {
      particles.push({
        mode: 'ember',
        x: Math.random() * w,
        y: dir < 0 ? h + Math.random() * 80 : -Math.random() * 80,
        vx: (Math.random() - 0.5) * 0.7,
        vy: dir * (0.6 + Math.random() * 1.4),
        r: 1.4 + Math.random() * 2.8,
        color: pick(colors),
        alpha: 0.72,
        life: 0,
        maxLife: 180 + Math.random() * 140,
      });
    }
  };

  const spawnShockwave = (cx, cy, color, maxR = Math.max(w, h) * 0.68, lineWidth = 4) => {
    waves.push({ cx, cy, r: 8, maxR, color, lineWidth, alpha: 0.95 });
  };

  const setRays = (on, color = '#ffd65c') => {
    rays.on = on;
    rays.color = color;
  };

  const stopVortex = () => {
    vortex.on = false;
    for (let i = particles.length - 1; i >= 0; i--) {
      if (particles[i].mode === 'vortex') particles.splice(i, 1);
    }
  };

  const tick = () => {
    if (dead) return;
    ctx.clearRect(0, 0, w, h);

    // Rayos cinemáticos de fondo (Sobresaliente)
    if (rays.on || rays.alpha > 0.01) {
      rays.alpha += ((rays.on ? 0.22 : 0) - rays.alpha) * 0.05;
      rays.angle += 0.0035;
      if (rays.alpha > 0.005) {
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(rays.angle);
        const rad = Math.hypot(w, h) * 0.65;
        const n = 12;
        for (let i = 0; i < n; i++) {
          ctx.rotate((Math.PI * 2) / n);
          const grad = ctx.createLinearGradient(0, 0, rad, 0);
          grad.addColorStop(0, rays.color);
          grad.addColorStop(1, 'transparent');
          ctx.globalAlpha = rays.alpha * (isDark() ? 0.85 : 0.45);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(rad, -rad * 0.075);
          ctx.lineTo(rad, rad * 0.075);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Ondas de choque
    for (let i = waves.length - 1; i >= 0; i--) {
      const sw = waves[i];
      sw.r += (sw.maxR - sw.r) * 0.11 + 4;
      sw.alpha *= 0.91;
      if (sw.alpha < 0.02 || sw.r >= sw.maxR) {
        waves.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.cx, sw.cy, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = sw.alpha * (isDark() ? 0.95 : 0.68);
      ctx.lineWidth = Math.max(1, sw.lineWidth * sw.alpha);
      ctx.stroke();
      ctx.restore();
    }

    // Partículas
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += 1;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      if (p.mode === 'converge') {
        p.x += (p.tx - p.x) * p.spd;
        p.y += (p.ty - p.y) * p.spd;
        const d = Math.hypot(p.tx - p.x, p.ty - p.y);
        p.alpha = Math.min(1, d / 36) * (1 - p.life / p.maxLife);
      } else if (p.mode === 'burst') {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha = Math.max(0, 1 - p.life / p.maxLife);
      } else if (p.mode === 'vortex') {
        p.angle += p.angVel * (1 + vortex.strength * 0.8);
        p.radius = Math.max(18, p.radius - p.radVel * (0.4 + vortex.strength * 0.7));
        p.x = vortex.cx + Math.cos(p.angle) * p.radius;
        p.y = vortex.cy + Math.sin(p.angle) * p.radius;
        p.alpha = Math.min(0.9, p.life / 20) * (1 - p.life / p.maxLife);
      } else if (p.mode === 'ember') {
        p.x += p.vx + Math.sin(p.life * 0.04) * 0.35;
        p.y += p.vy;
        p.alpha = Math.sin((p.life / p.maxLife) * Math.PI) * 0.75;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    get center() { return { x: w / 2, y: h / 2 }; },
    spawnConverge,
    spawnBurst,
    spawnVortex,
    setVortexStrength: (s) => { vortex.strength = s; },
    stopVortex,
    spawnEmbers,
    spawnShockwave,
    setRays,
    destroy: () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.remove();
    },
  };
}

/* Helper seguro para animar con GSAP o fallback a Web Animations API */
function tween(el, toVars, { from, duration = 0.45, ease = 'power3.out', delay = 0 } = {}) {
  if (!el) return;
  if (window.gsap) {
    if (from) window.gsap.fromTo(el, from, { ...toVars, duration, ease, delay });
    else window.gsap.to(el, { ...toVars, duration, ease, delay });
    return;
  }
  const kf = [];
  if (from) kf.push(from);
  kf.push(toVars);
  try {
    el.animate(kf, { duration: duration * 1000, delay: delay * 1000, easing: 'cubic-bezier(.22,.7,.25,1)', fill: 'forwards' });
  } catch {}
}

/* ==========================================================================
   1. ENTRADA DEL RESIDENTE (Soy yo · Entrar → Sala de espera · ~3.9 s)
   ========================================================================== */
export function playResidentEntrance(prof, onSwapView) {
  if (isReduced() || !prof) {
    onSwapView?.();
    return;
  }
  const grade = prof.grade || prof.ciclo || 'R2';
  const pal = paletteFor(grade);
  const displayName = String(prof.short || prof.name || 'Residente').trim();

  const overlay = document.createElement('div');
  overlay.className = 'rc-overlay rc-entrance';
  overlay.setAttribute('aria-hidden', 'true');
  applyPalette(overlay, pal);

  overlay.innerHTML = `
    <div class="rc-vignette"></div>
    <div class="rc-sheen" data-rc-sheen></div>
    <div class="rc-flash" data-rc-flash></div>
    <div class="rc-entrance-core" data-rc-core>
      <div class="rc-gem-wrap">
        <div class="rc-gem-halo" data-rc-halo></div>
        <div class="rc-gem-ring" data-rc-ring></div>
        ${gemaSVG(grade, 112, 'rc-gem')}
      </div>
      <p class="rc-kicker" data-rc-kicker>${esc(grade)}${prof.num ? ` · Nº ${esc(prof.num)}` : ''} · Identidad confirmada</p>
      <h2 class="rc-name" data-rc-name>${esc(displayName)}</h2>
      <p class="rc-sub" data-rc-sub>Ingresando a sala de espera</p>
    </div>
  `;
  document.body.appendChild(overlay);

  const fx = createCineCanvas(overlay, { fixed: true });
  const gem = overlay.querySelector('.rc-gem');
  const halo = overlay.querySelector('[data-rc-halo]');
  const ring = overlay.querySelector('[data-rc-ring]');
  const sheen = overlay.querySelector('[data-rc-sheen]');
  const flash = overlay.querySelector('[data-rc-flash]');
  const core = overlay.querySelector('[data-rc-core]');
  const kicker = overlay.querySelector('[data-rc-kicker]');
  const nameEl = overlay.querySelector('[data-rc-name]');
  const subEl = overlay.querySelector('[data-rc-sub]');

  (async () => {
    // Fase 1 (0.0s): Aparición + destello diagonal + partículas convergiendo en la gema
    tween(overlay, { opacity: 1 }, { from: { opacity: 0 }, duration: 0.32 });
    tween(sheen, { opacity: 0, xPercent: 135 }, { from: { opacity: 0.85, xPercent: -85 }, duration: 1.05, ease: 'power2.inOut' });
    tween(gem, { opacity: 1, scale: 1.05 }, { from: { opacity: 0, scale: 0.28 }, duration: 1.05, ease: 'back.out(1.5)' });
    tween(halo, { opacity: 0.65, scale: 1.08 }, { from: { opacity: 0, scale: 0.45 }, duration: 1.05 });
    fx.spawnConverge(fx.center.x, fx.center.y - 36, 75, pal.colors);

    await wait(1180);

    // Fase 2 (1.18s): Golpe de confirmación + explosión radial + micro-shake
    tween(gem, { scale: 0.86 }, { duration: 0.1, ease: 'power2.in' });
    await wait(105);
    tween(gem, { scale: 1.12 }, { duration: 0.42, ease: 'elastic.out(1, 0.48)' });
    tween(ring, { opacity: 0, scale: 2.35 }, { from: { opacity: 0.92, scale: 0.72 }, duration: 0.88, ease: 'power3.out' });
    tween(flash, { opacity: 0 }, { from: { opacity: isDark() ? 0.58 : 0.44 }, duration: 0.58, ease: 'power2.out' });

    fx.spawnBurst(fx.center.x, fx.center.y - 36, 80, pal.colors, { speed: 10.5, gravity: 0.035, sizeMax: 4.0, life: 78 });
    fx.spawnShockwave(fx.center.x, fx.center.y - 36, pal.b, Math.max(window.innerWidth, window.innerHeight) * 0.68, 4.5);
    fx.spawnShockwave(fx.center.x, fx.center.y - 36, '#ffffff', Math.max(window.innerWidth, window.innerHeight) * 0.45, 2.2);
    shakeElement(core, { intensity: 8.5, duration: 380, rotation: 0.95 });
    vibrate([20, 30, 35]);

    tween(kicker, { opacity: 1, y: 0 }, { from: { opacity: 0, y: 12 }, duration: 0.48 });
    tween(nameEl, { opacity: 1, letterSpacing: '0.05em', scale: 1 }, { from: { opacity: 0, letterSpacing: '0.28em', scale: 0.9 }, duration: 0.72, ease: 'power3.out' });
    tween(subEl, { opacity: 0.78, y: 0 }, { from: { opacity: 0, y: 10 }, duration: 0.5, delay: 0.2 });

    await wait(1620);

    // Fase 3 (2.90s): Montar la sala de espera detrás y abrirla con iris suave
    onSwapView?.();
    await wait(100);

    const view = document.getElementById('view');
    if (view && typeof view.animate === 'function') {
      view.animate(
        [
          { clipPath: 'circle(0% at 50% 48%)', opacity: 0.45 },
          { clipPath: 'circle(135% at 50% 48%)', opacity: 1 },
        ],
        { duration: 900, easing: 'cubic-bezier(.65, 0, .2, 1)' },
      );
    }
    tween(overlay, { opacity: 0, scale: 1.07 }, { duration: 0.85, ease: 'power2.inOut' });

    await wait(900);
    fx.destroy();
    overlay.remove();
  })();
}

/* ==========================================================================
   1B. FONDO AMBIENTAL EN SALA DE ESPERA (Partículas suaves del grado)
   ========================================================================== */
export function mountWaitAmbient(container, grade = 'R2') {
  if (!container || isReduced()) return { pulseArmed: () => {}, cleanup: () => {} };
  const pal = paletteFor(grade);
  const canvas = document.createElement('canvas');
  canvas.className = 'rc-wait-ambient';
  canvas.setAttribute('aria-hidden', 'true');
  container.prepend(canvas);

  const ctx = canvas.getContext('2d');
  let w = 1;
  let h = 1;
  let raf = 0;
  let dead = false;
  let boost = 1;
  const waves = [];

  const resize = () => {
    w = Math.max(1, window.innerWidth);
    h = Math.max(1, window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const count = w < 600 ? 22 : 34;
  const dots = Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.35,
    vy: -0.15 - Math.random() * 0.35,
    r: 1.2 + Math.random() * 2.1,
    c: Math.random() > 0.3 ? pal.b : pal.a,
    a: 0.18 + Math.random() * 0.38,
  }));

  const tick = () => {
    if (dead) return;
    if (!document.hidden) {
      ctx.clearRect(0, 0, w, h);
      boost += (1 - boost) * 0.04;
      for (let i = waves.length - 1; i >= 0; i--) {
        const sw = waves[i];
        sw.r += 10;
        sw.a *= 0.93;
        if (sw.a < 0.02) { waves.splice(i, 1); continue; }
        ctx.save();
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, sw.r, 0, Math.PI * 2);
        ctx.strokeStyle = pal.b;
        ctx.globalAlpha = sw.a;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
      for (const d of dots) {
        d.x += d.vx * boost;
        d.y += d.vy * boost;
        if (d.y < -10) { d.y = h + 10; d.x = Math.random() * w; }
        if (d.x < -10) d.x = w + 10;
        if (d.x > w + 10) d.x = -10;
        ctx.save();
        ctx.globalAlpha = d.a * (isDark() ? 1 : 0.65);
        ctx.fillStyle = d.c;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    pulseArmed: () => {
      boost = 5.5;
      waves.push({ r: 24, a: 0.85 });
      vibrate([18, 25, 22]);
    },
    cleanup: () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.remove();
    },
  };
}

/* ==========================================================================
   2. INICIO DE EXAMEN (Señal → Sello con peso → Reglas → Conteo 3·2·1 · ~7.2 s)
   ========================================================================== */
export function playExamLaunchCine(root, { grade = 'R2', ini = 'DR', topic = 'Cirugía General', rules = [], timers = {}, resuming = false }) {
  if (resuming) return Promise.resolve();
  const host = root.querySelector('[data-bo-intro]');
  if (!host) return Promise.resolve();

  const pal = paletteFor(grade);
  const reduced = isReduced();

  host.innerHTML = `
    <div class="rc-launch" data-rc-launch>
      <div class="rc-vignette"></div>
      <div class="rc-bar rc-bar--top" data-rc-bar-t></div>
      <div class="rc-bar rc-bar--bot" data-rc-bar-b></div>
      <div class="rc-flash" data-rc-flash></div>
      <div class="rc-launch-stage" data-rc-stage>
        <div class="rc-launch-seal-phase" data-rc-seal-phase>
          <div class="rc-seal-drop" data-rc-seal>
            <div class="rc-seal-aura"></div>
            <div class="rc-seal-badge">
              ${gemaSVG(grade, 134)}
              <span class="rc-seal-ini">${esc(ini || grade)}</span>
            </div>
          </div>
          <p class="rc-launch-kicker" data-rc-kicker>Anfiteatro · Evaluación ${esc(grade)}</p>
          <h1 class="rc-launch-title" data-rc-title>${esc(topic || 'Evaluación en curso')}</h1>
          <p class="rc-launch-sub" data-rc-sub>La Dra. Araceli Hernández Vargas inició tu examen.</p>
        </div>

        <div class="rc-launch-rules-phase" data-rc-rules-phase hidden>
          <p class="rc-rules-head">${esc(topic || 'Cirugía General')} · Reglas del examen</p>
          <ol class="rc-rules-list" data-rc-rules>
            ${rules.map((r, i) => `<li><span class="rc-rn">0${i + 1}</span><span>${esc(r)}</span></li>`).join('')}
          </ol>
          <div class="rc-countdown-box">
            <div class="rc-countdown-ring" data-rc-cring></div>
            <div class="rc-countdown-num" data-rc-cnum>3</div>
          </div>
          <p class="rc-countdown-lbl" data-rc-clbl>Preparando primera pregunta</p>
        </div>
      </div>
    </div>
  `;

  const launch = host.querySelector('[data-rc-launch]');
  applyPalette(launch, pal);

  if (reduced) {
    host.querySelector('[data-rc-seal-phase]').hidden = true;
    const rp = host.querySelector('[data-rc-rules-phase]');
    rp.hidden = false;
    rp.querySelectorAll('li').forEach((li) => { li.style.opacity = '1'; li.style.transform = 'none'; });
    const cnum = rp.querySelector('[data-rc-cnum]');
    if (cnum) { cnum.style.opacity = '1'; cnum.textContent = 'Listo'; cnum.style.fontSize = '28px'; }
    return new Promise((resolve) => {
      timers.done = setTimeout(resolve, 2600);
    });
  }

  const fx = createCineCanvas(launch);
  const stage = launch.querySelector('[data-rc-stage]');
  const barT = launch.querySelector('[data-rc-bar-t]');
  const barB = launch.querySelector('[data-rc-bar-b]');
  const flash = launch.querySelector('[data-rc-flash]');
  const sealPhase = launch.querySelector('[data-rc-seal-phase]');
  const rulesPhase = launch.querySelector('[data-rc-rules-phase]');
  const seal = launch.querySelector('[data-rc-seal]');
  const kicker = launch.querySelector('[data-rc-kicker]');
  const title = launch.querySelector('[data-rc-title]');
  const sub = launch.querySelector('[data-rc-sub]');
  const cnum = launch.querySelector('[data-rc-cnum]');
  const cring = launch.querySelector('[data-rc-cring]');
  const clbl = launch.querySelector('[data-rc-clbl]');

  let cancelled = false;
  const stops = [];
  const track = (id) => { stops.push(() => clearTimeout(id)); return id; };
  timers.cineCleanup = () => {
    cancelled = true;
    stops.forEach((fn) => fn());
    fx.destroy();
  };

  return new Promise((resolve) => {
    const step = (ms, fn) => track(setTimeout(() => { if (!cancelled && root.isConnected) fn(); }, ms));

    // 0.00 s — Onda de choque de señal + cierre de franjas letterbox + shake inicial
    fx.spawnShockwave(fx.center.x, fx.center.y, pal.b, Math.max(window.innerWidth, window.innerHeight) * 0.72, 5);
    fx.spawnBurst(fx.center.x, fx.center.y, 48, pal.colors, { speed: 8.5, gravity: 0.02, life: 65 });
    tween(barT, { scaleY: 1 }, { from: { scaleY: 0 }, duration: 0.55, ease: 'power3.out' });
    tween(barB, { scaleY: 1 }, { from: { scaleY: 0 }, duration: 0.55, ease: 'power3.out' });
    shakeElement(stage, { intensity: 9.5, duration: 380, rotation: 0.9 });
    vibrate([28, 35, 42]);

    // 0.35 s — Caída del sello con peso físico
    step(350, () => {
      tween(seal, { opacity: 1, scale: 1 }, { from: { opacity: 0, scale: 2.25 }, duration: 0.45, ease: 'power4.in' });
    });

    // 0.80 s — Impacto del sello (segundo shake seco + doble shockwave + título)
    step(800, () => {
      shakeElement(stage, { intensity: 8.5, duration: 320, rotation: 0.75 });
      vibrate(32);
      fx.spawnShockwave(fx.center.x, fx.center.y - 48, pal.b, Math.max(window.innerWidth, window.innerHeight) * 0.58, 4);
      fx.spawnShockwave(fx.center.x, fx.center.y - 48, '#ffffff', Math.max(window.innerWidth, window.innerHeight) * 0.38, 2);
      fx.spawnBurst(fx.center.x, fx.center.y - 48, 56, pal.colors, { speed: 9.5, gravity: 0.05, life: 72 });
      tween(flash, { opacity: 0 }, { from: { opacity: isDark() ? 0.42 : 0.3 }, duration: 0.42 });
      tween(kicker, { opacity: 1, y: 0 }, { from: { opacity: 0, y: 12 }, duration: 0.42 });
      tween(title, { opacity: 1, y: 0 }, { from: { opacity: 0, y: 16 }, duration: 0.52, delay: 0.1 });
      tween(sub, { opacity: 0.78, y: 0 }, { from: { opacity: 0, y: 10 }, duration: 0.45, delay: 0.2 });
    });

    // 2.85 s — Transición hacia reglas en cascada + conteo 3·2·1
    step(2850, () => {
      tween(sealPhase, { opacity: 0, scale: 0.92 }, { duration: 0.28, ease: 'power2.in' });
    });

    step(3140, () => {
      sealPhase.hidden = true;
      rulesPhase.hidden = false;
      const items = [...rulesPhase.querySelectorAll('li')];
      items.forEach((li, i) => {
        tween(li, { opacity: 1, x: 0 }, { from: { opacity: 0, x: -22 }, duration: 0.38, delay: i * 0.1, ease: 'power3.out' });
      });
    });

    const hitCount = (num, intensity, vib) => {
      if (cnum) {
        cnum.textContent = String(num);
        tween(cnum, { opacity: 1, scale: 1 }, { from: { opacity: 0, scale: 2.4 }, duration: 0.42, ease: 'power3.out' });
      }
      if (cring) {
        tween(cring, { opacity: 0, scale: 2.35 }, { from: { opacity: 0.9, scale: 0.68 }, duration: 0.7, ease: 'power2.out' });
      }
      if (clbl) clbl.textContent = num === 1 ? 'Iniciando evaluación…' : `Primera pregunta en ${num} s`;
      fx.spawnShockwave(fx.center.x, fx.center.y + 110, pal.b, Math.min(window.innerWidth, window.innerHeight) * 0.58, 3.8);
      shakeElement(stage, { intensity, duration: 260, rotation: intensity * 0.095 });
      vibrate(vib);
    };

    step(3950, () => hitCount(3, 5, 18));
    step(5000, () => hitCount(2, 7.5, 26));
    step(6050, () => {
      hitCount(1, 12, [32, 25, 48]);
      fx.spawnBurst(fx.center.x, fx.center.y + 110, 56, pal.colors, { speed: 10.5, gravity: 0.03, life: 55 });
    });

    // 6.95 s — Destello final + apertura de franjas letterbox → Pregunta 1
    step(6950, () => {
      tween(flash, { opacity: 0 }, { from: { opacity: isDark() ? 0.65 : 0.48 }, duration: 0.44 });
      tween(barT, { scaleY: 0 }, { duration: 0.4, ease: 'power2.in' });
      tween(barB, { scaleY: 0 }, { duration: 0.4, ease: 'power2.in' });
    });

    timers.done = step(7320, () => {
      fx.destroy();
      resolve();
    });
  });
}

/* ==========================================================================
   3. FINAL Y REVELACIÓN DE CALIFICACIÓN (~9.8 s + auto-cierre 18 s)
   ========================================================================== */
export function playScoreRevealCine(root, { pct, correct, total, name, confirmed, grade = 'R2' }, onDone) {
  const reduced = isReduced();
  const verdict = pct == null ? 'En revisión'
    : pct >= 90 ? 'Sobresaliente'
      : pct >= 80 ? 'Muy bien'
        : pct >= 60 ? 'Aprobado'
          : 'Por reforzar';
  const tier = pct == null ? 'wait'
    : pct >= 90 ? 'high'
      : pct >= 80 ? 'good'
        : pct >= 60 ? 'mid'
          : 'low';
  const pal = paletteFor(grade, tier === 'good' ? null : tier);

  root.innerHTML = `
    <section class="rc-score-cine is-tier-${tier}" aria-label="Resultado del examen" data-rc-score-root>
      <div class="rc-vignette"></div>
      <div class="rc-score-blackout" data-rc-blackout></div>
      <div class="rc-score-dot" data-rc-dot></div>
      <div class="rc-flash" data-rc-flash></div>

      <div class="rc-score-inner" data-rc-inner>
        <p class="rc-launch-kicker" style="opacity:1">Anfiteatro · Entrega ${esc(grade)}</p>
        <h2 class="rc-launch-title" style="opacity:1;font-size:clamp(22px,5.4vw,34px);margin-bottom:4px">
          ${confirmed ? 'Examen entregado' : 'Respuestas guardadas'}
        </h2>
        <p class="rc-launch-sub" style="opacity:0.78;margin-bottom:8px">${esc(name)}</p>

        <div class="rc-score-dial" data-rc-dial>
          <div class="rc-orbit-ring" data-rc-orb1></div>
          <div class="rc-orbit-ring rc-orbit-ring--inner" data-rc-orb2></div>
          <svg class="rc-score-svg" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" pathLength="100"/>
            <circle class="is-fill" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="0 100" data-bo-ring/>
          </svg>
          <p class="rc-score-num" data-bo-score aria-live="off">${pct == null ? '—' : reduced ? `${pct}%` : '0%'}</p>
        </div>

        <p class="rc-score-status" data-rv-status>${pct == null ? 'Esperando confirmación…' : 'Procesando respuestas…'}</p>
        <p class="rc-score-verdict" data-rc-verdict>${esc(verdict)}</p>
        ${pct == null
          ? '<p class="rc-score-late" data-rc-late>Esperando la confirmación de la calificación.</p>'
          : `<p class="rc-score-late" data-rc-late style="margin:0;font-family:'JetBrains Mono',monospace;font-size:13px">${correct} de ${total} aciertos</p>
             <div class="rc-score-bar rc-score-late" data-rc-late aria-hidden="true"><i style="--w:${total ? Math.round((correct / total) * 100) : 0}%"></i></div>`}
        <button class="nx-btn pri rc-score-late" type="button" data-bo-view-review data-rc-late>Continuar</button>
        <p class="anf-rv-sr" role="status">${pct == null ? 'Calificación en revisión' : `Calificación: ${pct}%. ${verdict}. ${correct} de ${total} aciertos.`}</p>
      </div>
    </section>
  `;
  root.classList.add('is-score');

  const section = root.querySelector('[data-rc-score-root]');
  applyPalette(section, pal);
  const inner = section.querySelector('[data-rc-inner]');
  const value = section.querySelector('[data-bo-score]');
  const ring = section.querySelector('[data-bo-ring]');
  const status = section.querySelector('[data-rv-status]');
  const verdictEl = section.querySelector('[data-rc-verdict]');
  const lateEls = [...section.querySelectorAll('[data-rc-late]')];
  const button = section.querySelector('[data-bo-view-review]');
  const blackout = section.querySelector('[data-rc-blackout]');
  const dot = section.querySelector('[data-rc-dot]');
  const flash = section.querySelector('[data-rc-flash]');
  const orb1 = section.querySelector('[data-rc-orb1]');
  const orb2 = section.querySelector('[data-rc-orb2]');

  let raf = 0;
  let fx = null;
  const timers = [];
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    cancelAnimationFrame(raf);
    fx?.destroy();
    if (root.isConnected) onDone();
  };
  button.addEventListener('click', finish, { once: true });

  const revealAllInstant = () => {
    if (pct != null) {
      value.textContent = `${pct}%`;
      ring.setAttribute('stroke-dasharray', `${pct} 100`);
    }
    if (status) status.textContent = '';
    verdictEl.style.opacity = '1';
    verdictEl.style.transform = 'none';
    lateEls.forEach((el) => { el.style.opacity = '1'; el.style.transform = 'none'; });
    button.focus({ preventScroll: true });
  };

  if (reduced || pct == null) {
    revealAllInstant();
    timers.push(setTimeout(finish, 7500));
    return;
  }

  fx = createCineCanvas(section, { fixed: true });
  const at = (ms, fn) => timers.push(setTimeout(() => { if (!finished && root.isConnected) fn(); }, ms));

  // 0.0 s — Entrada de escena + remolino de tensión
  tween(inner, { opacity: 1, y: 0 }, { from: { opacity: 0, y: 18 }, duration: 0.55 });
  tween(orb1, { opacity: 0.85 }, { from: { opacity: 0 }, duration: 0.6, delay: 0.35 });
  tween(orb2, { opacity: 0.9 }, { from: { opacity: 0 }, duration: 0.6, delay: 0.45 });

  const LINES = ['Sellando tus respuestas…', 'Verificando con la clave…', 'Calculando puntaje…', 'Tu calificación es…'];

  // 0.85 s — Tensión creciente (remolino + rotación acelerada + cifras borrosas + micro-vibración)
  at(850, () => {
    section.classList.add('is-suspense');
    fx.spawnVortex(fx.center.x, fx.center.y, 78, pal.colors);
    const dur = 5300;
    const t0 = performance.now();
    let lastShuffle = 0;
    let lastLine = -1;
    let rot1 = 0;
    let rot2 = 0;

    const tick = (now) => {
      if (finished || !root.isConnected || section.classList.contains('is-blackout')) return;
      const k = Math.min(1, (now - t0) / dur);
      fx.setVortexStrength(0.6 + k * 3.0);
      rot1 += 1.2 + k * 9.8;
      rot2 -= 1.8 + k * 12.8;
      if (orb1) orb1.style.transform = `rotate(${rot1.toFixed(1)}deg) scale(${(1 - k * 0.1).toFixed(3)})`;
      if (orb2) orb2.style.transform = `rotate(${rot2.toFixed(1)}deg) scale(${(1 - k * 0.12).toFixed(3)})`;

      if (now - lastShuffle > 65) {
        lastShuffle = now;
        value.textContent = `${10 + Math.floor(Math.random() * 90)}%`;
      }
      // Micro-vibración de tensión en el último tercio
      if (k > 0.6) {
        const amp = (k - 0.6) * 5.6;
        const jx = (Math.random() * 2 - 1) * amp;
        const jy = (Math.random() * 2 - 1) * amp;
        inner.style.transform = `translate3d(${jx.toFixed(1)}px, ${jy.toFixed(1)}px, 0)`;
      }
      const li = Math.min(LINES.length - 1, Math.floor(k * LINES.length));
      if (li !== lastLine && status) {
        lastLine = li;
        status.textContent = LINES[li];
      }
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });

  // 6.20 s — Apagón breve (0.65 s): todo colapsa a un punto luminoso
  at(6200, () => {
    cancelAnimationFrame(raf);
    inner.style.transform = '';
    section.classList.add('is-blackout');
    fx.stopVortex();
    tween(blackout, { opacity: 0.95 }, { duration: 0.2, ease: 'power2.in' });
    tween(dot, { opacity: 1, scale: 1.5 }, { from: { opacity: 0, scale: 0.2 }, duration: 0.28, ease: 'power2.out' });
    value.textContent = '';
    if (status) status.textContent = '';
  });

  // 6.85 s — EL GOLPE: screen shake fuerte + onda + explosión diferenciada por calificación
  at(6850, () => {
    section.classList.remove('is-suspense', 'is-blackout');
    tween(blackout, { opacity: 0 }, { duration: 0.45, ease: 'power2.out' });
    tween(dot, { opacity: 0, scale: 4.8 }, { duration: 0.34, ease: 'power2.out' });
    tween(flash, { opacity: 0 }, { from: { opacity: tier === 'high' ? 0.82 : 0.62 }, duration: 0.68, ease: 'power2.out' });

    value.textContent = `${pct}%`;
    tween(value, { opacity: 1, scale: 1 }, { from: { opacity: 0, scale: 2.4 }, duration: 0.5, ease: 'back.out(1.4)' });

    // Shake fuerte según el desempeño
    const shakeStrength = tier === 'high' ? 18 : tier === 'low' ? 16 : tier === 'good' ? 15 : 12;
    shakeElement(inner, { intensity: shakeStrength, duration: 680, rotation: 1.45 });
    vibrate(tier === 'high' ? [70, 30, 110, 30, 150] : [90, 40, 140]);

    // Espectáculo en canvas adaptado al tier
    const { x: cx, y: cy } = fx.center;
    fx.spawnShockwave(cx, cy, pal.b, Math.max(window.innerWidth, window.innerHeight) * 0.78, 6);
    fx.spawnShockwave(cx, cy, '#ffffff', Math.max(window.innerWidth, window.innerHeight) * 0.5, 3);

    if (tier === 'high') {
      fx.setRays(true, pal.b);
      fx.spawnBurst(cx, cy, 120, pal.colors, { speed: 12.5, gravity: 0.075, sizeMax: 4.8, life: 110 });
      fx.spawnEmbers(36, pal.colors, -1);
    } else if (tier === 'good') {
      fx.spawnBurst(cx, cy, 90, pal.colors, { speed: 10.5, gravity: 0.06, sizeMax: 4.2, life: 95 });
      fx.spawnEmbers(26, pal.colors, -1);
    } else if (tier === 'mid') {
      fx.spawnBurst(cx, cy, 60, pal.colors, { speed: 8.5, gravity: 0.06, sizeMax: 3.5, life: 85 });
    } else {
      // Por reforzar: golpe pesado y ceniza lenta cayendo, sin confeti festivo
      fx.spawnBurst(cx, cy, 46, pal.colors, { speed: 7.2, gravity: 0.16, sizeMax: 3.4, life: 80 });
      fx.spawnEmbers(28, pal.colors, 1);
    }

    // Llenado rápido del anillo
    const t0 = performance.now();
    const fill = (now) => {
      const k = Math.min(1, (now - t0) / 680);
      const eased = 1 - (1 - k) ** 3;
      ring.setAttribute('stroke-dasharray', `${(pct * eased).toFixed(2)} 100`);
      if (k < 1 && !finished && root.isConnected) raf = requestAnimationFrame(fill);
    };
    raf = requestAnimationFrame(fill);
  });

  // 7.95 s — Veredicto, aciertos, barra y botón Continuar
  at(7950, () => {
    tween(verdictEl, { opacity: 1, y: 0 }, { from: { opacity: 0, y: 16 }, duration: 0.52, ease: 'power3.out' });
    lateEls.forEach((el, i) => {
      tween(el, { opacity: 1, y: 0 }, { from: { opacity: 0, y: 12 }, duration: 0.46, delay: 0.12 + i * 0.09, ease: 'power3.out' });
    });
    button.focus({ preventScroll: true });
  });

  // Auto-cierre generoso (18 s) para que alcance a leer la nota
  timers.push(setTimeout(finish, 18000));
}

/* ==========================================================================
   4. TIMBRE DE SESIÓN CERRADA (Caída física + micro-shake)
   ========================================================================== */
export function animateClosedStamp(closedRoot, grade = 'R2') {
  if (!closedRoot) return;
  const card = closedRoot.querySelector('.bo-closed-card');
  if (!card) return;
  const pal = paletteFor(grade);
  applyPalette(card, pal);

  let stamp = card.querySelector('.rc-closed-stamp');
  if (!stamp) {
    stamp = document.createElement('div');
    stamp.className = 'rc-closed-stamp';
    stamp.textContent = 'Sesión cerrada';
    const kicker = card.querySelector('.bo-closed-kicker');
    if (kicker) kicker.after(stamp);
    else card.prepend(stamp);
  }

  if (isReduced()) return;

  tween(card, { opacity: 1, y: 0, scale: 1 }, { from: { opacity: 0, y: 20, scale: 0.95 }, duration: 0.48, ease: 'power3.out' });
  tween(stamp, { opacity: 1, scale: 1, rotation: -3.5 }, { from: { opacity: 0, scale: 2.7, rotation: -16 }, duration: 0.38, delay: 0.34, ease: 'power4.in' });

  setTimeout(() => {
    if (!card.isConnected) return;
    shakeElement(card, { intensity: 7.5, duration: 290, rotation: 0.8 });
    vibrate(28);
  }, 690);
}
