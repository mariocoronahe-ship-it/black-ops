/* Programa operativo de Cirugía General HGR 72, ciclo marzo 2026 – febrero 2027
   («PROGRAMA RESIDENTES CIRUGIA 2026-2027.pdf», págs. 35–45).
   Fuera del rol, por indicación del servicio: Brenda y Jessica (R1, baja),
   José Ángel González y Diana (R2, en La Quebrada) y José Ángel Contreras (R2).
   La letra de guardia es la vigente (rol de noviembre 2026) cuando difiere del
   programa: tras las bajas se reacomodaron las letras. */

export const CICLO = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02'];

const CG = 'CG HGR 72';
const CG76 = 'CG HGR 76';
const CAMPO = 'Rotación de campo';
const C6 = Array(6).fill(CAMPO);

// rot: un lugar por mes del ciclo (marzo → febrero). vac: 'AAAA-MM|quincena'.
export const RESIDENTES = [
  // ---------- R1 ----------
  { nombre: 'Sandra', completo: 'Sandra Mariana Bras Santos', grado: 'R1', guardia: 'A', sector: 5,
    rot: ['Piso', 'Piso', 'UCI', 'Neurocirugía', 'Piso', 'Piso', 'Urgencias', 'Piso', 'Electiva', 'Piso', 'Piso', 'Urgencias'], vac: ['2026-04|1', '2026-10|1'] },
  { nombre: 'Alan', completo: 'Alan Salvador Herreras García', grado: 'R1', guardia: 'D', sector: 1,
    rot: ['Urgencias', 'Piso', 'Piso', 'UCI', 'Electiva', 'Piso', 'Piso', 'Urgencias', 'Piso', 'Neurocirugía', 'Piso', 'Piso'], vac: ['2026-04|2', '2026-10|2'] },
  { nombre: 'Yanireth', completo: 'Yanireth Israde Osnaya', grado: 'R1', guardia: 'B', sector: 2,
    rot: ['Piso', 'Neurocirugía', 'Piso', 'Piso', 'UCI', 'Electiva', 'Piso', 'Piso', 'Urgencias', 'Piso', 'Urgencias', 'Piso'], vac: ['2026-05|1', '2026-11|1'] },
  { nombre: 'Abraham', completo: 'Ángel Abraham Martínez Valerio', grado: 'R1', guardia: 'B', sector: 2,
    rot: ['Piso', 'Piso', 'Urgencias', 'Piso', 'Piso', 'UCI', 'Electiva', 'Piso', 'Piso', 'Urgencias', 'Piso', 'Neurocirugía'], vac: ['2026-05|2', '2026-11|2'] },
  { nombre: 'Samantha', completo: 'Claudia Samantha Ordóñez Carrillo', grado: 'R1', guardia: 'C', sector: 4,
    rot: ['Electiva', 'Piso', 'Piso', 'Urgencias', 'Piso', 'Piso', 'UCI', 'Electiva', 'Piso', 'Piso', 'Neurocirugía', 'Piso'], vac: ['2026-06|1', '2026-12|1'] },
  { nombre: 'Luis', completo: 'Luis Ángel Rivera Gutiérrez', grado: 'R1', guardia: 'D', sector: 3,
    rot: ['Piso', 'Electiva', 'Piso', 'Piso', 'Urgencias', 'Piso', 'Piso', 'UCI', 'Neurocirugía', 'Piso', 'Piso', 'Electiva'], vac: ['2026-07|1', '2027-01|1'] },
  // ---------- R2 ----------
  { nombre: 'Alejandro', completo: 'Alejandro López Monges', grado: 'R2', guardia: 'A',
    rot: ['Onco', CG, 'Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma', CG, 'Urología', 'HGZ 57', 'Sarcomas', CG], vac: ['2026-04|1', '2026-10|1'] },
  { nombre: 'Jesús', completo: 'Jesús Ortiz Ramírez', grado: 'R2', guardia: 'D',
    rot: [CG, 'Onco', CG, 'Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma', CG, 'Urología', 'HGZ 57', 'Sarcomas'], vac: ['2026-05|1', '2026-11|1'] },
  { nombre: 'Marco', completo: 'Marco Aurelio Páez Mendo', grado: 'R2', guardia: 'B',
    rot: ['Sarcomas', CG, 'Onco', CG, 'Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma', CG, 'Urología', 'HGZ 57'], vac: ['2026-06|1', '2026-12|1'] },
  { nombre: 'Dulce', completo: 'Dulce Josselyne Pérez Alanis', grado: 'R2', guardia: 'B',
    rot: ['HGZ 57', 'Sarcomas', CG, 'Onco', CG, 'Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma', CG, 'Urología'], vac: ['2026-07|1', '2027-01|1'] },
  { nombre: 'Mario', completo: 'Mario Alberto Reyes Rodríguez', grado: 'R2', guardia: 'B',
    rot: ['Urología', 'HGZ 57', 'Sarcomas', CG, 'Onco', CG, 'Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma', CG], vac: ['2026-08|1', '2027-02|1'] },
  { nombre: 'Alina', completo: 'Alina Nicte Zamora Lugo', grado: 'R2', guardia: 'B',
    rot: [CG, 'Urología', 'HGZ 57', 'Sarcomas', CG, 'Onco', CG, 'Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma'], vac: ['2026-03|2', '2026-09|2'] },
  { nombre: 'Luis Barragán', completo: 'José Luis Barragán Martínez', grado: 'R2', guardia: 'A',
    rot: ['Trauma', 'UCI', 'Urología', 'HGZ 57', 'Sarcomas', CG, 'Onco', CG, 'Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza'], vac: ['2026-04|2', '2026-10|2'] },
  { nombre: 'Alma', completo: 'Alma Delia Flores Torres', grado: 'R2', guardia: 'C',
    rot: ['Colon Raza', 'Trauma', CG, 'Urología', 'HGZ 57', 'Sarcomas', CG, 'Onco', 'UCI', 'Plástica', 'Cirugía Pediátrica', 'UMA 199'], vac: ['2026-05|2', '2026-11|2'] },
  { nombre: 'Ulises', completo: 'Ulises Hernández García', grado: 'R2', guardia: 'C',
    rot: ['UMA 199', 'Colon Raza', 'Trauma', CG, 'Urología', 'HGZ 57', 'Sarcomas', CG, 'Onco', CG, 'Plástica', 'Cirugía Pediátrica'], vac: ['2026-06|2', '2026-12|2'] },
  { nombre: 'Tiffany', completo: 'Tiffany Adeyanira Quiroz Meléndez', grado: 'R2', guardia: 'B',
    rot: ['Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma', CG, 'Urología', 'HGZ 57', 'Sarcomas', CG, 'Onco', 'UCI', 'Plástica'], vac: ['2026-07|2', '2027-01|2'] },
  { nombre: 'Isahy', completo: 'Adrián Isahy Sandoval Anguiano', grado: 'R2', guardia: 'D',
    rot: ['Plástica', 'Cirugía Pediátrica', 'UMA 199', 'Colon Raza', 'Trauma', CG, 'Urología', 'HGZ 57', 'Sarcomas', CG, 'Onco', 'UCI'], vac: ['2026-08|2', '2027-02|2'] },
  // ---------- R3 ----------
  { nombre: 'Aisha', completo: 'Aisha Shomara Abrajan Millán', grado: 'R3', guardia: 'A',
    rot: [CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax', CG, CG, CG76, 'Angiología', CG, 'Onco', 'TyO'], vac: ['2026-03|2', '2026-09|1'] },
  { nombre: 'Cipriano', completo: 'Enrique Cipriano Luna', grado: 'R3', guardia: 'A',
    rot: ['TyO', CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax', CG, CG, CG76, 'Angiología', CG, 'Onco'], vac: ['2026-04|1', '2026-10|1'] },
  { nombre: 'Nelson', completo: 'Nelson Cisneros Lucio', grado: 'R3', guardia: 'C',
    rot: ['Onco', 'TyO', CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax', CG, CG, CG76, 'Angiología', CG], vac: ['2026-05|1', '2026-11|1'] },
  { nombre: 'Edgar', completo: 'Edgar Andrés Franco Lira', grado: 'R3', guardia: 'A',
    rot: [CG, 'Onco', 'TyO', CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax', CG, CG, CG76, 'Angiología'], vac: ['2026-03|1', '2026-09|2'] },
  { nombre: 'Vale', completo: 'Valeria Gallardo Lugo', grado: 'R3', guardia: 'B',
    rot: ['Angiología', CG, 'Onco', 'TyO', CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax', CG, CG, CG76], vac: ['2026-07|1', '2027-01|1'] },
  { nombre: 'Andrea', completo: 'Andrea Mejía Ortiz', grado: 'R3', guardia: 'B',
    rot: [CG76, 'Angiología', CG, 'Onco', 'TyO', CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax', CG, CG], vac: ['2026-05|2', '2026-11|2'] },
  { nombre: 'Liz', completo: 'Lizbeth Ortega Herrera', grado: 'R3', guardia: 'B',
    rot: [CG, CG76, 'Angiología', CG, 'Onco', 'TyO', CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax', CG], vac: ['2026-06|1', '2026-12|1'] },
  { nombre: 'Daniela', completo: 'Daniela Rodríguez Hernández', grado: 'R3', guardia: 'C',
    rot: [CG, CG, CG76, 'Angiología', CG, 'Onco', 'TyO', CG, 'Ginecología', 'Plástica', CG, 'Cardiotórax'], vac: ['2026-04|1', '2026-10|1'] },
  { nombre: 'Tesillo', completo: 'Ricardo Sánchez Tesillo', grado: 'R3', guardia: 'C',
    rot: ['Cardiotórax', CG, CG, CG76, 'Angiología', CG, 'Onco', 'TyO', CG, 'Ginecología', 'Plástica', CG], vac: ['2026-05|1', '2026-11|1'] },
  { nombre: 'Darinka', completo: 'Giselle Sánchez Venegas', grado: 'R3', guardia: 'D',
    rot: [CG, 'Cardiotórax', CG, CG, CG76, 'Angiología', CG, 'Onco', 'TyO', CG, 'Ginecología', 'Plástica'], vac: ['2026-06|2', '2026-12|2'] },
  { nombre: 'Terán', completo: 'Raúl Terán Carbajal', grado: 'R3', guardia: 'D',
    rot: ['Plástica', CG, 'Cardiotórax', CG, CG, CG76, 'Angiología', CG, 'Onco', 'TyO', CG, 'Ginecología'], vac: ['2026-07|2', '2027-01|2'] },
  { nombre: 'Fanny', completo: 'Alejandra Estefanía Viornery Olvera', grado: 'R3', guardia: 'D',
    rot: ['Ginecología', 'Plástica', CG, 'Cardiotórax', CG, CG, CG76, 'Angiología', CG, 'Onco', 'TyO', CG], vac: ['2026-08|1', '2027-02|1'] },
  // ---------- R4 (la mitad está en rotación de campo cada semestre) ----------
  { nombre: 'Alejandra', completo: 'Alejandra Gudiño Rodríguez', grado: 'R4', guardia: 'B',
    rot: [CG, 'Trasplantes', 'Angiología', 'Coloprocto', CG, CG, ...C6], vac: ['2026-07|1', '2026-12|1'] },
  { nombre: 'Sergio', completo: 'Sergio Saldaña Peña', grado: 'R4', guardia: 'D',
    rot: [CG, CG, 'Trasplantes', 'Angiología', 'Coloprocto', CG, ...C6], vac: ['2026-08|1', '2027-01|1'] },
  { nombre: 'Valeria H.', completo: 'Valeria Lizeth Hernández Peña', grado: 'R4', guardia: 'A',
    rot: [CG, CG, 'Angiología', 'Trasplantes', 'Angiología', 'Coloprocto', ...C6], vac: ['2026-04|2', '2026-09|2'] },
  { nombre: 'Maresa', completo: 'Maresa Ethieneth Hernández Orozco', grado: 'R4', guardia: 'B',
    rot: ['Angiología', 'Coloprocto', CG, CG, 'Angiología', 'Trasplantes', ...C6], vac: ['2026-06|1', '2026-11|1'] },
  { nombre: 'Oswaldo', completo: 'Oswaldo Montúfar Villa', grado: 'R4', guardia: 'C',
    rot: ['Trasplantes', 'Angiología', 'Coloprocto', CG, CG, 'Angiología', ...C6], vac: ['2026-07|1', '2026-12|1'] },
  { nombre: 'Areli', completo: 'Brenda Areli Magdaleno Becerra', grado: 'R4', guardia: 'B',
    rot: [...C6, 'Coloprocto', CG, CG, CG, 'Trasplantes', 'Angiología'], vac: ['2026-05|1', '2026-10|1'] },
  { nombre: 'Porfirio', completo: 'Porfirio Martínez Vargas', grado: 'R4', guardia: 'C',
    rot: [...C6, 'Angiología', 'Coloprocto', CG, CG, CG, 'Trasplantes'], vac: ['2026-06|1', '2026-11|1'] },
  { nombre: 'Chantal', completo: 'Chantal Guadalupe Nava Tenorio', grado: 'R4', guardia: 'D',
    rot: [...C6, 'Angiología', 'Trasplantes', 'Angiología', 'Coloprocto', CG, CG], vac: ['2026-08|2', '2027-01|2'] },
];

export const NO_CUENTAN = [
  'Brenda (R1, baja)', 'Jessica (R1, baja)',
  'José Ángel González (R2, La Quebrada)', 'Diana (R2, La Quebrada)', 'José Ángel Contreras (R2)',
];

const NOTAS = [
  'Rotaciones y vacaciones según el programa operativo 2026-2027.',
  'Si falta el R1 de un sector, lo cubre un R2 de piso o el R1 de Urgencias o Electiva.',
  'Los R3 que están en Oncología no hacen guardias; los R2 en Oncología sí.',
  `No cuentan: ${NO_CUENTAN.join(', ')}.`,
];

// Dónde queda cada quien ese mes, en el vocabulario del generador
function lugarDe(grado, rot) {
  if (grado === 'R2' && rot === CG) return 'Piso'; // R2 en Cirugía General = comodín de piso
  return rot;
}

/** Arma la configuración del rol de un mes a partir del programa (null si está fuera del ciclo). */
export function cfgDelPrograma(mes) {
  const i = CICLO.indexOf(mes);
  if (i < 0) return null;
  const piso = RESIDENTES.map((r) => {
    const lugar = lugarDe(r.grado, r.rot[i]);
    const v = r.vac.find((x) => x.startsWith(`${mes}|`));
    return {
      nombre: r.nombre, grado: r.grado, guardia: r.guardia,
      vac: v ? v.slice(-1) : null,
      lugar,
      sector: r.grado === 'R1' && lugar === 'Piso' ? (r.sector ?? null) : null,
    };
  });
  // Noches de R3 (respaldo; el generador las recalcula con nocheAuto): los que están en Cirugía General del 72
  const nocheR3 = { A: [], B: [], C: [], D: [] };
  for (const p of piso) if (p.grado === 'R3' && p.lugar === CG && p.guardia) nocheR3[p.guardia].push(p.nombre);
  return { mes, fuente: 'programa', nocheAuto: true, piso, nocheR3, notas: NOTAS };
}
