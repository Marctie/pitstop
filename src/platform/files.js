// File: lettura PDF (pdf.js caricato solo quando serve), archivi .fuelio, salvataggio/condivisione su web, iPhone e Android.
import { isNative } from './env.js';
import { nativeFS, nativeShare } from './native.js';
import { downloadBlob } from '../ui/dom.js';

/** Estrae il testo di un PDF come righe (tutto in locale, nessun invio a server). */
export async function pdfLines(file, onProgress = () => {}) {
  await import('./polyfills.js');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (!pdfjs.GlobalWorkerOptions.workerPort) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(new URL('./pdf-worker.js', import.meta.url), { type: 'module' });
  }
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  const doc = await task.promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let cur = ''; let lastY = null;
    for (const it of tc.items) {
      const y = it.transform?.[5];
      if (lastY !== null && Math.abs(y - lastY) > 2 && cur.trim()) { lines.push(cur.trim()); cur = ''; }
      cur += (cur && !cur.endsWith(' ') && it.str && !it.str.startsWith(' ') ? ' ' : '') + it.str;
      lastY = y;
      if (it.hasEOL && cur.trim()) { lines.push(cur.trim()); cur = ''; lastY = null; }
    }
    if (cur.trim()) lines.push(cur.trim());
    page.cleanup();
    onProgress(p, doc.numPages);
  }
  await task.destroy();
  return lines;
}

export async function unzipCsv(bytes) {
  const { unzipSync } = await import('fflate');
  return unzipSync(bytes, { filter: (f) => /\.csv$/i.test(f.name) });
}

export const isZip = (bytes) => bytes[0] === 0x50 && bytes[1] === 0x4b;

/** Salva un file: Android → cartella Documenti + condivisione; iPhone/web → condivisione (Salva su File) o download. */
export async function saveFile(name, content, mime = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  if (isNative()) {
    const { Filesystem, Directory } = await nativeFS(); const Share = (await nativeShare()).plugin;
    const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    const w = await Filesystem.writeFile({ path: name, data: b64, directory: Directory.Cache });
    await Share.share({ title: name, url: w.uri, dialogTitle: 'Salva o invia il backup' });
    return 'shared';
  }
  const file = new File([blob], name, { type: mime });
  if (navigator.canShare?.({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: name }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  downloadBlob(blob, name);
  return 'downloaded';
}
