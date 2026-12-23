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

Se un compito sembra richiedere di violare questi vincoli, cerca un'altra
strada che li rispetti; se non esiste, vale il §5.

## 3. Il procedimento (sempre questi 7 passi, in quest'ordine)

### Passo 1 — Orientarsi
0. Leggi il §7 "Consegne vincolanti" ed esegui
   `git config core.hooksPath .githooks`.
1. Leggi [`HANDOFF.md`](HANDOFF.md) e le **ultime 2 voci** di [`DIARIO.md`](DIARIO.md).
2. Leggi [`docs/STANDARD.md`](docs/STANDARD.md) (almeno le sezioni che
   riguardano il compito) e la sezione **"Difetti noti"** in fondo.
3. Leggi [`docs/PIANO-FUNZIONI.md`](docs/PIANO-FUNZIONI.md): il compito
   normale è il primo passo con stato "da fare" nella tabella §2.
4. Se l'utente chiede qualcosa di diverso dall'handoff, vale la sua richiesta.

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

Poi **procedi**: non aspettare ok tecnici, l'utente non è un programmatore.
Se il piano tocca più di 5 file o il database, dividilo in commit piccoli.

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
5. Se tocca i dati: prova in **cloud**.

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
3. Pubblica con `sh tests/pubblica.sh` (§7 punto 7), poi controlla il sito.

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
11. Mai aggiungere librerie esterne non previste dal piano.
12. Mai mettere dati personali in `HANDOFF.md`, `DIARIO.md` o nei test.

## 5. Autonomia: quando decidi tu e quando ti fermi

L'utente **non sa valutare scelte tecniche**: non chiedergli mai ok su
codice, file, database, test o GitHub. Quelle scelte le danno il piano,
`docs/STANDARD.md` e i controlli automatici.

**Se hai un dubbio tecnico**, in quest'ordine: 1) cerca la risposta nel
piano, in STANDARD e in DECISIONS; 2) scegli la strada più semplice, che
cambia meno cose e si può annullare; 3) scrivi la scelta nel diario.

**Fermati e chiedi all'utente solo se:**
- serve una cosa che può fare solo lui (password, accessi, pagamenti):
  guidalo clic per clic, senza farti scrivere segreti in chat;
- si spendono soldi;
- si cancellano o ricreano dati sul database **vero**: chiedi soltanto
  "Ci sono già artigiani veri che usano iDesk?". Se sì, non procedere;
- cambierebbe qualcosa che l'utente **vede o usa** e il piano non lo dice:
  fai una domanda sola, in parole semplici, con la tua scelta consigliata.

**Se un controllo resta rosso dopo tre tentativi diversi:** non pubblicare.
Lascia il lavoro in un commit sul ramo, scrivi in `HANDOFF.md` che cosa hai
provato e l'errore esatto, e chiudi. Mai ammorbidire il test.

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

1. **Solo quello che dice il piano**, un passo per volta, in ordine.
   Niente aggiunte, migliorie o riordini, nemmeno se sembrano utili: si
   **propongono** alla fine. Finito e pubblicato un passo, continua con il
   successivo da solo; a fine fase fermati e di' all'utente cosa provare.
2. **Decisioni già prese = chiuse.** Quelle in `HANDOFF.md` §2,
   `docs/PIANO-FUNZIONI.md` e `docs/DECISIONS.md` non si reinterpretano e
   non si cambiano. Se sembrano sbagliate, eseguile lo stesso quando non
   fanno danni e annota il dubbio nel diario; altrimenti vale il §5.
3. **Prima di modificare, scrivi la consegna** nella risposta: richiesta
   con le parole dell'utente, file che toccherai, cosa **non** farai, come
   lo proverai. Poi procedi senza aspettare. Se serve un file fuori
   elenco, dillo, spiega perché e tocca solo le righe necessarie.
4. **"Fatto" vuol dire provato.** Si scrive solo con il codice presente,
   un controllo nuovo che lo dimostra e lo smoke test al 100%, riportando
   l'ultima riga vera del test. Un'idea scritta nel piano **non** è un
   passo completato. Se il test non passa o non è stato eseguito, scrivilo.
5. **Il diario si allunga soltanto.** Voci nuove in fondo, data di oggi,
   mai togliere o riscrivere quelle vecchie.
6. **Niente copie di riserva** (`.bak`, `_backup`…) e niente lavoro
   lasciato negli accantonamenti Git: la storia sta nei commit.
7. **Si pubblica a ogni passo finito, solo con `sh tests/pubblica.sh`**: va
   online soltanto se tutti i controlli di GitHub sono verdi e, per i lavori
   delicati, dopo la revisione (§8). Mai push
   diretto su `main`, mai unire a mano una richiesta con controlli rossi.
8. **Regole e controlli non si toccano** (`AGENTS.md`, `CONTRIBUTING.md`,
   `docs/STANDARD.md`, `tests/regole.mjs`, `tests/revisione.mjs`, `tests/pubblica.sh`,
   `.githooks/`, `.github/workflows/`), salvo richiesta dell'utente o passo
   del piano che nomina proprio quel file. Il commit riporta la riga
   `Approvato-dall-utente: <parole dell'utente, oppure "piano 0.1c">`.
   Scriverla senza che sia vero è una violazione grave.
9. **Vietato aggirare i controlli** (`--no-verify`, disattivare gli hook,
   togliere o ammorbidire test). Se un controllo ti ferma, correggi il
   lavoro (§5).

**Controlli automatici:** `tests/regole.mjs` parte a ogni commit e su
GitHub. Una volta per ogni copia del progetto si attivano con:
`git config core.hooksPath .githooks`

**Chiudi ogni sessione con questo resoconto:** richiesta · cosa ho fatto ·
cosa non ho fatto · file toccati · ultima riga del test · dubbi per l'utente.

## 8. Lavori sicuri e lavori delicati

Lo decide `tests/revisione.mjs`, non chi lavora.

- **Sicuri** (grafica, testi, documenti, schermate): vanno online da soli
  con i controlli verdi.
- **Delicati** (dati, soldi, accessi, database, regole, test modificati e
  tutto ciò che non è nell'elenco dei file sicuri): `sh tests/pubblica.sh`
  prepara la richiesta e si ferma con «IN ATTESA DI REVISIONE».

**Se ti fermi lì, il lavoro è finito bene.** Scrivi in `HANDOFF.md` ramo e
numero della richiesta, stato "in attesa di revisione" (**mai** "online"), e
passa a un lavoro sicuro partendo da `main`. Se il passo successivo dipende
da quello in attesa, fermati e dillo all'utente.

**Chi revisiona:** solo un modello forte, quando l'utente glielo chiede in
quella sessione. Chi ha scritto il codice in autonomia non si revisiona da
solo. La revisione è: leggere tutto il diff, provare tanti dati (più dei
dati di esempio), errori di rete ed eliminazioni, smoke test al 100%. Poi un
commit con la riga
`Revisionato: <commit controllato> - <modello> - <parole dell'utente>`.
Scriverla senza che sia vero è una violazione grave.

---

## Promemoria rapido

0. Lavoro da solo, ma eseguo alla lettera il piano: niente iniziative (§5, §7).
1. Italiano semplice; spiego prima, agisco dopo; dico la verità sui test.
2. PWA, HTML+CSS+JS puri, Supabase via CDN con versione bloccata, GitHub Pages.
3. Leggo HANDOFF, ultime 2 voci del DIARIO, `docs/STANDARD.md` e il piano delle funzioni.
4. Cerco il codice, non invento nomi, scrivo un piano.
5. Una modifica piccola per volta, solo le righe necessarie.
6. Sintassi + smoke test 100% + test nuovo + foto PC/telefono.
7. Rileggo il mio `git diff` con la lista di controllo.
8. Lavoro delicato = si ferma e aspetta la revisione (§8).
9. Diario, handoff, commit. A ~300k di contesto: handoff e chat nuova.
