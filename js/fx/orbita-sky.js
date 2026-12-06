/* Cielo de estrellas del tema Órbita.
   Solo vive mientras el modo Negro OLED (html.anf-dark) está puesto:
   tres capas con paralaje al cursor, titileo suave y alguna estrella fugaz.
   Se pausa con la pestaña oculta y, con «reducir movimiento», se dibuja una vez. */
const OPT = {
  count: 260, size: [0.25, 1.1], speed: 0.03, twinkle: 0.5, layers: 3, parallax: 40,
  colors: ['#e9edf5', '#a493ff', '#6fa9ff'], tint: 0.1, shooting: 2,
};

let sky = null;

function createSky() {
  const glow = document.createElement('i');
  glow.className = 'orb-glow';
  glow.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.className = 'orb-sky';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  document.body.prepend(glow);

  const o = OPT;
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, pts = [], raf = 0, mx = -9999, my = -9999, px = 0, py = 0, shots = [], last = 0;
  const rand = (a, b) => a + Math.random() * (b - a);

  function seed() {
    const n = Math.min(900, Math.round((W * H) / 1e6 * o.count));
    pts = Array.from({ length: n }, () => {
      const depth = (Math.floor(Math.random() * o.layers) + 1) / o.layers;
      return {
        x: Math.random() * W, y: Math.random() * H,
        vx: rand(-1, 1) * o.speed * depth, vy: rand(-1, 1) * o.speed * depth,
        r: rand(o.size[0], o.size[1]) * (0.6 + depth * 0.6),
        a: rand(0.35, 1), ph: Math.random() * 6.28, sp: rand(0.4, 1.4),
        c: Math.random() < o.tint ? o.colors[1 + Math.floor(Math.random() * (o.colors.length - 1))] : o.colors[0],
        depth,
      };
    });
  }
  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    if (calm) draw(0);
  }
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    px += ((mx > -999 ? mx / W - 0.5 : 0) * o.parallax - px) * 0.04;
    py += ((my > -999 ? my / H - 0.5 : 0) * o.parallax - py) * 0.04;
    for (const p of pts) {
      if (!calm) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10;
      }
      const tw = calm ? 1 : 1 - o.twinkle * 0.5 * (1 + Math.sin(t / 1000 * p.sp + p.ph));
      ctx.globalAlpha = p.a * tw;
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x - px * p.depth, p.y - py * p.depth, p.r, 0, 6.2832); ctx.fill();
    }
    if (!calm) {
      if (t - last > 60000 / o.shooting * rand(0.6, 1.4)) {
        last = t;
        shots.push({ x: rand(W * 0.2, W), y: rand(0, H * 0.4), l: 0, life: 1 });
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.l += 9; s.life -= 0.018;
        const len = Math.min(s.l, 140);
        const g = ctx.createLinearGradient(s.x - len, s.y + len * 0.45, s.x, s.y);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, `rgba(255,255,255,${Math.max(0, s.life) * 0.7})`);
        ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(s.x - len, s.y + len * 0.45); ctx.lineTo(s.x, s.y); ctx.stroke();
        s.x -= 6; s.y += 2.7;
        if (s.life <= 0) shots.splice(i, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
  function loop(t) { if (!document.hidden) draw(t); raf = requestAnimationFrame(loop); }
  const onMove = (e) => { mx = e.clientX; my = e.clientY; };
  const onLeave = () => { mx = my = -9999; };
  addEventListener('resize', resize);
  addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  resize();
  if (!calm) raf = requestAnimationFrame(loop);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      canvas.remove(); glow.remove();
    },
  };
}

function sync() {
  const on = document.documentElement.classList.contains('anf-dark') && !document.documentElement.classList.contains('is-embed');
  if (on && !sky && document.body) sky = createSky();
  else if (!on && sky) { sky.destroy(); sky = null; }
}

export function mountOrbitaSky() {
  sync();
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}

if (document.body) mountOrbitaSky();
else document.addEventListener('DOMContentLoaded', mountOrbitaSky, { once: true });
