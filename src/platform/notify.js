// Notifiche delle scadenze.
// - Android (Capacitor): notifiche locali programmate, arrivano anche ad app chiusa.
// - Web/PWA (anche iPhone con app aggiunta alla Home, iOS 16.4+): notifica al momento dell'apertura e controllo periodico
//   dal service worker; per avvisi garantiti ad app chiusa c'è il canale Telegram opzionale.
import { isNative } from './env.js';
import { upcomingReminders } from '../core/calc.js';
import { nativeLN } from './native.js';

const LN = nativeLN; // ritorna { plugin }

export async function notifyPermission() {
  if (isNative()) return (await (await LN()).plugin.checkPermissions()).display || 'denied';
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

export async function requestNotify() {
  if (isNative()) {
    const ln = (await LN()).plugin;
    const r = (await ln.requestPermissions()).display;
    if (r === 'granted') await ln.createChannel({ id: 'scadenze', name: 'Scadenze', description: 'Avvisi di assicurazione, bollo, revisione, tagliando', importance: 4 }).catch(() => {});
    return r;
  }
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

const textOf = (r, vehicleName) => {
  const parts = [];
  if (r.daysLeft != null) parts.push(r.daysLeft < 0 ? `scaduta da ${-r.daysLeft} giorni` : r.daysLeft === 0 ? 'scade oggi' : r.daysLeft === 1 ? 'scade domani' : `tra ${r.daysLeft} giorni`);
  if (r.kmLeft != null) parts.push(r.kmLeft < 0 ? `superata di ${-r.kmLeft} km` : `mancano ${r.kmLeft} km`);
  return { title: `${r.title} · ${vehicleName}`, body: parts.join(' · ') };
};

/** Programma (Android) o mostra (web) le notifiche delle scadenze. */
export async function syncNotifications(state) {
  const s = state.settings;
  const vn = Object.fromEntries(state.vehicles.map((v) => [v.id, v.name]));
  const list = upcomingReminders(state);
  if (isNative()) {
    const ln = (await LN()).plugin;
    // Nessuna richiesta automatica: su Android 13+ creare un canale farebbe comparire il permesso senza che l'utente l'abbia chiesto
    if ((await ln.checkPermissions()).display !== 'granted') return 0;
    await ln.createChannel?.({ id: 'scadenze', name: 'Scadenze', description: 'Avvisi di assicurazione, bollo, revisione, tagliando', importance: 4 }).catch(() => {});
    const pending = await ln.getPending();
    if (pending.notifications.length) await ln.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    const notifications = [];
    let id = 1;
    for (const r of list) {
      if (!r.dueDate && !r.estDate) continue;
      const due = r.dueDate || r.estDate;
      for (const before of [s.notifyDaysBefore, 1, 0]) {
        const d = new Date(due + 'T00:00:00'); d.setDate(d.getDate() - before); d.setHours(s.notifyHour, 0, 0, 0);
        if (d <= new Date()) continue;
        const t = textOf({ ...r, daysLeft: before, kmLeft: null }, vn[r.vehicleId]);
        notifications.push({ id: id++, title: t.title, body: t.body, channelId: 'scadenze', smallIcon: 'ic_stat_pitstop', isExactNotification: false, schedule: { at: d, allowWhileIdle: true }, extra: { route: '#/scadenze' } });
        if (id > 60) break;
      }
    }
    // Scadenze già passate o imminenti: avviso subito
    for (const r of list.filter((x) => x.status !== 'ok').slice(0, 3)) {
      const t = textOf(r, vn[r.vehicleId]);
      notifications.push({ id: id++, title: t.title, body: t.body, channelId: 'scadenze', smallIcon: 'ic_stat_pitstop', isExactNotification: false, schedule: { at: new Date(Date.now() + 3000) } });
    }
    if (notifications.length) await ln.schedule({ notifications });
    return notifications.length;
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return 0;
  // Web: una notifica al giorno per scadenza in arrivo
  const today = new Date().toISOString().slice(0, 10);
  const shown = JSON.parse(localStorage.getItem('pitstop.notified') || '{}');
  let n = 0;
  for (const r of list.filter((x) => x.status !== 'ok')) {
    if (shown[r.id] === today) continue;
    const t = textOf(r, vn[r.vehicleId]);
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(t.title, { body: t.body, icon: 'icons/icon-192.png', badge: 'icons/badge-72.png', tag: 'rem-' + r.id, data: { route: '#/scadenze' } });
      else new Notification(t.title, { body: t.body, icon: 'icons/icon-192.png' });
      shown[r.id] = today; n++;
    } catch { /* permesso revocato */ }
  }
  localStorage.setItem('pitstop.notified', JSON.stringify(shown));
  return n;
}

export async function testNotification() {
  if (isNative()) return (await LN()).plugin.schedule({ notifications: [{ id: 9999, channelId: 'scadenze', smallIcon: 'ic_stat_pitstop', isExactNotification: false, title: 'Pitstop', body: 'Le notifiche funzionano 🎉', schedule: { at: new Date(Date.now() + 2000) } }] });
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) return reg.showNotification('Pitstop', { body: 'Le notifiche funzionano 🎉', icon: 'icons/icon-192.png' });
  return new Notification('Pitstop', { body: 'Le notifiche funzionano 🎉' });
}
