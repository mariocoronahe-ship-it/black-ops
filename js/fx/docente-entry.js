/* ==========================================================================
   Black Ops · Entrada cinematográfica al Panel de la Dra. Hernández
   Secuencia (~3.4 s, se puede saltar con un toque):
   1. Barrido láser y "VERIFICANDO CREDENCIAL…"
   2. Anillos biométricos que se cierran sobre el sello «AH»
   3. Destello, "ACCESO CONCEDIDO" y el nombre que se descifra
   4. La capa se abre como compuerta y deja ver el panel
   Se monta en <body>, así sobrevive al cierre de la portada.
   ========================================================================== */

import { scrambleText } from './bo-scramble.js?v=20261204a';
import { boSfx } from './bo-sfx.js?v=20261204a';
import { ALL_RESIDENTS } from '../perfil.js?v=20261203c';

const STYLE_ID = 'bo-dentry-style-sc';
const CSS = `
.bo-dentry{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;overflow:hidden;background:radial-gradient(ellipse 60% 35% at 50% -5%,rgba(170,200,220,.16),transparent 70%),linear-gradient(180deg,#0b1015,#06090c 60%);color:#f2f8fd;font-family:'Inter',system-ui,sans-serif;cursor:pointer}
.bo-dentry::before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 55% 42% at 50% 50%,rgba(190,225,255,.16),transparent 70%);opacity:0;transition:opacity .9s ease}
.bo-dentry.s2::before{opacity:1}
.bo-dentry-boxes{position:absolute;inset:0;display:grid;grid-template-columns:repeat(6,1fr);gap:26px;padding:60px 70px;align-content:start;filter:blur(9px);opacity:0;transition:opacity 1.2s ease}
.bo-dentry-boxes i{height:120px;border-radius:4px;background:linear-gradient(180deg,#123040,#0a1a24);box-shadow:0 0 50px rgba(70,160,210,.35);animation:boDeFlick 5s steps(1) infinite}.bo-dentry-boxes i:nth-child(5){background:linear-gradient(180deg,#4a1018,#200810);box-shadow:0 0 60px rgba(230,40,60,.45)}
.bo-dentry-boxes i:nth-child(2){animation-delay:-1.3s}.bo-dentry-boxes i:nth-child(3){animation-delay:-2.6s}.bo-dentry-boxes i:nth-child(4){animation-delay:-3.7s}
.bo-dentry.s1 .bo-dentry-boxes{opacity:.42}
.bo-dentry-grid{position:absolute;inset:-20%;background-image:linear-gradient(rgba(200,230,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(200,230,255,.05) 1px,transparent 1px);background-size:46px 46px;-webkit-mask:radial-gradient(ellipse 55% 50% at 50% 50%,#000 10%,transparent 72%);mask:radial-gradient(ellipse 55% 50% at 50% 50%,#000 10%,transparent 72%);animation:boDeGrid 16s linear infinite;opacity:0;transition:opacity 1s ease}
.bo-dentry.s1 .bo-dentry-grid{opacity:1}
.bo-dentry-scan{position:absolute;left:0;right:0;height:1px;top:-4px;background:linear-gradient(90deg,transparent,rgba(255,68,88,.7) 20%,#fff 50%,rgba(255,68,88,.7) 80%,transparent);box-shadow:0 0 22px 6px rgba(255,40,70,.4);animation:boDeScan 1.2s cubic-bezier(.6,0,.3,1) .1s forwards}
.bo-dentry-bars{position:absolute;inset:0;pointer-events:none}
.bo-dentry-bars i{position:absolute;left:0;right:0;height:12vh;background:#03060a;z-index:4;transition:transform 1s cubic-bezier(.7,0,.2,1)}
.bo-dentry-bars i:first-child{top:0;border-bottom:1px solid rgba(200,230,255,.14)}
.bo-dentry-bars i:last-child{bottom:0;border-top:1px solid rgba(200,230,255,.14)}
.bo-dentry-hud{position:absolute;inset:max(15vh,90px) 6vw;pointer-events:none}
.bo-dentry-hud b{position:absolute;width:22px;height:22px;border:1px solid rgba(220,240,255,.55)}
.bo-dentry-hud b:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}
.bo-dentry-hud b:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
.bo-dentry-hud b:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}
.bo-dentry-hud b:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
.bo-dentry-hud span{position:absolute;font:500 10px/1 'JetBrains Mono',monospace;letter-spacing:.22em;color:rgba(200,225,245,.55)}
.bo-dentry-hud span:nth-of-type(1){left:34px;top:6px}
.bo-dentry-hud span:nth-of-type(2){right:34px;bottom:6px}
.bo-dentry-core{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px;padding:0 20px}
.bo-dentry-status{font:500 11px/1 'JetBrains Mono',monospace;letter-spacing:.32em;color:rgba(200,225,245,.75);min-height:12px}
.bo-dentry.s3 .bo-dentry-status{color:#2fd39a;text-shadow:0 0 14px rgba(47,211,154,.5)}
.bo-dentry-seal{position:relative;width:min(150px,36vw);aspect-ratio:1;display:grid;place-items:center;margin:8px 0;border-radius:50%;background:radial-gradient(circle,rgba(220,240,255,.10),transparent 70%)}
.bo-dentry-seal em{font-style:normal;font-family:'Space Grotesk','Inter',system-ui,sans-serif;font-size:clamp(36px,9vw,50px);font-weight:300;letter-spacing:.04em;opacity:0;transform:scale(.8);transition:all .7s cubic-bezier(.2,1,.3,1);text-shadow:0 0 26px rgba(200,230,255,.6)}
.bo-dentry.s2 .bo-dentry-seal em{opacity:1;transform:none}
.bo-dentry-ring{position:absolute;inset:0;border-radius:50%;border:1px solid transparent;border-top-color:#f2f8fd;border-right-color:rgba(220,240,255,.3);opacity:0;transform:scale(1.7);transition:opacity .4s ease,transform 1.1s cubic-bezier(.2,.9,.2,1)}
.bo-dentry-ring.r2{inset:-14%;border-style:dashed;border-color:rgba(220,240,255,.22);border-top-color:#ff5a6b}
.bo-dentry-ring.r3{inset:-30%;border-color:rgba(220,240,255,.1);border-left-color:rgba(220,240,255,.6)}
.bo-dentry.s1 .bo-dentry-ring{opacity:1;transform:scale(1)}
.bo-dentry.s2 .bo-dentry-ring{animation:boDeSpin 4s linear infinite}
.bo-dentry.s2 .bo-dentry-ring.r2{animation:boDeSpin 7s linear infinite reverse}
.bo-dentry.s3 .bo-dentry-ring{border-top-color:#2fd39a}
.bo-dentry-kicker{font:500 10.5px/1.4 'JetBrains Mono',monospace;letter-spacing:.26em;color:rgba(200,225,245,.6);opacity:0;transform:translateY(8px);transition:all .7s ease}
.bo-dentry-name{margin:0;font-family:'Space Grotesk','Inter',system-ui,sans-serif;font-size:clamp(30px,6.4vw,66px);font-weight:400;letter-spacing:-.025em;line-height:1.04;min-height:1em;text-shadow:0 0 40px rgba(200,230,255,.28)}
.bo-dentry-name .r{color:#ff4458;text-shadow:0 0 24px rgba(255,40,70,.45)}
.bo-dentry-stats{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;opacity:0;transform:translateY(8px);transition:all .7s ease .25s}
.bo-dentry-stats span{font:500 10.5px/1 'JetBrains Mono',monospace;letter-spacing:.14em;padding:7px 11px;border-radius:3px;border:1px solid rgba(220,240,255,.18);background:rgba(220,240,255,.05);color:rgba(230,243,252,.85)}
.bo-dentry.s3 .bo-dentry-kicker,.bo-dentry.s3 .bo-dentry-stats{opacity:1;transform:none}
.bo-dentry-flash{position:absolute;inset:0;background:radial-gradient(circle,rgba(240,248,255,.9),rgba(200,230,255,.3) 30%,transparent 70%);opacity:0;pointer-events:none;z-index:3}
.bo-dentry.s3 .bo-dentry-flash{animation:boDeFlash 1s ease forwards}
.bo-dentry-skip{position:absolute;right:16px;bottom:calc(12vh + 12px);z-index:5;font:500 10px/1 'JetBrains Mono',monospace;letter-spacing:.16em;color:rgba(200,225,245,.4)}
.bo-dentry.is-out{cursor:default;pointer-events:none;background:transparent;transition:background .6s ease .5s}
.bo-dentry.is-out .bo-dentry-bars i:first-child{transform:translateY(-101%)}
.bo-dentry.is-out .bo-dentry-bars i:last-child{transform:translateY(101%)}
.bo-dentry.is-out .bo-dentry-core,.bo-dentry.is-out .bo-dentry-hud,.bo-dentry.is-out .bo-dentry-grid,.bo-dentry.is-out .bo-dentry-boxes,.bo-dentry.is-out::before,.bo-dentry.is-out .bo-dentry-skip{opacity:0;transform:scale(1.08);transition:opacity .55s ease,transform .8s cubic-bezier(.7,0,.3,1)}
@keyframes boDeScan{0%{top:-4px}100%{top:calc(100% + 4px)}}
@keyframes boDeGrid{to{transform:translate(46px,46px)}}
@keyframes boDeSpin{to{rotate:360deg}}
@keyframes boDeFlash{0%{opacity:0}15%{opacity:.55}100%{opacity:0}}
@keyframes boDeFlick{0%,100%{opacity:1}47%{opacity:1}48%{opacity:.55}49%{opacity:1}83%{opacity:.8}}
@media (prefers-reduced-motion:reduce){.bo-dentry *,.bo-dentry::before{animation:none!important;transition:opacity .2s ease!important}}
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS;
  document.head.appendChild(s);
}

/** Lanza la entrada. `onReveal` se llama cuando la capa empieza a abrirse. */
export function playDocenteEntry({ onReveal } = {}) {
  ensureStyle();
  document.querySelector('.bo-dentry')?.remove();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = 'bo-dentry';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `
    <div class="bo-dentry-boxes" aria-hidden="true">${'<i></i>'.repeat(12)}</div>
    <div class="bo-dentry-grid" aria-hidden="true"></div>
    <div class="bo-dentry-scan" aria-hidden="true"></div>
    <div class="bo-dentry-hud" aria-hidden="true"><b></b><b></b><b></b><b></b><span>NIVEL 5 · COORDINACIÓN</span><span>HGR 72 · CG</span></div>
    <div class="bo-dentry-core">
      <span class="bo-dentry-status" data-de-status>VERIFICANDO CREDENCIAL</span>
      <div class="bo-dentry-seal" aria-hidden="true">
        <i class="bo-dentry-ring"></i><i class="bo-dentry-ring r2"></i><i class="bo-dentry-ring r3"></i>
        <em>AH</em>
      </div>
      <span class="bo-dentry-kicker">COORDINACIÓN DOCENTE · CIRUGÍA GENERAL HGR 72</span>
      <h2 class="bo-dentry-name"><span data-de-name></span> <span class="r" data-de-last></span></h2>
      <div class="bo-dentry-stats"><span>${ALL_RESIDENTS.length} RESIDENTES</span><span>R1 · R2 · R3 · R4</span><span>CONTROL TOTAL DEL EXAMEN</span></div>
    </div>
    <div class="bo-dentry-flash" aria-hidden="true"></div>
    <div class="bo-dentry-bars" aria-hidden="true"><i></i><i></i></div>
    <span class="bo-dentry-skip">TOCA PARA OMITIR</span>
  `;
  document.body.appendChild(el);

  const status = el.querySelector('[data-de-status]');
  const name = el.querySelector('[data-de-name]');
  const last = el.querySelector('[data-de-last]');
  const timers = [];
  const at = (ms, fn) => timers.push(window.setTimeout(fn, reduced ? Math.min(ms, 300) : ms));
  let done = false;

  boSfx('granted');
  scrambleText(status, 'VERIFICANDO CREDENCIAL…', { duration: 500 });

  at(120, () => el.classList.add('s1'));
  at(700, () => { el.classList.add('s2'); scrambleText(status, 'BIOMETRÍA CONFIRMADA', { duration: 450 }); });
  at(1300, () => {
    el.classList.add('s3');
    scrambleText(status, '✓ ACCESO CONCEDIDO', { duration: 350 });
    scrambleText(name, 'Dra. Araceli', { duration: 700 });
    scrambleText(last, 'Hernández', { duration: 900, delay: 150 });
  });

  const finish = () => {
    if (done) return;
    done = true;
    timers.forEach((t) => window.clearTimeout(t));
    name.textContent = 'Dra. Araceli';
    last.textContent = 'Hernández';
    el.classList.add('s1', 's2', 's3', 'is-out');
    try { onReveal?.(); } catch {}
    window.setTimeout(() => el.remove(), 1100);
  };
  at(3400, finish);
  el.addEventListener('click', finish, { once: true });
  return finish;
}
