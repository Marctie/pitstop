// Impostazioni: backup e ripristino, import (Fuelio, CSV, backup), sicurezza, notifiche, aspetto, privacy.
import { $, esc, modal, toast, confirmBox, pickFile, fmtDateTime, fmtNum } from '../ui/dom.js';
import { exportJson, readBackup, importFuelio, importFuelioArchive, importGenericCsv, mergeImport, fuelCsv, costsCsv } from '../core/io.js';
import { encryptBackup, decryptBackup } from '../core/crypto.js';
import { storageEstimate, requestPersistence } from '../core/db.js';
import { normalizeState } from '../core/model.js';
import * as store from '../core/store.js';
import { saveFile, unzipCsv, isZip } from '../platform/files.js';
import { notifyPermission, requestNotify, testNotification, syncNotifications } from '../platform/notify.js';
import { telemetryConfigured, setTelemetry, track, trackError } from '../platform/telemetry.js';
import { showRecovery } from '../ui/recovery.js';
import { isIos, isStandalone, isNative } from '../platform/env.js';

const VERSION = import.meta.env.VITE_APP_VERSION || 'dev';

export function applyTheme(t) {
  localStorage.setItem('pitstop.theme', t);
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1220' : '#0f766e');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme(localStorage.getItem('pitstop.theme') || 'auto'));

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

export async function renderSettings(root, c, qs) {
  const { state } = c; const s = state.settings;
  const est = await storageEstimate();
  const persisted = await navigator.storage?.persisted?.();
  const perm = await notifyPermission();
  const snaps = await store.listSnapshots();
  const counts = `${state.vehicles.length} veicoli · ${state.fuel.length} rifornimenti · ${state.costs.length} spese · ${state.reminders.length} scadenze · ${state.trips.length} viaggi`;

  root.innerHTML = `
  <section class="card" id="backup"><h3>💾 Backup</h3>
    <p class="muted tiny">${counts}<br>Ultimo backup: <b>${s.lastBackupAt ? fmtDateTime(new Date(s.lastBackupAt).getTime()) : 'mai'}</b></p>
    <div class="actions"><button class="btn primary" id="bkEnc" data-cy="backup">🔐 Backup cifrato</button><button class="btn ghost" id="bkJson">📄 Backup leggibile (JSON)</button></div>
    <p class="tiny muted">${isIos() ? 'Su iPhone scegli <b>“Salva su File”</b> (iCloud Drive) dal menu di condivisione.' : 'Conserva il file su cloud o PC: se cambi telefono lo ripristini da qui.'} Il backup cifrato si apre solo con la password che scegli ora.</p>
    <label class="fld inline"><span>Promemoria backup ogni</span><select id="bkEvery">${[0, 3, 7, 14, 30].map((d) => `<option value="${d}" ${d === s.backupEveryDays ? 'selected' : ''}>${d ? d + ' giorni' : 'mai'}</option>`).join('')}</select></label>
  </section>

  <section class="card" id="import"><h3>📥 Importa dati</h3>
    <div class="actions">
      <button class="btn ghost" id="impFuelio" data-cy="import-fuelio">⛽ Da Fuelio (.fuelio / .csv)</button>
      <button class="btn ghost" id="impBackup">♻️ Ripristina backup Pitstop</button>
      <button class="btn ghost" id="impCsv">📊 CSV generico / Excel</button>
      <a class="btn ghost" href="#/viaggi">🗺️ Viaggi da PDF We Connect</a>
    </div>
    <p class="tiny muted">Fuelio: Impostazioni → Backup → esporta il file <b>.fuelio</b> (o i CSV) e aprilo qui; vengono importati tutti i veicoli, i rifornimenti (anche in modalità livello serbatoio), le spese, i promemoria e i viaggi. Le foto non vengono importate. I doppioni vengono ignorati.</p>
    <p class="tiny muted">CSV generico: colonne riconosciute <i>Data, Km, Litri, Prezzo, Totale, Pieno, Distributore, Note, Categoria, Descrizione</i> (separatore ; o ,).</p>
  </section>

  <section class="card"><h3>🕒 Istantanee automatiche</h3>
    <p class="tiny muted">Pitstop salva da solo una copia interna cifrata ogni 6 ore di utilizzo (ultime 20). Utile se cancelli qualcosa per sbaglio.</p>
    ${snaps.length ? `<ul class="list">${snaps.slice(0, 8).map((x) => `<li class="li"><div class="grow">${fmtDateTime(x.at)}</div><button class="btn small ghost" data-snap="${x.key}">Ripristina</button></li>`).join('')}</ul>` : '<p class="muted">Ancora nessuna.</p>'}
  </section>

  <section class="card"><h3>🔔 Notifiche</h3>
    <p class="tiny">Stato: <b>${{ granted: 'attive', denied: 'bloccate dal sistema', default: 'non ancora autorizzate', prompt: 'non ancora autorizzate', unsupported: 'non supportate da questo browser' }[perm] || perm}</b></p>
    ${isIos() && !isStandalone() && !isNative() ? '<p class="banner info tiny">Su iPhone le notifiche funzionano solo dopo aver aggiunto Pitstop alla schermata Home (Condividi → Aggiungi a Home, iOS 16.4+).</p>' : ''}
    <div class="actions"><button class="btn ghost" id="nPerm" data-cy="notify">Attiva notifiche</button><button class="btn ghost" id="nTest">Prova</button></div>
    <div class="row2"><label class="fld"><span>Avvisa giorni prima</span><select id="nDays">${[1, 3, 7, 15, 30].map((d) => `<option ${d === s.notifyDaysBefore ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="fld"><span>All'ora (Android)</span><select id="nHour">${Array.from({ length: 15 }, (_, i) => i + 7).map((h) => `<option value="${h}" ${h === s.notifyHour ? 'selected' : ''}>${h}:00</option>`).join('')}</select></label></div>
    <p class="tiny muted">Android: gli avvisi arrivano anche ad app chiusa. Web/iPhone: all'apertura dell'app e quando il sistema lo consente.</p>
  </section>

  <section class="card"><h3>🔒 Sicurezza</h3>
    <label class="fld inline"><span>Blocco automatico dopo</span><select id="autoLock">${[[1, '1 minuto'], [5, '5 minuti'], [15, '15 minuti'], [60, '1 ora'], [0, 'mai']].map(([m, l]) => `<option value="${m}" ${m === s.autoLockMin ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="actions"><button class="btn ghost" id="chPw">Cambia password</button><button class="btn ghost" id="newRc">Nuovo codice di recupero</button><button class="btn ghost" id="pinBtn" data-cy="pin-btn">Imposta PIN</button><button class="btn ghost" id="pinOff" hidden>Rimuovi PIN</button></div>
    <p class="tiny muted" id="pinInfo">PIN: sblocco rapido con 4-8 cifre al posto della password. Dopo 5 PIN errati serve la password. È meno robusto della password: chi ha accesso ai file del dispositivo può provare tutti i PIN.</p>
    <p class="tiny muted">Cifratura AES-256-GCM, chiave derivata dalla password con PBKDF2 (600.000 iterazioni). Senza password o codice di recupero i dati non sono leggibili da nessuno, nemmeno da noi.</p>
  </section>

  <section class="card"><h3>🎨 Aspetto</h3>
    <div class="chips">${[['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(([k, l]) => `<button class="chip ${(localStorage.getItem('pitstop.theme') || 'auto') === k ? 'on' : ''}" data-theme="${k}">${l}</button>`).join('')}</div>
  </section>

  <section class="card"><h3>📱 Spazio e dispositivo</h3>
    <p class="tiny">Spazio usato: ${est ? `${fmtNum(est.usage / 1048576, 1)} MB di ${fmtNum(est.quota / 1048576, 0)} MB` : 'n.d.'} · Archiviazione persistente: <b>${persisted ? 'sì ✅' : 'no'}</b> ${persisted ? '' : '<button class="btn link" id="persist">Richiedi</button>'}</p>
    ${!isNative() && !isStandalone() ? `<p class="tiny muted">${isIos() ? 'Consiglio: Safari → Condividi → <b>Aggiungi alla schermata Home</b>. Come app installata i dati sono più protetti e funzionano le notifiche.' : 'Puoi installare Pitstop come app dal menu del browser (Installa app).'}</p>` : ''}
  </section>

  <section class="card"><h3>🛡️ Privacy</h3>
    <label class="check"><input type="checkbox" id="tele" ${s.telemetry !== false ? 'checked' : ''} ${telemetryConfigured() ? '' : 'disabled'}> Invia segnalazioni anonime di errori e utilizzo (nessun dato del veicolo, importi o posizioni) ${telemetryConfigured() ? '' : '<small>(non configurato in questa build)</small>'}</label>
    <p class="tiny"><a href="privacy.html" target="_blank" rel="noopener">Informativa privacy</a> · Versione ${esc(VERSION)}</p>
  </section>

  <section class="card danger-zone"><h3>⚠️ Zona pericolosa</h3>
    <button class="btn danger" id="wipe">Cancella tutti i dati da questo dispositivo</button></section>`;

  const set = (fn, msg) => c.update(fn, msg);
  $('#bkEnc', root).onclick = () => backupEncrypted(c);
  $('#bkJson', root).onclick = async () => { const r = await saveFile(`pitstop-backup-${stamp()}.json`, exportJson(state, VERSION)); if (r !== 'cancelled') markBackup(c); };
  $('#bkEvery', root).onchange = (e) => set((st) => { st.settings.backupEveryDays = +e.target.value; });
  $('#impFuelio', root).onclick = () => importFuelioFile(c);
  $('#impBackup', root).onclick = () => restoreBackup(c);
  $('#impCsv', root).onclick = () => importCsv(c);
  root.querySelectorAll('[data-snap]').forEach((b) => (b.onclick = async () => { if (await confirmBox('Ripristinare questa istantanea? Lo stato attuale verrà salvato come nuova istantanea.', 'Ripristina')) { await store.restoreSnapshot(b.dataset.snap); toast('Istantanea ripristinata', 'ok'); c.rerender(); } }));
  $('#nPerm', root).onclick = async () => { const r = await requestNotify(); toast(r === 'granted' ? 'Notifiche attive' : 'Permesso non concesso', r === 'granted' ? 'ok' : 'error'); if (r === 'granted') syncNotifications(store.getState()); c.rerender(); };
  $('#nTest', root).onclick = () => testNotification().catch((e) => toast(e.message, 'error'));
  $('#nDays', root).onchange = (e) => set((st) => { st.settings.notifyDaysBefore = +e.target.value; });
  $('#nHour', root).onchange = (e) => set((st) => { st.settings.notifyHour = +e.target.value; });
  $('#autoLock', root).onchange = (e) => set((st) => { st.settings.autoLockMin = +e.target.value; }, 'Salvato');
  $('#chPw', root).onclick = () => modal({ title: 'Cambia password', body: '<input type="text" autocomplete="username" value="pitstop" hidden><label class="fld"><span>Password attuale</span><input type="password" name="old" autocomplete="current-password" required></label><label class="fld"><span>Nuova password</span><input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>',
    onSubmit: async (fd) => { await store.flush(); store.lock(); try { await store.unlock(fd.get('old')); } catch (e) { location.reload(); throw e; } await store.changePassword(fd.get('pw')); toast('Password cambiata', 'ok'); c.rerender(); } });
  store.pinEnabled().then((on) => { const b = $('#pinBtn', root); if (!b) return; b.textContent = on ? 'Cambia PIN' : 'Imposta PIN'; $('#pinOff', root).hidden = !on; });
  $('#pinBtn', root).onclick = () => modal({ title: 'PIN di sblocco', body: '<label class="fld"><span>Nuovo PIN (4-8 cifre)</span><input type="password" name="pin" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="off" required data-cy="pin-new"></label><label class="fld"><span>Ripeti il PIN</span><input type="password" name="pin2" inputmode="numeric" maxlength="8" autocomplete="off" required data-cy="pin-new2"></label>',
    submitLabel: 'Salva', onSubmit: async (fd) => { if (fd.get('pin') !== fd.get('pin2')) throw new Error('I PIN non coincidono'); await store.setPin(fd.get('pin')); toast('PIN attivato', 'ok'); track('pin_on'); c.rerender(); } });
  $('#pinOff', root).onclick = async () => { if (!(await confirmBox('Disattivare il PIN? Servirà di nuovo la password.', 'Disattiva'))) return; await store.removePin(); toast('PIN disattivato', 'ok'); c.rerender(); };
  $('#newRc', root).onclick = async () => { if (!(await confirmBox('Generare un nuovo codice? Quello vecchio smetterà di funzionare.', 'Genera'))) return; showRecovery(await store.regenerateRecovery()); };
  root.querySelectorAll('[data-theme]').forEach((b) => (b.onclick = () => { applyTheme(b.dataset.theme); c.rerender(); }));
  $('#persist', root)?.addEventListener('click', async () => { toast((await requestPersistence()) ? 'Archiviazione persistente attiva' : 'Il browser non l\'ha concessa: installa l\'app', 'info'); c.rerender(); });
  $('#tele', root).onchange = (e) => { setTelemetry(e.target.checked); set((st) => { st.settings.telemetry = e.target.checked; }); };
  $('#wipe', root).onclick = async () => {
    if (!(await confirmBox('Cancellare DEFINITIVAMENTE tutti i dati di Pitstop da questo dispositivo? Fai prima un backup!', 'Cancella tutto'))) return;
    if (!(await confirmBox('Sei sicuro? Non si può annullare.', 'Sì, cancella'))) return;
    await store.wipeAll(); localStorage.clear(); location.reload();
  };

  if (qs.get('backup')) setTimeout(() => $('#backup', root).scrollIntoView({ behavior: 'smooth' }), 100);
  if (qs.get('import')) setTimeout(() => $('#import', root).scrollIntoView({ behavior: 'smooth' }), 100);
}

function markBackup(c) { c.update((s) => { s.settings.lastBackupAt = new Date().toISOString(); }, 'Backup creato'); track('backup', {}); }

function backupEncrypted(c) {
  modal({
    title: 'Backup cifrato',
    body: '<p class="muted">Scegli la password del file (può essere la stessa dell\'app). Senza di essa il backup non si può aprire.</p><input type="text" autocomplete="username" value="pitstop-backup" hidden><label class="fld"><span>Password del backup</span><input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>',
    submitLabel: 'Crea backup',
    onSubmit: async (fd) => {
      const pw = fd.get('pw'); if (pw.length < 8) throw new Error('Almeno 8 caratteri');
      const enc = await encryptBackup(JSON.parse(exportJson(c.state, VERSION)), pw);
      const r = await saveFile(`pitstop-backup-${stamp()}.pitstop`, JSON.stringify(enc), 'application/octet-stream');
      if (r !== 'cancelled') markBackup(c);
    },
  });
}

async function readBackupFile(file) {
  const obj = JSON.parse(await file.text());
  if (obj.format === 'pitstop-enc') {
    return new Promise((resolve, reject) => {
      modal({ title: 'Backup cifrato', body: '<label class="fld"><span>Password del backup</span><input type="password" name="pw" required autocomplete="off"></label>', submitLabel: 'Apri',
        onSubmit: async (fd) => { try { resolve(readBackup(await decryptBackup(obj, fd.get('pw')))); } catch { throw new Error('Password errata o file danneggiato'); } } });
      void reject;
    });
  }
  return readBackup(obj);
}

async function restoreBackup(c) {
  const file = await pickFile('.pitstop,.json,application/json'); if (!file) return;
  try {
    const data = await readBackupFile(file);
    modal({
      title: 'Ripristina backup',
      body: `<p>Il backup contiene ${data.vehicles.length} veicoli, ${data.fuel.length} rifornimenti, ${data.costs.length} spese.</p>
        <label class="check"><input type="radio" name="mode" value="merge" checked> Unisci ai dati attuali (senza doppioni)</label>
        <label class="check"><input type="radio" name="mode" value="replace"> Sostituisci tutto (i dati attuali vanno in un'istantanea)</label>`,
      submitLabel: 'Ripristina',
      onSubmit: async (fd) => {
        if (fd.get('mode') === 'replace') { await store.replaceState({ ...data, settings: { ...data.settings, lastBackupAt: c.state.settings.lastBackupAt } }); toast('Backup ripristinato', 'ok'); }
        else { let r; c.update((s) => { r = mergeImport(s, { ...data, vehicles: data.vehicles }); }); toast(`Uniti: ${r.fuel} rifornimenti, ${r.costs} spese, ${r.reminders} scadenze`, 'ok'); }
        track('restore', { mode: fd.get('mode') }); location.hash = '#/';
      },
    });
  } catch (e) { trackError(e, 'restore'); toast(e.message || 'File non valido', 'error'); }
}

/** Ripristino prima di aver creato l'archivio (nuovo telefono). */
export async function restoreFromFileBeforeSetup(then, showRecovery) {
  const file = await pickFile('.pitstop,.json,application/json'); if (!file) return;
  try {
    const data = await readBackupFile(file);
    modal({
      title: 'Ripristino su questo dispositivo',
      body: `<p>Trovati ${data.vehicles.length} veicoli e ${data.fuel.length} rifornimenti. Scegli la password per proteggere i dati su questo dispositivo.</p>
        <input type="text" autocomplete="username" value="pitstop" hidden><label class="fld"><span>Nuova password app</span><input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>`,
      submitLabel: 'Ripristina',
      onSubmit: async (fd) => { const rc = await store.setup(fd.get('pw'), normalizeState(data)); showRecovery(rc, then); },
    });
  } catch (e) { toast(e.message || 'File non valido', 'error'); }
}

async function importFuelioFile(c) {
  const file = await pickFile('.fuelio,.zip,.csv,text/csv,application/zip,application/octet-stream'); if (!file) return;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let imp;
    if (isZip(bytes)) { const files = await unzipCsv(bytes); imp = importFuelioArchive(bytes, () => files); }
    else imp = importFuelio(new TextDecoder().decode(bytes));
    const summary = imp.vehicles.map((v) => `<li><b>${esc(v.name)}</b> ${esc([v.make, v.model].filter(Boolean).join(' '))}: ${imp.fuel.filter((f) => f.vehicleId === v.id).length} rifornimenti, ${imp.costs.filter((x) => x.vehicleId === v.id).length} spese</li>`).join('');
    const existing = c.state.vehicles;
    modal({
      title: 'Importa da Fuelio', wide: true,
      body: `<ul>${summary}</ul>${imp.duplicates ? `<p class="tiny muted">${imp.duplicates} veicolo duplicato nell'archivio ignorato.</p>` : ''}
        ${existing.length ? `<p>Per ogni veicolo scegli se crearne uno nuovo o unirlo a uno esistente:</p>${imp.vehicles.map((v) => `<label class="fld"><span>${esc(v.name)}</span><select name="map-${v.id}"><option value="">➕ Nuovo veicolo</option>${existing.map((x) => `<option value="${x.id}" ${x.plate && v.plate && x.plate.toUpperCase() === v.plate.toUpperCase() ? 'selected' : ''}>Unisci a ${esc(x.name)}</option>`).join('')}</select></label>`).join('')}` : ''}`,
      submitLabel: 'Importa',
      onSubmit: (fd) => {
        for (const v of imp.vehicles) {
          const target = fd.get('map-' + v.id);
          if (target) {
            for (const k of ['fuel', 'costs', 'reminders', 'trips']) for (const x of imp[k]) if (x.vehicleId === v.id) x.vehicleId = target;
            imp.vehicles = imp.vehicles.filter((x) => x.id !== v.id);
          }
        }
        let r; c.update((s) => { r = mergeImport(s, imp); });
        toast(`Importati ${r.vehicles} veicoli, ${r.fuel} rifornimenti, ${r.costs} spese, ${r.reminders} promemoria${r.skipped ? ` (${r.skipped} già presenti)` : ''}`, 'ok', 6000);
        track('import_fuelio', { vehicles: r.vehicles, fuel: r.fuel, costs: r.costs });
        location.hash = '#/';
      },
    });
  } catch (e) { trackError(e, 'import_fuelio'); toast(e.message, 'error', 6000); }
}

async function importCsv(c) {
  if (!c.vehicle) return toast('Aggiungi prima un veicolo', 'error');
  const file = await pickFile('.csv,text/csv,text/plain'); if (!file) return;
  try {
    const imp = importGenericCsv(await file.text(), c.vehicle.id);
    let r; c.update((s) => { r = mergeImport(s, imp); });
    toast(`Importati ${r.fuel} rifornimenti e ${r.costs} spese in ${c.vehicle.name}${r.skipped ? ` (${r.skipped} doppioni ignorati)` : ''}`, 'ok', 6000);
    track('import_csv', { fuel: r.fuel, costs: r.costs });
  } catch (e) { trackError(e, 'import_csv'); toast(e.message, 'error', 6000); }
}

export { fuelCsv, costsCsv };
