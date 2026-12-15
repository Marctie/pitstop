# Studio OBD2 per Pitstop

## 1. Cos'è l'adattatore
Gli adattatori economici OBD2 (Wi-Fi o Bluetooth) sono quasi tutti cloni dell'**ELM327**: si collegano alla presa OBD sotto il volante e parlano un protocollo testuale di comandi AT + PID.
- **Wi-Fi**: l'adattatore crea una rete propria (es. `WiFi_OBDII`, `V-LINK`). Il server TCP risponde di solito su `192.168.0.10:35000`. Il telefono deve collegarsi a quella rete, quindi resta senza Internet durante l'uso (salvo dati mobili).
- **Bluetooth Classic (SPP)**: funziona solo su Android. iOS non lo consente alle app comuni.
- **BLE (Bluetooth Low Energy)**: funziona su Android e iOS.

## 2. Cosa si può leggere
| Dato | PID / servizio | Note |
|---|---|---|
| Codici di errore (DTC) e loro cancellazione | Mode 03 / 04 | Es. P0420. La cancellazione spegne la spia, ma il guasto resta |
| Codici pendenti / permanenti | Mode 07 / 0A | |
| Stato dei monitor di prontezza | 01 01 | Utile prima della revisione |
| Giri, velocità, temperatura liquido, carico motore | 01 0C, 0D, 05, 04 | |
| MAF / MAP, temperatura aria, acceleratore | 01 10, 0B, 0F, 11 | Permettono di **stimare il consumo istantaneo** |
| Livello carburante % | 01 2F | Non tutte le auto lo espongono |
| Tensione batteria | AT RV | Diagnosi della batteria |
| Km con spia accesa / da cancellazione DTC | 01 21, 01 31 | |
| VIN | 09 02 | Identifica l'auto |
| Chilometraggio | **Non standard** | Sui VW si legge solo con PID proprietari UDS: Car Scanner ci riesce con profili specifici, il protocollo standard no |

## 3. Le app che usi
- **Car Scanner ELM OBD2**: è la migliore come copertura. Offre profili proprietari per VAG (VW, Audi, Skoda, Seat), dashboard, DTC, registrazione dei log e **esportazione dei log in CSV** (tempo, PID, valore). Ha anche le "Statistiche viaggi" e uno strumento di calibrazione del consumo.
- **OBD2 / OBD Fusion e simili**: offrono le stesse funzioni base e anch'esse esportano in CSV.

## 4. Vincoli tecnici per Pitstop (punto chiave)
| Piattaforma | Wi-Fi ELM327 | BLE | BT Classic |
|---|---|---|---|
| PWA nel browser (iPhone e PC) | ❌ Il browser non apre socket TCP | ❌ su iOS; ✅ Chrome desktop/Android (Web Bluetooth) | ❌ |
| App Android (Capacitor) | ✅ con un plugin socket TCP | ✅ | ✅ |
| iPhone nativo | Servirebbe un'app iOS (Xcode, account Apple da 99 €/anno) | | |

Su **iPhone come web app** il collegamento diretto con l'OBD Wi-Fi è quindi **impossibile**, per un limite di Safari e non dell'app.

## 5. Proposta (in ordine di valore e fattibilità)
1. **Import dei log CSV di Car Scanner / OBD app** (iPhone, PC, Android). Registri con Car Scanner come fai già, esporti il CSV e Pitstop lo analizza:
   - grafici di giri, velocità, temperatura e tensione;
   - consumo stimato da MAF;
   - riepilogo della sessione: durata, velocità media e massima, minuti al minimo, temperatura massima, tensione minima e allarmi.
2. **Diario diagnosi**: registri i DTC letti, con data e km, e Pitstop:
   - li tiene nello storico del veicolo con una descrizione dei codici comuni (dizionario P0xxx integrato);
   - permette di crearne un promemoria ("ricontrollare");
   - li collega a una spesa di riparazione.
3. **Lettura diretta nell'app Android** (fase 2), tramite un plugin TCP per Capacitor verso `192.168.0.10:35000`, con:
   - lettura e cancellazione dei DTC;
   - stato dei monitor di prontezza;
   - tensione della batteria;
   - VIN;
   - dashboard live.

   Va testata sulla tua auto reale con l'adattatore, che io da qui non posso collegare.

## 6. Rischi
- La cancellazione dei DTC va sempre confermata e non ripara il guasto.
- Non scriviamo mai nelle centraline (nessuna codifica): solo lettura.
- I cloni ELM327 v2.1 a volte rispondono male. Usiamo timeout e tentativi ripetuti.

**Decisione:** in questa versione implemento i punti 1 e 2, che funzionano ovunque, iPhone compreso. Il punto 3 è predisposto e documentato come fase successiva.
