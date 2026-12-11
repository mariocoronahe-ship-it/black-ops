// API en vivo del Examen R2 Anfiteatro (Dra. Araceli Hernández Vargas · HGR 72)
import crypto from 'node:crypto';
import { examQuestionOrder } from '../js/fx/exam-cases.js';

// Separa la llave de configuración docente (EXAM_CFG) de la llave de residentes (EXAM_RES)
// para que ningún pulso (heartbeat) de residente pueda sobrescribir el disparo del examen.

const KEY_CFG = 'blackops:examen:cfg:v2';
const KEY_RES = 'blackops:examen:res:v2';
const CLOUD_SYNC_URL = 'https://argus-tau-three.vercel.app/api/sync';
const CLOUD_CFG_CODE = 'BLACKOPS-EXAM-CFG-R2-HGR72-2026-V2';
const CLOUD_RES_CODE = 'BLACKOPS-EXAM-RES-R2-HGR72-2026-V2';
// Examen cargado por la docente (Word). Se guarda CIFRADO con BO_EXAM_SECRET (variable de entorno de Vercel,
// no está en el repositorio), así que aunque alguien lea la nube no ve preguntas ni respuestas.
const KEY_QS = 'blackops:examen:qs:v1';
const CLOUD_QS_CODE = 'BLACKOPS-EXAM-QS-R2-HGR72-2026-V1';
const MAX_QUESTIONS = 120;

// Carriles por grado: cada grado (R1–R4) tiene su propio examen, así la docente puede correr
// al mismo tiempo un examen de R1, otro de R2 y otro de R3. «ALL» lanza el mismo examen en los cuatro.
const LANES = ['R1', 'R2', 'R3', 'R4'];
const laneKey = (g) => `blackops:examen:cfg:v3:${g}`;
const laneCode = (g) => `${CLOUD_CFG_CODE}-LANE-${g}`;
// Preguntas por carga (sello de tiempo): dos carriles que comparten examen comparten documento
const qsKeyOf = (stamp) => `blackops:examen:qs:v2:${stamp}`;
const qsCodeOf = (stamp) => `${CLOUD_QS_CODE}-${stamp}`;
// Datos de residentes que la docente edita: nombre, guardia, tema (público, sin datos sensibles)
const KEY_ROSTER = 'blackops:roster:v1';
const CLOUD_ROSTER_CODE = 'BLACKOPS-ROSTER-HGR72-2026-V1';
// Expediente académico (evaluaciones, PUEM, tesis, historial): cifrado y solo para la docente
const KEY_EXP = 'blackops:expediente:v1';
const CLOUD_EXP_CODE = 'BLACKOPS-EXPEDIENTE-HGR72-2026-V1';
// Imágenes de preguntas
const imgKey = (id) => `blackops:examen:img:${id}`;
const imgCode = (id) => `BLACKOPS-EXAM-IMG-${id}`;
const MAX_IMG_CHARS = 420000;

const ADMIN_CODES = new Set(['1234', 'he', '12']);
const VALID_R2 = new Set([
  // R1 (8)
  'r1_sandra', 'r1_alan', 'r1_yanireth', 'r1_angel',
  'r1_claudia', 'r1_luis', 'r1_brenda', 'r1_jessica',
  // R2 (13)
  'jesus', 'alina', 'angel_g', 'diana', 'alejandro', 'luis',
  'isahy', 'ulises', 'delia', 'dulce', 'tiffany', 'marco', 'r2_mario',
  // R3 (12)
  'r3_aisha', 'r3_enrique', 'r3_nelson', 'r3_edgar',
  'r3_valeria', 'r3_andrea', 'r3_lizbeth', 'r3_daniela',
  'r3_ricardo', 'r3_giselle', 'r3_raul', 'r3_alejandra',
  // R4 (8)
  'r4_valeria', 'r4_alejandra', 'r4_maresa', 'r4_brenda',
  'r4_porfirio', 'r4_oswaldo', 'r4_chantal', 'r4_sergio',
]);

let memExam = null;
let memResidents = null;
let memQsRaw = null; // documento cifrado (modo memoria)
let qsCache = { stamp: 0, content: null };
const memLanes = {};
const memQsByStamp = {};
const memImgs = {};
let memRoster = null;
let memExp = null;

const EVENT_KINDS = new Set(['salida', 'recarga', 'parpadeo', 'interrupcion', 'cambio']);
const MAX_EVENTS = 80;

function redisEnv() {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    process.env.REDIS_REST_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.REDIS_REST_TOKEN;
  if (!url || !token || !/^https?:\/\//i.test(url)) return null;
  return { url: url.replace(/\/$/, ''), token };
}

async function redis(cfg, ...cmd) {
  const r = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  const data = await r.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

function gradeOfResidentId(id) {
  const s = String(id || '');
  if (s.startsWith('r1_')) return 'R1';
  if (s.startsWith('r3_')) return 'R3';
  if (s.startsWith('r4_')) return 'R4';
  return 'R2';
}

function defaultExam() {
  return {
    active: false,
    ended: false,
    sessionId: 'lobby-inicial',
    targetGrade: 'ALL', // 'ALL' | 'R1' | 'R2' | 'R3' | 'R4'
    topic: 'colon',
    topicLabel: 'Colon y apéndice (R2)',
    questionCount: 15,
    durationMin: 20,
    // Qué pasa cuando el residente sale de la pantalla (la Dra. siempre recibe la alerta y el registro):
    // '1strike' / '2strikes' bloquean, 'warn' solo le avisa al residente, 'silent' no le muestra nada.
    strictMode: '2strikes',
    exitSound: true, // si suena el aviso en el dispositivo del residente
    startedAt: 0,
    endedAt: 0,
    // Decisiones docentes por residente. Viven en la llave de configuración (solo la escribe la docente)
    // para que ningún pulso de residente las pueda pisar.
    pardons: {},
    forced: {},
    // Acceso cerrado: ya nadie nuevo entra; solo los de «roster» (los que estaban adentro al cerrarlo)
    entryClosed: false,
    roster: null,
    source: 'banco', // 'banco' | 'custom' (examen cargado por la docente)
    custom: null, // { title, count, uploadedAt, device }
  };
}

async function loadDoc(cfg, redisKey, syncCode, fallbackFn) {
  if (cfg) {
    try {
      const raw = await redis(cfg, 'GET', redisKey);
      if (raw) return JSON.parse(raw);
    } catch {}
  }
  try {
    const r = await fetch(CLOUD_SYNC_URL, {
      method: 'GET',
      headers: { 'x-sync-code': syncCode },
      cache: 'no-store',
    });
    if (r.ok) {
      const j = await r.json();
      if (j && j.data && typeof j.data === 'object') return j.data;
    }
  } catch {}
  return fallbackFn();
}

async function saveDoc(cfg, redisKey, syncCode, data) {
  if (cfg) {
    try { await redis(cfg, 'SET', redisKey, JSON.stringify(data)); return; } catch {}
  }
  try {
    await fetch(CLOUD_SYNC_URL, {
      method: 'PUT',
      headers: {
        'x-sync-code': syncCode,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data }),
    });
  } catch {}
}

async function loadExam(cfg) {
  const raw = await loadDoc(cfg, KEY_CFG, CLOUD_CFG_CODE, () => memExam || defaultExam());
  memExam = { ...defaultExam(), ...(raw || {}) };
  return memExam;
}

async function saveExam(cfg, ex) {
  memExam = ex;
  await saveDoc(cfg, KEY_CFG, CLOUD_CFG_CODE, ex);
}

async function loadResidents(cfg) {
  const raw = await loadDoc(cfg, KEY_RES, CLOUD_RES_CODE, () => memResidents || {});
  memResidents = raw && typeof raw === 'object' ? raw : {};
  return memResidents;
}

async function saveResidents(cfg, residents) {
  memResidents = residents;
  await saveDoc(cfg, KEY_RES, CLOUD_RES_CODE, residents);
}

function secretKey() {
  const s = process.env.BO_EXAM_SECRET;
  if (!s) return null;
  return crypto.createHash('sha256').update(String(s)).digest();
}

function encryptJSON(obj) {
  const key = secretKey();
  if (!key) {
    throw new Error('no_secret');
  }
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), enc: enc.toString('base64') };
}

function decryptJSON(doc) {
  if (!doc || typeof doc !== 'object') return null;
  if (doc.plain) return null;
  if (!doc.enc) return null;
  const key = secretKey();
  if (!key) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(doc.iv, 'base64'));
    d.setAuthTag(Buffer.from(doc.tag, 'base64'));
    const out = Buffer.concat([d.update(Buffer.from(doc.enc, 'base64')), d.final()]);
    return JSON.parse(out.toString('utf8'));
  } catch {
    return null;
  }
}

async function loadQuestions(cfg, exam) {
  const stamp = exam?.custom?.uploadedAt || 0;
  if (!stamp) return null;
  if (qsCache.stamp === stamp && qsCache.content) return qsCache.content;
  let content = decryptJSON(await loadDoc(cfg, qsKeyOf(stamp), qsCodeOf(stamp), () => memQsByStamp[stamp] || null));
  if (!(content && content.uploadedAt === stamp)) {
    // Examen subido antes de los carriles: vive en la llave única anterior
    content = decryptJSON(await loadDoc(cfg, KEY_QS, CLOUD_QS_CODE, () => memQsRaw));
  }
  if (content && content.uploadedAt === stamp) qsCache = { stamp, content };
  return content && content.uploadedAt === stamp ? content : null;
}

async function saveQuestions(cfg, content) {
  if (!content) { qsCache = { stamp: 0, content: null }; return; }
  const doc = encryptJSON(content);
  memQsByStamp[content.uploadedAt] = doc;
  qsCache = { stamp: content.uploadedAt, content };
  await saveDoc(cfg, qsKeyOf(content.uploadedAt), qsCodeOf(content.uploadedAt), doc);
}

// ---------------- Carriles por grado ----------------
let legacyCache = null;
async function loadLane(cfg, g) {
  const doc = await loadDoc(cfg, laneKey(g), laneCode(g), () => memLanes[g] || null);
  if (doc && typeof doc === 'object' && doc.lane === g) return (memLanes[g] = { ...defaultExam(), ...doc });
  // Primera vez: se hereda el examen único anterior (si iba para todos o para este grado)
  if (!legacyCache) legacyCache = await loadExam(cfg);
  const legacy = legacyCache;
  const inherit = legacy && (legacy.targetGrade === 'ALL' || legacy.targetGrade === g);
  const base = inherit ? { ...defaultExam(), ...legacy } : { ...defaultExam(), custom: legacy?.custom || null, msgs: legacy?.msgs || [] };
  base.lane = g;
  base.targetGrade = g;
  return (memLanes[g] = base);
}

async function loadLanes(cfg) {
  legacyCache = null;
  const list = await Promise.all(LANES.map((g) => loadLane(cfg, g)));
  return Object.fromEntries(LANES.map((g, i) => [g, list[i]]));
}

async function saveLane(cfg, g, ex) {
  ex.lane = g;
  ex.targetGrade = g;
  memLanes[g] = ex;
  await saveDoc(cfg, laneKey(g), laneCode(g), ex);
}

const laneTargets = (grade) => (LANES.includes(grade) ? [grade] : LANES);

// Examen «principal» para quien no pide un grado: el activo más reciente o el último usado
// Enlace temporal de la sala de examen: nunca se publica en el tablero
const SALA_HOURS = 8;
const newSalaToken = () => crypto.randomBytes(9).toString('base64url');
const pub = (ex) => { if (!ex || typeof ex !== 'object') return ex; const { salaToken, salaUntil, ...rest } = ex; return rest; };
const pubLanes = (lanes) => Object.fromEntries(Object.entries(lanes).map(([g, ex]) => [g, pub(ex)]));
function salaCheck(lanes, token, now = Date.now()) {
  const t = String(token || '');
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(t)) return null;
  const hit = LANES.filter((g) => lanes[g]?.salaToken === t && (lanes[g].salaUntil || 0) > now);
  return hit.length ? { grades: hit, until: Math.max(...hit.map((g) => lanes[g].salaUntil)) } : null;
}

function primaryExam(lanes, grade) {
  if (LANES.includes(grade)) return lanes[grade];
  const list = LANES.map((g) => lanes[g]);
  const active = list.filter((e) => e.active).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  const pick = active[0] || [...list].sort((a, b) => Math.max(b.startedAt || 0, b.endedAt || 0) - Math.max(a.startedAt || 0, a.endedAt || 0))[0];
  // Si el mismo examen corre en los cuatro grados se presenta como «para todos»
  const same = list.every((e) => e.sessionId === pick.sessionId && e.active === pick.active);
  return { ...pick, targetGrade: same ? 'ALL' : pick.targetGrade };
}

// ---------------- Datos editables por la docente ----------------
const GUARDIAS = new Set(['A', 'B', 'C', 'D', '']);
function cleanRoster(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw)) {
    if (!VALID_R2.has(id) || !v || typeof v !== 'object') continue;
    const s = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    const o = {};
    if (v.name != null) o.name = s(v.name, 80);
    if (v.short != null) o.short = s(v.short, 40);
    if (v.ini != null) o.ini = s(v.ini, 3).toUpperCase();
    if (v.guardia != null && GUARDIAS.has(String(v.guardia).toUpperCase())) o.guardia = String(v.guardia).toUpperCase();
    if (v.tema != null) o.tema = s(v.tema, 140);
    if (v.expone != null) o.expone = /^\d{4}-\d{2}-\d{2}$/.test(String(v.expone)) ? String(v.expone) : '';
    if (v.exponeTema != null) o.exponeTema = s(v.exponeTema, 140);
    out[id] = o;
  }
  return out;
}

async function loadRoster(cfg) {
  const raw = await loadDoc(cfg, KEY_ROSTER, CLOUD_ROSTER_CODE, () => memRoster || {});
  memRoster = cleanRoster(raw && raw.roster ? raw.roster : raw);
  return memRoster;
}

function cleanQuestions(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const q of list.slice(0, MAX_QUESTIONS)) {
    if (!q || typeof q !== 'object') continue;
    const stem = String(q.stem || '').trim().slice(0, 4000);
    const options = (Array.isArray(q.options) ? q.options : []).map((o) => String(o || '').trim().slice(0, 1200)).filter(Boolean).slice(0, 8);
    const answer = Math.round(Number(q.answer));
    if (!stem || options.length < 2 || !(answer >= 0 && answer < options.length)) return null;
    const img = /^[a-f0-9]{16,40}$/.test(String(q.img || '')) ? String(q.img) : '';
    // serie: continúa el caso clínico de la pregunta anterior (viajan juntas al revolver)
    out.push({ stem, options, answer, ...(img ? { img } : {}), ...(q.serie && out.length ? { serie: true } : {}) });
  }
  return out.length ? out : null;
}

function cleanPicks(list, n) {
  if (!Array.isArray(list)) return null;
  return Array.from({ length: n }, (_, i) => {
    const v = list[i];
    return Number.isInteger(v) && v >= 0 && v < 8 ? v : null;
  });
}

// Segundos que el residente pasó en cada pregunta (índice original del Word)
function cleanTimes(list, n) {
  if (!Array.isArray(list)) return null;
  return Array.from({ length: n }, (_, i) => Math.max(0, Math.min(7200, Math.round(Number(list[i]) || 0))));
}

function scorePicks(picks, content) {
  if (!content || !Array.isArray(picks)) return 0;
  return content.questions.reduce((a, q, i) => a + (picks[i] === q.answer ? 1 : 0), 0);
}

const hintDigest = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hintKey = (kind, value) => `blackops:hint:${kind}:${hintDigest(value)}`;
const hintToken = () => crypto.randomBytes(24).toString('base64url');
const hintCookie = (req) => /(?:^|;\s*)bo_hint=([A-Za-z0-9_-]{32})(?:;|$)/.exec(req.headers?.cookie || '')?.[1];
const hintTokenValid = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value);
const hintExamOpen = (exam, now) => Boolean(exam?.active && !exam.test && !exam.ended &&
  exam.source === 'custom' && exam.sessionId && exam.startedAt > 0 && now < exam.startedAt + (exam.durationMin || 20) * 60000);

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') return Promise.resolve(JSON.parse(req.body || '{}'));
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 3200000) { req.destroy(); reject(new Error('payload_too_large')); }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function ensureResident(residents, exam, id, name) {
  const cur = residents[id] || {
    id,
    name: String(name || id).slice(0, 48),
    state: 'navegando',
    section: 'Inicio',
    lastSeen: 0,
    joinedAt: Date.now(),
    qIndex: 0,
    qTotal: exam.questionCount || 15,
    answered: 0,
    events: [],
    scorePct: null,
    correct: 0,
    total: 0,
    submittedAt: 0,
    sessionId: exam.sessionId,
    browser: null,
  };
  if (name) cur.name = String(name).slice(0, 48);
  residents[id] = cur;
  return cur;
}

function resetResidentForSession(r, exam, active) {
  r.sessionId = exam.sessionId;
  r.qIndex = 0;
  r.qTotal = exam.questionCount || 15;
  r.answered = 0;
  r.events = [];
  r.picks = null;
  r.times = null;
  r.edits = null;
  r.scorePct = null;
  r.correct = 0;
  r.total = 0;
  r.submittedAt = 0;
  delete r.strikes; delete r.strikeLog; delete r.locked; delete r.pardonedStrikes; delete r.missTopics;
  r.state = active ? 'en_examen' : 'navegando';
}

// --- Detección de navegador (copia mínima de js/fx/browser-check.js para el servidor) ---
const UA_BLOCK = [
  [/FBAN|FBAV|FB_IAB|FBIOS|Instagram|WhatsApp|Snapchat|TikTok|musical_ly|BytedanceWebview|Line\/|LinkedInApp|Twitter|Pinterest|MicroMessenger|Telegram/i, 'App (navegador interno)'],
  [/\bGSA\//, 'App de Google'],
  [/EdgiOS|EdgA\/|Edg\/|Edge\//, 'Edge'],
  [/OPiOS|OPR\/|OPT\/|OPX\/|Opera/, 'Opera'],
  [/FxiOS|Firefox\//, 'Firefox'],
  [/SamsungBrowser/, 'Samsung Internet'],
  [/DuckDuckGo|Ddg\//, 'DuckDuckGo'],
  [/YaBrowser|YaSearchBrowser/, 'Yandex'],
  [/UCBrowser|UCWEB/, 'UC Browser'],
  [/Vivaldi/, 'Vivaldi'],
  [/MiuiBrowser/, 'Navegador Xiaomi'],
  [/HuaweiBrowser|HiBrowser/, 'Navegador Huawei'],
  [/Brave/, 'Brave'],
  [/Comet|Perplexity/, 'Comet (Perplexity)'],
  [/CriOS/, 'Chrome (iPhone)'],
];
function serverBrowser(ua) {
  const s = String(ua || '');
  const os = /Android/i.test(s) ? 'Android' : /iPhone|iPod/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Windows/.test(s) ? 'Windows' : /Macintosh/.test(s) ? 'Mac' : 'Otro';
  const mk = (name, allowed) => ({ label: `${name} · ${os}`, allowed });
  for (const [re, name] of UA_BLOCK) if (re.test(s)) return mk(name, false);
  if (os === 'iPhone' || os === 'iPad') return mk('Safari', /Version\/[\d.]+/.test(s) && /Safari\//.test(s));
  if (os === 'Android') return mk('Chrome', /Chrome\/[\d.]+/.test(s) && !/; wv\)|Version\/4\.0/.test(s));
  // Mac puede ser un iPhone en «modo escritorio»: el cliente decide con pantalla táctil; el servidor no bloquea por sí solo
  if (os === 'Mac') return mk('Safari/Chrome', true);
  return mk('Otro navegador', false);
}

function cleanBrowser(raw, ua) {
  const srv = serverBrowser(ua);
  const cli = raw && typeof raw === 'object' ? raw : null;
  const cliAllowed = cli ? Boolean(cli.allowed) : srv.allowed;
  const allowed = cliAllowed && srv.allowed;
  let label = cli ? String(cli.label || '').slice(0, 48) : srv.label;
  if (cliAllowed && !srv.allowed) label = srv.label; // el UA del servidor delata otro navegador
  return {
    label: label || srv.label,
    allowed,
    reason: cli ? String(cli.reason || '').slice(0, 90) : '',
    serverLabel: srv.label,
  };
}

function cleanEvents(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const e of list.slice(-MAX_EVENTS)) {
    if (!e || typeof e !== 'object' || !EVENT_KINDS.has(e.k)) continue;
    out.push({
      k: e.k,
      q: Math.max(1, Math.min(MAX_QUESTIONS, Math.round(Number(e.q) || 1))),
      s: Math.max(0, Math.min(7200, Math.round((Number(e.s) || 0) * 10) / 10)),
      ts: Math.round(Number(e.ts) || 0),
      from: e.from == null ? null : String(e.from).slice(0, 2),
      to: e.to == null ? null : String(e.to).slice(0, 2),
      why: e.why ? String(e.why).slice(0, 60) : '',
      ref: e.ref ? String(e.ref).slice(0, 60) : '',
      d: e.d == null ? null : Math.max(1, Math.min(MAX_QUESTIONS, Math.round(Number(e.d) || 1))),
    });
  }
  return out;
}

const COUNTED = new Set(['salida', 'recarga']);
const STRICT_MODES = ['2strikes', '1strike', 'warn', 'silent'];
function strikeLimit(exam) {
  return exam.strictMode === '1strike' ? 1 : exam.strictMode === '2strikes' ? 2 : 999;
}

// Calcula el estado anti-trampa a partir de la bitácora y de las decisiones docentes.
function derive(r, exam) {
  if (!r) return r;
  const out = { ...r };
  const events = Array.isArray(r.events) ? r.events : [];
  const counted = events.filter((e) => COUNTED.has(e.k));
  out.strikes = counted.length;
  out.strikeLog = [...counted].reverse();
  out.blinks = events.filter((e) => e.k === 'parpadeo').length;
  out.interruptions = events.filter((e) => e.k === 'interrupcion').length;
  out.changes = events.filter((e) => e.k === 'cambio').length;
  const sameSession = r.sessionId === exam.sessionId;
  const pardon = sameSession ? Number(exam.pardons?.[r.id] || 0) : 0;
  out.pardonedStrikes = pardon;
  const forced = sameSession && exam.forced?.[r.id];
  if (forced && out.state !== 'entregado') {
    out.state = 'entregado';
    out.submittedAt = forced;
    const tot = Math.max(1, out.qTotal || exam.questionCount || 15);
    out.total = tot;
    out.scorePct = Math.round(((out.correct || 0) / tot) * 100);
    out.forced = true;
  }
  out.locked = Boolean(exam.active && sameSession && out.state !== 'entregado' && (out.strikes - pardon) >= strikeLimit(exam));
  if (out.locked) out.state = 'bloqueado_trampa';
  else if (out.state === 'bloqueado_trampa') out.state = 'en_examen';
  return out;
}

// exam puede ser un examen o el mapa de carriles { R1, R2, R3, R4 }: cada residente se deriva con el de su grado
function deriveAll(residents, exam) {
  const o = {};
  const byLane = exam && exam.R1 && exam.R2 && !exam.sessionId;
  for (const [k, v] of Object.entries(residents || {})) {
    const d = derive(v, byLane ? exam[gradeOfResidentId(k)] : exam);
    delete d.picks; // las respuestas elegidas solo las ve la docente (acción 'results')
    delete d.times; delete d.edits;
    o[k] = d;
  }
  return o;
}

function sendImage(res, doc) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(String(doc?.d || ''));
  if (!m) return send(res, 404, { error: 'not_found' });
  res.statusCode = 200;
  res.setHeader('Content-Type', m[1]);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.end(Buffer.from(m[2], 'base64'));
}

/* ---------------- Hojas de evaluación mensuales ----------------
   El residente entrega sus hojas en papel, ya calificadas por su evaluador, y la Dra. las
   captura aquí. Un documento cifrado por residente y mes (así dos capturas nunca se pisan). */
const HOJA_MAX = { expo_am: 10, atencion: 100, destreza: 100, taller: 10, valores: 100, rp: 100, biblio: 45, protocolo: 100 };
const hojasKey = (mes, rid) => `blackops:hojas:v1:${mes}:${rid}`;
const hojasCode = (mes, rid) => `BLACKOPS-HOJAS-HGR72-${mes}-${rid}`;
const memHojas = {};
const validMes = (m) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(String(m || ''));
const cleanTxt = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

async function loadHojas(cfg, mes, rid) {
  const raw = await loadDoc(cfg, hojasKey(mes, rid), hojasCode(mes, rid), () => memHojas[`${mes}:${rid}`] || null);
  const d = decryptJSON(raw) || {};
  return { hojas: d.hojas && typeof d.hojas === 'object' ? d.hojas : {}, ex: d.ex && typeof d.ex === 'object' ? d.ex : {}, updatedAt: d.updatedAt || 0 };
}
async function saveHojas(cfg, mes, rid, doc) {
  const enc = encryptJSON({ ...doc, updatedAt: Date.now() });
  memHojas[`${mes}:${rid}`] = enc;
  await saveDoc(cfg, hojasKey(mes, rid), hojasCode(mes, rid), enc);
}
const pubHojas = (doc) => ({ hojas: doc.hojas, ex: doc.ex, updatedAt: doc.updatedAt });

const ADMIN_ACTIONS = ['set_pick', 'sala_link', 'launch', 'stop', 'reopen', 'reset', 'unlock_resident', 'force_finish_resident', 'upload_exam', 'get_exam', 'clear_exam', 'results', 'send_message', 'roster_save', 'exp_get', 'exp_save', 'upload_img', 'hojas_mes', 'hojas_capturar', 'hojas_examen', 'set_mode', 'rol_ia', 'close_entry', 'finish_all'];

export default async function handler(req, res) {
  const cfg = redisEnv();

  try {
    if (req.method === 'GET') {
      const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
      // Imagen de una pregunta
      if (q.img) {
        const id = String(q.img);
        if (!/^[a-f0-9]{16,40}$/.test(id)) return send(res, 400, { error: 'bad_id' });
        const doc = await loadDoc(cfg, imgKey(id), imgCode(id), () => memImgs[id] || null);
        return sendImage(res, doc);
      }
      const grade = String(q.grade || '').toUpperCase();
      // ¿El enlace de examen que trae el residente sigue vigente?
      if (q.sala != null) {
        const ok = salaCheck(await loadLanes(cfg), q.sala);
        return send(res, 200, ok ? { ok: true, ...ok } : { ok: false });
      }
      const [lanes, residents, roster] = await Promise.all([loadLanes(cfg), loadResidents(cfg), loadRoster(cfg)]);
      return send(res, 200, {
        configured: true,
        exam: pub(primaryExam(lanes, grade)),
        exams: pubLanes(lanes),
        residents: deriveAll(residents, lanes),
        roster,
        serverNow: Date.now(),
      });
    }

    if (req.method === 'POST') {
      let body;
      try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad_json' }); }
      const action = String(body?.action || '');
      const now = Date.now();

      // ---------------- ACCIONES DOCENTES (Dra. Hernández HE / Dr. Mario 12) ----------------
      if (ADMIN_ACTIONS.includes(action)) {
        const code = String(body?.code || '').trim().toLowerCase();
        if (!ADMIN_CODES.has(code)) return send(res, 403, { error: 'forbidden' });

        // Datos de residentes (nombre, guardia, tema, exposición)
        if (action === 'roster_save') {
          const roster = cleanRoster(body.roster);
          memRoster = roster;
          await saveDoc(cfg, KEY_ROSTER, CLOUD_ROSTER_CODE, { roster, updatedAt: now });
          return send(res, 200, { ok: true, roster });
        }
        // Expediente académico cifrado
        if (action === 'exp_get') {
          const raw = await loadDoc(cfg, KEY_EXP, CLOUD_EXP_CODE, () => memExp);
          const data = decryptJSON(raw);
          return send(res, 200, { ok: true, data: data || null });
        }
        if (action === 'exp_save') {
          const data = body.data && typeof body.data === 'object' ? body.data : null;
          if (!data) return send(res, 400, { error: 'bad_data' });
          if (JSON.stringify(data).length > 3000000) return send(res, 413, { error: 'too_large' });
          let doc;
          try { doc = encryptJSON({ ...data, savedAt: now }); } catch { return send(res, 500, { error: 'no_secret' }); }
          memExp = doc;
          await saveDoc(cfg, KEY_EXP, CLOUD_EXP_CODE, doc);
          return send(res, 200, { ok: true, savedAt: now });
        }
        if (action === 'upload_img') {
          const d = String(body.data || '');
          if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(d)) return send(res, 400, { error: 'bad_image' });
          if (d.length > MAX_IMG_CHARS) return send(res, 413, { error: 'too_large' });
          const id = crypto.randomBytes(12).toString('hex');
          memImgs[id] = { d };
          await saveDoc(cfg, imgKey(id), imgCode(id), { d });
          return send(res, 200, { ok: true, id });
        }

        // Hojas de evaluación: todas las del mes, capturar una hoja o un examen
        if (action === 'hojas_mes') {
          const mes = String(body.mes || '');
          if (!validMes(mes)) return send(res, 400, { error: 'bad_month' });
          const ids = [...VALID_R2];
          const docs = await Promise.all(ids.map((rid) => loadHojas(cfg, mes, rid).catch(() => null)));
          const byRid = {};
          ids.forEach((rid, i) => { const d = docs[i]; if (d && (Object.keys(d.hojas).length || Object.keys(d.ex).length)) byRid[rid] = pubHojas(d); });
          return send(res, 200, { ok: true, mes, byRid });
        }
        if (action === 'hojas_capturar' || action === 'hojas_examen') {
          const mes = String(body.mes || '');
          const rid = String(body.rid || '');
          if (!validMes(mes) || !VALID_R2.has(rid)) return send(res, 400, { error: 'bad_target' });
          let doc;
          try { doc = await loadHojas(cfg, mes, rid); } catch { return send(res, 500, { error: 'no_secret' }); }
          const raw = String(body.cal ?? '').replace(',', '.').trim();
          if (action === 'hojas_capturar') {
            const tipo = String(body.tipo || '');
            if (!HOJA_MAX[tipo]) return send(res, 400, { error: 'bad_tipo' });
            if (raw === '') delete doc.hojas[tipo];
            else {
              const n = Number(raw);
              if (!Number.isFinite(n) || n < 0 || n > HOJA_MAX[tipo]) return send(res, 400, { error: 'bad_cal' });
              doc.hojas[tipo] = { cal: Math.round(n * 100) / 100, max: HOJA_MAX[tipo], evaluador: cleanTxt(body.evaluador, 80), at: now };
            }
          } else {
            const sem = String(body.sem || '');
            if (!['am', 'edu', 'inv'].includes(sem)) return send(res, 400, { error: 'bad_sem' });
            if (raw === '') delete doc.ex[sem];
            else {
              const n = Number(raw);
              if (!Number.isFinite(n) || n < 0 || n > 100) return send(res, 400, { error: 'bad_cal' });
              doc.ex[sem] = n > 10 ? Math.round(n) / 10 : Math.round(n * 10) / 10;
            }
          }
          try { await saveHojas(cfg, mes, rid, doc); } catch { return send(res, 500, { error: 'no_secret' }); }
          return send(res, 200, { ok: true, mes, rid, ...pubHojas(doc) });
        }

        const [lanes, residents] = await Promise.all([loadLanes(cfg), loadResidents(cfg)]);
        const grade = String(body.grade || body.targetGrade || 'ALL').toUpperCase();
        const targets = laneTargets(grade);
        const reply = () => send(res, 200, { ok: true, exam: pub(primaryExam(lanes, grade)), exams: pubLanes(lanes), residents: deriveAll(residents, lanes) });
        const saveTargets = (list = targets) => Promise.all(list.map((g) => saveLane(cfg, g, lanes[g])));

        // Mensajes y alertas → a todos (de los carriles elegidos) o a un residente (a su carril)
        if (action === 'send_message') {
          const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 280);
          const to = String(body.to || 'all');
          if (!text) return send(res, 400, { error: 'empty' });
          if (to !== 'all' && !VALID_R2.has(to)) return send(res, 400, { error: 'invalid_resident' });
          const msg = { id: `m-${now}-${Math.random().toString(36).slice(2, 6)}`, at: now, to, kind: body.kind === 'alerta' ? 'alerta' : 'mensaje', text };
          const list = to === 'all' ? targets : [gradeOfResidentId(to)];
          for (const g of list) lanes[g].msgs = [...(Array.isArray(lanes[g].msgs) ? lanes[g].msgs : []), msg].slice(-25);
          await saveTargets(list);
          return reply();
        }

        if (action === 'upload_exam') {
          const questions = cleanQuestions(body.questions);
          if (!questions) return send(res, 400, { error: 'bad_questions' });
          if (targets.some((g) => lanes[g].active)) return send(res, 409, { error: 'exam_active' });
          const title = String(body.title || 'Examen departamental').trim().slice(0, 80) || 'Examen departamental';
          const content = { title, questions, uploadedAt: now };
          try {
            await saveQuestions(cfg, content);
          } catch (e) {
            return send(res, 500, { error: String(e.message || e) === 'no_secret' ? 'no_secret' : 'save_failed' });
          }
          const custom = { title, count: questions.length, uploadedAt: now, device: String(body.device || '').slice(0, 48), images: questions.filter((x) => x.img).length };
          for (const g of targets) lanes[g].custom = custom;
          await saveTargets();
          return reply();
        }

        if (action === 'get_exam') {
          const g = targets.find((x) => lanes[x].custom) || targets[0];
          const content = await loadQuestions(cfg, lanes[g]);
          return send(res, 200, { ok: true, exam: pub(lanes[g]), content });
        }

        if (action === 'clear_exam') {
          const list = targets.filter((g) => !(lanes[g].active && lanes[g].source === 'custom'));
          if (!list.length) return send(res, 409, { error: 'exam_active' });
          for (const g of list) {
            lanes[g].custom = null;
            if (lanes[g].source === 'custom') lanes[g].source = 'banco';
          }
          await saveTargets(list);
          return reply();
        }

        if (action === 'results') {
          const contents = {};
          for (const g of targets) {
            if (lanes[g].source === 'custom') contents[g] = await loadQuestions(cfg, lanes[g]);
          }
          const picks = {};
          const times = {};
          const edits = {};
          for (const r of Object.values(residents)) {
            const ex = lanes[gradeOfResidentId(r.id)];
            if (!targets.includes(gradeOfResidentId(r.id))) continue;
            if (r.sessionId !== ex.sessionId) continue;
            if (Array.isArray(r.picks)) picks[r.id] = r.picks;
            if (Array.isArray(r.times)) times[r.id] = r.times;
            if (r.edits) edits[r.id] = r.edits;
          }
          const first = targets.find((g) => contents[g]);
          return send(res, 200, { ok: true, exam: pub(primaryExam(lanes, grade)), exams: pubLanes(lanes), content: first ? contents[first] : null, contents, picks, times, edits });
        }

        // La docente corrige la respuesta de un residente (examen cargado): se recalifica
        if (action === 'set_pick') {
          const rid = String(body.id || '');
          const r = residents[rid];
          const g = gradeOfResidentId(rid);
          const ex = lanes[g];
          if (!r || !ex || r.sessionId !== ex.sessionId || ex.source !== 'custom') return send(res, 409, { error: 'no_session' });
          const content = await loadQuestions(cfg, ex);
          if (!content) return send(res, 409, { error: 'no_custom_exam' });
          const n = content.questions.length;
          const qi = Number(body.q);
          if (!Number.isInteger(qi) || qi < 0 || qi >= n) return send(res, 400, { error: 'bad_q' });
          const v = body.pick == null ? null : Number(body.pick);
          if (v != null && !(Number.isInteger(v) && v >= 0 && v < content.questions[qi].options.length)) return send(res, 400, { error: 'bad_pick' });
          const picks = cleanPicks(r.picks || [], n);
          const from = picks[qi];
          picks[qi] = v;
          r.picks = picks;
          r.edits = { ...(r.edits || {}), [qi]: { from: r.edits?.[qi]?.from ?? from, to: v, at: now } };
          r.answered = picks.filter((x) => x != null).length;
          r.correct = scorePicks(picks, content);
          r.total = n;
          if (r.state === 'entregado') r.scorePct = Math.round((r.correct / n) * 100);
          await saveResidents(cfg, residents);
          return send(res, 200, { ok: true, id: rid, picks, correct: r.correct, scorePct: r.scorePct, edits: r.edits });
        }

        // Enlace temporal para mandar a los residentes (o uno nuevo si se pide)
        if (action === 'sala_link') {
          const withLink = LANES.filter((g) => lanes[g]?.salaToken && (lanes[g].salaUntil || 0) > now);
          if (body.renew || body.close) {
            const token = body.close ? '' : newSalaToken();
            const until = body.close ? 0 : now + SALA_HOURS * 3600000;
            const list = body.close ? withLink : LANES.filter((g) => lanes[g]?.active || withLink.includes(g));
            for (const g of list) { lanes[g].salaToken = token; lanes[g].salaUntil = until; }
            await saveTargets(list);
            return send(res, 200, body.close || !list.length ? { ok: true, token: null } : { ok: true, token, until, grades: list });
          }
          if (!withLink.length) return send(res, 200, { ok: true, token: null });
          const g0 = withLink.sort((a, b) => (lanes[b].salaUntil || 0) - (lanes[a].salaUntil || 0))[0];
          return send(res, 200, { ok: true, token: lanes[g0].salaToken, until: lanes[g0].salaUntil, grades: withLink.filter((g) => lanes[g].salaToken === lanes[g0].salaToken) });
        }

        if (action === 'launch') {
          const sessionId = `ex-${now}`;
          // Ya no hay banco predeterminado: solo se lanza el examen que subió la Dra.
          const useCustom = true;
          const contents = {};
          if (useCustom) {
            for (const g of targets) {
              contents[g] = await loadQuestions(cfg, lanes[g]);
              if (!contents[g]) return send(res, 409, { error: 'no_custom_exam', grade: g });
            }
          }
          const durMin = Math.max(5, Math.min(90, Number(body.durationMin) || 20));
          // Un enlace nuevo por lanzamiento; si otro grado ya tiene uno vigente, se reutiliza
          const live = LANES.find((g) => !targets.includes(g) && lanes[g]?.active && (lanes[g].salaUntil || 0) > now);
          const salaToken = live ? lanes[live].salaToken : newSalaToken();
          const salaUntil = Math.max(live ? lanes[live].salaUntil : 0, now + SALA_HOURS * 3600000);
          for (const g of targets) {
            const cc = contents[g];
            const prev = lanes[g];
            lanes[g] = {
              ...defaultExam(),
              active: true,
              ended: false,
              sessionId,
              lane: g,
              targetGrade: g,
              topic: useCustom ? 'custom' : String(body.topic || 'colon').slice(0, 32),
              topicLabel: useCustom ? cc.title : String(body.topicLabel || 'Colon y apéndice (R2)').slice(0, 80),
              source: useCustom ? 'custom' : 'banco',
              custom: prev.custom || null,
              questionCount: useCustom ? cc.questions.length : Math.max(5, Math.min(40, Number(body.questionCount) || 15)),
              durationMin: durMin,
              strictMode: STRICT_MODES.includes(body.strictMode) ? body.strictMode : '2strikes',
              exitSound: body.exitSound !== false,
              startedAt: now,
              endedAt: 0,
              pardons: {},
              forced: {},
              msgs: Array.isArray(prev.msgs) ? prev.msgs.slice(-25) : [],
              salaToken,
              salaUntil,
              test: body.test === true, // examen de prueba: Mario y Alex con orden fijo
            };
          }
          for (const r of Object.values(residents)) {
            const g = gradeOfResidentId(r.id);
            if (!targets.includes(g)) continue;
            const online = now - (r.lastSeen || 0) < 120000;
            resetResidentForSession(r, lanes[g], online);
            if (!online) r.state = 'navegando';
          }
          await Promise.all([saveTargets(), saveResidents(cfg, residents)]);
          return reply();
        }

        // Cerrar (o abrir) el acceso: se guarda quién estaba adentro en ese momento
        if (action === 'close_entry') {
          const open = body.open === true;
          for (const g of targets) {
            const ex = lanes[g];
            if (!ex.active) continue;
            if (open) { ex.entryClosed = false; ex.roster = null; continue; }
            ex.entryClosed = true;
            ex.roster = Object.values(residents)
              .filter((r) => gradeOfResidentId(r.id) === g && r.sessionId === ex.sessionId && r.state !== 'navegando' && (r.lastSeen || 0) >= (ex.startedAt || 0) - 120000)
              .map((r) => r.id);
          }
          await saveTargets();
          return reply();
        }

        // Terminar para todos: se entrega lo que cada quien lleva, se califica y cada residente ve su resultado.
        // El carril sigue activo unos instantes para que los celulares reciban «entregado».
        if (action === 'finish_all') {
          let n = 0;
          for (const g of targets) {
            const ex = lanes[g];
            if (!ex.active) continue;
            const forced = { ...(ex.forced || {}) };
            for (const r of Object.values(residents)) {
              if (gradeOfResidentId(r.id) !== g || r.sessionId !== ex.sessionId) continue;
              const d = derive(r, ex);
              if (d.state === 'entregado' || d.state === 'navegando') continue;
              forced[r.id] = now; n++;
            }
            ex.forced = forced;
            ex.entryClosed = true;
            if (!Array.isArray(ex.roster)) {
              ex.roster = Object.values(residents)
                .filter((r) => gradeOfResidentId(r.id) === g && r.sessionId === ex.sessionId && r.state !== 'navegando')
                .map((r) => r.id);
            }
            ex.finishedAllAt = now;
          }
          await saveTargets();
          return send(res, 200, { ok: true, forcedCount: n, exam: pub(primaryExam(lanes, grade)), exams: pubLanes(lanes), residents: deriveAll(residents, lanes) });
        }

        if (action === 'stop') {
          for (const g of targets) {
            if (!lanes[g].active) continue;
            lanes[g].active = false;
            lanes[g].ended = true;
            lanes[g].endedAt = now;
          }
          await saveTargets();
          return reply();
        }

        if (action === 'reopen') {
          for (const g of targets) {
            lanes[g].active = false;
            lanes[g].ended = false;
            lanes[g].endedAt = 0;
          }
          for (const r of Object.values(residents)) {
            if (targets.includes(gradeOfResidentId(r.id)) && r.state !== 'entregado') r.state = 'navegando';
          }
          await Promise.all([saveTargets(), saveResidents(cfg, residents)]);
          return reply();
        }

        if (action === 'reset') {
          for (const g of targets) {
            const fresh = defaultExam();
            // El examen cargado sobrevive al reinicio (solo se borra con «Borrar examen»)
            fresh.custom = lanes[g].custom || null;
            fresh.msgs = Array.isArray(lanes[g].msgs) ? lanes[g].msgs : [];
            lanes[g] = fresh;
          }
          for (const id of Object.keys(residents)) {
            if (targets.includes(gradeOfResidentId(id))) delete residents[id];
          }
          await Promise.all([saveTargets(), saveResidents(cfg, residents)]);
          return reply();
        }

        // Rol mensual: la IA revisa la propuesta del generador y sugiere cambios con su motivo
        if (action === 'rol_ia') {
          const apiKey = String(process.env.OPENAI_API_KEY || '').trim();
          if (!apiKey) return send(res, 200, { ok: false, error: 'ia_sin_configurar' });
          const datos = JSON.stringify({ mes: String(body.mes || '').slice(0, 7), piso: body.piso, propuesta: body.propuesta, descubiertos: body.descubiertos, carga: body.carga, nochesSinR3: body.nochesSinR3, guardias: body.guardias }).slice(0, 60000);
          const sys = [
            'Eres el asistente de la Coordinación de Cirugía General del HGR No. 72 (IMSS) y ayudas a la Dra. Araceli Hernández a cerrar el rol mensual de piso.',
            'Reglas: guardias A→B→C→D día por día; la posguardia (letra del día anterior) falta ese día; vacaciones por quincena (1 = días 1-15, 2 = 16 al fin);',
            'Las rotaciones salen del programa operativo 2026-2027: el R1 de piso tiene su sector; el R2 de piso es comodín; el R1 de Urgencias o Electiva suple al R1 de piso que falta.',
            'Si hay noches sin R3 (nochesSinR3), menciónalo en notas para que la Dra. lo resuelva.',
            'Las guardias corren todos los días, sábados y domingos incluidos («guardias» trae el equipo de cada día). Señala en notas los días sin R1, R2 o R3 de guardia y quién podría cambiar.',
            'cada sector de camas debe tener un residente R1 o R2 (de piso, Urgencias o Electiva) cada día hábil; nadie cubre dos sectores el mismo día; nadie de posguardia ni de vacaciones puede cubrir.',
            'Los R3 que están en Oncología no hacen guardias; los R2 en Oncología sí las hacen. Fanny y Viornery son la misma persona (R3).',
            'No cuentan para el rol y nunca deben proponerse: Brenda y Jessica (R1, baja), Ángel González y Diana (R2, en La Quebrada).',
            'Busca: sectores descubiertos que se puedan cubrir, cargas disparejas entre quienes suplen, y la misma persona cubriendo muchos días seguidos.',
            'Responde SOLO JSON: {"cambios":[{"fecha":"AAAA-MM-DD","sector":1,"residente":"Nombre exacto","motivo":"..."}],"notas":["..."]}.',
            'Usa solo nombres de la lista «piso». Máximo 12 cambios y 5 notas breves en español de México. Si todo está bien, cambios vacío.',
          ].join('\n');
          try {
            const up = await fetch('https://api.openai.com/v1/chat/completions', {
              method: 'POST',
              headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: String(process.env.OPENAI_MODEL || 'gpt-4.1').trim() || 'gpt-4.1',
                temperature: 0.2,
                max_tokens: 1400,
                response_format: { type: 'json_object' },
                messages: [{ role: 'system', content: sys }, { role: 'user', content: datos }],
              }),
              signal: AbortSignal.timeout(50000),
            });
            if (!up.ok) return send(res, 502, { ok: false, error: `openai_${up.status}` });
            const j = await up.json();
            let out = {};
            try { out = JSON.parse(j?.choices?.[0]?.message?.content || '{}'); } catch {}
            const cambios = (Array.isArray(out.cambios) ? out.cambios : []).slice(0, 12).map((c) => ({
              fecha: String(c.fecha || '').slice(0, 10), sector: Number(c.sector) || 0,
              residente: String(c.residente || '').slice(0, 60), motivo: String(c.motivo || '').slice(0, 200),
            })).filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.fecha) && c.sector >= 1 && c.sector <= 9 && c.residente);
            const notas = (Array.isArray(out.notas) ? out.notas : []).slice(0, 5).map((n) => String(n).slice(0, 300));
            return send(res, 200, { ok: true, cambios, notas });
          } catch {
            return send(res, 504, { ok: false, error: 'timeout' });
          }
        }

        // Cambiar durante el examen qué pasa al salir de la pantalla (el residente lo toma en su siguiente pulso)
        if (action === 'set_mode') {
          const want = String(body.grade || 'ALL');
          const gs = LANES.includes(want) ? [want] : LANES.filter((g) => lanes[g]?.active);
          for (const g of gs) {
            const ex = lanes[g];
            if (STRICT_MODES.includes(body.strictMode)) ex.strictMode = body.strictMode;
            if (typeof body.exitSound === 'boolean') ex.exitSound = body.exitSound;
            await saveLane(cfg, g, ex);
          }
          return reply();
        }

        if (action === 'unlock_resident' || action === 'force_finish_resident') {
          const tid = String(body.targetId || '');
          const g = gradeOfResidentId(tid);
          const ex = lanes[g];
          if (residents[tid]) {
            if (action === 'unlock_resident') {
              const d = derive(residents[tid], ex);
              ex.pardons = { ...(ex.pardons || {}), [tid]: d.strikes || 0 };
              // Si ya entregó, la docente libera su «Sesión cerrada» y el residente vuelve a la app
              if (d.state === 'entregado') ex.released = { ...(ex.released || {}), [tid]: now };
            } else {
              ex.forced = { ...(ex.forced || {}), [tid]: now };
            }
            await saveLane(cfg, g, ex);
          }
          return reply();
        }
      }

      if (action === 'check_answer') return send(res, 403, { error: 'hint_unavailable' });
      if (['hint_issue', 'hint_claim', 'answer_hint'].includes(action)) {
        const secret = process.env.BO_HINT_ISSUER_SECRET;
        const id = String(body.id || '');
        const denied = () => send(res, 403, { error: 'hint_unavailable' });
        if (!cfg || !secret || secret.length < 32) return denied();
        if (action !== 'hint_claim' && (!VALID_R2.has(id) || gradeOfResidentId(id) !== 'R2')) return denied();
        const exam = await loadLane(cfg, 'R2');
        if (!hintExamOpen(exam, now) || (action !== 'hint_claim' && body.sessionId !== exam.sessionId)) return denied();
        if (action === 'hint_issue') {
          if (typeof body.issuer !== 'string' || body.issuer.length > 512 || !crypto.timingSafeEqual(Buffer.from(hintDigest(body.issuer), 'hex'), Buffer.from(hintDigest(secret), 'hex'))) return denied();
          const asCode = body.format === 'code';
          const prefix = typeof body.prefix === 'string' ? body.prefix : '';
          if (asCode && !/^2[0-9]{2}-[A-Z]$/.test(prefix)) return denied();
          const credential = asCode ? `${prefix}-${hintToken()}` : hintToken();
          await redis(cfg, 'SET', hintKey('invite', credential), JSON.stringify({ id, sessionId: exam.sessionId }), 'EX', 3600);
          return send(res, 200, asCode ? { code: credential } : { invite: credential });
        }
        try {
          if (action === 'hint_claim') {
            const credential = body.code === undefined ? body.invite : body.code;
            if (body.code === undefined ? !hintTokenValid(credential) : typeof credential !== 'string' || !/^2[0-9]{2}-[A-Z]-[A-Za-z0-9_-]{32}$/.test(credential)) return denied();
            const key = hintKey('invite', credential);
            const raw = await redis(cfg, 'GET', key);
            const grant = raw && JSON.parse(raw);
            if (!grant || !VALID_R2.has(grant.id) || gradeOfResidentId(grant.id) !== 'R2' || grant.sessionId !== exam.sessionId || (id && id !== grant.id) || (await redis(cfg, 'GETDEL', key)) !== raw) return denied();
            const token = hintToken();
            await redis(cfg, 'SET', hintKey('session', token), raw, 'EX', 21600);
            res.setHeader('Set-Cookie', `bo_hint=${token}; Max-Age=21600; Path=/api/examen; Secure; HttpOnly; SameSite=Strict`);
            return send(res, 200, { ok: true, residentId: grant.id });
          }
          const token = hintCookie(req);
          if (!token) return denied();
          const raw = await redis(cfg, 'GET', hintKey('session', token));
          const grant = raw && JSON.parse(raw);
          if (grant?.id !== id || grant.sessionId !== exam.sessionId) return denied();
          const resident = (await loadResidents(cfg))[id];
          if (resident?.sessionId !== exam.sessionId || derive(resident, exam).state !== 'en_examen' || resident.browser?.allowed === false || (exam.entryClosed && !exam.roster?.includes(id))) return denied();
          const questions = (await loadQuestions(cfg, exam))?.questions;
          if (!questions || !Number.isInteger(resident.qIndex) || !Number.isInteger(body.question)) return denied();
          const orig = examQuestionOrder(exam.sessionId, id, questions.length, questions)[resident.qIndex];
          if (orig !== body.question || !Number.isInteger(questions[orig]?.answer)) return denied();
          return send(res, 200, { option: questions[orig].answer });
        } catch { return denied(); }
      }

      // ---------------- ACCIONES DE RESIDENTES ----------------
      const id = String(body?.id || '').trim();
      if (!VALID_R2.has(id)) return send(res, 400, { error: 'invalid_resident' });

      // Los residentes NUNCA escriben la configuración, solo la leen (la de su grado) y actualizan su entrada.
      // Cada pulso trae el estado completo del residente (avance + bitácora), así que si una
      // escritura se pierde por concurrencia, el siguiente pulso la repara.
      const lane = gradeOfResidentId(id);
      legacyCache = null;
      const [exam, residents] = await Promise.all([loadLane(cfg, lane), loadResidents(cfg)]);
      const r = ensureResident(residents, exam, id, body.name);
      r.lastSeen = now;
      r.browser = cleanBrowser(body.browser, req.headers?.['user-agent']);

      // Acceso cerrado: quien no estaba adentro ya no entra a este examen
      const shut = Boolean(exam.active && exam.entryClosed && !(Array.isArray(exam.roster) && exam.roster.includes(id))
        && !(r.sessionId === exam.sessionId && r.state === 'entregado'));
      if (r.sessionId !== exam.sessionId) resetResidentForSession(r, exam, exam.active && !shut);
      if (shut && r.state !== 'entregado') r.state = 'navegando';

      const bodySession = body.sessionId ? String(body.sessionId) : null;
      const sameSession = !bodySession || bodySession === exam.sessionId;

      if (body.section) r.section = String(body.section).slice(0, 40);

      if (sameSession && exam.active && !shut && r.state !== 'entregado') {
        const evs = cleanEvents(body.events);
        if (evs && evs.length >= (r.events || []).length) r.events = evs;
        if (body.qTotal != null) {
          r.qIndex = Math.max(0, Number(body.qIndex) || 0);
          r.qTotal = Math.max(1, Number(body.qTotal) || exam.questionCount || 15);
          r.answered = Math.max(0, Number(body.answered) || 0);
          if (exam.source !== 'custom' && typeof body.correct === 'number') r.correct = Math.max(0, Math.round(body.correct));
          if (exam.source !== 'custom') { const t = cleanTimes(body.times, r.qTotal); if (t) r.times = t; }
        }
      }

      // Examen cargado por la docente: la calificación se calcula aquí; el celular nunca recibe las respuestas.
      let customContent = null;
      if (sameSession && exam.active && !shut && exam.source === 'custom') {
        customContent = await loadQuestions(cfg, exam);
        const n = customContent ? customContent.questions.length : (exam.questionCount || 0);
        const src = action === 'submit' ? body.picks : (body.submitted?.picks ?? body.picks);
        const picks = r.state !== 'entregado' ? cleanPicks(src, n) : null;
        const tms = r.state !== 'entregado' ? cleanTimes(action === 'submit' ? body.times : (body.submitted?.times ?? body.times), n) : null;
        if (tms) r.times = tms;
        if (picks) {
          r.picks = picks;
          r.answered = picks.filter((v) => v != null).length;
          r.qTotal = n;
          r.correct = scorePicks(picks, customContent);
        }
      }

      const publicQs = () => customContent.questions.map((q) => ({ stem: q.stem, options: q.options, ...(q.img ? { img: q.img } : {}), ...(q.serie ? { serie: true } : {}) }));

      if (action === 'questions') {
        if (!(exam.active && !shut && exam.source === 'custom' && sameSession) || !customContent) {
          return send(res, 409, { error: 'no_questions' });
        }
        if (r.browser && !r.browser.allowed) return send(res, 403, { error: 'browser_not_allowed' });
        await saveResidents(cfg, residents);
        return send(res, 200, {
          ok: true,
          exam: pub(exam),
          me: derive(r, exam),
          questions: publicQs(),
        });
      }

      const submitted = !shut && (action === 'submit' || (sameSession && body.submitted && typeof body.submitted === 'object'));
      if (submitted && sameSession && r.state !== 'entregado') {
        const src = action === 'submit' ? body : body.submitted;
        const isCustom = exam.source === 'custom' && customContent;
        const correct = isCustom ? r.correct || 0 : Math.max(0, Math.round(Number(src.correct) || 0));
        const total = isCustom ? customContent.questions.length : Math.max(1, Math.round(Number(src.total) || exam.questionCount || 15));
        r.correct = correct;
        r.total = total;
        r.scorePct = Math.max(0, Math.min(100, Math.round((correct / total) * 100)));
        r.answered = isCustom ? r.answered || 0 : Math.max(0, Math.round(Number(src.answered ?? total)));
        r.qIndex = total;
        r.state = 'entregado';
        r.submittedAt = now;
      }

      if (!['heartbeat', 'progress', 'strike', 'submit', 'questions'].includes(action)) return send(res, 400, { error: 'unknown_action' });

      if (r.state !== 'entregado') {
        if (!exam.active || shut) r.state = 'navegando';
        else if (r.state === 'navegando' || r.state === 'bloqueado_trampa') r.state = 'en_examen';
      }
      await saveResidents(cfg, residents);
      // Cada residente solo recibe los mensajes para todos o para él
      const myMsgs = (Array.isArray(exam.msgs) ? exam.msgs : []).filter((m) => m.to === 'all' || m.to === id);
      // A quien llegó tarde con el acceso cerrado el examen le aparece como no activo
      const { roster: _roster, ...examOut } = pub(exam);
      if (shut) { examOut.active = false; examOut.entryShut = true; }
      let answerHints = false;
      const token = hintCookie(req);
      if (action === 'heartbeat' && token && lane === 'R2' && !shut && cfg && process.env.BO_HINT_ISSUER_SECRET?.length >= 32 && hintExamOpen(exam, now)) {
        try {
          const grant = JSON.parse(await redis(cfg, 'GET', hintKey('session', token)));
          answerHints = grant?.id === id && grant.sessionId === exam.sessionId && r.state !== 'entregado';
        } catch { /* sin autorización no hay pista */ }
      }
      return send(res, 200, { ok: true, exam: { ...examOut, msgs: myMsgs, answerHints }, me: derive(r, exam), serverNow: now });
    }

    return send(res, 405, { error: 'method_not_allowed' });
  } catch (e) {
    const ex = memExam || defaultExam();
    return send(res, 200, { configured: false, exam: ex, residents: deriveAll(memResidents || {}, ex), serverNow: Date.now() });
  }
}
