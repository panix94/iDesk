# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione, dopo
> [`AGENTS.md`](AGENTS.md). La storia è in [`DIARIO.md`](DIARIO.md); i
> documenti tecnici sono indicizzati in [`docs/README.md`](docs/README.md).
> Si aggiorna **sostituendo** lo stato vecchio, senza allungarlo.

| | |
|---|---|
| **Ultimo aggiornamento** | 24 dicembre 2026 |
| **Sito online** | `idesk-v95`: orari (2.1a, 2.1b) e apertura veloce (0.8d), pubblicati il 24 dicembre 2026 |
| **Fatto** | Fase R, passi 0.1a-0.6b, 0.8a-0.8c, nuovo aspetto Metro in tutta l'app, correzioni a schede e doppi tocchi, Salva che aspetta le foto, pagine pubbliche nel nuovo aspetto; **database** 2.1a già applicato (prova e vero) |
| **Fase attuale** | Fase 2: interventi e agenda. Vedi la fila al §2 |
| **Pronti ma non online** | 2.2, 2.3, 2.4 e 2.6: finiti e provati, **in attesa della revisione finale** |
| **Dati** | Tutti **inventati**: le migrazioni possono ricreare le tabelle (vedi piano §1) |
| **Ultimi test** | 24 dicembre 2026, in locale: 196/196 sul ramo `feat/2-6-calendario-telefono`, che contiene tutta la fila |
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

### Richieste dell'utente del 24 dicembre 2026 (sera): da completare per prime

Ramo `feat/interventi-senza-inizia`, che parte da 2.6. Valgono più delle
decisioni qui sotto quando dicono altro (per esempio «Inizia → In corso»).

| N. | Richiesta | Stato |
|---|---|---|
| 1 | Niente «Inizia»: all'ora prevista l'intervento inizia da solo. L'artigiano dice «Completato» o «Saltato» (altro giorno o annullato). Annullato resta in Oggi, «Da programmare» | Scritto sul ramo, da provare e revisionare |
| 2 | Un lavoro ha **sempre** un appartamento | Da fare |
| 3 | Via la tendina «Avanzamento»: Da iniziare (nessun intervento), Programmato (almeno uno), In corso (almeno uno passato), Chiuso (a mano, dentro la scheda) | Scritto sul ramo, da provare e revisionare |
| 4 | Foto dei lavori solo dentro la scheda, mai nelle card | Da fare |
| 5 | Nella scheda lavoro: pulsante per segnare una spesa e uno per un pagamento | Da fare |
| 6 | Nella scheda lavoro: via «Chiama»; chiamata e WhatsApp accanto al nome del cliente | Da fare |
| 7 | Cliente come semplice nome con i pulsanti: niente campo bloccato né spiegazione che non si cambia | Da fare |
| 8 | Scheda e modulo del lavoro: elenco appartamenti solo se il cliente ne ha più di uno, altrimenti solo il nome | Da fare |
| 9 | Agenda: niente «Riapri» o simili sulle card; i pulsanti stanno nelle schede | Scritto sul ramo, da provare e revisionare |
| 10 | Rubrica: un preventivo con un lavoro collegato conta solo come lavoro | Da fare |
| 11 | Creando un cliente, l'indirizzo si può salvare anche come suo appartamento | Da fare |
| 12 | Ricerca indirizzi migliore e **automatica**, anche nell'indirizzo del cliente, senza «Cerca online»; deve salvare il **numero civico** (oggi si perde) | Da fare |
| 13 | «Nome appartamento» diventa «Etichetta appartamento», vuota, sotto l'indirizzo | Da fare |
| 14 | Menu laterale: nome dell'attività al posto della mail, logo al posto della lettera, via «Dati sincronizzati online» | Da fare |

| 15 | Ottimizzare il modo di lavorare per consumare **meno token di contesto** | Da fare: prima proporre come, in parole semplici |

**Da dove riprendere:** l'ultimo smoke ha ancora un controllo rosso, «Home Oggi:
interventi in ritardo e prossimi visibili»: aspettava le vecchie scritte.
La richiesta 35 su GitHub (2.4) potrebbe essere rimasta aperta: si finisce con
`sh tests/pubblica.sh` dal ramo 2.4, poi si passa a 2.6.

**Domande dell'utente, già risposte; aspettano una sua decisione:**
- Google Maps: si può, ma serve un account Google con carta e può costare.
  Consigliato il servizio gratuito (solo Photon mentre si scrive: Nominatim
  vieta la ricerca automatica).
- Pagamento in preventivo o lavoro: consigliati tutti e due, ma è lo **stesso**
  pagamento e si conta una volta.
- Pagamento sul cliente senza dire il lavoro: ha senso, «da assegnare» e poi
  diviso fra i lavori. Serve una modifica al database: passo a parte.
- Alleggerire i controlli quando lavora un modello forte: consigliato tenere
  sempre i controlli automatici e la revisione solo per soldi, dati, accessi e
  database. **Regole non cambiate**: serve un suo sì.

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

| Ramo | Commit da revisionare | Cache | Stato |
|---|---|---|---|
| `feat/2-2-agenda-a-ore` | `6482661` | v101 | **Online** |
| `feat/2-4-sposta-e-ripeti` | `d2ce97a` | v103 | Via libera; pubblicazione avviata il 24 dicembre sera: controllare su GitHub se è finita |
| `feat/2-6-calendario-telefono` | `1fa811a` | v105 | Via libera, da pubblicare dopo 2.4 |
| `feat/interventi-senza-inizia` | non pronto | v106 | Lavoro a metà: vedi le richieste qui sopra |

2.1a, 2.1b e 0.8d sono online dopo il via libera di un agente distinto da chi
ha scritto; via libera anche per 2.2, 2.4 e 2.6 sui commit indicati. L'utente ha
chiesto di completare tutto («fai tutto quello rimasto in sospeso»).
Per pubblicare: unire `main` nel ramo, riga `Revisionato:`, `sh tests/pubblica.sh`.

Difetti minori rimasti: ultime voci del diario. Dopo la fila: 2.1c, quando 2.1b
è online da un po'.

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
