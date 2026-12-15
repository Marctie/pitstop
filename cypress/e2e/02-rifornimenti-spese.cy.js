describe('Rifornimenti, consumi, spese e scadenze', () => {
  beforeEach(() => {
    cy.setupVault();
    cy.addVehicle('Auto Test', 50000);
  });

  it('calcola il consumo tra due pieni e mostra l\'avviso sui km', () => {
    cy.addFuel({ odo: 50000, qty: 40, price: 1.8 });
    cy.addFuel({ odo: 50300, qty: 10, price: 1.8, full: false });
    cy.addFuel({ odo: 50600, qty: 32, price: 1.9 });
    cy.get('[data-cy=avg]').should('contain', '7,00 L/100');
    cy.get('[data-cy=odo]').should('contain', '50.600');
    // km inferiori all'ultimo rifornimento → avviso
    cy.get('[data-cy=fab]').click(); cy.get('[data-cy=q-fuel]').click();
    cy.get('input[name=date]').type(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    cy.get('[data-cy=f-odo]').type('50100');
    cy.contains('#odoWarn', 'minori');
    cy.get('.modal [data-close]').first().click();
    cy.visit('/#/rifornimenti');
  });

  it('il totale si calcola da litri e prezzo', () => {
    cy.get('[data-cy=fab]').click(); cy.get('[data-cy=q-fuel]').click();
    cy.get('[data-cy=f-qty]').type('20');
    cy.get('[data-cy=f-price]').clear().type('1.75');
    cy.get('[data-cy=f-total]').should('have.value', '35');
  });

  it('registra una spesa di assicurazione e crea la scadenza dell\'anno dopo', () => {
    cy.get('[data-cy=fab]').click(); cy.get('[data-cy=q-cost]').click();
    cy.get('[data-cy=c-cat]').select('assicurazione');
    cy.get('[data-cy=c-amount]').type('450');
    cy.contains('.modal button', 'Salva').click();
    cy.contains('.toast', 'prossima scadenza creata');
    cy.get('#view').should('exist');
    cy.window().then((w) => { w.location.hash = '#/scadenze'; });
    cy.contains('.li', 'Rinnovo assicurazione').should('contain', 'gg');
    cy.window().then((w) => { w.location.hash = '#/spese'; });
    cy.contains('.li', 'Assicurazione').should('contain', '450,00 €');
  });

  it('crea una scadenza, la segna come fatta e genera la successiva', () => {
    cy.window().then((w) => { w.location.hash = '#/scadenze'; });
    cy.get('[data-cy=add-rem]').click();
    cy.get('[data-cy=r-title]').clear().type('Bollo test');
    const d = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    cy.get('[data-cy=r-date]').type(d);
    cy.get('input[name=repeatMonths]').clear().type('12');
    cy.contains('.modal button', 'Salva').click();
    cy.contains('.li', 'Bollo test').find('.badge.soon');
    cy.contains('.li', 'Bollo test').find('[data-cy=rem-done]').click();
    cy.get('[data-cy=done-amount]').type('210');
    cy.contains('.modal button', 'Segna come fatta').click();
    cy.contains('.li', 'Bollo test').find('.badge.ok');
  });
});
