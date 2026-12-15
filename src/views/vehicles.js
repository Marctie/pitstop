// Veicoli: elenco, scheda completa, cambio veicolo attivo.
import { esc, fmtKm, fmtDate, fmtEur } from '../ui/dom.js';
import { vehicleOdo, analytics } from '../core/calc.js';
import { FUELS, VEHICLE_TYPES, nextRevisionDate } from '../core/model.js';
import { vehicleForm } from './forms.js';

export function renderVehicles(root, c, qs) {
  const { state } = c;
  const list = state.vehicles.slice().sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0));
  root.innerHTML = `<div class="toolbar"><p class="muted grow">${list.length} veicol${list.length === 1 ? 'o' : 'i'}</p><button class="btn primary" id="add" data-cy="new-vehicle">＋ Veicolo</button></div>
  <div class="veh-grid">${list.map((v) => {
    const a = analytics(state, v.id, 'all');
    const rows = [['Tipo', VEHICLE_TYPES[v.type]], ['Carburante', FUELS[v.fuel]?.label + (v.fuel2 ? ' + ' + FUELS[v.fuel2]?.label : '')], ['Targa', v.plate], ['Telaio', v.vin], ['Immatricolazione', v.regDate && fmtDate(v.regDate)],
      ['Prossima revisione', nextRevisionDate(v.regDate, v.lastRevision) && fmtDate(nextRevisionDate(v.regDate, v.lastRevision))], ['Serbatoio', v.tank && v.tank + ' ' + (FUELS[v.fuel]?.unit || 'L')],
      ['Assicurazione', [v.insurer, v.policy].filter(Boolean).join(' · ')], ['Pneumatici', v.tyres], ['Olio', v.oil], ['Potenza', v.kw && `${v.kw} kW (${Math.round(v.kw * 1.36)} CV)`], ['Classe', v.euro],
      ['Acquisto', [v.purchaseDate && fmtDate(v.purchaseDate), v.purchasePrice && fmtEur(v.purchasePrice, 0)].filter(Boolean).join(' · ')]].filter(([, x]) => x);
    return `<article class="card veh ${v.id === state.settings.currentVehicle ? 'current' : ''} ${v.archived ? 'faded' : ''}">
      <header class="card-h"><div><h3>${esc(v.name)}</h3><p class="muted tiny">${esc([v.make, v.model, v.year].filter(Boolean).join(' '))}</p></div>${v.id === state.settings.currentVehicle ? '<span class="badge ok">attivo</span>' : `<button class="btn small ghost" data-use="${v.id}">Usa</button>`}</header>
      <p class="odo">${fmtKm(vehicleOdo(state, v.id))}</p>
      <dl class="dl">${rows.map(([k, x]) => `<dt>${k}</dt><dd>${esc(x)}</dd>`).join('')}</dl>
      <p class="tiny muted">${a.refuels} rifornimenti · ${fmtEur(a.totalCost, 0)} spesi${a.avgPer100 ? ` · ${a.avgPer100} ${a.unit}/100` : ''}</p>
      <button class="btn ghost small" data-edit="${v.id}" data-cy="edit-vehicle">✏️ Modifica</button></article>`;
  }).join('') || '<div class="empty"><p>Nessun veicolo.</p></div>'}</div>`;
  root.querySelector('#add').onclick = () => vehicleForm(c);
  root.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => vehicleForm(c, state.vehicles.find((v) => v.id === b.dataset.edit))));
  root.querySelectorAll('[data-use]').forEach((b) => (b.onclick = () => c.update((s) => { s.settings.currentVehicle = b.dataset.use; }, 'Veicolo attivo cambiato')));
  if (qs.get('nuovo')) vehicleForm(c);
}
