// Moduli di inserimento e modifica: rifornimento, spesa, scadenza, veicolo. Usati da tutte le pagine.
import { $, esc, modal, toast, confirmBox, formObj, fmtKm, fmtNum } from '../ui/dom.js';
import { FUELS, CATEGORIES, VEHICLE_TYPES, SUGGESTED_RENEWALS, uid, todayIso, num, completeFuel, validateFuel, odoWarning, addMonths, nextRevisionDate, round } from '../core/model.js';
import { vehicleOdo } from '../core/calc.js';
import { track } from '../platform/telemetry.js';

const opt = (obj, sel, labelKey = 'label') => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(typeof v === 'string' ? v : (v.icon ? v.icon + ' ' : '') + v[labelKey])}</option>`).join('');
const nowTime = () => new Date().toTimeString().slice(0, 5);
const needVehicle = (c) => { if (!c.vehicle) { toast('Aggiungi prima un veicolo', 'error'); location.hash = '#/veicoli?nuovo=1'; return false; } return true; };

export function quickAdd(c) {
  if (!needVehicle(c)) return;
  const m = modal({
    title: 'Aggiungi',
    body: `<div class="quick">
      <button type="button" class="card q" data-q="fuel" data-cy="q-fuel"><span class="ico big">⛽</span>Rifornimento</button>
      <button type="button" class="card q" data-q="cost" data-cy="q-cost"><span class="ico big">💶</span>Spesa</button>
      <button type="button" class="card q" data-q="rem" data-cy="q-rem"><span class="ico big">⏰</span>Scadenza</button>
      <button type="button" class="card q" data-q="odo"><span class="ico big">📍</span>Solo km</button>
    </div>`,
  });
  m.el.addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]')?.dataset.q; if (!q) return;
    m.close();
    ({ fuel: fuelForm, cost: costForm, rem: reminderForm, odo: odoForm })[q](c);
  });
}

// ───────────────────────── Rifornimento ─────────────────────────

export function fuelForm(c, entry = null) {
  if (!needVehicle(c)) return;
  const v = entry ? c.state.vehicles.find((x) => x.id === entry.vehicleId) : c.vehicle;
  const e = entry || { date: todayIso(), time: nowTime(), full: true, tank: 1, fuelType: v.fuel, price: lastPrice(c.state, v.id, v.fuel) };
  const unit = FUELS[e.fuelType || v.fuel]?.unit || 'L';
  const odoNow = vehicleOdo(c.state, v.id);
  const m = modal({
    title: entry ? 'Modifica rifornimento' : `Rifornimento · ${v.name}`,
    body: `
      <div class="row2"><label class="fld"><span>Data</span><input type="date" name="date" value="${e.date}" required></label>
        <label class="fld"><span>Ora</span><input type="time" name="time" value="${e.time || ''}"></label></div>
      <label class="fld"><span>Chilometri (contachilometri)</span><input type="number" inputmode="numeric" name="odo" value="${e.odo ?? ''}" placeholder="${odoNow ? 'ultimo: ' + odoNow : ''}" required data-cy="f-odo"></label>
      <div class="row3">
        <label class="fld"><span>Quantità (${unit})</span><input type="number" inputmode="decimal" step="0.01" name="qty" value="${e.qty ?? ''}" data-cy="f-qty"></label>
        <label class="fld"><span>Prezzo €/${unit}</span><input type="number" inputmode="decimal" step="0.001" name="price" value="${e.price ?? ''}" data-cy="f-price"></label>
        <label class="fld"><span>Totale €</span><input type="number" inputmode="decimal" step="0.01" name="total" value="${e.total ?? ''}" data-cy="f-total"></label>
      </div>
      <p class="tiny muted">Bastano due valori su tre: il terzo si calcola da solo.</p>
      <div class="checks">
        <label class="check"><input type="checkbox" name="full" ${e.full ? 'checked' : ''} data-cy="f-full"> Pieno</label>
        <label class="check"><input type="checkbox" name="missed" ${e.missed ? 'checked' : ''}> Ho saltato un rifornimento prima di questo</label>
      </div>
      ${v.fuel2 ? `<label class="fld"><span>Serbatoio</span><select name="tank"><option value="1" ${e.tank !== 2 ? 'selected' : ''}>1 · ${FUELS[v.fuel].label}</option><option value="2" ${e.tank === 2 ? 'selected' : ''}>2 · ${FUELS[v.fuel2].label}</option></select></label>` : ''}
      <label class="fld"><span>Carburante</span><select name="fuelType">${opt(FUELS, e.fuelType || v.fuel)}</select></label>
      <label class="fld"><span>Distributore</span><input name="station" value="${esc(e.station || '')}" list="stations" autocomplete="off"><datalist id="stations">${stations(c.state).map((s) => `<option value="${esc(s)}">`).join('')}</datalist></label>
      <label class="fld"><span>Note</span><textarea name="notes" rows="2">${esc(e.notes || '')}</textarea></label>
      <p class="warn-line" id="odoWarn" hidden></p>`,
    danger: entry ? { label: 'Elimina', onClick: async () => { if (!(await confirmBox('Eliminare questo rifornimento?', 'Elimina'))) return false; c.update((s) => { s.fuel = s.fuel.filter((f) => f.id !== entry.id); }, 'Rifornimento eliminato'); } } : null,
    onSubmit: (fd) => {
      const o = formObj(fd);
      const rec = completeFuel({
        ...(entry || {}), id: entry?.id || 'fu-' + uid(), vehicleId: v.id, date: o.date, time: o.time, odo: num(o.odo), qty: num(o.qty), price: num(o.price), total: num(o.total),
        full: !!o.full, missed: !!o.missed, tank: Number(o.tank || 1), fuelType: o.fuelType, station: o.station, notes: o.notes,
      });
      if (rec.full) { rec.level = null; rec.fullLevel = (rec.tank === 2 ? v.tank2 : v.tank) || null; }
      const err = validateFuel(rec);
      if (err.length) { toast(err[0], 'error'); return false; }
      c.update((s) => { if (entry) s.fuel = s.fuel.map((f) => (f.id === rec.id ? rec : f)); else s.fuel.push(rec); }, entry ? 'Rifornimento aggiornato' : 'Rifornimento salvato');
      if (!entry) track('fuel_add', { full: rec.full });
    },
  });
  const f = $('form', m.el);
  const recompute = (changed) => {
    const q = num(f.qty.value); const p = num(f.price.value); const t = num(f.total.value);
    if (changed !== 'total' && q && p) f.total.value = round(q * p, 2);
    else if (changed === 'total' && t && p) f.qty.value = round(t / p, 2);
    else if (changed === 'total' && t && q) f.price.value = round(t / q, 3);
    const w = odoWarning(c.state.fuel, { id: entry?.id, vehicleId: v.id, date: f.date.value, odo: num(f.odo.value), tank: Number(f.tank?.value || 1) });
    $('#odoWarn').hidden = !w; $('#odoWarn').textContent = w ? '⚠️ ' + w : '';
  };
  for (const n of ['qty', 'price', 'total', 'odo', 'date']) f[n].addEventListener('input', () => recompute(n));
}

const lastPrice = (s, vid, fuel) => s.fuel.filter((f) => f.vehicleId === vid && f.fuelType === fuel && f.price).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.price ?? '';
const stations = (s) => [...new Set(s.fuel.map((f) => f.station).filter(Boolean))].slice(-60);

// ───────────────────────── Spesa ─────────────────────────

export function costForm(c, entry = null, preset = {}) {
  if (!needVehicle(c)) return;
  const v = entry ? c.state.vehicles.find((x) => x.id === entry.vehicleId) : c.vehicle;
  const e = entry || { date: todayIso(), category: 'tagliando', ...preset };
  modal({
    title: entry ? 'Modifica spesa' : `Spesa · ${v.name}`,
    body: `
      <label class="fld"><span>Categoria</span><select name="category" data-cy="c-cat">${opt(CATEGORIES, e.category)}</select></label>
      <label class="fld"><span>Descrizione</span><input name="title" value="${esc(e.title || '')}" placeholder="es. Tagliando 60.000 km, cambio olio" data-cy="c-title"></label>
      <div class="row2"><label class="fld"><span>Data</span><input type="date" name="date" value="${e.date}" required></label>
        <label class="fld"><span>Importo €</span><input type="number" inputmode="decimal" step="0.01" name="amount" value="${e.amount ?? ''}" required data-cy="c-amount"></label></div>
      <label class="fld"><span>Chilometri (facoltativo)</span><input type="number" inputmode="numeric" name="odo" value="${e.odo ?? ''}" placeholder="${vehicleOdo(c.state, v.id) || ''}"></label>
      <label class="fld"><span>Officina / fornitore</span><input name="vendor" value="${esc(e.vendor || '')}"></label>
      <label class="fld"><span>Note</span><textarea name="notes" rows="2">${esc(e.notes || '')}</textarea></label>
      ${entry ? '' : '<label class="check"><input type="checkbox" name="renew" checked> Crea la prossima scadenza se applicabile (assicurazione, bollo, revisione, tagliando)</label>'}`,
    danger: entry ? { label: 'Elimina', onClick: async () => { if (!(await confirmBox('Eliminare questa spesa?', 'Elimina'))) return false; c.update((s) => { s.costs = s.costs.filter((x) => x.id !== entry.id); }, 'Spesa eliminata'); } } : null,
    onSubmit: (fd) => {
      const o = formObj(fd);
      if (!(num(o.amount) >= 0) || o.amount === '') { toast('Importo mancante', 'error'); return false; }
      const rec = { ...(entry || {}), id: entry?.id || 'co-' + uid(), vehicleId: v.id, category: o.category, title: o.title || CATEGORIES[o.category].label, date: o.date, amount: num(o.amount), odo: num(o.odo) || null, vendor: o.vendor, notes: o.notes };
      const ren = SUGGESTED_RENEWALS[rec.category];
      c.update((s) => {
        if (entry) s.costs = s.costs.map((x) => (x.id === rec.id ? rec : x)); else s.costs.push(rec);
        if (!entry && o.renew && ren) {
          // Chiude la scadenza aperta della stessa categoria e crea la prossima
          for (const r of s.reminders) if (r.vehicleId === v.id && r.category === rec.category && !r.done) { r.done = true; r.doneAt = rec.date; }
          s.reminders.push({ id: 're-' + uid(), vehicleId: v.id, category: rec.category, title: ren.title, dueDate: addMonths(rec.date, ren.months), dueOdo: ren.km && rec.odo ? rec.odo + ren.km : null, repeatMonths: ren.months, repeatKm: ren.km || null, done: false });
        }
      }, entry ? 'Spesa aggiornata' : (o.renew && ren ? `Spesa salvata · prossima scadenza creata` : 'Spesa salvata'));
      if (!entry) track('cost_add', { category: rec.category });
    },
  });
}

// ───────────────────────── Scadenza ─────────────────────────

export function reminderForm(c, entry = null, preset = {}) {
  if (!needVehicle(c)) return;
  const v = entry ? c.state.vehicles.find((x) => x.id === entry.vehicleId) : c.vehicle;
  const e = entry || { category: 'assicurazione', ...preset };
  const presets = { assicurazione: 'Rinnovo assicurazione', bollo: 'Pagamento bollo', revisione: 'Revisione', tagliando: 'Tagliando', pneumatici: 'Cambio gomme stagionale', manutenzione: 'Manutenzione', altro: '' };
  const m = modal({
    title: entry ? 'Modifica scadenza' : `Nuova scadenza · ${v.name}`,
    body: `
      <label class="fld"><span>Tipo</span><select name="category">${opt(CATEGORIES, e.category)}</select></label>
      <label class="fld"><span>Titolo</span><input name="title" value="${esc(e.title || presets[e.category] || '')}" required data-cy="r-title"></label>
      <div class="row2"><label class="fld"><span>Scade il</span><input type="date" name="dueDate" value="${e.dueDate || ''}" data-cy="r-date"></label>
        <label class="fld"><span>oppure a km</span><input type="number" inputmode="numeric" name="dueOdo" value="${e.dueOdo ?? ''}" placeholder="attuali ${fmtNum(vehicleOdo(c.state, v.id))}"></label></div>
      <div class="row2"><label class="fld"><span>Ripeti ogni (mesi)</span><input type="number" name="repeatMonths" value="${e.repeatMonths ?? ''}" min="0"></label>
        <label class="fld"><span>Ripeti ogni (km)</span><input type="number" name="repeatKm" value="${e.repeatKm ?? ''}" min="0"></label></div>
      <label class="fld"><span>Importo previsto € (facoltativo)</span><input type="number" step="0.01" name="amount" value="${e.amount ?? ''}"></label>
      <label class="fld"><span>Note</span><textarea name="notes" rows="2">${esc(e.notes || '')}</textarea></label>
      ${v.regDate ? `<p class="tiny muted">Immatricolazione ${v.regDate}: prossima revisione calcolata <b>${nextRevisionDate(v.regDate, v.lastRevision)}</b>.</p>` : ''}`,
    danger: entry ? { label: 'Elimina', onClick: async () => { if (!(await confirmBox('Eliminare questa scadenza?', 'Elimina'))) return false; c.update((s) => { s.reminders = s.reminders.filter((x) => x.id !== entry.id); }, 'Scadenza eliminata'); } } : null,
    onSubmit: (fd) => {
      const o = formObj(fd);
      if (!o.dueDate && !o.dueOdo) { toast('Indica una data o dei km', 'error'); return false; }
      const rec = { ...(entry || {}), id: entry?.id || 're-' + uid(), vehicleId: v.id, category: o.category, title: o.title, dueDate: o.dueDate || null, dueOdo: num(o.dueOdo) || null, repeatMonths: num(o.repeatMonths) || null, repeatKm: num(o.repeatKm) || null, amount: num(o.amount) || null, notes: o.notes, done: entry?.done || false };
      c.update((s) => { if (entry) s.reminders = s.reminders.map((x) => (x.id === rec.id ? rec : x)); else s.reminders.push(rec); }, 'Scadenza salvata');
      if (!entry) track('reminder_add', { category: rec.category });
    },
  });
  const f = $('form', m.el);
  f.category.addEventListener('change', () => {
    if (!f.title.value || Object.values(presets).includes(f.title.value)) f.title.value = presets[f.category.value] || '';
    const r = SUGGESTED_RENEWALS[f.category.value];
    if (r && !f.repeatMonths.value) f.repeatMonths.value = r.months;
    if (f.category.value === 'revisione' && v.regDate && !f.dueDate.value) f.dueDate.value = nextRevisionDate(v.regDate, v.lastRevision);
  });
}

/** Segna come fatta: opzionalmente registra la spesa e crea la ricorrenza successiva. */
export function completeReminder(c, r) {
  const odo = vehicleOdo(c.state, r.vehicleId);
  modal({
    title: `Fatto: ${r.title}`,
    body: `<div class="row2"><label class="fld"><span>Data</span><input type="date" name="date" value="${todayIso()}"></label>
      <label class="fld"><span>Km</span><input type="number" name="odo" value="${odo || ''}"></label></div>
      <label class="fld"><span>Spesa € (facoltativa, la registra nelle spese)</span><input type="number" step="0.01" name="amount" value="${r.amount ?? ''}" data-cy="done-amount"></label>
      ${r.repeatMonths || r.repeatKm ? `<label class="check"><input type="checkbox" name="next" checked> Crea la prossima (${[r.repeatMonths && r.repeatMonths + ' mesi', r.repeatKm && fmtKm(r.repeatKm)].filter(Boolean).join(' / ')})</label>` : ''}`,
    submitLabel: 'Segna come fatta',
    onSubmit: (fd) => {
      const o = formObj(fd);
      c.update((s) => {
        const x = s.reminders.find((y) => y.id === r.id); x.done = true; x.doneAt = o.date;
        if (num(o.amount)) s.costs.push({ id: 'co-' + uid(), vehicleId: r.vehicleId, category: r.category, title: r.title, date: o.date, amount: num(o.amount), odo: num(o.odo) || null, notes: '' });
        if (o.next) {
          const base = r.dueDate && r.dueDate > o.date && r.category !== 'tagliando' ? r.dueDate : o.date;
          s.reminders.push({ ...r, id: 're-' + uid(), done: false, doneAt: null, dueDate: r.repeatMonths ? addMonths(base, r.repeatMonths) : null, dueOdo: r.repeatKm ? (num(o.odo) || odo) + r.repeatKm : null });
        }
      }, 'Fatto ✔');
      track('reminder_done', { category: r.category });
    },
  });
}

// ───────────────────────── Solo km ─────────────────────────

function odoForm(c) {
  modal({
    title: 'Aggiorna chilometri',
    body: `<p class="muted">Utile per le scadenze a km quando non fai rifornimento.</p>
      <div class="row2"><label class="fld"><span>Data</span><input type="date" name="date" value="${todayIso()}"></label>
      <label class="fld"><span>Km attuali</span><input type="number" name="odo" required placeholder="${vehicleOdo(c.state, c.vehicle.id)}"></label></div>`,
    onSubmit: (fd) => {
      const o = formObj(fd);
      if (!(num(o.odo) > 0)) { toast('Km non validi', 'error'); return false; }
      c.update((s) => { s.vehicles.find((x) => x.id === c.vehicle.id).odoLog = [...(c.vehicle.odoLog || []), { date: o.date, odo: num(o.odo) }]; }, 'Km aggiornati');
    },
  });
}

// ───────────────────────── Veicolo ─────────────────────────

export function vehicleForm(c, entry = null) {
  const e = entry || { type: 'auto', fuel: 'benzina' };
  const m = modal({
    title: entry ? `Modifica ${entry.name}` : 'Nuovo veicolo', wide: true,
    body: `
      <div class="row2"><label class="fld"><span>Nome</span><input name="name" value="${esc(e.name || '')}" placeholder="es. Polo" required data-cy="v-name"></label>
        <label class="fld"><span>Tipo</span><select name="type">${opt(VEHICLE_TYPES, e.type)}</select></label></div>
      <div class="row3"><label class="fld"><span>Marca</span><input name="make" value="${esc(e.make || '')}"></label>
        <label class="fld"><span>Modello</span><input name="model" value="${esc(e.model || '')}"></label>
        <label class="fld"><span>Anno</span><input type="number" name="year" value="${e.year ?? ''}"></label></div>
      <div class="row2"><label class="fld"><span>Targa</span><input name="plate" value="${esc(e.plate || '')}" autocapitalize="characters"></label>
        <label class="fld"><span>Telaio (VIN)</span><input name="vin" value="${esc(e.vin || '')}" autocapitalize="characters"></label></div>
      <div class="row2"><label class="fld"><span>Carburante</span><select name="fuel" data-cy="v-fuel">${opt(FUELS, e.fuel)}</select></label>
        <label class="fld"><span>Serbatoio (${FUELS[e.fuel]?.unit || 'L'})</span><input type="number" step="0.1" name="tank" value="${e.tank ?? ''}"></label></div>
      <div class="row2"><label class="fld"><span>Secondo carburante (bifuel)</span><select name="fuel2"><option value="">— nessuno —</option>${opt(FUELS, e.fuel2)}</select></label>
        <label class="fld"><span>Serbatoio 2</span><input type="number" step="0.1" name="tank2" value="${e.tank2 ?? ''}"></label></div>
      <div class="row2"><label class="fld"><span>Data immatricolazione</span><input type="date" name="regDate" value="${e.regDate || ''}"></label>
        <label class="fld"><span>Ultima revisione</span><input type="date" name="lastRevision" value="${e.lastRevision || ''}"></label></div>
      <div class="row2"><label class="fld"><span>Km all'acquisto / inizio</span><input type="number" name="odoStart" value="${e.odoStart ?? ''}" data-cy="v-odo"></label>
        <label class="fld"><span>Data acquisto</span><input type="date" name="purchaseDate" value="${e.purchaseDate || ''}"></label></div>
      <div class="row2"><label class="fld"><span>Prezzo di acquisto €</span><input type="number" name="purchasePrice" value="${e.purchasePrice ?? ''}"></label>
        <label class="fld"><span>Compagnia assicurativa</span><input name="insurer" value="${esc(e.insurer || '')}"></label></div>
      <div class="row3"><label class="fld"><span>N. polizza</span><input name="policy" value="${esc(e.policy || '')}"></label>
        <label class="fld"><span>Misura pneumatici</span><input name="tyres" value="${esc(e.tyres || '')}" placeholder="185/60 R15"></label>
        <label class="fld"><span>Olio motore</span><input name="oil" value="${esc(e.oil || '')}" placeholder="5W-30 VW 504"></label></div>
      <div class="row2"><label class="fld"><span>Potenza kW</span><input type="number" name="kw" value="${e.kw ?? ''}"></label>
        <label class="fld"><span>Classe ambientale</span><select name="euro">${['', 'Euro 3', 'Euro 4', 'Euro 5', 'Euro 6', 'Euro 6d', 'Elettrico'].map((x) => `<option ${x === e.euro ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      <label class="fld"><span>Note</span><textarea name="notes" rows="2">${esc(e.notes || '')}</textarea></label>
      ${entry ? `<label class="check"><input type="checkbox" name="archived" ${e.archived ? 'checked' : ''}> Archiviato (venduto / non più in uso)</label>` : `<label class="check"><input type="checkbox" name="autoRem" checked> Crea le scadenze base (revisione da immatricolazione, bollo, assicurazione: completale poi con le date giuste)</label>`}`,
    danger: entry ? { label: 'Elimina veicolo', onClick: async () => {
      if (!(await confirmBox(`Eliminare ${entry.name} e TUTTI i suoi dati (rifornimenti, spese, scadenze, viaggi)?`, 'Elimina tutto'))) return false;
      c.update((s) => { for (const k of ['fuel', 'costs', 'reminders', 'trips', 'obd', 'dtcs']) s[k] = s[k].filter((x) => x.vehicleId !== entry.id); s.vehicles = s.vehicles.filter((x) => x.id !== entry.id); if (s.settings.currentVehicle === entry.id) s.settings.currentVehicle = s.vehicles[0]?.id || null; }, 'Veicolo eliminato');
    } } : null,
    onSubmit: (fd) => {
      const o = formObj(fd);
      const rec = { ...(entry || {}), id: entry?.id || uid(), name: o.name, type: o.type, make: o.make, model: o.model, year: num(o.year), plate: o.plate.toUpperCase(), vin: o.vin.toUpperCase(),
        fuel: o.fuel, tank: num(o.tank), fuel2: o.fuel2 || null, tank2: num(o.tank2), regDate: o.regDate || null, lastRevision: o.lastRevision || null, odoStart: num(o.odoStart), purchaseDate: o.purchaseDate || null,
        purchasePrice: num(o.purchasePrice), insurer: o.insurer, policy: o.policy, tyres: o.tyres, oil: o.oil, kw: num(o.kw), euro: o.euro, notes: o.notes, archived: !!o.archived };
      c.update((s) => {
        if (entry) s.vehicles = s.vehicles.map((x) => (x.id === rec.id ? rec : x));
        else {
          s.vehicles.push(rec); s.settings.currentVehicle = rec.id;
          if (o.autoRem) {
            const rev = nextRevisionDate(rec.regDate, rec.lastRevision);
            if (rev) s.reminders.push({ id: 're-' + uid(), vehicleId: rec.id, category: 'revisione', title: 'Revisione', dueDate: rev, repeatMonths: 24, done: false });
            s.reminders.push({ id: 're-' + uid(), vehicleId: rec.id, category: 'bollo', title: 'Pagamento bollo', dueDate: null, dueOdo: null, repeatMonths: 12, done: false, needsDate: true });
            s.reminders.push({ id: 're-' + uid(), vehicleId: rec.id, category: 'assicurazione', title: 'Rinnovo assicurazione', dueDate: null, repeatMonths: 12, done: false, needsDate: true });
          }
        }
      }, entry ? 'Veicolo aggiornato' : 'Veicolo aggiunto');
      if (!entry) { track('vehicle_add', { fuel: rec.fuel, type: rec.type }); location.hash = '#/'; }
    },
  });
  const f = $('form', m.el);
  f.fuel.addEventListener('change', () => { f.tank.previousElementSibling.textContent = `Serbatoio (${FUELS[f.fuel.value].unit})`; });
}
