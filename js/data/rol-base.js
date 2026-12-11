/* Rol real de noviembre 2026 (Excel «ROL DE RESIDENTES (NOVIEMBRE 2026)»).
   Es la base para proponer el rol del mes siguiente. Los nombres van como los
   escribe el servicio; la Dra. los ajusta en la pestaña «Rol del mes». */

// Ciclo de guardias: el lunes 2 de noviembre de 2026 estuvo de guardia la D;
// cada día avanza una letra (A → B → C → D) sin importar el fin de semana.
// Confirmado por el servicio: manda este calendario (el del programa operativo va un día corrido).
export const ANCLA = { fecha: '2026-11-02', letra: 'D' };
export const LETRAS = ['A', 'B', 'C', 'D'];

export const SECTORES = [
  { id: 1, camas: '401-415' },
  { id: 2, camas: '416-430' },
  { id: 3, camas: '431-445' },
  { id: 4, camas: '446-460' },
  { id: 5, camas: '460-472', nota: 'P' },
];

// En piso de Cirugía General. vac: '1' = primera quincena, '2' = segunda quincena.
// lugar: 'Piso' cubre sector; otro texto = con quién o dónde está ese mes.
export const ROL_NOV_2026 = {
  mes: '2026-11',
  piso: [
    { nombre: 'Sandra', grado: 'R1', guardia: 'A', vac: null, lugar: 'Piso', sector: 5 },
    { nombre: 'Alan', grado: 'R1', guardia: 'D', vac: null, lugar: 'Piso', sector: 1 },
    { nombre: 'Abraham', grado: 'R1', guardia: 'B', vac: '2', lugar: 'Piso', sector: 2 },
    { nombre: 'Samantha', grado: 'R1', guardia: 'C', vac: null, lugar: 'Piso', sector: 4 },
    { nombre: 'Luis', grado: 'R1', guardia: 'D', vac: null, lugar: 'Piso', sector: 3 },
    { nombre: 'Yanireth', grado: 'R1', guardia: 'B', vac: '1', lugar: 'Piso', sector: 2 },
    { nombre: 'Luis Barragán', grado: 'R2', guardia: 'A', vac: null, lugar: 'Piso', sector: null },
    { nombre: 'Tiffany', grado: 'R2', guardia: 'B', vac: '2', lugar: 'Piso', sector: null },
    { nombre: 'Ulises', grado: 'R2', guardia: 'C', vac: null, lugar: 'Onco', sector: null },
    { nombre: 'Jesús', grado: 'R2', guardia: 'D', vac: '1', lugar: 'Piso', sector: null },
    { nombre: 'Fanny', alias: 'Viornery', grado: 'R3', guardia: 'A', vac: null, lugar: 'Dra. Lima / Dra. Gina', sector: null },
    { nombre: 'Liz', grado: 'R3', guardia: 'B', vac: null, lugar: 'Dr. Casasola', sector: null },
    { nombre: 'Nelson', grado: 'R3', guardia: 'B', vac: '1', lugar: 'Dra. Magali', sector: null },
    { nombre: 'Tesillo', grado: 'R3', guardia: 'C', vac: '2', lugar: 'Dra. Hernández', sector: null },
    { nombre: 'Edgar', grado: 'R3', guardia: 'D', vac: null, lugar: 'Dra. Contreras', sector: null },
    { nombre: 'Porfirio', grado: 'R4', guardia: null, vac: '1', lugar: 'Dr. Zarco / Dr. Mares', sector: null },
    { nombre: 'Areli', grado: 'R4', guardia: null, vac: null, lugar: 'Dr. Ovando', sector: null },
  ],
  // Fuera del servicio ese mes (cubreFin: cubre el programa matutino de fin de semana)
  rotaciones: [
    { nombre: 'Alma', grado: 'R2', lugar: 'UCI' },
    { nombre: 'Mario', grado: 'R2', lugar: 'UMAA', cubreFin: true },
    { nombre: 'Alina', grado: 'R2', lugar: 'Pediatría' },
    { nombre: 'Dulce', grado: 'R2', lugar: 'Onco Siglo XXI' },
    { nombre: 'Isahy', grado: 'R2', lugar: 'Sarcomas' },
    { nombre: 'Alejandro', grado: 'R2', lugar: 'Urología' },
    { nombre: 'Marco', grado: 'R2', lugar: 'Trauma' },
    { nombre: 'Terán', grado: 'R3', lugar: 'Onco' },
    { nombre: 'Daniela', grado: 'R3', lugar: 'GyO', cubreFin: true },
    { nombre: 'Darinka', grado: 'R3', lugar: 'TyO (Mag)' },
    { nombre: 'Aisha', grado: 'R3', lugar: 'Angio Siglo XXI', cubreFin: true },
    { nombre: 'Cipriano', grado: 'R3', lugar: 'HGZ 76' },
    { nombre: 'Vale', grado: 'R3', lugar: 'Cardiotórax' },
    { nombre: 'Chantal', grado: 'R4', lugar: 'Angiología' },
    { nombre: 'Alejandra', grado: 'R4', lugar: 'Coloprocto 72' },
  ],
  // No cuentan para el rol: bajas y residentes en La Quebrada
  noCuentan: [
    { nombre: 'Brenda', grado: 'R1', motivo: 'baja' },
    { nombre: 'Jessica', grado: 'R1', motivo: 'baja' },
    { nombre: 'Ángel González', grado: 'R2', motivo: 'La Quebrada' },
    { nombre: 'Diana', grado: 'R2', motivo: 'La Quebrada' },
  ],
  // Guardia nocturna de R3 según la letra del día (dos nombres = se reparten por quincena)
  nocheR3: { A: ['Edgar'], B: ['Liz'], C: ['Tesillo', 'Nelson'], D: ['Fanny'] },
  notas: [
    'Los R3 que están en Oncología no hacen guardias; los R2 en Oncología sí.',
    'Fanny y Viornery son la misma persona (R3).',
    'El programa vespertino lo cubre la pre-preguardia de R1, R2 y R3.',
    'El programa matutino de fin de semana lo cubren los residentes de UMAA, GyO, Angiología Siglo XXI y Angiología 72.',
  ],
};
