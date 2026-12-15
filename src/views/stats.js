// Statistiche complete: consumi, prezzi, spese per categoria e per mese, km, anni, distributori, confronto veicoli.
import { esc, fmtEur, fmtKm, fmtNum, fmtDate, fmtMonth } from '../ui/dom.js';
import { chart } from '../ui/charts.js';
import { analytics } from '../core/calc.js';
import { CATEGORIES, FUELS } from '../core/model.js';
import { fuelCsv, costsCsv } from '../core/io.js';
import { saveFile } from '../platform/files.js';

const PERIODS = { month: 'Questo mese', '3m': '3 mesi', '6m': '6 mesi', year: "Quest'anno", '12m': '12 mesi', prevyear: 'Anno scorso', all: 'Sempre' };

export function renderStats(root, c, qs) {
  const { state, vehicle: v } = c;
  if (!v) { root.innerHTML = '<div class="empty"><a class="btn primary" href="#/veicoli?nuovo=1">Aggiungi veicolo</a></div>'; return; }
  const period = qs.get('p') || sessionStorage.getItem('pitstop.period') || '12m';
  sessionStorage.setItem('pitstop.period', period);
  const a = analytics(state, v.id, period);
  const u = a.unit;
  const tco = (v.purchasePrice || 0) + analytics(state, v.id, 'all').totalCost;

  root.innerHTML = `
  <div class="chips period">${Object.entries(PERIODS).map(([k, l]) => `<a class="chip ${k === period ? 'on' : ''}" href="#/statistiche?p=${k}">${l}</a>`).join('')}</div>
  <p class="muted tiny">${fmtDate(a.from === '0000-01-01' ? null : a.from)} → ${fmtDate(a.to)}</p>

  <div class="kpi-grid">
    ${kpi('Spesa totale', fmtEur(a.totalCost, 0), `carburante ${fmtEur(a.fuelCost, 0)} · altro ${fmtEur(a.otherCost, 0)}`)}
    ${kpi('Km percorsi', fmtKm(a.km), a.kmPerDay ? `${fmtNum(a.kmPerDay, 1)} km/giorno` : '')}
    ${kpi('Consumo medio', a.avgPer100 != null ? `${fmtNum(a.avgPer100, 2)} ${u}/100km` : '—', a.avgKmPerUnit ? `${fmtNum(a.avgKmPerUnit, 2)} km/${u}` : '')}
    ${kpi('Migliore / peggiore', a.bestPer100 != null ? `${fmtNum(a.bestPer100, 2)} / ${fmtNum(a.worstPer100, 2)}` : '—', `${u}/100 km`)}
    ${kpi('Costo al km', a.totalCostPerKm != null ? fmtEur(a.totalCostPerKm, 3) : '—', a.fuelCostPerKm != null ? `solo carburante ${fmtEur(a.fuelCostPerKm, 3)}` : '')}
    ${kpi('Prezzo medio', a.avgPrice ? `${fmtNum(a.avgPrice, 3)} €/${u}` : '—', a.minPrice ? `min ${fmtNum(a.minPrice, 3)} · max ${fmtNum(a.maxPrice, 3)}` : '')}
    ${kpi('Rifornimenti', a.refuels, a.avgRefuel ? `medio ${fmtEur(a.avgRefuel)} · ${fmtNum(a.avgQty, 1)} ${u}` : '')}
    ${kpi('Costo mensile', fmtEur(a.costPerMonth, 0), `${fmtEur(a.costPerDay)} al giorno`)}
    ${kpi('Carburante', `${fmtNum(a.qty, 0)} ${u}`, a.yearProjectionKm ? `stima ${fmtNum(a.yearProjectionKm)} km/anno` : '')}
    ${kpi('Costo di possesso', fmtEur(tco, 0), v.purchasePrice ? 'acquisto + tutte le spese' : 'tutte le spese (aggiungi il prezzo d’acquisto nel veicolo)')}
  </div>

  <div class="grid2">
    ${box('chCons', '📉 Consumo per pieno', `${u}/100 km, con media mobile`)}
    ${box('chPrice', '💲 Prezzo pagato', `€/${u}`)}
    ${box('chMonth', '📅 Spese per mese', 'carburante e altre spese')}
    ${box('chCat', '🍩 Spese per categoria', '')}
    ${box('chKm', '🛣️ Km per mese', 'dalla differenza dei contachilometri')}
    ${box('chYear', '📆 Anni a confronto', 'spesa totale per anno')}
  </div>

  <section class="card"><header class="card-h"><h3>⛽ Distributori</h3></header>
    ${a.stations.length ? `<div class="table-wrap"><table><thead><tr><th>Distributore</th><th>Volte</th><th>Speso</th><th>Prezzo medio</th></tr></thead><tbody>${a.stations.slice(0, 15).map((s) => `<tr><td>${esc(s.name)}</td><td>${s.count}</td><td>${fmtEur(s.total, 0)}</td><td>${s.avgPrice ? fmtNum(s.avgPrice, 3) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nessun dato.</p>'}
  </section>

  <section class="card"><header class="card-h"><h3>🔎 Tratti di consumo (pieno → pieno)</h3><span class="muted tiny">${a.segments.length} tratti</span></header>
    ${a.segments.length ? `<div class="table-wrap"><table><thead><tr><th>Dal</th><th>Al</th><th>Km</th><th>${u}</th><th>${u}/100</th><th>km/${u}</th><th>€/km</th></tr></thead><tbody>${a.segments.slice().reverse().slice(0, 60).map((s) => `<tr><td>${fmtDate(s.fromDate)}</td><td>${fmtDate(s.date)}</td><td>${fmtNum(s.km)}</td><td>${fmtNum(s.qty, 2)}</td><td><b>${fmtNum(s.per100, 2)}</b>${s.estimated ? ' <span title="calcolato dal livello del serbatoio">≈</span>' : ''}</td><td>${fmtNum(s.kmPerUnit, 1)}</td><td>${fmtNum(s.costPerKm, 3)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Servono almeno due pieni (o rifornimenti con livello).</p>'}
  </section>

  ${state.vehicles.length > 1 ? compare(state, period) : ''}

  <section class="card"><header class="card-h"><h3>📤 Esporta per Excel</h3></header>
    <div class="actions"><button class="btn ghost" id="xFuel">Rifornimenti (CSV)</button><button class="btn ghost" id="xCost">Spese (CSV)</button></div></section>`;

  root.querySelector('#xFuel').onclick = () => saveFile('pitstop-rifornimenti.csv', fuelCsv(state), 'text/csv');
  root.querySelector('#xCost').onclick = () => saveFile('pitstop-spese.csv', costsCsv(state), 'text/csv');

  const s1 = a.segments.filter((s) => s.tank === 1);
  if (s1.length) {
    const ma = s1.map((_, i) => { const w = s1.slice(Math.max(0, i - 4), i + 1); return +(w.reduce((x, y) => x + y.per100, 0) / w.length).toFixed(2); });
    chart(root.querySelector('#chCons'), { type: 'line', labels: s1.map((s) => fmtDate(s.date)), datasets: [
      { label: `${u}/100 km`, data: s1.map((s) => s.per100), borderColor: '#22c55e', backgroundColor: 'rgba(34,197,94,.12)', fill: true },
      { label: 'Media mobile (5)', data: ma, borderColor: '#f59e0b', borderDash: [5, 4], pointRadius: 0 }], tooltipFmt: (x) => fmtNum(x, 2) });
  } else empty(root, 'chCons');
  if (a.priceSeries.length) {
    const types = [...new Set(a.priceSeries.map((p) => p.fuelType))];
    chart(root.querySelector('#chPrice'), { type: 'line', labels: a.priceSeries.map((p) => fmtDate(p.date)),
      datasets: types.map((t) => ({ label: FUELS[t]?.label || t, data: a.priceSeries.map((p) => (p.fuelType === t ? p.price : null)), borderColor: FUELS[t]?.color || '#3b82f6', spanGaps: true })), tooltipFmt: (x) => fmtNum(x, 3) + ' €' });
  } else empty(root, 'chPrice');
  if (a.months.length) chart(root.querySelector('#chMonth'), { type: 'bar', stacked: true, labels: a.months.map((m) => fmtMonth(m.month)), datasets: [{ label: 'Carburante', data: a.months.map((m) => m.fuel), backgroundColor: '#22c55e' }, { label: 'Altre spese', data: a.months.map((m) => m.other), backgroundColor: '#3b82f6' }], tooltipFmt: (x) => fmtEur(x) });
  else empty(root, 'chMonth');
  const cats = Object.entries(a.byCategory).filter(([, x]) => x > 0).sort((x, y) => y[1] - x[1]);
  if (cats.length) chart(root.querySelector('#chCat'), { type: 'doughnut', labels: cats.map(([k]) => CATEGORIES[k]?.label || k), datasets: [{ data: cats.map(([, x]) => Math.round(x)), backgroundColor: cats.map(([k]) => CATEGORIES[k]?.color || '#94a3b8') }], tooltipFmt: (x) => fmtEur(x, 0) });
  else empty(root, 'chCat');
  if (a.kmByMonth.length) chart(root.querySelector('#chKm'), { type: 'bar', labels: a.kmByMonth.map((m) => fmtMonth(m.month)), datasets: [{ label: 'km', data: a.kmByMonth.map((m) => m.km), backgroundColor: '#8b5cf6' }], tooltipFmt: (x) => fmtKm(x) });
  else empty(root, 'chKm');
  if (a.years.length) chart(root.querySelector('#chYear'), { type: 'bar', stacked: true, labels: a.years.map((y) => y.year), datasets: [{ label: 'Carburante', data: a.years.map((y) => y.fuel), backgroundColor: '#22c55e' }, { label: 'Altre spese', data: a.years.map((y) => y.other), backgroundColor: '#3b82f6' }], tooltipFmt: (x) => fmtEur(x, 0) });
  else empty(root, 'chYear');
}

const kpi = (t, v, s) => `<div class="card kpi"><span>${t}</span><b>${v}</b><small>${s || '&nbsp;'}</small></div>`;
const box = (id, t, s) => `<section class="card"><header class="card-h"><h3>${t}</h3><span class="muted tiny">${s}</span></header><div class="chart-box"><canvas id="${id}"></canvas></div></section>`;
const empty = (root, id) => { root.querySelector('#' + id).parentElement.innerHTML = '<p class="muted">Dati insufficienti per questo periodo.</p>'; };

function compare(state, period) {
  const rows = state.vehicles.map((v) => ({ v, a: analytics(state, v.id, period) }));
  return `<section class="card"><header class="card-h"><h3>🚗 Confronto veicoli</h3><span class="muted tiny">${PERIODS[period]}</span></header><div class="table-wrap"><table>
    <thead><tr><th>Veicolo</th><th>Km</th><th>Consumo</th><th>Spesa</th><th>€/km</th></tr></thead>
    <tbody>${rows.map(({ v, a }) => `<tr><td>${esc(v.name)}</td><td>${fmtNum(a.km)}</td><td>${a.avgPer100 != null ? fmtNum(a.avgPer100, 2) + ' ' + a.unit + '/100' : '—'}</td><td>${fmtEur(a.totalCost, 0)}</td><td>${a.totalCostPerKm != null ? fmtNum(a.totalCostPerKm, 3) : '—'}</td></tr>`).join('')}</tbody></table></div></section>`;
}
