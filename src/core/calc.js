// Calcoli e analisi: funzioni pure su array di dati, nessun accesso al DOM.
import { CATEGORIES, FUELS, round, todayIso } from './model.js';

const byOdo = (a, b) => a.odo - b.odo || a.date.localeCompare(b.date);
const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (f(x) || 0), 0);
const monthKey = (iso) => iso.slice(0, 7);

/**
 * Consumo da pieno a pieno per un serbatoio.
 * Tra due pieni si sommano le quantità dei parziali e del pieno di arrivo; se in mezzo c'è un rifornimento
 * "dimenticato" (missed) il tratto non è affidabile e viene saltato.
 * Ritorna i tratti con km, quantità, consumo per 100 km, km per unità e costo al km.
 */
export function consumptionSegments(fuelList, vehicleId, tank = 1) {
  const list = fuelList.filter((f) => f.vehicleId === vehicleId && (f.tank ?? 1) === tank && f.odo > 0).sort(byOdo);
  const segs = [];
  // "Ancora": pieno oppure rifornimento con livello noto nel serbatoio dopo il rifornimento (level, modalità Fuelio "livello")
  const isAnchor = (f) => f.full || f.level != null;
  let startIdx = list.findIndex(isAnchor);
  if (startIdx < 0) return segs;
  let qty = 0; let cost = 0; let broken = false;
  for (let i = startIdx + 1; i < list.length; i++) {
    const f = list[i];
    qty += f.qty || 0; cost += f.total || 0;
    if (f.missed) broken = true;
    if (isAnchor(f)) {
      const start = list[startIdx];
      const km = f.odo - start.odo;
      let used = qty;
      if (start.level != null || f.level != null) {
        // carburante usato = livello dopo l'ancora iniziale − livello prima di questo rifornimento
        const startLevel = start.level ?? start.fullLevel;
        const endLevel = f.level ?? f.fullLevel;
        used = startLevel != null && endLevel != null ? startLevel + (qty - (f.qty || 0)) - (endLevel - (f.qty || 0)) : null;
      }
      if (!broken && km > 0 && used > 0) {
        segs.push({
          fromId: start.id, toId: f.id, fromDate: start.date, date: f.date, odo: f.odo, km, qty: round(used, 2),
          per100: round((used / km) * 100, 2), kmPerUnit: round(km / used, 2), costPerKm: round(cost / km, 3),
          cost: round(cost, 2), fuelType: f.fuelType, estimated: start.level != null || f.level != null,
        });
      }
      startIdx = i; qty = 0; cost = 0; broken = false;
    }
  }
  return segs;
}

/** Consumo del rifornimento (sul pieno che chiude un tratto), per mostrarlo nella lista. */
export function consumptionByEntry(fuelList, vehicles) {
  const map = {};
  for (const v of vehicles) for (const t of [1, 2]) for (const s of consumptionSegments(fuelList, v.id, t)) map[s.toId] = s;
  return map;
}

export function vehicleOdo(state, vehicleId) {
  const odos = [
    ...state.fuel.filter((f) => f.vehicleId === vehicleId).map((f) => f.odo),
    ...state.costs.filter((c) => c.vehicleId === vehicleId).map((c) => c.odo),
    ...state.trips.filter((t) => t.vehicleId === vehicleId).map((t) => t.odoEnd),
    ...(state.vehicles.find((x) => x.id === vehicleId)?.odoLog || []).map((l) => l.odo),
  ].filter((x) => x > 0);
  const v = state.vehicles.find((x) => x.id === vehicleId);
  return Math.max(v?.odoStart || 0, ...odos, 0);
}

/** Km medi al giorno, stimati dagli ultimi 180 giorni (o da tutto lo storico se più corto). */
export function kmPerDay(state, vehicleId, today = todayIso()) {
  const pts = [
    ...state.fuel.filter((f) => f.vehicleId === vehicleId).map((f) => ({ d: f.date, o: f.odo })),
    ...state.costs.filter((c) => c.vehicleId === vehicleId && c.odo > 0).map((c) => ({ d: c.date, o: c.odo })),
    ...(state.trips || []).filter((t) => t.vehicleId === vehicleId && t.odoEnd > 0).map((t) => ({ d: t.date, o: t.odoEnd })),
    ...(state.vehicles.find((x) => x.id === vehicleId)?.odoLog || []).map((l) => ({ d: l.date, o: l.odo })),
  ].filter((p) => p.o > 0).sort((a, b) => a.d.localeCompare(b.d));
  if (pts.length < 2) return null;
  const from = new Date(today); from.setDate(from.getDate() - 180);
  const fromIso = from.toISOString().slice(0, 10);
  const recent = pts.filter((p) => p.d >= fromIso);
  const use = recent.length >= 2 ? recent : pts;
  const a = use[0]; const b = use[use.length - 1];
  const days = (new Date(b.d) - new Date(a.d)) / 86400000;
  if (days < 1 || b.o <= a.o) return null;
  return (b.o - a.o) / days;
}

/** Tutte le spese di un veicolo come movimenti unificati (carburante + costi), in un intervallo di date. */
export function expenses(state, vehicleId, from = '0000', to = '9999') {
  const inRange = (d) => d >= from && d <= to;
  const v = (x) => !vehicleId || x.vehicleId === vehicleId;
  return [
    ...state.fuel.filter((f) => v(f) && inRange(f.date)).map((f) => ({ date: f.date, category: 'carburante', amount: f.total || 0, odo: f.odo })),
    ...state.costs.filter((c) => v(c) && inRange(c.date)).map((c) => ({
      date: c.date, category: c.category, amount: CATEGORIES[c.category]?.income ? -(c.amount || 0) : (c.amount || 0), odo: c.odo,
    })),
  ];
}

export function periodRange(period, today = todayIso()) {
  const y = today.slice(0, 4);
  const d = new Date(today + 'T12:00:00');
  const back = (days) => { const x = new Date(d); x.setDate(x.getDate() - days); return x.toISOString().slice(0, 10); };
  switch (period) {
    case 'month': return [today.slice(0, 8) + '01', today];
    case '3m': return [back(91), today];
    case '6m': return [back(182), today];
    case 'year': return [y + '-01-01', today];
    case '12m': return [back(365), today];
    case 'prevyear': return [`${+y - 1}-01-01`, `${+y - 1}-12-31`];
    default: return ['0000-01-01', '9999-12-31'];
  }
}

/** Riepilogo completo per la schermata Analisi. */
export function analytics(state, vehicleId, period = 'all', today = todayIso()) {
  const [from, to] = periodRange(period, today);
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  const fuel = state.fuel.filter((f) => f.vehicleId === vehicleId && f.date >= from && f.date <= to);
  const costs = state.costs.filter((c) => c.vehicleId === vehicleId && c.date >= from && c.date <= to);
  const segsAll = [1, 2].flatMap((t) => consumptionSegments(state.fuel, vehicleId, t).map((s) => ({ ...s, tank: t })));
  const segs = segsAll.filter((s) => s.date >= from && s.date <= to);
  const segs1 = segs.filter((s) => s.tank === 1);
  const exps = expenses(state, vehicleId, from, to);

  // Km nel periodo: dai punti noti (rifornimenti e spese con km)
  const odoPts = [...fuel.map((f) => f.odo), ...costs.map((c) => c.odo)].filter((x) => x > 0);
  let km = odoPts.length >= 2 ? Math.max(...odoPts) - Math.min(...odoPts) : 0;
  if (period === 'all' && vehicle?.odoStart && odoPts.length) km = Math.max(...odoPts) - Math.min(vehicle.odoStart, ...odoPts);

  const fuelCost = sum(fuel, (f) => f.total);
  const otherCost = sum(costs.filter((c) => !CATEGORIES[c.category]?.income), (c) => c.amount);
  const income = sum(costs.filter((c) => CATEGORIES[c.category]?.income), (c) => c.amount);
  const totalCost = fuelCost + otherCost - income;
  const qty = sum(fuel, (f) => f.qty);
  const segKm = sum(segs1, (s) => s.km); const segQty = sum(segs1, (s) => s.qty);

  const byCategory = {};
  for (const e of exps) byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;

  const months = {};
  for (const e of exps) {
    const m = monthKey(e.date);
    months[m] ??= { fuel: 0, other: 0 };
    if (e.category === 'carburante') months[m].fuel += e.amount; else months[m].other += e.amount;
  }
  const monthList = Object.keys(months).sort().map((m) => ({ month: m, fuel: round(months[m].fuel), other: round(months[m].other), total: round(months[m].fuel + months[m].other) }));

  // Km per mese: differenza tra l'odometro massimo del mese e quello del mese precedente
  const odoByMonth = {};
  for (const f of state.fuel.filter((x) => x.vehicleId === vehicleId)) odoByMonth[monthKey(f.date)] = Math.max(odoByMonth[monthKey(f.date)] || 0, f.odo);
  const om = Object.keys(odoByMonth).sort();
  const kmByMonth = om.slice(1).map((m, i) => ({ month: m, km: odoByMonth[m] - odoByMonth[om[i]] })).filter((x) => x.month >= from.slice(0, 7) && x.month <= to.slice(0, 7));

  const priceSeries = fuel.filter((f) => f.price > 0).sort((a, b) => a.date.localeCompare(b.date)).map((f) => ({ date: f.date, price: f.price, fuelType: f.fuelType }));

  const stations = {};
  for (const f of fuel) {
    const k = (f.station || '').trim() || '—';
    stations[k] ??= { name: k, count: 0, total: 0, qty: 0 };
    stations[k].count++; stations[k].total += f.total || 0; stations[k].qty += f.qty || 0;
  }
  const stationList = Object.values(stations).map((s) => ({ ...s, avgPrice: s.qty ? round(s.total / s.qty, 3) : null, total: round(s.total) })).sort((a, b) => b.count - a.count);

  const years = {};
  for (const e of expenses(state, vehicleId)) {
    const y = e.date.slice(0, 4);
    years[y] ??= { year: y, fuel: 0, other: 0 };
    if (e.category === 'carburante') years[y].fuel += e.amount; else years[y].other += e.amount;
  }
  const yearList = Object.values(years).sort((a, b) => a.year.localeCompare(b.year)).map((y) => ({ ...y, fuel: round(y.fuel), other: round(y.other), total: round(y.fuel + y.other) }));

  const days = Math.max(1, (new Date(Math.min(new Date(to), new Date(today))) - new Date(exps.length ? exps.map((e) => e.date).sort()[0] : today)) / 86400000 + 1);
  const kpd = kmPerDay(state, vehicleId, today);

  return {
    from, to, unit: FUELS[vehicle?.fuel]?.unit || 'L',
    refuels: fuel.length, qty: round(qty), fuelCost: round(fuelCost), otherCost: round(otherCost), income: round(income), totalCost: round(totalCost),
    km,
    avgPer100: segKm ? round((segQty / segKm) * 100, 2) : null,
    avgKmPerUnit: segQty ? round(segKm / segQty, 2) : null,
    lastPer100: segs1.at(-1)?.per100 ?? null,
    bestPer100: segs1.length ? Math.min(...segs1.map((s) => s.per100)) : null,
    worstPer100: segs1.length ? Math.max(...segs1.map((s) => s.per100)) : null,
    fuelCostPerKm: km ? round(fuelCost / km, 3) : null,
    totalCostPerKm: km ? round(totalCost / km, 3) : null,
    avgPrice: qty ? round(fuelCost / qty, 3) : null,
    minPrice: priceSeries.length ? Math.min(...priceSeries.map((p) => p.price)) : null,
    maxPrice: priceSeries.length ? Math.max(...priceSeries.map((p) => p.price)) : null,
    avgRefuel: fuel.length ? round(fuelCost / fuel.length) : null,
    avgQty: fuel.length ? round(qty / fuel.length) : null,
    costPerDay: round(totalCost / days),
    costPerMonth: round((totalCost / days) * 30.44),
    kmPerDay: kpd ? round(kpd, 1) : null,
    yearProjectionKm: kpd ? Math.round(kpd * 365) : null,
    segments: segs, byCategory, months: monthList, kmByMonth, priceSeries, stations: stationList, years: yearList,
  };
}

/** Scadenze con stato (scaduto, in arrivo, ok), anche a km con la stima della data. */
export function reminderStatus(state, r, today = todayIso(), daysBefore = state.settings?.notifyDaysBefore ?? 7) {
  const odo = vehicleOdo(state, r.vehicleId);
  const kpd = kmPerDay(state, r.vehicleId, today);
  let daysLeft = null; let kmLeft = null; let estDate = null;
  if (r.dueDate) daysLeft = Math.round((new Date(r.dueDate + 'T12:00:00') - new Date(today + 'T12:00:00')) / 86400000);
  if (r.dueOdo) {
    kmLeft = r.dueOdo - odo;
    if (kpd) {
      const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() + Math.round(kmLeft / kpd));
      estDate = d.toISOString().slice(0, 10);
    }
  }
  const overdue = (daysLeft !== null && daysLeft < 0) || (kmLeft !== null && kmLeft < 0);
  const soon = !overdue && ((daysLeft !== null && daysLeft <= daysBefore) || (kmLeft !== null && kmLeft <= 500));
  return { odo, daysLeft, kmLeft, estDate, status: r.done ? 'done' : overdue ? 'overdue' : soon ? 'soon' : 'ok' };
}

export function upcomingReminders(state, today = todayIso()) {
  return state.reminders.filter((r) => !r.done).map((r) => ({ ...r, ...reminderStatus(state, r, today) }))
    .sort((a, b) => {
      const rank = { overdue: 0, soon: 1, ok: 2 };
      return rank[a.status] - rank[b.status] || (a.daysLeft ?? 99999) - (b.daysLeft ?? 99999) || (a.kmLeft ?? 1e9) - (b.kmLeft ?? 1e9);
    });
}

/** Previsione del prossimo rifornimento dall'intervallo medio tra i pieni. */
export function nextRefuelEstimate(state, vehicleId, today = todayIso()) {
  const list = state.fuel.filter((f) => f.vehicleId === vehicleId && (f.tank ?? 1) === 1).sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  if (list.length < 3) return null;
  const gaps = list.slice(1).map((f, i) => (new Date(f.date) - new Date(list[i].date)) / 86400000);
  const avg = sum(gaps) / gaps.length;
  const d = new Date(list.at(-1).date + 'T12:00:00'); d.setDate(d.getDate() + Math.round(avg));
  return { date: d.toISOString().slice(0, 10), everyDays: round(avg, 1) };
}

/** Variazione di prezzo dell'ultimo rifornimento rispetto alla media degli ultimi 5 dello stesso carburante. */
export function priceInsight(state, vehicleId) {
  const list = state.fuel.filter((f) => f.vehicleId === vehicleId && f.price > 0).sort((a, b) => a.date.localeCompare(b.date));
  const last = list.at(-1); if (!last) return null;
  const prev = list.filter((f) => f.fuelType === last.fuelType && f.id !== last.id).slice(-5);
  if (!prev.length) return null;
  const avg = sum(prev, (f) => f.price) / prev.length;
  return { last: last.price, avg: round(avg, 3), diffPct: round(((last.price - avg) / avg) * 100, 1) };
}
