// Comandi comuni: archivio nuovo, sblocco, veicolo di prova.
const PW = 'password-di-prova';

Cypress.Commands.add('freshApp', () => {
  cy.visit('/');
  cy.window().then((win) => new Cypress.Promise(async (resolve) => {
    for (const r of (await win.navigator.serviceWorker?.getRegistrations()) || []) await r.unregister();
    win.localStorage.clear(); win.sessionStorage.clear();
    const req = win.indexedDB.deleteDatabase('pitstop');
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  }));
  cy.visit('/', { onBeforeLoad(win) { delete win.navigator.__proto__.serviceWorker; } });
  cy.get('[data-cy=create]');
});

Cypress.Commands.add('setupVault', () => {
  cy.freshApp();
  cy.get('[data-cy=pw]').type(PW);
  cy.get('[data-cy=pw2]').type(PW);
  cy.get('[data-cy=create]').click();
  cy.get('[data-cy=recovery]', { timeout: 30000 }).invoke('text').should('match', /^[A-Z2-9]{4}(-[A-Z2-9]{4}){4}$/);
  cy.get('[data-cy=rc-ok]').check();
  cy.contains('button', 'Continua').click();
});

Cypress.Commands.add('addVehicle', (name = 'Auto Test', odo = 50000) => {
  cy.get('[data-cy=v-name]').type(name);
  cy.get('[data-cy=v-odo]').type(String(odo));
  cy.contains('.modal button', 'Salva').click();
  cy.get('.modal').should('not.exist');
  cy.contains('.toast', 'Veicolo aggiunto');
});

Cypress.Commands.add('addFuel', ({ odo, qty, price, full = true }) => {
  cy.get('[data-cy=fab]').click();
  cy.get('[data-cy=q-fuel]').click();
  cy.get('[data-cy=f-odo]').type(String(odo));
  cy.get('[data-cy=f-qty]').clear().type(String(qty));
  cy.get('[data-cy=f-price]').clear().type(String(price));
  if (!full) cy.get('[data-cy=f-full]').uncheck();
  cy.contains('.modal button', 'Salva').click();
  cy.get('.modal').should('not.exist');
  cy.contains('.toast', 'Rifornimento salvato');
});

Cypress.Commands.add('unlock', (pw = PW) => {
  cy.get('[data-cy=pw]').type(pw);
  cy.get('[data-cy=unlock]').click();
});

Cypress.env('PW', PW);
