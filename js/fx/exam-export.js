/* Anfiteatro · Exportar resultados del examen (panel de la Dra.)
   Excel (.xlsx) con 4 hojas: Resumen, Residentes, Preguntas y Respuestas.
   PDF con el resumen del grupo, la tabla por residente y el desglose por pregunta.
   Usa los mismos números que la pantalla de Resultados (buildResults). */
import { loadXLSX } from './forms-import.js?v=20261211hold';

const LETTERS = 'ABCDEFGH';
const JSPDF_URLS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
];
const AUTOTABLE_URLS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js',
];

const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const clip = (s, n) => { const x = oneLine(s); return x.length > n ? `${x.slice(0, n - 1)}…` : x; };
const grade10 = (pct) => (pct == null ? '' : Math.round(pct) / 10);
const mins = (s) => (s == null || !Number.isFinite(s) ? '' : Math.round((s / 60) * 10) / 10);
const fmtDur = (s) => {
  if (s == null || !Number.isFinite(s)) return '—';
  s = Math.round(s);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${String(s % 60).padStart(2, '0')} s`;
};
const today = () => new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
const fileBase = (title) => `Examen ${oneLine(title || 'Anfiteatro').replace(/[\\/:*?"<>|]+/g, '').slice(0, 60)} ${new Date().toISOString().slice(0, 10)}`;
const ESTADO = { entregado: 'Entregado', en_examen: 'Contestando', bloqueado_trampa: 'Bloqueado', sin_entrar: 'No entró' };

function loadScript(urls, ready) {
  if (ready()) return Promise.resolve();
  return urls.reduce((p, url) => p.catch(() => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url;
    s.onload = () => (ready() ? resolve() : reject(new Error('incompleto')));
    s.onerror = () => { s.remove(); reject(new Error('sin red')); };
    document.head.appendChild(s);
  })), Promise.reject(new Error('inicio'))).catch(() => { throw new Error('No se pudo preparar el PDF (revise internet)'); });
}

function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* Datos ya ordenados para las dos salidas */
function tables(m, meta) {
  const { title, gradeLabel } = meta;
  const ranked = m.people.slice().sort((a, b) => (b.done - a.done) || ((b.pct ?? -1) - (a.pct ?? -1)) || ((a.secs ?? 1e9) - (b.secs ?? 1e9)));
  const approved = m.done.filter((p) => p.pct >= 60).length;
  const best = m.done[0];
  const nQ = m.perQ.length || Math.max(0, ...m.people.map((p) => p.total || 0));
  const exitsOf = (p) => p.r.events.filter((e) => e.k === 'salida' || e.k === 'recarga');
  const intsOf = (p) => p.r.events.filter((e) => e.k === 'interrupcion');

  const summary = [
    ['Examen', title || 'Evaluación'],
    ['Grado', gradeLabel],
    ['Fecha de exportación', today()],
    ['Preguntas', nQ || '—'],
    ['Exámenes entregados', `${m.done.length} de ${m.people.length}`],
    ['Promedio del grupo (0–10)', m.avg == null ? '—' : (m.avg / 10).toFixed(1)],
    ['Aprobados (≥ 6.0)', m.done.length ? `${approved} de ${m.done.length} (${Math.round((approved / m.done.length) * 100)}%)` : '—'],
    ['Calificación más alta', best ? `${(best.pct / 10).toFixed(1)} · ${best.r.name}` : '—'],
    ['Tiempo promedio', fmtDur(m.avgSecs)],
  ];

  const residents = ranked.map((p, i) => {
    const ex = exitsOf(p);
    return {
      pos: p.done ? i + 1 : '',
      name: p.r.name,
      grade: p.r.grade,
      state: ESTADO[p.r.state] || (p.done ? 'Entregado' : 'Contestando'),
      score: grade10(p.pct),
      pct: p.pct == null ? '' : Math.round(p.pct),
      correct: p.done ? p.correct : '',
      total: p.total || nQ || '',
      secs: p.secs,
      exits: ex.length,
      ints: intsOf(p).length,
      exitDetail: ex.map((e) => `P${e.q} ${Math.round(e.s)} s${e.k === 'recarga' ? ' (recargó)' : ''}`).join('; '),
      verdict: p.pct == null ? '' : p.pct >= 60 ? 'Aprobado' : 'No aprobado',
    };
  });

  const questions = m.perQ.map((q) => {
    let wrongIdx = -1; let wrongN = 0;
    q.dist.forEach((n, k) => { if (k !== q.q.answer && n > wrongN) { wrongN = n; wrongIdx = k; } });
    return {
      n: q.i + 1,
      stem: oneLine(q.q.stem),
      answer: `${LETTERS[q.q.answer]}) ${oneLine(q.q.options[q.q.answer])}`,
      answerLetter: LETTERS[q.q.answer],
      pct: q.pct,
      answered: q.n,
      ok: q.ok,
      avgT: q.avgT,
      dist: q.dist,
      options: q.q.options,
      trap: wrongIdx >= 0 ? `${LETTERS[wrongIdx]}) ${oneLine(q.q.options[wrongIdx])} (${wrongN})` : '',
    };
  });

  const answers = ranked.filter((p) => Array.isArray(p.picks) && m.perQ.length).map((p) => ({
    name: p.r.name,
    grade: p.r.grade,
    score: grade10(p.pct),
    cells: m.perQ.map((q) => {
      const v = p.picks[q.i];
      return v == null ? '—' : `${LETTERS[v]}${v === q.q.answer ? ' ✓' : ' ✗'}`;
    }),
    times: m.perQ.map((q) => Number(p.times?.[q.i]) || null),
  }));

  // Clave de cada residente, en el orden en que le salió su examen
  const keys = ranked.filter((p) => Array.isArray(p.picks)).map((p) => ({
    name: p.r.name, grade: p.r.grade, score: grade10(p.pct), key: meta.keyOf ? meta.keyOf(p) : null,
  })).filter((k) => Array.isArray(k.key) && k.key.length);

  return { summary, residents, questions, answers, keys, maxOpts: Math.max(0, ...questions.map((q) => q.options.length)) };
}

export async function exportExcel(m, meta) {
  const XLSX = await loadXLSX();
  const t = tables(m, meta);
  const wb = XLSX.utils.book_new();
  const sheet = (aoa, widths, name) => {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = widths.map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  sheet([['Resumen del examen', ''], ...t.summary], [28, 60], 'Resumen');

  sheet([
    ['Lugar', 'Residente', 'Grado', 'Estado', 'Calificación (0–10)', '% aciertos', 'Aciertos', 'Preguntas', 'Tiempo (min)', 'Resultado', 'Salidas', 'Interrupciones', 'Detalle de salidas'],
    ...t.residents.map((r) => [r.pos, r.name, r.grade, r.state, r.score, r.pct, r.correct, r.total, mins(r.secs), r.verdict, r.exits, r.ints, r.exitDetail]),
  ], [6, 34, 7, 12, 10, 10, 9, 10, 11, 12, 8, 13, 40], 'Residentes');

  if (t.questions.length) {
    const optHead = Array.from({ length: t.maxOpts }, (_, k) => `Votos ${LETTERS[k]}`);
    sheet([
      ['Pregunta', 'Enunciado', 'Respuesta correcta', '% de acierto', 'Contestaron', 'Acertaron', 'Tiempo promedio (s)', 'Error más común', ...optHead],
      ...t.questions.map((q) => [q.n, q.stem, q.answer, q.pct ?? '', q.answered, q.ok, q.avgT == null ? '' : Math.round(q.avgT), q.trap,
        ...Array.from({ length: t.maxOpts }, (_, k) => (k < q.dist.length ? q.dist[k] : ''))]),
    ], [9, 70, 40, 11, 11, 10, 14, 40, ...optHead.map(() => 8)], 'Preguntas');
  }

  if (t.answers.length) {
    const qHead = t.questions.map((q) => `P${q.n} (${q.answerLetter})`);
    sheet([
      ['Residente', 'Grado', 'Calificación', ...qHead],
      ...t.answers.map((a) => [a.name, a.grade, a.score, ...a.cells]),
      [],
      ['Tiempo por pregunta (s)', '', '', ...t.questions.map((q) => `P${q.n}`)],
      ...t.answers.map((a) => [a.name, a.grade, '', ...a.times.map((s) => (s == null ? '' : Math.round(s)))]),
    ], [34, 7, 11, ...qHead.map(() => 9)], 'Respuestas');
  }

  if (t.keys.length) {
    const nMax = Math.max(...t.keys.map((k) => k.key.length));
    const rows = [['Residente', 'Grado', 'Calificación', '', ...Array.from({ length: nMax }, (_, i) => `${i + 1}`)]];
    for (const k of t.keys) {
      rows.push([k.name, k.grade, k.score, 'Pregunta del examen', ...k.key.map((x) => `P${x.orig}`)]);
      rows.push(['', '', '', 'Clave (correcta)', ...k.key.map((x) => x.correct)]);
      rows.push(['', '', '', 'Contestó', ...k.key.map((x) => (x.picked == null ? '—' : `${x.picked} ${x.ok ? '✓' : '✗'}`))]);
      rows.push([]);
    }
    sheet(rows, [34, 7, 11, 20, ...Array.from({ length: nMax }, () => 6)], 'Claves');
  }

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  save(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileBase(meta.title)}.xlsx`);
}

export async function exportPDF(m, meta) {
  await loadScript(JSPDF_URLS, () => Boolean(window.jspdf?.jsPDF));
  await loadScript(AUTOTABLE_URLS, () => Boolean(window.jspdf?.jsPDF?.API?.autoTable));
  const { jsPDF } = window.jspdf;
  const t = tables(m, meta);
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const ink = [33, 37, 41];
  const accent = [63, 122, 92];
  // Las fuentes del PDF no traen ✓ ✗ ni –: se cambian por texto
  const safe = (s) => String(s ?? '').replace(/✓/g, 'bien').replace(/✗/g, 'mal').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/≥/g, '>=');

  doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...ink);
  doc.text(safe(meta.title || 'Evaluación'), 40, 52, { maxWidth: W - 80 });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(110);
  doc.text(safe(`Resumen de resultados · ${meta.gradeLabel} · ${today()}`), 40, 70);

  const common = {
    margin: { left: 40, right: 40 },
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 4, textColor: ink, lineColor: [225, 225, 225], lineWidth: 0.5 },
    headStyles: { fillColor: accent, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [247, 248, 246] },
  };

  doc.autoTable({ ...common, startY: 84, theme: 'grid', body: t.summary.map(([k, v]) => [safe(k), safe(v)]),
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 170 } } });

  const section = (txt) => {
    let y = doc.lastAutoTable.finalY + 26;
    if (y > doc.internal.pageSize.getHeight() - 90) { doc.addPage(); y = 52; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...ink);
    doc.text(txt, 40, y);
    return y + 8;
  };

  doc.autoTable({ ...common, startY: section('Calificación por residente'),
    head: [['#', 'Residente', 'Grado', 'Calif.', 'Aciertos', 'Tiempo', 'Salidas', 'Resultado']],
    body: t.residents.map((r) => [r.pos, safe(r.name), r.grade, r.score === '' ? '-' : Number(r.score).toFixed(1),
      r.correct === '' ? '-' : `${r.correct}/${r.total}`, safe(fmtDur(r.secs)), r.exits, r.verdict || safe(r.state)]),
    columnStyles: { 0: { cellWidth: 22 }, 3: { halign: 'center' }, 4: { halign: 'center' }, 6: { halign: 'center' } },
    didParseCell: (d) => {
      if (d.section === 'body' && d.column.index === 3 && d.cell.raw !== '-') {
        const v = Number(d.cell.raw);
        d.cell.styles.fontStyle = 'bold';
        d.cell.styles.textColor = v >= 8 ? [46, 125, 80] : v >= 6 ? [176, 122, 18] : [178, 40, 48];
      }
    } });

  if (t.questions.length) {
    doc.autoTable({ ...common, startY: section('Desglose por pregunta'),
      head: [['P', 'Enunciado', 'Correcta', '% acierto', 'Tiempo prom.', 'Error más común']],
      body: t.questions.map((q) => [q.n, safe(clip(q.stem, 170)), safe(clip(q.answer, 60)), q.pct == null ? '-' : `${q.pct}%`,
        safe(fmtDur(q.avgT)), safe(clip(q.trap, 55)) || '-']),
      columnStyles: { 0: { cellWidth: 22 }, 1: { cellWidth: 200 }, 3: { halign: 'center', cellWidth: 50 }, 4: { cellWidth: 58 } },
      didParseCell: (d) => {
        if (d.section === 'body' && d.column.index === 3 && d.cell.raw !== '-') {
          const v = parseInt(d.cell.raw, 10);
          d.cell.styles.fontStyle = 'bold';
          d.cell.styles.textColor = v >= 80 ? [46, 125, 80] : v >= 60 ? [176, 122, 18] : [178, 40, 48];
        }
      } });
  }

  if (t.answers.length) {
    doc.addPage('letter', 'landscape');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...ink);
    doc.text('Respuestas de cada residente (letra elegida; entre paréntesis, la correcta)', 40, 46);
    const nQ = t.questions.length;
    doc.autoTable({ ...common, startY: 58,
      styles: { ...common.styles, fontSize: nQ > 25 ? 6 : 7, cellPadding: 2.5, halign: 'center' },
      head: [['Residente', 'Calif.', ...t.questions.map((q) => `P${q.n}\n(${q.answerLetter})`)]],
      body: t.answers.map((a) => [safe(a.name), a.score === '' ? '-' : Number(a.score).toFixed(1), ...a.cells.map((c) => c.replace(/ [✓✗]/, ''))]),
      columnStyles: { 0: { halign: 'left', cellWidth: 120 } },
      didParseCell: (d) => {
        if (d.section !== 'body' || d.column.index < 2) return;
        const raw = t.answers[d.row.index]?.cells[d.column.index - 2] || '';
        if (raw.includes('✓')) { d.cell.styles.fillColor = [220, 240, 226]; d.cell.styles.textColor = [30, 100, 60]; }
        else if (raw.includes('✗')) { d.cell.styles.fillColor = [248, 224, 224]; d.cell.styles.textColor = [150, 30, 40]; }
      } });
  }

  if (t.keys.length) {
    doc.addPage('letter', 'landscape');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...ink);
    doc.text('Clave de cada residente (en el orden en que le salió su examen)', 40, 46);
    const nMax = Math.max(...t.keys.map((k) => k.key.length));
    const body = []; const meta2 = [];
    for (const k of t.keys) {
      body.push([safe(k.name), 'Clave', ...k.key.map((x) => x.correct)]); meta2.push(null);
      body.push([k.score === '' ? '' : `Calif. ${Number(k.score).toFixed(1)}`, 'Contestó', ...k.key.map((x) => x.picked || '-')]); meta2.push(k.key);
    }
    doc.autoTable({ ...common, startY: 58,
      styles: { ...common.styles, fontSize: nMax > 25 ? 6 : 7, cellPadding: 2.5, halign: 'center' },
      head: [['Residente', '', ...Array.from({ length: nMax }, (_, i) => `${i + 1}`)]],
      body,
      columnStyles: { 0: { halign: 'left', cellWidth: 110 }, 1: { cellWidth: 40 } },
      didParseCell: (d) => {
        if (d.section !== 'body' || d.column.index < 2) return;
        const key = meta2[d.row.index];
        if (!key) { d.cell.styles.fontStyle = 'bold'; return; }
        const x = key[d.column.index - 2];
        if (!x) return;
        if (x.picked == null) d.cell.styles.textColor = [150, 150, 150];
        else if (x.ok) { d.cell.styles.fillColor = [220, 240, 226]; d.cell.styles.textColor = [30, 100, 60]; }
        else { d.cell.styles.fillColor = [248, 224, 224]; d.cell.styles.textColor = [150, 30, 40]; }
      } });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(150);
    doc.text(`Anfiteatro · Cirugía General HGR 72 · página ${i} de ${pages}`, 40, doc.internal.pageSize.getHeight() - 22);
  }
  save(doc.output('blob'), `${fileBase(meta.title)}.pdf`);
}
