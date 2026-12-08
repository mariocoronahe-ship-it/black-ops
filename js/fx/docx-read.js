/* Anfiteatro · Lector propio de Word (.docx), sin depender de internet.
   Abre el .docx (es un zip), lee document.xml y numbering.xml y arma bloques de texto
   escribiendo la numeración automática tal como la ve la Dra. en Word («1.», «a)»),
   para que el examen se lea igual aunque use listas automáticas. */

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

async function inflate(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(buf);
}

/** Lee las entradas del zip que se pidan → { nombre: Uint8Array } */
async function unzip(arrayBuffer, want) {
  const u8 = new Uint8Array(arrayBuffer);
  const dv = new DataView(arrayBuffer);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('no_zip');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out = {};
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (!want(name)) continue;
    const lnlen = dv.getUint16(off + 26, true);
    const lxlen = dv.getUint16(off + 28, true);
    const data = u8.subarray(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    out[name] = method === 0 ? data : await inflate(data);
  }
  return out;
}

const xml = (bytes) => (bytes ? new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml') : null);
const kids = (el, local) => [...(el?.childNodes || [])].filter((c) => c.nodeType === 1 && (!local || c.localName === local));
const kid = (el, local) => kids(el, local)[0] || null;
const attr = (el, local) => (el ? el.getAttributeNS(W, local) ?? el.getAttribute(`w:${local}`) : null);
const on = (el) => { if (!el) return false; const v = attr(el, 'val'); return v == null || !/^(0|false|none)$/i.test(v); };

function romanize(n, upper) {
  const map = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  for (const [v, r] of map) while (n >= v) { s += r; n -= v; }
  return upper ? s.toUpperCase() : s;
}
function fmtNum(fmt, n) {
  if (/^upperLetter$/i.test(fmt)) return String.fromCharCode(64 + ((n - 1) % 26) + 1);
  if (/^lowerLetter$/i.test(fmt)) return String.fromCharCode(96 + ((n - 1) % 26) + 1);
  if (/^upperRoman$/i.test(fmt)) return romanize(n, true);
  if (/^lowerRoman$/i.test(fmt)) return romanize(n, false);
  if (/^bullet$/i.test(fmt)) return '';
  if (/^none$/i.test(fmt)) return '';
  return String(n);
}

function readNumbering(doc) {
  const abs = {};
  const nums = {};
  if (!doc) return { abs, nums };
  for (const a of doc.getElementsByTagNameNS(W, 'abstractNum')) {
    const id = attr(a, 'abstractNumId');
    abs[id] = {};
    for (const l of kids(a, 'lvl')) {
      abs[id][attr(l, 'ilvl')] = {
        fmt: attr(kid(l, 'numFmt'), 'val') || 'decimal',
        text: attr(kid(l, 'lvlText'), 'val') ?? '%1.',
        start: Number(attr(kid(l, 'start'), 'val') || 1),
      };
    }
  }
  for (const n of doc.getElementsByTagNameNS(W, 'num')) {
    const id = attr(n, 'numId');
    const over = {};
    for (const o of kids(n, 'lvlOverride')) {
      const so = kid(o, 'startOverride');
      if (so) over[attr(o, 'ilvl')] = Number(attr(so, 'val'));
    }
    nums[id] = { abs: attr(kid(n, 'abstractNumId'), 'val'), over };
  }
  return { abs, nums };
}

function readStyles(doc) {
  const st = {};
  if (!doc) return st;
  for (const s of doc.getElementsByTagNameNS(W, 'style')) {
    const id = attr(s, 'styleId');
    const ppr = kid(s, 'pPr');
    const np = kid(ppr, 'numPr');
    const rpr = kid(s, 'rPr');
    st[id] = {
      numId: np ? attr(kid(np, 'numId'), 'val') : null,
      ilvl: np ? attr(kid(np, 'ilvl'), 'val') : null,
      bold: on(kid(rpr, 'b')),
      basedOn: attr(kid(s, 'basedOn'), 'val'),
    };
  }
  return st;
}

const CHECK_SYMS = new Set(['F0FC', 'F0FE', 'F0FB', 'F0FD', '2713', '2714', '2611', 'F052', 'F0D6']);

/**
 * @returns {Promise<Array<{text, img, strong, depth, listId?, listSize?, ordered?}>>}
 */
export async function docxBlocks(arrayBuffer) {
  const files = await unzip(arrayBuffer, (n) => /^word\/(document|numbering|styles)\.xml$|^word\/_rels\/document\.xml\.rels$|^word\/media\//.test(n));
  const doc = xml(files['word/document.xml']);
  if (!doc) throw new Error('no_document');
  const { abs, nums } = readNumbering(xml(files['word/numbering.xml']));
  const styles = readStyles(xml(files['word/styles.xml']));
  const rels = {};
  const relDoc = xml(files['word/_rels/document.xml.rels']);
  if (relDoc) for (const r of relDoc.getElementsByTagName('Relationship')) rels[r.getAttribute('Id')] = r.getAttribute('Target');

  const imgCache = {};
  const badImgs = [];
  const imgData = (rid) => {
    const target = rels[rid];
    if (!target) return '';
    const path = `word/${target.replace(/^\/?word\//, '').replace(/^\.\//, '')}`;
    if (imgCache[path] != null) return imgCache[path];
    const bytes = files[path];
    const ext = (path.split('.').pop() || '').toLowerCase();
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }[ext];
    if (!bytes) return (imgCache[path] = '');
    // EMF/WMF/TIFF: el navegador no los puede mostrar; se avisa a la Dra. para que la agregue a mano
    if (!mime) { badImgs.push(ext.toUpperCase()); return (imgCache[path] = ''); }
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return (imgCache[path] = `data:${mime};base64,${btoa(bin)}`);
  };

  const counters = {}; // numId → [n por nivel]
  let lastNumKey = null;
  const styleBold = (sid) => { let s = styles[sid]; let g = 0; while (s && g++ < 8) { if (s.bold) return true; s = styles[s.basedOn]; } return false; };
  const styleNum = (sid) => { let s = styles[sid]; let g = 0; while (s && g++ < 8) { if (s.numId) return s; s = styles[s.basedOn]; } return null; };

  const blocks = [];
  let bulletRun = 0;
  let lastBulletNum = null;

  const label = (numId, ilvl) => {
    const n = nums[numId];
    const def = n && abs[n.abs];
    if (!def) return { text: '', fmt: null };
    const lv = def[ilvl] || def['0'];
    if (!lv) return { text: '', fmt: null };
    const c = counters[numId] || (counters[numId] = []);
    const L = Number(ilvl);
    // Incisos con letra (a, b, c…): si hubo otro párrafo entre medio (el enunciado), vuelven a empezar,
    // aunque Word siga contando (e, f, g…). Los números de pregunta sí siguen.
    const key = `${numId}:${L}`;
    if (/letter|roman/i.test(lv.fmt) && lastNumKey !== key) c[L] = null;
    lastNumKey = key;
    for (let k = 0; k <= L; k++) if (c[k] == null) c[k] = (n.over[k] ?? def[k]?.start ?? 1) - (k === L ? 1 : 0);
    c[L] += 1;
    c.length = L + 1;
    if (/^bullet$/i.test(lv.fmt)) return { text: '', fmt: 'bullet' };
    const text = String(lv.text || '').replace(/%(\d)/g, (_, d) => fmtNum(def[d - 1]?.fmt || 'decimal', c[d - 1] ?? 1));
    return { text, fmt: lv.fmt };
  };

  const para = (p) => {
    const ppr = kid(p, 'pPr');
    const sid = attr(kid(ppr, 'pStyle'), 'val');
    const np = kid(ppr, 'numPr');
    let numId = np ? attr(kid(np, 'numId'), 'val') : null;
    let ilvl = np ? attr(kid(np, 'ilvl'), 'val') : null;
    if (!numId && sid) { const s = styleNum(sid); if (s) { numId = s.numId; ilvl = s.ilvl; } }
    if (numId === '0') numId = null;
    const pBold = styleBold(sid);

    // Recorre los «runs» del párrafo (incluye hipervínculos y campos)
    const parts = [{ text: '', em: 0, total: 0, img: '' }];
    const cur = () => parts[parts.length - 1];
    const walkRuns = (el) => {
      for (const c of kids(el)) {
        const ln = c.localName;
        if (ln === 'r') {
          const rpr = kid(c, 'rPr');
          const rs = attr(kid(rpr, 'rStyle'), 'val') || '';
          const bEl = kid(rpr, 'b');
          const bold = bEl ? on(bEl) : (pBold || styleBold(rs) || /strong|negrita/i.test(rs));
          const em = bold || (kid(rpr, 'u') && on(kid(rpr, 'u'))) || Boolean(kid(rpr, 'highlight') && attr(kid(rpr, 'highlight'), 'val') !== 'none');
          for (const x of kids(c)) {
            const xl = x.localName;
            let t = '';
            if (xl === 't') t = x.textContent || '';
            else if (xl === 'tab') t = ' ';
            else if (xl === 'noBreakHyphen') t = '-';
            else if (xl === 'sym') t = CHECK_SYMS.has(String(attr(x, 'char') || '').toUpperCase()) ? ' ✓' : '';
            else if (xl === 'br' || xl === 'cr') { if (attr(x, 'type') !== 'page') parts.push({ text: '', em: 0, total: 0, img: '' }); continue; }
            else if (xl === 'drawing' || xl === 'pict' || xl === 'object' || xl === 'AlternateContent') {
              // Word guarda dos copias (nueva y de respaldo) en AlternateContent: basta la primera
              const src = xl === 'AlternateContent' ? (kid(x, 'Choice') || kid(x, 'Fallback') || x) : x;
              const blip = src.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main', 'blip')[0];
              const vml = src.getElementsByTagNameNS('urn:schemas-microsoft-com:vml', 'imagedata')[0] || src.getElementsByTagNameNS('urn:schemas-microsoft-com:vml', 'fill')[0];
              const rid = blip?.getAttributeNS(R, 'embed') || blip?.getAttributeNS(R, 'link') || vml?.getAttributeNS(R, 'id');
              // Imagen dentro de un cuadro de texto: su texto también cuenta
              if (xl === 'AlternateContent' || xl === 'drawing') {
                const tx = [...src.getElementsByTagNameNS(W, 't')].map((n) => n.textContent).join(' ').trim();
                if (tx) { cur().text += ` ${tx}`; cur().total += tx.replace(/\s/g, '').length; }
              }
              if (rid && !cur().img) cur().img = imgData(rid);
              continue;
            }
            if (!t) continue;
            const k = t.replace(/\s/g, '').length;
            cur().text += t;
            cur().total += k;
            if (em) cur().em += k;
          }
        } else if (['hyperlink', 'smartTag', 'ins', 'fldSimple', 'customXml', 'sdt', 'sdtContent'].includes(ln)) {
          walkRuns(c);
        }
      }
    };
    walkRuns(p);

    const anyText = parts.some((x) => x.text.trim() || x.img);
    let lab = { text: '', fmt: null };
    if (numId && anyText) lab = label(numId, ilvl || '0');
    const isBullet = lab.fmt === 'bullet';
    if (isBullet) {
      if (lastBulletNum !== `${numId}:${ilvl}`) { bulletRun += 1; lastBulletNum = `${numId}:${ilvl}`; }
    } else if (anyText) {
      lastBulletNum = null;
    }
    if (anyText && !numId) lastNumKey = null;
    parts.forEach((x, k) => {
      let text = x.text.replace(/\s+/g, ' ').trim();
      if (!text && !x.img) return;
      if (k === 0 && lab.text) text = `${lab.text} ${text}`.trim();
      const b = { text, img: x.img, strong: x.total ? Math.min(1, x.em / x.total) : 0, depth: 0 };
      if (k === 0 && lab.text) b.autoLabel = /letter/i.test(lab.fmt || '') ? 'letter' : 'number';
      if (isBullet) { b.listId = 1000 + bulletRun; b.depth = 1; }
      blocks.push(b);
    });
  };

  const walk = (el) => {
    for (const c of kids(el)) {
      const ln = c.localName;
      if (ln === 'p') para(c);
      else if (ln === 'tbl') for (const tr of kids(c, 'tr')) for (const tc of kids(tr, 'tc')) walk(tc);
      else if (ln === 'sdt') walk(kid(c, 'sdtContent'));
      else if (ln === 'customXml' || ln === 'sdtContent') walk(c);
    }
  };
  walk(kid(doc.documentElement, 'body'));

  // Tamaño de cada lista con viñetas
  const size = {};
  blocks.forEach((b) => { if (b.listId) size[b.listId] = (size[b.listId] || 0) + 1; });
  blocks.forEach((b) => { if (b.listId) b.listSize = size[b.listId]; });
  if (badImgs.length) blocks.badImgs = badImgs;
  return blocks;
}
