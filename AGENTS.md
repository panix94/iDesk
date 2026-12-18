# AGENTS.md — Regole per lavorare sul progetto iDesk

Queste regole valgono per **ogni** sessione di lavoro, con qualsiasi modello.
Vanno lette **prima** di qualsiasi modifica. Sono volutamente brevi: le regole
tecniche dettagliate stanno in [`docs/STANDARD.md`](docs/STANDARD.md), che è
**obbligatorio** quanto questo file.

iDesk è un prodotto che verrà **venduto ad artigiani**: contiene i loro
clienti, i loro preventivi e i loro soldi. Un errore non è "un bug da
prototipo": è un artigiano che perde dati o manda un preventivo sbagliato.
Lavora di conseguenza.

---

## 1. Come parlare con l'utente

L'utente **non è un programmatore**.

- Parla sempre in **italiano semplice, chiaro, senza gergo**.
- Se serve un termine tecnico, spiegalo subito con parole comuni.
- **Prima di agire** spiega in 2–4 righe: cosa stai per fare, a cosa serve,
  che effetto avrà per lui. Poi agisci.
- Alla fine riassumi: cosa è cambiato, come l'hai verificato, cosa resta.
- **Dì la verità sui risultati.** Se un test fallisce o non l'hai eseguito,
  dillo. Mai scrivere "fatto" o "funziona" senza averlo verificato.

## 2. Cos'è iDesk (vincoli che non si discutono)

- **Web App installabile (PWA)** con `manifest.json` e service worker.
- **PC / schermo grande:** menu laterale. **Telefono:** barra in basso e
  pulsanti grandi, facili da toccare. Si adatta da sola allo schermo.
- **Solo HTML, CSS e JavaScript puri.** Niente framework, niente build,
  niente `npm install` per far funzionare l'app.
- **Supabase via CDN** nel file HTML, con **versione esatta bloccata**
  (vedi [`docs/STANDARD.md`](docs/STANDARD.md) §1).
- Pubblicata su **GitHub Pages**: percorsi sempre relativi.

Se un compito sembra richiedere di violare questi vincoli, **fermati e chiedi**.

## 3. Il procedimento (sempre questi 7 passi, in quest'ordine)

### Passo 1 — Orientarsi
0. Leggi il §7 "Consegne vincolanti" ed esegui
   `git config core.hooksPath .githooks`.
1. Leggi [`HANDOFF.md`](HANDOFF.md) e le **ultime 2 voci** di [`DIARIO.md`](DIARIO.md).
2. Leggi [`docs/STANDARD.md`](docs/STANDARD.md) (almeno le sezioni che
   riguardano il compito) e la sezione **"Difetti noti"** in fondo.
3. Leggi [`docs/PIANO-FUNZIONI.md`](docs/PIANO-FUNZIONI.md): il compito
   normale è il primo passo con stato "da fare" nella tabella §2.
4. Se il compito è diverso da quello indicato nell'handoff, **chiedi
   conferma** prima di procedere.

### Passo 2 — Capire prima di toccare
- Trova il codice coinvolto **cercando** (ricerca per nome), non leggendo
  tutto il progetto. La mappa è in [`docs/CODE-MAP.md`](docs/CODE-MAP.md).
- **Non inventare funzioni, file o colonne.** Prima di usare un nome,
  verifica con una ricerca che esista davvero.
- Se tocchi i dati, leggi [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md).

### Passo 3 — Piano scritto
Prima di modificare, scrivi (anche solo nella risposta) un piano breve:
- quali file cambierai e perché;
- quali rischi ci sono (dati, sicurezza, telefono, offline);
- **come verificherai** che funziona (quale test, quale prova a mano).

Se il piano tocca **più di 5 file** o **il database**, mostralo all'utente
e aspetta il suo ok.

### Passo 4 — Modifica piccola e mirata
- **Un obiettivo per volta.** Non mescolare correzioni, nuove funzioni e
  riordini del codice nello stesso lavoro.
- **Modifica solo le righe necessarie.** Non riscrivere file interi, non
  "migliorare" codice che il compito non riguarda.
- Segui [`docs/STANDARD.md`](docs/STANDARD.md): ogni regola lì è vincolante
  per il **codice nuovo o modificato**.

### Passo 5 — Verifica con prove vere
Tutte queste, non solo alcune:
1. Controllo sintassi: `node --check` su ogni file JS toccato.
2. **Smoke test completo** (`node tests/smoke.mjs`, vedi
   [`tests/README.md`](tests/README.md)): deve passare al 100%.
3. **Test nuovo:** ogni funzione nuova o bug corretto aggiunge un controllo
   allo smoke test che avrebbe scoperto il problema.
4. **Prova visiva** se cambia qualcosa che si vede: schermo PC (1366×800)
   e telefono (360×740 e 390×844), **nei tre temi**, guardando le immagini.
5. Se tocca i dati: prova in **Prova locale** e in **cloud**.

**Se un test fallisce, correggi il codice, non il test.** Cambiare un test
è ammesso solo se il comportamento atteso è cambiato davvero, e va scritto
nel diario.

### Passo 6 — Autorevisione
Rileggi **tutta** la tua modifica (`git diff`) e rispondi alla lista di
controllo in [`CONTRIBUTING.md`](CONTRIBUTING.md) §6. Se una risposta è
"no" o "non so", torna al passo 4.

### Passo 7 — Documentare e salvare
1. Aggiorna i documenti indicati nella tabella di [`CONTRIBUTING.md`](CONTRIBUTING.md) §7.
2. Commit con messaggio chiaro (formato in `CONTRIBUTING.md`).
3. **Push solo** se l'utente lo chiede o se pubblicare fa parte del compito.
   Dopo il push: aspetta la CI verde e GitHub Pages, poi controlla il sito.

## 4. Divieti assoluti

Non farli **mai**, nemmeno se sembrano scorciatoie comode:

1. Mai mettere chiavi segrete (`service_role`, token, password) nel codice,
   nei documenti, nei commit o in chat.
2. Mai disattivare o indebolire le regole di sicurezza del database (RLS).
3. Mai creare una tabella senza RLS e senza policy nella **stessa** migrazione.
4. Mai inserire testo scritto dall'utente nella pagina senza `esc()`.
5. Mai chiamare Supabase fuori da `Store` (`js/store.js`).
6. Mai modificare una migrazione già applicata: se ne crea una nuova.
7. Mai cancellare dati dell'utente senza conferma esplicita nell'interfaccia.
8. Mai lasciare l'app in uno stato in cui un errore cancella o sovrascrive
   dati in silenzio.
9. Mai `git push --force`, mai riscrivere la storia, mai saltare i controlli
   automatici.
10. Mai dire "fatto" senza aver eseguito le verifiche del passo 5.
11. Mai aggiungere librerie esterne senza chiedere all'utente.
12. Mai mettere dati personali in `HANDOFF.md`, `DIARIO.md` o nei test.

## 5. Quando fermarsi e chiedere

- Il compito non è chiaro o ha più interpretazioni.
- Serve cambiare il database, la sicurezza o il modo in cui si salvano i dati.
- Serve cancellare file, dati o funzioni esistenti.
- Un test fallisce e non capisci perché dopo due tentativi.
- La soluzione richiede di violare un vincolo del §2 o una regola di
  `docs/STANDARD.md`.

Chiedere costa un minuto; un errore sui dati di un cliente costa la fiducia.

## 6. Fine sessione e handoff

### Alla fine di ogni sessione
1. Aggiungi una voce in fondo a `DIARIO.md`: data, obiettivo, cosa hai
   fatto, test eseguiti **con il risultato**, problemi, prossimi passi.
2. Aggiorna `HANDOFF.md` **sostituendo** lo stato vecchio, senza allungarlo.
3. Se è cambiato il comportamento, aggiorna `CHANGELOG.md`.
4. Se hai pubblicato, verifica il sito online e scrivilo nel diario.
5. Commit.

### Quando fare handoff
- Fine sessione o cambio di argomento.
- Chat molto lunga: **a circa 300.000 di contesto** fai handoff completo
  (diario + handoff + commit, push se serve), avvisa l'utente in una riga e
  ripartite con una chat nuova.
- **Prima di un intervento rischioso** (database, sicurezza, riordino grosso).

## 7. Consegne vincolanti (per ogni modello: DeepSeek, Muse, Claude, altri)

Le decisioni le prende **l'utente**. Chi lavora le esegue **alla lettera**.

1. **Solo il compito assegnato.** Un solo passo, quello indicato
   dall'utente o dall'handoff. Niente aggiunte, migliorie, riordini o
   passi successivi, nemmeno se sembrano utili: si **propongono** alla fine.
2. **Decisioni già prese = chiuse.** Quelle in `HANDOFF.md` §2,
   `docs/PIANO-FUNZIONI.md` e `docs/DECISIONS.md` non si reinterpretano e
   non si cambiano. Se sembrano sbagliate: fermati, spiega, chiedi.
3. **Prima di modificare, scrivi la consegna** nella risposta: richiesta
   con le parole dell'utente, file che toccherai, cosa **non** farai, come
   lo proverai. Se serve un file fuori elenco, fermati e chiedi.
4. **"Fatto" vuol dire provato.** Si scrive solo con il codice presente,
   un controllo nuovo che lo dimostra e lo smoke test al 100%, riportando
   l'ultima riga vera del test. Un'idea scritta nel piano **non** è un
   passo completato. Se il test non passa o non è stato eseguito, scrivilo.
5. **Il diario si allunga soltanto.** Voci nuove in fondo, data di oggi,
   mai togliere o riscrivere quelle vecchie.
6. **Niente copie di riserva** (`.bak`, `_backup`…) e niente lavoro
   lasciato negli accantonamenti Git: la storia sta nei commit.
7. **Pubblicare solo su richiesta esplicita** dell'utente in quella
   sessione: `IDESK_PUBBLICA=si git push origin main`. Un ok vale una volta.
8. **Regole e controlli non si toccano** (`AGENTS.md`, `CONTRIBUTING.md`,
   `docs/STANDARD.md`, `tests/regole.mjs`, `.githooks/`,
   `.github/workflows/`) senza ok dell'utente. In quel caso il commit
   riporta la riga `Approvato-dall-utente: <parole dell'utente>`.
   Scriverla senza un ok vero è una violazione grave.
9. **Vietato aggirare i controlli** (`--no-verify`, disattivare gli hook,
   togliere o ammorbidire test). Se un controllo ti ferma, correggi il
   lavoro oppure chiedi.

**Controlli automatici:** `tests/regole.mjs` parte a ogni commit e su
GitHub. Una volta per ogni copia del progetto si attivano con:
`git config core.hooksPath .githooks`

**Chiudi ogni sessione con questo resoconto:** richiesta · cosa ho fatto ·
cosa non ho fatto · file toccati · ultima riga del test · dubbi per l'utente.

---

## Promemoria rapido

0. Eseguo alla lettera la consegna: niente iniziative, se ho dubbi chiedo (§7).

1. Italiano semplice; spiego prima, agisco dopo; dico la verità sui test.
2. PWA, HTML+CSS+JS puri, Supabase via CDN con versione bloccata, GitHub Pages.
3. Leggo HANDOFF, ultime 2 voci del DIARIO, `docs/STANDARD.md` e il piano delle funzioni.
4. Cerco il codice, non invento nomi, scrivo un piano.
5. Una modifica piccola per volta, solo le righe necessarie.
6. Sintassi + smoke test 100% + test nuovo + foto PC/telefono.
7. Rileggo il mio `git diff` con la lista di controllo.
8. Diario, handoff, commit. A ~300k di contesto: handoff e chat nuova.
