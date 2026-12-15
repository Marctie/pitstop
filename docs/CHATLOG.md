# Chatlog — Pitstop

Diario di lavoro, aggiornato a ogni passo. Niente nomi, email o segreti: i dati privati vanno in `keystore-privato/`
(non versionato).

## 2026-12-15 — Avvio del progetto

- Richiesta: un'app come Fuelio, completa per il proprietario di un'auto (rifornimenti, consumi, manutenzione,
  assicurazione, bollo, tagliandi…), su GitHub Pages con password, PWA per iPhone senza perdita di dati, import ed
  export, notifiche (web, Android, iOS), APK/AAB per Google Play, bot Telegram con notifiche ed errori, test Cypress,
  nome, icona e grafica.
- Recuperato il contesto dai progetti FinanzAI e Dispensina: stessa impostazione (PWA su Pages, cifratura AES-GCM
  con PBKDF2, telemetria `app_events` letta da un bot Python nel Bot Control Center, Capacitor per Android).
- Studio delle app concorrenti in [STUDIO_APP.md](STUDIO_APP.md).
- Nome scelto: **Pitstop**. Stack: Vite + JavaScript (moduli ES), Chart.js, Capacitor 8 per Android, Cypress 13.
- Creato il progetto `pitstop/` con git locale (branch `main`).

## 2026-12-15 — Tragitti, OBD2, formato reale Fuelio
- Parser PDF We Connect Go (`src/core/trips.js`) + pdfjs-dist installato.
- Studio OBD2 in `docs/STUDIO_OBD2.md`: PWA su iPhone non può parlare con ELM327 Wi-Fi → import log CSV Car Scanner + diario DTC; lettura diretta solo Android (fase 2).
- Analizzato un export `.fuelio` reale (solo in locale, mai nel repo): è uno ZIP con `vehicle-N-local.csv` + `pictures.data`.
  - Colonne reali: `Date` (anche con ora), `Fuel (L)`, `Price`, `City`, `Notes`, `TankCalc`; colonna consumo `km/l` o `l/100km`.
  - `Full`: 1 = pieno, 0 = parziale, **2 = modalità livello serbatoio** (TankCalc = litri dopo il rifornimento).
  - Lo stesso veicolo può comparire due volte nell'archivio → scartato per firma.
- Import aggiornato (`importFuelioArchive` con fflate) e consumo calcolato anche tra rifornimenti a livello (verificato: coincide con i valori di Fuelio).

## 2026-12-15 — App completa, test, Android, bot
- **Interfaccia** completa (vanilla JS + Vite): blocco con password e codice di recupero, cruscotto, rifornimenti, spese, scadenze, statistiche (Chart.js), viaggi, diagnosi OBD, veicoli, impostazioni/backup, guida. Responsive (barra in basso su telefono, menu laterale su desktop), tema chiaro/scuro, aree sicure iPhone.
- **Archivio** (`src/core/store.js`): stato cifrato in IndexedDB, salvataggio immediato in coda, istantanee ogni 6 ore (ultime 20).
- **OBD** (`src/core/obd.js`): log CSV Car Scanner (formato lungo) e tabellari, riepilogo, allarmi, dizionario DTC.
- **Notifiche**: Android con Capacitor (inexact, canale "scadenze", permesso chiesto solo con un tocco), web via service worker.
- **Test**: 13 unitari (node:test) + 17 Cypress (primo avvio, blocco, cifratura in IndexedDB, consumi, scadenze, import Fuelio, OBD, backup, 5 dimensioni di schermo). Tutti verdi.
- **Bug trovati dai test e corretti**: (1) al primo avvio il service worker ricaricava la pagina durante la compilazione; (2) il modulo nuovo veicolo si riapriva dopo il salvataggio; (3) navigazioni rapide potevano mostrare la pagina sbagliata; (4) **perdita dati**: il salvataggio ritardato di 250 ms perdeva l'ultimo inserimento se si chiudeva subito l'app → ora immediato; (5) scorrimento orizzontale su desktop.
- **Android**: progetto Capacitor `com.pitstoptracker.app`, icone/splash, keystore in `keystore-privato/` (non versionato), AAB e APK firmati e verificati (apksigner), provati su emulatore via DevTools della WebView. Bug trovato solo su dispositivo: un plugin Capacitor restituito da una funzione async viene scambiato per una Promise → notifiche non partivano; corretto e verificato (notifiche visibili nel sistema).
- **Play Store**: guida e testi in `docs/GUIDA_PLAY_CONSOLE.md`, icona 512, grafica 1024×500, 8 screenshot reali dall'emulatore con dati inventati.
- **Bot Telegram Pitstop-Track** (cartella Bot Control Center, modellato su Dispence-Track): coda `pitstop_events` su Supabase (`supabase/telemetry.sql`), 10 test verdi, aggiunto alla dashboard (backup del config fatto prima). In attesa del token.

## 2026-12-15 — Pubblicazione
- Repo pubblico creato: github.com/Marctie/pitstop (branch main). GitHub Pages via Actions: deploy riuscito.
- Sito: https://marctie.github.io/pitstop/ (200) e /privacy.html (200).
- In attesa dall'utente: token Telegram, progetto Supabase per la telemetria, test chiuso Play (12 tester × 14 giorni).

## 2026-12-15 — Telemetria, bot e decisioni finali
- Bot Telegram **@PitStopFuelBot** configurato (Bot Control Center/Bot Telegram/Pitstop-Track, `.env` non versionato, admin = ID Telegram dell'utente). Si avvia dalla dashboard del Bot Control Center (autostart disattivo).
- Telemetria: tabella `pitstop_events` creata con `supabase/telemetry.sql` nel progetto Supabase già usato da Dispensina (script additivo, verificato che non tocca oggetti di Dispensina). Verifica: l'app può solo inserire (lettura anonima 401), il bot legge con la chiave segreta.
- Segreti GitHub `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` impostati; sito ripubblicato con telemetria attiva; `.env` locale per le build.
- AAB/APK release ricompilati con telemetria → su Play usare le risposte "caso B" della Data safety (docs/GUIDA_PLAY_CONSOLE.md).
- **Decisione utente:** NIENTE sincronizzazione cloud tra dispositivi (richiederebbe account Supabase Auth). I dati restano locali e cifrati; si passano tra dispositivi con Esporta/Ripristina backup.
- Da fare lato utente: pubblicazione Play (test chiuso 12 tester × 14 giorni). Possibile evoluzione futura: lettura OBD2 Wi-Fi diretta nell'app Android (fase 2, vedi STUDIO_OBD2.md).

### Promemoria per modifiche future
- Sviluppo: `npm run dev` (porta 5180); test: `npm test` (unit) e `npm run e2e` (Cypress); build web: `npm run build`.
- Android: `npm run build && npx cap sync android`, poi in `android/` `gradlew bundleRelease` con JAVA_HOME = JBR di Android Studio. Incrementare `versionCode`/`versionName` in `android/app/build.gradle` a ogni aggiornamento Play.
- Keystore in `keystore-privato/` (fuori dal repo): senza non si aggiorna l'app su Play.
- Push su `main` → GitHub Actions esegue i test e pubblica su https://marctie.github.io/pitstop/.
