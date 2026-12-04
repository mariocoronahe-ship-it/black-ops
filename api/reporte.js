// Reporte académico con IA para la Dra. Hernández (Vercel Node function, sin dependencias).
//   GET  /api/reporte -> { configured, model }
//   POST /api/reporte body: { code, kind, data } -> { ok, configured, report, model }
// Solo la docente (código de acceso) puede pedirlo. Si falta OPENAI_API_KEY responde configured:false
// y el panel genera una simulación local para que se vea cómo funcionaría.

const MAX_BYTES = 160 * 1024;
const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const ADMIN_CODES = new Set(['1234', 'he', '12']);

function readBody(req) {
  if (req.body !== undefined) return Promise.resolve(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BYTES) { reject(new Error('too_large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

const KINDS = {
  global: 'Reporte global del servicio: panorama de los cuatro grados, quién va bien, quién necesita apoyo, temas más débiles del grupo y recomendaciones concretas para el programa académico.',
  grado: 'Reporte de un grado: desempeño del grupo, comparación entre residentes, temas débiles y plan de refuerzo.',
  residente: 'Reporte individual de un residente: evaluaciones mensuales, exámenes, PUEM, promedio UNAM, avance de tesis, fortalezas, áreas de mejora y recomendaciones.',
  tesis: 'Reporte del avance de tesis de todos los residentes: en qué etapa va cada uno, quién está atrasado y qué sigue.',
};

const SYSTEM = [
  'Eres el asistente académico de la Coordinación de Cirugía General del HGR No. 72 (IMSS), sede del PUEM de la UNAM.',
  'Redactas reportes para la Dra. Araceli Hernández Vargas, profesora titular, a partir de los datos que te da el sistema.',
  'Escribe en español de México, tono profesional y claro, con títulos cortos (##), viñetas y cifras exactas.',
  'Usa solo los datos proporcionados: no inventes calificaciones, fechas, nombres ni tendencias. Si un dato falta, dilo.',
  'Cierra con 3 a 5 recomendaciones accionables y prioriza a quien necesita atención.',
].join('\n');

module.exports = async function handler(req, res) {
  const model = String(process.env.OPENAI_REPORT_MODEL || process.env.OPENAI_MODEL || 'gpt-4.1').trim() || 'gpt-4.1';
  const apiKey = String(process.env.OPENAI_API_KEY || '').trim();

  if (req.method === 'GET') return send(res, 200, { configured: Boolean(apiKey), model });
  if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' });

  let body;
  try { body = JSON.parse(await readBody(req) || '{}'); } catch (e) {
    return send(res, e.message === 'too_large' ? 413 : 400, { error: e.message === 'too_large' ? 'too_large' : 'bad_json' });
  }
  if (!ADMIN_CODES.has(String(body?.code || '').trim().toLowerCase())) return send(res, 403, { error: 'forbidden' });
  if (!apiKey) return send(res, 200, { ok: false, configured: false, model });

  const kind = KINDS[body.kind] ? body.kind : 'global';
  const data = JSON.stringify(body.data || {}).slice(0, 120000);
  try {
    const upstream = await fetch(OPENAI_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 1800,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${KINDS[kind]}\n\nDatos del sistema (JSON):\n${data}` },
        ],
      }),
      signal: AbortSignal.timeout(55000),
    });
    if (!upstream.ok) return send(res, 502, { ok: false, configured: true, error: `openai_${upstream.status}` });
    const j = await upstream.json();
    const report = String(j?.choices?.[0]?.message?.content || '').trim();
    if (!report) return send(res, 502, { ok: false, configured: true, error: 'empty' });
    return send(res, 200, { ok: true, configured: true, model, report });
  } catch {
    return send(res, 504, { ok: false, configured: true, error: 'timeout' });
  }
};
