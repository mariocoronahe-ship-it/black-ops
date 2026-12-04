/* ==========================================================================
   Anfiteatro · Red neuronal viva (canvas 2D)
   Neuronas que respiran, dendritas que las unen y pulsos de sinapsis que
   viajan por la red. Cada cierto tiempo una neurona "dispara" y la descarga
   se propaga a sus vecinas. Color configurable (color del grado).
   ========================================================================== */

const parseRgb = (rgb) => String(rgb || '255, 31, 61').split(',').map((n) => Number(n.trim()) || 0);

export function mountNeural(canvas, { rgb = '255, 31, 61', density = 1, focus = null } = {}) {
  if (!canvas) return { stop() {}, setColor() {}, burst() {} };
  const ctx = canvas.getContext('2d');
  if (!ctx) return { stop() {}, setColor() {}, burst() {} };

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let [cr, cg, cb] = parseRgb(rgb);
  let w = 0;
  let h = 0;
  let dpr = 1;
  let raf = 0;
  let nodes = [];
  let edges = [];
  const pulses = [];
  let lastFire = 0;

  const build = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.round(Math.min(70, Math.max(26, (w * h) / 16000)) * density);
    nodes = Array.from({ length: count }, () => {
      // Más densidad hacia el foco (centro) para que se vea como un "cerebro"
      let x = Math.random() * w;
      let y = Math.random() * h;
      if (focus && Math.random() < 0.55) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * Math.min(w, h) * 0.34;
        x = w * focus.x + Math.cos(a) * r * 1.25;
        y = h * focus.y + Math.sin(a) * r;
      }
      return {
        x, y, ox: x, oy: y,
        r: 1.2 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        drift: 4 + Math.random() * 10,
        charge: 0,
        links: [],
      };
    });
    edges = [];
    const seen = new Set();
    const maxD = Math.min(150, Math.max(90, Math.min(w, h) * 0.2));
    nodes.forEach((a, i) => {
      const near = nodes
        .map((b, j) => ({ j, d: Math.hypot(a.x - b.x, a.y - b.y) }))
        .filter((o) => o.j !== i && o.d < maxD)
        .sort((p, q) => p.d - q.d)
        .slice(0, 3);
      near.forEach(({ j }) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(key)) {
          seen.add(key);
          const bend = (Math.random() - 0.5) * 30;
          edges.push({ a: i, b: j, bend });
          a.links.push(edges.length - 1);
          nodes[j].links.push(edges.length - 1);
        }
      });
    });
  };
  build();

  const fire = (i, strength = 1, depth = 0) => {
    const n = nodes[i];
    if (!n || depth > 3) return;
    n.charge = Math.min(1, n.charge + strength);
    n.links.forEach((ei) => {
      if (Math.random() > 0.75 && depth > 0) return;
      const e = edges[ei];
      pulses.push({ e: ei, from: e.a === i ? 'a' : 'b', t: 0, speed: 0.012 + Math.random() * 0.018, depth });
    });
  };

  const ctrl = (e, t) => {
    const A = nodes[e.a];
    const B = nodes[e.b];
    const mx = (A.x + B.x) / 2;
    const my = (A.y + B.y) / 2;
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const len = Math.hypot(dx, dy) || 1;
    return { A, B, cx: mx - (dy / len) * e.bend, cy: my + (dx / len) * e.bend, t };
  };
  const bez = (p0, p1, p2, t) => (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * p1 + t * t * p2;

  const draw = (now) => {
    ctx.clearRect(0, 0, w, h);
    const col = (a) => `rgba(${cr}, ${cg}, ${cb}, ${a})`;

    // Respiración de las neuronas
    if (!reduced) {
      nodes.forEach((n) => {
        n.x = n.ox + Math.sin(now * 0.0004 + n.phase) * n.drift;
        n.y = n.oy + Math.cos(now * 0.00033 + n.phase) * n.drift * 0.7;
        n.charge *= 0.965;
      });
    }

    // Dendritas
    ctx.lineWidth = 0.8;
    edges.forEach((e) => {
      const { A, B, cx, cy } = ctrl(e);
      const glow = Math.max(A.charge, B.charge);
      ctx.strokeStyle = col(0.08 + glow * 0.35);
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.quadraticCurveTo(cx, cy, B.x, B.y);
      ctx.stroke();
    });

    // Pulsos de sinapsis
    for (let k = pulses.length - 1; k >= 0; k -= 1) {
      const p = pulses[k];
      p.t += reduced ? 1 : p.speed;
      const e = edges[p.e];
      if (!e) { pulses.splice(k, 1); continue; }
      const { A, B, cx, cy } = ctrl(e);
      const tt = p.from === 'a' ? p.t : 1 - p.t;
      const x = bez(A.x, cx, B.x, tt);
      const y = bez(A.y, cy, B.y, tt);
      const tail = p.from === 'a' ? Math.max(0, p.t - 0.12) : Math.min(1, 1 - p.t + 0.12);
      const tx = bez(A.x, cx, B.x, tail);
      const ty = bez(A.y, cy, B.y, tail);
      const grad = ctx.createLinearGradient(tx, ty, x, y);
      grad.addColorStop(0, col(0));
      grad.addColorStop(1, col(0.9));
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      if (p.t >= 1) {
        pulses.splice(k, 1);
        const target = p.from === 'a' ? e.b : e.a;
        fire(target, 0.6, p.depth + 1);
      }
    }
    if (pulses.length > 140) pulses.splice(0, pulses.length - 140);

    // Somas
    nodes.forEach((n) => {
      const pulse = 0.55 + 0.45 * Math.sin(now * 0.002 + n.phase);
      const g = n.charge;
      if (g > 0.05) {
        const halo = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, 14 + g * 16);
        halo.addColorStop(0, col(0.5 * g));
        halo.addColorStop(1, col(0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 14 + g * 16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = g > 0.3 ? `rgba(255,255,255,${0.6 + g * 0.4})` : col(0.35 + pulse * 0.4);
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + g * 1.6, 0, Math.PI * 2);
      ctx.fill();
    });

    // Disparos espontáneos
    if (!reduced && now - lastFire > 650 + Math.random() * 900) {
      lastFire = now;
      fire((Math.random() * nodes.length) | 0, 1);
    }

    if (!reduced) raf = requestAnimationFrame(draw);
  };

  const onResize = () => { build(); if (reduced) draw(performance.now()); };
  window.addEventListener('resize', onResize, { passive: true });
  const onVis = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !reduced) raf = requestAnimationFrame(draw);
  };
  document.addEventListener('visibilitychange', onVis);
  raf = requestAnimationFrame(draw);

  return {
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
    },
    setColor(next) { [cr, cg, cb] = parseRgb(next); },
    /** Descarga fuerte desde varias neuronas a la vez (para momentos clave). */
    burst(n = 5) { for (let i = 0; i < n; i += 1) fire((Math.random() * nodes.length) | 0, 1); },
  };
}

export const GRADE_RGB = { R1: '96, 165, 250', R2: '52, 211, 153', R3: '251, 191, 36', R4: '255, 31, 61' };
