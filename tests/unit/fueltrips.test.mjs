import test from 'node:test';
import assert from 'node:assert/strict';
import { syncFuelTrips } from '../../src/core/trips.js';

const f = (id, date, odo) => ({ id, vehicleId: 'v1', date, odo, station: 'S' + id });

test('un viaggio per ogni coppia di pieni, ricalcolato su modifica, tipo conservato', () => {
  const s = { fuel: [f('a', '2024-01-01', 1000), f('b', '2024-01-10', 1500), f('c', '2024-01-20', 1900)], trips: [] };
  assert.equal(syncFuelTrips(s), 2);
  assert.deepEqual(s.trips.map((t) => [t.km, t.dateFrom, t.date]), [[500, '2024-01-01', '2024-01-10'], [400, '2024-01-10', '2024-01-20']]);
  s.trips[1].type = 'lavoro';
  s.fuel[2].odo = 2000; syncFuelTrips(s);
  assert.equal(s.trips[1].km, 500); assert.equal(s.trips[1].type, 'lavoro');
  s.fuel = s.fuel.filter((x) => x.id !== 'b'); syncFuelTrips(s);
  assert.deepEqual(s.trips.map((t) => t.km), [1000]);
});

test('salta i periodi già coperti da viaggi We Connect', () => {
  const s = { fuel: [f('a', '2024-01-01', 1000), f('b', '2024-01-10', 1500), f('c', '2024-01-20', 1900)],
    trips: [{ id: 'w', vehicleId: 'v1', source: 'weconnect', date: '2024-01-05', km: 10 }] };
  syncFuelTrips(s);
  assert.deepEqual(s.trips.filter((t) => t.source === 'rifornimenti').map((t) => t.km), [400]);
  assert.equal(s.trips.length, 2);
});
