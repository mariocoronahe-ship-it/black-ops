// Perfiles de Anfiteatro · Residentes Cirugía General HGR 72 (R1–R4, 2026-2027) + Coordinación (Dra. Hernández / Dr. Mario)

export const PERFIL_KEY = 'blackops:perfil';
export const BOOT_KEY = 'blackops:booted:v4';
const ALL = ['R1', 'R2', 'R3', 'R4'];

export const RESIDENTS_BY_GRADE = {
  R1: [
    { id: 'r1_sandra',   num: '101', name: 'Dra. Sandra Mariana Bras Santos',        short: 'Sandra Bras',      ini: 'SB', grade: 'R1', guardia: 'A', tema: '' },
    { id: 'r1_alan',     num: '102', name: 'Dr. Alan Salvador Herreras García',      short: 'Alan Herreras',    ini: 'AH', grade: 'R1', guardia: 'A', tema: '' },
    { id: 'r1_yanireth', num: '103', name: 'Dra. Yanireth Israde Osnaya',            short: 'Yanireth Israde',  ini: 'YI', grade: 'R1', guardia: 'B', tema: '' },
    { id: 'r1_angel',    num: '104', name: 'Dr. Ángel Abraham Martínez Valerio',     short: 'Ángel Martínez',   ini: 'AM', grade: 'R1', guardia: 'B', tema: '' },
    { id: 'r1_claudia',  num: '105', name: 'Dra. Claudia Samantha Ordóñez Carrillo', short: 'Claudia Ordóñez',  ini: 'CO', grade: 'R1', guardia: 'C', tema: '' },
    { id: 'r1_luis',     num: '106', name: 'Dr. Luis Ángel Rivera Gutiérrez',        short: 'Luis Rivera',      ini: 'LR', grade: 'R1', guardia: 'C', tema: '' },
    { id: 'r1_brenda',   num: '107', name: 'Dra. Brenda Berenice Sánchez González',  short: 'Brenda Sánchez',   ini: 'BS', grade: 'R1', guardia: 'D', tema: '' },
    { id: 'r1_jessica',  num: '108', name: 'Dra. Jessica Pamela Velasco García',      short: 'Jessica Velasco',  ini: 'JV', grade: 'R1', guardia: 'D', tema: '' },
  ],
  R2: [
    { id: 'angel_g',   num: '202', name: 'Dr. José Ángel González Juárez',         short: 'Ángel González',     ini: 'AG', grade: 'R2', guardia: 'A', tema: 'Quemaduras · Delgado · Fístulas' },
    { id: 'alejandro', num: '203', name: 'Dr. Alejandro López Monges',             short: 'Alejandro López',    ini: 'AJ', grade: 'R2', guardia: 'A', tema: 'Oncología · Estómago · Diverticular' },
    { id: 'jesus',     num: '204', name: 'Dr. Jesús Ortiz Ramírez',                short: 'Jesús Ortiz',        ini: 'JE', grade: 'R2', guardia: 'A', tema: 'Piel · Estómago · Recto' },
    { id: 'marco',     num: '205', name: 'Dr. Marco Aurelio Páez Mendo',           short: 'Marco Páez',         ini: 'MC', grade: 'R2', guardia: 'B', tema: 'Divertículos · Adherencias · Colon' },
    { id: 'dulce',     num: '206', name: 'Dra. Dulce Josselyne Pérez Alanís',      short: 'Dulce Pérez',        ini: 'DU', grade: 'R2', guardia: 'B', tema: 'Motilidad · Acidopéptica · Estomas' },
    { id: 'r2_mario',  num: '207', name: 'Dr. Mario Alberto Reyes Rodríguez',      short: 'Mario Reyes',        ini: 'MR', grade: 'R2', guardia: 'B', tema: 'Cáustica · Gástrico · Apendicitis · Recto' },
    { id: 'alina',     num: '208', name: 'Dra. Alina Nicte Zamora Lugo',           short: 'Alina Zamora',       ini: 'AL', grade: 'R2', guardia: 'B', tema: 'Oncología cutánea · Gástrico · Recto' },
    { id: 'luis',      num: '209', name: 'Dr. José Luis Barragán Martínez',        short: 'José Luis Barragán', ini: 'LU', grade: 'R2', guardia: 'C', tema: 'Pared · Fístulas · Colitis' },
    { id: 'delia',     num: '210', name: 'Dra. Alma Delia Flores Torres',          short: 'Alma Delia Flores',  ini: 'DE', grade: 'R2', guardia: 'C', tema: 'Esófago · Delgado · Colon' },
    { id: 'ulises',    num: '211', name: 'Dr. Ulises Hernández García',            short: 'Ulises Hernández',   ini: 'UL', grade: 'R2', guardia: 'C', tema: 'Hernia inguinal · Esófago · Colon' },
    { id: 'tiffany',   num: '212', name: 'Dra. Tiffany Adeyanira Quiroz Meléndez', short: 'Tiffany Quiroz',     ini: 'TI', grade: 'R2', guardia: 'D', tema: 'ERGE · Úlcera péptica · Hemorroides' },
    { id: 'isahy',     num: '213', name: 'Dr. Adrián Isahy Sandoval Anguiano',      short: 'Isahy Sandoval',     ini: 'IS', grade: 'R2', guardia: 'D', tema: 'Hernias ventrales · Delgado · Colon' },
    { id: 'diana',     num: '214', name: 'Dra. Diana Karen Tlapanco Enríquez',     short: 'Diana Tlapanco',     ini: 'DI', grade: 'R2', guardia: 'D', tema: 'Neoplasias · Delgado · Colon' },
  ],
  R3: [
    { id: 'r3_aisha',     num: '301', name: 'Dra. Aisha Shomara Abrajan Millán',        short: 'Aisha Abrajan',      ini: 'AA', grade: 'R3', guardia: 'A', tema: '' },
    { id: 'r3_enrique',   num: '302', name: 'Dr. Enrique Cipriano Luna',                short: 'Enrique Cipriano',   ini: 'EC', grade: 'R3', guardia: 'A', tema: '' },
    { id: 'r3_nelson',    num: '303', name: 'Dr. Nelson Cisneros Lucio',                short: 'Nelson Cisneros',    ini: 'NC', grade: 'R3', guardia: 'A', tema: '' },
    { id: 'r3_edgar',     num: '304', name: 'Dr. Edgar Andrés Franco Lira',             short: 'Edgar Franco',       ini: 'EF', grade: 'R3', guardia: 'A', tema: '' },
    { id: 'r3_valeria',   num: '305', name: 'Dra. Valeria Gallardo Lugo',               short: 'Valeria Gallardo',   ini: 'VG', grade: 'R3', guardia: 'B', tema: '' },
    { id: 'r3_andrea',    num: '306', name: 'Dra. Andrea Mejía Ortiz',                  short: 'Andrea Mejía',       ini: 'AM', grade: 'R3', guardia: 'B', tema: '' },
    { id: 'r3_lizbeth',   num: '307', name: 'Dra. Lizbeth Ortega Herrera',              short: 'Lizbeth Ortega',     ini: 'LO', grade: 'R3', guardia: 'B', tema: '' },
    { id: 'r3_daniela',   num: '308', name: 'Dra. Daniela Rodríguez Hernández',         short: 'Daniela Rodríguez',  ini: 'DR', grade: 'R3', guardia: 'C', tema: '' },
    { id: 'r3_ricardo',   num: '309', name: 'Dr. Ricardo Sánchez Tesillo',              short: 'Ricardo Sánchez',    ini: 'RS', grade: 'R3', guardia: 'C', tema: '' },
    { id: 'r3_giselle',   num: '310', name: 'Dra. Giselle Sánchez Venegas',             short: 'Giselle Sánchez',    ini: 'GS', grade: 'R3', guardia: 'D', tema: '' },
    { id: 'r3_raul',      num: '311', name: 'Dr. Raúl Terán Carbajal',                  short: 'Raúl Terán',         ini: 'RT', grade: 'R3', guardia: 'D', tema: '' },
    { id: 'r3_alejandra', num: '312', name: 'Dra. Alejandra Estefanía Viornery Olvera', short: 'Alejandra Viornery', ini: 'AV', grade: 'R3', guardia: 'D', tema: '' },
  ],
  R4: [
    { id: 'r4_valeria',   num: '401', name: 'Dra. Valeria Lizeth Hernández Peña',    short: 'Valeria Hernández', ini: 'VH', grade: 'R4', guardia: 'A', tema: '' },
    { id: 'r4_alejandra', num: '402', name: 'Dra. Alejandra Gudiño Rodríguez',       short: 'Alejandra Gudiño',  ini: 'AG', grade: 'R4', guardia: 'B', tema: '' },
    { id: 'r4_maresa',    num: '403', name: 'Dra. Maresa Ethieneth Hernández Orozco', short: 'Maresa Hernández', ini: 'MH', grade: 'R4', guardia: 'B', tema: '' },
    { id: 'r4_brenda',    num: '404', name: 'Dra. Brenda Areli Magdaleno Becerra',   short: 'Brenda Magdaleno',  ini: 'BM', grade: 'R4', guardia: 'B', tema: '' },
    { id: 'r4_porfirio',  num: '405', name: 'Dr. Porfirio Martínez Vargas',          short: 'Porfirio Martínez', ini: 'PM', grade: 'R4', guardia: 'C', tema: '' },
    { id: 'r4_oswaldo',   num: '406', name: 'Dr. Oswaldo Montúfar Villa',            short: 'Oswaldo Montúfar',  ini: 'OM', grade: 'R4', guardia: 'C', tema: '' },
    { id: 'r4_chantal',   num: '407', name: 'Dra. Chantal Guadalupe Nava Tenorio',   short: 'Chantal Nava',      ini: 'CN', grade: 'R4', guardia: 'D', tema: '' },
    { id: 'r4_sergio',    num: '408', name: 'Dr. Sergio Saldaña Peña',               short: 'Sergio Saldaña',    ini: 'SS', grade: 'R4', guardia: 'D', tema: '' },
  ],
};

export const R2_RESIDENTS = RESIDENTS_BY_GRADE.R2;

export const ALL_RESIDENTS = [
  ...RESIDENTS_BY_GRADE.R1,
  ...RESIDENTS_BY_GRADE.R2,
  ...RESIDENTS_BY_GRADE.R3,
  ...RESIDENTS_BY_GRADE.R4,
];

export const PROFILES = {
  ...Object.fromEntries(
    ALL_RESIDENTS.map((r) => [
      r.id,
      {
        id: r.id,
        code: r.id,
        num: r.num,
        name: r.name,
        title: r.name,
        short: r.short,
        ini: r.ini,
        grade: r.grade,
        guardia: r.guardia,
        tema: r.tema || '',
        owner: false,
        role: 'residente',
        grades: ALL,
        ciclo: r.grade,
        voice: null,
      },
    ])
  ),
  mario: { id: 'mario', code: '12', name: 'Dr. Mario', title: 'Dr. Mario (Control)', owner: true, role: 'adscrito', grades: ALL, ciclo: 'R2', voice: null },
  hernandez: { id: 'hernandez', code: '1234', name: 'Dra. Hernández', title: 'Dra. Araceli Hernández Vargas', owner: false, role: 'adscrito', grades: ALL, ciclo: 'Coordinación HGR 72', voice: null },
};

export const TESTERS = ALL_RESIDENTS.map((r) => r.id);
export const TESTER_RESET_EPOCH = 'blackops:reset:20261121-v1';

const getLS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const getSS = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };

export function wipeTestersLocalData() {
  try {
    localStorage.setItem(TESTER_RESET_EPOCH, '1');
  } catch {}
}

// ======================= MODOS DE PRUEBA (temporales) =======================
/* MODO DE PRUEBA (temporal): a estos residentes la opción correcta siempre les sale en A
   (las preguntas y las demás opciones sí se revuelven). Para apagarlo deja la lista vacía
   aquí y en TEST_ALWAYS_A de api/examen.js. */
export const TEST_ALWAYS_A = [];

/* MODO DE PRUEBA (apagado para examen real):
   - Salidas de pantalla y recargas SÍ cuentan y bloquean el examen en el celular.
   - Se exige navegador permitido (Safari en iPhone / Chrome en Android).
   - Elegir una tarjeta «EN USO» pide confirmación. */
export const TEST_MULTI_TAB = false;
// ===========================================================================

export const perfilId = () => {
  // Prioridad por pestaña (sessionStorage) para poder abrir un residente en una pestaña y a la Dra. Hernández en otra del mismo navegador
  const tabCur = getSS(PERFIL_KEY);
  if (tabCur && PROFILES[tabCur]) return tabCur;
  const cur = getLS(PERFIL_KEY) || getLS('calot:perfil');
  if (cur && PROFILES[cur]) return cur;
  return 'r2_mario';
};
export const perfil = () => PROFILES[perfilId()];
export const isOwner = () => Boolean(perfil().owner);
export const isAdscrito = () => {
  const tabRol = getSS('calot:rol');
  if (tabRol) return tabRol === 'adscrito';
  return perfil().role === 'adscrito';
};
/** Dispositivo o panel de la Dra. Hernández (consola, iframe incrustado): jamás reproduce audio de residentes (portal-audio/exam-lockdown). La voz guía docente (docente-voice.js) corre en su propio AudioContext. */
export const isDocenteSilentDevice = () => {
  try {
    if (document.documentElement.classList.contains('is-embed')) return true;
    if (/^#\/?adscrito/i.test(location.hash || '')) return true;
  } catch {}
  return perfilId() === 'hernandez';
};
export const canSee = (grade) => !grade || perfil().grades.includes(grade);
export const topGrade = () => perfil().grades[perfil().grades.length - 1];
export const allowedYear = (y) => (canSee(y) ? y : topGrade());

export function profileByCode(code) {
  const c = String(code || '').trim().toLowerCase();
  return Object.values(PROFILES).find((p) => p.code === c) || null;
}

export function setPerfil(id) {
  const isAds = PROFILES[id]?.role === 'adscrito';
  try {
    sessionStorage.setItem(PERFIL_KEY, id);
    sessionStorage.setItem('calot:rol', isAds ? 'adscrito' : 'residente');
    // Al entrar, el panel docente abre siempre en «Módulos» (Examen en vivo / Expediente)
    sessionStorage.removeItem('bo:panel-mode');
  } catch {}
  try {
    localStorage.setItem(PERFIL_KEY, id);
    localStorage.setItem('calot:rol', isAds ? 'adscrito' : 'residente');
  } catch {}
}

export function markBody() {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.dataset.perfil = perfilId();
  document.body.dataset.owner = isOwner() ? '1' : '0';
  document.body.dataset.rol = isAdscrito() ? 'adscrito' : 'residente';
}

/** «Dra. Diana» / «Dr. Luis»: usa el título correcto del residente (como en las tarjetas). */
export function doctorTitle(rawName) {
  const raw = String(rawName || '').trim();
  if (/^dra?\.\s/i.test(raw)) return raw;
  const low = raw.toLowerCase();
  const match = ALL_RESIDENTS.find(
    (r) =>
      r.id === low ||
      r.short.toLowerCase() === low ||
      r.name.toLowerCase().replace(/^dra?\.\s*/, '') === low
  );
  if (match) return match.name;
  const me = PROFILES[perfilId()];
  if (me && (!raw || raw.toLowerCase() === String(me.short || '').toLowerCase())) return me.name;
  return raw ? `Dr. ${raw}` : (me?.name || 'Dr. Residente');
}

// ======================= Datos editados por la Dra. (nombre, guardia, tema, exposición) =======================
// Llegan del servidor (GET /api/examen → roster) y se guardan en caché para que el selector
// muestre los cambios aunque no haya señal. Se aplican sobre los mismos objetos (residentes y perfiles).
export const ROSTER_KEY = 'bo:roster:v1';
const BASE_ROSTER = Object.fromEntries(ALL_RESIDENTS.map((r) => [r.id, { name: r.name, short: r.short, ini: r.ini, guardia: r.guardia, tema: r.tema || '', expone: '', exponeTema: '' }]));
let rosterSig = '';

export function applyRoster(map, { save = true } = {}) {
  const m = map && typeof map === 'object' ? map : {};
  const sig = JSON.stringify(m);
  if (sig === rosterSig) return false;
  rosterSig = sig;
  for (const r of ALL_RESIDENTS) {
    const merged = { ...BASE_ROSTER[r.id], ...(m[r.id] || {}) };
    Object.assign(r, merged);
    if (PROFILES[r.id]) Object.assign(PROFILES[r.id], merged, { title: merged.name });
  }
  if (save) { try { localStorage.setItem(ROSTER_KEY, sig); } catch {} }
  try { window.dispatchEvent(new CustomEvent('bo:roster')); } catch {}
  return true;
}

export const baseRoster = (id) => BASE_ROSTER[id] || null;

try {
  const cached = localStorage.getItem(ROSTER_KEY);
  if (cached) applyRoster(JSON.parse(cached), { save: false });
} catch {}
