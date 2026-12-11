/* Entrada de la Dra. (5 s), en modo claro y en Negro OLED.
   Se enciende la lámpara: la portada se apaga menos la lámpara del anfiteatro,
   su haz se intensifica, unas estrellas se juntan en ella, una luz nace sobre la mesa y
   se abre en círculo (como el haz de la lámpara del quirófano) descubriendo el
   panel, mientras el logo se desliza a su lugar en la barra. Un solo gesto,
   sin piezas que se arman una por una. Con «reducir movimiento» entra directo. */

const OUT_MS = 1900;     // la portada se apaga, la lámpara se enciende y las estrellas se juntan
const OPEN_MS = 2200;    // el haz se abre y el logo aterriza
const TAIL_MS = 900;     // el saludo se asienta (total: 5 s)

const rectOf = (el) => el?.getBoundingClientRect?.();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const EASE = 'cubic-bezier(.7, 0, .2, 1)';

async function findEl(sel, ms = 2500) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    const el = document.querySelector(sel);
    if (el && rectOf(el).width) return el;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}

export function playAssemble(go) {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || root.classList.contains('anf-asm-out')) { go(); return; }

  // Punto de origen: la mesa del anfiteatro, bajo la lámpara (o el centro de la pantalla)
  const logo = document.querySelector('.anf-portal .anf-logo-big');
  const lr = rectOf(logo);
  const tr = rectOf(document.querySelector('.anf-portal .anf-table'));
  const ox = tr?.width ? tr.left + tr.width / 2 : innerWidth / 2;
  const oy = tr?.width ? tr.top : innerHeight / 2;

  // Copia del logo que viajará a la barra del panel
  let fly = null;
  if (logo && lr?.width) {
    fly = logo.cloneNode(true);
    fly.removeAttribute('id');
    fly.classList.add('anf-asm-fly');
    fly.setAttribute('aria-hidden', 'true');
    Object.assign(fly.style, { left: `${lr.left}px`, top: `${lr.top}px`, width: `${lr.width}px`, height: `${lr.height}px` });
  }

  // La luz de la lámpara, centrada en el logo
  const lamp = document.createElement('div');
  lamp.className = 'anf-asm-lamp';
  lamp.setAttribute('aria-hidden', 'true');
  lamp.style.cssText = `left:${ox}px;top:${oy}px`;
  // Estrellas que llegan desde lejos y se juntan en la luz
  const stars = document.createElement('div');
  stars.className = 'anf-asm-stars';
  stars.setAttribute('aria-hidden', 'true');
  stars.style.cssText = `left:${ox}px;top:${oy}px`;
  stars.innerHTML = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2 + Math.random() * 0.4;
    const d = 220 + Math.random() * Math.max(innerWidth, innerHeight) * 0.45;
    return `<i style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d)}px;--s:${(1 + Math.random() * 2.4).toFixed(1)}px;--w:${Math.round(Math.random() * 700)}ms"></i>`;
  }).join('');
  document.body.append(lamp, stars);
  if (fly) document.body.append(fly);

  root.classList.add('anf-asm-out');

  (async () => {
    await wait(OUT_MS);
    root.classList.add('anf-asm-in');
    go();

    const brand = await findEl('.anf-top-brand');
    const view = document.getElementById('view');
    root.classList.add('anf-asm-open');

    // El haz se abre desde el logo y descubre el panel completo
    if (view) {
      const vr = rectOf(view);
      const cx = ox - vr.left, cy = oy - vr.top;
      const far = Math.hypot(Math.max(cx, vr.width - cx), Math.max(cy, Math.min(vr.height, innerHeight * 1.5) - cy));
      view.animate([
        { clipPath: `circle(0px at ${cx}px ${cy}px)` },
        { clipPath: `circle(${Math.round(far)}px at ${cx}px ${cy}px)` },
      ], { duration: OPEN_MS, easing: EASE });
    }
    lamp.classList.add('is-open');

    // El logo se desliza y se encoge hasta la marca de la barra
    if (fly && brand) {
      const to = rectOf(brand.querySelector('svg.anf-logo, svg, img') || brand);
      const from = rectOf(fly);
      const s = Math.max(0.15, to.height / Math.max(1, from.height));
      fly.animate([
        { transform: 'translate(0, 0) scale(1)' },
        { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${s})` },
      ], { duration: OPEN_MS, easing: EASE, fill: 'forwards' });
    }

    await wait(OPEN_MS);
    root.classList.add('anf-asm-landed');
    fly?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
    await wait(TAIL_MS);
    fly?.remove();
    lamp.remove();
    stars.remove();
    root.classList.remove('anf-asm-out', 'anf-asm-in', 'anf-asm-open', 'anf-asm-landed');
  })();
}
