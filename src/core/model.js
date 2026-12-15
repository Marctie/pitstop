// Modello dati, costanti e normalizzazione (funzioni pure, testabili).

export const SCHEMA_VERSION = 1;

export const FUELS = {
  benzina: { label: 'Benzina', unit: 'L', color: '#22c55e' },
  diesel: { label: 'Diesel', unit: 'L', color: '#64748b' },
  gpl: { label: 'GPL', unit: 'L', color: '#f59e0b' },
  metano: { label: 'Metano', unit: 'kg', color: '#06b6d4' },
  elettrico: { label: 'Elettrico', unit: 'kWh', color: '#8b5cf6' },
  hvo: { label: 'HVO / biodiesel', unit: 'L', color: '#84cc16' },
};

export const VEHICLE_TYPES = { auto: 'Auto', moto: 'Moto / scooter', furgone: 'Furgone', camper: 'Camper', altro: 'Altro' };

export const CATEGORIES = {
  carburante: { label: 'Carburante', icon: '⛽', color: '#22c55e' },
  tagliando: { label: 'Tagliando', icon: '🔧', color: '#3b82f6' },
  manutenzione: { label: 'Manutenzione', icon: '🛠️', color: '#0ea5e9' },
  riparazione: { label: 'Riparazione', icon: '🔩', color: '#ef4444' },
  pneumatici: { label: 'Pneumatici', icon: '🛞', color: '#475569' },
  assicurazione: { label: 'Assicurazione', icon: '🛡️', color: '#a855f7' },
  bollo: { label: 'Bollo', icon: '🧾', color: '#f97316' },
  revisione: { label: 'Revisione', icon: '✅', color: '#14b8a6' },
  parcheggio: { label: 'Parcheggio', icon: '🅿️', color: '#eab308' },
  pedaggio: { label: 'Pedaggio', icon: '🛣️', color: '#84cc16' },
  lavaggio: { label: 'Lavaggio', icon: '🧽', color: '#06b6d4' },
  multa: { label: 'Multa', icon: '🚨', color: '#dc2626' },
  finanziamento: { label: 'Rata / leasing', icon: '🏦', color: '#6366f1' },
  accessori: { label: 'Accessori', icon: '🎒', color: '#ec4899' },
  altro: { label: 'Altro', icon: '📦', color: '#94a3b8' },
  rimborso: { label: 'Rimborso / entrata', icon: '💶', color: '#10b981', income: true },
};

/** Promemoria proposti dopo una spesa (mesi alla prossima scadenza). */
export const SUGGESTED_RENEWALS = {
  assicurazione: { months: 12, title: 'Rinnovo assicurazione' },
  bollo: { months: 12, title: 'Pagamento bollo' },
  revisione: { months: 24, title: 'Revisione' },
  tagliando: { months: 12, km: 15000, title: 'Tagliando' },
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const todayIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function emptyState() {
  return {
    v: SCHEMA_VERSION,
    vehicles: [],
    fuel: [],
    costs: [],
    reminders: [],
    trips: [],
    obd: [],
    dtcs: [],
    settings: {
      currentVehicle: null,
      theme: 'auto',
      autoLockMin: 5,
      notifyDaysBefore: 7,
      notifyHour: 9,
      backupEveryDays: 7,
      lastBackupAt: null,
      telegramReminders: false,
      telemetry: true,
    },
  };
}

const num = (x) => {
  if (x === null || x === undefined || x === '') return null;
  const n = typeof x === 'number' ? x : Number(String(x).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
export { num };
export const round = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);

/** Completa il terzo valore tra quantità, prezzo unitario e totale. */
export function completeFuel(e) {
  const qty = num(e.qty); const price = num(e.price); const total = num(e.total);
  const out = { ...e, qty, price, total, odo: num(e.odo) };
  if (qty && price && !total) out.total = round(qty * price, 2);
  else if (qty && total && !price) out.price = round(total / qty, 3);
  else if (price && total && !qty) out.qty = round(total / price, 2);
  return out;
}

/** Rende coerente uno stato caricato (campi mancanti, versioni vecchie, valori sporchi). */
export function normalizeState(s) {
  const base = emptyState();
  const st = { ...base, ...(s || {}), settings: { ...base.settings, ...(s?.settings || {}) } };
  for (const k of ['vehicles', 'fuel', 'costs', 'reminders', 'trips', 'obd', 'dtcs']) if (!Array.isArray(st[k])) st[k] = [];
  st.fuel = st.fuel.map((f) => completeFuel({ full: true, missed: false, tank: 1, ...f }));
  st.costs = st.costs.map((c) => ({ ...c, amount: num(c.amount) ?? 0, odo: num(c.odo) }));
  st.v = SCHEMA_VERSION;
  if (!st.vehicles.find((v) => v.id === st.settings.currentVehicle)) st.settings.currentVehicle = st.vehicles[0]?.id ?? null;
  return st;
}

export function validateFuel(e) {
  const err = [];
  if (!e.vehicleId) err.push('Scegli un veicolo');
  if (!e.date) err.push('Data mancante');
  if (!(e.odo > 0)) err.push('Chilometri non validi');
  if (!(e.qty > 0)) err.push('Quantità mancante (o indica prezzo e totale)');
  if (!(e.total > 0)) err.push('Totale mancante (o indica prezzo e quantità)');
  return err;
}

/** Controlla che i km siano coerenti con i rifornimenti vicini nel tempo. */
export function odoWarning(fuelList, e) {
  const same = fuelList.filter((f) => f.vehicleId === e.vehicleId && f.id !== e.id && (f.tank ?? 1) === (e.tank ?? 1));
  const before = same.filter((f) => f.date < e.date || (f.date === e.date && f.odo < e.odo)).sort((a, b) => b.odo - a.odo)[0];
  const after = same.filter((f) => f.date > e.date).sort((a, b) => a.odo - b.odo)[0];
  if (before && e.odo <= before.odo) return `I km sono minori o uguali al rifornimento del ${before.date} (${before.odo} km)`;
  if (after && e.odo >= after.odo) return `I km superano quelli del rifornimento successivo del ${after.date} (${after.odo} km)`;
  if (before && e.odo - before.odo > 3000) return `Oltre 3000 km dall'ultimo rifornimento: ne hai dimenticato uno?`;
  return null;
}

export function addMonths(iso, months) {
  const d = new Date(iso + 'T12:00:00');
  const day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

/** Prima revisione a 4 anni dall'immatricolazione (mese di scadenza), poi ogni 2 anni. */
export function nextRevisionDate(regDate, lastRevision, today = todayIso()) {
  if (lastRevision) return addMonths(lastRevision, 24);
  if (!regDate) return null;
  let d = addMonths(regDate, 48);
  while (d < today) d = addMonths(d, 24);
  return d;
}
