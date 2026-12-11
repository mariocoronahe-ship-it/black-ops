/* Datos de ejemplo compartidos por las 5 maquetas (no son datos reales) */
window.ANF = {
  exam: { grade: 'R2', topic: 'Abdomen agudo', total: 8, minutes: 20, left: '07:42' },
  grades: [
    { g: 'R1', name: 'Primer año', n: 8 },
    { g: 'R2', name: 'Segundo año', n: 13 },
    { g: 'R3', name: 'Tercer año', n: 12 },
    { g: 'R4', name: 'Cuarto año', n: 8 },
  ],
  // st: sala | exam | done | alert
  residents: [
    { ini: 'MR', name: 'Mario Reyes', st: 'exam', ans: 6, grade: null },
    { ini: 'AZ', name: 'Alina Zamora', st: 'done', ans: 8, grade: 7.5 },
    { ini: 'LR', name: 'Luis Rivera', st: 'alert', ans: 4, grade: null, exits: 2 },
    { ini: 'DP', name: 'Dulce Pérez', st: 'sala', ans: 0, grade: null },
    { ini: 'MP', name: 'Marco Páez', st: 'done', ans: 8, grade: 7.5 },
    { ini: 'JO', name: 'Jesús Ortiz', st: 'exam', ans: 3, grade: null },
    { ini: 'TQ', name: 'Tiffany Quiroz', st: 'done', ans: 8, grade: 6.3 },
    { ini: 'ÁG', name: 'Ángel González', st: 'exam', ans: 7, grade: null },
  ],
  results: {
    avg: 7.0, pass: 100, delivered: '13/13', top: { name: 'Alina Zamora', grade: 7.5 },
    ranking: [
      ['Alina Zamora', 7.5], ['Marco Páez', 7.5], ['Ángel González', 7.5], ['Mario Reyes', 7.0],
      ['Jesús Ortiz', 7.0], ['Dulce Pérez', 6.9], ['Luis Rivera', 6.3], ['Tiffany Quiroz', 6.3],
    ],
    worst: { q: 'Signo de Rovsing: ¿qué indica?', ok: 31 },
    bands: { high: 0, mid: 13, low: 0 },
  },
  ST: { sala: 'En sala', exam: 'Contestando', done: 'Entregó', alert: 'Salió de pantalla' },
};

/* Selector de pantallas común: botones [data-screen] muestran la sección [data-view] */
window.anfScreens = function (onShow) {
  const fix = document.createElement('style');
  fix.textContent = '[hidden]{display:none!important}';
  document.head.appendChild(fix);
  const btns = document.querySelectorAll('[data-screen]');
  const show = (id) => {
    document.querySelectorAll('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== id; });
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.screen === id)));
    document.body.dataset.screen = id;
    onShow && onShow(id);
  };
  btns.forEach((b) => b.addEventListener('click', () => show(b.dataset.screen)));
  show(new URLSearchParams(location.search).get('s') || 'portada');
};
