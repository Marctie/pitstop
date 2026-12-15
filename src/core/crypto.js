// Cifratura con Web Crypto (nessuna libreria esterna).
// AES-GCM 256 bit con IV casuale; chiavi da password con PBKDF2-SHA256, 600.000 iterazioni (OWASP).
// La chiave dei dati è casuale ed è "avvolta" due volte: con la password e con il codice di recupero.

export const KDF_ITERATIONS = 600_000;
const te = new TextEncoder();
const td = new TextDecoder();

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function deriveKey(secret, salt, iterations = KDF_ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', te.encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(key, plain, aad = '') {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, key, plain));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return out;
}
export async function decryptBytes(key, data, aad = '') {
  return new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: data.subarray(0, 12), additionalData: te.encode(aad) }, key, data.subarray(12)));
}

export const encryptJson = async (key, obj, aad) => toB64(await encryptBytes(key, te.encode(JSON.stringify(obj)), aad));
export const decryptJson = async (key, b64, aad) => JSON.parse(td.decode(await decryptBytes(key, fromB64(b64), aad)));

/** Nuova chiave dei dati (estraibile solo per poterla avvolgere). */
export async function newDataKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

/** Avvolge la chiave dei dati con un segreto (password o codice di recupero). */
export async function wrapKey(dataKey, secret, iterations = KDF_ITERATIONS) {
  const salt = randomBytes(16);
  const kek = await deriveKey(secret, salt, iterations);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dataKey));
  return { salt: toB64(salt), iter: iterations, key: toB64(await encryptBytes(kek, raw, 'datakey')) };
}

/** @throws se il segreto è sbagliato. */
export async function unwrapKey(wrapped, secret) {
  const kek = await deriveKey(secret, fromB64(wrapped.salt), wrapped.iter);
  const raw = await decryptBytes(kek, fromB64(wrapped.key), 'datakey');
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

/** Codice di recupero leggibile: 5 gruppi da 4 caratteri senza simboli ambigui (circa 100 bit). */
export function recoveryCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = randomBytes(20);
  let s = '';
  for (let i = 0; i < 20; i++) s += alphabet[b[i] % 32] + (i % 4 === 3 && i < 19 ? '-' : '');
  return s;
}
export const normalizeRecovery = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');

/** Backup su file cifrato con una password a parte (indipendente dall'archivio). */
export async function encryptBackup(obj, password) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return { format: 'pitstop-enc', v: 1, salt: toB64(salt), iter: KDF_ITERATIONS, data: await encryptJson(key, obj, 'backup') };
}
export async function decryptBackup(file, password) {
  const key = await deriveKey(password, fromB64(file.salt), file.iter);
  return decryptJson(key, file.data, 'backup');
}

export async function sha256Hex(text) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(text)));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}
