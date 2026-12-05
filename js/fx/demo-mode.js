/* Modo demostración de Anfiteatro.
   Abre la app con ?demo=1 para verla llena con datos de ejemplo de los 41 residentes
   (examen en vivo, entregas, expediente y estadísticas). Con ?demo=0 se apaga.
   Mientras está activo, ninguna llamada a /api/examen sale del teléfono: las responde este
   archivo con una copia en memoria, así que nada de lo que se haga aquí toca los datos reales. */
import { perfilId, isAdscrito, ALL_RESIDENTS, PERFIL_KEY } from '../perfil.js?v=20261210c';

const KEY = 'anf:demo';
const ENDPOINT = '/api/examen';

(() => {
  try {
    const q = new URLSearchParams(location.search).get('demo');
    if (q === '1') localStorage.setItem(KEY, '1');
    if (q === '0') localStorage.removeItem(KEY);
  } catch {}
})();

export const isDemo = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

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
  if (!loading) {
    loading = import('../data/demo-anfiteatro.js?v=20261210c').then(({ DEMO_SNAPSHOT }) => {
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
const isAdminAction = (a) => ['set_pick', 'sala_link', 'launch', 'stop', 'reopen', 'reset', 'unlock_resident', 'force_finish_resident', 'upload_exam', 'get_exam', 'clear_exam', 'results', 'send_message', 'roster_save', 'exp_get', 'exp_save', 'upload_img'].includes(a);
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
  if (isAdminAction(action)) {
    if (action === 'results') return json({ ...s.results, ok: true, serverNow: now });
    if (action === 'get_exam') {
      const g = String(body.grade || 'R2').toUpperCase();
      return json({ ok: true, exam: lane(s, g), content: s.contents[g] || s.contents.R2 });
    }
    if (action === 'exp_get') return json({ ok: true, data: null });
    if (action === 'sala_link') return json({ ok: true, url: `${location.origin}/?sala=demostracion`, until: now + 8 * 3600000 });
    return json({ ok: true, demo: true, exam: s.board.exam, exams: s.board.exams, residents: s.board.residents });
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
