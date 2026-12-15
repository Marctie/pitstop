import { defineConfig } from 'vite';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));
const build = `${pkg.version}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`;

/** Inserisce la versione nel service worker dopo la build (cambia cache a ogni rilascio). */
const swVersion = () => ({
  name: 'sw-version',
  apply: 'build',
  closeBundle() {
    const p = resolve('dist/sw.js');
    if (existsSync(p)) writeFileSync(p, readFileSync(p, 'utf8').replace('__BUILD__', build));
  },
});

export default defineConfig({
  base: './',
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version) },
  build: { target: 'es2020', sourcemap: false, chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  plugins: [swVersion()],
  server: { port: 5180 },
  preview: { port: 4180 },
});
