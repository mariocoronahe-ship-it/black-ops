/* ==========================================================================
   Anfiteatro · Lector del examen de la Dra. Hernández (Word .docx, PDF o texto)
   Convierte el documento en preguntas { stem, options[], answer } y detecta
   la respuesta correcta por:
     · inciso en negritas (o subrayado / resaltado)
     · línea «Respuesta: C» (o «Resp:», «R:», «Correcta:»)
     · hoja de respuestas al final («1. C», «1-C», «1) c»)
   Todo pasa en el navegador de la docente; nada se manda hasta que ella guarda.
   ========================================================================== */

// Varias copias del lector de Word: si la red del hospital bloquea una, prueba la siguiente
const MAMMOTH_URLS = [
  'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js',
  'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js',
  'https://unpkg.com/mammoth@1.8.0/mammoth.browser.min.js',
];

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    const t = setTimeout(() => { s.remove(); reject(new Error('timeout')); }, 15000);
    s.onload = () => { clearTimeout(t); window.mammoth ? resolve(window.mammoth) : reject(new Error('vacío')); };
    s.onerror = () => { clearTimeout(t); s.remove(); reject(new Error('bloqueado')); };
    document.head.appendChild(s);
  });
}

let mammothPromise = null;
function loadMammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  if (!mammothPromise) {
    mammothPromise = (async () => {
      for (const url of MAMMOTH_URLS) {
        try { return await loadScript(url); } catch { /* siguiente copia */ }
      }
      mammothPromise = null;
      throw new Error('No se pudo abrir el lector de Word. Revise el internet o pegue el texto del examen en el recuadro.');
    })();
  }
  return mammothPromise;
}

import { docxBlocks } from './docx-read.js?v=20261211hold';
import { markSeries } from './exam-cases.js?v=20261211hold';

const OPT_RE = /^\(?([A-Ha-h])\s*[).:\-–]\s*(.*)$/s;
const ANS_RE = /^(?:respuesta(?:\s+correcta)?|resp\.?|r|correcta|clave)\s*[:=.\-–]\s*\(?([A-Ha-h])\)?\s*\.?$/i;
const NUM_RE = /^(?:(?:pregunta|reactivo|caso)\s*(?:n[oº°]\.?\s*)?)?(\d{1,3})\s*(?:[.)\-–:]\s*)+(?!\d)(?!\s*\d+(?:[.,]\d+)?\s*%)(.*)$/is;
// Pregunta escrita sin número: lleva «?» o empieza como pregunta
const QLIKE_RE = /\?|^[¿¡]?\s*(?:cu[aá]l(?:es)?|qu[eé]|c[oó]mo|cu[aá]nt[oa]s?|d[oó]nde|qui[eé]n|por\s*qu[eé]|(?:a|en|con|para|de)\s+qu[eé]|le\s+indicar[ií]a|esta|este|relaciona|si\s+se\s+presenta|mencione|se[ñn]ale|indique)(?![a-záéíóúñü])|,\s*(?:qu[eé]|cu[aá]l(?:es)?|cu[aá]nt[oa]s?)\s+\S+\s+\S+/i;
const qlike = (t) => QLIKE_RE.test(t) || t.length > 150;
const KEY_LINE_RE = /^(\d{1,3})\s*[.)\-–:]?\s*\(?([A-Ha-h])\)?\s*\.?$/;
// Clave global en un párrafo suelto: «la respuesta correcta es siempre el inciso A»,
// «todas las respuestas correctas son B», «la respuesta será la letra C»…
const GLOBAL_KEY_RE = /respuestas?\s+(?:correctas?\s+)?(?:es|son|ser[áa]n?|corresponde[n]?\s+a)\s+(?:siempre\s+)?(?:(?:el|la|al)\s+)?(inciso|opci[oó]n|letra|literal)?\s*\(?([A-Ha-h])\)?(?=[\s.,;:)»"”]|$)/i;
// Inciso marcado a mano: «A) texto *», «* B) texto», «C) texto ✓»
const MARK_RE = /^\s*(?:\*+|[✓✔✅☑])\s*|\s*(?:\*+|[✓✔✅☑])\s*$/;
const ANS_INLINE_RE = /^(?:respuesta(?:\s+correcta)?|resp\.?(?:\s+correcta)?|correcta|clave)\s*[:=.\-–]?\s*(?:(?:el|la)\s+)?(?:inciso|opci[oó]n|letra)?\s*\(?([A-Ha-h])\)?(?:[).:\-–]|\s|$)/i;
const KEY_HEADER_RE = /^(hoja\s+de\s+)?(respuestas|clave(\s+de\s+respuestas)?|soluciones)\s*:?$/i;

/**
 * Bloques de texto: { text, strong (0-1), depth, listIndex }
 */
function blocksFromHtml(html) {
  const doc = new DOMParser().parseFromString(`<div id="r">${html}</div>`, 'text/html');
  const root = doc.getElementById('r');
  const blocks = [];
  const emphasisRatio = (el) => {
    const total = (el.textContent || '').replace(/\s+/g, '').length || 1;
    let em = 0;
    el.querySelectorAll('strong, b, u, mark').forEach((n) => {
      // evitar contar dos veces anidados
      if (n.parentElement && n.parentElement.closest('strong, b, u, mark') && el.contains(n.parentElement.closest('strong, b, u, mark'))) return;
      em += (n.textContent || '').replace(/\s+/g, '').length;
    });
    return Math.min(1, em / total);
  };
  let listSeq = 0;
  const walk = (node, depth) => {
    for (const el of node.children) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'ol' || tag === 'ul') {
        let i = 0;
        const listId = ++listSeq;
        const listSize = [...el.children].filter((x) => x.tagName.toLowerCase() === 'li').length;
        for (const li of el.children) {
          if (li.tagName.toLowerCase() !== 'li') continue;
          // texto propio del <li> sin las sublistas
          const clone = li.cloneNode(true);
          clone.querySelectorAll('ol, ul').forEach((x) => x.remove());
          const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
          const img = clone.querySelector('img[src^="data:image"]')?.getAttribute('src') || '';
          if (text || img) blocks.push({ text, img, strong: emphasisRatio(clone), depth: depth + 1, listIndex: i, ordered: tag === 'ol', listId, listSize });
          i += 1;
          walk(li, depth + 1);
        }
      } else if (tag === 'table') {
        el.querySelectorAll('tr').forEach((tr) => {
          const text = [...tr.children].map((td) => (td.textContent || '').trim()).join(' ').replace(/\s+/g, ' ').trim();
          if (text) blocks.push({ text, strong: emphasisRatio(tr), depth });
        });
      } else if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div'].includes(tag)) {
        // un <p> puede traer saltos de línea (<br>) con varios incisos
        const parts = el.innerHTML.split(/<br\s*\/?>/i);
        for (const part of parts) {
          const frag = doc.createElement('div');
          frag.innerHTML = part;
          const text = (frag.textContent || '').replace(/\s+/g, ' ').trim();
          // Imágenes del Word (radiografías, fotos clínicas): mammoth las entrega en línea
          const img = frag.querySelector('img[src^="data:image"]')?.getAttribute('src') || '';
          if (text || img) blocks.push({ text, img, strong: emphasisRatio(frag), depth });
        }
      }
    }
  };
  walk(root, 0);
  return blocks;
}

function blocksFromText(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => {
      let t = line.trim();
      if (!t) return null;
      // Markdown: **negritas** o __negritas__ marcan la respuesta
      const plain = t.replace(/\*\*|__/g, '');
      const boldChars = (t.match(/\*\*(.+?)\*\*|__(.+?)__/g) || []).join('').replace(/\*\*|__|\s/g, '').length;
      const ratio = boldChars / (plain.replace(/\s/g, '').length || 1);
      t = plain.replace(/^[-*]\s+/, '').trim();
      return { text: t, strong: ratio, depth: 0 };
    })
    .filter(Boolean);
}

/**
 * Incisos escritos en la misma línea: «A) uno B) dos C) tres» o «1. Enunciado a) uno b) dos».
 * Solo corta si encuentra A y B (mismo tipo de letra y signo) en orden.
 */
function splitInline(text) {
  const t = String(text || '');
  for (const up of [true, false]) {
    const L = (i) => (up ? 'ABCDEFGH' : 'abcdefgh')[i];
    for (const sep of ['\\)', '\\.', ':', '-']) {
      const cuts = [];
      let from = 0;
      for (let i = 0; i < 8; i++) {
        const re = new RegExp(`(^|\\s)\\(?${L(i)}\\s*${sep}\\s`, 'g');
        re.lastIndex = from;
        const m = re.exec(t);
        if (!m) break;
        const at = m.index + m[1].length;
        cuts.push(at);
        from = at + 2;
      }
      if (cuts.length >= 2) {
        const parts = [];
        const stem = t.slice(0, cuts[0]).trim();
        if (stem) parts.push(stem);
        cuts.forEach((c, k) => parts.push(t.slice(c, cuts[k + 1] ?? t.length).trim()));
        return parts;
      }
    }
  }
  return [t];
}

function expandInline(blocks) {
  const out = [];
  for (const b of blocks) {
    const parts = b.text ? splitInline(b.text) : [b.text];
    if (parts.length < 2) { out.push(b); continue; }
    parts.forEach((txt, k) => out.push({ ...b, text: txt, img: k ? '' : b.img, inlineSplit: k > 0 }));
  }
  return out;
}

/**
 * Convierte bloques en preguntas.
 * @returns {{ questions: Array<{stem:string, options:string[], answer:number, answerFrom:string}>, warnings: string[] }}
 */
function parseBlocks(rawBlocks) {
  const blocks = expandInline(rawBlocks);
  const questions = [];
  const warnings = [];
  const answerKey = new Map();
  let cur = null;
  let inKey = false;
  let globalKey = -1;

  let pendingImg = '';
  const startQuestion = (stem, numbered = false) => {
    // Caso clínico escrito antes de la pregunta numerada («Al paciente anterior…» → «11. Según…»): va junto
    const prev = questions[questions.length - 2];
    if (numbered && cur && cur.options.length === 0 && prev && prev.options.length >= 2 && !/relaciona/i.test(cur.stem)) {
      cur.stem = `${cur.stem}\n\n${stem.trim()}`;
      cur.lastPara = stem.trim();
      return;
    }
    // Si la anterior se va a descartar (no tiene incisos), su imagen es de esta pregunta
    if (cur && questions.length >= 2 && cur.options.length < 2 && cur.imgData && !pendingImg) { pendingImg = cur.imgData; cur.imgData = ''; }
    cur = { stem: stem.trim(), lastPara: stem.trim(), options: [], strong: [], marked: [], answer: -1, answerFrom: '', imgData: pendingImg };
    pendingImg = '';
    questions.push(cur);
  };

  // ¿Las preguntas vienen como lista numerada de Word (sin número escrito)?
  const listQuestions = blocks.some((b) => b.depth === 1 && b.ordered) && blocks.some((b) => b.depth === 2);

  for (const b of blocks) {
    const t = b.text;
    // Imagen: va con el enunciado que se está leyendo; si ya hubo incisos, es de la siguiente pregunta
    if (b.img) {
      if (cur && cur.options.length < 2 && !cur.imgData) cur.imgData = b.img;
      else pendingImg = b.img;
      if (!t) continue;
    }
    if (KEY_HEADER_RE.test(t)) { inKey = true; continue; }

    const km = t.match(KEY_LINE_RE);
    if (km && (inKey || (cur && cur.options.length >= 2 && !OPT_RE.test(t)))) {
      // «12. C» sola en la línea = hoja de respuestas
      if (inKey || Number(km[1]) <= questions.length + 1) {
        answerKey.set(Number(km[1]), km[2].toUpperCase().charCodeAt(0) - 65);
        inKey = true;
        continue;
      }
    }
    if (inKey) {
      // Hoja de respuestas en una sola línea: «1-C, 2-A, 3-D»
      const many = [...t.matchAll(/(\d{1,3})\s*[.)\-–:]?\s*\(?([A-Ha-h])\)?(?=[\s,;]|$)/g)];
      if (many.length >= 2) {
        many.forEach((m) => answerKey.set(Number(m[1]), m[2].toUpperCase().charCodeAt(0) - 65));
        continue;
      }
    }
    const keyBody = t.replace(/^(?:hoja\s+de\s+)?(?:respuestas(?:\s+correctas)?|clave(?:\s+de\s+respuestas)?|soluciones)\s*:?\s*/i, '');
    const many = [...keyBody.matchAll(/(\d{1,3})\s*[.)\-–:=]?\s*\(?([A-Ha-h])\)?(?=[\s,;.]|$)/g)];
    if (many.length >= 3 && many.map((m) => m[0].replace(/\s/g, '')).join('').length > keyBody.replace(/[\s,;.]/g, '').length * 0.7) {
      many.forEach((m) => answerKey.set(Number(m[1]), m[2].toUpperCase().charCodeAt(0) - 65));
      inKey = true;
      continue;
    }

    // «La respuesta correcta es siempre el inciso A»: aplica a todas las que no traigan su propia clave
    const gm = t.match(GLOBAL_KEY_RE);
    const looksGlobal = gm && (gm[1] || /[A-H]/.test(gm[2])) && !OPT_RE.test(t);
    if (looksGlobal && (!cur || cur.options.length < 2 || /siempre|todas|cada\s+pregunta|en\s+todos/i.test(t))) {
      globalKey = gm[2].toUpperCase().charCodeAt(0) - 65;
      // el resto del párrafo (título/introducción) no es una pregunta
      continue;
    }

    const am = t.match(ANS_RE) || (cur && cur.options.length >= 2 ? t.match(ANS_INLINE_RE) : null)
      || (looksGlobal && cur && cur.options.length >= 2 ? [t, gm[2]] : null);
    if (am && cur) {
      cur.answer = am[1].toUpperCase().charCodeAt(0) - 65;
      cur.answerFrom = 'línea «Respuesta»';
      continue;
    }

    // Incisos: «A) texto», o elementos de una sublista de Word
    const om = t.replace(/^\s*(?:\*+|[✓✔✅☑])\s*/, '').match(OPT_RE);
    // Incisos con viñetas o letras automáticas de Word (sin «A)» escrito): una lista de 2+ renglones
    // justo después del enunciado son sus incisos
    const listAsOptions = !listQuestions && b.listId && cur && !b.inlineSplit && (
      cur.optList === b.listId || (cur.options.length === 0 && b.listSize >= 2 && cur.optList == null));
    const isListOption = (listQuestions && b.depth >= 2) || listAsOptions;
    if (cur && (om || isListOption)) {
      const txt = om ? om[2].trim() : t;
      const letterIdx = om ? om[1].toUpperCase().charCodeAt(0) - 65 : cur.options.length;
      // Letras automáticas de Word que siguen contando entre preguntas (e, f, g…): cada pregunta reinicia en A
      if (om && b.autoLabel === 'letter' && cur.options.length === 0) cur.optBase = letterIdx;
      if (letterIdx - (cur.optBase || 0) === cur.options.length || isListOption) {
        const mk = MARK_RE.test(txt) || (om && /^\s*(?:\*+|[✓✔✅☑])/.test(t));
        if (listAsOptions) cur.optList = b.listId;
        cur.options.push(txt.replace(MARK_RE, '').trim());
        cur.strong.push(b.strong);
        cur.marked.push(Boolean(mk));
        continue;
      }
    }

    // Pregunta nueva: número escrito, elemento de lista numerada, o texto después de incisos
    const nm = t.match(NUM_RE);
    if (nm && nm[2].trim()) { startQuestion(nm[2], true); continue; }
    // Preguntas e incisos escritos sin número ni letra: tras una pregunta, los renglones cortos son sus incisos
    // Después de «Relaciona las columnas…» la siguiente pregunta de verdad empieza otra
    if (cur && /relaciona/i.test(cur.stem) && cur.options.length === 0 && QLIKE_RE.test(t) && !/relaciona/i.test(t)) { startQuestion(t); continue; }
    if (cur && !b.listId && !/relaciona/i.test(cur.stem)) {
      const plainOpt = (cur.options.length === 0 ? qlike(cur.lastPara || cur.stem) : cur.plainOpts)
        && !qlike(t) && t.length <= 160 && cur.options.length < 6;
      if (plainOpt) {
        cur.plainOpts = true;
        cur.options.push(t.replace(MARK_RE, '').trim());
        cur.strong.push(b.strong);
        cur.marked.push(MARK_RE.test(t));
        continue;
      }
      if (cur.plainOpts && qlike(t)) { startQuestion(t); continue; }
    }
    if (listQuestions && b.depth === 1) { startQuestion(t); continue; }
    if (!cur || cur.options.length >= 2) { startQuestion(t); continue; }
    // Si aún no hay incisos, es continuación del enunciado (caso clínico de varios párrafos)
    cur.stem = `${cur.stem}\n${t}`;
    cur.lastPara = t;
  }

  const out = [];
  questions.forEach((q, i) => {
    if (q.options.length < 2) {
      if (q.stem.length > 3) warnings.push(`Se ignoró un bloque sin incisos: «${q.stem.slice(0, 60)}…»`);
      return;
    }
    let answer = q.answer;
    let from = q.answerFrom;
    if (answer < 0) {
      const markIdx = q.marked.map((m, j) => (m ? j : -1)).filter((j) => j >= 0);
      if (markIdx.length === 1) { answer = markIdx[0]; from = 'marca * / ✓'; }
    }
    if (answer < 0) {
      const strongIdx = q.strong.map((r, j) => (r >= 0.6 ? j : -1)).filter((j) => j >= 0);
      if (strongIdx.length === 1) { answer = strongIdx[0]; from = 'negritas'; }
    }
    const keyN = out.length + 1;
    if (answerKey.has(keyN)) { answer = answerKey.get(keyN); from = 'hoja de respuestas'; }
    if (answer < 0 && globalKey >= 0 && globalKey < q.options.length) { answer = globalKey; from = 'clave global'; }
    if (!(answer >= 0 && answer < q.options.length)) { answer = -1; from = ''; }
    out.push({ stem: q.stem, options: q.options, answer, answerFrom: from, ...(q.imgData ? { imgData: q.imgData } : {}) });
  });
  markSeries(out);
  if (rawBlocks.badImgs?.length) {
    const kinds = [...new Set(rawBlocks.badImgs)].join(', ');
    warnings.unshift(`${rawBlocks.badImgs.length === 1 ? 'Una imagen del Word está' : `${rawBlocks.badImgs.length} imágenes del Word están`} en formato ${kinds}, que el celular no puede mostrar. Agréguela${rawBlocks.badImgs.length === 1 ? '' : 's'} a mano con «Agregar imagen» en su pregunta (una captura de pantalla sirve).`);
  }
  return { questions: out, warnings, globalKey: globalKey >= 0 ? String.fromCharCode(65 + globalKey) : null };
}

export async function parseExamFile(file) {
  const name = String(file?.name || '').toLowerCase();
  if (name.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    // Primero el lector propio (entiende la numeración automática de Word y no necesita internet)
    try {
      const own = parseBlocks(await docxBlocks(arrayBuffer));
      if (own.questions.length) return own;
    } catch (e) { console.warn('[examen] lector propio de Word falló, uso el de respaldo', e); }
    const mammoth = await loadMammoth();
    const res = await mammoth.convertToHtml({ arrayBuffer }, {
      styleMap: ['u => u', 'highlight => mark'],
      ignoreEmptyParagraphs: true,
    });
    return parseBlocks(blocksFromHtml(res.value));
  }
  if (name.endsWith('.pdf') || file?.type === 'application/pdf') {
    const { pdfBlocks } = await import('./pdf-read.js?v=20261211hold');
    const res = parseBlocks(await pdfBlocks(await file.arrayBuffer()));
    if (!res.questions.length) throw new Error('No encontré preguntas con incisos en el PDF. Revise que tenga «1.» y «a)» o suba el Word.');
    // En PDF el subrayado y el color no se pueden leer con seguridad: la Dra. confirma la correcta
    res.warnings.unshift('Del PDF no se puede leer qué inciso está subrayado: elija «Todas son la A» o toque la correcta en cada pregunta.');
    return res;
  }
  if (/\.(xlsx|xls|ods|csv|tsv)$/.test(name)) {
    // Banco de preguntas en una hoja (Google Forms / Sheets): Pregunta · A · B · C · D · Respuesta correcta
    const { readTables, analizar } = await import('./forms-import.js?v=20261211hold');
    const { hojas } = analizar(await readTables(file));
    const h = hojas.find((x) => x.preguntas.length);
    if (!h) throw new Error('No encontré preguntas en la hoja. Use columnas «Pregunta», «A», «B», «C», «D» y «Respuesta correcta»');
    return { title: h.name, questions: h.preguntas.map(({ stem, options, answer, answerFrom }) => ({ stem, options, answer, answerFrom })), warnings: [] };
  }
  if (name.endsWith('.doc')) {
    throw new Error('Ese es un Word antiguo (.doc). Ábrelo en Word y «Guardar como» .docx');
  }
  const text = await file.text();
  return parseExamText(text);
}

export function parseExamText(text) {
  return parseBlocks(blocksFromText(text));
}

export const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
