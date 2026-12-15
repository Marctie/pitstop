// Dopo la build: aggiunge la Content-Security-Policy alle pagine (GitHub Pages non permette header personalizzati).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const supa = process.env.VITE_SUPABASE_URL ? new URL(process.env.VITE_SUPABASE_URL).origin : '';
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${supa ? ' ' + supa : ''}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

for (const f of ['dist/index.html', 'dist/privacy.html']) {
  if (!existsSync(f)) continue;
  const html = readFileSync(f, 'utf8');
  if (html.includes('Content-Security-Policy')) continue;
  writeFileSync(f, html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">`));
}
console.log('CSP applicata');
