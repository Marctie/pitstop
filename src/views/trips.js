// Viaggi: import del PDF We Connect Go (Volkswagen), viaggi manuali, analisi e rimborso chilometrico.
import { $, esc, modal, toast, confirmBox, pickFile, formObj, fmtKm, fmtNum, fmtDate, fmtMonth, fmtEur } from '../ui/dom.js';
import { chart } from '../ui/charts.js';
import { parseWeConnectText, parseWeConnectHeader, toStateTrips, mergeTrips, tripStats, TRIP_TYPES } from '../core/trips.js';
import { periodRange } from '../core/calc.js';
import { uid, todayIso, num } from '../core/model.js';
import { pdfLines } from '../platform/files.js';
import { track, trackError } from '../platform/telemetry.js';

const PERIODS = { '12m': '12 mesi', year: "Quest'anno", prevyear: 'Anno scorso', all: 'Sempre' };
const WD = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

export function renderTrips(root, c, qs) {
  const { state, vehicle: v } = c;
  if (!v) { root.innerHTML = '<div class="empty"><a class="btn primary" href="#/veicoli?nuovo=1">Aggiungi veicolo</a></div>'; return; }
  const period = qs.get('p') || 'all';
  const [from, to] = periodRange(period);
  const st = tripStats(state, v.id, from, to);
  const rate = state.settings.kmRate ?? 0.3;
  const list = state.trips.filter((t) => t.vehicleId === v.id && t.date >= from && t.date <= to).sort((a, b) => b.date.localeCompare(a.date) || (b.start || '').localeCompare(a.start || ''));
  let limit = 100;

  root.innerHTML = `
  <div class="toolbar"><div class="chips grow">${Object.entries(PERIODS).map(([k, l]) => `<a class="chip ${k === period ? 'on' : ''}" href="#/viaggi?p=${k}">${l}</a>`).join('')}</div>
    <button class="btn ghost" id="imp" data-cy="import-pdf">📄 Importa PDF We Connect</button><button class="btn primary" id="add">＋ Viaggio</button></div>
  ${!st.count ? `<div class="empty card"><p>Nessun viaggio. Puoi importare il PDF esportato da <b>Volkswagen We Connect Go</b> (Viaggi → Esporta) oppure aggiungerli a mano.</p><p class="tiny muted">Il PDF viene letto solo sul tuo dispositivo: nulla viene inviato.</p></div>` : `
  <div class="kpi-grid">
    ${k('Viaggi', fmtNum(st.count), `${st.activeDays} giorni di guida`)}
    ${k('Km', fmtKm(st.km), `${fmtNum(st.kmPerActiveDay, 1)} km per giorno di guida`)}
    ${k('Tempo al volante', `${fmtNum(st.hours, 0)} h`, `velocità media ${fmtNum(st.avgSpeed, 0)} km/h`)}
    ${k('Viaggio medio', fmtKm(st.avgKm), `${st.shortShare}% sotto i 3 km`)}
    ${Object.entries(st.byType).map(([t, km]) => k(TRIP_TYPES[t] || t, fmtKm(km), `${fmtNum((km / st.km) * 100, 0)}% dei km`)).join('')}
    ${st.byType.lavoro ? k('Rimborso lavoro', fmtEur(st.byType.lavoro * rate, 0), `a ${fmtNum(rate, 2)} €/km (modificabile)`) : ''}
  </div>
  ${st.shortShare > 40 ? `<div class="banner info">🌡️ Il ${st.shortShare}% dei viaggi è sotto i 3 km: a motore freddo i consumi e l'usura salgono. ${v.fuel === 'diesel' ? 'Su un diesel con FAP fai ogni tanto un tragitto extraurbano per la rigenerazione.' : ''}</div>` : ''}
  <div class="grid2">
    <section class="card"><header class="card-h"><h3>🛣️ Km per mese</h3></header><div class="chart-box"><canvas id="cMonth"></canvas></div></section>
    <section class="card"><header class="card-h"><h3>🧭 Per tipo</h3></header><div class="chart-box"><canvas id="cType"></canvas></div></section>
    <section class="card"><header class="card-h"><h3>🕘 Partenze per ora</h3></header><div class="chart-box"><canvas id="cHour"></canvas></div></section>
    <section class="card"><header class="card-h"><h3>📅 Km per giorno della settimana</h3></header><div class="chart-box"><canvas id="cWd"></canvas></div></section>
  </div>
  <section class="card"><header class="card-h"><h3>🏆 Viaggi più lunghi</h3></header><ul class="list">${st.longest.map(row).join('')}</ul></section>
  <section class="card"><header class="card-h"><h3>Tutti i viaggi</h3><input type="search" id="tq" placeholder="Cerca luogo…" aria-label="Cerca viaggio"></header><ul class="list" id="tlist"></ul></section>`}
  <p class="tiny muted"><button class="btn link" id="rate">Tariffa rimborso: ${fmtNum(rate, 2)} €/km</button>${state.trips.some((t) => t.vehicleId === v.id) ? ' · <button class="btn link danger-text" id="wipe">Elimina tutti i viaggi di questo veicolo</button>' : ''}</p>`;

  $('#imp', root).onclick = () => importPdf(c);
  $('#add', root).onclick = () => tripForm(c);
  $('#rate', root).onclick = () => modal({ title: 'Rimborso chilometrico', body: `<p class="muted">Per i viaggi di lavoro (es. tariffe ACI del tuo veicolo).</p><label class="fld"><span>€ al km</span><input type="number" step="0.0001" name="r" value="${rate}"></label>`, onSubmit: (fd) => c.update((s) => { s.settings.kmRate = num(fd.get('r')) || 0; }, 'Tariffa salvata') });
  $('#wipe', root)?.addEventListener('click', async () => { if (await confirmBox('Eliminare tutti i viaggi di questo veicolo?', 'Elimina')) c.update((s) => { s.trips = s.trips.filter((t) => t.vehicleId !== v.id); }, 'Viaggi eliminati'); });
  if (!st.count) return;

  const draw = () => {
    const q = ($('#tq', root).value || '').toLowerCase();
    const l = list.filter((t) => !q || `${t.from} ${t.to} ${t.label} ${t.note}`.toLowerCase().includes(q));
    $('#tlist', root).innerHTML = l.slice(0, limit).map(row).join('') + (l.length > limit ? `<li><button class="btn ghost wide" id="tmore">Mostra altri (${l.length - limit})</button></li>` : '');
    $('#tmore', root)?.addEventListener('click', () => { limit += 200; draw(); });
  };
  $('#tq', root).addEventListener('input', draw);
  $('#tlist', root).addEventListener('click', (e) => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) tripForm(c, state.trips.find((t) => t.id === id)); });
  draw();

  chart($('#cMonth', root), { type: 'bar', labels: st.months.map((m) => fmtMonth(m.month)), datasets: [{ label: 'km', data: st.months.map((m) => m.km), backgroundColor: '#3b82f6' }], tooltipFmt: (x) => fmtKm(x) });
  const types = Object.entries(st.byType);
  chart($('#cType', root), { type: 'doughnut', labels: types.map(([t]) => TRIP_TYPES[t] || t), datasets: [{ data: types.map(([, x]) => x), backgroundColor: ['#22c55e', '#f59e0b', '#8b5cf6'] }], tooltipFmt: (x) => fmtKm(x) });
  chart($('#cHour', root), { type: 'bar', labels: st.byHour.map((_, h) => h + ':00'), datasets: [{ label: 'viaggi', data: st.byHour, backgroundColor: '#06b6d4' }] });
  chart($('#cWd', root), { type: 'bar', labels: WD, datasets: [{ label: 'km', data: st.byWeekday, backgroundColor: '#a855f7' }], tooltipFmt: (x) => fmtKm(x) });
}

const k = (t, v, s) => `<div class="card kpi"><span>${t}</span><b>${v}</b><small>${s || '&nbsp;'}</small></div>`;
const short = (s) => esc((s || '').replace(/,?\s*\d{5}\s.*$/, '').replace(/, Italia$/, '') || '—');
const row = (t) => `<li class="li click" data-id="${t.id}"><span class="ico">${t.type === 'privato' ? '🚗' : t.type === 'lavoro' ? '💼' : '🏢'}</span>
  <div class="grow"><b>${short(t.from)} → ${short(t.to)}</b><small>${t.source === 'rifornimenti' ? `Tra due pieni: ${fmtDate(t.dateFrom)} → ${fmtDate(t.date)}` : `${fmtDate(t.date)} ${esc(t.start || '')}–${esc(t.end || '')}`} · ${TRIP_TYPES[t.type] || ''}${t.note ? ' · ' + esc(t.note) : ''}</small></div>
  <div class="right"><b>${fmtNum(t.km, 1)} km</b>${t.odoEnd ? `<small>${fmtNum(t.odoEnd)}</small>` : ''}</div></li>`;

async function importPdf(c) {
  const file = await pickFile('application/pdf,.pdf');
  if (!file) return;
  const m = modal({ title: 'Lettura del PDF', body: '<p>Sto leggendo il file sul dispositivo…</p><progress id="pp" max="1" value="0" style="width:100%"></progress><p class="tiny muted" id="pt"></p>' });
  try {
    const lines = await pdfLines(file, (p, n) => { const pp = $('#pp', m.el); if (pp) { pp.max = n; pp.value = p; $('#pt', m.el).textContent = `Pagina ${p} di ${n}`; } });
    const trips = parseWeConnectText(lines.join('\n'));
    const head = parseWeConnectHeader(lines);
    m.close();
    if (!trips.length) { toast('Nel PDF non ho trovato viaggi nel formato We Connect Go', 'error'); track('trips_import_empty'); return; }
    const plate = head?.plate?.replace(/\s/g, '').toUpperCase();
    const target = c.state.vehicles.find((x) => plate && x.plate?.replace(/\s/g, '').toUpperCase() === plate) || c.vehicle;
    const km = trips.reduce((s, t) => s + t.km, 0);
    modal({
      title: 'Importa viaggi',
      body: `<p>Trovati <b>${fmtNum(trips.length)}</b> viaggi, ${fmtKm(Math.round(km))}, dal ${fmtDate(trips.at(-1).date < trips[0].date ? trips.at(-1).date : trips[0].date)} al ${fmtDate(trips.at(-1).date > trips[0].date ? trips.at(-1).date : trips[0].date)}.</p>
        ${head ? `<p class="tiny muted">Veicolo nel PDF: ${esc(head.model)}</p>` : ''}
        <label class="fld"><span>Associa al veicolo</span><select name="vid">${c.state.vehicles.map((x) => `<option value="${x.id}" ${x.id === target.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <p class="tiny muted">I viaggi già presenti non vengono duplicati. I km del contachilometri presenti nel PDF aggiornano anche le stime delle scadenze.</p>`,
      submitLabel: 'Importa',
      onSubmit: (fd) => {
        let res;
        c.update((s) => { res = mergeTrips(s, toStateTrips(trips, fd.get('vid'))); });
        toast(`Importati ${res.added} viaggi${res.skipped ? `, ${res.skipped} già presenti` : ''}`, 'ok', 5000);
        track('trips_import', { added: res.added, skipped: res.skipped });
      },
    });
  } catch (e) {
    m.close(); trackError(e, 'trips_pdf'); toast('Impossibile leggere il PDF: ' + e.message, 'error');
  }
}

function tripForm(c, t = null) {
  const e = t || { date: todayIso(), type: 'privato' };
  modal({
    title: t ? 'Viaggio' : 'Nuovo viaggio',
    body: `<div class="row3"><label class="fld"><span>Data</span><input type="date" name="date" value="${e.date}" required></label>
      <label class="fld"><span>Partenza</span><input type="time" name="start" value="${e.start || ''}"></label><label class="fld"><span>Arrivo</span><input type="time" name="end" value="${e.end || ''}"></label></div>
      <label class="fld"><span>Da</span><input name="from" value="${esc(e.from || '')}"></label><label class="fld"><span>A</span><input name="to" value="${esc(e.to || '')}"></label>
      <div class="row3"><label class="fld"><span>Km percorsi</span><input type="number" step="0.1" name="km" value="${e.km ?? ''}" required></label>
      <label class="fld"><span>Km finali</span><input type="number" name="odoEnd" value="${e.odoEnd ?? ''}"></label>
      <label class="fld"><span>Tipo</span><select name="type">${Object.entries(TRIP_TYPES).map(([k2, l]) => `<option value="${k2}" ${k2 === e.type ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <label class="fld"><span>Note</span><input name="note" value="${esc(e.note || '')}"></label>`,
    danger: t ? { label: 'Elimina', onClick: () => c.update((s) => { s.trips = s.trips.filter((x) => x.id !== t.id); }, 'Viaggio eliminato') } : null,
    onSubmit: (fd) => {
      const o = formObj(fd);
      const rec = { ...(t || { id: 'tr-' + uid(), vehicleId: c.vehicle.id, source: 'manuale' }), date: o.date, start: o.start, end: o.end, from: o.from, to: o.to, km: num(o.km) || 0, odoEnd: num(o.odoEnd) || null, type: o.type, note: o.note };
      c.update((s) => { if (t) s.trips = s.trips.map((x) => (x.id === t.id ? rec : x)); else s.trips.push(rec); }, 'Viaggio salvato');
    },
  });
}
