import { createHmac, timingSafeEqual } from 'node:crypto';
import { RESIDENTS_BY_GRADE } from '../js/perfil.js';

const initial = (name) => name.replace(/^Dra?\.\s+/i, '').normalize('NFD').replace(/\p{Diacritic}/gu, '').charAt(0).toUpperCase();
export const r2AccessRoster = Object.freeze(RESIDENTS_BY_GRADE.R2.map(({ id, num, name }) => Object.freeze({ id, name, prefix: `${num}-${initial(name)}` })));
if (new Set(r2AccessRoster.map(r => r.prefix)).size !== r2AccessRoster.length || new Set(r2AccessRoster.map(r => r.id)).size !== r2AccessRoster.length || r2AccessRoster.some(r => !/^2\d{2}-[A-Z]$/.test(r.prefix))) throw new Error('invalid_r2_access_roster');

export const validR2AccessSecret = (secret) => typeof secret === 'string' && /^[A-Za-z0-9_-]{43}$/.test(secret);
export function makeR2Code(secret, { id, prefix }) {
  if (!validR2AccessSecret(secret)) throw new Error('invalid_r2_access_configuration');
  const suffix = createHmac('sha256', secret).update(`blackops:r2:login:v1:${id}:${prefix}`).digest().subarray(0, 24).toString('base64url');
  return `${prefix}-${suffix}`;
}
export function identifyR2Code(secret, code) {
  if (!validR2AccessSecret(secret) || typeof code !== 'string' || !/^2\d{2}-[A-Z]-[A-Za-z0-9_-]{32}$/.test(code)) return null;
  const resident = r2AccessRoster.find(r => r.prefix === code.slice(0, 5));
  return resident && timingSafeEqual(Buffer.from(code), Buffer.from(makeR2Code(secret, resident))) ? resident.id : null;
}
