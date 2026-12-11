import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import { examQuestionOrder } from '../js/fx/exam-cases.js';
import handler from '../api/examen.js';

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
  const env = { UPSTASH_REDIS_REST_URL: 'https://redis-fixture.invalid', UPSTASH_REDIS_REST_TOKEN: secret, BO_EXAM_SECRET: secret, BO_HINT_ISSUER_SECRET: 'fixture-issuer-not-a-real-secret-123456789' };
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
  t.mock.method(globalThis, 'fetch', async (url, { body }) => {
    assert.equal(url, env.UPSTASH_REDIS_REST_URL);
    const [command, key, value] = JSON.parse(body);
    if (command === 'SET') storage.set(key, JSON.parse(value));
    const result = ['GET', 'GETDEL'].includes(command) ? (storage.has(key) ? JSON.stringify(storage.get(key)) : null) : 'OK';
    if (command === 'GETDEL') storage.delete(key);
    return Response.json({ result });
  });
  const call = async (extra = {}, cookie) => {
    let result;
    let setCookie;
    const res = { setHeader(key, value) { if (key === 'Set-Cookie') setCookie = value; }, end(body) { result = { status: this.statusCode, body: JSON.parse(body) }; } };
    await handler({ method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) Chrome/140.0', cookie }, body: { action: 'check_answer', id, sessionId, question: 0, option: 1, ...extra } }, res);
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
  assert.deepEqual(await call({ action: 'hint_issue', issuer: 'wrong' }), denied);
  assert.deepEqual(await call({ action: 'hint_issue', id: 'r1_fixture', issuer: env.BO_HINT_ISSUER_SECRET }), denied);
  const issued = await call({ action: 'hint_issue', issuer: env.BO_HINT_ISSUER_SECRET });
  assert.equal(issued.status, 200);
  const invite = issued.body.invite;
  assert.deepEqual(await call({ action: 'hint_claim', invite, id: 'alejandro' }), denied);
  const claimed = await call({ action: 'hint_claim', invite, id: undefined, sessionId: undefined });
  assert.equal(claimed.status, 200);
  assert.deepEqual(claimed.body, { ok: true, residentId: id });
  assert.match(claimed.setCookie, /Secure; HttpOnly; SameSite=Strict/);
  const byCode = await call({ action: 'hint_issue', issuer: env.BO_HINT_ISSUER_SECRET, format: 'code', prefix: '202-M' });
  assert.equal(byCode.status, 200);
  assert.match(byCode.body.code, /^202-M-[A-Za-z0-9_-]{32}$/);
  assert.ok(!JSON.stringify([...storage]).includes(byCode.body.code));
  const enterCode = (code) => call({ action: 'hint_claim', code, id: undefined, sessionId: undefined });
  assert.deepEqual(await enterCode('202-M'), denied);
  storage.set(keyLane, { ...cleanExam, sessionId: 'other-final' });
  assert.deepEqual(await enterCode(byCode.body.code), denied);
  storage.set(keyLane, cleanExam);
  const entered = await enterCode(byCode.body.code);
  assert.deepEqual(entered.body, { ok: true, residentId: id });
  const codeCookie = entered.setCookie.split(';')[0];
  assert.equal((await call({ action: 'heartbeat' }, codeCookie)).body.exam.answerHints, true);
  assert.deepEqual(await enterCode(byCode.body.code), denied);
  const cookie = claimed.setCookie.split(';')[0];
  assert.equal((await call({ action: 'heartbeat' })).body.exam.answerHints, false);
  assert.equal((await call({ action: 'heartbeat' }, cookie)).body.exam.answerHints, true);
  assert.equal((await call({ action: 'heartbeat', id: 'alejandro' }, cookie)).body.exam.answerHints, false);
  assert.doesNotMatch(src, /Activar pista|data-bo-hint-claim/);
  assert.deepEqual(await call({ action: 'hint_claim', invite }), denied);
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
