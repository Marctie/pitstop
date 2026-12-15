describe('Import, statistiche, OBD e backup', () => {
  beforeEach(() => { cy.setupVault(); });

  it('importa un backup di Fuelio e mostra statistiche e grafici', () => {
    cy.get('.modal [data-close]').first().click();
    cy.window().then((w) => { w.location.hash = '#/impostazioni'; });
    cy.get('[data-cy=import-fuelio]').click();
    cy.get('[data-cy=file-input]').selectFile('tests/fixtures/fuelio-sintetico.csv', { force: true });
    cy.contains('.modal', 'Test Car');
    cy.contains('.modal button', 'Importa').click();
    cy.contains('.toast', 'Importati 1 veicoli, 5 rifornimenti, 2 spese');
    cy.contains('h2', 'Test Car');
    cy.window().then((w) => { w.location.hash = '#/statistiche?p=all'; });
    cy.contains('.kpi', 'Rifornimenti').should('contain', '5');
    cy.get('canvas#chCons').should('be.visible');
    cy.contains('table', 'Distributore A');
    // reimport: nessun doppione (unione al veicolo esistente per targa)
    cy.window().then((w) => { w.location.hash = '#/impostazioni'; });
    cy.get('[data-cy=import-fuelio]').click();
    cy.get('[data-cy=file-input]').selectFile('tests/fixtures/fuelio-sintetico.csv', { force: true });
    cy.contains('.modal button', 'Importa').click();
    cy.contains('.toast', 'Importati 0 veicoli, 0 rifornimenti');
  });

  it('importa un log OBD e registra un codice guasto', () => {
    cy.addVehicle('OBD Test', 1000);
    cy.window().then((w) => { w.location.hash = '#/obd'; });
    cy.get('[data-cy=import-obd]').click();
    cy.get('[data-cy=file-input]').selectFile('tests/fixtures/obd-carscanner.csv', { force: true });
    cy.contains('.banner', 'surriscaldamento');
    cy.contains('.kpi', 'Temperatura liquido').should('contain', '108');
    cy.window().then((w) => { w.location.hash = '#/obd'; });
    cy.get('[data-cy=add-dtc]').click();
    cy.get('[data-cy=dtc-code]').type('p0420');
    cy.contains('#dtcInfo', 'catalizzatore');
    cy.contains('.modal button', 'Salva').click();
    cy.contains('.li', 'P0420');
  });

  it('crea un backup cifrato', () => {
    cy.addVehicle('Backup Test', 10);
    cy.window().then((w) => { w.location.hash = '#/impostazioni'; });
    cy.get('[data-cy=backup]').click();
    cy.get('.modal input[name=pw]').type('backup-pass-1');
    cy.contains('.modal button', 'Crea backup').click();
    cy.contains('.toast', 'Backup creato', { timeout: 30000 });
    cy.contains('Ultimo backup').should('not.contain', 'mai');
  });
});
