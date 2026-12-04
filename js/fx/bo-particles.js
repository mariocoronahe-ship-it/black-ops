/* ==========================================================================
   Anfiteatro · Campo de Partículas OLED Rojo-Negro (60fps, ligero y vivo)
   ========================================================================== */

export function mountRedParticles(canvas) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let raf = 0;
  const pointer = { x: -9999, y: -9999, active: false };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth || window.innerWidth;
    h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const count = reduced ? 24 : Math.min(85, Math.max(42, Math.floor((w * h) / 18000)));
  const particles = Array.from({ length: count }, (_, i) => {
    const isBright = i % 5 === 0;
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.42,
      vy: -(0.12 + Math.random() * 0.36),
      r: isBright ? 1.8 + Math.random() * 1.4 : 0.9 + Math.random() * 1.3,
      a: isBright ? 0.65 + Math.random() * 0.3 : 0.25 + Math.random() * 0.45,
      crimson: i % 4 !== 0,
      phase: Math.random() * Math.PI * 2,
    };
  });

  const onMove = (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  };
  const onLeave = () => { pointer.active = false; };

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerleave', onLeave, { passive: true });

  const linkDist = 115;

  const draw = (t) => {
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (!reduced) {
        p.x += p.vx + Math.sin(t * 0.0007 + p.phase) * 0.14;
        p.y += p.vy;
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1 && dist < 130) {
            const push = (1 - dist / 130) * 0.85;
            p.x += (dx / dist) * push;
            p.y += (dy / dist) * push;
          }
        }
        if (p.y < -12) { p.y = h + 12; p.x = Math.random() * w; }
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;
      }

      const pulse = 0.72 + 0.28 * Math.sin(t * 0.0024 + p.phase);
      const alpha = p.a * pulse;

      // Halo sutil para partículas rojas
      if (p.crimson) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 3.1, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 31, 61, ${alpha * 0.16})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.crimson
        ? `rgba(255, 42, 75, ${alpha})`
        : `rgba(255, 228, 232, ${alpha * 0.85})`;
      ctx.fill();
    }

    // Filamentos sutiles entre partículas cercanas
    if (!reduced) {
      ctx.lineWidth = 0.7;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < linkDist * linkDist) {
            const k = 1 - Math.sqrt(d2) / linkDist;
            ctx.strokeStyle = `rgba(255, 31, 61, ${k * 0.14})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
    }

    if (!reduced) raf = requestAnimationFrame(draw);
  };

  raf = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerleave', onLeave);
  };
}
