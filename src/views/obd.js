// Diagnosi OBD2: sessioni importate dai log CSV (Car Scanner, OBD Fusion, Torque) e diario dei codici guasto.
import { $, esc, modal, toast, confirmBox, pickFile, formObj, fmtNum, fmtDate, fmtKm } from '../ui/dom.js';
import { chart } from '../ui/charts.js';
import { parseObdLog, obdSummary, downsample, dtcInfo } from '../core/obd.js';
import { vehicleOdo } from '../core/calc.js';
import { uid, todayIso, num } from '../core/model.js';
import { reminderForm, costForm } from './forms.js';
import { track, trackError } from '../platform/telemetry.js';

export function renderObd(root, c, qs) {
  const { state, vehicle: v } = c;
  if (!v) { root.innerHTML = '<div class="empty"><a class="btn primary" href="#/veicoli?nuovo=1">Aggiungi veicolo</a></div>'; return; }
  const sid = qs.get('s');
  if (sid) return renderSession(root, c, state.obd.find((x) => x.id === sid));
  const sessions = state.obd.filter((x) => x.vehicleId === v.id).sort((a, b) => b.date.localeCompare(a.date));
  const dtcs = state.dtcs.filter((x) => x.vehicleId === v.id).sort((a, b) => (a.resolved ? 1 : 0) - (b.resolved ? 1 : 0) || b.date.localeCompare(a.date));
  const open = dtcs.filter((d) => !d.resolved);

  root.innerHTML = `
  <section class="card"><header class="card-h"><h3>🧾 Codici guasto (DTC)</h3><button class="btn primary small" id="addDtc" data-cy="add-dtc">＋ Codice</button></header>
    ${open.length ? `<div class="banner warn">⚠️ ${open.length} codic${open.length > 1 ? 'i' : 'e'} aperti</div>` : ''}
    ${dtcs.length ? `<ul class="list">${dtcs.map((d) => { const i = dtcInfo(d.code); return `<li class="li ${d.resolved ? 'faded' : ''}"><span class="code">${esc(d.code)}</span>
      <div class="grow click" data-dtc="${d.id}"><b>${esc(i?.description || d.description || (i?.manufacturer ? 'Codice specifico del costruttore' : 'Codice'))}</b><small>${fmtDate(d.date)}${d.odo ? ' · ' + fmtKm(d.odo) : ''} · ${esc(i?.family || '')}${d.status ? ' · ' + esc(d.status) : ''}${d.notes ? ' · ' + esc(d.notes) : ''}</small></div>
      ${d.resolved ? `<span class="badge done">risolto</span>` : `<button class="btn small ghost" data-fix="${d.id}">✔ Risolto</button>`}</li>`; }).join('')}</ul>`
      : '<p class="muted">Nessun codice registrato. Quando leggi gli errori con Car Scanner (o la spia motore si accende), annotali qui: restano nello storico dell\'auto.</p>'}
    <form class="inline-form" id="lookup"><input name="code" placeholder="Cerca un codice, es. P0420" aria-label="Codice DTC" autocapitalize="characters"><button class="btn ghost">Cerca</button></form><p id="lookupRes" class="tiny"></p>
  </section>

  <section class="card"><header class="card-h"><h3>📈 Sessioni di guida registrate</h3><button class="btn primary small" id="impLog" data-cy="import-obd">📥 Importa log CSV</button></header>
    ${sessions.length ? `<ul class="list">${sessions.map((s) => `<li class="li click" data-s="${s.id}"><span class="ico">${s.summary.alerts.some((a) => a.level !== 'info') ? '⚠️' : '✅'}</span>
      <div class="grow"><b>${fmtDate(s.date)} · ${esc(s.name || 'Sessione')}</b><small>${fmtNum(s.summary.durationMin, 0)} min · ${fmtNum(s.summary.km, 1)} km${s.summary.per100 ? ` · ~${fmtNum(s.summary.per100, 1)} L/100` : ''}${s.summary.coolant ? ` · max ${s.summary.coolant.max} °C` : ''}${s.summary.voltage ? ` · ${s.summary.voltage.min}–${s.summary.voltage.max} V` : ''}</small></div><span>›</span></li>`).join('')}</ul>`
      : `<p class="muted">Registra un viaggio con <b>Car Scanner</b> (Registrazione → avvia/ferma → Condividi → CSV) o con l'app OBD che usi, poi importa qui il file.</p>`}
  </section>

  <section class="card info-box"><h3>🔌 Collegamento diretto all'adattatore</h3>
    <p class="tiny">Il tuo adattatore OBD2 Wi-Fi (ELM327) parla via rete locale (di solito 192.168.0.10:35000). <b>Su iPhone una web app non può aprire questa connessione</b> (limite di Safari): per questo su iPhone si usa l'import dei log. La lettura diretta (codici, monitor revisione, tensione batteria, VIN) è prevista nell'app Android in una versione successiva.</p>
    <p class="tiny muted">Pitstop legge soltanto: non scrive mai nelle centraline.</p></section>`;

  $('#addDtc', root).onclick = () => dtcForm(c);
  $('#impLog', root).onclick = () => importLog(c);
  root.querySelectorAll('[data-s]').forEach((el) => (el.onclick = () => { location.hash = '#/obd?s=' + el.dataset.s; }));
  root.querySelectorAll('[data-dtc]').forEach((el) => (el.onclick = () => dtcForm(c, state.dtcs.find((d) => d.id === el.dataset.dtc))));
  root.querySelectorAll('[data-fix]').forEach((el) => (el.onclick = () => c.update((s) => { const d = s.dtcs.find((x) => x.id === el.dataset.fix); d.resolved = true; d.resolvedAt = todayIso(); }, 'Codice segnato come risolto')));
  $('#lookup', root).addEventListener('submit', (e) => {
    e.preventDefault();
    const i = dtcInfo(new FormData(e.target).get('code'));
    $('#lookupRes', root).innerHTML = i ? `<b>${i.code}</b> · ${esc(i.family)} — ${esc(i.description || (i.manufacturer ? 'codice specifico del costruttore: cerca il significato per la tua marca' : 'codice generico non presente nel dizionario integrato'))}` : 'Formato non valido (es. P0420, U0100).';
  });
}

function dtcForm(c, d = null) {
  const e = d || { date: todayIso(), odo: vehicleOdo(c.state, c.vehicle.id) || '' };
  const m = modal({
    title: d ? `Codice ${d.code}` : 'Nuovo codice guasto',
    body: `<div class="row2"><label class="fld"><span>Codice</span><input name="code" value="${esc(e.code || '')}" placeholder="P0420" required autocapitalize="characters" data-cy="dtc-code"></label>
      <label class="fld"><span>Stato</span><select name="status">${['memorizzato', 'pendente', 'permanente', 'spia accesa'].map((x) => `<option ${x === e.status ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      <p class="tiny" id="dtcInfo"></p>
      <div class="row2"><label class="fld"><span>Data</span><input type="date" name="date" value="${e.date}"></label><label class="fld"><span>Km</span><input type="number" name="odo" value="${e.odo ?? ''}"></label></div>
      <label class="fld"><span>Descrizione (se diversa)</span><input name="description" value="${esc(e.description || '')}"></label>
      <label class="fld"><span>Note (sintomi, cosa ha detto l'officina…)</span><textarea name="notes" rows="2">${esc(e.notes || '')}</textarea></label>
      ${d ? `<div class="actions"><button type="button" class="btn ghost small" id="toRem">⏰ Promemoria controllo</button><button type="button" class="btn ghost small" id="toCost">💶 Registra riparazione</button></div>` : ''}`,
    danger: d ? { label: 'Elimina', onClick: async () => { if (!(await confirmBox('Eliminare il codice?'))) return false; c.update((s) => { s.dtcs = s.dtcs.filter((x) => x.id !== d.id); }); } } : null,
    onSubmit: (fd) => {
      const o = formObj(fd);
      const code = o.code.toUpperCase().replace(/\s/g, '');
      if (!dtcInfo(code)) { toast('Codice non valido (es. P0420)', 'error'); return false; }
      const rec = { ...(d || { id: 'dt-' + uid(), vehicleId: c.vehicle.id, resolved: false }), code, status: o.status, date: o.date, odo: num(o.odo) || null, description: o.description, notes: o.notes };
      c.update((s) => { if (d) s.dtcs = s.dtcs.map((x) => (x.id === d.id ? rec : x)); else s.dtcs.push(rec); }, 'Codice salvato');
      if (!d) track('dtc_add', { family: code[0] });
    },
  });
  const f = $('form', m.el);
  const info = () => { const i = dtcInfo(f.code.value); $('#dtcInfo', m.el).innerHTML = i ? `${esc(i.family)} · <b>${esc(i.description || (i.manufacturer ? 'specifico del costruttore' : 'non in dizionario'))}</b>` : ''; };
  f.code.addEventListener('input', info); info();
  $('#toRem', m.el)?.addEventListener('click', () => { m.close(); reminderForm(c, null, { category: 'riparazione', title: `Controllo codice ${d.code}` }); });
  $('#toCost', m.el)?.addEventListener('click', () => { m.close(); costForm(c, null, { category: 'riparazione', title: `Riparazione ${d.code}` }); });
}

async function importLog(c) {
  const file = await pickFile('.csv,text/csv,text/plain');
  if (!file) return;
  try {
    const samples = parseObdLog(await file.text());
    const summary = obdSummary(samples);
    const rec = { id: 'ob-' + uid(), vehicleId: c.vehicle.id, date: new Date(file.lastModified || Date.now()).toISOString().slice(0, 10), name: file.name.replace(/\.(csv|txt)$/i, ''), summary, samples: downsample(samples, 600) };
    c.update((s) => { s.obd.push(rec); }, `Sessione importata: ${summary.samples} campioni`);
    track('obd_import', { samples: summary.samples, channels: Object.keys(samples[0]).length });
    location.hash = '#/obd?s=' + rec.id;
  } catch (e) { trackError(e, 'obd_import'); toast(e.message, 'error', 6000); }
}

function renderSession(root, c, s) {
  if (!s) { location.hash = '#/obd'; return; }
  const sm = s.summary;
  const st = (label, x, u) => (x ? `<div class="card kpi"><span>${label}</span><b>${x.avg} ${u}</b><small>min ${x.min} · max ${x.max}</small></div>` : '');
  root.innerHTML = `<p><a href="#/obd" class="link">‹ Diagnosi</a></p>
    <h2>${esc(s.name)} <small class="muted">${fmtDate(s.date)}</small></h2>
    ${sm.alerts.map((a) => `<div class="banner ${a.level === 'danger' ? 'danger' : a.level === 'warn' ? 'warn' : 'info'}">${esc(a.text)}</div>`).join('')}
    <div class="kpi-grid">
      <div class="card kpi"><span>Durata</span><b>${fmtNum(sm.durationMin, 0)} min</b><small>${fmtNum(sm.idleMin, 0)} min al minimo</small></div>
      <div class="card kpi"><span>Distanza</span><b>${fmtNum(sm.km, 1)} km</b><small>da velocità</small></div>
      ${sm.per100 ? `<div class="card kpi"><span>Consumo stimato</span><b>${fmtNum(sm.per100, 1)} L/100</b><small>${fmtNum(sm.fuelL, 2)} L (stima da sensori)</small></div>` : ''}
      ${st('Velocità', sm.speed, 'km/h')}${st('Giri', sm.rpm, 'rpm')}${st('Temperatura liquido', sm.coolant, '°C')}${st('Tensione', sm.voltage, 'V')}${st('Carico motore', sm.load, '%')}${st('Aria aspirata', sm.iat, '°C')}
    </div>
    <div class="grid2">${['speed', 'rpm', 'coolant', 'voltage'].filter((ch) => sm[ch]).map((ch) => `<section class="card"><h3>${{ speed: 'Velocità km/h', rpm: 'Giri motore', coolant: 'Temperatura liquido °C', voltage: 'Tensione V' }[ch]}</h3><div class="chart-box"><canvas id="o-${ch}"></canvas></div></section>`).join('')}</div>
    <button class="btn danger" id="del">Elimina sessione</button>`;
  const labels = s.samples.map((x) => `${Math.floor(x.t / 60)}:${String(Math.round(x.t % 60)).padStart(2, '0')}`);
  const colors = { speed: '#3b82f6', rpm: '#f59e0b', coolant: '#ef4444', voltage: '#22c55e' };
  for (const ch of ['speed', 'rpm', 'coolant', 'voltage']) if (sm[ch]) chart($('#o-' + ch, root), { type: 'line', labels, datasets: [{ label: ch, data: s.samples.map((x) => x[ch] ?? null), borderColor: colors[ch], spanGaps: true, pointRadius: 0 }], legend: false });
  $('#del', root).onclick = async () => { if (await confirmBox('Eliminare la sessione?')) { c.update((st2) => { st2.obd = st2.obd.filter((x) => x.id !== s.id); }); location.hash = '#/obd'; } };
}
