// Mappa delle pagine e del menu.
import { renderHome } from './home.js';
import { renderFuel, renderCosts } from './lists.js';
import { renderReminders } from './reminders.js';
import { renderStats } from './stats.js';
import { renderTrips } from './trips.js';
import { renderObd } from './obd.js';
import { renderVehicles } from './vehicles.js';
import { renderSettings } from './settings.js';
import { renderGuide } from './guide.js';

export const NAV = [
  { href: '#/', label: 'Cruscotto', short: 'Home', icon: '🏠', bottom: true },
  { href: '#/rifornimenti', label: 'Rifornimenti', short: 'Pieni', icon: '⛽', bottom: true },
  { href: '#/spese', label: 'Spese', icon: '💶' },
  { href: '#/scadenze', label: 'Scadenze', icon: '⏰', bottom: true },
  { href: '#/statistiche', label: 'Statistiche', short: 'Analisi', icon: '📊', bottom: true },
  { href: '#/viaggi', label: 'Viaggi', icon: '🗺️' },
  { href: '#/obd', label: 'Diagnosi OBD', icon: '🩺' },
  { href: '#/veicoli', label: 'Veicoli', icon: '🚗' },
  { href: '#/impostazioni', label: 'Impostazioni e backup', icon: '⚙️' },
  { href: '#/guida', label: 'Guida', icon: '❓' },
];

function renderMenu(root) {
  root.innerHTML = `<div class="menu-grid">${NAV.map((n) => `<a class="card menu-item" href="${n.href}"><span class="ico big" aria-hidden="true">${n.icon}</span><span>${n.label}</span></a>`).join('')}</div>`;
}

export const ROUTES = {
  '#/': { title: 'Cruscotto', render: renderHome },
  '#/rifornimenti': { title: 'Rifornimenti', render: renderFuel },
  '#/spese': { title: 'Spese', render: renderCosts },
  '#/scadenze': { title: 'Scadenze', render: renderReminders },
  '#/statistiche': { title: 'Statistiche', render: renderStats },
  '#/viaggi': { title: 'Viaggi', render: renderTrips },
  '#/obd': { title: 'Diagnosi OBD', render: renderObd },
  '#/veicoli': { title: 'Veicoli', render: renderVehicles },
  '#/impostazioni': { title: 'Impostazioni', render: renderSettings, noFab: true },
  '#/guida': { title: 'Guida', render: renderGuide, noFab: true },
  '#/menu': { title: 'Menu', render: renderMenu },
};
