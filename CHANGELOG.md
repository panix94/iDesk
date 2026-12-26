# Changelog — iDesk

Tutte le modifiche importanti del progetto.
Formato basato su [Keep a Changelog](https://keepachangelog.com/it/1.1.0/);
versioni con [Semantic Versioning](https://semver.org/lang/it/).

## [Unreleased]

### Added
- **Card più compatte:** se c’è posto, stato, importi e dati brevi stanno a destra del titolo; quelli lunghi vanno sotto.
- **Rubrica a card:** Chiama e WhatsApp sempre a destra di ogni cliente, spenti se manca il telefono; toccando la card si apre la scheda.
- **Versioni del preventivo:** «Il cliente chiede modifiche» crea la versione dopo, già compilata. In elenco si vede l'ultima, quella prima si apre dalla scheda; l'acconto già pagato conta anche sulla nuova.
- **Ogni passaggio del preventivo chiede conferma**, anche Invia. Nuovi «Annulla preventivo» e «Riapri»; tolti «Torna a…» e «Variante». «Duplica» fa un preventivo indipendente.
- **Intervento da leggere**, come il lavoro, con «Modifica» in fondo. In modifica, su lavoro e intervento, i pulsanti in alto spariscono.
- **Oggi più ordinata:** tutte le righe hanno titolo, sotto quando e chi, e si aprono toccandole. Nei preventivi da sollecitare resta solo «Sollecita». Ogni blocco ha un'icona colorata accanto al titolo. «In agenda» mostra tutta la giornata di oggi e poi quella di domani.
- **Note** nel menu, con giorno e ora di avviso facoltativi: da quel momento compaiono in Oggi, finché non tocchi «Fatto».
- **Tutti gli elenchi sono a card**: clienti, preventivi, lavori, soldi, magazzino, listino, Oggi e schede.
- **Misure di un appartamento**: muri, mobili e vani con larghezza, altezza e profondità in centimetri, nota e foto. Si vedono e si aggiungono anche dai lavori di quell’appartamento; entrano nel backup e nel file per Excel.
- **Preventivi e rapporti senza riferimenti a iDesk** e senza l'indirizzo del sito; il PDF prende il nome del preventivo o del lavoro.
- **Percorso in alto in tutti i moduli a passaggi**: Cliente, Lavoro, Titolo, Orario… al posto di «Passo 1 di 4». Si vede a che punto si è e, toccando un punto già fatto, ci si torna.
- **Foto del lavoro divise per intervento**, con pulsanti che portano data e titolo. Tolto il filtro prima, durante, dopo.
- Nuovo intervento: prima il titolo, poi l’orario.
- Scheda del lavoro: «Concludi lavoro» al posto di «Chiudi lavoro»; tolto il pulsante Foto in alto, perché le foto sono più in basso.
- **iDesk resta veloce con anni di dati**: liste a 50 righe alla volta con «Mostra altri», ricerche e conti più rapidi.
- **Foto che non si caricavano** se l'attività ha un logo: il logo adesso sta in una tabella sua. Si sposta da solo al primo accesso.
- **Dati di esempio** con 5 acquisti e 8 foto disegnate (6 di lavori, 2 ricevute). Se le foto non si caricano, il resto degli esempi resta e si legge il motivo.
- **Cliente privato oppure azienda o altro** (condominio, negozio, studio): si sceglie nel modulo e si vede in rubrica, nella scheda e nella ricerca. Quelli già scritti restano privati.
- **Soldi:** un pagamento di un preventivo si legge «Pagamento» e il nome del cliente; entrate in verde e spese in rosso, titolo e cifra; più spazio fra un mese e l'altro.
- **Partita IVA e persona di riferimento** per i clienti non privati, facoltative. La Partita IVA esce anche sul preventivo stampato.
- **Rapporto del lavoro** da stampare o salvare in PDF: per il cliente, senza costi e senza note, oppure per te, con i conti; con le foto prima, durante e dopo.
- **Scelta del cliente con la ricerca** in tutti i moduli: per nome, telefono, indirizzo o appartamento, con gli ultimi usati già pronti. In entrate, spese e movimenti «nessun cliente» è un pulsante a parte.
- **File per Excel** di ogni archivio, da Impostazioni: anche appartamenti, pagamenti, interventi, entrate e spese, acquisti, magazzino e listino. I numeri hanno la virgola, come vuole l'Excel italiano.
- «Ti restano» nei lavori senza preventivo accettato: incassato meno speso.
- Se una foto non si carica, il riquadro dice il motivo.
- Tasto «+» del telefono: voci brevi (Preventivo, Lavoro, Cliente…), senza «Nuovo» ripetuto.
- Un prezzo o una quantità con più di due decimali, in acquisti e movimenti, si rifiuta con un messaggio invece di arrotondarsi di nascosto.
- Un doppio tocco su «Avanti» non salva e non salta passaggi; se cade la rete, riprovando non nasce una seconda entrata o spesa.
- **Registro Soldi** diviso per mese, con entrate, spese e netto di ognuno; 50 righe alla volta.
- **Conti del lavoro**: preventivato, speso, incassato e margine senza IVA, nella scheda e nell'elenco.
- **Pagamenti** registrati uno per uno: due dispositivi insieme non se li cancellano e non incassano più di quanto manca; riprovando dopo un errore di rete non nascono doppioni.
- **Materiale** dal magazzino direttamente da un lavoro o da un intervento; nell'intervento si legge che cosa si è usato.
- **Tutti i moduli a card**: un passaggio alla volta, prima il cliente. Quello che si sa già si salta; modificando, Salva è in ogni card.
- **Entrate e spese in due moduli separati, a card**: cliente, lavoro se serve, poi il resto. Possono avere allegati.
- Chiudendo un modulo con dati non salvati iDesk chiede conferma.
- Impostazioni: ingranaggio in alto nel menu del PC, accanto al nome iDesk.
- **Acquisti** con più righe (magazzino, lavoro, attività), totali con IVA e ricevuta in foto o PDF.
- **Foto del lavoro**: più foto insieme anche dalla fotocamera, "Riprova" se cade la rete,
  prima/durante/dopo, didascalia, schermo intero e condivisione. Stanno nell'archivio
  privato, senza più il limite di 6. Eliminando un lavoro si eliminano anche le sue foto.
- **Interventi senza "Inizia"**: all'ora prevista iniziano da soli. Dalla scheda si
  dice "Completato" o "Saltato"; uno annullato resta in Oggi, "Da programmare".
- **Stato del lavoro automatico**: Da iniziare, Programmato, In corso; "Chiuso" si
  sceglie dalla scheda. Tolte le tendine degli stati di lavori e interventi.
- **Indirizzi scelti da un elenco di vie vere**, per clienti e appartamenti; il numero
  civico ha la sua casella. Se la via non è nell'elenco iDesk chiede conferma. Tolta
  la scritta "Verificato".
- **Lavoro sempre con cliente e appartamento**; nella sua scheda i pulsanti "Spesa" e
  "Pagamento", con chiamata e WhatsApp accanto al nome del cliente.
- Un nuovo cliente può avere subito il suo indirizzo come appartamento.
- **Piano e interno** dell'appartamento, facoltativi: si leggono sul lavoro, in Oggi, in
  Agenda e sul preventivo stampato.
- **Scheda dell'appartamento**: come si entra, chi chiamare, i suoi lavori, "Nuovo lavoro".
  "Cerca" trova anche gli appartamenti e i referenti.
- **Numeri dei preventivi mai doppi**, nemmeno da due dispositivi: li dà il database.
- **Quanto manca da incassare** tiene conto degli acconti su altri preventivi dello stesso lavoro.
- **Più preventivi per lavoro**: "Nuovo preventivo" e "Variante" dalla scheda, uno solo accettato.
  "Trasforma in lavoro" crea il lavoro una volta sola. Backup versione 3 (i vecchi si importano ancora).
- **Stato del preventivo a passaggi**: Invia, Accettato o Rifiutato, e "Torna a…" se si sbaglia.
  Tolta la tendina dello stato.
- **Tipo e referente sul posto** dell'appartamento: chi apre si chiama dalla scheda del lavoro
  e da Oggi; le note di accesso si leggono nel lavoro.
- **Menu laterale** con nome e logo dell'attività. Foto dei lavori solo nella scheda.
- **Archivio privato di foto e documenti** (passi 0.7a e 0.7b): database e funzioni sono
  pronti, anche nel backup. Nell'app non si vede ancora niente.
- **Calendario del telefono** (passo 2.6): un intervento, o tutta la settimana, in un
  file da aprire per aggiungerlo al proprio calendario.
- **Sposta e ripeti un intervento** (passo 2.4): su PC trascinandolo nell'agenda,
  ovunque con "Sposta"; "Ripeti" crea lo stesso intervento in altri giorni.
- **Avviso di sovrapposizione** (passo 2.3): mentre scegli data e ore, iDesk dice
  con quali interventi si accavalla. Puoi salvare lo stesso.
- **Agenda del giorno a ore** (passo 2.2), anche sul telefono: ogni intervento al
  suo posto con cliente, immobile e indirizzo. Nel mese, sul telefono, un pallino
  colorato per intervento.
- **Apertura veloce** (passo 0.8d): iDesk si apre subito dalla copia salvata,
  anche con poco segnale. La versione nuova si scarica da sola e compare
  "Nuova versione disponibile, Aggiorna".
- **Orari degli interventi** (passo 2.1b): inizio, fine, "Tutto il giorno" e
  "Assegnato a". In agenda ogni intervento occupa le sue ore.
- **Orari veri degli interventi, solo database** (passo 2.1a): inizio, fine,
  tutto il giorno, assegnato. Nell'app non si vede ancora niente.
- **Pagine pubbliche con il nuovo aspetto** (presentazione, aiuto, privacy,
  termini): stessi colori dell'app e schermate vere al posto dei riquadri.
- **Foto del lavoro**: Salva aspetta le foto ancora in preparazione; prima si
  perdevano senza avviso.
- **Correzioni alle schede**: Modifica parte sempre dai dati più recenti;
  "Crea il lavoro" toccato due volte crea un lavoro solo; un lavoro riaperto
  non torna "Completato"; più foto di fila; un doppio tocco non avvia
  l'intervento dopo. In Oggi "Dopo" si chiama "In agenda".
- **Avviso «modificato su un altro dispositivo»** (passo 0.6b, DT-12): un
  salvataggio non sovrascrive più le modifiche fatte altrove.
- **Pagina protetta** (passo 0.8b): l'app carica codice e contatta indirizzi
  solo da un elenco preciso.
- **Password nuove di almeno 8 caratteri** (passo 0.8c); chi ne ha una più
  corta entra come prima.
- **L'app si apre anche senza rete** (passo 0.8a, DT-6): la libreria
  Supabase ha una versione fissa, controllata e salvata sul dispositivo.
- **Oggi rifatta**: in cima l'intervento di adesso con "Portami lì",
  "Chiama" e "Intervento finito"; poi cosa viene dopo, "Da sistemare",
  i soldi del mese e i lavori aperti.
- **Schede da leggere** per preventivi e lavori: totale, voci, passi, soldi e
  foto; "Modifica" apre il modulo.
- **Agenda** (prima "Calendario"): su PC si apre sulla settimana divisa in
  ore.
- **Cerca**: una ricerca sola fra clienti, preventivi e lavori.
- **Invia su WhatsApp**: numero, voci e totale del preventivo nel messaggio.
- **Menu nuovo**: Oggi, Agenda, Lavori, Preventivi, Clienti. Sul telefono la
  barra ha Oggi, Agenda, +, Lavori, Altro.
- **Nuovo aspetto** (tema Metro rifatto): fondo neutro, menu laterale
  grafite, giallo solo per l'azione principale. Preventivi, lavori e clienti
  in elenchi compatti; la riga si apre toccandola ovunque e le azioni
  (stampa, pagamenti, duplica, elimina) stanno dentro. Un titolo solo per schermata
  (DT-4). In Oggi gli appuntamenti vengono prima della guida iniziale.
  Finestre con X e Salva sempre visibili, senza Annulla.
- **Stampa protetta**: con modifiche non salvate l'app chiede prima di
  salvare, così non esce un preventivo vecchio.
- **Menu "Altro"**: si chiude toccando fuori o scorrendo.
- **Logo nuovo, «Anta»**: due ante, una che si apre, in giallo, bianco e
  grafite; anche icona dell'app e della scheda del browser.
- **Tocco più delicato**: via il rettangolo azzurro del telefono.
- **Tasto indietro corretto**: premuto più volte di fila non esce più
  dall'app e non la ricarica (compariva il logo di avvio).
- **Data dell'ultima modifica** scritta dal database su tutte le righe
  modificabili (passo 0.6a). Migrazione `20261224100000_updated_at.sql`.
- **Righe più leggibili** in Soldi, Magazzino, Listino e nella finestra del
  lavoro: nome sopra, dettaglio sotto, niente fuori dallo schermo.
- **Collegamenti fissi**: il cliente di un lavoro e il lavoro di un
  intervento si scelgono alla creazione; in modifica si leggono ma non si
  cambiano.
- **Un solo aspetto, Metro**, per tutti: in Impostazioni non c'è più la
  scelta del tema (decisione del 23 dicembre 2026).
- **Avvio più leggero** (passo 0.5, DT-8): 9 richieste invece di 17; se il
  caricamento si interrompe restano visibili i dati di prima.
- **Aggiorna i dati** in Impostazioni → «I tuoi dati»: mostra le modifiche
  fatte da un altro dispositivo (passo 0.4).
- **Salvataggi più veloci** (passo 0.4, DT-7, DT-24): ogni salvataggio fa al
  massimo 2 richieste invece di circa 17; l'importazione del backup inserisce
  i dati a gruppi, una richiesta per tabella.
- **Dati di esempio nell'account** (passo 0.3): pulsanti «Carica dati di
  esempio» ed «Elimina dati di esempio» in Impostazioni e, con account
  vuoto, nel riquadro «Per iniziare» di Oggi. Carica 113 righe inventate
  (8 clienti, 11 immobili, 12 preventivi, 9 lavori, 26 interventi,
  movimenti di soldi e magazzino, listino) con date relative a oggi,
  tutte con `is_sample = true`; l'eliminazione chiede conferma, toglie
  solo le righe di esempio e lascia intatti i dati veri (anche se
  collegati a un esempio). Migrazione
  `20261223120000_dati_esempio.sql` (colonna `is_sample` su tutte e 9 le
  tabelle); backup JSON, importazione e CSV riportano il segno di esempio.
- **Aspetto a scelta** in Impostazioni: tre temi (Betulla, Metro, Noce
  scuro) più Automatico, che segue la modalità chiara/scura del
  dispositivo. Caratteri inclusi nell'app, funzionano anche offline.
- Recupero password via email e scelta della nuova password.
- Dati attività completi: nome, telefono, indirizzo, P.IVA, email, IVA
  predefinita e prefisso personalizzabile per i numeri dei preventivi.
- I dati attività compaiono sui preventivi stampati.
- Esportazione dei dati: backup completo in formato JSON e file CSV per
  clienti, preventivi e lavori.
- Logo dell'attività: caricamento con ridimensionamento automatico e stampa
  sui preventivi.
- Pagina pubblica di presentazione, con pagine Privacy e Termini di servizio.
- Eliminazione account/dati dalle Impostazioni (in cloud richiede la
  migrazione `20261215120000_cancellazione_account.sql`).
- Checklist “primi passi” nel Riepilogo per i nuovi utenti.
- Pagina Guida/Aiuto (`aiuto.html`) con le istruzioni operative.
- Modalità gratuita senza scadenza (contatore di prova pronto ma spento) e
  interruttore per la registrazione solo su invito.
- Guida amministratore `docs/ADMIN-SETUP.md` per le attivazioni su
  Supabase, dominio ed email (parti a pagamento rinviate).
- Duplicazione preventivo in un tocco (nuova bozza con nuovo numero, aperta
  per la modifica) e ricerca in Preventivi e Lavori.
- Scheda cliente completa: anagrafica, totali, azioni rapide e storico
  preventivi/lavori del cliente.
- Appartamenti per cliente (uno o più) con ricerca indirizzo online su
  OpenStreetMap: risultato scelto = “verificato” con coordinate salvate,
  inserimento a mano = “non verificato”.
- Nuova tabella `apartments` su Supabase con migrazione dedicata; senza
  migrazione l'app avvisa e continua a funzionare senza appartamenti.
- Collegamento appartamento a preventivi e lavori: tendina nei moduli
  (filtrata per cliente), riga “Appartamento” nelle schede e nelle ricerche,
  e indirizzo dell'immobile nel preventivo stampato/PDF. Senza la migrazione
  di collegamento l'app salva i documenti senza collegamento e avvisa.
- Caricamento automatico delle migrazioni Supabase tramite GitHub Actions
  (`supabase-migrate.yml` + CLI ufficiale); migrazioni rinominate con
  timestamp unico. Attivazione con due segreti del repository (vedi guida
  amministratore): finché non sono inseriti, le migrazioni restano da
  applicare a mano.
- Promemoria nel Riepilogo: i preventivi con stato “Inviato” da più di
  7 giorni (contati dalla data del preventivo) sono elencati in un avviso,
  così è facile richiamare il cliente.
- Ricerca indirizzi appartamenti con due motori gratuiti (OpenStreetMap
  Nominatim + Photon): Photon trova anche vie scritte senza città o con
  nomi un po' diversi (es. “Vico San Donato” → “Vico di San Donato”,
  Genova). Google Maps resta un'opzione futura (prime 10.000 ricerche/
  mese gratis, ma serve un account con pagamento collegato per la chiave).
- Duplicazione lavoro in un tocco: nasce una copia “Da iniziare” (stesso
  titolo, cliente, appartamento e note) e si apre subito per modificarla.
- Flussi manuali GitHub Actions per gli URL di recupero password e per il
  controllo dei backup Supabase (vedi `docs/ADMIN-SETUP.md` §1–2 e §4:
  servono i permessi `auth_config_read`/`auth_config_write` e
  `backups_read` nel token).
- **Soldi completi e magazzino** (sezione “Soldi e magazzino”): pagamenti
  dei preventivi (acconti/saldi con data e metodo, pagato/mancante sulla
  scheda), conversione del preventivo accettato in lavoro collegato,
  entrate/spese manuali collegate ai lavori, registro unificato con filtri
  (tipo, categoria, periodo, testo) e statistiche spese/netto; magazzino
  materiali con giacenze, valore, soglia sottoscorta e movimenti di
  acquisto/utilizzo/rettifica (gli utilizzi alimentano il costo materiali
  del lavoro). Foto dei lavori dal telefono/computer (massimo 6,
  ridimensionate in automatico) in anteprima sulla scheda lavoro.
- **Solleciti e scadenze:** pulsante WhatsApp con messaggio già scritto
  sui preventivi inviati (scheda e promemoria); data di intervento sui
  lavori con pannello “Prossimi interventi” in dashboard (oggi/domani/
  scaduti) e avvisi sulla scheda lavoro.
- **Listino prezzi:** voci salvate (descrizione, prezzo, IVA) gestite in
  Impostazioni e inseribili nei preventivi con un tocco.
- **Interventi schedulati e calendario:** un lavoro contiene più
  interventi programmati (data, ora, titolo, note), ognuno con stato
  proprio completabile e riapribile; nuova vista Calendario con raggruppamenti
  mese, settimana e giorno, dettaglio del giorno e navigazione per
  periodo. Il pannello “Prossimi interventi” della dashboard ora legge
  gli interventi (la vecchia data singola del lavoro resta solo storica).
- **Menu separati:** “Soldi” (registro entrate/spese) e “Magazzino”
  (materiali e movimenti) sono due voci e due schermate distinte, anche
  nella barra in basso del telefono.
- **Pulsante tondo "+" (azioni rapide):** in basso a destra, su telefono
  - **Passo grafico 2 (17 dicembre 2026):** barra a 5 voci con "+" al centro, azioni rapide sopra la barra, tendina "Altro" che sale senza spostare la barra; removuto FAB in basso a destra; nuovi stili .bottomnav (5 colonne), .bottom-new, .bottom-sheet sopra la barra, .quick-menu pannello superiore; smoke test 112/113.
  e PC, apre un piccolo menu con nuovo preventivo, nuovo lavoro, nuovo
  intervento, nuovo cliente, nuova entrata, nuova spesa e nuovo materiale.
- **Clienti più completi:** campo email e più telefoni per cliente, con
  prefisso staccato dal numero (+39 predefinito; salvati in forma
  internazionale). Nella scheda cliente ogni numero ha i suoi pulsanti
  Chiama/WhatsApp e l’email è cliccabile.
- **Menu del telefono personalizzabile:** in Impostazioni → “Menu del
  telefono” si scelgono le 3 voci della barra in basso (la quarta è
  Impostazioni, sempre presente e ultima a destra; le altre categorie
  stanno nella tendina che si apre tirando su la barra) e se mostrare il
  pulsante “+”. Le scelte sono per dispositivo.
- Controllo automatico in CI: una modifica a CSS/JS/HTML dell'app senza
  aggiornamento della cache PWA blocca la pubblicazione (prima andava
  ricordata a mano). Indirizzi dei motori di ricerca indirizzi raccolti
  in costanti uniche nel codice (`js/modals.js`).

- **Importazione del backup:** dalle Impostazioni si può ripristinare un
  file JSON di backup (ora completo di appartamenti, interventi, soldi,
  magazzino e listino): i dati si aggiungono a quelli attuali con
  collegamenti ricostruiti e nuovi ID, i dati attività del file vengono
  applicati. Prima il backup si poteva solo scaricare.

### Changed
- **Prova locale tolta** (23 dicembre 2026): via il pulsante “Prova locale” e
  la parte locale di ogni metodo di `Store`; l'app usa solo Supabase. Chi ha
  ancora dati di prova nel browser vede nella schermata di accesso “Hai dati
  di prova su questo dispositivo: scaricali”, scarica il backup JSON senza
  cancellare nulla e lo importa dopo l'accesso. Cache `idesk-v48`. Smoke test
  132/132 in locale sul client Supabase finto, 147/147 con la parte cloud.
- **Controlli GitHub con il database di prova** (23 dicembre 2026): il
  lavoro `smoke` passa `IDESK_TEST_URL` e `IDESK_TEST_KEY` allo smoke test;
  su `main` la parte cloud saltata vale come errore; `concurrency` mette in
  coda i run così un solo test alla volta usa il database di prova. Un
  nuovo controllo in `tests/smoke.mjs` verifica il flusso (due segreti,
  coda, obbligo su `main`).
- **Smoke test sul database di prova** (23 dicembre 2026): `tests/smoke.mjs`
  aggiunge una parte cloud, attiva solo con `IDESK_TEST_URL` e
  `IDESK_TEST_KEY`; senza variabili scrive «Parte cloud saltata». Usa due
  utenti finti con email e password casuali mai stampate, salva e rilegge
  dopo ricarica cliente, preventivo, lavoro e intervento, verifica che
  l'utente B non veda i dati di A e cancella entrambi con
  `delete_my_account()`. Configurazione incompleta, database vero e chiavi
  `service_role` vengono rifiutati prima di ogni accesso.
- **Database di prova prima di quello vero** (22 dicembre 2026): il flusso
  «Migrazioni Supabase» prepara e verifica schema, migrazioni e RLS su un
  progetto di prova separato e solo se tutto riesce applica al database
  vero. Permessi del token e segreti descritti in `docs/ADMIN-SETUP.md`.
- **Calendario più grande** (18 dicembre 2026): titolo, filtri e periodo
  nella barra in alto, tolte le scritte ripetute e l'elenco sotto. Le
  attività stanno tutte dentro il loro giorno: toccandone una si apre la
  scheda dell'intervento, toccando il giorno si apre la vista giorno con
  "Nuovo intervento". Sul telefono la settimana è un giorno sotto l'altro.
  Cache `idesk-v47`.
- **Riquadro “Da sollecitare” più compatto** (18 dicembre 2026): tolta la
  frase “Inviati da più di 7 giorni: vale la pena richiamare il cliente.”;
  nome cliente e importo sulla prima riga, numero, data e pulsanti
  Sollecita/Apri sulla seconda. Altezza ridotta di circa la metà a parità
  di preventivi, senza rimpicciolire i pulsanti. Cache `idesk-v44`.
- **Passo grafico 4 — finiture dei temi** (18 dicembre 2026): raggi degli angoli tokenizzati con variabili `--radius` e `--radius-sm` definiti in tutti e tre i temi (Betulla 10/4/12 px, Metro 6/4 px, Noce 20/12 px); angoli Metro squadrati (`--radius: 6px` invece di 8px); linguetta attiva gialla `.nav-item.active::before` resa visibile con `.side-nav { margin-left: -16px; padding-left: 16px; }`; titoli pannello Metro aumentati a 19px; tutti i raggi degli angoli componenti tokenizzati (`var(--radius)` per contenitori grandi, `var(--radius-sm)` per bottoni/inputs/controls); cache PWA portata a `idesk-v45`. Smoke test 119/119.
- **Rubrica dei clienti** (18 dicembre 2026): elenco alfabetico raggruppato
  per lettera; toccando un nome compaiono Chiama, WhatsApp (sul primo
  telefono) e Apri la scheda. Modifica ed eliminazione stanno solo nella
  scheda cliente, in fondo e separate; un cliente con preventivi o lavori
  collegati non si elimina e la scheda spiega il perché; dopo
  l'eliminazione si torna alla rubrica. Cache `idesk-v43`.
- **Home "Oggi"** al posto del vecchio Riepilogo: data e saluto del
  giorno, agenda degli interventi di oggi con ora, cliente, indirizzo e
  pulsanti "Portami lì" (Google Maps), "Chiama", "Inizia/Completa";
  pannello "Da sollecitare" per i preventivi inviati da più di 7 giorni;
  "Soldi di {mese}" con incassato, totale accettato, nastro della
  percentuale, mancante e spese del mese; "Lavori aperti" con passi
  fatti. Spariscono le sei schede numeriche dalla home (i numeri restano
  nelle sezioni Soldi e altrove); la voce di menu si chiama "Oggi".
  Nuovi `css/home.css` e `js/home.js`, icone `today` e `route`, firme
  dei temi per la home (puntini in Betulla, righello in Metro, riquadri
  senza bordi in Noce), cache `idesk-v42`.
- **Grafica rifatta — tema "Rovere moderno e salvia"** (scelto sulla pagina
  di prova `prove-grafiche.html`, poi rimossa): rovere chiaro e salvia,
  angoli morbidi, nuovo logo “Armadio” in tutta l'app, nelle pagine
  pubbliche, come icona della scheda di Chrome e come icona installata
  (192/512 e variante maskable Android rigenerate da
  `icons/logo-armadio.svg`). Pulsanti piatti ovunque: premendo cambiano
  leggermente colore, ondina al tocco, niente vibrazione (la prima
  versione a pressione con spessore è stata tolta su richiesta).
  Barra in basso del telefono a 4 voci (Impostazioni sempre ultima a
  destra) con tendina “Altro” tirando su (prima erano 8 voci strette con
  etichette troncate).
- **Grafica rifatta — tema “Bottega” (superata dal tema Rovere)**:
  fondo carta calda, accento
  terracotta, titoli con carattere serif e ombre leggere in tutta l'app
  (schermate, accesso, stampa) e nelle pagine pubbliche. Palette in un
  solo file (`css/theme.css`): per cambiare tema si modifica solo lì.
  Le pagine pubbliche (landing, Privacy, Termini, Aiuto) condividono un
  solo foglio (`css/public.css`) invece di stili copiati. Icona
  dell'app ricolorata in terracotta.
- Codice organizzato in più file per sezione (`js/utils.js`, `store.js`,
  `auth.js`, `render.js`, `modals.js`, `actions.js`, `print.js`,
  `events.js`) al posto del singolo `js/app.js`: nessun cambio per chi
  usa l'app, più facile crescere senza confusione (ADR-010).
- Cache dell'app aggiornata (`idesk-v35`).

### Fixed
- Impostazioni non esce più dallo schermo del telefono nei temi Betulla e
  Noce (cache `idesk-v52`).
- Home "Oggi", soldi: la percentuale confrontava gli incassi del mese con i
  preventivi accettati di sempre. Ora "Incassati questo mese" è separato e
  la barra mostra quanto è stato pagato dei preventivi accettati.
- Home "Oggi": tornano gli interventi in ritardo e i prossimi; su PC tornano
  i pulsanti "Nuovo preventivo / cliente / lavoro"; sul telefono i link
  sono alti almeno 44 px; etichetta "Programmato" leggibile nel tema Metro.
  Cache `idesk-v46`.
- Calendario, dettaglio del giorno: titolo dell'intervento e nome del
  lavoro su righe separate (prima si attaccavano, es. “cappaCucina”);
  sul telefono la riga resta nello schermo e i pulsanti sono grandi
  (DT-23, UI-8).
- Calendario: la vista mese a 1366 px resta dentro lo schermo; i titoli
  lunghi finiscono con “…” invece di allargare le colonne (DT-22, UI-8).
- Telefono: in fondo alle pagine c'è più spazio, così il pulsante tondo “+”
  non copre più l'ultima scheda e i suoi pulsanti (DT-3, UI-3).
- Promemoria dei preventivi in attesa: nome cliente e numero sono separati
  (prima si attaccavano, es. “BianchiN.”); sul telefono la riga si legge
  bene e il pulsante “Sollecita” è intero (DT-2, UI-8).
- Importi: il punto delle migliaia ora c'è sempre (es. `1.000,00 €`,
  `27.577,20 €`), anche sotto i 10.000 € (DT-1, UI-1).
- Scheda cliente: le icone telefono/indirizzo erano giganti (nessuna misura
  propria nei disegni SVG); ora hanno dimensioni fisse ovunque.
- WhatsApp: con il prefisso già presente nel numero (+39…) veniva aggiunto
  una seconda volta; ora non si duplica più.
- Clienti con soli preventivi collegati: ora non si possono eliminare
  (come quelli con lavori); sulla scheda il cestino è segnato attenuato
  con i conteggi e la scritta “non eliminabile”.
- Pulsante “+” delle azioni rapide: il segno è ora un disegno vettoriale con
  attributi propri (dimensione, colore, spessore), così resta visibile
  anche con una versione precedente del foglio di stile in cache.
- Menu laterale su PC con finestra bassa: le voci (più basse, 40px) scorrono
  in verticale (barrina solo quando non ci stanno più), con logo in cima e
  riquadro utente/logout sempre ancorati e visibili in fondo.
- Tasto indietro del telefono/browser: prima usciva dall'app. Ora chiude il
  modulo aperto, poi torna alla schermata precedente in modo leggero (riappare
  com'era, senza ridisegno); dopo aver salvato un modulo non lo riapre mai.
  Dal Riepilogo esce con una seconda pressione entro 2 secondi.
- Barra del telefono trascinabile: niente più linguetta “Altro” — si trascina
  in su la barra stessa e il cassetto sale e mostra le altre categorie.
- Schermi piccoli (telefono): i campi che stavano su due colonne ora vanno in
  fila, uno sotto l'altro (Impostazioni/dati attività, finestra appartamento e
  righe del preventivo), con pulsanti grandi e impilati nelle finestre.
- Recupero password: se la nuova password è uguale all'attuale, Supabase la
  rifiuta e ora l'app lo spiega con un messaggio chiaro (“scegli una
  password diversa”) invece dell'errore generico.
- Clienti senza collegamento: lavori e preventivi senza cliente ora
  mostrano “Senza cliente” invece di “Cliente eliminato”; un cliente con
  lavori collegati non è eliminabile finché non elimini i suoi lavori
  (messaggio chiaro, niente più riferimenti orfani).
- Pulsante + dei campi quantità (righe preventivo, giacenza/soglia
  magazzino, quantità dei movimenti): saliva di 0,01 alla volta invece
  che di un'unità; ora scatta di 1 (gli importi in euro restano a
  centesimi e i decimali si possono comunque scrivere a mano).
- Icona euro nella dashboard (“Incassi totali”): l'arco era disegnato al
  contrario e tagliato, sembrava storto; ridisegnata correttamente e con
  le due barrette della stessa lunghezza (sembravano storte).

---

## [1.2.0] — 15 dicembre 2026

### Changed
- Il collegamento a Supabase è fisso in `js/config.js` e non è più modificabile
  dall'interfaccia.
- Rimossi il pulsante “Collega Supabase”, la schermata di configurazione e i
  campi/pulsante “Scollega” dalle impostazioni.
- Le impostazioni mostrano solo lo stato del database, senza permettere modifiche.

### Fixed
- Il passaggio da Prova locale al login non mostra più l'errore “libreria
  Supabase non caricata”: il client viene creato al momento del login.

### Documentation
- Aggiunti `HANDOFF.md`, `DIARIO.md`, `CONTRIBUTING.md`, `SECURITY.md`.
- Aggiunti `docs/ARCHITECTURE.md`, `docs/CODE-MAP.md`, `docs/DATA-MODEL.md`,
  `docs/TESTING.md`, `docs/DECISIONS.md`.
- Aggiunto il test automatico `tests/smoke.mjs`.
- Aggiunto il controllo di sintassi GitHub Actions.

### Removed
- Configurazione del database salvata nel browser.

---

## [1.1.0] — 15 dicembre 2026

### Added
- `js/config.js` con URL e chiave pubblica del progetto Supabase.
- L'app usa il collegamento predefinito su ogni dispositivo.

### Changed
- Non serve più reinserire URL e chiave su PC/telefono nuovi.
- La chiave pubblica è documentata come non segreta.

---

## [1.0.0] — 14 dicembre 2026

### Added
- Prima versione completa di iDesk:
  - login con email/password e Prova locale;
  - Riepilogo;
  - Clienti con ricerca, telefono, WhatsApp, indirizzo e note;
  - Preventivi con righe, IVA, totali automatici, stati e stampa/PDF;
  - Lavori con stato di avanzamento e note;
  - Impostazioni con nome attività e installazione.
- PWA con `manifest.json`, service worker e icone.
- Schema SQL Supabase con RLS.
- Pubblicazione su GitHub Pages.

[Unreleased]: https://github.com/panix94/iDesk/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/panix94/iDesk/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/panix94/iDesk/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/panix94/iDesk/releases/tag/v1.0.0
