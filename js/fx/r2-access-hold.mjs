export function bindR2AccessHold(card, reveal, page = card.ownerDocument, clock = globalThis) {
  const listeners = [];
  const on = (target, type, fn, capture = false) => {
    const options = { capture };
    target.addEventListener(type, fn, options);
    listeners.push(() => target.removeEventListener(type, fn, options));
  };
  let press = null, timer, consumed = null;
  const cancel = () => { clock.clearTimeout(timer); press = null; };
  on(page, 'pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    cancel();
    consumed = null;
    if (page.hidden || !card.contains(e.target)) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    timer = clock.setTimeout(() => {
      if (!press || page.hidden || !card.isConnected) return;
      consumed = press.id;
      reveal();
    }, 5000);
  }, true);
  on(page, 'pointermove', (e) => {
    if (press?.id !== e.pointerId) return;
    const { left, right, top, bottom } = card.getBoundingClientRect();
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12 ||
        e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) cancel();
  }, true);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    on(page, type, (e) => { if (press?.id === e.pointerId) cancel(); }, true);
  }
  on(page, 'visibilitychange', cancel);
  if (page.defaultView) on(page.defaultView, 'blur', cancel);
  on(card, 'contextmenu', (e) => { if (press || consumed !== null) e.preventDefault(); });
  on(card, 'click', (e) => {
    if (consumed === null || !e.detail || (e.pointerId > 0 && e.pointerId !== consumed)) return;
    consumed = null;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  return () => { cancel(); listeners.forEach(fn => fn()); };
}
