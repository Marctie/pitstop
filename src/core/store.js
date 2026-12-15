// Cassaforte: stato cifrato in IndexedDB, sblocco con password o codice di recupero, istantanee automatiche.
import { newDataKey, wrapKey, unwrapKey, encryptJson, decryptJson, recoveryCode, normalizeRecovery } from './crypto.js';
import { idbGet, idbSet, idbDel, idbKeys, idbClearAll } from './db.js';
import { emptyState, normalizeState } from './model.js';
import { fuelSignature, syncFuelTrips } from './trips.js';

const HEADER = 'header';
const MAX_SNAPSHOTS = 20;
const SNAPSHOT_EVERY_MS = 6 * 3600 * 1000;

let dataKey = null;
let state = null;
let lastSnapshotAt = 0;
const listeners = new Set();

export const isSetUp = async () => !!(await idbGet('meta', HEADER));
export const isUnlocked = () => !!dataKey;
export const getState = () => state;
export const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));

/** Prima configurazione: crea la chiave dati, la protegge con password e codice di recupero. */
export async function setup(password, initial = null) {
  if (password.length < 8) throw new Error('La password deve avere almeno 8 caratteri');
  const key = await newDataKey();
  const rc = recoveryCode();
  const header = { v: 1, createdAt: new Date().toISOString(), pw: await wrapKey(key, password), rc: await wrapKey(key, normalizeRecovery(rc)) };
  await idbSet('meta', HEADER, header);
  dataKey = key;
  state = normalizeState(initial || emptyState());
  await persist(true);
  return rc;
}

export async function unlock(password) {
  const h = await idbGet('meta', HEADER);
  if (!h) throw new Error('Nessun archivio');
  try { dataKey = await unwrapKey(h.pw, password); } catch { throw new Error('Password errata'); }
  await load();
}

// PIN rapido: la chiave dei dati è avvolta anche con il PIN (meno iterazioni, quindi sblocco veloce).
// Dopo PIN_MAX_FAILS tentativi errati il PIN viene cancellato e serve la password.
export const PIN_ITERATIONS = 150_000;
export const PIN_MAX_FAILS = 5;
const PIN_RE = /^\d{4,8}$/;

export const pinEnabled = async () => !!(await idbGet('meta', HEADER))?.pin;

export async function setPin(pin) {
  if (!dataKey) throw new Error('Archivio bloccato');
  if (!PIN_RE.test(pin)) throw new Error('Il PIN deve avere da 4 a 8 cifre');
  const h = await idbGet('meta', HEADER);
  h.pin = await wrapKey(dataKey, pin, PIN_ITERATIONS); h.pinFails = 0;
  await idbSet('meta', HEADER, h);
}

export async function removePin() {
  const h = await idbGet('meta', HEADER);
  delete h.pin; delete h.pinFails;
  await idbSet('meta', HEADER, h);
}

export async function unlockPin(pin) {
  const h = await idbGet('meta', HEADER);
  if (!h?.pin) throw new Error('PIN non attivo: usa la password');
  try { dataKey = await unwrapKey(h.pin, pin); } catch {
    h.pinFails = (h.pinFails || 0) + 1;
    const left = PIN_MAX_FAILS - h.pinFails;
    if (left <= 0) { delete h.pin; delete h.pinFails; await idbSet('meta', HEADER, h); throw new Error('Troppi tentativi: PIN disattivato, usa la password'); }
    await idbSet('meta', HEADER, h);
    throw new Error(`PIN errato (${left} tentativi rimasti)`);
  }
  if (h.pinFails) { h.pinFails = 0; await idbSet('meta', HEADER, h); }
  await load();
}

/** Sblocco con codice di recupero: obbliga a impostare una nuova password. */
export async function unlockWithRecovery(code, newPassword) {
  const h = await idbGet('meta', HEADER);
  try { dataKey = await unwrapKey(h.rc, normalizeRecovery(code)); } catch { throw new Error('Codice di recupero errato'); }
  await load();
  await changePassword(newPassword);
}

export async function changePassword(newPassword) {
  if (!dataKey) throw new Error('Archivio bloccato');
  if (newPassword.length < 8) throw new Error('La password deve avere almeno 8 caratteri');
  const h = await idbGet('meta', HEADER);
  h.pw = await wrapKey(dataKey, newPassword);
  await idbSet('meta', HEADER, h);
}

/** Nuovo codice di recupero (il vecchio smette di funzionare). */
export async function regenerateRecovery() {
  const h = await idbGet('meta', HEADER);
  const rc = recoveryCode();
  h.rc = await wrapKey(dataKey, normalizeRecovery(rc));
  await idbSet('meta', HEADER, h);
  return rc;
}

async function load() {
  const enc = await idbGet('vault', 'state');
  state = normalizeState(enc ? await decryptJson(dataKey, enc, 'state') : emptyState());
  if (state.settings.fuelTripsV !== 1) { syncFuelTrips(state); state.settings.fuelTripsV = 1; queueSave(); } // prima volta: viaggi dai pieni già presenti
  const snaps = await listSnapshots();
  lastSnapshotAt = snaps[0]?.at || 0;
}

export function lock() {
  dataKey = null; state = null;
}

/**
 * Applica una modifica e salva SUBITO (nessun ritardo: chiudere l'app un attimo dopo non deve perdere dati).
 * I salvataggi sono in coda: se ne arriva uno mentre un altro è in corso, si salva di nuovo alla fine con lo stato più recente.
 */
let saving = null; let dirty = false;
export function update(fn) {
  if (!state) throw new Error('Archivio bloccato');
  const before = fuelSignature(state);
  fn(state);
  if (fuelSignature(state) !== before) syncFuelTrips(state); // ogni rifornimento crea/aggiorna il suo viaggio
  for (const l of listeners) l(state);
  queueSave();
}

function queueSave() {
  if (saving) { dirty = true; return saving; }
  saving = (async () => {
    try {
      do { dirty = false; await persist(); } while (dirty);
    } catch (e) { console.error(e); for (const l of errorListeners) l(e); } finally { saving = null; }
  })();
  return saving;
}

const errorListeners = new Set();
export const onSaveError = (fn) => errorListeners.add(fn);

export async function flush() { if (saving) await saving; }

async function persist(forceSnapshot = false) {
  if (!dataKey || !state) return;
  const enc = await encryptJson(dataKey, state, 'state');
  await idbSet('vault', 'state', enc);
  if (forceSnapshot || Date.now() - lastSnapshotAt > SNAPSHOT_EVERY_MS) await snapshot(enc);
}

async function snapshot(enc) {
  const at = Date.now();
  await idbSet('vault', 'snap-' + at, enc);
  lastSnapshotAt = at;
  const keys = (await idbKeys('vault')).filter((k) => String(k).startsWith('snap-')).sort().reverse();
  for (const k of keys.slice(MAX_SNAPSHOTS)) await idbDel('vault', k);
}

export async function listSnapshots() {
  const keys = (await idbKeys('vault')).filter((k) => String(k).startsWith('snap-')).sort().reverse();
  return keys.map((k) => ({ key: k, at: Number(String(k).slice(5)) }));
}

/** Ripristina un'istantanea (prima salva lo stato attuale come istantanea). */
export async function restoreSnapshot(key) {
  const enc = await idbGet('vault', key);
  const restored = normalizeState(await decryptJson(dataKey, enc, 'state'));
  await snapshot(await encryptJson(dataKey, state, 'state'));
  replaceState(restored);
}

export function replaceState(next) {
  state = normalizeState(next);
  for (const l of listeners) l(state);
  return persist(true);
}

export async function wipeAll() { lock(); await idbClearAll(); }
