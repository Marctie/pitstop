// Mostra il codice di recupero e chiede conferma di averlo salvato.
import { $, esc, toast, modal } from './dom.js';

export function showRecovery(rc, then) {
  modal({
    title: 'Il tuo codice di recupero',
    body: `<p>Se dimentichi la password, questo è <b>l'unico modo</b> per riaprire i tuoi dati. Scrivilo o salvalo in un posto sicuro (es. gestore password).</p>
      <p class="recovery" data-cy="recovery">${esc(rc)}</p>
      <button type="button" class="btn ghost" id="copyrc">📋 Copia</button>
      <label class="check"><input type="checkbox" name="ok" required data-cy="rc-ok"> L'ho salvato</label>`,
    submitLabel: 'Continua',
    onSubmit: (fd) => { if (!fd.get('ok')) { toast('Conferma di aver salvato il codice', 'error'); return false; } then?.(); },
  });
  $('#copyrc').onclick = () => navigator.clipboard?.writeText(rc).then(() => toast('Copiato'));
}

