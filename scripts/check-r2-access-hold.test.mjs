import test from 'node:test';
import assert from 'node:assert/strict';
import { bindR2AccessHold } from '../js/fx/r2-access-hold.mjs';

function setup() {
  const page = new EventTarget();
  const card = new EventTarget();
  card.contains = target => target === page;
  card.isConnected = true;
  card.getBoundingClientRect = () => ({ left: 0, right: 100, top: 0, bottom: 100 });
  let ms, callback, revealed = 0;
  const stop = bindR2AccessHold(card, () => revealed++, page, {
    setTimeout(fn, delay) { callback = fn; ms = delay; return 1; },
    clearTimeout() { callback = null; },
  });
  const fire = (target, type, props = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }),
      { pointerId: 1, isPrimary: true, button: 0, clientX: 50, clientY: 50, detail: 1 }, props);
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { stop, fire, page, card, time: () => ms, count: () => revealed, tick: () => { const fn = callback; callback = null; fn?.(); } };
}

test('umbral de cinco segundos; solo se consume el clic residual', () => {
  const x = setup();
  x.fire(x.page, 'pointerdown');
  assert.equal(x.time(), 5000);
  assert.equal(x.count(), 0);
  x.tick();
  assert.equal(x.count(), 1);
  x.fire(x.page, 'pointerup');
  assert.equal(x.fire(x.card, 'click', { detail: 0 }), false);
  assert.equal(x.fire(x.card, 'click'), true);
  assert.equal(x.fire(x.card, 'click'), false);
  x.stop();
});

test('soltar, desplazar, cancelar y ocultar anulan el gesto', () => {
  for (const [event, props] of [['pointerup', {}], ['pointermove', { clientX: 80 }], ['pointercancel', {}], ['visibilitychange', {}]]) {
    const x = setup();
    x.fire(x.page, 'pointerdown');
    x.fire(x.page, event, props);
    x.tick();
    assert.equal(x.count(), 0, event);
    assert.equal(x.fire(x.card, 'click'), false);
    x.stop();
  }
});

test('el desmontaje cancela el temporizador y quita los listeners', () => {
  const x = setup();
  x.fire(x.page, 'pointerdown');
  x.stop();
  x.fire(x.page, 'pointerdown');
  x.tick();
  assert.equal(x.count(), 0);
});
