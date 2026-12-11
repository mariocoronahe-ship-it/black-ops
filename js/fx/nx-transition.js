import { boSfx } from './bo-sfx.js?v=20261211hold';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const active = new WeakSet();
const ease = 'cubic-bezier(.22,.7,.25,1)';
const out = { opacity: 0.15, filter: 'blur(6px)', transform: 'translateY(-4px)' };
const rest = { opacity: 1, filter: 'blur(0px)', transform: 'translateY(0)' };

async function leave(element) {
  const animation = element.animate([rest, out], { duration: 155, easing: ease, fill: 'forwards' });
  try { await animation.finished; } catch {}
  animation.cancel();
}

function enter(element, duration = 235) {
  if (!element) return;
  const surface = element.matches('.nx-film') ? element : element.querySelector('.nx-film, .bo-question-card');
  surface?.classList.add('nx-sheen');
  const animation = element.animate([{ ...out, transform: 'translateY(6px)' }, rest], { duration, easing: ease });
  animation.finished.then(
    () => setTimeout(() => surface?.classList.remove('nx-sheen'), 185),
    () => surface?.classList.remove('nx-sheen'),
  );
  element.querySelectorAll('[data-nx-stagger]').forEach((node, i) => {
    node.animate?.([{ opacity: 0, transform: 'translateY(5px)' }, rest], {
      duration: 200, delay: Math.min(i, 6) * 18, easing: ease, fill: 'backwards',
    });
  });
}

export function nxTransitioning(container) {
  return active.has(container);
}

export async function nxTransition(container, render, { key, sound, target = () => container } = {}) {
  if (!container?.isConnected || active.has(container)) return false;
  const same = key != null && container.dataset.nxKey === key;
  if (key != null) container.dataset.nxKey = key;
  const animated = !same && !reduced() && typeof container.animate === 'function';
  active.add(container);
  try {
    if (!same && sound) boSfx(sound);
    if (animated) await leave(container);
    if (!container.isConnected) return false;
    render();
    if (animated) enter(target());
    return true;
  } finally {
    active.delete(container);
  }
}

export function nxSwap(outgoing, incoming, { sound, onSwap } = {}) {
  return nxTransition(outgoing, () => {
    outgoing.hidden = true;
    incoming.hidden = false;
    onSwap?.();
  }, { sound, target: () => incoming });
}
