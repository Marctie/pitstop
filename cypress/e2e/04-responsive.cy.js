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
      for (const route of ['#/', '#/rifornimenti', '#/scadenze', '#/statistiche', '#/impostazioni', '#/obd', '#/viaggi', '#/spese', '#/veicoli', '#/guida']) {
        cy.window().then((win) => { win.location.hash = route; });
        cy.get('#view .page').children().should('have.length.greaterThan', 0);
        cy.wait(400);
        cy.document().then((doc) => { expect(doc.documentElement.scrollWidth, `${name} ${route}`).to.be.at.most(w + 1); });
        cy.document().then((doc) => {
          // nessun controllo cliccabile sovrapposto a un altro (esclusi annidati e il pulsante flottante)
          const els = [...doc.querySelectorAll('#view button, #view a.btn, #view a.chip, #view select, #view input:not([type=hidden])')]
            .filter((e) => e.offsetParent && !e.closest('.fab'));
          const r = els.map((e) => e.getBoundingClientRect());
          const hits = [];
          for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
            if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
            const a = r[i]; const b = r[j];
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left); const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 2 && oy > 2) hits.push(`${(els[i].textContent || els[i].id).trim().slice(0, 25)} / ${(els[j].textContent || els[j].id).trim().slice(0, 25)}`);
          }
          expect(hits, `${name} ${route} sovrapposti`).to.deep.equal([]);
        });
      }
      if (w >= 900) cy.get('.side nav').should('be.visible'); else cy.get('nav.bottom').should('be.visible');
      cy.window().then((win) => { win.location.hash = '#/'; });
      cy.screenshot(`responsive-${name}`, { capture: 'viewport' });
    });
  });
});

const overlaps = (root) => {
  const els = [...root.querySelectorAll('button, a.btn, a.chip, select, input:not([type=hidden]), textarea')]
    .filter((e) => e.offsetParent && !e.closest('.fab'))
    .filter((e) => { // fuori dall'area visibile del contenitore a scorrimento = si raggiunge scorrendo, non è sovrapposto
      const sc = e.closest('.modal-body'); if (!sc) return true;
      const a = e.getBoundingClientRect(); const b = sc.getBoundingClientRect();
      return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    });
  const r = els.map((e) => e.getBoundingClientRect());
  const hits = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
    const a = r[i]; const b = r[j];
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left); const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ox > 2 && oy > 2) hits.push(`${(els[i].name || els[i].textContent || '').trim().slice(0, 25)} / ${(els[j].name || els[j].textContent || '').trim().slice(0, 25)}`);
  }
  const out = els.filter((e, i) => r[i].right > innerWidthOf(root) + 1).map((e) => 'fuori: ' + (e.name || e.textContent || '').trim().slice(0, 25));
  return hits.concat(out);
};
const innerWidthOf = (n) => n.ownerDocument.defaultView.innerWidth;

const forms = [['#/rifornimenti', 'add-fuel'], ['#/spese', 'add-cost'], ['#/scadenze', 'add-rem'], ['#/veicoli', 'new-vehicle'], ['#/viaggi', null], ['#/impostazioni', 'pin-btn']];
describe('Moduli su telefono: nessun campo sovrapposto', () => {
  before(() => { cy.setupVault(); cy.addVehicle('Form Test', 1000); });
  [['android-piccolo', 360, 640], ['iphone-se2', 375, 667], ['iphone-15-pro-max', 430, 932]].forEach(([name, w, h]) => {
    it(name, () => {
      cy.viewport(w, h); cy.visit('/'); cy.unlock();
      forms.forEach(([route, cyId]) => {
        cy.window().then((win) => { win.location.hash = route; });
        cy.get('#view .page').children().should('have.length.greaterThan', 0);
        (cyId ? cy.get(`[data-cy=${cyId}]`) : cy.get('#view #add')).click();
        cy.get('.modal').should('be.visible'); cy.wait(300);
        cy.get('.modal').then(($m) => { expect(overlaps($m[0]), `${name} ${route}`).to.deep.equal([]); });
        cy.get('.modal [data-close]').first().click();
        cy.get('.modal').should('not.exist');
      });
    });
  });
});
