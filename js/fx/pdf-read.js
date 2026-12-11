/* Anfiteatro · Lector de exámenes en PDF.
   Usa pdf.js (se descarga solo al subir un PDF) para sacar el texto de cada página en el orden
   en que se lee, junta los renglones de un mismo párrafo y recorta las imágenes (radiografías,
   fotos clínicas) en su lugar, para que el mismo lector del Word arme las preguntas. */

const PDFJS = [
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/',
  'https://unpkg.com/pdfjs-dist@4.10.38/build/',
];

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      for (const base of PDFJS) {
        try {
          const lib = await import(/* @vite-ignore */ `${base}pdf.min.mjs`);
          lib.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
          return lib;
        } catch { /* siguiente copia */ }
      }
      pdfjsPromise = null;
      throw new Error('No se pudo abrir el lector de PDF. Revise el internet o suba el examen en Word.');
    })();
  }
  return pdfjsPromise;
}

// Renglón que empieza una pregunta o un inciso: «12.», «12)», «a.», «B)», «(c)»
const MARKER_RE = /^(?:\(?\d{1,3}\s*[.)\-–]|\(?[A-Ha-h]\s*[.)])\s/;
const mul = (a, b) => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];

/** Dónde dibuja la página cada imagen → [{ top, bottom, left, right }] en puntos (origen arriba) */
async function imageBoxes(page, OPS, pageH) {
  const ops = await page.getOperatorList();
  const boxes = [];
  const stack = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const paint = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageXObjectRepeat, OPS.paintJpegXObject].filter((x) => x != null));
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = mul(ctm, ops.argsArray[i]);
    else if (fn === OPS.paintFormXObjectBegin && Array.isArray(ops.argsArray[i]?.[0])) { stack.push(ctm); ctm = mul(ctm, ops.argsArray[i][0]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() || ctm;
    else if (paint.has(fn)) {
      // La imagen ocupa el cuadro unitario transformado por la matriz actual
      const xs = [ctm[4], ctm[4] + ctm[0], ctm[4] + ctm[2], ctm[4] + ctm[0] + ctm[2]];
      const ys = [ctm[5], ctm[5] + ctm[1], ctm[5] + ctm[3], ctm[5] + ctm[1] + ctm[3]];
      const left = Math.min(...xs); const right = Math.max(...xs);
      const top = pageH - Math.max(...ys); const bottom = pageH - Math.min(...ys);
      boxes.push({ top, bottom, left, right });
    }
  }
  return boxes;
}

/**
 * @returns {Promise<Array<{text, img, strong, depth}>>} bloques como los del Word
 */
export async function pdfBlocks(arrayBuffer) {
  const lib = await loadPdfjs();
  let pdf;
  try {
    pdf = await lib.getDocument({ data: new Uint8Array(arrayBuffer), isEvalSupported: false }).promise;
  } catch (e) {
    if (/password/i.test(String(e?.name || e?.message))) throw new Error('El PDF tiene contraseña. Quítesela o suba el Word.');
    throw new Error('No se pudo abrir el PDF. Revise que no esté dañado o suba el Word.');
  }
  const items = []; // { page, y, x, h, text, bold } o { page, y, img }
  let textChars = 0;
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const pageH = vp.height;
    const tc = await page.getTextContent();
    // Renglones: piezas con la misma altura en la página
    const rows = [];
    for (const it of tc.items) {
      const s = String(it.str || '');
      if (!s.trim() && !it.hasEOL) continue;
      const x = it.transform[4];
      const y = pageH - it.transform[5];
      const h = Math.abs(it.transform[3]) || it.height || 10;
      const font = tc.styles?.[it.fontName] || {};
      const bold = /bold|black|heavy|semibold|demi/i.test(`${it.fontName} ${font.fontFamily || ''}`);
      let row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, h * 0.45));
      if (!row) { row = { y, h, parts: [] }; rows.push(row); }
      row.parts.push({ x, w: it.width || 0, s, bold });
      row.h = Math.max(row.h, h);
    }
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      let text = '';
      let end = null;
      let total = 0; let em = 0;
      for (const pt of r.parts) {
        if (end != null && pt.x - end > 1.5 && !/\s$/.test(text) && !/^\s/.test(pt.s)) text += ' ';
        text += pt.s;
        end = pt.x + pt.w;
        const k = pt.s.replace(/\s/g, '').length;
        total += k; if (pt.bold) em += k;
      }
      text = text.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      // Encabezado y pie que se repiten en cada hoja: número de página suelto
      if (/^(p[aá]gina\s*)?\d{1,3}(\s*(de|\/)\s*\d{1,3})?$/i.test(text)) continue;
      textChars += text.length;
      items.push({ page: p, y: r.y - r.h, x: r.parts[0].x, h: r.h, text, strong: total ? em / total : 0 });
    }

    // Imágenes: se recortan de la página dibujada, así salen igual que en el PDF
    let boxes = [];
    try { boxes = await imageBoxes(page, lib.OPS, pageH); } catch { boxes = []; }
    boxes = boxes.filter((b) => (b.right - b.left) >= 50 && (b.bottom - b.top) >= 50
      // logos del membrete (arriba de la hoja)
      && !(b.bottom < pageH * 0.16));
    if (boxes.length) {
      const scale = Math.min(3, 1600 / Math.max(vp.width, vp.height) * 1.6);
      const v2 = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(v2.width);
      canvas.height = Math.ceil(v2.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: v2 }).promise;
      for (const b of boxes) {
        const sx = Math.max(0, Math.floor(b.left * scale));
        const sy = Math.max(0, Math.floor(b.top * scale));
        const sw = Math.min(canvas.width - sx, Math.ceil((b.right - b.left) * scale));
        const sh = Math.min(canvas.height - sy, Math.ceil((b.bottom - b.top) * scale));
        if (sw < 20 || sh < 20) continue;
        const c = document.createElement('canvas');
        c.width = sw; c.height = sh;
        c.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        items.push({ page: p, y: b.top, x: b.left, img: c.toDataURL('image/jpeg', 0.9) });
      }
      canvas.width = 0; canvas.height = 0;
    }
    page.cleanup();
  }
  if (textChars < 40) {
    throw new Error('Este PDF no tiene texto (parece escaneado o una foto). Suba el examen en Word, o pegue el texto.');
  }

  items.sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);

  // Junta los renglones de un mismo párrafo: el lector de preguntas espera párrafos, como en Word
  const blocks = [];
  let para = null;
  let prev = null;
  for (const it of items) {
    if (it.img) {
      blocks.push({ text: '', img: it.img, strong: 0, depth: 0 });
      para = null; prev = null;
      continue;
    }
    const gap = prev && prev.page === it.page ? it.y - (prev.y + prev.h) : Infinity;
    const cont = para && !MARKER_RE.test(it.text)
      && gap < Math.max(prev.h, it.h) * 0.9
      && !/[?:]$/.test(para.text)
      // un renglón corto que acaba en punto suele cerrar el párrafo
      && !(prev.text.length < 45 && /[.]$/.test(prev.text));
    if (cont) {
      const n1 = para.text.replace(/\s/g, '').length;
      const n2 = it.text.replace(/\s/g, '').length;
      para.strong = (para.strong * n1 + it.strong * n2) / (n1 + n2 || 1);
      para.text = /-$/.test(para.text) && /^[a-záéíóúñ]/.test(it.text) ? para.text.slice(0, -1) + it.text : `${para.text} ${it.text}`;
    } else {
      para = { text: it.text, img: '', strong: it.strong, depth: 0 };
      blocks.push(para);
    }
    prev = it;
  }
  pdf.destroy?.();
  return blocks;
}
