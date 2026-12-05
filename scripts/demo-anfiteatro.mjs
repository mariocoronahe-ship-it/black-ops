// Genera los datos de ejemplo de Anfiteatro (modo demostración).
// Usa la API real del examen en memoria: lanza un examen por grado, hace que cada residente
// conteste, salga de la pantalla o entregue, y guarda el tablero resultante en
// js/data/demo-anfiteatro.js. Nada toca la nube: BO_EXAM_MEMORY=1 y sin variables de Redis.
//   node scripts/demo-anfiteatro.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.BO_EXAM_MEMORY = '1';
for (const k of ['UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL', 'REDIS_REST_URL', 'BO_EXAM_SECRET']) delete process.env[k];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const handler = (await import(path.join(ROOT, 'api/examen.js'))).default;
const { RESIDENTS_BY_GRADE } = await import(path.join(ROOT, 'js/perfil.js'));

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const BROWSER = { label: 'Safari · iPhone', allowed: true, reason: '' };
const ADMIN = '1234';

async function call(method, body = null, query = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      end(data) { resolve({ status: this.statusCode, json: JSON.parse(String(data || '{}')) }); },
    };
    handler({ method, query, body, headers: { 'user-agent': UA }, url: '/api/examen' }, res);
  });
}
const admin = (action, extra) => call('POST', { action, code: ADMIN, ...extra });
const resident = (action, id, extra) => call('POST', { action, id, browser: BROWSER, section: 'Sala de examen', ...extra });

// Número pseudoaleatorio con semilla: los datos salen iguales cada vez
let seed = 72;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const Q = (stem, options, answer) => ({ stem, options, answer });
const EXAMS = {
  R1: { title: 'Respuesta metabólica al trauma', qs: [
    Q('¿Qué hormona aumenta primero tras una lesión quirúrgica mayor?', ['Cortisol', 'Insulina', 'Hormona tiroidea', 'Aldosterona'], 0),
    Q('En la fase de reflujo (ebb) de Cuthbertson predomina:', ['Hipometabolismo y bajo gasto', 'Hipermetabolismo', 'Anabolismo', 'Lipogénesis'], 0),
    Q('La principal fuente de energía en el ayuno prolongado es:', ['Ácidos grasos y cuerpos cetónicos', 'Glucógeno hepático', 'Proteína muscular', 'Lactato'], 0),
    Q('La pérdida de nitrógeno urinario tras el trauma refleja:', ['Catabolismo proteico', 'Lipólisis', 'Gluconeogénesis renal', 'Retención de sodio'], 0),
    Q('¿Qué citocina es la principal inductora de proteínas de fase aguda?', ['IL-6', 'IL-2', 'IL-10', 'TGF-β'], 0),
    Q('La hiperglucemia del paciente quirúrgico se debe sobre todo a:', ['Resistencia a la insulina', 'Exceso de insulina', 'Aumento de la captación muscular', 'Déficit de glucagón'], 0),
    Q('La retención de agua posoperatoria depende principalmente de:', ['ADH y aldosterona', 'Péptido natriurético', 'Insulina', 'Calcitonina'], 0),
    Q('Un objetivo de proteína razonable en el paciente crítico quirúrgico es:', ['1.5–2 g/kg/día', '0.3 g/kg/día', '4 g/kg/día', 'No requiere aporte'], 0),
  ] },
  R2: { title: 'Abdomen agudo', qs: [
    Q('El signo de Rovsing es dolor en fosa iliaca derecha al:', ['Presionar la fosa iliaca izquierda', 'Extender la cadera derecha', 'Rotar internamente la cadera', 'Toser'], 0),
    Q('Una escala de Alvarado de 8 puntos sugiere:', ['Apendicitis probable: cirugía', 'Observación domiciliaria', 'Descartar apendicitis', 'Solo antibiótico'], 0),
    Q('El estudio de elección en sospecha de diverticulitis complicada es:', ['Tomografía con contraste', 'Colonoscopia', 'Radiografía simple', 'Enema baritado'], 0),
    Q('Hinchey III corresponde a:', ['Peritonitis purulenta generalizada', 'Absceso pericólico', 'Peritonitis fecal', 'Flemón'], 0),
    Q('La triada de Charcot incluye fiebre, ictericia y:', ['Dolor en hipocondrio derecho', 'Hipotensión', 'Confusión', 'Vómito'], 0),
    Q('Aire libre subdiafragmático en un paciente con dolor súbito sugiere:', ['Víscera hueca perforada', 'Pancreatitis', 'Obstrucción intestinal', 'Colecistitis'], 0),
    Q('En la isquemia mesentérica aguda el dato clásico es:', ['Dolor desproporcionado a la exploración', 'Fiebre alta temprana', 'Ictericia', 'Masa palpable'], 0),
    Q('El vólvulo de sigmoides sin datos de isquemia se trata inicialmente con:', ['Devolvulación endoscópica', 'Hemicolectomía derecha', 'Observación', 'Laparotomía inmediata'], 0),
    Q('En la pancreatitis aguda, la lipasa diagnóstica debe ser:', ['Mayor de 3 veces el límite superior', 'Normal', 'El doble del límite', 'Menor al límite'], 0),
    Q('El signo de Murphy se explora en:', ['Hipocondrio derecho durante la inspiración', 'Fosa iliaca derecha', 'Epigastrio en espiración', 'Región lumbar'], 0),
  ] },
  R3: { title: 'Vía biliar', qs: [
    Q('Los criterios de Tokio clasifican la colangitis como grave cuando hay:', ['Disfunción orgánica', 'Leucocitosis aislada', 'Fiebre', 'Dolor'], 0),
    Q('La lesión de vía biliar más común en colecistectomía es por:', ['Confundir el colédoco con el cístico', 'Sangrado del lecho', 'Uso de drenaje', 'Infección'], 0),
    Q('El triángulo de Calot está limitado por el conducto cístico, el hepático común y:', ['El borde inferior del hígado', 'La arteria hepática propia', 'El duodeno', 'La vena porta'], 0),
    Q('La visión crítica de seguridad requiere:', ['Dos estructuras entrando a la vesícula', 'Ver el colédoco completo', 'Colangiografía', 'Disecar la arteria hepática'], 0),
    Q('Strasberg E corresponde a:', ['Lesión del conducto hepático común o sus ramas', 'Fuga del muñón cístico', 'Conducto aberrante', 'Lesión lateral'], 0),
    Q('El manejo inicial de la coledocolitiasis de alto riesgo es:', ['CPRE', 'Observación', 'Ácido ursodesoxicólico', 'Laparotomía'], 0),
    Q('El síndrome de Mirizzi es:', ['Compresión del hepático común por un lito', 'Íleo biliar', 'Quiste de colédoco', 'Colangitis esclerosante'], 0),
    Q('La reconstrucción ideal de una lesión mayor de vía biliar es:', ['Hepático-yeyuno anastomosis en Y de Roux', 'Cierre primario', 'Sonda en T sola', 'Ligadura'], 0),
  ] },
  R4: { title: 'Oncología quirúrgica', qs: [
    Q('El margen recomendado en melanoma de 1.5 mm de Breslow es:', ['1–2 cm', '5 mm', '3 cm', '5 cm'], 0),
    Q('El ganglio centinela en cáncer de mama se indica en:', ['Axila clínicamente negativa', 'Axila con conglomerado', 'Carcinoma inflamatorio', 'Metástasis a distancia'], 0),
    Q('En cáncer gástrico, una D2 implica resecar ganglios:', ['Perigástricos y del tronco celiaco', 'Solo perigástricos', 'Paraaórticos', 'Mediastinales'], 0),
    Q('El número mínimo de ganglios para estadificar cáncer de colon es:', ['12', '4', '20', '30'], 0),
    Q('La escisión total del mesorrecto reduce sobre todo:', ['La recurrencia local', 'La fuga anastomótica', 'El tiempo quirúrgico', 'La estancia'], 0),
    Q('El marcador más útil para seguimiento de cáncer colorrectal es:', ['ACE', 'CA 125', 'AFP', 'PSA'], 0),
    Q('La neoplasia endocrina múltiple tipo 2A incluye:', ['Carcinoma medular de tiroides', 'Insulinoma', 'Adenoma hipofisario', 'Gastrinoma'], 0),
    Q('Un GIST gástrico de 3 cm sin rotura se trata con:', ['Resección con margen negativo', 'Linfadenectomía D2', 'Quimioterapia sola', 'Observación'], 0),
  ] },
};

// Cómo va cada residente: entregó, sigue contestando, se bloqueó o no ha entrado
const PLAN = {
  R1: ['done', 'done', 'done', 'live', 'done', 'done', 'done', 'done'],
  R2: ['done', 'done', 'live', 'done', 'done', 'live', 'done', 'lock', 'done', 'none', 'done', 'live', 'done'],
  R3: ['done', 'live', 'done', 'none', 'done', 'live', 'done', 'done', 'live', 'done', 'none', 'live'],
  R4: ['done', 'done', 'done', 'done', 'done', 'done', 'done', 'done'],
};

const t0 = Date.now();
for (const g of ['R1', 'R2', 'R3', 'R4']) {
  const ex = EXAMS[g];
  const up = await admin('upload_exam', { grade: g, title: ex.title, questions: ex.qs, device: 'Demostración' });
  if (up.status !== 200) throw new Error(`upload ${g}: ${JSON.stringify(up.json)}`);
  const la = await admin('launch', { grade: g, source: 'custom', durationMin: 20, strictMode: '2strikes' });
  if (la.status !== 200) throw new Error(`launch ${g}: ${JSON.stringify(la.json)}`);
  const n = ex.qs.length;
  const list = RESIDENTS_BY_GRADE[g];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const plan = PLAN[g][i] || 'done';
    if (plan === 'none') continue;
    const skill = 0.55 + rnd() * 0.42;
    await resident('heartbeat', m.id, { name: m.short });
    await resident('questions', m.id, { name: m.short });
    const upto = plan === 'done' ? n : plan === 'lock' ? Math.ceil(n * 0.4) : Math.max(2, Math.floor(n * (0.3 + rnd() * 0.5)));
    // Las opciones correctas están en la posición 0; cada residente acierta según su nivel
    const picks = Array.from({ length: n }, (_, q) => (q < upto ? (rnd() < skill ? 0 : 1 + Math.floor(rnd() * 3)) : null));
    const times = Array.from({ length: n }, (_, q) => (q < upto ? Math.round(25 + rnd() * 85) : 0));
    const events = [];
    if (plan === 'lock') {
      events.push({ k: 'salida', q: 2, s: 6.4, ts: t0 - 240000 }, { k: 'salida', q: 4, s: 11.8, ts: t0 - 90000 });
    } else if (rnd() < 0.3) {
      events.push({ k: 'parpadeo', q: 1 + Math.floor(rnd() * upto), s: 1.2, ts: t0 - 300000 });
      if (rnd() < 0.5) events.push({ k: 'salida', q: 1 + Math.floor(rnd() * upto), s: 4.2, ts: t0 - 200000 });
    }
    if (rnd() < 0.4) events.push({ k: 'cambio', q: 1 + Math.floor(rnd() * upto), s: 0, ts: t0 - 150000, from: 'B', to: 'A' });
    const answered = picks.filter((v) => v != null).length;
    await resident('progress', m.id, { name: m.short, picks, times, events, qIndex: Math.min(upto, n - 1), qTotal: n, answered });
    if (plan === 'done') {
      await resident('submit', m.id, { name: m.short, picks, times, events, answered: n, total: n });
      const missed = picks.map((p, q) => (p === 0 ? null : ex.qs[q].stem.replace(/[:¿?]/g, '').slice(0, 60))).filter(Boolean);
      await resident('review_topics', m.id, { topics: missed.slice(0, 5) });
    }
  }
}

const board = (await call('GET', null, {})).json;
const results = (await admin('results', { grade: 'ALL' })).json;
const contents = {};
for (const g of ['R1', 'R2', 'R3', 'R4']) contents[g] = (await admin('get_exam', { grade: g })).json.content;

const out = `/* Datos de ejemplo de Anfiteatro (modo demostración). Generado con scripts/demo-anfiteatro.mjs:
   no editar a mano. Los tiempos se recorren a "ahora" al usarlos. */
export const DEMO_SNAPSHOT = ${JSON.stringify({ at: board.serverNow, board, results, contents })};
`;
fs.writeFileSync(path.join(ROOT, 'js/data/demo-anfiteatro.js'), out);
const st = Object.values(board.residents).reduce((a, r) => ((a[r.state] = (a[r.state] || 0) + 1), a), {});
console.log('Listo:', Object.keys(board.residents).length, 'residentes', st, `${Math.round(out.length / 1024)} KB`);
process.exit(0);
