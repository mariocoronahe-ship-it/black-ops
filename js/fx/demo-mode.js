/* Modo demostración de Anfiteatro.
   Abre la app con ?demo=1 para verla llena con datos de ejemplo de los 41 residentes
   (examen en vivo, entregas, expediente y estadísticas). Con ?demo=0 se apaga.
   Mientras está activo, ninguna llamada a /api/examen sale del teléfono: las responde este
   archivo con una copia en memoria, así que nada de lo que se haga aquí toca los datos reales.
   Dura solo en la pestaña donde se abrió. */
import { perfilId, isAdscrito, ALL_RESIDENTS, RESIDENTS_BY_GRADE, PERFIL_KEY } from '../perfil.js?v=20261208d';
import { demoHojas } from './demo-hojas.js?v=20261208d';

const KEY = 'anf:demo';
const ENDPOINT = '/api/examen';

(() => {
  try {
    // Solo dura en esta pestaña: al cerrarla o abrir un enlace nuevo vuelven los datos reales.
    // Antes se guardaba para siempre en el equipo; se borra lo que haya quedado de entonces.
    localStorage.removeItem(KEY);
    const q = new URLSearchParams(location.search).get('demo');
    if (q === '1') sessionStorage.setItem(KEY, '1');
    if (q === '0') sessionStorage.removeItem(KEY);
    if (q != null) history.replaceState(null, '', location.pathname + location.hash);
  } catch {}
})();

export const isDemo = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };

let snap = null;      // copia de trabajo (tiempos recorridos a "ahora")
let loading = null;

const TIME_KEY = /(At|^lastSeen|^ts|^serverNow)$/;
function shiftTimes(obj, dt) {
  if (Array.isArray(obj)) { obj.forEach((x) => shiftTimes(x, dt)); return obj; }
  if (!obj || typeof obj !== 'object') return obj;
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number' && v > 1e12 && TIME_KEY.test(k) && k !== 'uploadedAt') obj[k] = v + dt;
    else if (v && typeof v === 'object') shiftTimes(v, dt);
  }
  return obj;
}

async function load() {
  if (snap) return snap;
  // Una simulación en curso sobrevive a recargar la página
  if (!loading) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SIM_KEY) || 'null');
      if (saved?.snap && saved?.sim) { snap = saved.snap; sim = saved.sim; startTicker(); return snap; }
    } catch {}
  }
  if (!loading) {
    loading = import('../data/demo-anfiteatro.js?v=20261208d').then(({ DEMO_SNAPSHOT }) => {
      const copy = JSON.parse(JSON.stringify(DEMO_SNAPSHOT));
      // El examen empezó hace unos minutos: los relojes del panel corren de verdad
      shiftTimes(copy, Date.now() - copy.at);
      snap = copy;
      return snap;
    });
  }
  return loading;
}

const gradeOf = (id) => ALL_RESIDENTS.find((r) => r.id === id)?.grade || 'R2';
const isAdminAction = (a) => ['set_pick', 'sala_link', 'launch', 'stop', 'reopen', 'reset', 'unlock_resident', 'force_finish_resident', 'upload_exam', 'get_exam', 'clear_exam', 'results', 'send_message', 'roster_save', 'exp_get', 'exp_save', 'upload_img', 'set_mode'].includes(a);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
const lane = (s, g) => s.board.exams?.[g] || s.board.exam;

// El residente que está usando la app en demostración empieza su examen desde cero
function myRecord(s, id) {
  const g = gradeOf(id);
  const ex = lane(s, g);
  let r = s.board.residents[id];
  if (!r || !r.demoMine) {
    const n = s.contents[g]?.questions?.length || ex.questionCount || 8;
    r = s.board.residents[id] = {
      id, name: ALL_RESIDENTS.find((x) => x.id === id)?.short || id, state: 'en_examen', section: 'Sala de examen',
      lastSeen: Date.now(), joinedAt: Date.now(), qIndex: 0, qTotal: n, answered: 0, events: [], scorePct: null,
      correct: 0, total: 0, submittedAt: 0, sessionId: ex.sessionId, browser: { label: 'Este teléfono', allowed: true },
      strikes: 0, strikeLog: [], blinks: 0, interruptions: 0, changes: 0, pardonedStrikes: 0, locked: false, demoMine: true,
    };
  }
  return r;
}

function publicQs(content) {
  return (content?.questions || []).map((q) => ({ stem: q.stem, options: q.options }));
}

async function answer(method, url, body) {
  const s = await load();
  const now = Date.now();
  s.board.serverNow = now;
  if (method === 'GET') {
    if (url.searchParams.has('sala')) return json({ ok: true, grades: ['R1', 'R2', 'R3', 'R4'] });
    const grade = (url.searchParams.get('grade') || '').toUpperCase();
    // Solo cuando alguien ya entró como residente (no en la portada ni en el panel de la Dra.)
    let chosen = '';
    try { chosen = sessionStorage.getItem(PERFIL_KEY) || localStorage.getItem(PERFIL_KEY) || ''; } catch {}
    const me = perfilId();
    if (chosen && !isAdscrito() && ALL_RESIDENTS.some((r) => r.id === me)) myRecord(s, me);
    return json({ ...s.board, exam: grade && s.board.exams?.[grade] ? s.board.exams[grade] : s.board.exam, roster: null, serverNow: now });
  }

  const action = String(body?.action || '');
  if (action === 'rol_ia') return json({ ok: false, error: 'demo' });
  if (action.startsWith('hojas_')) { const [res, status] = demoHojas(action, body || {}); return json(res, status); }
  if (isAdminAction(action)) {
    if (action === 'results') return json({ ...s.results, ok: true, serverNow: now });
    if (action === 'get_exam') {
      const g = String(body.grade || 'R2').toUpperCase();
      return json({ ok: true, exam: lane(s, g), content: s.contents[g] || s.contents.R2 });
    }
    if (action === 'exp_get') return json({ ok: true, data: null });
    if (action === 'set_mode') {
      const want = String(body.grade || 'ALL');
      const gs = ['R1', 'R2', 'R3', 'R4'].filter((g) => (want === 'ALL' ? s.board.exams?.[g]?.active : g === want));
      for (const g of gs) {
        const ex = s.board.exams[g];
        if (['2strikes', '1strike', 'warn', 'silent'].includes(body.strictMode)) ex.strictMode = body.strictMode;
        if (typeof body.exitSound === 'boolean') ex.exitSound = body.exitSound;
      }
      return json({ ...s.board, ok: true, demo: true, serverNow: now });
    }
    if (action === 'sala_link') return json({ ok: true, url: `${location.origin}/?sala=demostracion`, until: now + 8 * 3600000 });
    // El examen que sube la Dra. durante el ensayo sí se usa en el ensayo (solo en esta pestaña)
    if (action === 'upload_exam' || action === 'clear_exam') {
      const want = String(body.grade || 'ALL').toUpperCase();
      const gs = ['R1', 'R2', 'R3', 'R4'].filter((g) => want === 'ALL' || g === want);
      if (gs.some((g) => s.board.exams?.[g]?.active)) return json({ ok: false, error: 'exam_active' }, 409);
      for (const g of gs) {
        const ex = s.board.exams?.[g];
        if (!ex) continue;
        if (action === 'clear_exam') { ex.custom = null; continue; }
        const qs = Array.isArray(body.questions) ? body.questions : [];
        const title = String(body.title || 'Examen departamental').slice(0, 80);
        s.contents[g] = { title, questions: qs.map((q) => ({ stem: q.stem, options: [...q.options], answer: q.answer, ...(q.img ? { img: q.img } : {}) })), uploadedAt: now };
        ex.custom = { title, count: qs.length, uploadedAt: now, device: 'Ensayo', images: 0 };
        ex.topicLabel = title;
        ex.questionCount = qs.length;
      }
      const pg = s.board.exam?.targetGrade;
      if (pg && gs.includes(pg) && s.board.exams?.[pg]) s.board.exam.custom = s.board.exams[pg].custom;
      return json({ ...s.board, ok: true, demo: true, serverNow: now });
    }
    if (sim) simAdmin(action, body || {});
    return json({ ...s.board, ok: true, demo: true, serverNow: now });
  }

  // Acciones del residente
  const id = String(body?.id || perfilId() || '');
  const g = gradeOf(id);
  const ex = lane(s, g);
  const content = s.contents[g];
  const r = myRecord(s, id);
  r.lastSeen = now;
  if (r.state !== 'entregado') {
    if (Array.isArray(body.events)) r.events = body.events;
    if (Array.isArray(body.picks)) {
      r.picks = body.picks;
      r.answered = body.picks.filter((v) => v != null).length;
      r.correct = body.picks.reduce((a, v, i) => a + (v === content?.questions?.[i]?.answer ? 1 : 0), 0);
    }
    if (body.qIndex != null) r.qIndex = Number(body.qIndex) || 0;
    const counted = (r.events || []).filter((e) => e.k === 'salida' || e.k === 'recarga');
    r.strikes = counted.length;
    r.strikeLog = [...counted].reverse();
  }
  const submitted = action === 'submit' || (body.submitted && typeof body.submitted === 'object');
  if (submitted && r.state !== 'entregado') {
    const src = action === 'submit' ? body : body.submitted;
    if (Array.isArray(src.picks)) {
      r.picks = src.picks;
      r.correct = src.picks.reduce((a, v, i) => a + (v === content?.questions?.[i]?.answer ? 1 : 0), 0);
    }
    r.total = content?.questions?.length || r.qTotal;
    r.scorePct = Math.round((r.correct / Math.max(1, r.total)) * 100);
    r.state = 'entregado';
    r.submittedAt = now;
  }
  const me = { ...r };
  delete me.picks;
  const base = { ok: true, exam: { ...ex, msgs: [] }, me, serverNow: now };
  if (action === 'questions') return json({ ...base, questions: publicQs(content) });
  if ((action === 'submit' || action === 'review') && r.state === 'entregado') {
    return json({ ...base, review: { key: content.questions.map((q) => q.answer), picks: r.picks || [], ...(action === 'review' ? { questions: publicQs(content) } : {}) } });
  }
  return json(base);
}

export function installDemoMode() {
  if (!isDemo() || window.__anfDemo) return;
  window.__anfDemo = true;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const raw = typeof input === 'string' ? input : input?.url || '';
    const url = new URL(raw, location.href);
    if (url.origin !== location.origin || url.pathname !== ENDPOINT || url.searchParams.has('img')) return realFetch(input, init);
    const method = String(init.method || (typeof input === 'object' && input.method) || 'GET').toUpperCase();
    let body = null;
    try { body = init.body ? JSON.parse(init.body) : null; } catch {}
    return answer(method, url, body);
  };
  const pill = () => {
    if (document.querySelector('.anf-demo-pill')) return;
    const a = document.createElement('a');
    a.className = 'anf-demo-pill';
    a.href = `${location.pathname}?demo=0${location.hash}`;
    a.innerHTML = '<i aria-hidden="true"></i><span>Datos de ejemplo <b>Salir</b></span>';
    a.title = 'Está viendo la app con residentes y calificaciones de ejemplo. Toque para volver a los datos reales.';
    document.body.appendChild(a);
    // A los pocos segundos se encoge a un punto para no tapar gráficas ni botones; al pasar el dedo o el ratón se abre
    setTimeout(() => a.classList.add('is-tucked'), 2500);
  };
  if (document.body) pill(); else document.addEventListener('DOMContentLoaded', pill, { once: true });
}

installDemoMode();

/* ---------- Simulación de examen en vivo (solo en modo demostración) ----------
   La Dra. elige «Demo examen solo R2» o «Demo examen R1–R4» y los residentes de ejemplo
   entran a la sala, contestan a su ritmo, algunos se salen de la pantalla (y se bloquean a la
   segunda salida), otros cambian respuestas, entregan y le escriben mensajes. Todo en memoria. */
const SIM_KEY = 'anf:demo-sim';
let sim = null;
let ticker = 0;
const SIM_TICK = 1500;
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const between = (a, b) => a + Math.random() * (b - a);
const DEVICES = ['Safari · iPhone', 'Safari · iPhone', 'Chrome · Android', 'Safari · iPad', 'Chrome · Android'];

// Qué escribe cada tipo de residente y en qué momento (segundos desde que empezó la simulación)
const LINES = {
  duda: ['Doctora, en la pregunta {q} creo que hay dos respuestas correctas, ¿cuál tomo?', 'Doctora, ¿la pregunta {q} se refiere al manejo inicial o al definitivo?'],
  bloqueado: ['Doctora, se me salió la app sin querer por una llamada. ¿Me puede desbloquear, por favor?'],
  red: ['Doctora, se me fue el internet un momento. ¿Sí se guardaron mis respuestas?'],
  tiempo: ['¿Cuánto tiempo nos queda, doctora?'],
  listo: ['Ya entregué, doctora. ¿Puedo regresar a piso?'],
};
const ACKS = ['Gracias, doctora.', 'Entendido, gracias.', 'Perfecto, doctora. Sigo con el examen.'];

const save = () => { try { sessionStorage.setItem(SIM_KEY, JSON.stringify({ snap, sim })); } catch {} };
export const demoSim = () => (sim ? { mode: sim.mode, startedAt: sim.startedAt, unread: sim.inbox.reduce((a, t) => a + t.unread, 0) } : null);

export async function startDemoSim(mode) {
  const s = await load();
  const now = Date.now();
  const grades = mode === 'R2' ? ['R2'] : ['R1', 'R2', 'R3', 'R4'];
  s.board.exams = s.board.exams || {};
  for (const g of ['R1', 'R2', 'R3', 'R4']) {
    const old = s.board.exams[g] || {};
    const n = s.contents[g]?.questions?.length || 8;
    s.board.exams[g] = grades.includes(g)
      ? { ...old, active: true, ended: false, sessionId: `demo-${g}-${now}`, targetGrade: g, lane: g, topic: 'custom', topicLabel: s.contents[g]?.title || old.topicLabel || 'Examen', questionCount: n, durationMin: 20, strictMode: '2strikes', startedAt: now, endedAt: 0, pardons: {}, forced: {}, released: {}, source: 'custom', msgs: [] }
      : { ...old, active: false, ended: false, sessionId: 'lobby-inicial', startedAt: 0, endedAt: 0, msgs: [] };
  }
  s.board.exam = s.board.exams[grades.includes('R2') ? 'R2' : grades[0]];
  s.results.exams = s.board.exams;
  s.results.exam = s.board.exam;
  s.results.picks = {};
  s.results.times = {};
  s.results.edits = {};
  s.board.residents = {};

  const actors = [];
  for (const g of grades) {
    const list = RESIDENTS_BY_GRADE[g] || [];
    const n = s.contents[g]?.questions?.length || 8;
    // Papeles dentro del grado: casi todos contestan; uno hace trampa, otro duda, otro llega tarde
    const roles = list.map((_, i) => (i === 1 ? 'tramposo' : i === 3 ? 'parpadea' : i === 4 ? 'duda' : i === list.length - 1 ? 'tarde' : i === 6 ? 'lento' : i === 2 ? 'rapido' : 'normal'));
    if (g === 'R2' && list.length > 8) roles[8] = 'tramposo2';
    list.forEach((m, i) => {
      const role = roles[i];
      actors.push({
        id: m.id, name: m.short, grade: g, n, role,
        skill: role === 'rapido' ? between(0.8, 0.95) : role === 'lento' ? between(0.45, 0.65) : between(0.55, 0.9),
        pace: role === 'rapido' ? between(8, 11) : role === 'lento' ? between(18, 26) : between(11, 18),
        joinAt: role === 'tarde' ? between(40, 60) : between(1, 10),
        startAt: 0, next: 0, outUntil: 0, exits: 0,
        device: pickOne(DEVICES),
      });
    });
  }
  // Quién escribe qué: uno con duda, el bloqueado, uno con mala señal, uno preguntando el tiempo, uno que ya entregó
  const by = (role) => actors.filter((a) => a.role === role);
  const script = [];
  const add = (a, kind, at) => { if (a) script.push({ id: a.id, kind, at }); };
  add(by('duda')[0], 'duda', 35);
  add(pickOne(by('normal')), 'red', 70);
  add(by('normal').slice(-1)[0], 'tiempo', 110);
  if (grades.length > 1) add(by('duda')[2], 'duda', 150);
  sim = { mode, grades, startedAt: now, actors, script, inbox: [], toasts: [], seq: 0 };
  save();
  startTicker();
  tick();
  renderInbox();
}

export function stopDemoSim() {
  sim = null;
  clearInterval(ticker); ticker = 0;
  try { sessionStorage.removeItem(SIM_KEY); } catch {}
  snap = null; loading = null;
  document.querySelector('.anf-sim')?.remove();
  document.body.classList.remove('anf-sim-on');
}

function startTicker() {
  if (ticker) return;
  ticker = setInterval(tick, SIM_TICK);
  if (document.body) renderInbox(); else document.addEventListener('DOMContentLoaded', renderInbox, { once: true });
}

function record(a) {
  const s = snap;
  const ex = s.board.exams[a.grade];
  let r = s.board.residents[a.id];
  if (!r) {
    r = s.board.residents[a.id] = {
      id: a.id, name: a.name, state: 'navegando', section: 'Sala de espera', lastSeen: Date.now(), joinedAt: Date.now(),
      qIndex: 0, qTotal: a.n, answered: 0, events: [], scorePct: null, correct: 0, total: 0, submittedAt: 0,
      sessionId: ex.sessionId, browser: { label: a.device, allowed: true, reason: '', serverLabel: a.device },
      strikes: 0, strikeLog: [], blinks: 0, interruptions: 0, changes: 0, pardonedStrikes: 0, locked: false,
    };
    s.results.picks[a.id] = Array(a.n).fill(null);
    s.results.times[a.id] = Array(a.n).fill(0);
  }
  return r;
}

function submit(a, r, now) {
  const content = snap.contents[a.grade];
  const picks = snap.results.picks[a.id] || [];
  r.correct = picks.reduce((acc, v, i) => acc + (v != null && v === content?.questions?.[i]?.answer ? 1 : 0), 0);
  r.total = a.n;
  r.scorePct = Math.round((r.correct / Math.max(1, a.n)) * 100);
  r.state = 'entregado';
  r.section = 'Examen entregado';
  r.submittedAt = now;
  r.lastSeen = now;
  r.missTopics = (content?.questions || []).filter((q, i) => picks[i] !== q.answer).slice(0, 4).map((q) => q.stem.replace(/[¿?:]/g, '').slice(0, 60));
}

function exitEvent(a, r, now, secs) {
  const ev = { k: 'salida', q: r.qIndex + 1, s: secs, ts: now, from: null, to: null, why: '', ref: '', d: null };
  r.events = [...r.events, ev];
  const counted = r.events.filter((e) => e.k === 'salida' || e.k === 'recarga');
  const pardoned = snap.board.exams[a.grade].pardons?.[a.id] || 0;
  r.strikes = counted.length;
  r.strikeLog = [...counted].reverse();
  const mode = snap.board.exams[a.grade].strictMode;
  const limit = mode === '1strike' ? 1 : mode === '2strikes' || !mode ? 2 : 999;
  if (counted.length - pardoned >= limit) {
    r.locked = true;
    r.state = 'bloqueado_trampa';
    r.section = 'Bloqueado';
    if (!a.wroteLock) { a.wroteLock = true; sim.script.push({ id: a.id, kind: 'bloqueado', at: (now - sim.startedAt) / 1000 + 8 }); }
  }
}

function tick() {
  if (!sim || !snap) return;
  const now = Date.now();
  const t = (now - sim.startedAt) / 1000;
  const s = snap;
  for (const a of sim.actors) {
    const ex = s.board.exams[a.grade];
    if (!ex?.active) continue;
    if (t < a.joinAt) continue;
    const r = record(a);
    if (r.state === 'entregado') continue;
    if (r.locked) { r.lastSeen = now; continue; }
    // Fuera de la pantalla: deja de reportarse y al volver queda la salida en la bitácora
    if (a.outUntil) {
      if (now < a.outUntil) continue;
      exitEvent(a, r, now, Math.round((now - a.outFrom) / 100) / 10);
      a.outUntil = 0;
      if (r.locked) continue;
    }
    r.lastSeen = now;
    if (r.state === 'navegando') {
      if (!a.startAt) a.startAt = t + between(3, 8);
      if (t >= a.startAt) { r.state = 'en_examen'; r.section = 'Sala de examen'; a.next = t + a.pace * between(0.6, 1.3); }
      continue;
    }
    if (t < a.next) continue;
    const q = r.qIndex;
    const content = s.contents[a.grade];
    const right = content?.questions?.[q]?.answer ?? 0;
    const opts = content?.questions?.[q]?.options?.length || 4;
    const wrong = (right + 1 + Math.floor(Math.random() * (opts - 1))) % opts;
    let pick = Math.random() < a.skill ? right : wrong;
    // Cambia de opinión: queda en la bitácora
    if ((a.role === 'parpadea' || Math.random() < 0.08) && Math.random() < 0.5) {
      const L = 'ABCDEF';
      r.events = [...r.events, { k: 'cambio', q: q + 1, s: 0, ts: now, from: L[wrong], to: L[pick], why: '', ref: '', d: null }];
      r.changes = (r.changes || 0) + 1;
    }
    if (a.role === 'parpadea' && Math.random() < 0.35) {
      r.events = [...r.events, { k: 'parpadeo', q: q + 1, s: Math.round(between(0.6, 1.8) * 10) / 10, ts: now, from: null, to: null, why: '', ref: '', d: null }];
      r.blinks = (r.blinks || 0) + 1;
    }
    s.results.picks[a.id][q] = pick;
    s.results.times[a.id][q] = Math.round(a.pace * between(0.6, 1.4));
    r.answered = s.results.picks[a.id].filter((v) => v != null).length;
    r.correct = s.results.picks[a.id].reduce((acc, v, i) => acc + (v === content?.questions?.[i]?.answer ? 1 : 0), 0);
    a.next = t + a.pace * between(0.6, 1.4);
    if (q + 1 >= a.n) {
      submit(a, r, now);
      if (!sim.script.some((x) => x.kind === 'listo') && a.role === 'rapido') sim.script.push({ id: a.id, kind: 'listo', at: t + 6 });
      continue;
    }
    r.qIndex = q + 1;
    // Trampa: se sale de la pantalla unos segundos; el que reincide queda bloqueado
    const cheat = (a.role === 'tramposo' && (r.qIndex === 2 || r.qIndex === 4)) || (a.role === 'tramposo2' && r.qIndex === 3);
    if (cheat) { a.outFrom = now; a.outUntil = now + between(14, 20) * 1000; }
  }
  // Mensajes programados
  for (const m of sim.script) {
    if (m.sent || t < m.at) continue;
    m.sent = true;
    const a = sim.actors.find((x) => x.id === m.id);
    const r = s.board.residents[m.id];
    if (!a || !r) continue;
    const text = pickOne(LINES[m.kind]).replace('{q}', String(Math.max(1, (r.qIndex || 0) + 1)));
    incoming(a, text, now);
  }
  // Las respuestas de la Dra. reciben un «gracias»
  for (const th of sim.inbox) {
    if (th.ackAt && now >= th.ackAt) {
      th.ackAt = 0;
      th.msgs.push({ from: 'res', text: pickOne(ACKS), at: now });
      th.unread += 1;
    }
  }
  save();
  renderInbox();
}

function incoming(a, text, now) {
  let th = sim.inbox.find((x) => x.id === a.id);
  if (!th) { th = { id: a.id, name: a.name, grade: a.grade, msgs: [], unread: 0, ackAt: 0 }; sim.inbox.unshift(th); }
  else { sim.inbox = [th, ...sim.inbox.filter((x) => x !== th)]; }
  th.msgs.push({ from: 'res', text, at: now });
  th.unread += 1;
  showToast(th, text);
}

function simAdmin(action, body) {
  const s = snap;
  const now = Date.now();
  const tid = String(body.targetId || '');
  const a = sim.actors.find((x) => x.id === tid);
  const r = s.board.residents[tid];
  if (action === 'unlock_resident' && a && r) {
    const ex = s.board.exams[a.grade];
    ex.pardons = { ...(ex.pardons || {}), [tid]: r.strikes || 0 };
    if (r.state === 'entregado') return;
    r.locked = false;
    r.state = 'en_examen';
    r.section = 'Sala de examen';
    r.pardonedStrikes = r.strikes;
    a.role = 'normal';
    a.next = (now - sim.startedAt) / 1000 + a.pace;
  } else if (action === 'force_finish_resident' && a && r && r.state !== 'entregado') {
    submit(a, r, now);
    r.locked = false;
  } else if (action === 'stop') {
    const gs = body.grade && body.grade !== 'ALL' ? [String(body.grade)] : sim.grades;
    for (const g of gs) {
      const ex = s.board.exams[g];
      if (!ex?.active) continue;
      ex.active = false; ex.ended = true; ex.endedAt = now;
      for (const x of sim.actors.filter((y) => y.grade === g)) {
        const rr = s.board.residents[x.id];
        if (rr && rr.state !== 'entregado' && rr.state !== 'navegando') { submit(x, rr, now); rr.locked = false; }
      }
    }
  } else if (action === 'send_message') {
    const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 280);
    if (!text) return;
    const msg = { id: `m-${now}-${Math.random().toString(36).slice(2, 6)}`, at: now, to: String(body.to || 'all'), kind: body.kind === 'alerta' ? 'alerta' : 'mensaje', text };
    for (const g of sim.grades) s.board.exams[g].msgs = [...(s.board.exams[g].msgs || []), msg].slice(-25);
  }
  save();
}

/* ---------- Bandeja de mensajes de residentes (solo en la simulación, panel de la Dra.) ---------- */
const escH = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = (ts) => new Date(ts).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
let inboxOpen = false;
let lastHtml = '';
let openThread = null;

function onPanel() { return isAdscrito() && /adscrito/i.test(location.hash || '') ; }

function renderInbox() {
  if (!document.body) return;
  let box = document.querySelector('.anf-sim');
  document.body.classList.toggle('anf-sim-on', Boolean(sim && onPanel()));
  if (!sim || !onPanel()) { box?.remove(); return; }
  if (!box) {
    box = document.createElement('div');
    box.className = 'anf-sim';
    box.addEventListener('click', onInboxClick);
    box.addEventListener('submit', onInboxSubmit);
    document.body.appendChild(box);
  }
  // No redibujar mientras la Dra. escribe una respuesta
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') {
    const fab = box.querySelector('.anf-sim-fab b');
    const n = sim.inbox.reduce((acc, x) => acc + (x.id === openThread ? 0 : x.unread), 0);
    if (fab) { fab.textContent = String(n); fab.hidden = !n; }
    return;
  }
  const unread = sim.inbox.reduce((n, x) => n + x.unread, 0);
  const label = sim.mode === 'R2' ? 'Demo examen solo R2' : 'Demo examen R1–R4';
  const th = openThread && sim.inbox.find((x) => x.id === openThread);
  if (th && inboxOpen && th.unread) th.unread = 0;
  const html = `
    <button type="button" class="anf-sim-fab${unread ? ' has-new' : ''}" data-sim-toggle aria-expanded="${inboxOpen}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H8l-4 4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
      <span>Mensajes</span>${unread ? `<b>${unread}</b>` : ''}
    </button>
    ${inboxOpen ? `
    <section class="anf-sim-panel" aria-label="Mensajes de residentes">
      <header>
        <div><strong>${th ? escH(th.name) : 'Mensajes de residentes'}</strong><span>${th ? `${th.grade} · durante el examen` : `${label} · simulación en curso`}</span></div>
        ${th ? '<button type="button" class="anf-sim-x" data-sim-back>Volver</button>' : '<button type="button" class="anf-sim-x" data-sim-toggle>Cerrar</button>'}
      </header>
      ${th ? `
        <div class="anf-sim-thread">${th.msgs.map((m) => `<p class="${m.from === 'dra' ? 'is-dra' : 'is-res'}">${escH(m.text)}<time>${hhmm(m.at)}</time></p>`).join('')}</div>
        <form class="anf-sim-reply" data-sim-reply="${escH(th.id)}">
          <textarea rows="2" maxlength="280" placeholder="Responder a ${escH(th.name)}" aria-label="Respuesta"></textarea>
          <button type="submit">Enviar</button>
        </form>`
      : sim.inbox.length ? `<ul class="anf-sim-list">${sim.inbox.map((x) => `
          <li><button type="button" data-sim-open="${escH(x.id)}"${x.unread ? ' class="is-new"' : ''}>
            <span class="anf-sim-av">${escH(x.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</span>
            <span class="anf-sim-who"><b>${escH(x.name)} <em>${x.grade}</em></b><span>${escH(x.msgs[x.msgs.length - 1].text)}</span></span>
            ${x.unread ? `<i>${x.unread}</i>` : `<time>${hhmm(x.msgs[x.msgs.length - 1].at)}</time>`}
          </button></li>`).join('')}</ul>`
      : '<p class="anf-sim-empty">Aquí aparecen los mensajes que le manden los residentes durante el examen.</p>'}
      <footer><button type="button" class="anf-sim-end" data-sim-end>Terminar simulación</button></footer>
    </section>` : ''}
    <div class="anf-sim-toasts">${sim.toasts.filter((x) => Date.now() - x.at < 8000).map((x) => `
      <button type="button" class="anf-sim-toast" data-sim-open="${escH(x.id)}"><b>${escH(x.name)} (${x.grade}) le escribió</b><span>${escH(x.text)}</span></button>`).join('')}</div>`;
  if (html === lastHtml && box.childElementCount) return;
  lastHtml = html;
  box.innerHTML = html;
}

function showToast(th, text) {
  sim.toasts = [...sim.toasts.filter((x) => Date.now() - x.at < 8000), { id: th.id, name: th.name, grade: th.grade, text, at: Date.now() }].slice(-3);
}

function onInboxClick(e) {
  if (!sim) return;
  if (e.target.closest('[data-sim-end]')) {
    stopDemoSim();
    location.reload();
    return;
  }
  if (e.target.closest('[data-sim-toggle]')) { inboxOpen = !inboxOpen; openThread = null; renderInbox(); return; }
  if (e.target.closest('[data-sim-back]')) { openThread = null; renderInbox(); return; }
  const o = e.target.closest('[data-sim-open]');
  if (o) {
    inboxOpen = true;
    openThread = o.dataset.simOpen;
    sim.toasts = sim.toasts.filter((x) => x.id !== openThread);
    renderInbox();
    setTimeout(() => document.querySelector('.anf-sim-reply textarea')?.focus(), 30);
  }
}

function onInboxSubmit(e) {
  const f = e.target.closest('[data-sim-reply]');
  if (!f || !sim) return;
  e.preventDefault();
  const ta = f.querySelector('textarea');
  const text = String(ta.value || '').trim().slice(0, 280);
  if (!text) return;
  const th = sim.inbox.find((x) => x.id === f.dataset.simReply);
  if (!th) return;
  th.msgs.push({ from: 'dra', text, at: Date.now() });
  th.ackAt = Date.now() + 4000;
  ta.value = '';
  ta.blur();
  save();
  renderInbox();
}

window.addEventListener('hashchange', () => renderInbox());
if (isDemo()) {
  try { if (sessionStorage.getItem(SIM_KEY)) load(); } catch {}
}
