# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione, dopo
> [`AGENTS.md`](AGENTS.md). La storia è in [`DIARIO.md`](DIARIO.md); i
> documenti tecnici sono indicizzati in [`docs/README.md`](docs/README.md).
> Si aggiorna **sostituendo** lo stato vecchio, senza allungarlo.

| | |
|---|---|
| **Ultimo aggiornamento** | 23 dicembre 2026 |
| **Sito online** | Versione `idesk-v52` |
| **Fatto** | Fase R (R.1-R.5), passi grafici 1-4, passi 0.1a-0.5, blocchi per i lavori delicati, protezione di `main`, larghezza di Impostazioni sul telefono |
| **Fase attuale** | Fase 0, prossimo passo del piano **0.6a** ([schede, piano §4](docs/PIANO-FUNZIONI.md)) |
| **In attesa di revisione** | Nessun lavoro |
| **Dati** | Tutti **inventati**: le migrazioni possono ricreare le tabelle (vedi piano §1) |
| **Ultimi test** | 23 dicembre 2026: smoke 150/150 in locale; su GitHub gira anche la parte cloud |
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

   Nelle finestre di modifica il collegamento si legge ma non si cambia.
   **Oggi non è ancora così:** in "Modifica lavoro" (`#job-client`) e
   "Modifica intervento" (`#intervention-job`) la scelta è aperta;
   l'appartamento non ha già una scelta del cliente. Vale anche per i passi
   della Fase 1 e per il database.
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
   **Proposta da confermare con l'utente prima di svilupparla:**
   - preventivo: `Bozza` → "Invia" → `Inviato` → "Accettato" o "Rifiutato";
   - intervento: `Programmato` → "Inizia" → `In corso` → "Completa" →
     `Completato`; oppure "Annulla intervento";
   - lavoro: segue da solo preventivi e interventi; "Lavoro finito" lo
     completa, il saldo lo chiude;
   - errore di tocco: "Torna indietro" di un solo passaggio, con conferma.

| Ordine | Cosa | Note |
|---|---|---|
| 1 | **Solo Metro nell'app:** Metro per tutti, anche per chi aveva scelto altro; in Impostazioni non si vedono più gli altri temi né Automatico | `js/theme.js`, `index.html`. Tocca i controlli sui temi in `tests/smoke.mjs`: **delicato** |
| 2 | **Collegamenti fissi** in lavoro e intervento (decisione 1), con un controllo nuovo per ciascuno | `js/modals.js`, `js/store.js`: **delicato** |
| 3 | Soldi e Magazzino più larghi dello schermo a 360 px (in Metro: Soldi 367, Magazzino 379) | Lavoro **sicuro**, solo grafica. Test: come «Impostazioni dentro lo schermo» in `tests/smoke.mjs`, confrontando con la larghezza **impostata** |
| 4 | Passi **0.6a**-0.8c, uno per volta | Schede nel [piano §4](docs/PIANO-FUNZIONI.md). Quasi tutti **delicati**: meglio un modello forte |
| 5 | **Fasi 1-5**: cliente → immobile → lavoro, agenda, foto, acquisti con ricevute | A fine fase l'utente prova |
| Alla prossima revisione | Togliere DT-7, DT-8 e DT-24 da `docs/STANDARD.md` §10 (risolti con 0.4 e 0.5); in `AGENTS.md` e `docs/STANDARD.md` scrivere "tema Metro" al posto dei tre temi | File protetti |
| Da confermare | Idee di una bozza "0.9": durata base 4 ore, "svolto / non svolto", storico interventi nel lavoro, calendario che si apre sulla settimana | **Non svilupparle** finché l'utente non le chiede |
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
- **Aspetto**: tre temi (Betulla, Metro, Noce scuro) + Automatico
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
| Migrazioni | flusso GitHub Actions con Secrets ([`docs/ADMIN-SETUP.md`](docs/ADMIN-SETUP.md)); prima su database di prova, poi sul vero; ultima: `20261223120000_dati_esempio.sql` |
| Database di prova | Progetto Supabase separato `idesk-test`; indirizzo, chiave e password solo nei Secrets GitHub (`IDESK_TEST_*`); 9 tabelle con RLS attiva |
| Cache PWA | `idesk-v52` in [`service-worker.js`](service-worker.js): aumentarla a ogni modifica di asset |
| Dati inventati | [`js/esempio.js`](js/esempio.js) (stessa logica di [`tests/dati-esempio/genera.py`](tests/dati-esempio/genera.py), senza foto) |
| Riferimento grafico | [`docs/prove-grafiche.html`](docs/prove-grafiche.html) (schermata "Oggi", rubrica, barra con "Nuovo") |

## 6. Come provare

- **In locale:** `python -m http.server 8765` nella cartella, poi
  http://127.0.0.1:8765/
- **Smoke test:** Chrome in debug remoto + `node tests/smoke.mjs`
  ([`tests/README.md`](tests/README.md)). Deve dare 100%.
- **Tema da provare:** in console `localStorage.setItem('idesk_theme','noce')`
  (oppure `betulla`, `metro`) e ricarica.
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
