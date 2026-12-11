import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, openSync, writeFileSync, closeSync, fstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { identifyR2Code, makeR2Code, r2AccessRoster } from '../api/_r2-access.js';

const modes = ['--verify', '--provision'];
const mode = process.argv[2];
if (process.argv.length !== 3 || !modes.includes(mode)) throw new Error('Use --verify o --provision');
const secret = mode === '--verify' ? Buffer.alloc(32, 42).toString('base64url') : randomBytes(32).toString('base64url');
const entries = r2AccessRoster.map(r => ({ ...r, code: makeR2Code(secret, r) }));
if (!entries.length || new Set(entries.map(r => r.code)).size !== entries.length || entries.some(r => identifyR2Code(secret, r.code) !== r.id || identifyR2Code(secret, r.prefix))) throw new Error('No se pudo verificar el padrón R2');
if (mode === '--provision') {
  const dir = join(homedir(), '.hermes', 'private');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, 'black-ops-claves-r2.tsv');
  const fd = openSync(path, 'wx', 0o600);
  try {
    if ((fstatSync(fd).mode & 0o777) !== 0o600) throw new Error('Permisos privados no confirmados');
    writeFileSync(fd, 'Residente\tClave individual\n' + entries.map(r => `${r.name}\t${r.code}`).join('\n') + '\n');
    const result = spawnSync('vercel', ['env', 'add', 'BO_R2_ACCESS_SECRET', '--environment', 'production', '--type', 'secret', '--yes', '--project', 'black-ops', '--scope', 'mario-reyes-rodriguez'], { input: secret });
    if (result.status !== 0) throw new Error(`Vercel no confirmó el alta. No distribuir el archivo privado: ${path}`);
  } finally { closeSync(fd); }
  console.log(`${entries.length} claves individuales preparadas: ${path}`);
} else console.log(`${entries.length} asociaciones R2 verificadas con credenciales ficticias.`);
