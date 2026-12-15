// Elenchi di rifornimenti e spese, raggruppati per mese, con ricerca e filtri.
import { esc, fmtEur, fmtKm, fmtNum, fmtDate } from '../ui/dom.js';
import { consumptionByEntry } from '../core/calc.js';
import { FUELS, CATEGORIES } from '../core/model.js';
import { fuelForm, costForm } from './forms.js';

const monthLabel = (ym) => new Date(ym + '-15T12:00:00').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
const PAGE = 120;

function grouped(items, rowHtml) {
  const g = {};
  for (const x of items) (g[x.date.slice(0, 7)] ??= []).push(x);
  return Object.keys(g).sort().reverse().map((m) => `<div class="month"><h4>${monthLabel(m)}<span>${fmtEur(g[m].reduce((s, x) => s + (x.total ?? x.amount ?? 0), 0), 0)}</span></h4><ul class="list">${g[m].map(rowHtml).join('')}</ul></div>`).join('');
}

export function renderFuel(root, c, qs) {
  const { state, vehicle: v } = c;
  if (!v) { root.innerHTML = '<div class="empty"><p>Aggiungi prima un veicolo.</p><a class="btn primary" href="#/veicoli?nuovo=1">Aggiungi veicolo</a></div>'; return; }
  const cons = consumptionByEntry(state.fuel, [v]);
  let limit = PAGE;
  const draw = () => {
    const q = (root.querySelector('#q')?.value || '').toLowerCase();
    const list = state.fuel.filter((f) => f.vehicleId === v.id && (!q || `${f.station} ${f.notes} ${f.date} ${f.odo}`.toLowerCase().includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date) || b.odo - a.odo);
    root.querySelector('#items').innerHTML = list.length ? grouped(list.slice(0, limit), (f) => {
      const u = FUELS[f.fuelType]?.unit || 'L'; const s = cons[f.id];
      return `<li class="li click" data-id="${f.id}" tabindex="0"><span class="ico">${f.full ? '⛽' : f.level != null ? '◐' : '◔'}</span>
        <div class="grow"><b>${fmtDate(f.date)}${f.time ? ` <small>${esc(f.time)}</small>` : ''}</b><small>${fmtKm(f.odo)} · ${fmtNum(f.qty, 2)} ${u} × ${fmtNum(f.price, 3)} €${f.station ? ' · ' + esc(f.station) : ''}${f.missed ? ' · ⚠️ saltato prec.' : ''}${f.tank === 2 ? ' · serb. 2' : ''}</small></div>
        <div class="right"><b>${fmtEur(f.total)}</b><small>${s ? `${fmtNum(s.per100, 2)} ${u}/100 · ${fmtNum(s.km)} km` : f.full ? 'pieno' : f.level != null ? 'livello' : 'parziale'}</small></div></li>`;
    }) + (list.length > limit ? `<button class="btn ghost wide" id="more">Mostra altri (${list.length - limit})</button>` : '') : '<p class="empty muted">Nessun rifornimento.</p>';
    root.querySelector('#more')?.addEventListener('click', () => { limit += PAGE; draw(); });
    root.querySelector('#count').textContent = `${list.length} rifornimenti · ${fmtEur(list.reduce((s, f) => s + (f.total || 0), 0), 0)}`;
  };
  root.innerHTML = `<div class="toolbar"><input type="search" id="q" placeholder="Cerca distributore, note, data…" aria-label="Cerca"><button class="btn primary" id="add" data-cy="add-fuel">＋ Rifornimento</button></div>
    <p class="muted tiny" id="count"></p><div id="items"></div>`;
  root.querySelector('#q').addEventListener('input', draw);
  root.querySelector('#add').onclick = () => fuelForm(c);
  root.querySelector('#items').addEventListener('click', (e) => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) fuelForm(c, state.fuel.find((f) => f.id === id)); });
  root.querySelector('#items').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.closest('[data-id]')?.click(); });
  draw();
  if (qs.get('nuovo')) fuelForm(c);
}

export function renderCosts(root, c, qs) {
  const { state, vehicle: v } = c;
  if (!v) { root.innerHTML = '<div class="empty"><a class="btn primary" href="#/veicoli?nuovo=1">Aggiungi veicolo</a></div>'; return; }
  let limit = PAGE;
  const draw = () => {
    const q = (root.querySelector('#q').value || '').toLowerCase(); const cat = root.querySelector('#cat').value;
    const list = state.costs.filter((x) => x.vehicleId === v.id && (!cat || x.category === cat) && (!q || `${x.title} ${x.notes} ${x.vendor || ''}`.toLowerCase().includes(q))).sort((a, b) => b.date.localeCompare(a.date));
    root.querySelector('#items').innerHTML = list.length ? grouped(list.slice(0, limit), (x) => {
      const k = CATEGORIES[x.category] || CATEGORIES.altro;
      return `<li class="li click" data-id="${x.id}" tabindex="0"><span class="ico" style="--c:${k.color}">${k.icon}</span><div class="grow"><b>${esc(x.title || k.label)}</b><small>${fmtDate(x.date)} · ${k.label}${x.odo ? ' · ' + fmtKm(x.odo) : ''}${x.vendor ? ' · ' + esc(x.vendor) : ''}</small></div>
        <div class="right"><b class="${k.income ? 'pos' : ''}">${k.income ? '+' : ''}${fmtEur(x.amount)}</b></div></li>`;
    }) + (list.length > limit ? `<button class="btn ghost wide" id="more">Mostra altre</button>` : '') : '<p class="empty muted">Nessuna spesa registrata.</p>';
    root.querySelector('#more')?.addEventListener('click', () => { limit += PAGE; draw(); });
    const tot = list.reduce((s, x) => s + (CATEGORIES[x.category]?.income ? -x.amount : x.amount), 0);
    root.querySelector('#count').textContent = `${list.length} voci · ${fmtEur(tot, 0)}`;
  };
  root.innerHTML = `<div class="toolbar"><input type="search" id="q" placeholder="Cerca…" aria-label="Cerca"><select id="cat" aria-label="Categoria"><option value="">Tutte le categorie</option>${Object.entries(CATEGORIES).filter(([k]) => k !== 'carburante').map(([k, x]) => `<option value="${k}">${x.icon} ${x.label}</option>`).join('')}</select><button class="btn primary" id="add" data-cy="add-cost">＋ Spesa</button></div>
    <p class="muted tiny" id="count"></p><div id="items"></div>`;
  root.querySelector('#q').addEventListener('input', draw);
  root.querySelector('#cat').addEventListener('change', draw);
  root.querySelector('#add').onclick = () => costForm(c);
  root.querySelector('#items').addEventListener('click', (e) => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) costForm(c, state.costs.find((x) => x.id === id)); });
  draw();
  if (qs.get('nuovo')) costForm(c);
}
