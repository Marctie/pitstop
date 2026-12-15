// Avvio: blocco con password, guscio dell'app, navigazione, blocco automatico, servizi (notifiche, telemetria, backup).
import './styles.css';
import * as store from './core/store.js';
import { requestPersistence } from './core/db.js';
import { $, $$, esc, toast, modal } from './ui/dom.js';
import { destroyCharts } from './ui/charts.js';
import { installErrorHandlers, track, trackError, setTelemetry } from './platform/telemetry.js';
import { syncNotifications } from './platform/notify.js';
import { isIos, isStandalone, isNative } from './platform/env.js';
import { nativeApp, nativeLN } from './platform/native.js';
import { ROUTES, NAV } from './views/index.js';
import { quickAdd } from './views/forms.js';
import { applyTheme, restoreFromFileBeforeSetup } from './views/settings.js';
import { showRecovery } from './ui/recovery.js';

const app = document.getElementById('app');
let lastActivity = Date.now();
let lockTimer = null;
let forcePassword = false; // dopo "Usa la password" o troppi PIN errati, fino al prossimo sblocco

installErrorHandlers();
store.onSaveError((e) => { trackError(e, 'save'); toast('⚠️ Salvataggio non riuscito: ' + e.message + '. Fai un backup appena possibile.', 'error', 8000); });
applyTheme(localStorage.getItem('pitstop.theme') || 'auto');

// ───────────────────────────── Blocco ─────────────────────────────

const logo = `<img src="icons/icon-192.png" alt="" class="lock-logo" width="84" height="84">`;

async function showLock() {
  destroyCharts();
  const setUp = await store.isSetUp();
  const usePin = setUp && !forcePassword && await store.pinEnabled();
  document.body.classList.remove('unlocked');
  app.innerHTML = usePin ? `
    <main class="lock">
      ${logo}<h1>Pitstop</h1><p class="muted">I tuoi dati sono cifrati su questo dispositivo.</p>
      <form id="unlockPin" class="lock-form" autocomplete="off">
        <label class="fld"><span>PIN</span><input type="password" name="pin" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="off" required autofocus data-cy="pin"></label>
        <button class="btn primary big" type="submit" data-cy="unlock-pin">Sblocca</button>
        <button class="btn link" type="button" id="usePw">Usa la password</button>
      </form>
    </main>` : setUp ? `
    <main class="lock">
      ${logo}<h1>Pitstop</h1><p class="muted">I tuoi dati sono cifrati su questo dispositivo.</p>
      <form id="unlock" class="lock-form" autocomplete="on">
        <input type="text" name="username" value="pitstop" autocomplete="username" hidden>
        <label class="fld"><span>Password</span><input type="password" name="pw" autocomplete="current-password" required autofocus data-cy="pw"></label>
        <button class="btn primary big" type="submit" data-cy="unlock">Sblocca</button>
        <button class="btn link" type="button" id="forgot">Password dimenticata?</button>
      </form>
    </main>` : `
    <main class="lock">
      ${logo}<h1>Benvenuto in Pitstop</h1>
      <p class="muted">Rifornimenti, consumi, spese e scadenze della tua auto. Tutto resta <b>sul tuo dispositivo</b>, cifrato con la tua password.</p>
      <form id="setup" class="lock-form" autocomplete="on">
        <input type="text" name="username" value="pitstop" autocomplete="username" hidden>
        <label class="fld"><span>Scegli una password (min. 8 caratteri)</span><input type="password" name="pw" minlength="8" autocomplete="new-password" required data-cy="pw"></label>
        <label class="fld"><span>Ripeti la password</span><input type="password" name="pw2" minlength="8" autocomplete="new-password" required data-cy="pw2"></label>
        <button class="btn primary big" type="submit" data-cy="create">Crea il mio archivio</button>
        <button class="btn link" type="button" id="restore">Ho un backup da ripristinare</button>
      </form>
      <p class="tiny muted">Nessun account, nessun server: i dati non lasciano il dispositivo se non li esporti tu.</p>
    </main>`;

  $('#unlock')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('[type=submit]', e.target); btn.disabled = true; btn.textContent = 'Sblocco…';
    try { await store.unlock(new FormData(e.target).get('pw')); await afterUnlock(); }
    catch (err) { toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Sblocca'; $('[name=pw]').select(); }
  });
  $('#unlockPin')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('[type=submit]', e.target); btn.disabled = true; btn.textContent = 'Sblocco…';
    try { await store.unlockPin(new FormData(e.target).get('pin')); await afterUnlock(); }
    catch (err) {
      toast(err.message, 'error');
      if (!(await store.pinEnabled())) { forcePassword = true; return showLock(); }
      btn.disabled = false; btn.textContent = 'Sblocca'; $('[name=pin]').value = ''; $('[name=pin]').focus();
    }
  });
  $('#usePw')?.addEventListener('click', () => { forcePassword = true; showLock(); });
  $('#setup')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (fd.get('pw') !== fd.get('pw2')) return toast('Le password non coincidono', 'error');
    try {
      const rc = await store.setup(fd.get('pw'));
      track('setup_done');
      showRecovery(rc, afterUnlock);
    } catch (err) { toast(err.message, 'error'); }
  });
  $('#forgot')?.addEventListener('click', forgot);
  $('#restore')?.addEventListener('click', async () => {
    restoreFromFileBeforeSetup(afterUnlock, showRecovery);
  });
}

function forgot() {
  modal({
    title: 'Recupero con codice',
    body: `<p>Inserisci il codice di recupero che hai salvato alla creazione e scegli una nuova password.</p>
      <label class="fld"><span>Codice di recupero</span><input name="rc" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" required></label>
      <label class="fld"><span>Nuova password</span><input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>`,
    submitLabel: 'Recupera',
    onSubmit: async (fd) => {
      await store.unlockWithRecovery(fd.get('rc'), fd.get('pw'));
      const rc = await store.regenerateRecovery();
      toast('Password cambiata', 'ok');
      showRecovery(rc, afterUnlock);
    },
  });
}

async function afterUnlock() {
  forcePassword = false;
  const st = store.getState();
  setTelemetry(st.settings.telemetry !== false);
  track('unlock', { vehicles: st.vehicles.length });
  document.body.classList.add('unlocked');
  if (!st.vehicles.length) history.replaceState(null, '', '#/veicoli?nuovo=1');
  shell();
  route();
  startAutoLock();
  requestPersistence().then((ok) => { if (!ok && isIos() && !isStandalone()) setTimeout(() => toast('Suggerimento: aggiungi Pitstop alla schermata Home per proteggere i dati (Condividi → Aggiungi a Home)', 'info', 8000), 2500); });
  syncNotifications(st).catch((e) => trackError(e, 'notify'));
  backupNag();
}

function backupNag() {
  const s = store.getState().settings;
  const days = s.lastBackupAt ? (Date.now() - new Date(s.lastBackupAt)) / 86400000 : Infinity;
  const hasData = store.getState().fuel.length + store.getState().costs.length > 5;
  if (hasData && s.backupEveryDays > 0 && days > s.backupEveryDays) {
    setTimeout(() => {
      const el = document.createElement('div');
      el.className = 'banner warn';
      el.innerHTML = `💾 ${s.lastBackupAt ? `Ultimo backup ${Math.floor(days)} giorni fa.` : 'Non hai ancora fatto un backup.'} <a href="#/impostazioni?backup=1">Fai il backup ora</a><button class="icon-btn" aria-label="Chiudi">✕</button>`;
      el.querySelector('button').onclick = () => el.remove();
      $('.content')?.prepend(el);
    }, 1200);
  }
}

// ───────────────────────────── Guscio ─────────────────────────────

function shell() {
  const st = store.getState();
  app.innerHTML = `
  <div class="layout">
    <aside class="side" aria-label="Menu">
      <a class="brand" href="#/"><img src="icons/icon-192.png" alt="" width="34" height="34"><span>Pitstop</span></a>
      <div class="veh-switch"><select id="vehSel" aria-label="Veicolo" data-cy="veh-select"></select></div>
      <nav>${NAV.map((n) => `<a href="${n.href}" data-route="${n.href}"><span class="ico" aria-hidden="true">${n.icon}</span><span>${n.label}</span></a>`).join('')}</nav>
      <button class="btn ghost side-lock" id="lockBtn">🔒 Blocca</button>
    </aside>
    <div class="main">
      <header class="top">
        <a class="brand mobile-only" href="#/"><img src="icons/icon-192.png" alt="" width="30" height="30"></a>
        <h1 id="pageTitle">Pitstop</h1>
        <div class="veh-switch mobile-only"><select id="vehSelM" aria-label="Veicolo"></select></div>
        <button class="icon-btn" id="lockBtnM" aria-label="Blocca">🔒</button>
      </header>
      <section class="content" id="view" tabindex="-1"></section>
    </div>
    <nav class="bottom" aria-label="Menu principale">
      ${NAV.filter((n) => n.bottom).map((n) => `<a href="${n.href}" data-route="${n.href}"><span class="ico" aria-hidden="true">${n.icon}</span><span>${n.short || n.label}</span></a>`).join('')}
      <a href="#/menu" data-route="#/menu"><span class="ico" aria-hidden="true">☰</span><span>Altro</span></a>
    </nav>
    <button class="fab" id="fab" aria-label="Aggiungi" data-cy="fab">＋</button>
  </div>`;
  fillVehicleSelects();
  for (const id of ['vehSel', 'vehSelM']) $('#' + id).addEventListener('change', (e) => { store.update((s) => { s.settings.currentVehicle = e.target.value; }); route(); fillVehicleSelects(); });
  $('#lockBtn').onclick = doLock; $('#lockBtnM').onclick = doLock;
  $('#fab').onclick = () => quickAdd(ctx());
  void st;
}

export function fillVehicleSelects() {
  const st = store.getState();
  const html = st.vehicles.length ? st.vehicles.filter((v) => !v.archived || v.id === st.settings.currentVehicle).map((v) => `<option value="${v.id}" ${v.id === st.settings.currentVehicle ? 'selected' : ''}>${esc(v.name)}</option>`).join('') : '<option>Nessun veicolo</option>';
  for (const id of ['vehSel', 'vehSelM']) { const s = $('#' + id); if (s) s.innerHTML = html; }
}

function ctx() {
  const state = store.getState();
  let vehicle = state.vehicles.find((v) => v.id === state.settings.currentVehicle);
  if (!vehicle && state.vehicles[0]) { vehicle = state.vehicles[0]; state.settings.currentVehicle = vehicle.id; }
  return {
    state, vehicle,
    update: (fn, msg) => { store.update(fn); if (msg) toast(msg, 'ok'); fillVehicleSelects(); route(); syncNotifications(store.getState()).catch(() => {}); },
    rerender: route,
    store,
  };
}

let routeSeq = 0;
async function route() {
  if (!store.isUnlocked()) return;
  const seq = ++routeSeq;
  const [path, qs] = (location.hash || '#/').split('?');
  const r = ROUTES[path] || ROUTES['#/'];
  destroyCharts();
  $$('[data-route]').forEach((a) => a.classList.toggle('active', a.dataset.route === path || (path === '#/' && a.dataset.route === '#/')));
  $('#pageTitle').textContent = r.title;
  document.title = `${r.title} · Pitstop`;
  const view = $('#view');
  $('#fab').hidden = !!r.noFab;
  const params = new URLSearchParams(qs || '');
  // Le azioni una-tantum (?nuovo, ?import, ?backup) non devono ripetersi ai ridisegni successivi
  if (['nuovo', 'import', 'backup'].some((k) => params.has(k))) {
    const keep = new URLSearchParams([...params].filter(([k]) => !['nuovo', 'import', 'backup'].includes(k))).toString();
    history.replaceState(null, '', path + (keep ? '?' + keep : ''));
  }
  try {
    // Ogni navigazione disegna in un contenitore nuovo: un disegno più vecchio e lento non può sovrascrivere quello attuale
    const holder = document.createElement('div');
    holder.className = 'page';
    view.replaceChildren(holder);
    await r.render(holder, ctx(), params);
    if (seq !== routeSeq) return;
  } catch (e) {
    trackError(e, 'render', { route: path });
    view.innerHTML = `<div class="empty"><p>Si è verificato un errore in questa pagina.</p><pre class="tiny">${esc(e.message)}</pre></div>`;
  }
  if (!r.keepScroll) window.scrollTo(0, 0);
}

addEventListener('hashchange', route);

// ───────────────────────────── Blocco automatico ─────────────────────────────

async function doLock() { await store.flush(); store.lock(); clearInterval(lockTimer); showLock(); }

function startAutoLock() {
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart']) addEventListener(ev, () => { lastActivity = Date.now(); }, { passive: true });
  clearInterval(lockTimer);
  lockTimer = setInterval(() => {
    const min = store.getState()?.settings.autoLockMin ?? 5;
    if (min > 0 && Date.now() - lastActivity > min * 60000) doLock();
  }, 15000);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { store.flush(); sessionStorage.setItem('pitstop.hiddenAt', Date.now()); }
  else if (store.isUnlocked()) {
    const min = store.getState().settings.autoLockMin ?? 5;
    const hidden = Number(sessionStorage.getItem('pitstop.hiddenAt') || Date.now());
    if (min > 0 && Date.now() - hidden > min * 60000) doLock();
  }
});
addEventListener('pagehide', () => store.flush());

// Android: tasto indietro e tocco sulle notifiche
if (isNative()) {
  (async () => {
    const App = (await nativeApp()).plugin;
    App.addListener('backButton', () => {
      if ($('.modal-back')) return $('.modal-back [data-close]')?.click();
      if ((location.hash || '#/') !== '#/') history.back(); else App.minimizeApp();
    });
    App.addListener('appStateChange', ({ isActive }) => { if (!isActive) store.flush(); });
    const LN = (await nativeLN()).plugin;
    LN.addListener('localNotificationActionPerformed', (a) => { if (a.notification?.extra?.route) location.hash = a.notification.extra.route; });
  })().catch((e) => trackError(e, 'native'));
}

// Service worker (solo web): aggiornamenti e messaggi dalle notifiche
if ('serviceWorker' in navigator && !isNative() && import.meta.env.PROD) {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          const el = document.createElement('div');
          el.className = 'banner info update';
          el.innerHTML = '✨ Nuova versione disponibile. <button class="btn small primary">Aggiorna</button>';
          el.querySelector('button').onclick = async () => { await store.flush(); nw.postMessage('skip'); };
          document.body.append(el);
        }
      });
    });
  }).catch((e) => trackError(e, 'sw'));
  // Ricarica solo quando una versione nuova sostituisce quella vecchia (non alla prima installazione)
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (!hadController || reloaded) return;
    reloaded = true; await store.flush(); location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.route) location.hash = e.data.route; });
}

showLock().catch((e) => { trackError(e, 'boot'); app.textContent = 'Errore di avvio: ' + e.message; });
