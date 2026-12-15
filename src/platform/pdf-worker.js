// Worker di pdf.js con i polyfill caricati prima (le importazioni statiche si valutano in ordine).
import './polyfills.js';
import 'pdfjs-dist/legacy/build/pdf.worker.mjs';
