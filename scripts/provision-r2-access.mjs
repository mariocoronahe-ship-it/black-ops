import { randomBytes, randomInt } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, openSync, writeFileSync, closeSync, fstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { identifyR2Pin, parseR2PinConfig, r2AccessRoster, r2PinDigest } from '../api/_r2-access.js';

const modes = ['--verify', '--provision'];
const mode = process.argv[2];
if (process.argv.length !== 3 || !modes.includes(mode)) throw new Error('Use --verify o --provision');
const key = mode === '--verify' ? Buffer.alloc(32, 42).toString('base64url') : randomBytes(32).toString('base64url');
const used = new Set();
const entries = r2AccessRoster.map((r, i) => {
  let pin;
  do { pin = String(mode === '--verify' ? 100000 + i : randomInt(100000, 1000000)); } while (used.has(pin));
  used.add(pin);
  return { ...r, pin };
});
const payload = JSON.stringify({ key, verifiers: entries.map(r => [r.id, r2PinDigest(key, r.pin)]) });
const config = parseR2PinConfig(payload);
if (!config || !entries.length || entries.some(r => identifyR2Pin(config, r.pin) !== r.id)) throw new Error('No se pudo verificar el padrón R2');
if (mode === '--provision') {
  const dir = join(homedir(), '.hermes', 'private');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, 'black-ops-pines-r2-definitivos.tsv');
  const fd = openSync(path, 'wx', 0o600);
  try {
    if ((fstatSync(fd).mode & 0o777) !== 0o600) throw new Error('Permisos privados no confirmados');
    writeFileSync(fd, 'Residente\tPIN de seis dígitos\n' + entries.map(r => `${r.name}\t${r.pin}`).join('\n') + '\n');
    const result = spawnSync('vercel', ['env', 'add', 'BO_R2_PIN_CONFIG', '--environment', 'production', '--type', 'secret', '--yes', '--project', 'black-ops', '--scope', 'mario-reyes-rodriguez'], { input: payload });
    if (result.status !== 0) throw new Error(`Vercel no confirmó el alta. No distribuir el archivo privado: ${path}`);
  } finally { closeSync(fd); }
  console.log(`${entries.length} PIN individuales preparados: ${path}`);
} else console.log(`${entries.length} asociaciones R2 verificadas con credenciales ficticias.`);
