/* Transición de entrada de la Dra. (≈4 s), en modo claro y en Negro OLED.
   La portada se desarma (el teatro se recoge, las tarjetas se van, el acceso
   confirma la clave) y el logo con «Anfiteatro» vuela a su lugar en la barra
   del panel mientras el panel se arma pieza por pieza: unas guías finas se
   trazan, la barra baja, el saludo aparece y las tarjetas se abren desde su
   línea central. No bloquea nada: con «reducir movimiento» entra directo. */

const OUT_MS = 1050;     // la portada se desarma
const TOTAL_MS = 4000;   // todo termina aquí

const rectOf = (el) => el?.getBoundingClientRect?.();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function findEl(sel, ms = 1600) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    const el = document.querySelector(sel);
    if (el && rectOf(el).width) return el;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}

function guides() {
  const g = document.createElement('div');
  g.className = 'anf-asm-guides';
  g.setAttribute('aria-hidden', 'true');
  g.innerHTML = '<i class="h h1"></i><i class="h h2"></i><i class="h h3"></i><i class="v v1"></i><i class="v v2"></i>';
  document.body.appendChild(g);
  return g;
}

export function playAssemble(go) {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || root.classList.contains('anf-asm-out')) { go(); return; }

  // Copia del logo y el título que viajará a la barra superior
  const brand = document.querySelector('.anf-portal .anf-brand');
  const logo = brand?.querySelector('.anf-logo-big');
  const title = brand?.querySelector('.nx-title');
  let fly = null, ghost = null;
  if (logo && title) {
    const lr = rectOf(logo), tr = rectOf(title);
    fly = logo.cloneNode(true);
    fly.removeAttribute('id');
    fly.classList.add('anf-asm-fly');
    fly.setAttribute('aria-hidden', 'true');
    Object.assign(fly.style, { left: `${lr.left}px`, top: `${lr.top}px`, width: `${lr.width}px`, height: `${lr.height}px` });
    ghost = document.createElement('b');
    ghost.className = 'anf-asm-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.textContent = 'Anfiteatro';
    const cs = getComputedStyle(title);
    ghost.style.cssText = `left:${tr.left}px;top:${tr.top}px;width:${tr.width}px;font:${cs.fontWeight} ${cs.fontSize}/${tr.height}px ${cs.fontFamily};letter-spacing:${cs.letterSpacing};color:${cs.color}`;
    document.body.append(ghost, fly);
  }

  root.classList.add('anf-asm-out');
  const g = guides();

  (async () => {
    await wait(OUT_MS);
    root.classList.add('anf-asm-in');
    go();

    // El logo vuela a la marca de la barra del panel
    const target = await findEl('.anf-top-brand');
    if (fly && target) {
      const from = rectOf(fly);
      const to = rectOf(target.querySelector('svg, img') || target);
      const scale = Math.max(0.2, to.height / Math.max(1, from.height));
      const dx = to.left - from.left, dy = to.top - from.top;
      fly.animate([
        { transform: 'translate(0,0) scale(1)' },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 30}px) scale(${(1 + scale) / 2}) rotate(-8deg)`, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
      ], { duration: 1150, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
      await wait(1150);
      fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
      root.classList.add('anf-asm-landed');
    } else {
      root.classList.add('anf-asm-landed');
    }

    await wait(Math.max(0, TOTAL_MS - OUT_MS - 1150 - 40));
    fly?.remove();
    ghost?.remove();
    g.remove();
    root.classList.remove('anf-asm-out', 'anf-asm-in', 'anf-asm-landed');
  })();
}
