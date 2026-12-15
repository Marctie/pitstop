import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zipSync, unzipSync, strToU8 } from 'fflate';
import { emptyState, completeFuel, addMonths, nextRevisionDate, validateFuel, odoWarning } from '../../src/core/model.js';
import { consumptionSegments, analytics, reminderStatus, vehicleOdo, periodRange } from '../../src/core/calc.js';
import { importFuelio, importFuelioArchive, importGenericCsv, mergeImport, parseCsv, parseDate, exportJson, readBackup } from '../../src/core/io.js';
import { parseWeConnectText, parseWeConnectHeader, toStateTrips, mergeTrips, tripStats } from '../../src/core/trips.js';
import { parseObdLog, obdSummary, dtcInfo } from '../../src/core/obd.js';
import { newDataKey, wrapKey, unwrapKey, encryptJson, decryptJson, encryptBackup, decryptBackup, recoveryCode, normalizeRecovery } from '../../src/core/crypto.js';

const fx = (f) => readFileSync(new URL('../fixtures/' + f, import.meta.url), 'utf8');

test('completeFuel calcola il valore mancante', () => {
  assert.equal(completeFuel({ qty: 20, price: 1.8 }).total, 36);
  assert.equal(completeFuel({ qty: 20, total: 36 }).price, 1.8);
  assert.equal(completeFuel({ price: 2, total: 50 }).qty, 25);
});

test('date: addMonths gestisce fine mese, revisione 4+2 anni', () => {
  assert.equal(addMonths('2024-01-31', 1), '2024-02-29');
  assert.equal(nextRevisionDate('2020-03-10', null, '2024-01-01'), '2024-03-10');
  assert.equal(nextRevisionDate('2015-03-10', null, '2024-01-01'), '2025-03-10');
  assert.equal(nextRevisionDate(null, '2023-05-01'), '2025-05-01');
  assert.equal(parseDate('15/01/2024'), '2024-01-15');
  assert.equal(parseDate('2024-02-01 12:30'), '2024-02-01');
});

test('consumo pieno-pieno con parziali e rifornimento saltato', () => {
  const s = emptyState();
  const f = (id, odo, qty, full, missed = false) => completeFuel({ id, vehicleId: 'v', date: `2024-01-${String(id).padStart(2, '0')}`, odo, qty, price: 2, full, missed, tank: 1 });
  s.fuel = [f(1, 1000, 40, true), f(2, 1300, 10, false), f(3, 1600, 30, true), f(4, 2000, 20, true, true), f(5, 2500, 35, true)];
  const segs = consumptionSegments(s.fuel, 'v');
  assert.equal(segs.length, 2); // il tratto con "saltato" è escluso
  assert.equal(segs[0].km, 600); assert.equal(segs[0].qty, 40); assert.equal(segs[0].per100, 6.67);
  assert.equal(segs[1].km, 500); assert.equal(segs[1].per100, 7);
});

test('import Fuelio sintetico: veicolo, rifornimenti (anche livello), spese e promemoria', () => {
  const imp = importFuelio(fx('fuelio-sintetico.csv'));
  assert.equal(imp.vehicles.length, 1);
  const v = imp.vehicles[0];
  assert.equal(v.name, 'Test Car'); assert.equal(v.fuel, 'benzina'); assert.equal(v.tank, 40); assert.equal(v.insurer, 'Assicurazione Demo');
  assert.equal(imp.fuel.length, 5);
  assert.equal(imp.fuel[0].station, 'Distributore A'); assert.equal(imp.fuel[3].time, '12:30'); assert.equal(imp.fuel[3].level, 20);
  assert.equal(imp.costs.length, 2);
  assert.deepEqual(imp.costs.map((c) => c.category).sort(), ['assicurazione', 'tagliando']);
  assert.equal(imp.reminders.length, 2);
  const s = emptyState(); mergeImport(s, imp);
  const segs = consumptionSegments(s.fuel, v.id);
  // pieno→pieno: 600 km, 21 L ; pieno (40 L)→livello: 40 + 0 - (20-10) = 30 L su 400 km ; livello→livello: 20 - (25-15) = 10 L su 300 km
  assert.equal(segs.length, 3);
  assert.equal(segs[0].qty, 21); assert.equal(segs[1].qty, 30); assert.equal(segs[1].km, 400); assert.equal(segs[2].qty, 10);
  assert.ok(segs[2].estimated);
});

test('archivio .fuelio (zip) con veicolo duplicato', () => {
  const csv = strToU8(fx('fuelio-sintetico.csv'));
  const zip = zipSync({ 'vehicle-1-local.csv': csv, 'vehicle-2-local.csv': csv, 'pictures.data': new Uint8Array([1, 2, 3]) });
  const imp = importFuelioArchive(zip, (b) => unzipSync(b));
  assert.equal(imp.vehicles.length, 1); assert.equal(imp.duplicates, 1);
});

test('mergeImport non duplica', () => {
  const s = emptyState();
  const imp = importFuelio(fx('fuelio-sintetico.csv'));
  mergeImport(s, imp);
  const r = mergeImport(s, { ...imp, vehicles: [] });
  assert.equal(r.fuel, 0); assert.ok(r.skipped >= 5);
});

test('CSV generico con intestazioni italiane e separatore ;', () => {
  const csv = 'Data;Km;Litri;Prezzo;Totale;Pieno;Distributore\n01/03/2024;1000;30;1,8;54;si;Eni\n15/03/2024;1500;;;45;;\n';
  const imp = importGenericCsv(csv, 'v1');
  assert.equal(imp.fuel.length, 1); assert.equal(imp.fuel[0].total, 54); assert.equal(imp.fuel[0].station, 'Eni');
  assert.equal(imp.costs.length, 1);
  assert.deepEqual(parseCsv('a;"b;c";d'), [['a', 'b;c', 'd']]);
});

test('backup JSON andata e ritorno', () => {
  const s = emptyState(); s.vehicles.push({ id: 'v', name: 'X' });
  assert.equal(readBackup(JSON.parse(exportJson(s, 't'))).vehicles[0].name, 'X');
  assert.throws(() => readBackup({ format: 'altro' }));
});

test('scadenze: stato e km stimati', () => {
  const s = emptyState();
  s.vehicles.push({ id: 'v', name: 'X' });
  s.fuel = [completeFuel({ id: 'a', vehicleId: 'v', date: '2024-01-01', odo: 10000, qty: 1, price: 1, full: true }), completeFuel({ id: 'b', vehicleId: 'v', date: '2024-01-11', odo: 10500, qty: 1, price: 1, full: true })];
  assert.equal(vehicleOdo(s, 'v'), 10500);
  const r1 = reminderStatus(s, { vehicleId: 'v', dueDate: '2024-01-15' }, '2024-01-12');
  assert.equal(r1.status, 'soon'); assert.equal(r1.daysLeft, 3);
  assert.equal(reminderStatus(s, { vehicleId: 'v', dueDate: '2024-01-01' }, '2024-01-12').status, 'overdue');
  const r3 = reminderStatus(s, { vehicleId: 'v', dueOdo: 15500 }, '2024-01-12');
  assert.equal(r3.kmLeft, 5000); assert.equal(r3.estDate, '2024-04-21'); // 50 km/giorno
});

test('analytics e periodi', () => {
  const s = emptyState(); mergeImport(s, importFuelio(fx('fuelio-sintetico.csv')));
  const v = s.vehicles[0].id;
  const a = analytics(s, v, 'all', '2024-03-01');
  assert.equal(a.refuels, 5); assert.equal(a.km, 1300);
  assert.equal(a.fuelCost, 140.4); assert.equal(a.otherCost, 600.5);
  assert.ok(a.avgPer100 > 0);
  assert.deepEqual(periodRange('prevyear', '2024-06-10'), ['2023-01-01', '2023-12-31']);
  assert.ok(validateFuel({}).length >= 3);
  assert.match(odoWarning(s.fuel, { vehicleId: v, date: '2024-03-01', odo: 900, tank: 1 }), /minori/);
});

test('We Connect Go: parser su testo sintetico', () => {
  const lines = fx('weconnect-sintetico.txt').split('\n');
  assert.equal(parseWeConnectHeader(lines).plate, 'XX123YY');
  const trips = parseWeConnectText(lines.join('\n'));
  assert.equal(trips.length, 3);
  assert.equal(trips[0].type, 'casa-lavoro'); assert.equal(trips[0].km, 12.3); assert.equal(trips[0].odoEnd, 50012);
  assert.match(trips[0].from, /Via Roma/); assert.match(trips[0].to, /Via Milano/);
  assert.equal(trips[1].from, ''); assert.equal(trips[1].type, 'privato');
  assert.equal(trips[2].odoStart, null); assert.equal(trips[2].type, 'lavoro'); assert.equal(trips[2].note, 'Aggiunto manualmente');
  const s = emptyState();
  assert.equal(mergeTrips(s, toStateTrips(trips, 'v')).added, 3);
  assert.equal(mergeTrips(s, toStateTrips(trips, 'v')).added, 0);
  const st = tripStats(s, 'v');
  assert.equal(st.count, 3); assert.equal(st.km, 79.4); assert.equal(st.byType.lavoro, 55);
});

test('OBD: log Car Scanner (formato lungo), riepilogo e allarmi', () => {
  const smp = parseObdLog(fx('obd-carscanner.csv'));
  assert.equal(smp.length, 4);
  const sm = obdSummary(smp);
  assert.equal(sm.coolant.max, 108); assert.equal(sm.voltage.min, 11.5);
  assert.ok(sm.alerts.some((a) => /surriscaldamento/.test(a.text)));
  assert.ok(sm.alerts.some((a) => /batteria/.test(a.text)));
  assert.ok(sm.km > 0.3 && sm.km < 0.4);
  const wide = parseObdLog('Time (s),Engine RPM (rpm),Vehicle speed (km/h)\n0,800,0\n1,1500,20\n');
  assert.equal(wide[1].rpm, 1500);
  assert.equal(dtcInfo('p0420').description.includes('catalizzatore'), true);
  assert.equal(dtcInfo('P1570').manufacturer, true);
  assert.equal(dtcInfo('X123'), null);
});

test('crypto: chiave avvolta, password errata, backup cifrato, codice di recupero', async () => {
  const key = await newDataKey();
  const w = await wrapKey(key, 'password-test', 1000);
  const k2 = await unwrapKey(w, 'password-test');
  const enc = await encryptJson(key, { a: 1 }, 'state');
  assert.deepEqual(await decryptJson(k2, enc, 'state'), { a: 1 });
  await assert.rejects(unwrapKey(w, 'sbagliata'));
  await assert.rejects(decryptJson(key, enc, 'altro-aad'));
  const b = await encryptBackup({ x: 'ciao' }, 'pw-backup-1');
  assert.equal(b.format, 'pitstop-enc');
  assert.deepEqual(await decryptBackup(b, 'pw-backup-1'), { x: 'ciao' });
  await assert.rejects(decryptBackup(b, 'no'));
  const rc = recoveryCode();
  assert.match(rc, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){4}$/);
  assert.equal(normalizeRecovery(rc.toLowerCase().replace(/-/g, ' ')), rc);
});
