# Piano delle funzioni — iDesk 2

> Riorganizzazione delle funzioni decisa dall'utente il 16 dicembre 2026
> ([ADR-013](DECISIONS.md)). Si esegue **un passo alla volta**, con il
> procedimento in 7 passi di [`AGENTS.md`](../AGENTS.md) e le regole di
> [`STANDARD.md`](STANDARD.md).
>
> **Come usarlo:** prendi il primo passo con stato "da fare" nella tabella
> §2, leggi solo la sua sezione, scrivi il piano dei file e procedi
> (AGENTS §5). A passo finito: segna la data
> in §2, scrivi il diario, aggiorna HANDOFF.

---

## 1. L'idea

Il **lavoro** è il centro di tutto. Ogni cosa che l'artigiano fa o spende
si attacca a un lavoro, e ogni lavoro sta in un immobile di un cliente.

```
Cliente
 └─ Immobile (appartamento, negozio, ufficio, struttura, altro)
     └─ Lavoro ──┬─ Preventivi (uno o più; uno accettato fa partire il lavoro)
                 ├─ Interventi in agenda (data, ora inizio e fine) ── foto
                 ├─ Galleria foto (prima / durante / dopo)
                 ├─ Righe di acquisto assegnate (costi veri)
                 ├─ Materiali presi dal magazzino (costi veri)
                 └─ Pagamenti ricevuti
Acquisto (ricevuta del fornitore, foto o PDF)
 └─ Righe: ognuna va al MAGAZZINO (scorta), a UN LAVORO o a SPESE GENERALI
```

Per ogni lavoro l'app mostra: **preventivato, speso, incassato, margine**.

### Decisioni dell'utente (16 dicembre 2026)

| Tema | Decisione |
|---|---|
| Preventivi | **Possono esistere da soli**, per un cliente. Quando sono accettati, **"Trasforma in lavoro"** crea il lavoro collegato. Un lavoro può avere uno o più preventivi (deciso il 23 dicembre 2026) |
| Prova locale | **Tolta**, sostituita da registrazione gratuita + "Carica dati di esempio" nel proprio account |
| Acquisti su più lavori | **Riga per riga**: ogni riga della ricevuta ha la sua destinazione |
| Squadra | **Solo l'artigiano** per ora; campo libero "chi" sugli interventi per il futuro |
| Dati attuali | **Tutti inventati.** Le migrazioni possono cancellare o ricreare tabelle; dopo ogni cambio di struttura si aggiorna `tests/dati-esempio/genera.py` e si reimportano i dati inventati. Questa libertà vale **solo finché non ci sono clienti veri**: l'utente lo confermerà prima della vendita |

---

## 2. Passi e stato

| Passo | Titolo | Stato |
|---|---|---|
| **R** | Riscaldamento: correzioni visibili piccole | fatto (17 dicembre 2026) |
| R.1 | Punto delle migliaia negli importi (DT-1) | fatto (16 dicembre 2026) |
| R.2 | Promemoria preventivi: testo attaccato e riga stretta sul telefono (DT-2) | fatto (16 dicembre 2026) |
| R.3 | Pulsante "+" che copre le schede sul telefono (DT-3) | fatto (17 dicembre 2026) |
| R.4 | Calendario mese che esce dallo schermo su PC (DT-22) | fatto (17 dicembre 2026) |
| R.5 | Testo attaccato nel dettaglio del giorno (DT-23) | fatto (17 dicembre 2026) |
| **0** | Fondamenta | da fare |
| 0.1a | Database di prova: struttura, e prova prima del vero | fatto (22 dicembre 2026) |
| 0.1b | Smoke test anche sul database di prova | fatto (23 dicembre 2026) |
| 0.1c | Controlli GitHub con il database di prova | fatto (23 dicembre 2026) |
| 0.2 | Togliere la Prova locale | fatto (23 dicembre 2026) |
| 0.3 | "Carica dati di esempio" nell'account | fatto (23 dicembre 2026) |
| 0.4 | Salvataggi mirati, niente ricarica completa (DT-7, DT-24) | fatto (23 dicembre 2026) |
| 0.5 | Via il codice di ripiego per colonne mancanti (DT-8) | fatto (23 dicembre 2026) |
| 0.6a | `updated_at` su tutte le tabelle modificabili: solo database (DT-12) | fatto (24 dicembre 2026) |
| 0.6b | Avviso "modificato altrove" nei salvataggi (DT-12) | fatto (24 dicembre 2026) |
| 0.7a | Archivio file: bucket, regole di accesso e tabella `media` | fatto (24 dicembre 2026) |
| 0.7b | Funzioni comuni per ridurre, caricare e mostrare i file | fatto |
| 0.8a | Libreria Supabase a versione bloccata e disponibile offline (DT-6) | fatto (24 dicembre 2026) |
| 0.8b | Content-Security-Policy (DT-15) | fatto (24 dicembre 2026) |
| 0.8c | Password minima di 8 caratteri (DT-15) | fatto (24 dicembre 2026) |
| 0.8d | Apertura veloce dalla copia salvata e avviso "Nuova versione disponibile" (PWA-3) | fatto (24 dicembre 2026) |
| **1** | Struttura cliente → immobile → lavoro → preventivi | fatto (25 dicembre 2026) |
| 1.1 | Tipo, referente sul posto e note di accesso dell'appartamento | fatto (25 dicembre 2026) |
| 1.2 | Lavoro sempre con un appartamento, collegamenti fissi anche nel database | fatto (25 dicembre 2026) |
| 1.3 | Stato del preventivo solo a passaggi (gli stati del lavoro sono quelli chiesti dall'utente il 24 dicembre 2026) | fatto (25 dicembre 2026) |
| 1.4 | Preventivo che diventa lavoro, più preventivi per lavoro | fatto (25 dicembre 2026) |
| 1.5 | Numeri dei preventivi dal database, mai doppi (DT-11) | fatto (25 dicembre 2026) |
| 1.6 | Schede cliente, appartamento e lavoro collegate, ricerca unica | fatto (25 dicembre 2026) |
| **2** | Interventi e agenda | da fare |
| 2.1a | Orari veri degli interventi: solo database | fatto (24 dicembre 2026) |
| 2.1b | Inizio, fine, tutto il giorno e assegnato nell'app e in agenda | fatto (24 dicembre 2026) |
| 2.1c | Via la vecchia colonna `time` | da fare |
| 2.2 | Giorno e settimana a ore, mese con pallini colorati | fatto (24 dicembre 2026) |
| 2.3 | Avviso di sovrapposizione | fatto (24 dicembre 2026) |
| 2.4 | Sposta (mouse o finestra) e "Ripeti nei giorni…" | fatto (24 dicembre 2026) |
| 2.6 | Aggiungi al calendario del telefono (file `.ics`) | fatto (24 dicembre 2026) |
| **3** | Foto e galleria | in corso: 3.1-3.4 online dal 25 dicembre 2026; resta 3.5, togliere la colonna `jobs.photos` |
<<<<<<< HEAD
| **4** | Acquisti, ricevute, magazzino e soldi del lavoro | 4.1-4.7 scritti il 25 e 26 dicembre 2026, non online: da revisionare |
| **5** | Rifiniture | in corso |
| 5.1 | Rapporto del lavoro stampabile, con o senza costi, con le foto | fatto (26 dicembre 2026) |
| 5.2 | File per Excel di ogni archivio | fatto (26 dicembre 2026) |
| 5.3 | Tempi con i dati di riferimento (STANDARD §0) | da fare |
| 5.4 | Difetti noti rimasti (STANDARD §10) | da fare |
=======
| **4** | Acquisti, ricevute, magazzino e soldi del lavoro | fatto: 4.1-4.7 online dal 26 dicembre 2026 (`idesk-v141`) |
| **5** | Rifiniture | da fare |
>>>>>>> origin/main

Un passo = un commit verificato (smoke test al 100% con un controllo
nuovo, foto nei tre temi se si vede). Si pubblica a fine di ogni passo
con `sh tests/pubblica.sh`.

---

## 3. Riscaldamento (R.1–R.5)

**Perché prima:** sono difetti che l'artigiano vede subito, piccoli e
sicuri: servono a prendere confidenza con il codice e con il procedimento
prima delle fasi grosse. Nessuno tocca il database.

| Passo | Dove guardare | Cosa deve succedere | Controllo nello smoke test |
|---|---|---|---|
| R.1 | `fmtMoney` in `js/utils.js` | `1.000,00 €`, `27.577,20 €`, `0,00 €`, `-5,00 €` | `fmtMoney(1000) === '1.000,00 €'` (attenzione allo spazio speciale prima di €: confrontare dopo aver sostituito ` ` con spazio) |
| R.2 | promemoria in `js/render.js` (cerca "Preventivi in attesa di risposta") e CSS `.reminder-box` | nome e numero separati; sul telefono a 360 px il pulsante "Sollecita" intero, la riga leggibile | testo della riga contiene "Laura Bianchi" seguito da separatore, non "BianchiN." |
| R.3 | `.fab-quick` / `.quick-wrap` in `css/style.css` | sul telefono le viste hanno spazio in fondo: l'ultima scheda si legge tutta sopra la barra e il "+" | a 390×844, scorrendo in fondo, l'ultimo pulsante dell'ultima scheda non è sotto il "+" (confronto dei `getBoundingClientRect`) |
| R.4 | vista mese del calendario (`renderCalendar` in `js/render.js`, CSS `.cal-`) | a 1366 px le 7 colonne stanno nello schermo; i titoli lunghi si accorciano con "…" | larghezza della griglia ≤ larghezza del contenitore |
| R.5 | dettaglio del giorno del calendario | titolo intervento e nome lavoro separati | il testo non contiene titolo e lavoro attaccati |

Dati per provare: importare il file generato da
`python tests/dati-esempio/genera.py dati.json` (contiene i casi che
mostrano i difetti).

---

## 4. Fase 0 — Fondamenta

**Perché:** le fasi successive aggiungono foto, ricevute e molte tabelle.
Con le fondamenta di oggi diventerebbero lente e fragili. L'artigiano vede
solo un'app più veloce.

**0.1 — Database di prova separato.** Due progetti Supabase distinti:

| | Vero (artigiani) | Prova (`idesk-test`) |
|---|---|---|
| Chi lo usa | solo il sito pubblicato | solo i test automatici |
| Collegamento | `js/config.js` | Secrets `IDESK_TEST_URL`, `IDESK_TEST_KEY` |
| Dati | degli utenti | utenti finti, cancellati a fine test |

Decisioni chiuse (non si reinterpretano, AGENTS §7):
- Nessun indirizzo o chiave di prova nel codice dell'app: `js/config.js`
  **non si tocca**. È lo smoke test a sostituire i valori nel suo browser.
- I test non scrivono **mai** sul progetto vero: se l'indirizzo è vuoto o
  contiene `brnmxombgeaxcdtubfcr`, il test si ferma con errore prima di
  qualsiasi accesso.
- Ogni cambio di struttura passa **prima** dalla prova, e arriva al
  database vero solo se lì è riuscito.
- Mai chiavi `service_role`; mai chiedere chiavi o password in chat.
- La Prova locale resta com'è: si toglie solo nel passo 0.2.

**Accessi: li prepara l'agente dentro 0.1a**, con `SUPABASE_ACCESS_TOKEN`
già presente su GitHub (il flusso `supabase-auth-urls.yml` mostra come si usa):
1. Su `idesk-test` spegne la conferma email (`mailer_autoconfirm: true` in
   `config/auth`). Solo lì, **mai** sul progetto vero.
2. Password del database: prova prima il collegamento della CLI con il solo
   token. Se non basta, chiede all'utente **una cosa sola**: creare il
   Secret `IDESK_TEST_DB_PASSWORD`, guidandolo clic per clic.

**0.1a — Struttura del database di prova.** File:
`.github/workflows/supabase-migrate.yml` (approvato dall'utente con
questo piano), `docs/ADMIN-SETUP.md`.
- Nuovo lavoro `prova`, prima di `migrate`; `migrate` riceve `needs: prova`.
- Il codice del progetto si ricava da `IDESK_TEST_URL`; se è vuoto o uguale
  a quello vero, errore. Il token è `SUPABASE_ACCESS_TOKEN`, già presente.
- Attenzione: le migrazioni **non** creano le tabelle di base (`clients`,
  `quotes`, `jobs`), che stanno solo in `supabase/schema.sql`. Se il
  database di prova è vuoto si applica prima `schema.sql`, poi le
  migrazioni. Non modificare le migrazioni esistenti e non aggiungerne una
  di base: partirebbe anche sul database vero.
- **Finito quando:** il flusso, lanciato a mano, è verde due volte di fila;
  il database di prova ha le 9 tabelle, tutte con RLS attiva; su quello
  vero non è cambiato niente.

**0.1b — Smoke test sul database di prova.** File: `tests/smoke.mjs`,
`tests/README.md`, `docs/TESTING.md`.
- I controlli attuali in Prova locale restano **tutti**. Si aggiunge una
  parte "cloud", che parte solo se ci sono le due variabili d'ambiente;
  altrimenti scrive "parte cloud saltata", mai "superata".
- Sostituzione dei valori: `Page.addScriptToEvaluateOnNewDocument`, prima
  che `js/config.js` venga letto.
- Due utenti finti con email e password casuali create sul momento e mai
  stampate. Controlli: registrazione, accesso, salvataggio e rilettura
  dopo ricarica di cliente, preventivo, lavoro e intervento; **l'utente B
  non vede i dati di A**; alla fine `delete_my_account()` per entrambi,
  anche se un controllo fallisce.
- Se Supabase rifiuta le email finte: provare un altro dominio finto; mai usare email vere.
- **Finito quando:** la parte cloud passa due volte di fila e nel database
  di prova non restano utenti finti.

**0.1c — Collegarlo ai controlli di GitHub.** File:
`.github/workflows/checks.yml` (approvato dall'utente con questo piano).
- Il lavoro `smoke` riceve i due Secrets; in GitHub la parte cloud saltata
  su `main` vale come errore. Un solo test alla volta (`concurrency`).
- **Finito quando:** la CI mostra i controlli cloud eseguiti e verdi.

**0.2 — Togliere la Prova locale.** Via il pulsante "Prova locale" e la
parte locale di ogni metodo di `Store`. Chi ha ancora dati di prova nel
browser vede, nella schermata di accesso, "Hai dati di prova su questo
dispositivo: scaricali" (usa l'esportazione JSON esistente) e, dopo
l'accesso, li può importare. **Finito quando:** nessun riferimento a
`state.mode === 'local'` o `localData()` nel codice, eccetto l'avviso.

**0.3 — Dati di esempio nell'account.** In Impostazioni e al primo accesso
con account vuoto: "Carica dati di esempio" e "Elimina dati di esempio".
Le righe di esempio hanno `is_sample = true` (colonna nuova nelle tabelle
principali), così si eliminano senza toccare quelle vere. I dati vengono
dalla stessa logica di `tests/dati-esempio/genera.py`, riscritta in JS
(`js/esempio.js`), senza foto disegnate (o con 2–3 immagini piccole in
`icons/esempio/`).

**0.4 — Salvataggi mirati.** Ogni metodo `save*`/`delete*` di `Store`
usa `.select().single()` e aggiorna **solo** quell'elemento in `state`
(sostituisce, aggiunge o toglie), poi ridisegna la vista. `loadAll()`
resta per l'avvio e per un pulsante "Aggiorna". L'importazione del backup
usa inserimenti a gruppi (`insert([...])`) invece di uno alla volta.
**Finito quando:** salvare un cliente fa ≤ 2 richieste; importare il file
dei dati inventati richiede meno di 15 secondi.

**0.5 — Via il codice di ripiego.** Togliere `isMissingColumnError`,
`isMissingApartmentIdError`, i flag `*Unavailable` e le query di controllo
delle colonne in `loadAll()`.

**0.6 — `updated_at` e modifiche contemporanee.** Colonna `updated_at`
su tutte le tabelle modificabili (con trigger che la aggiorna). Salvando
si invia l'`updated_at` letto (STANDARD DAT-4); se nessuna riga cambia:
"Modificato su un altro dispositivo: ricarica e riprova", modulo aperto.

**0.7 — Archivio file.** Bucket privato `idesk-files`, percorso
`{user_id}/{tabella}/{id}/{nome}`; policy su `storage.objects` che
permettono lettura/scrittura solo se la prima cartella è `auth.uid()`.
Tabella `media` (vedi §9). In `js/` funzioni comuni: ridurre l'immagine
(lato lungo 1600 px, JPEG 0,8) e creare la miniatura (320 px), caricare
entrambe, ottenere indirizzi temporanei firmati (`createSignedUrls`).
**Finito quando:** un file di un utente non si apre da un altro utente
(provato con due account nello smoke test).

**0.8 — Sicurezza della pagina.** Libreria Supabase a versione esatta con
`integrity` e in cache offline; `<meta http-equiv="Content-Security-Policy">`
che ammette solo il sito, la CDN, Supabase e i servizi di ricerca indirizzi;
password minima 8 caratteri.

### Schede di lavoro per 0.6–0.8

I passi sono divisi in pezzi piccoli (§11). Per ognuno: scrivere **prima** il
test indicato, vederlo fallire, poi scrivere il codice finché passa.
**Mai** usare nel codice numeri presi dai dati di esempio o dai test.

| Passo | File da toccare | Cosa fare | Test che deve passare |
|---|---|---|---|
| 0.6a | nuova migrazione, `supabase/schema.sql`, `docs/DATA-MODEL.md`, `supabase/migrations/README.md` | Aggiungere `updated_at timestamptz not null default now()` a `clients`, `apartments`, `quotes`, `entries` (le altre tabelle modificabili ce l'hanno già). Una sola funzione trigger che mette `now()` a ogni modifica, collegata a tutte le tabelle con `updated_at` | Parte cloud: due modifiche di fila allo stesso cliente danno due `updated_at` diversi e crescenti |
| 0.6b | `js/store.js`, `js/utils.js` (`friendlyError`), `tests/smoke.mjs` | In `writeRow` la modifica aggiunge `.eq('updated_at', …)` con il valore letto, **senza riformattarlo**. Nessuna riga (`PGRST116`) = messaggio "Modificato su un altro dispositivo: ricarica e riprova", modulo aperto. Togliere `updated_at` da `ROW_BUILDERS`: lo scrive il database. Vale anche per `updateJobStatus` e `saveMovement` | Riga cambiata nel database finto prima del salvataggio: messaggio giusto, modulo aperto, modifica dell'altro dispositivo intatta. Due salvataggi di fila dallo stesso dispositivo: riescono entrambi |
| 0.7a | nuova migrazione, `supabase/schema.sql`, `docs/DATA-MODEL.md` | Bucket privato, regole su `storage.objects` e tabella `media` (§10) con RLS nella stessa migrazione | Parte cloud: l'utente B non legge, non elenca e non cancella il file di A |
| 0.7b | nuovo `js/media.js`, `index.html`, `service-worker.js`, `js/store.js` | Ridurre (1600 px, JPEG 0,8), miniatura (320 px), caricare, indirizzi firmati. Le chiamate a Supabase restano in `Store`. Eliminando l'account l'app toglie **prima** i file (SIC-10): il database toglie solo le righe. `media` entra nel backup (DAT-11) | Immagine 4000×3000: lato lungo 1600 e miniatura 320. Caricamento interrotto: nessuna riga in `media` |
| 0.8a | `index.html`, `service-worker.js` | Versione esatta con `integrity` e `crossorigin`, file nella cache | Senza rete l'app si apre; nell'HTML non compare `@2` senza versione completa |
| 0.8b | `index.html` e le altre pagine HTML | CSP come in §4 | Accesso, salvataggio, ricerca indirizzo, stampa e foto senza violazioni CSP in console |
| 0.8c | `index.html`, `js/auth.js` | Minimo 8 caratteri per registrazione e nuova password; chi ha già una password più corta deve poter entrare | Registrazione con 7 caratteri rifiutata, con 8 accettata; accesso con password vecchia di 6 riuscito |

---

## 5. Fase 1 — Struttura

**Cosa vede l'artigiano:** scheda Cliente con i suoi **immobili**; scheda
Immobile con i suoi **lavori**; scheda Lavoro con tutto dentro. Nuovo
lavoro = scegli cliente → immobile (o creane uno al volo) → titolo.

| Passo | Cosa |
|---|---|
| 1.1 | **Immobile completo** (tabella `apartments`, in app "Immobile"): tipo (`appartamento`, `negozio`, `ufficio`, `struttura`, `altro`), etichetta, indirizzo, piano, interno, note di accesso (citofono, chiavi, parcheggio), referente sul posto (nome, telefono) |
| 1.2 | **Lavoro sempre su un immobile:** `jobs.apartment_id` obbligatorio; `client_id` ricavato dall'immobile e tenuto allineato da un trigger |
| 1.3 | **Percorso del lavoro** (stati): `Richiesta` → `Preventivo inviato` → `Da programmare` → `In corso` → `Completato` → `Chiuso`, più `Annullato`. Passaggi automatici (preventivo inviato/accettato, primo intervento iniziato) fatti dall'app. **Lo stato non si sceglie mai da un elenco a tendina**, né per i lavori né per interventi e preventivi: si segue una procedura (deciso il 23 dicembre 2026, passaggi in [HANDOFF §2](../HANDOFF.md), decisione 4) |
| 1.4 | **Preventivo che si trasforma in lavoro:** `quotes.job_id` **facoltativo** (vuoto = preventivo da solo), prende il posto di `jobs.quote_id`: i collegamenti esistenti vanno conservati. Su un preventivo `Accettato` senza lavoro, pulsante **con la scritta** "Trasforma in lavoro" al posto della sola valigetta: crea **un solo** lavoro, in stato `Da programmare`, con cliente, immobile e note del preventivo; se manca l'immobile lo chiede prima. Dopo, il pulsante apre il lavoro e il collegamento non si cambia. Più preventivi per lavoro, uno solo `Accettato` (vincolo nel database). Nel lavoro: "Nuovo preventivo", "Duplica come variante" |
| 1.5 | **Numeri dei preventivi dal database:** tabella `quote_counters` e funzione `next_quote_number()`; vincolo `unique (user_id, number)` (DT-11) |
| 1.6 | **Schede e navigazione:** Cliente → Immobili → Lavori con "indietro" coerente; ricerca unica (cliente, immobile, lavoro, preventivo) |

Ogni passo aggiorna backup/importazione (versione 3) e il generatore.
**Finita quando:** nel database nessun lavoro senza immobile; un
preventivo da solo si trasforma in lavoro una volta sola, senza perdere
dati; smoke test su questo e sul percorso richiesta → preventivo
→ accettato → in corso → completato → chiuso.

---

## 6. Fase 2 — Interventi e agenda

| Passo | Cosa |
|---|---|
| 2.1 | **Orari veri:** `start_time`, `end_time` (tipo `time`), `all_day`, campo libero `assigned_to`; si toglie il vecchio campo testo `time` |
| 2.2 | **Agenda giorno e settimana a blocchi orari** (7–20, scorrevole); mese con pallini colorati per stato; ogni blocco mostra cliente, immobile, indirizzo |
| 2.3 | **Avviso di sovrapposizione** quando due interventi si accavallano (avviso, non blocco) |
| 2.4 | **Spostare un intervento:** su PC trascinando; su telefono "Sposta" con data e ora. "Ripeti nei giorni…" crea più interventi collegati |
| 2.5 | **Schermata "Oggi"** come prima pagina (modello: `docs/prove-grafiche.html`): interventi di oggi in ordine con "Portami lì" (mappe), "Chiama referente", "Inizia", "Fatto"; poi solleciti e soldi del mese |
| 2.6 | **Aggiungi al calendario del telefono** (file `.ics` per intervento e per settimana) |

Promemoria con notifica: esclusi (serve un server).
**Finita quando:** 20 interventi a settimana si leggono bene a 360 px;
spostare un intervento aggiorna agenda, lavoro e "Oggi"; smoke test su
sovrapposizione e spostamento.

---

## 7. Fase 3 — Foto e galleria

| Passo | Cosa |
|---|---|
| 3.1 | **Più foto insieme** dal telefono (anche fotocamera) o dal PC: riduzione automatica, miniatura, barra di avanzamento, "Riprova" se la rete cade |
| 3.2 | Ogni foto: lavoro (sempre), intervento (facoltativo), momento (`prima`, `durante`, `dopo`), didascalia, data dello scatto |
| 3.3 | **Galleria del lavoro** a griglia con filtri per momento e intervento; **schermo intero** con scorrimento a dito e frecce della tastiera |
| 3.4 | **Condividi** una o più foto con la condivisione del telefono (WhatsApp ecc.) |
| 3.5 | Si toglie `jobs.photos` (le vecchie foto erano di esempio) |

**Finita quando:** 50 foto su un lavoro si aprono senza attese
(miniature); un altro account non vede le foto.

---

## 8. Fase 4 — Acquisti, ricevute, magazzino e soldi del lavoro

| Passo | Cosa |
|---|---|
| 4.1 | **Sezione Acquisti:** fornitore, data, numero documento, metodo di pagamento, **ricevuta** (foto o PDF, anche più pagine, in `media`), totali con IVA |
| 4.2 | **Righe** con destinazione: `magazzino` (con materiale: aumenta la giacenza), `lavoro` (costo diretto del lavoro scelto), `generale` (spese dell'attività) |
| 4.3 | **Salvataggio "tutto o niente"** con la funzione del database `save_purchase(dati)`: acquisto, righe e movimenti di magazzino insieme (DT-10) |
| 4.4 | **Materiali dal magazzino a un lavoro o intervento** (movimento `uso` con costo), anche questo con funzione del database |
| 4.5 | **Pagamenti in tabella propria** (`payments`) al posto del campo dentro il preventivo |
| 4.6 | **Conti del lavoro:** preventivato (preventivo accettato), speso (righe acquisto + materiali usati), incassato (pagamenti), margine; in scheda lavoro e in elenco |
| 4.7 | **Soldi** diventa il registro di tutto (pagamenti, acquisti, spese generali, entrate manuali) con filtri e totali per mese |

**Finita quando:** una ricevuta con 3 righe (magazzino, lavoro A, lavoro B)
aggiorna giacenza e costi dei due lavori in un colpo; se la rete cade a
metà non resta niente a metà; i conti di un lavoro di prova tornano al
centesimo.

---

## 9. Fase 5 — Rifiniture

"Oggi" completo; rapporto del lavoro stampabile (costi, foto prima/dopo);
esportazioni aggiornate (backup v3, CSV per tabella); controllo dei tempi
di STANDARD §0 con i dati di riferimento; correzione dei difetti noti
rimasti in STANDARD §10.

---

## 10. Modello dei dati di arrivo

Nomi delle tabelle invariati dove esistono; in app si usano le parole
italiane.

| Tabella | Novità principali |
|---|---|
| `clients` | `updated_at`, `is_sample` |
| `apartments` (Immobili) | `kind`, `floor`, `unit`, `access_notes`, `onsite_name`, `onsite_phone`, `updated_at`, `is_sample` |
| `jobs` | `apartment_id` obbligatorio, nuovi stati; via `quote_id`, `photos`, `work_date` |
| `quotes` | `job_id` facoltativo, `unique (user_id, number)`, `updated_at`; via `payments` |
| `interventions` | `start_time`, `end_time`, `all_day`, `assigned_to`; via `time` |
| `media` (nuova) | `job_id`, `intervention_id`, `purchase_id`, `kind` (`foto`, `ricevuta`, `documento`), `storage_path`, `thumb_path`, `mime`, `size`, `width`, `height`, `phase`, `caption`, `taken_at` |
| `purchases` (nuova) | `supplier`, `date`, `doc_number`, `method`, `subtotal`, `vat_total`, `total`, `notes` |
| `purchase_lines` (nuova) | `purchase_id`, `description`, `material_id`, `quantity`, `unit_cost`, `vat`, `destination`, `job_id` |
| `payments` (nuova) | `job_id`, `quote_id`, `amount`, `date`, `method`, `notes` |
| `quote_counters` (nuova) | ultimo numero per utente e anno |
| `entries` | restano per entrate/spese manuali |
| `materials`, `material_movements` | movimenti creati solo da funzioni del database |

Ogni tabella nuova: `user_id`, RLS, policy con controllo del proprietario
anche sui collegamenti (SIC-2, SIC-3), indici (PRE-6), limiti di lunghezza
(SIC-9), `created_at` e `updated_at`.

---

## 11. Regole per chi esegue il piano

- Un passo alla volta, un passo = un commit; mai due passi insieme.
- Migrazione del database **prima** del codice che la usa (PUB-3).
- Ogni passo che cambia la struttura dei dati aggiorna nello stesso commit:
  `supabase/schema.sql`, la migrazione, `docs/DATA-MODEL.md`, backup e
  importazione, `tests/dati-esempio/genera.py`.
- Ogni passo aggiunge i suoi controlli allo smoke test (TST-2).
- Ogni schermata nuova o cambiata: foto nei tre temi, PC e telefono
  (TST-4, UI-13), stile dalle variabili di `css/theme.css`.
- Se un passo si rivela più grande del previsto: fermarsi, dividerlo in
  passi più piccoli in questa pagina e proseguire dal primo.
- Se una regola di STANDARD sembra impedire il passo: vale AGENTS §5.
