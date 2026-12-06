// Asistente de la Dra. Hernández (Vercel Node function, sin dependencias).
//   POST /api/asistente body: { code, messages:[{role, content}], contexto }
//        -> { ok, respuesta, acciones:[...], model }
// Contesta con los datos del panel que manda el cliente (residentes, calificaciones, rol del
// mes) y puede proponer cambios al rol; la Dra. los aplica con un botón en el chat.

const MAX_BYTES = 240 * 1024;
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

const SYSTEM = [
  'Eres el asistente del panel «Anfiteatro» de la Coordinación de Cirugía General del HGR No. 72 (IMSS, sede del PUEM de la UNAM).',
  'Hablas con la Dra. Araceli Hernández Vargas, profesora titular. Trátala de usted, en español de México, breve y claro.',
  'Respondes SOLO con los datos del JSON «contexto» que manda el panel: residentes (calificaciones, exámenes, hojas, tesis) y el rol del mes (quién está dónde, guardias, posguardias, vacaciones, huecos de piso).',
  'No inventes calificaciones, fechas ni nombres. Si un dato no está en el contexto, dilo y sugiere dónde capturarlo.',
  'Reglas del rol: guardias A→B→C→D todos los días (sábado y domingo incluidos); la posguardia es la letra del día anterior; vacaciones por quincena (1 = días 1-15, 2 = 16 al fin);',
  'cada sector de camas (1 a 5) necesita un R1 o R2 en días hábiles; el R1 de Urgencias o Electiva suple al de piso; los R3 en Oncología no hacen guardia; los R2 en Oncología sí.',
  'Puedes proponer acciones; la Dra. las confirma con un botón. Tipos permitidos:',
  '{"tipo":"rol_lugar","mes":"AAAA-MM","residente":"Nombre","valor":"Piso|Urgencias|Electiva|CG HGR 72|Onco|…"}',
  '{"tipo":"rol_guardia","mes":"AAAA-MM","residente":"Nombre","valor":"A|B|C|D"}',
  '{"tipo":"rol_vacaciones","mes":"AAAA-MM","residente":"Nombre","valor":"1|2|ninguna"}',
  '{"tipo":"rol_sector","mes":"AAAA-MM","residente":"Nombre","valor":1-5 o null}',
  '{"tipo":"rol_cubre","fecha":"AAAA-MM-DD","sector":1-5,"residente":"Nombre"}',
  '{"tipo":"abrir","destino":"rol|registro|hojas|directorio|ficha","residente":"Nombre (solo para ficha)"}',
  'Usa los nombres exactamente como vienen en el contexto. Propón acciones solo si la Dra. pide un cambio o si resuelven claramente un problema que ella preguntó.',
  'Responde SOLO JSON: {"respuesta":"texto en markdown sencillo (viñetas con -, **negritas**)","acciones":[...]}. Máximo 10 acciones.',
].join('\n');

module.exports = async function handler(req, res) {
  const model = String(process.env.OPENAI_CHAT_MODEL || process.env.OPENAI_MODEL || 'gpt-4.1').trim() || 'gpt-4.1';
  const apiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (req.method === 'GET') return send(res, 200, { configured: Boolean(apiKey), model });
  if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' });

  let body;
  try { body = JSON.parse(await readBody(req) || '{}'); } catch (e) {
    return send(res, e.message === 'too_large' ? 413 : 400, { error: e.message === 'too_large' ? 'too_large' : 'bad_json' });
  }
  if (!ADMIN_CODES.has(String(body?.code || '').trim().toLowerCase())) return send(res, 403, { error: 'forbidden' });
  if (!apiKey) return send(res, 200, { ok: false, configured: false, error: 'ia_sin_configurar' });

  const history = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!history.length || history[history.length - 1].role !== 'user') return send(res, 400, { error: 'sin_pregunta' });
  const contexto = JSON.stringify(body.contexto || {}).slice(0, 180000);

  try {
    const upstream = await fetch(OPENAI_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        max_tokens: 1400,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'system', content: `Hoy es ${new Date().toISOString().slice(0, 10)}. contexto = ${contexto}` },
          ...history,
        ],
      }),
      signal: AbortSignal.timeout(55000),
    });
    if (!upstream.ok) return send(res, 502, { ok: false, error: `openai_${upstream.status}` });
    const j = await upstream.json();
    let out = {};
    try { out = JSON.parse(j?.choices?.[0]?.message?.content || '{}'); } catch {}
    const respuesta = String(out.respuesta || '').trim();
    if (!respuesta) return send(res, 502, { ok: false, error: 'empty' });
    const acciones = (Array.isArray(out.acciones) ? out.acciones : []).filter((a) => a && typeof a.tipo === 'string').slice(0, 10);
    return send(res, 200, { ok: true, model, respuesta, acciones });
  } catch {
    return send(res, 504, { ok: false, error: 'timeout' });
  }
};
