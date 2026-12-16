# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione di lavoro.
> La storia delle modifiche è in [`DIARIO.md`](DIARIO.md); i dettagli tecnici
> sono indicizzati in [`docs/README.md`](docs/README.md).

| | |
|---|---|
| **Ultimo aggiornamento** | 16 dicembre 2026 |
| **Versione documentata** | 1.2.0 (vedi [`CHANGELOG.md`](CHANGELOG.md)) |
| **Stato** | Online e stabile; nessun bug noto |
| **Direzione** | Prodotto per artigiani, abbonamento mensile ([piano](PIANO-PRODOTTO.md)) |
| **Ultima modifica all'app** | 16 dicembre 2026 — scheda cliente corretta (icone a misura, non più giganti) con email, più telefoni, prefisso staccato (+39 predefinito, WhatsApp senza duplicati); clienti con lavori **o preventivi** non eliminabili (cestino segnato); prima, stessa data: cassetto del telefono trascinabile senza linguetta, indietro leggero, menu laterale PC scorrevole con voci più basse, pulsante “+” marrone centrato; 15 dicembre: grafica Rovere e logo Armadio |
| **Aspetto** | Dal 16 dicembre 2026: tre temi a scelta in Impostazioni → Aspetto (Betulla, Metro, Noce scuro) + Automatico predefinito; `js/theme.js`, `css/theme.css`, caratteri in `fonts/` (ADR-012) |
| **Procedure** | Dal 16 dicembre 2026: `AGENTS.md` (7 passi) + [`docs/STANDARD.md`](docs/STANDARD.md) obbligatori; difetti noti DT-1…DT-20 in STANDARD §10 |
| **Ultimi test** | Smoke test 105/105 superati il 16 dicembre 2026 (in locale; CI al prossimo push) |
| **Chiusura sessione 16 dic (handoff)** | Pubblicati online: procedure (AGENTS + `docs/STANDARD.md`), tre temi a scelta, difetti DT-22..24. **Da fare alla ripresa:** 1) controllare che la CI del push `4ad792a` sia verde e il sito risponda (cache `idesk-v36`); 2) scrivere `docs/PIANO-FUNZIONI.md` (fasi 0–5, decisioni in DIARIO del 16 dic: preventivi dentro il lavoro, Prova locale tolta con dati di esempio, acquisti riga per riga, agenda solo artigiano; i dati nel database sono inventati, le migrazioni possono essere distruttive) + ADR-013; 3) riscrivere questo HANDOFF più corto con il primo compito per DeepSeek; 4) push. Generatore dati inventati: `tests/dati-esempio/genera.py`; riferimento grafico: `docs/prove-grafiche.html` |

## 1. In sintesi

iDesk è una **PWA per artigiani** scritta in HTML, CSS e JavaScript puri.
Gestisce clienti, preventivi con IVA e stampa, pagamenti, lavori con
interventi schedulati e foto, calendario, soldi (entrate/spese),
magazzino materiali e riepilogo. Funziona su
PC (menu laterale) e telefono (barra in basso, pulsanti grandi), si installa
come app e usa Supabase per login e dati condivisi. La modalità **Prova locale**
permette di usarla senza account, con dati solo su quel dispositivo.

**Direzione:** diventare un prodotto vendibile ad artigiani, con abbonamento
mensile. Il piano completo è in [`PIANO-PRODOTTO.md`](PIANO-PRODOTTO.md).

## 2. Stato del progetto

| Voce | Valore |
|---|---|
| Sito online | https://panix94.github.io/iDesk/ |
| Repository | https://github.com/panix94/iDesk (pubblico) |
| Database | Supabase, progetto `brnmxombgeaxcdtubfcr` |
| Collegamento database | fisso in [`js/config.js`](js/config.js); nessun controllo nell'interfaccia |
| Pubblicazione | push su `main` → GitHub Pages |
| Controlli automatici | sintassi di tutti i file JS + guardia cache PWA + smoke test completo in Chrome su push/PR ([`checks.yml`](.github/workflows/checks.yml)) |
| Cache PWA | `idesk-v36` in [`service-worker.js`](service-worker.js) (la CI blocca modifiche agli asset senza aggiornamento) |
| Pagina pubblica | [`landing.html`](landing.html), con [`privacy.html`](privacy.html) e [`termini.html`](termini.html) |

## 3. Cosa funziona

- Login con email e password; creazione account con Supabase Auth.
- **Recupero password** via email, con scelta della nuova password
  (provato dall'utente il 15 dicembre; se è uguale all'attuale, Supabase la
  rifiuta e l'app lo spiega con un messaggio chiaro).
- **Prova locale** senza account, con dati salvati nel browser.
- **Clienti:** ricerca (anche per email e tutti i telefoni), **più telefoni
  con prefisso staccato** (+39 predefinito, salvati in forma internazionale;
  WhatsApp non duplica più il prefisso già presente), **email** cliccabile,
  indirizzo, note, Chiama/WhatsApp per ogni numero nella scheda cliente,
  modifica ed eliminazione **bloccata se ha lavori o preventivi collegati**
  (decisione utente del 16 dicembre 2026: prima vanno eliminati lavori e
  preventivi; sulla scheda il cestino è segnato attenuato con la scritta
  “— non eliminabile” e il perché); quando un lavoro/preventivo non ha
  cliente si legge “Senza cliente”, mentre “Cliente eliminato” resta solo
  per riferimenti storici/dati importati a clienti non più presenti.
- **Preventivi:** righe con descrizione/quantità/prezzo/IVA, IVA predefinita,
  totali automatici, numeri con prefisso personalizzabile,
  stati Bozza/Inviato/Accettato/Rifiutato, stampa o salvataggio in PDF,
  **duplicazione in un tocco** (nasce una nuova bozza già aperta per modificarla),
  **ricerca** per numero, cliente, stato e parole delle righe,
  **pagamenti** (acconti/saldi registrati con data e metodo; pagato/mancante
  sulla scheda) e **conversione in lavoro** con un tocco dal preventivo
  accettato (collegamento `quote_id`, un solo lavoro per preventivo);
  **sollecito WhatsApp** precompilato sui preventivi inviati (scheda e
  promemoria, se il cliente ha il telefono).
- **Scheda cliente:** pagina per cliente con anagrafica, totali collegati
  (preventivi accettati e lavori aperti), azioni rapide e i suoi preventivi
  e lavori; da lì si creano preventivi/lavori già collegati.
- **Appartamenti:** più immobili per cliente, con ricerca indirizzo online
  a due motori gratuiti (OpenStreetMap/Nominatim + Photon, che trova anche
  vie senza città o con nomi un po' diversi): il risultato scelto risulta “verificato” con
  coordinate; l'inserimento a mano risulta “non verificato”. **Collegabili**
  (tendina nei moduli, filtrata per cliente) a preventivi e lavori: compaiono
  nelle schede, nelle ricerche e come “Immobile” nel documento stampato.
- **Lavori:** collegati al cliente, stato di avanzamento, note, ricerca per
  titolo, cliente o stato, **duplicazione in un tocco** (copia “Da iniziare”
  già aperta per modificarla), **foto** dal telefono/computer (massimo 6,
  ridimensionate in automatico) in anteprima sulla scheda, provenienza
  “da preventivo n.”, riga costi (materiali usati + spese collegate).
  Il lavoro è un contenitore di **interventi programmati** (data, ora,
  titolo, stato proprio Programmato/In corso/Completato/Annullato,
  completabili e riapribili), gestiti nella scheda lavoro; il pannello
  “Prossimi interventi” in dashboard li riassume (con avvisi Oggi/Scaduto).
- **Listino prezzi:** voci con descrizione/prezzo/IVA gestite in
  Impostazioni e inseribili nei preventivi con un tocco (riempiono la
  prima riga vuota invece di aggiungerne una seconda).
- **Riepilogo:** incassi **pagati** (pagamenti preventivi + entrate
  manuali), **da incassare** (accettati meno pagato), spese registrate
  (manuali + acquisti materiali), netto, preventivi in attesa, lavori in
  corso e **promemoria** dei preventivi inviati da più di 7 giorni
  (contati dalla data del preventivo) ancora senza risposta.
- **Calendario:** vista mese/settimana/giorno degli interventi di tutti
  i lavori, con navigazione per periodo, giorno evidenziato (oggi/
  selezionato), dettaglio del giorno (stati, completa/riapri, nuovo
  intervento precompilato con la data) e salti rapidi tra le viste.
- **Soldi (sezione separata nel menu):** registro unificato di entrate e
  spese (manuali, pagamenti preventivi, acquisti materiali) con filtri per
  tipo, categoria, periodo e testo.
- **Magazzino (sezione separata nel menu):** materiali con giacenze,
  valore in magazzino, conteggio e soglia sottoscorta; movimenti di
  acquisto/utilizzo/rettifica collegati ai lavori (gli utilizzi
  alimentano il costo materiali del lavoro).
- **Telefono:** i campi dei moduli vanno in una colonna sola, pulsanti grandi
  e impilati nelle finestre (verificato a 375px). **Tasto indietro:**
  chiude il modulo aperto, poi torna alla schermata precedente in modo
  leggero (riappare com'era, con lo scorrimento, senza ridisegno né
  animazione se i dati non sono cambiati; pila `state.navHistory` +
  sentinella in cronologia in `js/events.js`); dopo aver salvato un modulo
  non lo riapre mai; dal Riepilogo esce solo con una seconda pressione
  entro 2 secondi (niente schermata iniziale a sorpresa).
- **Grafica “Rovere moderno e salvia”** (scelta il 15 dicembre 2026 sulla
  pagina di prova, poi rimossa): rovere chiaro, salvia, titoli serif,
  angoli morbidi, **logo Armadio** (`icons/logo-armadio.svg`) in app,
  pagine pubbliche, scheda di Chrome e icone installate (192/512/maskable
  rigenerate). **Pulsanti piatti**: premendo cambiano leggermente colore
  (e ondina al tocco; niente vibrazione, niente spessore — correzione
  utente del 15 dicembre dopo la prima versione a pressione).
  Palette unica in [`css/theme.css`](css/theme.css); pagine pubbliche
  (landing/Privacy/Termini/Aiuto) in [`css/public.css`](css/public.css):
  cambiare tema tocca quasi solo `theme.css`.
- **Menu telefono a 4 voci + azioni rapide:** la barra in basso mostra
  4 voci — le 3 scelte in Impostazioni → “Menu del telefono” (salvate per
  dispositivo in `idesk_menu_settings`) più **Impostazioni sempre, ultima
  a destra**; le altre categorie stanno nel cassetto che si apre
  **trascinando in su la barra stessa** (nessuna linguetta “Altro”:
  contenitore unico `#bottom-menu` che sale col dito/mouse; `#more-toggle`
  invisibile solo per tastiera). Pulsante tondo “+” in basso a
  destra con preventivo/lavoro/intervento/cliente/entrata/spesa/materiale
  (disattivabile nelle stesse Impostazioni). Su PC il menu laterale resta
  completo con tutte le voci; con finestra bassa solo le voci scorrono in
  verticale (barrina quando serve), con logo in cima e riquadro
  utente/logout sempre ancorati in fondo.
- **Checklist “primi passi”:** nel Riepilogo guida i nuovi utenti in 4 passi
  (dati attività, primo cliente, primo preventivo, prima stampa); sparisce a
  passi completati.
- **Modalità gratuita attuale (decisione 15 dic 2026):** funzioni prima dei
  soldi. Nessuna scadenza: il contatore di prova è pronto nel codice ma spento
  (`trialDays: 0`); la registrazione è aperta, con interruttore per la
  modalità su invito (`allowPublicSignup`).
- **Dati attività completi:** nome, telefono, indirizzo, P.IVA, email, IVA
  predefinita, prefisso numeri e **logo** (ridimensionato in automatico);
  compaiono sui preventivi stampati e si sincronizzano tra PC e telefono.
- **Esportazione e ripristino dati:** backup completo (file JSON con tutti
  i dati, versione 2) e file CSV per clienti, preventivi e lavori;
  **importazione del backup** dalle Impostazioni (i dati si aggiungono a
  quelli attuali con collegamenti rimappati e nuovi ID; i dati attività
  del file sostituiscono quelli salvati).
- **Eliminazione account/dati:** in Prova locale cancella subito i dati di
  prova; con account chiama la funzione del database (serve la migrazione,
  vedi §4).
- **Pagina pubblica** di presentazione con funzioni, prezzo e domande
  frequenti; pagine **Privacy**, **Termini di servizio** e **Guida/Aiuto**
  collegate.
- **Impostazioni:** dati attività, stato collegamento, installazione dell'app, uscita.
- **PWA installabile** su PC e telefono.
- **Sicurezza:** regole RLS; ogni account vede e modifica solo i propri dati.

## 4. Limiti e cose non verificate

- Il prodotto **non è ancora validato** con altri artigiani e non ha clienti
  paganti.
- Il **primo accesso reale** dell'artigiano su PC e telefono non è stato
  verificato: dipende dal suo account.
- **Registrazioni: deciso il 15 dicembre — aperte a tutti**
  (`allowPublicSignup: true` nell'app; lato Supabase confermato attivo alla
  lettura del 15 dicembre: `disable_signup` non impostato). Nell'app esiste
  comunque l'interruttore per la modalità su invito.
- Le **attivazioni amministratore** sono in [`docs/ADMIN-SETUP.md`](docs/ADMIN-SETUP.md):
  canale automatico delle migrazioni attivo e provato il 15 dicembre 2026 —
  le tre migrazioni (cancellazione, appartamenti, collegamento) sono
  applicate sul database vero tramite segreti GitHub, senza valori in codice
  o in chat. Redirect email e controllo backup hanno canali automatici
  (flussi manuali in GitHub Actions): token aggiornato il 15 dicembre con
  i permessi (`auth_config_read`/`auth_config_write`, `backups_read`, più
  i precedenti per le migrazioni — verificato che il flusso migrazioni
  funziona anche col nuovo token). Indirizzi di recupero **applicati e
  riverificati via flusso** (Site URL di produzione + i tre indirizzi in
  `uri_allow_list`); controllo backup eseguito: 0 backup automatici,
  atteso col piano gratuito. Prova del recupero password con email vera:
  superata dall'utente il 15 dicembre. Le parti a pagamento (piano Pro, dominio, email)
  sono rinviate.
- I dati della **Prova locale** non vengono migrati automaticamente al cloud.
- La **numerazione dei preventivi** è proposta dal browser (con prefisso
  personalizzabile): due dispositivi potrebbero proporre lo stesso numero.
- Il **promemoria preventivi** conta i giorni dalla data del preventivo,
  perché non è salvata una data di invio.
- Le **foto dei lavori** sono immagini ridotte salvate nei dati del lavoro
  (massimo 6): in Prova locale occupano spazio del browser; lo storage
  dedicato su Supabase è un'evoluzione futura se servono gallerie grandi.
- Lo **smoke test gira in CI** dal 15 dicembre 2026 (job «Test automatico
  (Chrome)» con server locale e Chrome headless, 58/58 al primo giro);
  resta avviabile in locale come da [`tests/README.md`](tests/README.md).
- L'**esportazione dei dati** esiste (backup JSON e CSV). Con il piano
  gratuito Supabase **non** offre backup automatici (sono del piano Pro):
  il controllo via API è predisposto (serve `backups_read` nel token) e
  l'export manuale resta la rete di sicurezza finché si vende.
- L'**eliminazione con account** è attiva: la migrazione
  [`20261215120000_cancellazione_account.sql`](supabase/migrations/20261215120000_cancellazione_account.sql)
  è stata applicata il 15 dicembre 2026 via flusso automatico.
- Le pagine **Privacy** e **Termini** sono bozze con campi tra parentesi quadre
  (titolare, contatti, foro) da completare e far rileggere prima della vendita.
- La pagina pubblica usa il prezzo ipotesi del piano (24 €/mese + IVA, prova
  30 giorni) e un'email di assistenza da sostituire.

## 5. Prossimi passi

| Priorità | Attività | Note |
|---|---|---|
| Alta | Correggere i difetti ad alta priorità di `docs/STANDARD.md` §10 (DT-1 importi, DT-2 promemoria, DT-3 pulsante +, DT-6 CDN, DT-11 numeri unici, DT-13 dati locali) | Uno per compito, con test nuovo |
| Alta | Riverifica utente (grafica, menu trascinabile, tasto indietro, clienti non eliminabili) e importazione del file di prova, poi testi legali/dati definitivi per la vendita | Fatte 15–16 dicembre: pagamenti, conversione preventivo→lavoro, foto, soldi/magazzino separati, WhatsApp, interventi+calendario, listino, import backup, grafica Rovere con logo Armadio, menu telefono a 4 voci trascinabile, pulsante +, indietro leggero, pulsanti piatti, clienti con lavori/preventivi non eliminabili. Restano: riverifica dell'utente dal telefono installato, file `idesk-dati-prova.json` da importare nell'account personale (sessione già autenticata), Privacy/Termini senza segnaposto (servono dati dell'utente), email assistenza e prezzo definitivi in landing |
| Media | Attivare e provare il backup del database | Export **e import** manuali disponibili e provati; controllo API eseguito (0 backup automatici, atteso col gratuito): piano Pro quando si vende |
| Media | Prova con i primi artigiani | Solo dopo i punti sopra (decisione utente: prima un prodotto vendibile, poi gli artigiani) |
| Bassa | Pagamenti/abbonamenti, server pagato, app Android | Solo dopo funzioni validate e primi utenti |

## 6. File e documentazione

### Applicazione

| File | Responsabilità |
|---|---|
| [`index.html`](index.html) | Schermate, modali e area di stampa |
| [`css/style.css`](css/style.css) | Grafica responsive (PC/telefono) e stampa |
| [`css/theme.css`](css/theme.css) | Tema unico Rovere moderno e salvia: tutti i colori e le scelte grafiche (unico punto da modificare per cambiare tema) |
| [`css/public.css`](css/public.css) | Stili delle pagine pubbliche (landing, Privacy, Termini, Guida/Aiuto) |
| [`js/utils.js`](js/utils.js) | Aiuti, icone, stato, profilo, costanti |
| [`js/store.js`](js/store.js) | Magazziniere dei dati (locale o Supabase) |
| [`js/auth.js`](js/auth.js) | Schermate, ingresso/uscita, accessi e avvio |
| [`js/render.js`](js/render.js) | Rendering delle sezioni |
| [`js/modals.js`](js/modals.js) | Finestre e moduli (preventivi, lavori, appartamenti) |
| [`js/actions.js`](js/actions.js) | Azioni dei pulsanti |
| [`js/print.js`](js/print.js) | Stampa del preventivo |
| [`js/events.js`](js/events.js) | Collegamento dei comandi e avvio (chiama `boot()`) |
| [`js/config.js`](js/config.js) | URL e chiave pubblica Supabase (unico punto da modificare) |
| [`service-worker.js`](service-worker.js) | Cache offline e aggiornamenti PWA |
| [`manifest.json`](manifest.json) | Nome, icone e colori per l'installazione |
| [`supabase/schema.sql`](supabase/schema.sql) | Schema completo del database + RLS |
| [`supabase/migrations/`](supabase/migrations/README.md) | Migrazioni per database già esistenti |

### Documentazione

L'indice completo, con l'ordine di lettura per un programmatore esterno, è in
[`docs/README.md`](docs/README.md). I documenti principali:

| Documento | A cosa serve |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Come è fatta l'app e come funziona |
| [`docs/CODE-MAP.md`](docs/CODE-MAP.md) | Dove si trova ogni funzione; ricette per modifiche comuni |
| [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md) | Tabelle, campi e regole di sicurezza |
| [`docs/TESTING.md`](docs/TESTING.md) | Checklist manuale e test automatico |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Perché sono state prese certe scelte (ADR) |
| [`docs/STANDARD.md`](docs/STANDARD.md) | Regole tecniche obbligatorie e difetti noti |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Workflow, autocontrollo e cosa aggiornare |
| [`SECURITY.md`](SECURITY.md) | Sicurezza, chiavi e checklist prima di pubblicare |
| [`CHANGELOG.md`](CHANGELOG.md) | Storia delle versioni |
| [`DIARIO.md`](DIARIO.md) | Storia delle sessioni di lavoro |
| [`tests/`](tests/README.md) | Smoke test dei flussi principali |

## 7. Come provare e verificare

- **In locale:** apri `index.html`, oppure dalla cartella lancia
  `python -m http.server 8765` e apri http://127.0.0.1:8765/
- **Prova locale:** premi “Prova locale (senza account)”.
- **Cloud:** accedi con l'account dell'artigiano.
- **Sintassi:** `node --check js/app.js` (e gli altri file JavaScript).
- **Smoke test:** `node tests/smoke.mjs` con Chrome in debug remoto; istruzioni
  complete in [`tests/README.md`](tests/README.md).
- **Pubblicazione:** commit + push su `main`; attendere GitHub Pages, poi
  verificare il sito e i documenti online.

## 8. Vincoli e decisioni

- Solo **HTML, CSS e JavaScript**, Supabase via CDN, nessun sistema di build.
- Deve funzionare su **GitHub Pages** con percorsi relativi.
- **PC:** menu laterale. **Telefono:** barra in basso e pulsanti grandi.
- La configurazione del database si cambia **solo** in `js/config.js`.
- Usare solo la **chiave pubblica**; mai la chiave segreta (`service_role`).
- Tutti i dati passano da `Store`; i dati utente passano sempre da `esc()`.
- `HANDOFF.md` e `DIARIO.md` sono pubblici: **niente password o dati personali**.
- Le motivazioni complete sono in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## 9. Domande aperte

- Nome e dominio definitivi.
- Prezzo definitivo dopo le interviste.
- Chi risponde all'assistenza e con quali orari.
- Budget per legale, dominio, email e strumenti.

Altre decisioni sono elencate in [`PIANO-PRODOTTO.md`](PIANO-PRODOTTO.md) §13.

## 10. Come aggiornare questo file

- Aggiornalo a fine sessione, **sostituendo** le informazioni vecchie.
- Qui va solo lo **stato attuale**: la storia cronologica va in `DIARIO.md`.
- Non inserire segreti, password o dati personali.
- Mantienilo breve: se un dettaglio è tecnico e stabile, mettilo in `docs/`.
