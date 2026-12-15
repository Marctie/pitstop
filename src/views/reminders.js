// Scadenze: assicurazione, bollo, revisione, tagliando, gomme… per data e/o chilometri, con ricorrenza.
import { esc, fmtKm, fmtDate, fmtEur } from '../ui/dom.js';
import { reminderStatus } from '../core/calc.js';
import { CATEGORIES } from '../core/model.js';
import { reminderForm, completeReminder } from './forms.js';
import { remBadge } from './home.js';

export function renderReminders(root, c) {
  const { state, vehicle: v } = c;
  if (!v) { root.innerHTML = '<div class="empty"><a class="btn primary" href="#/veicoli?nuovo=1">Aggiungi veicolo</a></div>'; return; }
  const all = state.reminders.filter((r) => r.vehicleId === v.id).map((r) => ({ ...r, ...reminderStatus(state, r) }));
  const open = all.filter((r) => !r.done).sort((a, b) => ({ overdue: 0, soon: 1, ok: 2 }[a.status] - { overdue: 0, soon: 1, ok: 2 }[b.status]) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const done = all.filter((r) => r.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 30);
  const row = (r) => `<li class="li"><span class="ico">${CATEGORIES[r.category]?.icon || '⏰'}</span>
    <div class="grow click" data-edit="${r.id}" tabindex="0"><b>${esc(r.title)}</b><small>${r.dueDate ? 'scade ' + fmtDate(r.dueDate) : ''}${r.dueOdo ? ` · a ${fmtKm(r.dueOdo)}` : ''}${r.estDate ? ` · stimata ${fmtDate(r.estDate)}` : ''}${r.repeatMonths ? ` · ogni ${r.repeatMonths} mesi` : ''}${r.repeatKm ? ` / ${fmtKm(r.repeatKm)}` : ''}${r.amount ? ` · ~${fmtEur(r.amount, 0)}` : ''}</small></div>
    ${r.done ? `<span class="badge done">fatta ${fmtDate(r.doneAt)}</span>` : `${remBadge(r)}<button class="btn small" data-done="${r.id}" data-cy="rem-done">✔ Fatta</button>`}</li>`;
  root.innerHTML = `<div class="toolbar"><p class="muted grow">Gli avvisi arrivano ${state.settings.notifyDaysBefore} giorni prima, il giorno prima e il giorno stesso.</p><button class="btn primary" id="add" data-cy="add-rem">＋ Scadenza</button></div>
    <div class="chips">${['assicurazione', 'bollo', 'revisione', 'tagliando', 'pneumatici'].map((k) => `<button class="chip" data-new="${k}">${CATEGORIES[k].icon} ${CATEGORIES[k].label}</button>`).join('')}</div>
    <section class="card"><h3>Da fare</h3>${open.length ? `<ul class="list">${open.map(row).join('')}</ul>` : '<p class="muted">Nessuna scadenza aperta. 🎉</p>'}</section>
    ${done.length ? `<section class="card"><details><summary><h3 class="inline">Storico (${done.length})</h3></summary><ul class="list">${done.map(row).join('')}</ul></details></section>` : ''}
    <section class="card info-box"><h3>📌 Regole utili (Italia)</h3><ul class="tiny">
      <li><b>Revisione</b>: la prima a 4 anni dall'immatricolazione (entro la fine del mese), poi ogni 2 anni.</li>
      <li><b>Bollo</b>: annuale; scade di norma l'ultimo giorno del mese successivo a quello di scadenza. Se hai l'immatricolazione nei dati veicolo, imposta il mese giusto.</li>
      <li><b>Assicurazione RC</b>: annuale; 15 giorni di tolleranza dopo la scadenza (nessun tacito rinnovo).</li>
      <li><b>Gomme invernali</b>: obbligo 15 novembre – 15 aprile dove previsto; conviene un promemoria ogni 6 mesi.</li>
      <li><b>Tagliando</b>: segui il libretto (tipicamente 12 mesi / 15.000–30.000 km): imposta entrambi, vince il primo.</li></ul></section>`;
  root.querySelector('#add').onclick = () => reminderForm(c);
  root.querySelectorAll('[data-new]').forEach((b) => (b.onclick = () => reminderForm(c, null, { category: b.dataset.new })));
  root.querySelectorAll('[data-done]').forEach((b) => (b.onclick = () => completeReminder(c, all.find((r) => r.id === b.dataset.done))));
  root.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => reminderForm(c, state.reminders.find((r) => r.id === b.dataset.edit))));
}
