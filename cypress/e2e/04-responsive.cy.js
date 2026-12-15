const sizes = [['iphone-se2', 375, 667], ['iphone-15-pro-max', 430, 932], ['ipad', 820, 1180], ['desktop', 1440, 900], ['android-piccolo', 360, 640]];

describe('Interfaccia su tutte le dimensioni', () => {
  before(() => {
    cy.setupVault();
    cy.addVehicle('Resp Test', 1000);
    cy.addFuel({ odo: 1000, qty: 30, price: 1.8 });
    cy.addFuel({ odo: 1500, qty: 30, price: 1.8 });
    cy.get('[data-cy=avg]').should('contain', '6,00');
  });

  sizes.forEach(([name, w, h]) => {
    it(`nessuno scorrimento orizzontale e menu visibile: ${name}`, () => {
      cy.viewport(w, h);
      cy.visit('/');
      cy.unlock();
      for (const route of ['#/', '#/rifornimenti', '#/scadenze', '#/statistiche', '#/impostazioni', '#/obd', '#/viaggi']) {
        cy.window().then((win) => { win.location.hash = route; });
        cy.get('#view .page').children().should('have.length.greaterThan', 0);
        cy.wait(400);
        cy.document().then((doc) => { expect(doc.documentElement.scrollWidth, `${name} ${route}`).to.be.at.most(w + 1); });
      }
      if (w >= 900) cy.get('.side nav').should('be.visible'); else cy.get('nav.bottom').should('be.visible');
      cy.window().then((win) => { win.location.hash = '#/'; });
      cy.screenshot(`responsive-${name}`, { capture: 'viewport' });
    });
  });
});
