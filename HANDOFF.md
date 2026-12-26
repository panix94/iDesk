# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione, dopo
> [`AGENTS.md`](AGENTS.md). La storia è in [`DIARIO.md`](DIARIO.md); i
> documenti tecnici sono indicizzati in [`docs/README.md`](docs/README.md).
> Si aggiorna **sostituendo** lo stato vecchio, senza allungarlo.

| | |
|---|---|
| **Ultimo aggiornamento** | 26 dicembre 2026 |
| **Sito online** | `idesk-v160` con le misure (richiesta di `feat/misure` lanciata a fine sessione: controllare; altrimenti è ancora `idesk-v158`). Tabella `measures` già nei due database. 26 dicembre 2026 |
| **Fatto** | Fase R, passi 0.1a-0.6b, 0.8a-0.8c, nuovo aspetto Metro in tutta l'app, correzioni a schede e doppi tocchi, Salva che aspetta le foto, pagine pubbliche nel nuovo aspetto; **database** 2.1a già applicato (prova e vero) |
| **Fase attuale** | **Fase 5** (rifiniture): 5.1 e 5.2 online, mancano 5.3 e 5.4. L’utente prova Fase 4 e novità. Vedi §2 |
| **Pronti ma non online** | `feat/note-database` (`7ca98e2`, via libera) e poi `feat/note-e-card` (via libera su `df5229f`; `a0e12fb` è da provare e revisionare) |
| **Dati** | Tutti **inventati**: le migrazioni possono ricreare le tabelle (vedi piano §1) |
| **Ultimi test** | 26 dicembre 2026 in locale: misure 242/242 (`d1cf9d2`), note e card 244/244 (`df5229f`) |
| **Rami da non usare** | `feat/0-4-salvataggi-mirati` (richiesta n. 8, chiusa: errori gravi) e gli accantonamenti Git. Si parte da `main`, tranne la Fase 4 (vedi §2) |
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

### Richieste dell'utente del 24 dicembre 2026 (sera)

Le richieste 1-14 (interventi senza «Inizia», stato del lavoro automatico,
lavoro sempre con appartamento, scheda del lavoro, rubrica, indirizzi
automatici, menu laterale) sono **finite, provate e revisionate** sul ramo
`feat/interventi-senza-inizia`. Dettagli nelle ultime voci del diario. Valgono più delle decisioni qui sotto quando dicono
altro (per esempio «Inizia → In corso»).

**Come lavorare adesso, parole dell'utente del 25 dicembre 2026:** «voglio che
adesso fai meno revisioni e pubblicazioni e ti concentri sul costruire quello ch
emanca oppure fare modifiche». Quindi: più passi di fila sullo stesso ramo, un
commit per passo con smoke locale; **una revisione e una pubblicazione sola a fine
blocco**. Vale più di «si pubblica a ogni passo» (AGENTS §7 punto 7).

**Autorizzazioni, parole dell'utente del 25 dicembre 2026:** «se lavora claude opus
allora non servono i miei si e che puoi procedere con il piano. se ti ritrovi domande
a cui serve necessariamente mia risposta (per esempio per prendere decisione perche ci
sono piu opzioni) allora mettile da parte e procedi con altri punti. se invece ti serve
si solo per autorizzare una cosa, allora ti do gia si a tutto». Vale solo per Claude
Opus e per i lavori del piano; test e revisione restano. Spese, password e dati di
artigiani veri: ci si ferma ancora (AGENTS §5).

**Regole nuove dell'utente, 25 dicembre 2026, valgono per tutta l'app:**
- «in generale voglio i form a piu card»: prima il cliente, poi se serve il lavoro, poi il
  resto. Entrate e spese in moduli separati, con campi diversi e con allegati.
- «se chiudo un form con dei dati non ancora salvati, mi deve chiedere conferma».
- «le impostazioni nel menu le voglio in alto a destra del nome iDesk».

**Domande messe da parte per l'utente:** regole più leggere e controllo delle consegne (sotto).
**Risposte del 26 dicembre 2026, chiuse:** nell'app si scrive «appartamento»; indirizzi col servizio gratuito, niente Google Maps.

**Da dove riprendere:** in quest'ordine.
1. **Foto**: chiedere all'utente se adesso si caricano. La causa era il logo dentro i dati dell'accesso: oltre 16 KB
   l'archivio risponde 400. Si sposta da solo al primo ingresso. **Mai** rimettere file o testi grandi in `user_metadata`.
   Da fare, non urgente: un limite di tempo in `saveBusinessProfile` se la scrittura del logo non risponde, e fermarsi
   se nell'attesa è cambiato l'account (diario, note del revisore).
2. **Una migrazione sola** che toglie le colonne non più usate `jobs.photos` (3.5) e
   `jobs.quote_id` (1.4, ripetendo prima la copia in `quotes.job_id`) e `quotes.payments` (4.5, **senza** ripetere
   la copia: tornerebbero i pagamenti eliminati; prima si toglie il trigger `quotes_payments_closed`), con
   `supabase/schema.sql` e `docs/DATA-MODEL.md`. Solo dopo che l'utente ha provato la Fase 4 e
   aggiornato iDesk su tutti i dispositivi: la vecchia app legge ancora quelle colonne.
3. **Fase 5**: 5.3, resta l'apertura con molti dati (37 MB in 146 richieste con le quantità di STANDARD §0): serve una copia dei
   dati sul dispositivo e scaricare solo le novità, lavoro a parte. Poi 5.4 (difetti noti).
5. **Misure**: controllare che `feat/misure` sia unita e il sito mostri `idesk-v160`. Se no: `sh tests/pubblica.sh` da quel ramo.
6. **Note con avviso ed elenchi a card**, in quest'ordine:
   a. smoke completo su `feat/note-e-card` e revisione del solo `git diff df5229f..a0e12fb`;
   b. pubblicare `feat/note-database` (unire `main`, riga `Revisionato: 7ca98e2`), poi controllare che «Migrazioni Supabase» sia verde;
   c. solo dopo `feat/note-e-card`: l'app legge la tabella all'apertura, senza non carica niente.
7. **Preventivi: nuovi passaggi e versioni.** Disegno **approvato** il 26 dicembre 2026 («acetto tutto, voglio messaggio di conferma, per
   evitare errori al tocco»), non iniziato. Vale più del «Torna indietro» deciso il 23 dicembre.
   - Via la freccia «Torna a…». Pulsanti: Bozza → Invia; Inviato → Accettato, Rifiutato, «Il cliente chiede modifiche», «Annulla preventivo»;
     Accettato → Trasforma in lavoro, «Il cliente chiede modifiche», «Annulla preventivo»; Rifiutato o Annullato → Riapri.
   - **Ogni** passaggio chiede conferma prima, anche Invia. Niente «Annulla» a tempo.
   - Stati nuovi `Annullato` (lo ritira l'artigiano) e `Sostituito`. «Variante» sparisce; «Duplica» resta e fa un preventivo indipendente.
   - «Il cliente chiede modifiche» crea una bozza compilata, versione successiva. I preventivi restano tutti e due; in elenco si vede solo
     l'ultimo con «versione 2», il precedente si apre dalla scheda. Il sostituito non si sollecita e non si accetta.
   - Idee tecniche, da verificare: colonna `quotes.replaces_id` verso la versione prima (catena in fila, un solo successore); inviando la
     nuova, quella prima se `Inviato` diventa `Sostituito`; se era `Accettato` lo diventa solo quando si accetta la nuova, altrimenti i conti
     del lavoro restano senza preventivo (**da dire all'utente**). Farlo nel database, tutto o niente.
   - **Soldi:** l'acconto sulla versione vecchia conta su quella nuova anche senza lavoro: `quotePaidElsewhere` e `save_payment` devono
     guardare tutta la catena; `create_job_from_quote` deve collegare al lavoro anche le versioni prima.
   - Attenzione: `set_updated_at` non cambia l'ora se la modifica parte da un trigger, quindi un altro dispositivo potrebbe accettare la
     versione vecchia senza conflitto; una policy di `quotes` che legge `quotes` va in ricorsione; `jobQuote`, importazione dei backup
     (elenco degli stati), `DELETE_EFFECTS`, badge e filtri vanno aggiornati. Database prima, app dopo.
4. **Dati inventati**: l'utente li vuole nel **suo** account e li carica da Impostazioni → Dati di esempio. Con la
   `idesk-v154` hanno anche acquisti e foto. Da proporre: «Nuovo cliente» direttamente dalla ricerca.

**In sospeso:**
- **Controllo «Consegne rispettate» rosso su `main`** dopo le richieste 42 e 44: non è
  l'app (test 240/240). La regola vuole un passo «fatto» per volta, ma l'unione porta su
  `main` un blocco intero. Per il futuro serve un sì dell'utente: cambiare
  `tests/regole.mjs` perché sulle unioni guardi i singoli commit. Non toccato.
- **Piano e interno**: online il 25 dicembre 2026, prima il database e poi le caselle.

**Scaletta data all'utente:** foto e Fase 1 (online) · Fase 4 (acquisti,
pagamenti a parte, guadagno del lavoro, registro Soldi) · rifiniture e velocità ·
2.1c · prima della vendita: dati del titolare, Privacy/Termini, prezzo, dominio,
piano Supabase a pagamento.

Difetti bassi annotati e non corretti: diario, ultime voci.

**Richiesta 15, meno token di contesto:** proposta fatta, aspetta un sì perché
tocca `AGENTS.md`: 1) all'inizio leggere solo `HANDOFF.md` e l'ultima voce del
diario; 2) `docs/STANDARD.md` e piano solo nelle sezioni del compito;
3) spostare le voci vecchie del diario in un archivio, senza toglierne nessuna.

**Domande dell'utente, già risposte; aspettano una sua decisione:**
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
   (fatto) `#quote-status`, `#job-status`, `#intervention-status` (`index.html`) e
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
| `feat/2-4-sposta-e-ripeti` | `d2ce97a` | v103 | **Unita a `main`** il 25 dicembre 2026 |
| `feat/2-6-calendario-telefono` | `1fa811a` | v105 | **Online** il 25 dicembre 2026 |
| `feat/interventi-senza-inizia` | `0af4c04` | v112 | **Online** il 25 dicembre 2026 |
| `feat/interno-e-piano` | `b4bb607`, via libera | v115 | **Online** il 25 dicembre 2026 |
| `feat/0-7b-archivio-foto` | `65feda3` | v116 | **Online** il 25 dicembre 2026, con la galleria |
| `feat/3-galleria-foto` | `7355ba0`, via libera | v122 | **Online** il 25 dicembre 2026 |
| `feat/1-struttura` | `7c7dd9e`, via libera | v130 | **Online** il 25 dicembre 2026 |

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
| Alla prossima revisione | Togliere DT-6, DT-7, DT-8, DT-11, DT-12, DT-15, DT-24 e DT-25 da `docs/STANDARD.md` §10 (risolti); in `AGENTS.md` e `docs/STANDARD.md` scrivere "tema Metro" al posto dei tre temi | File protetti |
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
  (ricerca indirizzo automatica con Photon).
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
- **Dati di esempio** caricabili ed eliminabili da Impostazioni o dal riquadro «Per iniziare» di Oggi con account vuoto: 120 righe inventate con `is_sample = true`, eliminate senza toccare i dati veri.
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
| Migrazioni | flusso GitHub Actions con Secrets ([`docs/ADMIN-SETUP.md`](docs/ADMIN-SETUP.md)); prima su database di prova, poi sul vero; ultima applicata: `20261226130000_logo_attivita.sql` |
| Database di prova | Progetto Supabase separato `idesk-test`; indirizzo, chiave e password solo nei Secrets GitHub (`IDESK_TEST_*`); 9 tabelle con RLS attiva |
| Cache PWA | versione in [`service-worker.js`](service-worker.js): aumentarla a ogni modifica di asset |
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
