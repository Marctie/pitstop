// Tragitti: parser dell'esportazione PDF "We Connect Go" (Volkswagen) e analisi. Funzioni pure.
import { uid, round } from './model.js';

const DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const NUM_RE = /^\d{1,6}$/;
const KM_RE = /^([\d.]+) km$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const DIST_RE = /^(\d+(?:,\d+)?) km\s*(.*)$/;

const odo = (s) => { const n = Number(s.replace(/\./g, '')); return n > 0 ? n : null; };

export function tripType(label = '') {
  const l = label.toLowerCase();
  if (/casa al posto di lavoro|rientro a casa/.test(l)) return 'casa-lavoro';
  if (/lavoro|uscite/.test(l)) return 'lavoro';
  return 'privato';
}
export const TRIP_TYPES = { privato: 'Privato', 'casa-lavoro': 'Casa ↔ lavoro', lavoro: 'Lavoro' };
export const TRIP_SOURCES = { weconnect: 'We Connect', rifornimenti: 'Tra due pieni', manuale: 'Manuale' };

/** Riconosce l'intestazione (modello / targa / periodo). */
export function parseWeConnectHeader(lines) {
  const h = lines.find((l) => /\/\s*\d{2}\/\d{2}\/\d{4}\s*-\s*\d{2}\/\d{2}\/\d{4}/.test(l));
  if (!h) return null;
  const parts = h.split('/').map((s) => s.trim());
  return { model: parts[0] || '', plate: parts[1] || '' };
}

/**
 * Analizza il testo (una riga per elemento) dell'esportazione We Connect Go.
 * Formato per ogni tragitto: numero, km inizio, km fine, ora inizio, ora fine, indirizzi (o "No GPS"),
 * "12,34 km Tipo", eventuale seguito del tipo, nota ("-" o testo).
 */
export function parseWeConnectText(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const trips = [];
  let date = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const d = DATE_RE.exec(l);
    if (d) { date = `${d[3]}-${d[2]}-${d[1]}`; continue; }
    if (!date || !NUM_RE.test(l) || !KM_RE.test(lines[i + 1] || '') || !KM_RE.test(lines[i + 2] || '')) continue;
    const t1 = lines[i + 3]; const t2 = lines[i + 4];
    if (!TIME_RE.test(t1) || !TIME_RE.test(t2)) continue;
    const odoStart = odo(KM_RE.exec(lines[i + 1])[1]);
    const odoEnd = odo(KM_RE.exec(lines[i + 2])[1]);
    let j = i + 5; const addr = [];
    while (j < lines.length && !DIST_RE.test(lines[j]) && addr.length < 8) addr.push(lines[j++]);
    const dm = DIST_RE.exec(lines[j] || '');
    if (!dm) continue;
    let label = dm[2].replace(/-\s*$/, '').trim();
    let note = /-\s*$/.test(dm[2]) ? '' : null;
    j++;
    // Il tipo può continuare sulla riga seguente ("posto di lavoro"), poi la nota
    while (note === null && j < lines.length && !NUM_RE.test(lines[j]) && !DATE_RE.test(lines[j]) && !/^\d{2}\.\d{2}\.\d{4}/.test(lines[j])) {
      if (lines[j] === '-') { note = ''; j++; break; }
      if (/^-?\s*Aggiunto/i.test(lines[j]) || label === '' ) { note = lines[j].replace(/^-\s*/, ''); j++; break; }
      label = (label + ' ' + lines[j].replace(/-\s*$/, '')).trim();
      if (/-\s*$/.test(lines[j])) note = '';
      j++;
    }
    if (note === null) note = '';
    // Indirizzi: il primo termina con la prima riga che finisce per "Italia"
    let from = ''; let to = '';
    if (addr.length && !addr.every((a) => a === 'No GPS')) {
      const k = addr.findIndex((a) => /Italia$/.test(a));
      if (k >= 0) { from = addr.slice(0, k + 1).join(' '); to = addr.slice(k + 1).join(' '); } else { from = addr.join(' '); }
    }
    trips.push({
      date, start: t1, end: t2, odoStart, odoEnd,
      km: round(Number(dm[1].replace(',', '.')), 2),
      type: tripType(label), label, from, to, note,
    });
    i = j - 1;
  }
  return dedupeTrips(trips);
}

/** L'esportazione contiene a volte lo stesso tragitto due volte. */
export function dedupeTrips(trips) {
  const seen = new Set();
  return trips.filter((t) => {
    const k = `${t.date}|${t.start}|${t.end}|${t.km}`;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
}

export function toStateTrips(parsed, vehicleId, source = 'weconnect') {
  return parsed.map((t) => ({ id: 'tr-' + uid(), vehicleId, source, ...t }));
}

/** Unisce senza doppioni rispetto ai tragitti già presenti. */
export function mergeTrips(state, trips) {
  const key = (t) => `${t.vehicleId}|${t.date}|${t.start}|${t.km}`;
  const have = new Set(state.trips.map(key));
  let added = 0;
  for (const t of trips) if (!have.has(key(t))) { state.trips.push(t); have.add(key(t)); added++; }
  return { added, skipped: trips.length - added };
}

const minutes = (a, b) => {
  if (!/^\d{1,2}:\d{2}$/.test(a || '') || !/^\d{1,2}:\d{2}$/.test(b || '')) return 0;
  const [h1, m1] = a.split(':').map(Number); const [h2, m2] = b.split(':').map(Number);
  let d = h2 * 60 + m2 - (h1 * 60 + m1);
  if (d < 0) d += 1440;
  return d;
};

/** Statistiche dei tragitti nel periodo. */
export function tripStats(state, vehicleId, from = '0000', to = '9999') {
  const list = state.trips.filter((t) => t.vehicleId === vehicleId && t.date >= from && t.date <= to);
  const real = list.filter((t) => t.km >= 0.1);
  const km = real.reduce((s, t) => s + t.km, 0);
  const timed = real.filter((t) => minutes(t.start, t.end) > 0);
  const mins = timed.reduce((s, t) => s + minutes(t.start, t.end), 0);
  const timedKm = timed.reduce((s, t) => s + t.km, 0);
  const byType = {}; const byMonth = {}; const byHour = Array(24).fill(0); const byWeekday = Array(7).fill(0);
  const days = new Set();
  for (const t of real) {
    byType[t.type] = (byType[t.type] || 0) + t.km;
    const m = t.date.slice(0, 7); byMonth[m] = (byMonth[m] || 0) + t.km;
    if (/^\d{1,2}:/.test(t.start || '')) byHour[Number(t.start.split(':')[0])] += 1;
    byWeekday[(new Date(t.date + 'T12:00:00').getDay() + 6) % 7] += t.km;
    days.add(t.date);
  }
  const longest = real.slice().sort((a, b) => b.km - a.km).slice(0, 5);
  const short = real.filter((t) => t.km < 3).length;
  return {
    count: real.length, km: round(km, 1), hours: round(mins / 60, 1),
    avgKm: real.length ? round(km / real.length, 1) : 0,
    avgSpeed: mins ? round(timedKm / (mins / 60), 1) : 0,
    activeDays: days.size, kmPerActiveDay: days.size ? round(km / days.size, 1) : 0,
    shortShare: real.length ? round((short / real.length) * 100, 0) : 0,
    byType: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, round(v, 1)])),
    months: Object.keys(byMonth).sort().map((m) => ({ month: m, km: round(byMonth[m], 1) })),
    byHour, byWeekday: byWeekday.map((v) => round(v, 1)), longest,
  };
}

/** Impronta dei rifornimenti: se non cambia, i viaggi "tra due pieni" non vanno ricalcolati. */
export const fuelSignature = (state) => state.fuel.map((f) => `${f.id}|${f.vehicleId}|${f.date}|${f.odo}`).sort().join(';');

/**
 * Viaggi "tra due pieni": per ogni rifornimento, un viaggio dai km del pieno precedente ai km attuali.
 * Ricalcolati da zero a ogni modifica dei rifornimenti (tipo e note scelti a mano si conservano).
 * Saltati i periodi già coperti da viaggi We Connect o manuali, per non contare due volte gli stessi km.
 */
export function syncFuelTrips(state) {
  const old = new Map(state.trips.filter((t) => t.source === 'rifornimenti').map((t) => [t.fuelId, t]));
  const other = state.trips.filter((t) => t.source !== 'rifornimenti');
  const out = [];
  for (const vid of new Set(state.fuel.map((f) => f.vehicleId))) {
    const list = state.fuel.filter((f) => f.vehicleId === vid && f.odo > 0)
      .sort((a, b) => a.odo - b.odo || a.date.localeCompare(b.date));
    const covered = other.filter((t) => t.vehicleId === vid);
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1]; const cur = list[i];
      const km = round(cur.odo - prev.odo, 1);
      if (km <= 0) continue;
      if (covered.some((t) => t.date > prev.date && t.date <= cur.date)) continue;
      const was = old.get(cur.id);
      out.push({
        id: was?.id || 'tr-' + uid(), vehicleId: vid, source: 'rifornimenti', fuelId: cur.id,
        date: cur.date, dateFrom: prev.date, start: '', end: '', odoStart: prev.odo, odoEnd: cur.odo, km,
        type: was?.type || 'privato', label: '', from: prev.station || '', to: cur.station || '', note: was?.note || '',
      });
    }
  }
  state.trips = other.concat(out);
  return out.length;
}
