describe('Viaggi We Connect Go', () => {
  beforeEach(() => { cy.setupVault(); });

  it('importa il PDF di We Connect Go nel browser', () => {
    cy.addVehicle('Golf Test', 49000);
    cy.window().then((w) => { w.location.hash = '#/viaggi'; });
    cy.get('[data-cy=import-pdf]').click();
    cy.get('[data-cy=file-input]').selectFile('tests/fixtures/weconnect-sintetico.pdf', { force: true });
    cy.contains('.modal', 'viaggi', { timeout: 20000 }).should('contain', 'Trovati');
    cy.contains('.modal button', 'Importa').click();
    cy.contains('.kpi', 'Viaggi').should('contain', '3');
  });
});
