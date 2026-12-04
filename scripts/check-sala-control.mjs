import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const visualFiles = [
  'js/fx/boot.js', 'js/views/espera.js', 'js/fx/docente-entry.js', 'js/views/adscrito.js',
  'js/views/adscrito-dashboard.js', 'js/fx/exam-lockdown.js', 'js/fx/exam-review.js', 'styles/negatoscopio.css',
];
const findings = [];
const checkLines = (file, rules) => read(file).split('\n').forEach((line, index) => {
  for (const [pattern, rule] of rules) {
    if (pattern.test(line)) findings.push(`${file}:${index + 1} · ${rule}`);
  }
});

for (const file of visualFiles) checkLines(file, [
  [/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{23F0}-\u{23FF}◆★]/u, 'iconografía'],
  [/<svg\b|NX_XRAY|bo-takeover-canvas|calot-hero\.png|bo-ret-ring|bo-dentry-ring|bo-dentry-hud|hud(?:Spectrum|Wave|Ekg|Spark)\(|bo-hcard-(?:streak|tiles)|EXP · R2-|function donut\(|playCalotEvaluation\(|\bicon\('/, 'recurso visual anterior'],
]);
const audioFile = 'js/fx/bo-sfx.js';
checkLines(audioFile, [[/['"](?:square|glitch)['"]|highpass/, 'audio estridente']]);
if (!/function boSfx\([^)]*\)\s*{\s*if \(muted\(\)/.test(read(audioFile))) findings.push(`${audioFile} · falta control de silencio`);
const csv = read('js/views/adscrito.js').split('function downloadCSV(')[1]?.split('\n}')[0] || '';
if (!/r\.grade/.test(csv) || /^\s*'R2',/m.test(csv)) findings.push('js/views/adscrito.js · grado del CSV');

function walk(directory) {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const name = join(directory, entry.name);
    return entry.isDirectory() ? walk(name) : [name];
  });
}
const modules = walk('js').filter((file) => file.endsWith('.js'));
const modulesDirectory = join(root, 'js') + sep;
for (const file of ['index.html', 'mockups/estetica.html', ...modules]) {
  read(file).split('\n').forEach((line, index) => {
    for (const entry of line.matchAll(/['"]((?:\.\.?\/|js\/)[\w./-]+\.js)(?:\?v=([\w.-]+))?['"]/g)) {
      const target = resolve(root, dirname(file), entry[1]);
      if (target.startsWith(modulesDirectory) && entry[2] !== '20261208a') {
        findings.push(`${file}:${index + 1} · versión de ${entry[1]}`);
      }
    }
  });
}
const checkedJs = new Set(['js/main.js', ...visualFiles.filter((f) => f.endsWith('.js')), audioFile, 'js/fx/nx-room.js', 'js/fx/nx-transition.js']);
for (const file of checkedJs) {
  const result = spawnSync(process.execPath, ['--check', join(root, file)], { encoding: 'utf8', cwd: dirname(join(root, file)) });
  if (result.status !== 0) findings.push(`${file} · ${result.stderr || 'falló node --check'}`);
}

if (findings.length) {
  console.error(findings.join('\n'));
  process.exitCode = 1;
} else console.log('OK · 0 hallazgos en Sala de Control');
