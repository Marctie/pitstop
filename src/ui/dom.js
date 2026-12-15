// Utilità di interfaccia: escape, formattazione italiana, toast, finestre modali, download.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const nf = (d) => new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtNum = (x, d = 0) => (x == null || Number.isNaN(x) ? '—' : nf(d).format(x));
export const fmtEur = (x, d = 2) => (x == null ? '—' : fmtNum(x, d) + ' €');
export const fmtKm = (x) => (x == null ? '—' : fmtNum(x) + ' km');
export const fmtDate = (iso) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtMonth = (ym) => new Date(ym + '-15T12:00:00').toLocaleDateString('it-IT', { month: 'short', year: '2-digit' });
export const fmtDateTime = (ms) => new Date(ms).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });

export function toast(msg, type = 'info', ms = 3200) {
  let box = $('#toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const t = document.createElement('div');
  t.className = 'toast toast-' + type; t.textContent = msg;
  box.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
}

/** Finestra modale. body: HTML. Ritorna {el, close}. onSubmit riceve FormData se c'è un <form>. */
export function modal({ title, body, onSubmit, submitLabel = 'Salva', danger = null, wide = false }) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-back';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Chiudi">✕</button></header>
    <form novalidate><div class="modal-body">${body}</div>
    <footer>${danger ? `<button type="button" class="btn danger" data-danger>${esc(danger.label)}</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn ghost" data-close>Annulla</button>${onSubmit ? `<button type="submit" class="btn primary">${esc(submitLabel)}</button>` : ''}</footer></form></div>`;
  document.body.append(wrap);
  document.body.classList.add('noscroll');
  const close = () => { wrap.remove(); if (!$('.modal-back')) document.body.classList.remove('noscroll'); };
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  const form = $('form', wrap);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!onSubmit) return close();
    try { if ((await onSubmit(new FormData(form), form)) !== false) close(); } catch (err) { toast(err.message || String(err), 'error'); }
  });
  if (danger) $('[data-danger]', wrap).addEventListener('click', async () => { if ((await danger.onClick()) !== false) close(); });
  setTimeout(() => ($('input:not([type=hidden]),select,textarea', wrap) || $('button', wrap))?.focus(), 30);
  return { el: wrap, close };
}

export function confirmBox(text, okLabel = 'Conferma') {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({ title: 'Conferma', body: `<p>${esc(text)}</p>`, submitLabel: okLabel, onSubmit: () => { done = true; resolve(true); } });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); if (!done) resolve(false); } });
    obs.observe(document.body, { childList: true });
  });
}

export function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function pickFile(accept) {
  return new Promise((resolve) => {
    document.querySelectorAll('input[data-cy=file-input]').forEach((x) => x.remove());
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.hidden = true; i.dataset.cy = 'file-input';
    i.onchange = () => { resolve(i.files[0] || null); i.remove(); };
    document.body.append(i);
    i.click();
  });
}

export const formObj = (fd) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
