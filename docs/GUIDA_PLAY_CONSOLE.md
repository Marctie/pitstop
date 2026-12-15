# Pitstop su Google Play — guida e testi pronti

Tutto quello che serve per compilare la Play Console senza improvvisare. Testi da copiare e incollare.

## File da caricare
| Cosa | Dove |
|---|---|
| App bundle firmato (versionCode 1, versione 1.0.0) | `android/app/build/outputs/bundle/release/app-release.aab` |
| APK firmato (per installarlo a mano su un telefono) | `android/app/build/outputs/apk/release/app-release.apk` |
| Icona 512×512 | `store/play-icon-512.png` |
| Grafica in evidenza 1024×500 | `store/play-feature-1024x500.png` |
| Screenshot telefono (8, dati dimostrativi inventati) | `store/screenshots/*.png` |
| Keystore di firma + password | `keystore-privato/` (**non versionato**: fanne una copia sicura, senza non potrai aggiornare l'app) |

Impronta SHA-256 del certificato di caricamento: `B0:41:C2:AB:28:66:3C:D4:B6:49:3B:DD:5E:D7:B2:C4:F1:DA:4C:D6:5A:7A:BD:9B:24:4B:DF:4B:59:3A:F3:8F`

ID applicazione: `com.pitstoptracker.app` (non si potrà più cambiare dopo il primo caricamento).

## Ordine consigliato
1. **Crea app** → nome `Pitstop – Auto e Consumi`, lingua predefinita Italiano, App (non gioco), Gratuita.
2. **Configura l'app** (sezione "Contenuti dell'app"): privacy, accesso, annunci, classificazione, pubblico, sicurezza dati, app governative/finanziarie/salute → tutte le risposte sono sotto.
3. **Scheda dello Store principale**: testi, icona, grafica, screenshot.
4. **Test → Test chiuso** (obbligatorio per gli account personali creati dopo novembre 2023: **almeno 12 tester per 14 giorni consecutivi** prima di poter chiedere la produzione). Carica l'AAB, aggiungi l'elenco email dei tester, avvia il rollout.
5. Dopo 14 giorni: **Produzione** → richiedi l'accesso, carica lo stesso AAB (o uno nuovo con versionCode più alto), Paesi: Italia (o tutti), rollout.

Consiglio: accetta **Firma dell'app di Play** (Play App Signing). Il keystore in `keystore-privato/` diventa la *chiave di caricamento*.

## Scheda dello Store

**Nome dell'app** (max 30): `Pitstop – Auto e Consumi`

**Descrizione breve** (max 80):
```
Rifornimenti, consumi, scadenze e spese dell'auto. Dati cifrati sul telefono.
```

**Descrizione completa** (max 4000):
```
Pitstop è il diario completo della tua auto: rifornimenti, consumi, spese, scadenze e statistiche, tutto in un'unica app, senza account e con i dati cifrati sul tuo telefono.

⛽ RIFORNIMENTI E CONSUMI
• Registra un pieno in pochi secondi: bastano due valori tra litri, prezzo e totale
• Consumo reale calcolato da pieno a pieno (L/100 km e km/L), con pieni parziali e rifornimenti dimenticati gestiti correttamente
• Benzina, diesel, GPL, metano, elettrico e veicoli bifuel
• Avviso se i chilometri inseriti non tornano

⏰ SCADENZE CON PROMEMORIA
• Assicurazione, bollo, revisione, tagliando, gomme e qualsiasi altra scadenza
• Per data, per chilometri o entrambi, con ripetizione automatica
• Prima revisione calcolata dall'immatricolazione (4 anni, poi ogni 2)
• Notifiche prima della scadenza, il giorno prima e il giorno stesso
• Quando paghi assicurazione o bollo, la scadenza dell'anno dopo si crea da sola

📊 STATISTICHE DETTAGLIATE
• Spesa totale e mensile, costo al km, costo di possesso
• Grafici di consumo, prezzo pagato, spese per mese e per categoria, km per mese, confronto tra anni
• Classifica dei distributori con il prezzo medio
• Confronto tra più veicoli

🗺️ VIAGGI
• Importa i viaggi dal PDF di Volkswagen We Connect Go
• Km per mese, tipo di viaggio (privato, casa-lavoro, lavoro), orari e giorni di guida, rimborso chilometrico

🩺 DIAGNOSI OBD2
• Importa i log CSV delle app OBD2 (es. Car Scanner) e guarda grafici di giri, velocità, temperatura e tensione della batteria
• Allarmi automatici: surriscaldamento, batteria debole, termostato
• Diario dei codici guasto con dizionario integrato (es. P0420)

📥 IMPORT ED EXPORT
• Passa da Fuelio in un tocco: importa il backup .fuelio con tutti i veicoli
• CSV per Excel, backup cifrato e ripristino su un altro telefono

🔒 PRIVACY VERA
Nessun account, nessuna pubblicità. I tuoi dati restano sul telefono, cifrati con AES-256 con una password che conosci solo tu. Codice di recupero in caso di password dimenticata, copie di sicurezza automatiche e promemoria di backup.
```

**Categoria**: Auto e veicoli · **Tag**: auto, rifornimenti, consumi, scadenze, manutenzione
**Email di contatto**: la tua email sviluppatore · **Sito web**: `https://marctie.github.io/pitstop/`
**Privacy policy**: `https://marctie.github.io/pitstop/privacy.html`

## Contenuti dell'app — risposte

| Sezione | Risposta |
|---|---|
| Norme sulla privacy | `https://marctie.github.io/pitstop/privacy.html` |
| Accesso all'app | **Tutte le funzionalità sono disponibili senza restrizioni** (la password è creata dall'utente al primo avvio, non serve un account di prova) |
| Annunci | No, l'app non contiene annunci |
| Classificazione dei contenuti | Categoria *Utilità/Produttività/Altro*; a tutte le domande (violenza, sesso, linguaggio, droghe, gioco d'azzardo, interazione tra utenti, condivisione posizione, acquisti) **No** → PEGI 3 |
| Pubblico di destinazione | 18 anni e oltre (l'app è per chi guida); non rivolta ai bambini |
| App di notizie / governativa / finanziaria / salute | No |
| ID pubblicità | No, l'app non usa l'ID pubblicità |

### Sicurezza dei dati

**Caso A — build senza telemetria** (come l'AAB attuale, `VITE_SUPABASE_*` non impostati):
- L'app raccoglie o condivide dati? **No**.
- (Tutti i dati inseriti restano sul dispositivo e non vengono trasmessi: per Google non sono "raccolti".)

**Caso B — build con telemetria anonima attiva** (dopo aver configurato Supabase e ricompilato):
- Raccoglie dati? **Sì** · Condivisi con terze parti? **No** · Criptati in transito? **Sì** · Richiesta di eliminazione? **Sì** (via email o disinstallando).

| Categoria | Tipo | Facoltativo? | Finalità |
|---|---|---|---|
| Attività nelle app | Interazioni con le app | Sì (disattivabile in Impostazioni → Privacy) | Analisi |
| Informazioni e prestazioni delle app | Log degli arresti anomali | Sì | Analisi |
| Informazioni e prestazioni delle app | Diagnostica | Sì | Analisi |
| ID dispositivo o altri ID | ID dispositivo o altri ID (identificativo casuale dell'installazione) | Sì | Analisi |

Non raccolti: posizione, informazioni personali, dati finanziari, foto, file, contatti, messaggi, ID pubblicità.

### Permessi dichiarati nell'app
| Permesso | Motivo |
|---|---|
| `POST_NOTIFICATIONS` | Promemoria delle scadenze (chiesto solo dopo un tocco su "Attiva notifiche") |
| `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` | Riprogrammare i promemoria dopo il riavvio del telefono |
| `INTERNET` | Solo per la telemetria anonima facoltativa |

Gli allarmi esatti (`SCHEDULE_EXACT_ALARM`/`USE_EXACT_ALARM`) sono rimossi di proposito: non serve compilare la dichiarazione relativa.

## Note di rilascio 1.0.0
```
Prima versione di Pitstop: rifornimenti e consumi, scadenze con notifiche, statistiche complete, viaggi da We Connect, diagnosi OBD2 da log, import da Fuelio, backup cifrato.
```

## Aggiornamenti futuri
1. Aumenta `versionCode` (+1) e `versionName` in `android/app/build.gradle` e `version` in `package.json`.
2. `npm run cap` poi, da `android/`, `gradlew bundleRelease` con `JAVA_HOME` = JDK di Android Studio (`C:\Program Files\Android\Android Studio\jbr`).
3. Carica il nuovo `app-release.aab` nella traccia desiderata.
