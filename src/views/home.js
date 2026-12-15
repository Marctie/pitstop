// Cruscotto: situazione del veicolo, scadenze, ultimi rifornimenti, consumo e spesa del mese.
import { esc, fmtEur, fmtKm, fmtNum, fmtDate } from '../ui/dom.js';
import { chart } from '../ui/charts.js';
import { analytics, vehicleOdo, upcomingReminders, nextRefuelEstimate, priceInsight, consumptionByEntry } from '../core/calc.js';
import { FUELS, CATEGORIES } from '../core/model.js';
import { fuelForm, reminderForm, completeReminder } from './forms.js';
import { notifyPermission, requestNotify, syncNotifications } from '../platform/notify.js';

export function remBadge(r) {
  if (!r.dueDate && !r.dueOdo) return '<span class="badge">da completare</span>';
  const parts = [];
  if (r.daysLeft != null) parts.push(r.daysLeft < 0 ? `scaduta da ${-r.daysLeft} gg` : r.daysLeft === 0 ? 'oggi' : `tra ${r.daysLeft} gg`);
  if (r.kmLeft != null) parts.push(r.kmLeft < 0 ? `+${fmtNum(-r.kmLeft)} km` : `${fmtNum(r.kmLeft)} km`);
  return `<span class="badge ${r.status}">${parts.join(' · ')}</span>`;
}

export async function renderHome(root, c) {
  const { state, vehicle: v } = c;
  if (!v) {
    root.innerHTML = `<div class="empty hero"><img src="icons/icon-192.png" alt="" width="96" height="96"><h2>Iniziamo!</h2><p>Aggiungi il tuo primo veicolo oppure importa i dati da Fuelio o da un backup.</p>
      <div class="actions"><a class="btn primary" href="#/veicoli?nuovo=1" data-cy="add-vehicle">🚗 Aggiungi veicolo</a><a class="btn ghost" href="#/impostazioni?import=1">📥 Importa dati</a></div></div>`;
    return;
  }
  const a = analytics(state, v.id, 'month');
  const y = analytics(state, v.id, '12m');
  const all = analytics(state, v.id, 'all');
  const odo = vehicleOdo(state, v.id);
  const rems = upcomingReminders(state).filter((r) => r.vehicleId === v.id).slice(0, 5);
  const next = nextRefuelEstimate(state, v.id);
  const pi = priceInsight(state, v.id);
  const unit = FUELS[v.fuel]?.unit || 'L';
  const last = state.fuel.filter((f) => f.vehicleId === v.id).sort((x, z) => z.date.localeCompare(x.date) || z.odo - x.odo).slice(0, 4);
  const cons = consumptionByEntry(state.fuel, [v]);
  const incomplete = state.reminders.filter((r) => r.vehicleId === v.id && !r.done && !r.dueDate && !r.dueOdo);

  root.innerHTML = `
  <section class="hero-card card">
    <div class="hero-main">
      <div><p class="muted tiny">${esc([v.make, v.model, v.year].filter(Boolean).join(' · ')) || esc(FUELS[v.fuel]?.label)}${v.plate ? ` · <span class="plate">${esc(v.plate)}</span>` : ''}</p>
        <h2>${esc(v.name)}</h2>
        <p class="odo" data-cy="odo">${fmtKm(odo)}</p></div>
      <button class="btn primary" id="addFuel" data-cy="home-add-fuel">⛽ Rifornimento</button>
    </div>
    <div class="kpis">
      <div class="kpi"><span>Consumo medio</span><b data-cy="avg">${all.avgPer100 != null ? fmtNum(all.avgPer100, 2) + ` ${unit}/100` : '—'}</b><small>${all.avgKmPerUnit != null ? fmtNum(all.avgKmPerUnit, 1) + ` km/${unit}` : 'servono 2 pieni'}</small></div>
      <div class="kpi"><span>Ultimo consumo</span><b>${all.lastPer100 != null ? fmtNum(all.lastPer100, 2) : '—'}</b><small>${all.lastPer100 != null && all.avgPer100 ? (all.lastPer100 <= all.avgPer100 ? '🟢 sotto la media' : '🟠 sopra la media') : ''}</small></div>
      <div class="kpi"><span>Spesa del mese</span><b>${fmtEur(a.totalCost, 0)}</b><small>carburante ${fmtEur(a.fuelCost, 0)}</small></div>
      <div class="kpi"><span>Costo al km (12 mesi)</span><b>${y.totalCostPerKm != null ? fmtEur(y.totalCostPerKm, 3) : '—'}</b><small>${y.km ? fmtKm(y.km) + ' percorsi' : ''}</small></div>
    </div>
  </section>

  ${incomplete.length ? `<div class="banner info">📝 ${incomplete.length} scadenz${incomplete.length > 1 ? 'e' : 'a'} da completare con la data (${incomplete.map((r) => esc(r.title)).join(', ')}). <a href="#/scadenze">Completa</a></div>` : ''}

  <div class="grid2">
    <section class="card">
      <header class="card-h"><h3>⏰ Prossime scadenze</h3><a href="#/scadenze" class="link">Tutte</a></header>
      ${rems.filter((r) => r.dueDate || r.dueOdo).length ? `<ul class="list">${rems.filter((r) => r.dueDate || r.dueOdo).map((r) => `<li class="li"><span class="ico">${CATEGORIES[r.category]?.icon || '⏰'}</span>
        <div class="grow"><b>${esc(r.title)}</b><small>${r.dueDate ? fmtDate(r.dueDate) : ''}${r.dueOdo ? ` · a ${fmtKm(r.dueOdo)}` : ''}${r.estDate && !r.dueDate ? ` · stimata ${fmtDate(r.estDate)}` : ''}</small></div>
        ${remBadge(r)}<button class="btn small ghost" data-done="${r.id}" title="Segna come fatta">✔</button></li>`).join('')}</ul>`
        : `<p class="muted">Nessuna scadenza. <button class="btn link" id="addRem">Aggiungi assicurazione, bollo, revisione…</button></p>`}
    </section>

    <section class="card">
      <header class="card-h"><h3>⛽ Ultimi rifornimenti</h3><a href="#/rifornimenti" class="link">Tutti</a></header>
      ${last.length ? `<ul class="list">${last.map((f) => `<li class="li"><div class="grow"><b>${fmtDate(f.date)}</b><small>${fmtKm(f.odo)} · ${fmtNum(f.qty, 2)} ${FUELS[f.fuelType]?.unit || 'L'} · ${fmtNum(f.price, 3)} €</small></div>
        <div class="right"><b>${fmtEur(f.total)}</b><small>${cons[f.id] ? fmtNum(cons[f.id].per100, 2) + ` ${unit}/100` : f.full ? 'pieno' : 'parziale'}</small></div></li>`).join('')}</ul>`
        : '<p class="muted">Nessun rifornimento ancora.</p>'}
      ${next && next.everyDays >= 1 ? `<p class="tiny muted">Prossimo rifornimento stimato: <b>${fmtDate(next.date)}</b> (in media ogni ${fmtNum(next.everyDays, 0)} giorni)</p>` : ''}
      ${pi ? `<p class="tiny ${pi.diffPct > 2 ? 'neg' : pi.diffPct < -2 ? 'pos' : 'muted'}">Ultimo prezzo ${fmtNum(pi.last, 3)} € · ${pi.diffPct > 0 ? '+' : ''}${fmtNum(pi.diffPct, 1)}% rispetto alla tua media recente</p>` : ''}
    </section>
  </div>

  <div class="grid2">
    <section class="card"><header class="card-h"><h3>📉 Consumo nel tempo</h3><a href="#/statistiche" class="link">Analisi</a></header><div class="chart-box"><canvas id="chCons"></canvas></div></section>
    <section class="card"><header class="card-h"><h3>💶 Spese ultimi 12 mesi</h3><span class="muted">${fmtEur(y.totalCost, 0)}</span></header><div class="chart-box"><canvas id="chSpend"></canvas></div></section>
  </div>

  <section class="card stats-strip">
    <div><span>Totale speso</span><b>${fmtEur(all.totalCost, 0)}</b></div>
    <div><span>Rifornimenti</span><b>${all.refuels}</b></div>
    <div><span>Km al giorno</span><b>${all.kmPerDay ?? '—'}</b></div>
    <div><span>Stima km/anno</span><b>${all.yearProjectionKm ? fmtNum(all.yearProjectionKm) : '—'}</b></div>
    <div><span>Prezzo medio</span><b>${all.avgPrice ? fmtNum(all.avgPrice, 3) + ' €' : '—'}</b></div>
  </section>`;

  root.querySelector('#addFuel').onclick = () => fuelForm(c);
  // Invito guidato ad attivare le notifiche (una sola volta, con un tocco esplicito)
  notifyPermission().then((p) => {
    if (['default', 'prompt', 'prompt-with-rationale'].includes(p) && !localStorage.getItem('pitstop.notifyAsked') && root.isConnected) {
      const b = document.createElement('div');
      b.className = 'banner info';
      b.innerHTML = '🔔 Vuoi un avviso prima di assicurazione, bollo, revisione e tagliando? <button class="btn small primary" data-cy="notify-yes">Attiva notifiche</button><button class="icon-btn" aria-label="Non ora">✕</button>';
      b.querySelector('[data-cy=notify-yes]').onclick = async () => { localStorage.setItem('pitstop.notifyAsked', '1'); b.remove(); if ((await requestNotify()) === 'granted') syncNotifications(c.state); };
      b.querySelector('.icon-btn').onclick = () => { localStorage.setItem('pitstop.notifyAsked', '1'); b.remove(); };
      root.prepend(b);
    }
  }).catch(() => {});
  root.querySelector('#addRem')?.addEventListener('click', () => reminderForm(c));
  root.querySelectorAll('[data-done]').forEach((b) => (b.onclick = () => completeReminder(c, rems.find((r) => r.id === b.dataset.done))));

  const segs = all.segments.filter((s) => s.tank === 1).slice(-30);
  if (segs.length) {
    chart(root.querySelector('#chCons'), { type: 'line', labels: segs.map((s) => fmtDate(s.date)), datasets: [{ label: `${unit}/100 km`, data: segs.map((s) => s.per100), borderColor: '#22c55e', backgroundColor: 'rgba(34,197,94,.15)', fill: true }], tooltipFmt: (x) => fmtNum(x, 2) });
  } else root.querySelector('#chCons').parentElement.innerHTML = '<p class="muted">Servono almeno due pieni per calcolare il consumo.</p>';
  if (y.months.length) {
    chart(root.querySelector('#chSpend'), { type: 'bar', stacked: true, labels: y.months.map((m) => m.month.slice(5) + '/' + m.month.slice(2, 4)),
      datasets: [{ label: 'Carburante', data: y.months.map((m) => m.fuel), backgroundColor: '#22c55e' }, { label: 'Altre spese', data: y.months.map((m) => m.other), backgroundColor: '#3b82f6' }], tooltipFmt: (x) => fmtEur(x) });
  } else root.querySelector('#chSpend').parentElement.innerHTML = '<p class="muted">Nessuna spesa negli ultimi 12 mesi.</p>';
}
