# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione, dopo
> [`AGENTS.md`](AGENTS.md). La storia è in [`DIARIO.md`](DIARIO.md); i
> documenti tecnici sono indicizzati in [`docs/README.md`](docs/README.md).
> Si aggiorna **sostituendo** lo stato vecchio, senza allungarlo.

| | |
|---|---|
| **Ultimo aggiornamento** | 24 dicembre 2026 |
| **Sito online** | `idesk-v87` (pubblicata e raggiungibile il 24 dicembre 2026; le quattro aperture di prova sulla v87 non sono state fatte) |
| **Fatto** | Fase R, passi 0.1a-0.6b, 0.8a-0.8c, nuovo aspetto Metro in tutta l'app, correzioni a schede e doppi tocchi, Salva che aspetta le foto, pagine pubbliche nel nuovo aspetto; **database** 2.1a già applicato (prova e vero) |
| **Fase attuale** | Fase 2: interventi e agenda. Vedi la fila al §2 |
| **Pronti ma non online** | 2.1a e 2.1b (via libera), 0.8d, 2.2 e 2.3 (da correggere), 2.4 (a metà) |
| **Dati** | Tutti **inventati**: le migrazioni possono ricreare le tabelle (vedi piano §1) |
| **Ultimi test** | 24 dicembre 2026, in locale: 185/185 su 2.1b (`1035dcc`), 186/186 su 0.8d (`8632967`), 188/188 su 2.2-2.3 (`59fb0e8`) |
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

**Fila dei rami** (24 dicembre 2026, sera). Tutti su GitHub. Ogni ramo contiene
quelli sopra: si correggono, si revisionano e si pubblicano **in quest'ordine**.

| Ramo | Sha | Cache | Stato |
|---|---|---|---|
| `feat/2-1a-orari-database` | `2365444` | v87 | **Via libera.** Migrazioni già applicate al database di prova e al vero. Da pubblicare |
| `feat/2-1b-orari-app` | `1035dcc` | v89 | **Via libera**, smoke 185/185. Da pubblicare |
| `feat/0-8d-apertura-veloce` | `8632967` | v90 | Revisione incompleta, **da correggere** (sotto) |
| `feat/2-2-agenda-a-ore` | `59fb0e8` | v92 | Passi 2.2 e 2.3. Revisione incompleta, **da correggere** (sotto) |
| `feat/2-4-sposta-e-ripeti` | `bb33f0d` | v93 | **A metà**, controllo nuovo rosso (sotto) |

Prima di ogni pubblicazione si unisce `main` nel ramo. La riga `Revisionato:`
vale solo per gli sha con il via libera qui sopra: parole dell'utente
«quando sono verdi pubblica tutto», «nessun artigiano lo usa ancora, vai avanti».

**0.8d, da correggere** (`service-worker.js`, `js/auth.js`):
1. `activate` cancella anche la copia di una versione **più nuova** che si sta
   scaricando: cancellare solo quelle con numero più basso. Con controllo nuovo.
2. Le pagine pubbliche ora si aprono dalla copia salvata: se cambiano senza
   aumentare `CACHE_NAME` restano vecchie. `checks.yml` è protetto: mettere il
   controllo nello smoke o chiedere all'utente.
3. Da provare: avviso perso se lo scaricamento è già partito quando la pagina si
   apre (seguire subito `registration.installing`); Aggiorna durante
   l'importazione di un backup o un salvataggio; ricarica in ritardo.
4. Mai provati: due finestre insieme, `#access_token`, pagine pubbliche, CSP e
   integrità con il nuovo service worker.

**2.2 e 2.3, da correggere** (`js/render.js`, `css/schede.css`):
1. PC, vista Giorno: con 3-4 interventi insieme il titolo sparisce (0 px a
   960 px). Nascondere i pulsanti da 3 affiancati in su anche su PC.
2. Entrando in Agenda da un'altra schermata non si scorre al primo intervento:
   `showView` riporta la pagina in cima dopo il disegno.
3. Da provare per primo: un clic vero su «Inizia» nel giorno ha lasciato lo stato
   «Programmato» nella prova del revisore; può essere il suo script.
4. Minori: molti affiancati sul telefono; sotto l'ora, su PC, niente orario nel
   riquadro. Mai provati dal revisore: mese, settimana e quasi tutto il 2.3.

**2.4, come riprendere:** scritti `openMoveModal`, `handleMoveSubmit` (`js/modals.js`),
`bindAgendaDrag` (`js/events.js`), `movedIntervention` (`js/utils.js`),
`Store.repeatIntervention`. Il controllo si ferma su «manca Sposta nella scheda»:
al modulo dell'intervento in `index.html` manca `<div class="modal-tools" hidden></div>`,
come negli altri moduli. Poi: far passare il controllo, provare il
trascinamento, foto, documenti, riga del piano. Dopo: 2.6 (`.ics`) e 2.1c, solo
quando 2.1b è online da un po'.

- Se `git worktree list` mostra cartelle che non esistono più: `git worktree prune`.
- Sul computer al massimo due smoke insieme, ognuno con un profilo Chrome
  **nuovo**, da chiudere a fine giro, e un server Node (non `http.server`).
- Pagine pubbliche: nome del titolare, partita IVA ed email di assistenza sono
  ancora tra parentesi quadre; li deve dare l'utente. Le schermate in `img/` si
  rifanno quando cambia l'aspetto dell'app.
- Annotati e non corretti: velocità con più di 1000 preventivi; avviso di
  conflitto ripetuto; giacenza del magazzino con due dispositivi (DT-10).
- **Chiesto e approvato dall'utente il 24 dicembre 2026** («ok fai tutto questo
  e fallo nell ordine che ritieni opportuno»). Ordine scelto, un passo per volta:
  1. pubblicare i primi due rami della fila;
  2. poi 0.8a, 0.8c, 0.8b e 0.6b (senza rete, modifiche da due dispositivi);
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

| Ordine | Cosa | Note |
|---|---|---|
| 1 | La fila di rami qui sopra | La revisione la fa un modello forte che non ha scritto il codice |
| 2 | Passi **0.7a** e **0.7b** (archivio foto) | Non iniziati. Schede nel [piano §4](docs/PIANO-FUNZIONI.md). Delicati, con migrazione |
| 3 | **Fasi 1-5**: cliente → immobile → lavoro, agenda, foto, acquisti con ricevute | A fine fase l'utente prova |
| Alla prossima revisione | Togliere DT-6, DT-7, DT-8, DT-12, DT-15, DT-24 e DT-25 da `docs/STANDARD.md` §10 (risolti); in `AGENTS.md` e `docs/STANDARD.md` scrivere "tema Metro" al posto dei tre temi | File protetti |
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
| Migrazioni | flusso GitHub Actions con Secrets ([`docs/ADMIN-SETUP.md`](docs/ADMIN-SETUP.md)); prima su database di prova, poi sul vero; ultima applicata: `20261224180100_orario_inizio_valido.sql` |
| Database di prova | Progetto Supabase separato `idesk-test`; indirizzo, chiave e password solo nei Secrets GitHub (`IDESK_TEST_*`); 9 tabelle con RLS attiva |
| Cache PWA | `idesk-v87` in [`service-worker.js`](service-worker.js): aumentarla a ogni modifica di asset |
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
