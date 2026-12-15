// Importazione ed esportazione: backup Pitstop (JSON), CSV di Fuelio, CSV generico. Funzioni pure.
import { completeFuel, normalizeState, num, uid, CATEGORIES } from './model.js';

/** Analizza un CSV con virgolette, separatore , o ; (rilevato dalla prima riga utile). */
export function parseCsv(text, sep = null) {
  text = text.replace(/^﻿/, '');
  if (!sep) {
    const first = text.split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#')) || '';
    sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  }
  const rows = []; let row = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');

/** Date in vari formati → AAAA-MM-GG. */
export function parseDate(s) {
  if (!s) return null;
  s = String(s).trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}

const FUELIO_FUEL = (code, fallback) => {
  const n = +code;
  if (n === 0) return fallback;
  if (n >= 100 && n < 200) return 'benzina';
  if (n >= 200 && n < 300) return 'diesel';
  if (n >= 300 && n < 400) return 'gpl';
  if (n >= 400 && n < 500) return 'metano';
  if (n >= 500 && n < 600) return 'elettrico';
  return fallback;
};

export function guessCategory(name = '') {
  const n = name.toLowerCase();
  const rules = [
    ['tagliando', /taglian|service|servizio|olio|oil/], ['assicurazione', /assicur|insur|rca|polizza/],
    ['bollo', /bollo|tax|tassa/], ['revisione', /revision|inspection|mot\b/], ['pneumatici', /gomm|pneum|tyre|tire/],
    ['riparazione', /ripar|repair|carrozz|guast/], ['parcheggio', /parchegg|parking|sosta/], ['pedaggio', /pedagg|toll|autostrad|telepass/],
    ['lavaggio', /lavagg|wash/], ['multa', /multa|fine|sanzion|contravv/], ['finanziamento', /rata|leasing|finanz|loan/],
    ['accessori', /accessor/], ['manutenzione', /manuten|maint|freni|brake|batteri|filtr/], ['rimborso', /rimbors|income|entrata/],
  ];
  return rules.find(([, re]) => re.test(n))?.[0] || 'altro';
}

/** Importa un backup CSV di Fuelio (un file per veicolo). */
export function importFuelio(text) {
  const rows = parseCsv(text, ',');
  const sections = {}; let cur = null;
  for (const r of rows) {
    if (r[0].startsWith('##')) { cur = r[0].replace(/#/g, '').trim().toLowerCase(); sections[cur] = []; continue; }
    if (cur) sections[cur].push(r);
  }
  const table = (name) => {
    const t = sections[name]; if (!t || !t.length) return [];
    const [head, ...data] = t;
    return data.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i]])));
  };
  if (!sections.log && !sections.vehicle) throw new Error('Non sembra un backup CSV di Fuelio (mancano le sezioni ## Vehicle e ## Log)');

  const vh = table('vehicle')[0] || {};
  const vid = uid();
  const baseFuel = FUELIO_FUEL(vh.Tank1Type, 'benzina');
  const vehicle = {
    id: vid, name: vh.Name || 'Veicolo importato', make: vh.Make || '', model: vh.Model || '', year: num(vh.Year),
    plate: vh.Plate || '', vin: vh.VIN || '', insurer: vh.Insurance || '', type: 'auto', fuel: baseFuel,
    fuel2: +vh.TankCount === 2 ? FUELIO_FUEL(vh.Tank2Type, 'gpl') : null,
    tank: num(vh.Tank1Capacity), tank2: num(vh.Tank2Capacity), notes: vh.Description || '', source: 'fuelio',
  };

  const pick = (r, ...keys) => { for (const k of keys) { const hit = Object.keys(r).find((h) => h.toLowerCase().startsWith(k.toLowerCase())); if (hit && r[hit] !== '') return r[hit]; } return ''; };
  const fuel = table('log').map((r) => {
    const tank = num(r.TankNumber) || 1;
    const full = r.Full === '1';
    // Full = 2: modalità "livello serbatoio" di Fuelio, TankCalc = litri nel serbatoio dopo il rifornimento
    const level = r.Full === '2' && num(r.TankCalc) > 0 ? num(r.TankCalc) : null;
    const date = parseDate(pick(r, 'Date', 'Data'));
    const time = /\d{1,2}:\d{2}/.exec(pick(r, 'Date', 'Data'))?.[0] || '';
    return completeFuel({
      id: 'fu-' + vid + '-' + (r.UniqueId || uid()), vehicleId: vid, date, time, odo: num(pick(r, 'Odo')),
      qty: num(pick(r, 'Fuel')), total: num(pick(r, 'Price')), price: num(r.VolumePrice) || null,
      full, level, fullLevel: full ? num(vh.Tank1Capacity) || null : null, missed: r.Missed === '1', tank,
      fuelType: FUELIO_FUEL(r.FuelType, tank === 2 ? vehicle.fuel2 || baseFuel : baseFuel),
      station: pick(r, 'City'), notes: pick(r, 'Notes'),
      lat: num(pick(r, 'latitude')) || null, lon: num(pick(r, 'longitude')) || null,
    });
  }).filter((f) => f.date && f.odo);
  const fav = table('favstations').map((f) => ({ name: f.Name, lat: num(f.Latitude), lon: num(f.Longitude), description: f.Description || '' }));
  if (fav.length) vehicle.favStations = fav;

  const catNames = Object.fromEntries(table('costcategories').map((c) => [c.CostTypeID, c.Name]));
  const costs = []; const reminders = []; const trips = [];
  for (const r of table('costs')) {
    if (r.isTemplate === '1') continue;
    const catName = catNames[r.CostTypeID] || r.CostTitle;
    const category = r.isIncome === '1' ? 'rimborso' : guessCategory(catName + ' ' + r.CostTitle);
    const date = parseDate(r.Date);
    if (date) costs.push({ id: 'fc-' + (r.UniqueId || uid()), vehicleId: vid, date, odo: num(r.Odo) || null, category, title: r.CostTitle || catName || '', amount: num(r.Cost) || 0, notes: r.Notes || '' });
    const rd = parseDate(r.RemindDate); const ro = num(r.RemindOdo);
    if ((rd && rd > '2000') || ro > 0) {
      reminders.push({ id: 'fr-' + (r.UniqueId || uid()), vehicleId: vid, title: r.CostTitle || catName, category, dueDate: rd && rd > '2000' ? rd : null, dueOdo: ro > 0 ? ro : null, repeatMonths: num(r.RepeatMonths) || null, repeatKm: num(r.RepeatOdo) || null, done: false });
    }
  }
  for (const t of table('triplog')) {
    const d = parseDate(t.StartDate);
    if (d) trips.push({ id: 'tr-' + uid(), vehicleId: vid, source: 'fuelio', date: d, start: /\d{1,2}:\d{2}/.exec(t.StartDate)?.[0] || '', end: /\d{1,2}:\d{2}/.exec(t.EndDate)?.[0] || '',
      odoStart: num(t.StartOdo) || null, odoEnd: num(t.EndOdo) || null, km: num(t.TripDist) || Math.max(0, (num(t.EndOdo) || 0) - (num(t.StartOdo) || 0)),
      type: /lavor|work/i.test(t.TripCategory || '') ? 'lavoro' : 'privato', label: t.title || '', from: t.StartName || '', to: t.EndName || '', note: t.TripNote || '' });
  }
  return { vehicles: [vehicle], fuel, costs, reminders, trips };
}

/** Firma del contenuto di un veicolo Fuelio, per scartare file duplicati nello stesso archivio. */
const fuelioSignature = (text) => text.replace(/\s+/g, '');

/**
 * Archivio .fuelio (ZIP: vehicle-N-local.csv + pictures.data). unzip: funzione (Uint8Array) → {nome: Uint8Array}.
 * Le foto non vengono importate.
 */
export function importFuelioArchive(bytes, unzip) {
  const files = unzip(bytes);
  const dec = new TextDecoder();
  const seen = new Set();
  const out = { vehicles: [], fuel: [], costs: [], reminders: [], trips: [], duplicates: 0 };
  const names = Object.keys(files).filter((n) => /\.csv$/i.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  if (!names.length) throw new Error('L\'archivio non contiene file CSV di Fuelio');
  for (const n of names) {
    const text = dec.decode(files[n]);
    const sig = fuelioSignature(text);
    if (seen.has(sig)) { out.duplicates++; continue; }
    seen.add(sig);
    const r = importFuelio(text);
    for (const k of ['vehicles', 'fuel', 'costs', 'reminders', 'trips']) out[k].push(...r[k]);
  }
  return out;
}

const HEADERS = {
  date: /^(data|date|giorno)/i, odo: /^(km|odo|chilometr|contachilometri)/i, qty: /^(litri|quantit|qty|fuel|kwh|kg|volume)/i,
  price: /^(prezzo.*(litro|unit)|€\/l|price per|unit price|prezzo unitario|volumeprice)/i, total: /^(totale|importo|costo|spesa|total|amount|price|prezzo)$/i,
  full: /^(pieno|full)/i, station: /^(distributore|stazione|station|city|luogo)/i, notes: /^(note|notes)/i, category: /^(categoria|category|tipo)/i, title: /^(descrizione|titolo|title|cost ?title)/i,
};

/**
 * CSV generico: riconosce le intestazioni in italiano o inglese.
 * Righe con litri → rifornimenti; righe senza litri ma con importo → spese.
 */
export function importGenericCsv(text, vehicleId) {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('Il file è vuoto o ha solo l\'intestazione');
  const head = rows[0].map((h) => h.trim());
  const col = {};
  for (const [k, re] of Object.entries(HEADERS)) { const i = head.findIndex((h) => re.test(h)); if (i >= 0) col[k] = i; }
  // "Prezzo" generico: è il totale solo se manca una colonna Totale/Importo, altrimenti è il prezzo unitario
  const strongTotal = head.findIndex((h) => /^(totale|importo|costo|spesa|total|amount)$/i.test(h));
  if (strongTotal >= 0) {
    const genericPrice = head.findIndex((h) => /^(prezzo|price)$/i.test(h));
    col.total = strongTotal;
    if (genericPrice >= 0 && col.price === undefined) col.price = genericPrice;
  }
  if (col.date === undefined) throw new Error('Manca la colonna della data (es. "Data")');
  const fuel = []; const costs = [];
  for (const r of rows.slice(1)) {
    const g = (k) => (col[k] !== undefined ? r[col[k]] : undefined);
    const date = parseDate(g('date')); if (!date) continue;
    const qty = num(g('qty'));
    if (qty > 0) {
      fuel.push(completeFuel({ id: 'imp-' + uid(), vehicleId, date, odo: num(g('odo')), qty, price: num(g('price')), total: num(g('total')),
        full: !/^(0|no|false|n)$/i.test(String(g('full') ?? '1').trim()), missed: false, tank: 1, station: g('station') || '', notes: g('notes') || '' }));
    } else if (num(g('total'))) {
      const catRaw = g('category') || g('title') || '';
      const category = CATEGORIES[catRaw.toLowerCase()] ? catRaw.toLowerCase() : guessCategory(catRaw);
      costs.push({ id: 'imp-' + uid(), vehicleId, date, odo: num(g('odo')), category, title: g('title') || catRaw, amount: num(g('total')), notes: g('notes') || '' });
    }
  }
  return { vehicles: [], fuel, costs, reminders: [] };
}

/** Unisce dati importati senza doppioni (stesso id, o stesso veicolo+data+km+totale). */
export function mergeImport(state, imp) {
  const key = (x) => `${x.vehicleId}|${x.date}|${x.odo}|${x.total ?? x.amount}`;
  const res = { vehicles: 0, fuel: 0, costs: 0, reminders: 0, skipped: 0 };
  const ids = new Set([...state.fuel, ...state.costs, ...state.reminders].map((x) => x.id));
  const keys = new Set([...state.fuel, ...state.costs].map(key));
  for (const v of imp.vehicles) if (!state.vehicles.find((x) => x.id === v.id)) { state.vehicles.push(v); res.vehicles++; }
  for (const k of ['fuel', 'costs', 'reminders']) {
    for (const x of imp[k]) {
      if (ids.has(x.id) || (k !== 'reminders' && keys.has(key(x)))) { res.skipped++; continue; }
      state[k].push(x); ids.add(x.id); res[k]++;
    }
  }
  if (imp.trips?.length) {
    const tk = (t) => `${t.vehicleId}|${t.date}|${t.start}|${t.km}`;
    const have = new Set(state.trips.map(tk)); res.trips = 0;
    for (const t of imp.trips) { if (have.has(tk(t))) { res.skipped++; continue; } state.trips.push(t); have.add(tk(t)); res.trips++; }
  }
  if (!state.settings.currentVehicle && state.vehicles[0]) state.settings.currentVehicle = state.vehicles[0].id;
  return res;
}

export function exportJson(state, appVersion) {
  return JSON.stringify({ format: 'pitstop', v: 1, app: appVersion, exportedAt: new Date().toISOString(), data: state }, null, 1);
}

/** Legge un backup JSON di Pitstop (non cifrato). */
export function readBackup(obj) {
  if (obj?.format !== 'pitstop' || !obj.data) throw new Error('Non è un backup di Pitstop');
  return normalizeState(obj.data);
}

export function fuelCsv(state) {
  const vn = Object.fromEntries(state.vehicles.map((v) => [v.id, v.name]));
  return toCsv([
    ['Veicolo', 'Data', 'Km', 'Quantità', 'Prezzo unitario', 'Totale', 'Pieno', 'Dimenticato', 'Serbatoio', 'Carburante', 'Distributore', 'Note'],
    ...state.fuel.slice().sort((a, b) => a.date.localeCompare(b.date)).map((f) => [vn[f.vehicleId], f.date, f.odo, f.qty, f.price, f.total, f.full ? 1 : 0, f.missed ? 1 : 0, f.tank, f.fuelType, f.station, f.notes]),
  ]);
}
export function costsCsv(state) {
  const vn = Object.fromEntries(state.vehicles.map((v) => [v.id, v.name]));
  return toCsv([
    ['Veicolo', 'Data', 'Km', 'Categoria', 'Descrizione', 'Importo', 'Note'],
    ...state.costs.slice().sort((a, b) => a.date.localeCompare(b.date)).map((c) => [vn[c.vehicleId], c.date, c.odo, CATEGORIES[c.category]?.label || c.category, c.title, c.amount, c.notes]),
  ]);
}
