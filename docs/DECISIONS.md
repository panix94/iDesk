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
- **Stato:** Accettata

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
- **Stato:** Accettata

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
