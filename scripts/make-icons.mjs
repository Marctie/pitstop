// Genera tutte le icone (web, iPhone, Android, Play Store) da resources/icon.svg con sharp.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const svg = readFileSync('resources/icon.svg');
const noText = Buffer.from(svg.toString().replace(/<text[\s\S]*?<\/text>/, '').replace('y1="612" x2="700" y2="470"', 'y1="612" x2="700" y2="470"'));
const out = 'public/icons';
mkdirSync(out, { recursive: true });
const png = (buf, size, file, opts = {}) => sharp(buf, { density: 384 }).resize(size, size).png(opts).toFile(file);

// Icona "piena" senza scritta per le dimensioni piccole
await png(noText, 192, `${out}/icon-192.png`);
await png(noText, 512, `${out}/icon-512.png`);
await png(noText, 180, `${out}/apple-touch-icon.png`);
await png(noText, 48, `${out}/favicon-48.png`);
writeFileSync(`${out}/favicon.svg`, noText);
// Maskable: contenuto ridotto all'80% (area sicura) su sfondo pieno
const inner = await sharp(noText, { density: 384 }).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#0e7490' } }).composite([{ input: inner, gravity: 'center' }]).png().toFile(`${out}/maskable-512.png`);
// Badge monocromatico per le notifiche
const badge = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><path d="M36 10 C36 10 18 32 18 44 A18 18 0 0 0 54 44 C54 32 36 10 36 10 Z" fill="#fff"/></svg>`);
await sharp(badge).resize(72, 72).png().toFile(`${out}/badge-72.png`);

// Play Store: icona 512 (senza trasparenza) e grafica in evidenza 1024x500
mkdirSync('store', { recursive: true });
await sharp(noText, { density: 384 }).resize(512, 512).flatten({ background: '#0e7490' }).png().toFile('store/play-icon-512.png');
const feature = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#0e7490"/></linearGradient></defs>
  <rect width="1024" height="500" fill="url(#g)"/>
  <text x="400" y="215" font-family="Segoe UI, Arial" font-weight="800" font-size="92" fill="#fff">Pitstop</text>
  <text x="402" y="280" font-family="Segoe UI, Arial" font-size="34" fill="#e0f2f1">Rifornimenti, consumi, scadenze</text>
  <text x="402" y="325" font-family="Segoe UI, Arial" font-size="34" fill="#e0f2f1">e spese della tua auto</text>
  <text x="402" y="390" font-family="Segoe UI, Arial" font-size="24" fill="#99f6e4">🔒 Dati cifrati sul tuo telefono · senza account</text></svg>`);
const ic = await sharp(noText, { density: 384 }).resize(300, 300).png().toBuffer();
await sharp(feature).composite([{ input: ic, left: 60, top: 100 }]).png().toFile('store/play-feature-1024x500.png');

// Android: icone launcher (se il progetto android esiste)
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(dens)) {
    mkdirSync(`${res}/mipmap-${d}`, { recursive: true });
    await png(noText, s, `${res}/mipmap-${d}/ic_launcher.png`);
    await png(noText, s, `${res}/mipmap-${d}/ic_launcher_round.png`);
    const fg = Math.round(s * 2.25); const pad = Math.round(fg * 0.2);
    const inn = await sharp(noText, { density: 384 }).resize(fg - pad * 2, fg - pad * 2).png().toBuffer();
    await sharp({ create: { width: fg, height: fg, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: inn, gravity: 'center' }]).png().toFile(`${res}/mipmap-${d}/ic_launcher_foreground.png`);
  }
  // Icona notifiche (bianca)
  for (const [d, s] of Object.entries({ mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 })) {
    mkdirSync(`${res}/drawable-${d}`, { recursive: true });
    await sharp(badge).resize(s, s).png().toFile(`${res}/drawable-${d}/ic_stat_pitstop.png`);
  }
}
// Splash: sfondo verde-acqua con icona al centro, per ogni splash.png esistente
const { readdirSync } = await import('node:fs');
if (existsSync(res)) {
  for (const d of readdirSync(res).filter((x) => x.startsWith('drawable'))) {
    const f = `${res}/${d}/splash.png`;
    if (!existsSync(f)) continue;
    const meta = await sharp(f).metadata();
    const side = Math.round(Math.min(meta.width, meta.height) * 0.32);
    const ic2 = await sharp(noText, { density: 384 }).resize(side, side).png().toBuffer();
    const buf = await sharp({ create: { width: meta.width, height: meta.height, channels: 3, background: '#0f766e' } }).composite([{ input: ic2, gravity: 'center' }]).png().toBuffer();
    writeFileSync(f, buf);
  }
}
console.log('Icone generate');
