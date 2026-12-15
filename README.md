# Pitstop

Diario completo dell'auto: **rifornimenti, consumi, spese, scadenze (assicurazione, bollo, revisione, tagliando), statistiche, viaggi e diagnosi OBD2**. Funziona come web app (anche installata su iPhone), su PC e come app Android. Nessun account: i dati restano sul dispositivo, **cifrati** con la password dell'utente.

👉 App web: https://marctie.github.io/pitstop/

## Funzioni
- **Rifornimenti**: due valori su tre (litri, prezzo, totale), pieno/parziale, rifornimento dimenticato, serbatoio 2 (bifuel), avviso km incoerenti.
- **Consumi** pieno→pieno (come Fuelio), anche con la modalità "livello serbatoio" di Fuelio; media, ultimo, migliore/peggiore, media mobile.
- **Spese** in 16 categorie, con scadenza successiva creata da sola (assicurazione, bollo, revisione, tagliando).
- **Scadenze** per data e/o km, ricorrenti, stima della data per quelle a km, prima revisione calcolata dall'immatricolazione.
- **Notifiche**: Android (locali, anche ad app chiusa), web/iPhone (PWA dalla Home, iOS 16.4+).
- **Statistiche**: 10 indicatori, 6 grafici, distributori, tratti di consumo, confronto veicoli e anni, costo di possesso, export CSV.
- **Viaggi**: import del PDF *Volkswagen We Connect Go* letto nel browser; km per mese/tipo/ora/giorno, rimborso chilometrico.
- **Diagnosi OBD2**: import dei log CSV (Car Scanner, OBD Fusion, Torque), grafici, consumo stimato, allarmi; diario dei codici guasto con dizionario. Studio completo in [docs/STUDIO_OBD2.md](docs/STUDIO_OBD2.md).
- **Import/Export**: backup `.fuelio` di Fuelio (zip), CSV generico, backup JSON o cifrato, ripristino su un altro dispositivo.
- **Contro la perdita dei dati**: salvataggio immediato a ogni modifica, archiviazione persistente, 20 istantanee interne automatiche, promemoria di backup, "Salva su File" su iPhone.
- **Sicurezza**: AES-256-GCM, chiave dati protetta da password (PBKDF2 600.000 iterazioni) e da codice di recupero; blocco automatico; CSP.

## Sviluppo
```bash
npm install
npm run dev          # http://localhost:5180
npm test             # test della logica (node:test)
npm run build        # build web in dist/ (+ CSP)
npm run e2e          # test Cypress end-to-end (build prima)
npm run icons        # rigenera icone e grafiche store da resources/icon.svg
npm run cap          # build + sync del progetto Android
```
Android: da `android/` → `gradlew bundleRelease` con `JAVA_HOME` = JDK 21 di Android Studio. Firma tramite `android/keystore.properties` (non versionato).

Pubblicazione su Google Play: [docs/GUIDA_PLAY_CONSOLE.md](docs/GUIDA_PLAY_CONSOLE.md). Diario del progetto: [docs/CHATLOG.md](docs/CHATLOG.md).

## Struttura
```
src/core/      logica pura e testata: modello, calcoli, import/export, viaggi, OBD, cifratura, archivio
src/views/     pagine (cruscotto, rifornimenti, spese, scadenze, statistiche, viaggi, OBD, veicoli, impostazioni)
src/platform/  notifiche, file, telemetria, plugin nativi
tests/         test unitari e file di prova sintetici
cypress/       test end-to-end (anche responsive su 5 dimensioni)
supabase/      SQL della coda eventi per il bot Telegram di monitoraggio
```

## Telemetria (facoltativa)
Con `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (segreti del repository GitHub) l'app invia eventi ed errori **anonimi** alla tabella `pitstop_events` (`supabase/telemetry.sql`), letti dal bot Telegram *Pitstop-Track*. Mai dati del veicolo, importi, targhe o posizioni. Disattivabile dall'utente.
