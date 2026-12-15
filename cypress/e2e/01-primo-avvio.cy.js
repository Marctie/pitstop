describe('Primo avvio, blocco e sicurezza', () => {
  it('crea l\'archivio, mostra il codice di recupero e chiede il primo veicolo', () => {
    cy.setupVault();
    cy.contains('h2', 'Nuovo veicolo');
    cy.addVehicle('Polo Test', 120000);
    cy.get('[data-cy=odo]').should('contain', '120.000 km');
  });

  it('password troppo corta o diversa viene rifiutata', () => {
    cy.freshApp();
    cy.get('[data-cy=pw]').type('abc12345');
    cy.get('[data-cy=pw2]').type('diversa99');
    cy.get('[data-cy=create]').click();
    cy.contains('.toast', 'non coincidono');
  });

  it('blocca, rifiuta la password errata e riapre con quella giusta mantenendo i dati', () => {
    cy.setupVault();
    cy.addVehicle('Panda Test', 1000);
    cy.get('#lockBtnM').click();
    cy.get('[data-cy=pw]').type('sbagliata123');
    cy.get('[data-cy=unlock]').click();
    cy.contains('.toast', 'Password errata', { timeout: 30000 });
    cy.get('[data-cy=pw]').clear();
    cy.unlock();
    cy.contains('h2', 'Panda Test', { timeout: 30000 });
  });

  it('i dati sopravvivono al ricaricamento della pagina e sono cifrati in IndexedDB', () => {
    cy.setupVault();
    cy.addVehicle('Segreta Test', 777);
    cy.wait(800);
    cy.reload();
    cy.window().then((win) => new Cypress.Promise((resolve) => {
      const req = win.indexedDB.open('pitstop');
      req.onsuccess = () => {
        const g = req.result.transaction('vault').objectStore('vault').get('state');
        g.onsuccess = () => resolve(g.result);
      };
    })).then((enc) => {
      expect(enc).to.be.a('string');
      expect(enc).not.to.contain('Segreta');
    });
    cy.unlock();
    cy.contains('h2', 'Segreta Test', { timeout: 30000 });
  });

  it('un dato inserito non si perde chiudendo subito l\'app', () => {
    cy.setupVault();
    cy.addVehicle('Veloce Test', 100);
    cy.addFuel({ odo: 100, qty: 10, price: 2 });
    cy.addFuel({ odo: 300, qty: 12, price: 2 });
    cy.visit('/');
    cy.unlock();
    cy.get('[data-cy=avg]', { timeout: 30000 }).should('contain', '6,00');
  });
});
