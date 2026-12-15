# Studio delle app di gestione auto

Obiettivo: capire che cosa serve davvero a chi possiede un'auto e fare un'app che lo copra tutto, senza account obbligatori e
senza perdere i dati.

## App analizzate

| App | Piattaforme | Punti di forza | Limiti |
|---|---|---|---|
| **Fuelio** (Sygic) | Android, iOS | Rifornimenti pieno/parziale/mancato, consumo pieno-a-pieno, costi per categoria, promemoria a data e a km, più veicoli, bi-fuel (GPL/metano), viaggi, prezzi dei distributori dalla comunità, backup su Drive/Dropbox, export CSV | Interfaccia datata, la versione iOS è più povera, le statistiche avanzate sono a pagamento, i backup dipendono da servizi esterni |
| **Drivvo** | Android, iOS, web | Rifornimenti, spese, servizi, entrate (es. NCC/Uber), percorsi, promemoria, report PDF, flotte | Molte funzioni in abbonamento, pubblicità, account obbligatorio per sincronizzare |
| **Fuelly** | iOS, Android, web | Comunità e confronto dei consumi con altri proprietari dello stesso modello, MPG | Pensata per gli USA (galloni/MPG), le spese sono marginali |
| **Simply Auto** | Android, iOS | Registro di viaggio GPS (rimborsi km), manutenzione, report fiscali | Abbonamento, interfaccia carica |
| **aCar / Fuelly for Android** | Android | Pianificazione della manutenzione per intervalli, ricambi, report dettagliati | Non più sviluppata attivamente |
| **Road Trip MPG** | iOS | Molto curata su iPhone, statistiche, grafici | Solo iOS, a pagamento |
| **Carly / OBD** | iOS, Android | Lettura dati dalla centralina | Richiede hardware, fuori dal nostro scopo |
| **Spritpreise / Prezzi Benzina** | iOS, Android | Prezzi dei distributori vicini (dati MIMIT in Italia) | Non tracciano l'auto |

## Cosa si aspetta un proprietario d'auto italiano

1. **Rifornimenti**: data, km, litri o kWh, prezzo al litro e totale (due su tre, il terzo si calcola), pieno o parziale,
   rifornimento dimenticato, distributore, posizione, note, carburante (benzina, diesel, GPL, metano, elettrico,
   bi-fuel).
2. **Consumi** calcolati correttamente: l/100 km e km/l **da pieno a pieno**, sommando i parziali in mezzo e
   saltando i tratti con un rifornimento dimenticato. Andamento nel tempo, migliore e peggiore, media sugli ultimi pieni.
3. **Scadenze italiane**: assicurazione RCA (annuale), **bollo** (mese di scadenza per regione), **revisione** (a 4 anni
   dall'immatricolazione, poi ogni 2), **tagliando** (a km o ad anni), cambio gomme estive/invernali (15/11 – 15/04),
   patente, ZTL o abbonamenti.
4. **Manutenzione**: tagliandi, olio, filtri, freni, batteria, gomme, riparazioni, con km e officina.
5. **Tutti i costi**: parcheggi, pedaggi, lavaggi, multe, finanziamento o leasing, accessori, ed eventuali rimborsi.
6. **Analisi**: costo al km (solo carburante e totale), spesa per mese e per anno, ripartizione per categoria, prezzo
   al litro nel tempo, km percorsi al mese, confronto tra anni, proiezione annua, costo totale di possesso.
7. **Promemoria** che arrivano davvero (notifiche) prima della scadenza, a data **o** a km, con ripetizione.
8. **Dati sicuri**: backup, export e import (anche **da Fuelio**), nessuna perdita cambiando telefono.
9. **Più veicoli**: auto, moto, furgone, con una scheda completa (targa, telaio, immatricolazione, assicurazione, gomme).

## Scelte per Pitstop

- Tutto quanto sopra, **gratis e senza account**: dati sul dispositivo, cifrati con la password d'accesso (AES-256).
- **Import da Fuelio** (CSV di backup), dal CSV generico e dal backup di Pitstop. Export in JSON (anche cifrato) e CSV.
- **Protezione dalla perdita dei dati**: archiviazione persistente richiesta al browser, istantanee automatiche
  interne (ultime 20), promemoria di backup, backup con "Salva su File" su iPhone.
- Scadenze italiane già pronte: dopo aver inserito assicurazione, bollo o revisione l'app propone la scadenza successiva.
- Notifiche: locali su Android (app), di sistema sul web e sull'iPhone (PWA installata, iOS 16.4 o successivo) e, a
  scelta, anche su **Telegram** tramite il bot, che arriva su qualsiasi dispositivo.
- Funziona offline, su ogni schermo (telefono, tablet, computer), in tema chiaro e scuro.

Fonti: conoscenza diretta delle app e delle loro schede store; formato CSV di Fuelio ricavato dai file di backup
(sezioni `## Vehicle`, `## Log`, `## CostCategories`, `## Costs`).
