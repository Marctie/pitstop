import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4180',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    viewportWidth: 390,
    viewportHeight: 844,
    defaultCommandTimeout: 15000,
    video: false,
    screenshotOnRunFailure: true,
    fixturesFolder: 'tests/fixtures',
  },
});
