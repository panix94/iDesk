# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione, dopo
> [`AGENTS.md`](AGENTS.md). La storia è in [`DIARIO.md`](DIARIO.md); i
> documenti tecnici sono indicizzati in [`docs/README.md`](docs/README.md).
> Si aggiorna **sostituendo** lo stato vecchio, senza allungarlo.

| | |
|---|---|
| **Ultimo aggiornamento** | 24 dicembre 2026 |
| **Sito online** | Versione `idesk-v55` |
| **Fatto** | Fase R (R.1-R.5), passi grafici 1-4, passi 0.1a-0.6a, blocchi per i lavori delicati, protezione di `main`, larghezza di Impostazioni sul telefono, solo tema Metro, collegamenti fissi, Soldi e Magazzino dentro lo schermo |
| **Fase attuale** | Fase 0, si riparte dai **lavori a metà** del §2 ([schede, piano §4](docs/PIANO-FUNZIONI.md)) |
| **Pronti ma non online** | 0.6b, 0.8a, 0.8c, 0.8b: rami **solo su questo PC**, vedi §2 «Lavori a metà» |
| **Dati** | Tutti **inventati**: le migrazioni possono ricreare le tabelle (vedi piano §1) |
| **Ultimi test** | 24 dicembre 2026: smoke 154/154 in locale sulla versione online; su GitHub gira anche la parte cloud |
| **Rami da non usare** | `feat/0-4-salvataggi-mirati` (richiesta n. 8, chiusa: errori gravi) e gli accantonamenti Git. Si parte sempre da `main` |
| **Chi lavora** | Qualsiasi modello, alla lettera secondo [AGENTS.md §7 e §8](AGENTS.md) |

---

## 1. Messaggio di ripartenza (da incollare al modello)

```text
Lavori sul progetto iDesk. Prima di tutto leggi, in quest'ordine:
AGENTS.md (il §7 "Consegne vincolanti" vale alla lettera), HANDOFF.md,
le ultime 2 voci di DIARIO.md, docs/STANDARD.md e docs/PIANO-FUNZIONI.md.
Poi esegui: git config core.hooksPath .githooks

Compito: prima i lavori numerati in HANDOFF §2, poi i passi "da fare" in
docs/PIANO-FUNZIONI.md §2, uno per volta e in ordine, esattamente come sono scritti. Le decisioni sono già prese: non
cambiarle e non aggiungere niente.

Lavora in autonomia: non sono un programmatore, non chiedermi ok tecnici.
Per i dubbi segui AGENTS §5.
Se la pubblicazione si ferma "in attesa di revisione", non aggirarla:
AGENTS §8. Dimmi in italiano semplice cosa stai per fare, poi fallo. Ogni passo: test al 100%, diario, handoff, commit e
sh tests/pubblica.sh. Se un controllo è rosso, correggi il lavoro.
Fermati a fine fase e dimmi cosa posso provare io. Chiudi con il resoconto
di AGENTS §7.
```

## 2. Prossimi passi

**Decisioni dell'utente (23 dicembre 2026), chiuse:**

1. **Collegamenti fissi, nessuna eccezione.** Si scelgono alla creazione e
   poi non si cambiano (se è sbagliato, si elimina e si rifà):
   - un **lavoro** ha un cliente preciso: non si può cambiare cliente;
   - un **intervento** ha un lavoro preciso: non si può cambiare lavoro;
   - un **appartamento** ha un cliente preciso: non si può cambiare cliente.

   Nelle finestre di modifica il collegamento si legge ma non si cambia, e
   `FIXED_LINKS` in `js/store.js` non lo manda mai al database. Vale anche
   per i passi della Fase 1 e per il database.
2. **Solo tema Metro.** Si sviluppa, si guarda e si fotografa solo Metro.
   Betulla e Noce restano nel codice ma non si rifiniscono: ci penserà
   l'utente più avanti. Vale al posto di "nei tre temi" di `AGENTS.md` e del
   piano. I controlli automatici sui temi già esistenti restano.
3. **Un preventivo si trasforma in lavoro: importante, non va mai persa.**
   Oggi c'è già (`create-job-from-quote` in `js/actions.js`): crea il lavoro
   con cliente, appartamento e note del preventivo, una volta sola.
   Un preventivo può esistere da solo; con il passo 1.4 del piano arriva il
   pulsante ben visibile "Trasforma in lavoro".
4. **Stati solo con una procedura, mai a mano da un elenco a tendina.** Vale
   per lavori, interventi, preventivi e ogni stato futuro. Da togliere:
   `#quote-status`, `#job-status`, `#intervention-status` (`index.html`) e
   `data-job-status` nell'elenco lavori (`js/render.js`). Si fa nel passo 1.3.
   **Procedura confermata dall'utente:**
   - preventivo: `Bozza` → "Invia" → `Inviato` → "Accettato" o "Rifiutato";
   - intervento: `Programmato` → "Inizia" → `In corso` → "Completa" →
     `Completato`; oppure "Annulla intervento";
   - lavoro: segue da solo preventivi e interventi; "Lavoro finito" lo
     completa, il saldo lo chiude;
   - errore di tocco: "Torna indietro" di un solo passaggio, con conferma.

### Nuovo aspetto e schermate nuove

- Ramo `feat/nuovo-aspetto` (cache `idesk-v59`, codice in `bed6757`): **non
  online**. L'utente ha approvato («ok vai avanti e pubblica quando è pronto»)
  e un revisore distinto ha dato il via su `bed6757`, **a condizione che lo
  smoke sia al 100%**. L'ultimo giro si è interrotto a 133 controlli nella
  prova «Tasto indietro: chiude il modulo…» (dettagli nel diario).
  **Da fare:** capire se è la prova o l'app (`addBackSteps`, `dropBackSteps` in
  `js/events.js`); smoke al 100% più di una volta; se il codice cambia, nuova
  revisione; altrimenti commit `chore: revisione superata` con la riga
  `Revisionato:` su `bed6757` e `sh tests/pubblica.sh`. I rami qui sotto vanno
  poi allineati a `main`, cache compresa.
- Ramo `feat/schermate-nuove` (`8949ba8`, solo su questo PC, **non online**):
  Oggi, scheda preventivo, scheda lavoro, agenda a ore e Cerca, scelti
  dall'utente il 24 dicembre 2026. Codice finito, smoke locale 162/162, foto
  guardate. **Da fare:** unirci `main` (conflitti probabili in `js/modals.js`,
  `js/events.js`, `tests/smoke.mjs`, cache da portare a `idesk-v60`), rifare lo
  smoke, voce nel diario, revisione (AGENTS §8), pubblicare. Il ramo è aperto
  anche in una cartella temporanea: se Git rifiuta di usarlo, `git worktree list`
  e poi `git worktree remove` di quella cartella (è tutto nel commit).
- Sul computer più smoke insieme rallentano molto: due alla volta, ognuno con
  un profilo Chrome **nuovo**; un profilo già collegato fallisce al login.
- Restano in Betulla le pagine pubbliche (landing, aiuto, privacy, termini).
- **Chiesto e approvato dall'utente il 24 dicembre 2026** («ok fai tutto questo
  e fallo nell ordine che ritieni opportuno»). Ordine scelto, un passo per volta:
  1. pubblicare i due rami qui sopra;
  2. lavori a metà: 0.8a, 0.8c, 0.8b, poi 0.6b (senza rete, modifiche da due
     dispositivi);
  3. moduli da leggere e modificare, calendari, inserimento degli orari, con
     ora di inizio e di **fine** degli interventi (passo 2.1);
  4. archivio privato dei file (0.7a, 0.7b), poi galleria foto (Fase 3);
  5. rubrica e scheda cliente (Fase 1), numeri dei preventivi dal database;
  6. fornitori, scontrini e **fatture ricevute** con salvataggio tutto o
     niente, magazzino, pagamenti in tabella propria, conti del lavoro (Fase 4);
  7. velocità con molti dati (caricare un po' alla volta) e prova di ripristino
     dei backup.
- **Fatture: per ora solo quelle ricevute dai fornitori**; iDesk non ne emette.
- Il piano Supabase a pagamento **non** è approvato: prima dire il prezzo.

### Lavori a metà (24 dicembre 2026)

Nessuno di questi è online. Si riprende dal ramo, non si riscrive da capo.
Sono tutti **delicati** (AGENTS §8): dopo le correzioni serve la revisione.

| Ramo | Stato |
|---|---|
| `feat/0-6b-modificato-altrove` (`8d8ead9`) | Smoke 159/159. Revisione: **da correggere**, punto A |
| `feat/0-8a-libreria-bloccata` (`d23d038`) | Smoke 156/156. Revisione: **da correggere**, punti B e C |
| `feat/0-8c-password-8` (parte da 0.8a) | Smoke 158/158. **Non revisionato** |
| `feat/0-8b-pagina-protetta` (parte da 0.8c) | Smoke 159/159. **Non revisionato** |

**A. Correggere 0.6b.** `writeRow` (`js/store.js`) confronta la data
`updated_at` presente in memoria al salvataggio, non quella di quando si è
aperta la finestra. Se i dati si ricaricano a finestra aperta, si sovrascrive
ancora in silenzio. Due casi riprodotti: "Aggiorna i dati" con finestra
aperta; `reopenJob` mentre è aperta la finestra del lavoro (si perdono nota e
foto messe dal telefono). Correzione consigliata dal revisore: ricordare
`updated_at` all'apertura, metterlo nel record e usarlo in `writeRow`; vale
per cliente, appartamento, preventivo, lavoro, movimento di soldi, materiale,
voce di listino e intervento. Dopo un `reopenJob` riuscito la data ricordata
della finestra del lavoro va aggiornata, altrimenti esce un falso avviso, ma
solo se la riga non era cambiata altrove. Due controlli nuovi, uno per caso.

**B. Correggere 0.8a, il più grave.** Ora l'app si apre senza rete, ma chi è
già entrato la vede **vuota**, come se avesse perso tutto, e il prossimo
numero di preventivo riparte da 001. Causa: `enterCloud` (`js/auth.js`)
disegna l'app anche se il primo `Store.loadAll()` fallisce. Correzione
consigliata: in quel caso non mostrare l'app, ma un avviso fisso ("Sei
offline: i tuoi dati sono al sicuro online") con il pulsante "Riprova".
Controllo nuovo: sessione attiva e caricamento fallito.

**C. 0.8a, minore.** Nel `service-worker.js` salvare la libreria con
`new Request(LIBRARY, { integrity })`, così una copia rovinata non si installa.

**Ordine di pubblicazione**

1. 0.8a corretto, poi 0.8c, poi 0.8b: una richiesta per passo. Dopo aver
   corretto 0.8a si uniscono le correzioni nei due rami successivi.
2. 0.6b corretto. La migrazione 0.6a che gli serve è già applicata al
   database di prova e a quello vero (24 dicembre 2026).

I rami 0.6 e 0.8 usano gli stessi numeri di cache e toccano gli stessi
documenti: chi arriva secondo unisce `main`, tiene la parte `LIBRARY` del
service worker, alza `CACHE_NAME` e conserva tutte le voci del diario.

| Ordine | Cosa | Note |
|---|---|---|
| 1 | Lavori a metà qui sopra: B e C, poi A | Le correzioni può scriverle qualsiasi modello; la revisione la fa un modello forte che non le ha scritte |
| 2 | Passi **0.7a** e **0.7b** (archivio foto) | Non iniziati. Schede nel [piano §4](docs/PIANO-FUNZIONI.md). Delicati, con migrazione |
| 3 | **Fasi 1-5**: cliente → immobile → lavoro, agenda, foto, acquisti con ricevute | A fine fase l'utente prova |
| Alla prossima revisione | Togliere DT-7, DT-8, DT-24 e DT-25 da `docs/STANDARD.md` §10 (risolti); in `AGENTS.md` e `docs/STANDARD.md` scrivere "tema Metro" al posto dei tre temi | File protetti |
| Da confermare | Idee di una bozza "0.9": durata base 4 ore, "svolto / non svolto", storico interventi nel lavoro, calendario che si apre sulla settimana | **Non svilupparle** finché l'utente non le chiede |
| Annotazioni dei revisori | Il passo 1.2 prevede un trigger su `jobs.client_id`: attenzione a `pg_trigger_depth()` in `set_updated_at()` (0.6a). Il cliente di un preventivo si può cambiare anche dopo averne creato il lavoro: i due possono non coincidere. Il campo «Ora» (`type="time"`) non ha lo stile comune (`css/style.css`) | Fatti osservati, nessun lavoro deciso |
| Prima della vendita | Testi Privacy/Termini definitivi, email assistenza, prezzo, piano Supabase a pagamento (backup), conferma che i dati non sono più inventati | Vedi [`SECURITY.md`](SECURITY.md) §8 |

## 3. Cosa c'è oggi

PWA per artigiani in HTML, CSS e JavaScript puri, dati su Supabase.
PC con menu laterale, telefono con barra in basso a 5 voci (Oggi,
Clienti, "+" centrale per le azioni rapide, Preventivi, Altro) e tendina
"Altro" che sale sopra la barra senza spostarla.

- **Clienti** in rubrica alfabetica: tocca un nome per Chiama, WhatsApp
  (primo telefono) e Apri la scheda; nella scheda ci sono più telefoni,
  email, appartamenti, modifica e in fondo l'eliminazione (bloccata se
  ci sono preventivi o lavori collegati); **immobili** collegabili
  (ricerca indirizzo OpenStreetMap/Photon).
- **Preventivi** con righe e IVA, stati, stampa/PDF, duplicazione,
  pagamenti, sollecito WhatsApp, conversione in lavoro.
- **Lavori** con stato, foto (max 6, dentro la riga), costi; **interventi**
  programmati e **calendario** mese/settimana/giorno.
- **Soldi** (entrate/spese), **Magazzino** (materiali e movimenti),
  **Listino**, **Oggi** (schermata principale: agenda di oggi con
  "Portami lì"/"Chiama"/"Inizia-Completa", "Da sollecitare", "Soldi del
  mese" col nastro, "Lavori aperti", checklist primi passi).
- **Aspetto**: solo Metro per tutti; Betulla e Noce restano nel codice
  ([ADR-012](docs/DECISIONS.md)); caratteri in `fonts/`.
- Backup JSON v2 e CSV, importazione backup (conservano il segno di esempio), eliminazione account.
- **Dati di esempio** caricabili ed eliminabili da Impostazioni o dal riquadro «Per iniziare» di Oggi con account vuoto: 113 righe inventate con `is_sample = true`, eliminate senza toccare i dati veri.
- **Oggi** mostra anche interventi in ritardo e prossimi; su PC i pulsanti
  "Nuovo preventivo / cliente / lavoro".
- **Dati solo nel cloud** (Supabase): la vecchia Prova locale è tolta; chi ha ancora dati di prova nel browser può scaricare un backup JSON dalla schermata di accesso e importarlo dopo l'accesso.

## 4. Regole e difetti

- Procedimento obbligatorio: [`AGENTS.md`](AGENTS.md) (7 passi, divieti).
- Regole tecniche con codici `SIC`, `DAT`, `PRE`, `COD`, `PWA`, `UI`,
  `TST`, `PUB`: [`docs/STANDARD.md`](docs/STANDARD.md).
- **Difetti noti** DT-4…DT-25 in [`docs/STANDARD.md`](docs/STANDARD.md) §10:
  si correggono solo con il loro passo, mai di nascosto.
- Autocontrollo prima del commit: [`CONTRIBUTING.md`](CONTRIBUTING.md) §6.

## 5. Dati tecnici

| Voce | Valore |
|---|---|
| Sito online | https://panix94.github.io/iDesk/ |
| Repository | https://github.com/panix94/iDesk (pubblico) |
| Database | Supabase, progetto `brnmxombgeaxcdtubfcr`; collegamento in [`js/config.js`](js/config.js) (solo chiave pubblica) |
| Pubblicazione | `sh tests/pubblica.sh` → controlli verdi → `main` → GitHub Pages |
| Protezione di `main` | Attiva su GitHub dal 23 dicembre 2026, anche per l'amministratore: solo richieste con i tre controlli verdi, niente push diretto, forzato o cancellazione |
| Controlli automatici | sintassi, guardia cache (`css/`, `js/`, `fonts/`, `index.html`, `manifest.json`, `icons/`), smoke test in Chrome con parte cloud sul database di prova e un test alla volta ([`checks.yml`](.github/workflows/checks.yml)) |
| Migrazioni | flusso GitHub Actions con Secrets ([`docs/ADMIN-SETUP.md`](docs/ADMIN-SETUP.md)); prima su database di prova, poi sul vero; ultima: `20261224100000_updated_at.sql` |
| Database di prova | Progetto Supabase separato `idesk-test`; indirizzo, chiave e password solo nei Secrets GitHub (`IDESK_TEST_*`); 9 tabelle con RLS attiva |
| Cache PWA | `idesk-v55` in [`service-worker.js`](service-worker.js): aumentarla a ogni modifica di asset |
| Dati inventati | [`js/esempio.js`](js/esempio.js) (stessa logica di [`tests/dati-esempio/genera.py`](tests/dati-esempio/genera.py), senza foto) |
| Riferimento grafico | [`docs/prove-grafiche.html`](docs/prove-grafiche.html) (schermata "Oggi", rubrica, barra con "Nuovo") |

## 6. Come provare

- **In locale:** `python -m http.server 8765` nella cartella, poi
  http://127.0.0.1:8765/
- **Smoke test:** Chrome in debug remoto + `node tests/smoke.mjs`
  ([`tests/README.md`](tests/README.md)). Deve dare 100%.
- **Dati inventati:** genera il file e importalo da Impostazioni.

## 7. Vincoli

- Solo HTML, CSS e JavaScript; Supabase via CDN; nessun sistema di build.
- Percorsi relativi (GitHub Pages).
- PC: menu laterale. Telefono: barra in basso e pulsanti grandi.
- Solo chiave pubblica Supabase; mai `service_role`.
- `HANDOFF.md` e `DIARIO.md` sono pubblici: niente password, email o dati personali.

## 8. Domande aperte

- Nome e dominio definitivi ("iDesk" ricorda Apple e non dice "artigiano").
- Prezzo definitivo, assistenza, budget (legale, dominio, piano Supabase).
- Altre in [`PIANO-PRODOTTO.md`](PIANO-PRODOTTO.md) §13.
