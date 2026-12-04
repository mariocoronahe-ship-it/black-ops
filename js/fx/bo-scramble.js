/* Anfiteatro · Texto que se "descifra" letra por letra (efecto terminal de película). */

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@<>/\\|=+*';

const reduced = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/**
 * Descifra el texto de `el` hacia `text` (por defecto su propio texto).
 * Devuelve una función para cancelar. Respeta prefers-reduced-motion.
 */
export function scrambleText(el, text = el?.textContent || '', { duration = 700, delay = 0 } = {}) {
  if (!el) return () => {};
  const final = String(text);
  el.setAttribute('aria-label', final);
  if (reduced()) { el.textContent = final; return () => {}; }
  let raf = 0;
  let start = 0;
  const chars = [...final];
  // Cada letra se fija en un momento distinto, de izquierda a derecha con algo de azar
  const lockAt = chars.map((_, i) => (i / Math.max(1, chars.length)) * 0.75 + Math.random() * 0.25);
  const frame = (now) => {
    if (!start) start = now;
    const p = Math.min(1, (now - start - delay) / duration);
    if (p < 0) { raf = requestAnimationFrame(frame); return; }
    el.textContent = chars.map((ch, i) => {
      if (ch === ' ' || p >= lockAt[i]) return ch;
      return GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }).join('');
    if (p < 1) raf = requestAnimationFrame(frame);
    else el.textContent = final;
  };
  if (delay <= 0) el.textContent = chars.map((ch) => (ch === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); el.textContent = final; };
}
