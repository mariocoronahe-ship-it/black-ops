import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import { examQuestionOrder } from '../js/fx/exam-cases.js';
import handler from '../api/examen.js';
import { r2PinDigest, r2AccessRoster } from '../api/_r2-access.js';

// Ejecutar los mismos helpers del navegador sin inicializar toda la UI del portal.
const src = readFileSync(new URL('../js/fx/exam-lockdown.js', import.meta.url), 'utf8');
const helpers = src.slice(src.indexOf('function rng('), src.indexOf('function currentSectionLabel(')).replaceAll('export function ', 'function ');
const instantiate = (timers = {}) => vm.runInNewContext(`${helpers}\n;({ examOrderFor, optionOrderFor, residentKey, answerAdvanceTarget, bindAnswerHold })`, { examQuestionOrder, AbortController, ...timers });

 test('mezcla estable para todos; mantiene cada caso y traduce la clave al inciso visible', () => {
  const { examOrderFor, optionOrderFor, residentKey } = instantiate();
  const qs = Array.from({ length: 12 }, (_, i) => ({ serie: i === 3 || i === 4, answer: i % 4, options: ['Uno', 'Dos', 'Tres', 'Cuatro'] }));
  for (const resident of ['r2_mario', 'alejandro', 'marco']) {
    const order = examOrderFor('ficticio', resident, qs.length, qs);
    assert.deepEqual(order, examOrderFor('ficticio', resident, qs.length, qs));
    assert.notDeepEqual([...order], qs.map((_, i) => i));
    assert.deepEqual([...order.slice(order.indexOf(2), order.indexOf(2) + 3)], [2, 3, 4]);
    const keys = residentKey('ficticio', resident, qs, qs.map(q => q.answer));
    keys.forEach(({ orig, correct, picked, ok }) => {
      const perm = optionOrderFor('ficticio', resident, orig - 1, 4);
      assert.equal(perm['ABCD'.indexOf(correct)], qs[orig - 1].answer);
      assert.equal(correct, picked);
      assert.equal(ok, true);
    });
  }
  const schedules = ['r2_mario', 'alejandro'].map(id => qs.map((_, i) => [...optionOrderFor('ficticio', id, i, 4)]));
  assert.notDeepEqual(...schedules);
  assert.ok(schedules[1].some(items => items.join('') !== '3210'));
});

test('toque final avanza incluso al cambiar la respuesta; mantener o llegar al final no navega ni entrega', () => {
  const { answerAdvanceTarget } = instantiate();
  const opts = { final: true, hold: false, qi: 0, answers: [{ i: 1 }, { i: 0 }, null] };
  assert.equal(answerAdvanceTarget(opts), 1);
  assert.equal(answerAdvanceTarget({ ...opts, hadAnswer: true }), 1);
  assert.equal(answerAdvanceTarget({ ...opts, qi: 2 }), 2);
  assert.equal(answerAdvanceTarget({ ...opts, hold: true }), 0);
  assert.equal(answerAdvanceTarget({ ...opts, final: false }), 2);
  assert.equal(answerAdvanceTarget({ ...opts, final: false, hadAnswer: true }), 0);
});

test('cinco segundos disparan una pista; soltar, mover y ocultar cancelan el gesto', () => {
  let tick = 0;
  const timers = new Map();
  const { bindAnswerHold } = instantiate({ setTimeout(fn, ms) { timers.set(++tick, { fn, ms }); return tick; }, clearTimeout(id) { timers.delete(id); } });
  const doc = new EventTarget();
  doc.defaultView = new EventTarget();
  const stage = new EventTarget();
  stage.ownerDocument = doc;
  const option = { dataset: { boOpt: '1' }, isConnected: true };
  stage.closest = () => option;
  const holds = [];
  const hold = bindAnswerHold(stage, () => true, i => holds.push(i));
  const fire = (target, type, extra = {}) => target.dispatchEvent(Object.assign(new Event(type), { isPrimary: true, button: 0, pointerId: 1, clientX: 10, clientY: 10, ...extra }));
  fire(stage, 'pointerdown');
  const [{ ms }] = timers.values();
  assert.equal(ms, 5000);
  fire(doc, 'pointerup');
  assert.equal(timers.size, 0);
  assert.equal(hold.consumeClick({ detail: 1 }), false);
  fire(stage, 'pointerdown');
  [...timers.values()][0].fn();
  fire(doc, 'pointerup');
  assert.deepEqual(holds, [1]);
  assert.equal(hold.consumeClick({ detail: 0 }), false);
  assert.equal(hold.consumeClick({ detail: 1 }), true);
  fire(stage, 'pointerdown');
  fire(doc, 'pointermove', { clientY: 30 });
  assert.equal(timers.size, 0);
  assert.equal(hold.consumeClick({ detail: 1 }), true);
  fire(stage, 'pointerdown');
  fire(doc, 'pointercancel');
  assert.equal(timers.size, 0);
  fire(stage, 'pointerdown');
  doc.hidden = true;
  fire(doc, 'visibilitychange');
  assert.equal(timers.size, 0);
  fire(stage, 'pointerdown');
  hold.dispose();
  assert.equal(timers.size, 0);
  assert.deepEqual(holds, [1]);
});

test('API real con almacenamiento simulado: sin identidad autenticada no revela pistas ni clave', async (t) => {
  const secret = 'local-fixture-not-a-real-secret';
  const pinKey = Buffer.alloc(32, 42).toString('base64url');
  const testPins = new Map(r2AccessRoster.map(({ id }, i) => [id, String(100000 + i)]));
  const pinConfig = JSON.stringify({ key: pinKey, verifiers: [...testPins].map(([id, pin]) => [id, r2PinDigest(pinKey, pin)]) });
  const env = { UPSTASH_REDIS_REST_URL: 'https://redis-fixture.invalid', UPSTASH_REDIS_REST_TOKEN: secret, BO_EXAM_SECRET: secret, BO_R2_PIN_CONFIG: pinConfig };
  const previous = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [k, v] of Object.entries(previous)) v === undefined ? delete process.env[k] : process.env[k] = v; });
  const stamp = 51;
  const id = 'r2_mario';
  const sessionId = 'final-fixture';
  const cleanExam = { lane: 'R2', active: true, test: false, sessionId, source: 'custom', startedAt: Date.now(), durationMin: 20, custom: { uploadedAt: stamp } };
  const resident = { id, state: 'en_examen', sessionId, qIndex: 0, events: [] };
  const doc = { uploadedAt: stamp, questions: [{ stem: 'Pregunta ficticia', options: ['Uno', 'Dos', 'Tres'], answer: 1 }] };
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(secret).digest(), iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(doc)), cipher.final()]);
  const keyLane = 'blackops:examen:cfg:v3:R2';
  const keyRes = 'blackops:examen:res:v2';
  const storage = new Map([[keyLane, cleanExam], [keyRes, { [id]: resident }], [`blackops:examen:qs:v2:${stamp}`, { iv: iv.toString('base64'), enc: enc.toString('base64'), tag: cipher.getAuthTag().toString('base64') }]]);
  const counts = new Map();
  let failLimit = false;
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    assert.equal(url, env.UPSTASH_REDIS_REST_URL);
    const [command, key, value, source, global, localMax, globalMax] = JSON.parse(body);
    if (command === 'EVAL') {
      if (failLimit) throw new Error('temporary limiter outage');
      const local = counts.get(source) || 0, total = counts.get(global) || 0;
      if (local >= localMax || total >= globalMax) return Response.json({ result: 0 });
      counts.set(source, local + 1); counts.set(global, total + 1);
      return Response.json({ result: 1 });
    }
    if (command === 'SET') storage.set(key, JSON.parse(value));
    const result = ['GET', 'GETDEL'].includes(command) ? (storage.has(key) ? JSON.stringify(storage.get(key)) : null) : 'OK';
    if (command === 'GETDEL') storage.delete(key);
    return Response.json({ result });
  });
  const call = async (extra = {}, cookie, ip = '192.0.2.1') => {
    let result;
    let setCookie;
    const res = { setHeader(key, value) { if (key === 'Set-Cookie') setCookie = value; }, end(body) { result = { status: this.statusCode, body: JSON.parse(body) }; } };
    await handler({ method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) Chrome/140.0', 'x-vercel-forwarded-for': ip, cookie }, body: { action: 'check_answer', id, sessionId, question: 0, option: 1, ...extra } }, res);
    return setCookie ? { ...result, setCookie } : result;
  };
  const denied = { status: 403, body: { error: 'hint_unavailable' } };
  for (const action of ['check_answer', 'answer_hint']) {
    for (const overrides of [{}, { active: false }, { test: true }]) {
      storage.set(keyLane, { ...cleanExam, ...overrides });
      assert.deepEqual(await call({ action }), denied);
    }
  }
  storage.set(keyLane, cleanExam);
  assert.deepEqual(await call({ action: 'hint_issue' }), denied);
  assert.deepEqual(await call({ action: 'hint_claim' }), denied);
  const code = testPins.get(id);
  const login = (code, ip) => call({ action: 'r2_login', code, id: undefined, sessionId: undefined }, undefined, ip);
  assert.deepEqual(await login('202-M'), denied);
  assert.deepEqual(await login(Number(code)), denied);
  assert.deepEqual(await login(`101-A-${'a'.repeat(32)}`), denied);
  storage.set(keyLane, { ...cleanExam, active: false });
  const entered = await login(code);
  assert.equal(entered.status, 200);
  assert.deepEqual(entered.body, { ok: true, residentId: id });
  assert.match(entered.setCookie, /Secure; HttpOnly; SameSite=Strict/);
  assert.ok(!JSON.stringify([...storage]).includes(code));
  const cookie = entered.setCookie.split(';')[0];
  assert.deepEqual(await call({ action: 'answer_hint' }, cookie), denied);
  assert.equal((await login(code)).status, 200);
  failLimit = true;
  assert.equal((await login(code)).status, 503);
  failLimit = false;
  for (let i = 0; i < 14; i++) assert.deepEqual(await login('999999'), denied);
  assert.equal((await login(code)).status, 429);
  for (const ip of ['192.0.2.2', '192.0.2.3']) for (let i = 0; i < 16; i++) assert.deepEqual(await login('999999', ip), denied);
  assert.equal((await login(code, '192.0.2.4')).status, 429);
  storage.set(keyLane, cleanExam);
  assert.equal((await call({ action: 'heartbeat' })).body.exam.answerHints, false);
  assert.equal((await call({ action: 'heartbeat' }, cookie)).body.exam.answerHints, true);
  assert.equal((await call({ action: 'heartbeat', id: 'alejandro' }, cookie)).body.exam.answerHints, false);
  assert.doesNotMatch(src, /Activar pista|data-bo-hint-claim/);
  assert.deepEqual(await call({ action: 'answer_hint', id: 'alejandro' }, cookie), denied);
  assert.deepEqual(await call({ action: 'answer_hint' }, cookie), { status: 200, body: { option: 1 } });
  assert.deepEqual(await call({ action: 'answer_hint', question: 1 }, cookie), denied);
  assert.deepEqual(await call({ action: 'answer_hint', sessionId: 'old' }, cookie), denied);
  storage.set(keyRes, { [id]: { ...resident, state: 'entregado' } });
  assert.deepEqual(await call({ action: 'answer_hint' }, cookie), denied);
  storage.set(keyRes, { [id]: resident });
  const callback = src.slice(src.indexOf('  const showHeldHint ='), src.indexOf('  const renderSubmitConfirm'));
  assert.doesNotMatch(callback, /chooseOption|syncNow|goTo/);
  storage.set(keyLane, { ...cleanExam, test: true });
  storage.set(keyRes, { [id]: resident });
  const response = await call({ action: 'questions' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body.questions, [{ stem: doc.questions[0].stem, options: doc.questions[0].options }]);
});
