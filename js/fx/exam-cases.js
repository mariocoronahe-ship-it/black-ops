/* Anfiteatro · Casos clínicos seriados.
   Una pregunta con «serie: true» continúa el caso clínico de la anterior («¿Cuál es el tratamiento
   inicial?» no se entiende sola). Estas preguntas viajan juntas y en orden cuando el examen se
   revuelve, y el residente ve el caso arriba de cada una. */

// El caso clínico arranca con un paciente: edad, sexo o «acude», «ingresa», «es llevado»…
const AGE_RE = /\b\d{1,3}\s*(?:años|meses|d[ií]as\s+de\s+(?:vida|nacid)|semanas\s+de\s+(?:vida|gestaci))/i;
// La pregunta habla del paciente del caso («este paciente», «al paciente anterior», «si usted decide…»)
const REF_RE = /(?:\b(?:est[ea]s?|dich[oa]|mism[oa])\s+(?:paciente|patolog[ií]a|lesi[oó]n|caso|procedimiento|enfermedad|cuadro|hallazgo|imagen|tumor|hernia|herida|quemadura|estudio|resultado)|\b(?:el|la|al|del|su|a\s+la)\s+paciente\b(?!\s+de\s+\d)|\b(?:paciente|caso|pregunta)\s+anterior|\banteriormente\b|\busted\b|\ble\s+(?:report|indic|realiz|solicit|encuentr|tom|diagnostic)|\bse\s+le\s|\breportad[oa]s?\b|\bmencionad[oa]s?\b|\ben\s+este\s+caso\b|\bpostquir[uú]rgic|\bpostquemadura)/i;
const CONT_RE = /\b(?:paciente|caso)\s+anterior|\b(?:est[ea]|dich[oa]|el|la|al|del)\s+paciente\b(?!\s+de\s+\d)/i;
const PERSON_RE = /\b(?:femenin[oa]|masculin[oa]|paciente|mujer|hombre|var[oó]n|lactante|ni[ñn][oa]|reci[eé]n\s+nacid[oa]|escolar|adolescente|embarazada|primigesta|gesta)\b/i;
const OPEN_RE = /^\s*(?:se\s+trata\s+de|acude|ingresa|llega|se\s+presenta|es\s+llevad[oa]|es\s+tra[ií]d[oa]|solicitan|soilcitan|se\s+recibe|recibe\s+usted|paciente|femenin[oa]|masculin[oa]|mujer|hombre|caso\s+cl[ií]nico)\b/i;

export function isCaseLead(stem) {
  const s = String(stem || '');
  if (/^\s*caso\s+cl[ií]nico/i.test(s)) return true;
  // «Al paciente anterior se le indica…» continúa un caso, no abre otro
  if (CONT_RE.test(s.slice(0, 160)) && !AGE_RE.test(s)) return false;
  if (AGE_RE.test(s) && PERSON_RE.test(s)) return true;
  if (OPEN_RE.test(s) && s.length > 110) return true;
  return s.length > 320;
}

/** Marca como seriadas las preguntas de cada caso clínico: desde el caso hasta la última pregunta que
 *  todavía habla de ese paciente (las de en medio también, para que no se pierda el hilo). */
export function markSeries(questions) {
  questions.forEach((q) => { delete q.serie; });
  const leads = questions.map((q, i) => (isCaseLead(q.stem) ? i : -1)).filter((i) => i >= 0);
  leads.forEach((L, k) => {
    const next = leads[k + 1] ?? questions.length;
    let last = L;
    for (let i = L + 1; i < next; i++) if (REF_RE.test(questions[i].stem)) last = i;
    for (let i = L + 1; i <= last; i++) questions[i].serie = true;
  });
  return questions;
}

/** El caso sin la pregunta del final: «Femenino de 44 años… elevada.» (sin «¿Cuál es el paso a seguir?») */
export function caseTextOf(stem) {
  const s = String(stem || '').trim();
  const q = s.lastIndexOf('¿');
  if (q > 60) return s.slice(0, q).trim();
  if (/\?\s*$/.test(s)) {
    const cut = Math.max(s.lastIndexOf('. ', s.length - 2), s.lastIndexOf('.\n', s.length - 2));
    if (cut > 60) return s.slice(0, cut + 1).trim();
  }
  return s;
}

/** Bloques de preguntas que van juntas: [[0], [1, 2, 3], [4]…] (índices originales) */
export function caseChains(list) {
  const chains = [];
  (list || []).forEach((q, i) => {
    if (q?.serie && chains.length) chains[chains.length - 1].push(i);
    else chains.push([i]);
  });
  return chains;
}

/** Para una pregunta seriada: el texto y la imagen del caso (de la primera pregunta de su bloque). */
export function caseOf(list, i) {
  if (!list?.[i]?.serie) return null;
  let k = i;
  while (k > 0 && list[k]?.serie) k -= 1;
  const lead = list[k];
  if (!lead) return null;
  return { from: k, text: caseTextOf(lead.stem), img: lead.img || '' };
}


function rng(seed) {
  let h = 2166136261;
  const s = String(seed || 'anfiteatro');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

function seededShuffle(arr, seed) {
  const out = [...arr];
  const rand = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function examQuestionOrder(sessionId, residentId, n, list = null) {
  const chains = list && list.length === n ? caseChains(list) : Array.from({ length: n }, (_, i) => [i]);
  return seededShuffle(chains, `${sessionId}:${residentId}:questions`).flat();
}
