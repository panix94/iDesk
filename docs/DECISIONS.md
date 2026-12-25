# Decisioni tecniche (ADR) — iDesk

> ADR = *Architecture Decision Record*: una scheda per ogni decisione importante.
> Serve a capire **perché** il progetto è fatto così, non solo **come**.
> Aggiungi una nuova scheda in fondo quando prendi una decisione rilevante.

---

## ADR-001 — PWA statica con HTML, CSS e JavaScript puri

- **Data:** 14 dicembre 2026
- **Stato:** Accettata

**Contesto**
L'utente non è un programmatore e vuole pubblicare l'app su GitHub Pages senza
installare strumenti, compilare o gestire server.

**Decisione**
Usare solo HTML, CSS e JavaScript, senza framework e senza build. Supabase viene
caricato via CDN. Tutti i percorsi sono relativi.

**Conseguenze**
- Pubblicazione immediata: basta caricare i file.
- Nessuna dipendenza da npm o da un bundler.
- `js/app.js` cresce in un unico file; serve una mappa del codice.
- Niente moduli ES o tree-shaking.

---

## ADR-002 — Supabase per autenticazione e database

- **Data:** 14 dicembre 2026
- **Stato:** Accettata

**Contesto**
Servono login, sincronizzazione tra PC e telefono e dati separati per utente,
senza scrivere un backend.

**Decisione**
Usare Supabase Auth (email/password) e PostgreSQL, con regole RLS
`auth.uid() = user_id` su ogni tabella.

**Conseguenze**
- Nessun server da mantenere.
- La chiave pubblica può stare nel client; la sicurezza dipende dalle RLS.
- La chiave segreta `service_role` non deve mai entrare nel repository.
- Il progetto dipende da Supabase (vendor lock-in contenuto).

---

## ADR-003 — Doppia modalità: Prova locale e cloud

- **Data:** 14 dicembre 2026
- **Stato:** Superata da ADR-013 (Prova locale tolta il 23 dicembre 2026)

**Contesto**
L'utente vuole provare l'app subito, senza creare un account, e capire le
funzioni prima di collegare il database.

**Decisione**
Aggiungere una modalità `local` con dati in `localStorage` e una modalità
`cloud` con Supabase. L'adapter `Store` espone gli stessi metodi in entrambi i casi.

**Conseguenze**
- Due percorsi di codice per ogni operazione: vanno tenuti allineati.
- I dati della Prova locale restano sul dispositivo e non migrano da soli.
- La sicurezza RLS vale solo in modalità cloud.

---

## ADR-004 — Configurazione Supabase fissa, modificabile solo dall'amministratore

- **Data:** 15 dicembre 2026
- **Stato:** Accettata
- **Sostituisce:** la configurazione da interfaccia (prima versione).

**Contesto**
All'inizio l'app chiedeva URL e chiave a ogni nuovo browser/dispositivo.
L'utente voleva che il database fosse già collegato e che un utente normale
non potesse cambiarlo.

**Decisione**
Salvare URL e chiave pubblica in `js/config.js`. Rimuovere dall'interfaccia
pulsanti, schermata di configurazione e campi di modifica. Ignorare eventuali
valori salvati nel browser.

**Conseguenze**
- Su ogni dispositivo serve solo email e password.
- Per cambiare progetto si modifica `js/config.js` su GitHub (amministratore).
- Un utente esperto può modificare la propria copia locale del codice, ma non
  il sito pubblico né i dati degli altri.
- La chiave pubblica resta visibile: è progettata per questo.

---

## ADR-005 — Single Page App senza router

- **Data:** 14 dicembre 2026
- **Stato:** Accettata

**Contesto**
L'app ha cinque sezioni semplici e deve funzionare su GitHub Pages senza
configurazioni di routing.

**Decisione**
Usare sezioni HTML nascoste/mostrate da `showView(name)`, con pulsanti
`data-nav`. Nessun hash, nessuna history API.

**Conseguenze**
- Navigazione semplice e prevedibile.
- Ricaricando la pagina si torna al Riepilogo.
- Non ci sono link diretti a una sezione specifica.
- Se in futuro servono URL condivisibili, si potrà aggiungere l'hash.

---

## ADR-006 — Stampa/PDF tramite il browser

- **Data:** 14 dicembre 2026
- **Stato:** Accettata

**Contesto**
Serviva stampare o salvare in PDF un preventivo senza aggiungere librerie
pesanti o un server.

**Decisione**
Generare l'HTML del preventivo in `#print-area` e chiamare `window.print()`.
La resa è controllata da `@media print` nel CSS.

**Conseguenze**
- Nessuna dipendenza PDF.
- L'utente sceglie “Salva come PDF” dalla finestra di stampa.
- L'aspetto dipende dal browser e dai margini scelti.
- Non c'è generazione PDF lato server.

---

## ADR-007 — Adapter `Store` per locale e cloud

- **Data:** 14 dicembre 2026
- **Stato:** Accettata; dal 23 dicembre 2026 `Store` parla solo con il cloud (ADR-013)

**Contesto**
La UI non deve conoscere i dettagli di Supabase o di localStorage, e le due
modalità devono comportarsi allo stesso modo.

**Decisione**
Centralizzare letture e scritture in `Store`, con metodi asincroni. Dopo ogni
scrittura, `Store` ricarica i dati e il chiamante ridisegna la UI.

**Conseguenze**
- Un solo punto da modificare per cambiare la persistenza.
- Le due implementazioni possono divergere: i test devono coprire entrambe.
- Le operazioni sono asincrone anche in locale (per uniformità).

---

## ADR-008 — Documentazione e metodo di lavoro

- **Data:** 15 dicembre 2026
- **Stato:** Accettata

**Contesto**
Il progetto va mantenuto nel tempo, anche da sessioni diverse o da un
programmatore esterno. Il contesto di una chat è limitato.

**Decisione**
Usare:
- `HANDOFF.md` per lo stato attuale;
- `DIARIO.md` per la cronologia delle sessioni;
- `CHANGELOG.md` per le versioni;
- `docs/` per architettura, mappa codice, modello dati, test e decisioni;
- `CONTRIBUTING.md` per il workflow;
- `SECURITY.md` per la sicurezza.

**Conseguenze**
- Ogni modifica richiede un piccolo aggiornamento dei documenti.
- Un nuovo programmatore può capire il progetto senza rileggere tutto.
- Le informazioni devono avere un solo posto: niente duplicazioni inutili.

---

## ADR-009 — Server pagato e app Android come evoluzione futura

- **Data:** 15 dicembre 2026
- **Stato:** Accettata (direzione futura; si realizza dopo i primi clienti)

**Contesto**
L'utente vuole in futuro un server pagato per database e servizi (più veloce
e sicuro) e valuta un'app Android ottenuta con strumenti che incapsulano
l'app web esistente, senza riscriverla.

**Decisione**
- Preparare il passaggio senza attuarlo subito.
- Server: prima piano a pagamento di Supabase (backup inclusi); il server
  dedicato (VPS) è l'alternativa quando utenti o costi lo giustificano.
  Tabelle, RLS e migrazioni sono già documentate e trasferibili.
- Android: usare uno strumento di incapsulamento (Capacitor/PWABuilder)
  sullo stesso codice web, dopo l'uso quotidiano della versione web.
- Tenere il codice portabile: percorsi relativi, configurazione in
  `js/config.js`, nessuna dipendenza da un singolo browser.

**Conseguenze**
- Nessuna riscrittura quando arriveranno server e app.
- Più responsabilità su backup e sicurezza con il server dedicato.
- Lo store richiede account sviluppatore, pagina privacy e revisione.
- Dettagli operativi e costi: [`PIANO-PRODOTTO.md` §15](../PIANO-PRODOTTO.md).

---

## ADR-010 — Centralizzare prima di crescere: tema unico, guardia cache, soglie di split

- **Data:** 15 dicembre 2026
- **Stato:** Accettata (richiesta dell'utente: “deve essere professionale in
  tutto”, prima che la complessità renda costoso intervenire)

**Contesto**
Audit del 15 dicembre 2026: `js/app.js` 3.284 righe in un solo file,
`css/style.css` 1.263 righe, `tests/smoke.mjs` 830 righe; i colori erano
copiati tra app e quattro pagine pubbliche con stili propri; gli stati
(`Bozza`, `Inviato`, …) compaiono come letterali in JS, HTML e SQL (circa
25 occorrenze); l'aggiornamento manuale di `CACHE_NAME` era affidato alla
memoria a ogni modifica. Il “file unico” era una scelta iniziale
(ADR-001: niente build, GitHub Pages), giusta per il prototipo ma diventata
debito man mano che funzioni e pagine crescevano.

**Decisione**
- **Tema unico (fatto il 15 dicembre 2026):** tutti i colori stanno in
  `css/theme.css` (tema Bottega); le quattro pagine pubbliche condividono
  `css/public.css` invece di blocchi `<style>` copiati. Cambiare grafica =
  toccare `theme.css` (e, per la struttura, `public.css`/`style.css`).
- **Guardia cache in CI (fatto):** se un commit modifica asset dell'app
  (`css/`, `js/`, `index.html`, `manifest.json`, `icons/`) senza toccare
  `service-worker.js`, il controllo su GitHub fallisce.
- **Costanti per gli indirizzi esterni (fatto):** gli URL dei motori di
  ricerca indirizzi vivono in costanti. Dal 25 dicembre 2026 resta solo
  `PHOTON_SEARCH_URL` in `js/indirizzi.js`: la ricerca è automatica e
  Nominatim non la permette a ogni lettera.
- **Soglie di split da rispettare prima di nuove funzioni:**
  - `js/app.js` oltre ~3.500 righe (o prima di una nuova area grossa):
    spezzare in file classici per sezione (aiuti/stato, `Store`, auth,
    rendering, azioni, stampa), caricati in ordine da `index.html`,
    senza build; un refactor per volta, smoke test completo prima/dopo.
    (Eseguito il 15 dicembre 2026 su richiesta dell'utente: otto file —
    `utils`, `store`, `auth`, `render`, `modals`, `actions`, `print`,
    `events` — taglio ai confini di sezione esistenti, comportamento
    invariato verificato con smoke test 58/58 prima e dopo.)
  - `css/style.css` oltre ~1.600 righe: spezzare per componente
    (base, layout, componenti, finestre, stampa); `theme.css` resta primo.
  - `tests/smoke.mjs` oltre ~1.200 righe: spezzare per area con harness
    comune (connessione CDP ed `evaluate` condivisi).
  - Stati e valori di dominio: i letterali JS devono corrispondere ai
    vincoli SQL in `supabase/schema.sql`; quando si tocca una sezione,
    preferire costanti con nome (es. liste degli stati) invece di nuovi
    letterali sparsi.
- **Regola di lavoro:** ogni nuova funzione o pagina dichiara dove vive
  (file unico esistente o nuovo file condiviso); niente nuovi blocchi di
  stile o costanti copiate in un secondo posto.

**Conseguenze**
- Un cambio tema richiede poche righe in un file solo (verificato con il
  passaggio al tema Bottega).
- I refactor di split sono lavoro dedicato e verificabile, mai mescolati
  a nuove funzioni nello stesso commit.
- Restano consapevolmente semplici: niente bundler, niente framework;
  la crescita è guidata dalle soglie qui sopra.

## ADR-011 — Standard tecnici scritti e procedimento fisso per i modelli AI

- **Data:** 16 dicembre 2026
- **Stato:** Accettata (richiesta dell'utente dopo la revisione del codice)

**Contesto**
Il progetto è sviluppato soprattutto da modelli AI di diverse capacità.
La revisione del 16 dicembre 2026 ha trovato difetti tipici di chi lavora
senza regole misurabili: ricarica completa dopo ogni salvataggio, codice di
ripiego ripetuto, libreria CDN non bloccata, vincoli mancanti nel database,
importi formattati in modo incoerente, testi sovrapposti sul telefono.
Le procedure esistenti dicevano *cosa* aggiornare, non *come* fare un
lavoro di qualità.

**Decisione**
- Nuovo [`STANDARD.md`](STANDARD.md): regole con codice (`SIC`, `DAT`,
  `PRE`, `COD`, `PWA`, `UI`, `TST`, `PUB`), obiettivi numerici (dati di
  riferimento per 5 anni di lavoro, tempi su 4G lento) e l'elenco dei
  difetti noti (§10, codici `DT-`).
- `AGENTS.md` riscritto: procedimento fisso in 7 passi, divieti assoluti,
  quando fermarsi e chiedere.
- `CONTRIBUTING.md` con tipi di compito e lista di autocontrollo sul diff;
  `SECURITY.md` con tabella delle minacce e procedure d'emergenza; regole
  delle migrazioni con modello di file.
- La soglia di divisione dei file JS passa da ~3.500 righe (file unico,
  ADR-010) a **~900 righe per file**, ora che il codice è già diviso.

**Conseguenze**
- Le regole valgono per il codice nuovo o modificato; il codice esistente
  si corregge con compiti dedicati seguendo §10, senza riordini nascosti.
- Ogni correzione o funzione aggiunge un controllo allo smoke test.
- I documenti di procedura sono più lunghi, ma il punto d'ingresso
  (`AGENTS.md`) resta breve e rimanda alle sezioni necessarie.

## ADR-012 — Tre temi scelti dall'utente, caratteri dentro il progetto

- **Data:** 16 dicembre 2026
- **Aggiornamento:** dal 23 dicembre 2026 l'app usa **solo Metro**, per
  tutti, senza scelta in Impostazioni e senza Automatico. Betulla e Noce
  restano in `css/theme.css`: l'utente deciderà più avanti.
- **Aggiornamento:** 24 dicembre 2026, su richiesta dell'utente
  («frontend professionale e ergonomico») Metro è stato rifatto: grigi neutri
  al posto della pietra calda, menu laterale grafite (variabili `--side-*`),
  un solo carattere (Hanken Grotesk), giallo solo per azione principale e
  voce attiva, `--info` per gli stati neutri.
- **Logo:** il 24 dicembre 2026 l'utente ha scelto «Anta» fra quattro
  proposte (Banco, Metro, Anta, Squadra). Il nome dei file in `icons/` non cambia.
- **Stato:** Accettata (scelta dell'utente sulle prove grafiche; sostituisce
  il "tema unico Rovere moderno e salvia" di ADR-010, di cui resta la regola
  "tutti i colori in `css/theme.css`")

**Contesto**
La grafica Rovere (crema, serif Georgia, marrone) ricordava lo stile
generico delle app fatte con strumenti AI. Sulla pagina di prove grafiche
l'utente ha voluto tenere tutte e tre le proposte e farle scegliere a chi
usa l'app.

**Decisione**
- Tre temi in `css/theme.css` con le stesse variabili: **Betulla**
  (predefinito, anche per le pagine pubbliche), **Metro**, **Noce** (scuro).
- Scelta in Impostazioni → **Aspetto**, salvata sul dispositivo
  (`idesk_theme`), con **Automatico** predefinito: Betulla di giorno, Noce
  quando il dispositivo è in modalità scura.
- `js/theme.js` nel `<head>` applica il tema prima che la pagina compaia.
- Nuova variabile `--primary-ink` (colore principale leggibile come testo),
  necessaria per Metro dove il giallo pieno non si legge su fondo chiaro.
- Caratteri dentro il progetto (`fonts/`, OFL), non da Google: niente
  richieste esterne, funzionano offline, nessun dato a terzi.
- Il preventivo stampato resta sempre su carta bianca (`--print-accent`).

**Conseguenze**
- Ogni modifica visibile va controllata nei tre temi (UI-13, TST-4).
- Ogni variabile nuova va definita tre volte.
- ~300 KB di caratteri in cache alla prima installazione.

## ADR-013 — Il lavoro al centro: nuova struttura delle funzioni

- **Data:** 16 dicembre 2026
- **Stato:** Accettata (decisioni dell'utente)

**Contesto**
Le funzioni erano elenchi collegati in modo debole: preventivo sopra il
lavoro, immobili aggiunti dopo, foto dentro le righe, acquisti solo come
"spese". L'utente descrive il suo lavoro così: un artigiano ha più clienti,
ogni cliente uno o più immobili, ogni immobile uno o più lavori, ogni
lavoro uno o più interventi; preventivi legati al lavoro; acquisti per
scorta o per lavori, con ricevuta; galleria foto; agenda curata.

**Decisione**
- Struttura Cliente → Immobile → Lavoro → (preventivi, interventi, foto,
  costi, pagamenti), piano a passi in [`PIANO-FUNZIONI.md`](PIANO-FUNZIONI.md).
- Preventivi: **possono esistere da soli** e, accettati, si trasformano in
  lavoro (deciso dall'utente il 23 dicembre 2026; prima era "sempre dentro
  un lavoro").
- **Prova locale tolta**, sostituita da "Carica dati di esempio" nell'account;
  i test automatici usano un progetto Supabase di prova separato.
- Acquisti divisi **riga per riga** (magazzino, lavoro, spese generali).
- Agenda per il **solo artigiano** (campo libero "chi" per il futuro).
- Finché i dati sono inventati, le migrazioni possono ricreare le tabelle;
  il generatore `tests/dati-esempio/genera.py` va tenuto allineato.

**Conseguenze**
- Una sola versione di ogni funzione (niente doppio codice locale/cloud).
- Foto e ricevute nell'archivio file di Supabase: con utenti veri servirà
  il piano a pagamento.
- Prima della vendita l'utente deve confermare che i dati non sono più
  inventati: da quel momento valgono di nuovo migrazioni solo compatibili.

