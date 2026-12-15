// OBD2: import dei log CSV (Car Scanner, OBD Fusion, Torque…), riepilogo della sessione e dizionario dei codici guasto.
import { parseCsv } from './io.js';
import { round } from './model.js';

/** Riconoscimento dei canali per nome colonna (italiano/inglese, unità tra parentesi). */
const CHANNELS = {
  rpm: /(giri motore|engine rpm|\brpm\b)/i,
  speed: /(velocit[aà] del veicolo|vehicle speed|\bspeed\b|velocit)/i,
  coolant: /(liquido di raffreddamento|coolant|refrigerante)/i,
  load: /(carico (calcolato )?(del )?motore|engine load|calculated load)/i,
  maf: /(maf|portata d'aria|mass air flow)/i,
  iat: /(aria aspirata|intake air temp|\biat\b)/i,
  throttle: /(farfalla|throttle|acceleratore)/i,
  voltage: /(tensione|voltage|batteria|battery|control module)/i,
  fuelLevel: /(livello carburante|fuel level|livello del serbatoio)/i,
  fuelRate: /(consumo istantaneo|fuel rate|consumo carburante|l\/h|instant)/i,
};

const TIME_COL = /^(time|tempo|ora|seconds|secondi|timestamp|device time|gps time)/i;

/**
 * Formato "largo": una colonna per PID (OBD Fusion, Torque, Car Scanner export tabellare).
 * Formato "lungo": colonne SECONDS;PID;VALUE;UNITS (Car Scanner log). Entrambi supportati.
 */
export function parseObdLog(text) {
  const rows = parseCsv(text);
  if (rows.length < 3) throw new Error('Il log OBD è vuoto');
  const head = rows[0].map((h) => h.trim());
  const lower = head.map((h) => h.toLowerCase());
  const pidCol = lower.findIndex((h) => h === 'pid' || h === 'name' || h === 'parametro');
  const valCol = lower.findIndex((h) => h === 'value' || h === 'valore');
  const tCol = head.findIndex((h) => TIME_COL.test(h));
  const samples = []; // { t: secondi, ch: valore }

  const toSec = (v) => {
    if (v == null || v === '') return null;
    if (/^\d+([.,]\d+)?$/.test(v)) { const n = Number(v.replace(',', '.')); return n > 1e11 ? n / 1000 : n; }
    const m = /(\d{1,2}):(\d{2}):(\d{2})(?:[.,](\d+))?/.exec(v);
    if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3] + (m[4] ? Number('0.' + m[4]) : 0);
    const d = Date.parse(v); return Number.isNaN(d) ? null : d / 1000;
  };
  const numv = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const channelOf = (name) => Object.entries(CHANNELS).find(([, re]) => re.test(name))?.[0];

  if (pidCol >= 0 && valCol >= 0) {
    const byT = new Map();
    for (const r of rows.slice(1)) {
      const ch = channelOf(r[pidCol] || ''); const v = numv(r[valCol]); const t = toSec(r[tCol >= 0 ? tCol : 0]);
      if (!ch || v == null || t == null) continue;
      const k = Math.round(t);
      if (!byT.has(k)) byT.set(k, { t: k });
      byT.get(k)[ch] = v;
    }
    samples.push(...[...byT.values()].sort((a, b) => a.t - b.t));
  } else {
    const map = head.map((h, i) => (i === tCol ? null : channelOf(h)));
    rows.slice(1).forEach((r, idx) => {
      const s = { t: tCol >= 0 ? toSec(r[tCol]) ?? idx : idx };
      let any = false;
      map.forEach((ch, i) => { if (ch && s[ch] === undefined) { const v = numv(r[i]); if (v != null) { s[ch] = v; any = true; } } });
      if (any) samples.push(s);
    });
  }
  if (!samples.length) throw new Error('Nessun parametro OBD riconosciuto (giri, velocità, temperatura…)');
  const t0 = samples[0].t;
  for (const s of samples) s.t = round(s.t - t0, 1);
  return samples;
}

/** Riepilogo della sessione con allarmi. */
export function obdSummary(samples) {
  const vals = (ch) => samples.map((s) => s[ch]).filter((v) => v != null);
  const stat = (ch) => { const v = vals(ch); return v.length ? { min: round(Math.min(...v), 1), max: round(Math.max(...v), 1), avg: round(v.reduce((a, b) => a + b, 0) / v.length, 1) } : null; };
  const duration = samples.at(-1).t;
  let km = 0; let idle = 0; let fuelL = 0;
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i].t - samples[i - 1].t;
    if (dt <= 0 || dt > 30) continue;
    const sp = samples[i].speed ?? samples[i - 1].speed;
    if (sp != null) { km += (sp * dt) / 3600; if (sp < 2 && (samples[i].rpm ?? 1) > 0) idle += dt; }
    // Consumo: da fuel rate (L/h) oppure da MAF (g/s) con rapporto stechiometrico benzina 14,7 e densità 745 g/L
    const fr = samples[i].fuelRate; const maf = samples[i].maf;
    if (fr != null) fuelL += (fr * dt) / 3600;
    else if (maf != null) fuelL += (maf / 14.7 / 745) * dt;
  }
  const out = {
    samples: samples.length, durationMin: round(duration / 60, 1), km: round(km, 2), idleMin: round(idle / 60, 1),
    fuelL: fuelL ? round(fuelL, 2) : null, per100: fuelL && km > 0.5 ? round((fuelL / km) * 100, 2) : null,
    rpm: stat('rpm'), speed: stat('speed'), coolant: stat('coolant'), voltage: stat('voltage'), load: stat('load'), throttle: stat('throttle'), iat: stat('iat'),
    alerts: [],
  };
  if (out.coolant?.max >= 105) out.alerts.push({ level: 'danger', text: `Temperatura liquido fino a ${out.coolant.max} °C: possibile surriscaldamento` });
  if (out.voltage && out.voltage.min < 11.8 && out.voltage.min > 5) out.alerts.push({ level: 'warn', text: `Tensione minima ${out.voltage.min} V: batteria o alternatore da controllare` });
  if (out.voltage?.max > 15) out.alerts.push({ level: 'warn', text: `Tensione massima ${out.voltage.max} V: possibile regolatore difettoso` });
  if (out.rpm?.max > 6000) out.alerts.push({ level: 'info', text: `Giri massimi ${out.rpm.max}` });
  if (duration > 300 && out.coolant && out.coolant.max < 70) out.alerts.push({ level: 'warn', text: 'Il motore non ha raggiunto la temperatura: termostato?' });
  if (duration > 0 && idle / duration > 0.3) out.alerts.push({ level: 'info', text: `${Math.round((idle / duration) * 100)}% del tempo al minimo` });
  return out;
}

/** Riduce i campioni per il salvataggio e i grafici (al massimo n punti). */
export function downsample(samples, n = 600) {
  if (samples.length <= n) return samples;
  const step = samples.length / n;
  return Array.from({ length: n }, (_, i) => samples[Math.floor(i * step)]);
}

const DTC_DB = {
  P0100: 'Circuito sensore MAF (debimetro)', P0101: 'Sensore MAF: segnale fuori campo', P0102: 'Sensore MAF: segnale basso', P0113: 'Sensore temperatura aria aspirata: segnale alto',
  P0115: 'Circuito sensore temperatura liquido', P0117: 'Sensore temperatura liquido: segnale basso', P0118: 'Sensore temperatura liquido: segnale alto', P0128: 'Termostato: temperatura liquido sotto la soglia',
  P0130: 'Sonda lambda (banco 1 sensore 1)', P0133: 'Sonda lambda: risposta lenta', P0135: 'Riscaldatore sonda lambda (B1S1)', P0141: 'Riscaldatore sonda lambda (B1S2)',
  P0171: 'Miscela troppo magra (banco 1)', P0172: 'Miscela troppo grassa (banco 1)', P0201: 'Iniettore cilindro 1', P0234: 'Sovralimentazione eccessiva (turbo)',
  P0299: 'Sovralimentazione insufficiente (turbo)', P0300: 'Mancate accensioni casuali', P0301: 'Mancata accensione cilindro 1', P0302: 'Mancata accensione cilindro 2',
  P0303: 'Mancata accensione cilindro 3', P0304: 'Mancata accensione cilindro 4', P0325: 'Sensore di detonazione', P0335: 'Sensore albero motore',
  P0340: 'Sensore albero a camme', P0380: 'Candelette (diesel)', P0400: 'Ricircolo gas di scarico (EGR)', P0401: 'EGR: flusso insufficiente',
  P0420: 'Efficienza catalizzatore sotto soglia (banco 1)', P0441: 'Sistema EVAP: flusso spurgo errato', P0442: 'EVAP: piccola perdita (tappo serbatoio?)', P0455: 'EVAP: grande perdita',
  P0500: 'Sensore velocità veicolo', P0505: 'Controllo regime minimo', P0562: 'Tensione di sistema bassa', P0563: 'Tensione di sistema alta',
  P0571: 'Interruttore pedale freno', P0606: 'Processore centralina motore', P0700: 'Guasto al cambio (leggere centralina cambio)', P2002: 'Efficienza filtro antiparticolato (DPF)',
  P2463: 'DPF: accumulo di fuliggine', P242F: 'DPF: accumulo di cenere', P2187: 'Miscela magra al minimo', P2279: 'Perdita aria aspirazione', P1570: 'Immobilizer (VAG)',
  U0100: 'Comunicazione persa con centralina motore', U0101: 'Comunicazione persa con centralina cambio', U0121: 'Comunicazione persa con ABS', U0155: 'Comunicazione persa con quadro strumenti',
  C0035: 'Sensore velocità ruota anteriore sinistra', C0040: 'Sensore velocità ruota anteriore destra', B1000: 'Guasto interno centralina',
};
const DTC_FAMILY = { P: 'Motore / cambio', C: 'Telaio (freni, sterzo, sospensioni)', B: 'Carrozzeria (airbag, clima, comfort)', U: 'Rete di comunicazione' };

export function dtcInfo(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!/^[PCBU][0-9A-F]{4}$/.test(c)) return null;
  const generic = c[1] === '0' || c[1] === '2' || (c[0] === 'P' && c[1] === '3' && false);
  return { code: c, family: DTC_FAMILY[c[0]], description: DTC_DB[c] || null, manufacturer: !generic };
}
