describe('Sblocco con PIN', () => {
  beforeEach(() => { cy.setupVault(); });

  it('imposta il PIN, sblocca con PIN, disattiva dopo 5 errori', () => {
    cy.get('.modal [data-close]').first().click();
    cy.window().then((w) => { w.location.hash = '#/impostazioni'; });
    cy.get('[data-cy=pin-btn]').click();
    cy.get('[data-cy=pin-new]').type('2468');
    cy.get('[data-cy=pin-new2]').type('2468');
    cy.contains('.modal button', 'Salva').click();
    cy.contains('.toast', 'PIN attivato');
    cy.reload();
    cy.get('[data-cy=pin]').type('2468');
    cy.get('[data-cy=unlock-pin]').click();
    cy.get('body.unlocked');
    cy.reload();
    for (let i = 0; i < 4; i++) { cy.get('[data-cy=pin]').clear().type('0000'); cy.get('[data-cy=unlock-pin]').click(); cy.get('[data-cy=unlock-pin]').should('not.be.disabled'); }
    cy.get('[data-cy=pin]').clear().type('0000'); cy.get('[data-cy=unlock-pin]').click();
    cy.contains('.toast', 'Troppi tentativi');
    cy.get('[data-cy=pw]').should('be.visible');
    cy.unlock();
    cy.get('body.unlocked');
  });
});
