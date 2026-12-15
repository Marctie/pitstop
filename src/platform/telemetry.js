// Telemetria anonima: eventi ed errori in una coda locale, inviati a Supabase (tabella pitstop_events, solo inserimento).
// Nessun dato del veicolo, nessun importo, nessuna targa: solo nome dell'evento, piattaforma, versione e dettagli tecnici.
import { platform } from './env.js';

const URL_ = import.meta.env.VITE_SUPABASE_URL || '';
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const VERSION = import.meta.env.VITE_APP_VERSION || 'dev';
const QKEY = 'pitstop.tq';
const MAX_QUEUE = 200;

let enabled = true;
let flushing = false;

const deviceId = (() => {
  let id = localStorage.getItem('pitstop.device');
  if (!id) { id = crypto.randomUUID().slice(0, 36); localStorage.setItem('pitstop.device', id); }
  return id;
})();

const readQ = () => { try { return JSON.parse(localStorage.getItem(QKEY) || '[]'); } catch { return []; } };
const writeQ = (q) => localStorage.setItem(QKEY, JSON.stringify(q.slice(-MAX_QUEUE)));

export const setTelemetry = (on) => { enabled = on; if (!on) localStorage.removeItem(QKEY); };
export const telemetryConfigured = () => !!(URL_ && KEY);

const osName = () => {
  const ua = navigator.userAgent;
  if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Linux/.test(ua)) return 'Linux';
  return 'altro';
};

const clean = (d) => {
  const out = {};
  for (const [k, v] of Object.entries(d || {})) {
    if (v == null) continue;
    out[k] = typeof v === 'string' ? v.slice(0, 600) : typeof v === 'number' || typeof v === 'boolean' ? v : JSON.stringify(v).slice(0, 600);
  }
  return out;
};

function push(kind, name, detail) {
  if (!enabled || !telemetryConfigured()) return;
  const q = readQ();
  q.push({ client_at: new Date().toISOString(), kind, name: name.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 60), platform: platform(),
    app_version: VERSION.slice(0, 20), device_id: deviceId, detail: clean({ ...detail, page: location.hash.split('?')[0] || '#/', os: osName(), lang: navigator.language, screen: `${innerWidth}x${innerHeight}` }) });
  writeQ(q);
  setTimeout(flush, 1500);
}

export const track = (name, detail = {}) => push('event', name, detail);

export function trackError(err, where = 'app', extra = {}) {
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : JSON.stringify(err));
  push('error', 'errore_' + where, { msg: e.message, stack: (e.stack || '').split('\n').slice(0, 8).join('\n'), ua: navigator.userAgent.slice(0, 200), ...extra });
}

export async function flush() {
  if (flushing || !enabled || !telemetryConfigured() || !navigator.onLine) return;
  const q = readQ(); if (!q.length) return;
  flushing = true;
  try {
    const batch = q.slice(0, 25);
    const r = await fetch(`${URL_}/rest/v1/pitstop_events`, {
      method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(batch),
    });
    if (r.ok || (r.status >= 400 && r.status < 500)) writeQ(readQ().slice(batch.length)); // 4xx: righe non valide, si scartano
    if (r.ok && readQ().length) setTimeout(flush, 500);
  } catch { /* offline: riprova più tardi */ } finally { flushing = false; }
}

/** Errori globali non gestiti. */
export function installErrorHandlers() {
  addEventListener('error', (e) => trackError(e.error || e.message, 'window', { file: e.filename, line: e.lineno }));
  addEventListener('unhandledrejection', (e) => trackError(e.reason || 'promise', 'promise'));
  addEventListener('online', flush);
  setInterval(flush, 60000);
}
