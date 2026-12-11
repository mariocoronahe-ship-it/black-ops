import { createHmac, timingSafeEqual } from 'node:crypto';
import { RESIDENTS_BY_GRADE } from '../js/perfil.js';

export const r2AccessRoster = Object.freeze(RESIDENTS_BY_GRADE.R2.map(({ id, name }) => Object.freeze({ id, name })));
const secretPattern = /^[A-Za-z0-9_-]{43}$/;
export const isR2Pin = (pin) => typeof pin === 'string' && /^\d{6}$/.test(pin);
export const r2PinDigest = (key, pin) => createHmac('sha256', key).update(`blackops:r2:pin:v1:${pin}`).digest('base64url');
export function parseR2PinConfig(value) {
  try {
    const config = JSON.parse(value);
    if (!secretPattern.test(config?.key) || typeof config.key !== 'string' || !Array.isArray(config.verifiers)) return null;
    const seen = new Set();
    for (const [id, digest] of config.verifiers) {
      if (!r2AccessRoster.some(r => r.id === id) || typeof digest !== 'string' || !secretPattern.test(digest) || seen.has(id)) return null;
      seen.add(id);
    }
    if (seen.size !== r2AccessRoster.length || new Set(config.verifiers.map(([, v]) => v)).size !== seen.size) return null;
    return config;
  } catch { return null; }
}
export function identifyR2Pin(config, pin) {
  if (!config || !isR2Pin(pin)) return null;
  const digest = Buffer.from(r2PinDigest(config.key, pin));
  let resident = null;
  for (const [id, expected] of config.verifiers) {
    if (timingSafeEqual(digest, Buffer.from(expected))) resident = id;
  }
  return resident;
}
