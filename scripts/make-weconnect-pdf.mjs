// Genera tests/fixtures/weconnect-sintetico.pdf (dati inventati) da weconnect-sintetico.txt: una riga di testo per riga.
import fs from 'node:fs';
const src = new URL('../tests/fixtures/weconnect-sintetico.txt', import.meta.url);
const out = new URL('../tests/fixtures/weconnect-sintetico.pdf', import.meta.url);
const lines = fs.readFileSync(src, 'utf8').split(/\r?\n/).filter(Boolean);
const esc = (s) => s.replace(/[\\()]/g, (c) => '\\' + c).replace(/[^\x20-\x7e]/g, (c) => '\\' + c.charCodeAt(0).toString(8).padStart(3, '0'));
const stream = 'BT /F1 9 Tf\n' + lines.map((l, i) => `1 0 0 1 40 ${800 - i * 14} Tm (${esc(l)}) Tj`).join('\n') + '\nET';
const objs = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
];
let pdf = '%PDF-1.4\n'; const offs = [];
objs.forEach((o, i) => { offs.push(Buffer.byteLength(pdf, 'latin1')); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const x = Buffer.byteLength(pdf, 'latin1');
pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
fs.writeFileSync(out, Buffer.from(pdf, 'latin1'));
console.log('ok', lines.length, 'righe');
