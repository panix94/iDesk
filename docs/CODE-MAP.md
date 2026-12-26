# Mappa del codice — iDesk

> Serve a rispondere alla domanda: **“dove devo mettere le mani?”** Le righe cambiano nel tempo: cerca i nomi di funzione/sezione, non i numeri.

## 1. `index.html`

| Zona | Cosa contiene |
|---|---|
| `<head>` | Manifest, icone, CSS, meta tag |
| `#splash` | Schermata di avvio |
| `#app` | App vera e propria |
| `.sidebar` | Menu laterale desktop + utente + Esci |
| `#view-dashboard` | Oggi: data e saluto, agenda di oggi, Da sollecitare, Soldi del mese, Lavori aperti |
| `#view-clients` | Clienti (ricerca, rubrica alfabetica, nuovo cliente) |
| `#view-quotes` | Preventivi (filtri, elenco, nuovo preventivo) |
| `#view-jobs` | Lavori (filtri, elenco, nuovo lavoro) |
| `#view-settings` | Nome attività, stato collegamento, installazione |
| `.bottomnav` | Barra di navigazione mobile |
| `#auth-screen` | Login / Crea account / avviso dati di prova da scaricare |

Gli script sono caricati in quest'ordine:

```html
<!-- nel <head>, prima dei CSS: -->
<script src="js/theme.js"></script>
<!-- in fondo al <body>: -->
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js" integrity="…" crossorigin="anonymous"></script>
<script src="js/config.js"></script>
<script src="js/utils.js"></script>
<script src="js/esempio.js"></script>
<script src="js/esempio-foto.js"></script>
<script src="js/store.js"></script>
<script src="js/media.js"></script>
<script src="js/auth.js"></script>
<script src="js/render.js"></script>
<script src="js/home.js"></script>
<script src="js/schede.js"></script>
<script src="js/indirizzi.js"></script>
<script src="js/galleria.js"></script>
<script src="js/scegli-cliente.js"></script>
<script src="js/passaggi.js"></script>
<script src="js/soldi.js"></script>
<script src="js/acquisti.js"></script>
<script src="js/misure.js"></script>
<script src="js/note.js"></script>
<script src="js/modals.js"></script>
<script src="js/actions.js"></script>
<script src="js/print.js"></script>
<script src="js/rapporto.js"></script>
<script src="js/esporta.js"></script>
<script src="js/events.js"></script>
```

## 2. Logica divisa per sezione — sezioni e funzioni (ordine dei file: utils, store, auth, render, home, modals, actions, print, events)

| Area | Funzioni / elementi | Note |
|---|---|---|
| Aiuti | `$`, `$$`, `esc`, `eurFmt`, `fmtMoney`, `round2`, `numVal`, `uid`, `todayISO`, `fmtDate` | `esc` è obbligatorio per i dati utente |
| Icone | `svgWrap`, `ICONS`, `hydrateIcons` | Icone inline, nessuna libreria |
| Memoria del dispositivo | `LS`, `state`, `LEGACY_TRIAL_KEY` | Chiavi `idesk_business_profile`, `idesk_printed`; `idesk_local_data` solo per l'avviso |
| Messaggi | `toast` | Notifiche in basso |
| Errori | `friendlyAuthError`, `friendlyError` | Traducono gli errori in italiano semplice |
| Config | `getConfig` | Legge solo `window.IDESK_DEFAULTS` |
| Dati di prova vecchi | `readLegacyTrialData`, `hasLegacyTrialData`, `downloadLegacyTrialBackup` | Avviso e backup JSON dalla schermata di accesso |
| Dati di esempio | `buildSampleData`, `sampleDataSummary`, `sampleDataCount`, `accountIsEmpty`, `SAMPLE_TABLE_KEYS` (`js/esempio.js`) | Stessa logica di `tests/dati-esempio/genera.py`; ogni riga ha `is_sample: true`; acquisti solo qui. Foto disegnate al momento: `SAMPLE_PHOTOS`, `drawSamplePhoto` (`js/esempio-foto.js`) |
| Adapter dati | `Store.*` | Unico punto di accesso ai dati (solo Supabase) |
| Schermate | `showScreen`, `hideAuthMessages`, `showAuth`, `setAuthTab`, `authError` | Login e cambio schermata |
| Ingresso | `enterCloud`, `loadAndRender` | Caricano i dati e mostrano l'app |
| Backup | `buildBackupJson`, `exportData`, `importBackupData` | Backup JSON v2 e ripristino |
| Uscita | `logout` | Sign out + reset stato |
| Auth | `handleAuthSubmit` | Login e registrazione |
| Attività | `saveBusinessName`, `updateModeUI` | Nome in stampa e badge modalità |
| PWA | `setupInstallPrompt`, `registerServiceWorker` | Installazione e cache |
| Avvio | `boot` | Chiamata in fondo al file |
| Navigazione | `showView`, `drawView`, `renderCurrentView`, `renderAll` | Nessun router; dopo un salvataggio si usa `renderCurrentView` |
| Dati in memoria (`js/store.js`) | `TABLE_STATE`, `DELETE_EFFECTS`, `putRows`, `dropRow`, `ROW_BUILDERS` | Aggiornano solo la riga toccata, con ordini ed effetti delle eliminazioni uguali al database |
| Aiuti viste | `normalizeText`, `clientById`, `clientName`, `statusBadge`, `phoneHref`, `whatsappHref`, `nextQuoteNumber`, `emptyState` | Funzioni condivise |
| Home "Oggi" (`js/home.js`) | `staleQuotes`, `todayInterventions`, `openInterventions`, `renderOtherInterventions`, `interventionAddress`, `currentToday`, `todayNowHtml`, `todayLaterItem`, `renderTodayAgenda`, `renderQuoteReminders`, `renderTodayMoney`, `renderTodayJobs`, `todaySummary`, `renderDashboard` | Agenda di oggi, interventi in ritardo e prossimi, Da sollecitare compatto, Soldi del mese, Lavori aperti |
| Rendering | `renderOnboarding`, `clientLinkParts`, `clientBookItem`, `renderClients`, `renderQuotes`, `renderJobs`, `renderSettingsInfo`, `renderSampleDataPanel`, `fillSettingsForms` | Costruiscono l'HTML; `clientLinkParts` conta preventivi/lavori collegati e dice se il cliente è eliminabile; `renderOnboarding` mostra l'invito ai dati di esempio se l'account è vuoto |
| Modali | `openModal`, `closeModal`, `askConfirm` | Focus e conferme |
| Cliente | `openClientModal`, `handleClientSubmit` | Form cliente |
| Preventivo | `fillClientSelect`, `lineTemplate`, `addLineRow`, `readQuoteLines`, `calculateTotals`, `recalcQuoteTotals`, `openQuoteModal`, `handleQuoteSubmit` | Calcoli e righe |
| Lavoro | `openJobModal`, `handleJobSubmit` | Form lavoro |
| Elenchi veloci (PRE-2, PRE-4) | `rowsOf`, `rowById`, `keepResult` (`js/utils.js`), `listPage`, `moreRowsButton`, `LONG_LISTS`, `drawSearch` (`js/render.js`) | Indici che si rifanno quando l'elenco cambia, 50 righe alla volta, ricerca con una pausa se i dati sono molti |
| Calendario del telefono | `calendarFile`, `weekInterventions` (`js/utils.js`) | File `.ics` per un intervento o una settimana |
| Sposta e ripeti | `openMoveModal`, `handleMoveSubmit`, `bindAgendaDrag` (`js/events.js`) | Nuova data o ora con la stessa durata; copie in altri giorni |
| Interventi | `openInterventionModal`, `handleInterventionSubmit`, `renderJobInterventions` | Interventi schedulati dentro un lavoro (crea/modifica/completa/riapri) |
| Schede e ricerca (`js/schede.js`) | `fillQuoteCard`, `fillJobCard`, `openAsCard`, `editCard`, `refreshOpenCards`, `openSearch`, `renderSearch` | Scheda da leggere di preventivo e lavoro nella stessa finestra del modulo; ricerca unica. Stile in `css/schede.css` |
| Agenda | `renderCalendar`, `weekLanes`, `shiftCalendarDate`, `calendarDayListHtml`, `setPageHeader` (filtri `#cal-tools` nella barra in alto) | Viste mese/settimana/giorno degli interventi |
| Pagamenti | `openPaymentModal`, `handlePaymentSubmit`, `renderPaymentList` | Finestra pagamenti del preventivo (acconti/saldo). Si leggono con `quotePayments()` (`js/utils.js`), si scrivono con `Store.savePayment()` e `Store.deletePayment()` |
| Foto lavori (`js/galleria.js`) | `openGallery`, `renderGallery`, `addJobPhotos`, `runPhotoQueue`, `openPhoto`, `showPhoto`, `savePhoto`, `sharePhotos`, `handlePhotoAction` | Riquadro Foto nella scheda del lavoro: caricamento con Riprova, filtri, schermo intero, condivisione. File in `js/media.js` |
| Conti del lavoro | `allJobAccounts` (`js/utils.js`), `jobMoneyRows` (`js/schede.js`) | Preventivato, speso, incassato e margine senza IVA, in scheda e in elenco |
| Soldi (`js/soldi.js`) | `buildMoneyRows`, `renderMoney`, `moneyMonthHead`, `showMoreMoney` (`js/render.js`), `openEntryModal`, `handleEntrySubmit` | Registro unico, filtri e totali per mese, 50 righe alla volta; entrata e spesa in due moduli a card |
| Moduli a card e allegati (`js/passaggi.js`) | `STEP_FORMS`, `showStep`, `moveStep`, `showField`, `startSteps`, `openAttachments`, `uploadAttachments` | Un passaggio alla volta in tutti i moduli (le regole di ognuno stanno accanto alla sua finestra); foto e PDF di acquisti, entrate e spese |
| Scelta del cliente (`js/scegli-cliente.js`) | `renderClientPick`, `findClients`, `recentClients`, `clientPickError`, `refreshClientPicks` | Ricerca in ogni modulo; la `<select>` nascosta tiene il valore e lancia `change` |
| Chiusura delle finestre | `leaveModal`, `hasUnsaved` (`js/modals.js`) | Chiede conferma se c'è qualcosa di non salvato |
| Note (`js/note.js`) | `renderNotes`, `renderTodayNotes`, `dueNotes`, `openNoteModal`, `handleNoteSubmit`, `handleNoteAction`; in `Store`: `saveNote`, `deleteNote` | Note con avviso: compaiono in Oggi dal giorno e ora scelti |
| Misure (`js/misure.js`) | `measuresCard`, `openMeasureModal`, `handleMeasureSubmit`, `handleMeasureAction`; in `Store`: `saveMeasure`, `deleteMeasure` | Misure di un appartamento, viste anche dai suoi lavori |
| Acquisti (`js/acquisti.js`) | `openPurchaseModal`, `handlePurchaseSubmit`, `handlePurchaseAction`; in `Store`: `savePurchase`, `deletePurchase` | Acquisto con righe e ricevuta, tutto o niente |
| Magazzino | `renderMaterials`, `openMaterialModal`, `openMovementModal` (anche da lavoro e intervento), `renderInterventionMaterials`, `handleMovementSubmit` | Materiali, giacenze e movimenti (acquisto/uso/rettifica) |
| Archivio foto (`js/media.js`) | `prepareMedia`, `uploadMedia`, `mediaUrls`, `mediaForBackup`, `restoreMedia`; in `Store`: `addMedia`, `deleteMedia`, `signMedia`, `downloadMedia`, `deleteAllFiles` | Riduce, carica e mostra foto e PDF dell'archivio privato. Ancora senza schermate |
| Indirizzi online (`js/indirizzi.js`) | `typeAddress`, `searchAddresses`, `fetchAddresses`, `photonToAddress`, `pickAddress`, `openAddress`, `checkAddress`, `splitRoad` | Vie vere da Photon per appartamento e cliente; civico in una casella sua; conferma se la via non è dell'elenco |
| Azioni | `handleAction` | Smista i `data-action` |
| Stampa | `printQuote`, `printHeadHtml` | Genera `#print-area` e chiama `window.print()` |
| Rapporto del lavoro (`js/rapporto.js`) | `printJob`, `reportVisits`, `reportCosts`, `reportPhotos` | Con o senza costi; aspetta le foto prima di stampare |
| File per Excel (`js/esporta.js`) | `CSV_TABLES`, `exportCsv`, `csvCell` | Un archivio = una voce di `CSV_TABLES` |
| Eventi | `onDocumentClick`, `onDocumentInput`, `onDocumentChange`, `bindEvents` | Delegazione eventi |

### Metodi di `Store`

| Metodo | Dati coinvolti |
|---|---|
| `loadAll()` | Tutte le tabelle (avvio e «Aggiorna i dati»), a blocchi di 1000 righe con `readTable()` |
| `writeRow()`, `saveRow()`, `deleteRow()` | Aiuti comuni a tutti i `save*`/`delete*`; `writeRow()` rifiuta la modifica se la riga è cambiata altrove (`conflictError()` in `js/utils.js`) |
| `insertRecords()` | Inserimenti a gruppi per l'importazione del backup |
| `isWriting()` | Vero se c'è una scrittura in corso: "Aggiorna" aspetta |
| `saveClient()` | `clients` |
| `deleteClient()` | `clients` + scollega `quotes`/`jobs` |
| `saveQuote()` | `quotes` |
| `deleteQuote()` | `quotes` |
| `saveJob()` | `jobs` |
| `updateJobStatus()` | `jobs.status` + `updated_at` |
| `deleteJob()` | `jobs` |
| `loadLogo()`, `saveLogo(logo)` | Logo dell'attività in `business_logos`. `moveLogo` (`js/auth.js`) lo sposta lì dai dati dell'accesso delle versioni vecchie |
| `loadSampleData()` | Inserisce 134 righe di esempio, poi 8 foto (se non si caricano, il resto resta) con `is_sample: true` (id generati in JS per i collegamenti); in caso di errore toglie solo le righe di esempio |
| `deleteSampleData()` | Elimina solo le righe con `is_sample: true`, dai figli verso i padri; lascia le righe collegate a dati veri e restituisce quante ne restano |

### Azioni (`data-action`)

| Azione | Effetto |
|---|---|
| `toggle-client` | Apre/chiude una riga della rubrica (`openClientId`): Chiama, WhatsApp, Apri la scheda |
| `new-client` / `edit-client` | Gestione cliente (modifica dalla scheda) |
| `open-client` | Apre la scheda cliente |
| `delete-client` | Elimina dalla scheda cliente se non ci sono preventivi/lavori collegati, poi torna alla rubrica |
| `new-quote` / `edit-quote` / `duplicate-quote` / `delete-quote` / `print-quote` | Gestione preventivo |
| `new-job` / `edit-job` / `duplicate-job` / `delete-job` | Gestione lavoro |
| `clear-client-search` | Azzera la ricerca clienti |
| `clear-quote-filter` / `clear-job-filter` | Azzera i filtri |
| `refresh-data` | Ricarica tutti i dati dal server (Impostazioni → I tuoi dati) |
| `load-sample-data` | Carica i dati di esempio dopo conferma implicita (pulsante disabilitato se già presenti) |
| `delete-sample-data` | Chiede conferma ed elimina i dati di esempio senza toccare i dati veri |

## 3. `css/style.css` — sezioni

| Sezione | Contenuto |
|---|---|
| Temi | `css/theme.css`: Metro è l'unico in uso; Betulla (in `:root`, anche per le pagine pubbliche) e Noce restano per il futuro, con le stesse variabili. Caratteri (`@font-face` su `fonts/`), dettagli firma. `--primary` = riempimento, `--primary-ink` = testo/icone/bordi. Unico posto dei colori |
| Tema in uso | `js/theme.js` (nel `<head>`, prima dei CSS): `THEME_ACTIVE` (`metro`) e `applyTheme(tema)`; nessuna scelta per l'utente (ADR-012) |
| Pagine pubbliche | `css/public.css`: stili di landing, Privacy, Termini e Guida/Aiuto; schermate della landing in `img/` |
| Home "Oggi" | `css/home.css`: intestazione con data, griglia della home, agenda di oggi, "Da sollecitare", "Soldi del mese" con nastro, "Lavori aperti" |
| Righe che si aprono | `rowTitle()` in `js/render.js`, `.row-open` in `css/style.css`: tutta la riga è toccabile |
| Azioni dentro le finestre | `setModalTools()` e `readyForTool()` in `js/modals.js`: `.modal-tools` in alto, `.modal-delete` in fondo; con modifiche non salvate si fermano |
| Variabili e base | Colori, tipografia, reset |
| Logo / Bottoni / Campi | Componenti riutilizzabili |
| Struttura dell'app | Layout, sidebar, main, topbar |
| Intestazioni sezioni | Titoli e azioni |
| Riepilogo | Vecchi stili delle schede numeriche (restano per le altre sezioni) |
| Badge di stato | Colori per stati preventivi/lavori |
| Clienti / Preventivi / Lavori | Rubrica `.client-book`/`.c-*`, riquadro eliminazione `.detail-danger`, schede e liste |
| Stato vuoto | Messaggi “nessun dato” |
| Impostazioni | Pannelli e righe di stato |
| Avvio / Login | Splash e schermata auth |
| Finestre (modali) | Backdrop, dialog, focus |
| Righe preventivo | Editor delle righe |
| Messaggi in basso | Toast |
| **Barra inferiore** | **Navigazione mobile: 5 voci con `+` centrale, azioni rapide sopra la barra, tendina "Altro" che sale** |
| Stampa | `#print-area` e `@media print` |
| Adattamento telefono | Breakpoint e safe-area |
| Meno animazioni | `prefers-reduce-motion` |

## 4. `service-worker.js`

| Elemento | Note |
|---|---|
| `CACHE_NAME` | Va incrementato a ogni modifica dell'app shell |
| `FILES` | Elenco dei file da salvare alla prima visita |
| `install` | Scarica tutti i file con `?v=versione`; se ne manca uno resta la versione di prima. Poi aspetta |
| `message` | `aggiorna`: attiva la versione nuova (`watchUpdates` in `js/auth.js`) |
| `activate` | Cancella le cache con numero di versione più basso |
| `fetch` | Prima la copia della propria versione, poi internet |

## 5. `supabase/schema.sql`

| Blocco | Contenuto |
|---|---|
| Tabelle | `clients`, `quotes`, `jobs` |
| Indici | Ricerca per utente e per cliente |
| RLS | Policy `*_owner_all` per ogni tabella |

Dettagli completi: [`DATA-MODEL.md`](DATA-MODEL.md).

## 7. Ricette per modifiche comuni

### Aggiungere un campo al cliente

1. Aggiungi il campo in `#client-modal` (`index.html`).
2. Compila il campo in `openClientModal()`.
3. Leggilo in `handleClientSubmit()`.
4. Aggiungilo a `ROW_BUILDERS.clients` (`js/store.js`): vale per salvataggi e importazione.
5. Mostralo nella rubrica (`clientBookItem()`) e, se serve, nella scheda (`renderClientDetail()`).
6. Nel database: `alter table public.clients add column ...;`
7. Aggiorna `supabase/schema.sql` e `docs/DATA-MODEL.md`.
8. Testa in cloud (PC e telefono); aggiorna `CHANGELOG.md`.

### Aggiungere una sezione nuova

1. Aggiungi il pulsante in `.side-nav` (`data-nav="nome"`) e la voce in
   `MENU_ITEMS` (`js/utils.js`). Sul telefono finisce da sola nella tendina
   "Altro": la barra in basso (`BOTTOM_BAR_VIEWS` in `js/render.js`) resta
   Oggi, Clienti, "+", Preventivi, Altro.
2. Aggiungi il titolo in `VIEW_TITLES`.

### Aggiungere uno stato preventivo

1. Aggiorna il vincolo `check` nella tabella `quotes` (migrazione SQL).
2. Aggiungi l'opzione nel `<select id="quote-status">`.
3. Aggiungi la classe in `statusBadge()`.
4. Aggiungi il filtro in `#quote-filters` se serve.
5. Aggiorna `DATA-MODEL.md` e testa i totali del Riepilogo.

### Cambiare un testo o uno stile

1. Modifica `index.html`, il file JS della sezione giusta (mappa qui sopra) o `css/style.css` (per i colori: `css/theme.css`, **in tutti e tre i temi**; mai colori scritti a mano in `style.css`).
2. Se cambi l'app shell, incrementa `CACHE_NAME`.
3. Aggiorna `CHANGELOG.md` (sezione `[Unreleased]`).
4. Verifica su PC e telefono.

## 8. Regole d'oro

Le regole complete, con codice e motivazione, sono in
[`STANDARD.md`](STANDARD.md). Le più usate qui:

- Tutti i dati passano da `Store` (DAT-1); dopo un salvataggio si aggiorna
solo l'elemento cambiato, non si ricarica tutto (PRE-1).
- Testo dell'utente sempre con `esc()` (SIC-5).
- Stati e valori fissi da costanti, uguali ai vincoli SQL (COD-4).
- Importi con `fmtMoney()`, date con `fmtDate()` (UI-1).
- Database: migrazione + `schema.sql` + `DATA-MODEL.md` (DAT-6).
- `CACHE_NAME` aumentato quando cambiano i file dell'app (PWA-1).
- Cloud, PC e telefono (TST-4).