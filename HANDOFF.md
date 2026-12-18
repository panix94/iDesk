# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione, dopo
> [`AGENTS.md`](AGENTS.md). La storia è in [`DIARIO.md`](DIARIO.md); i
> documenti tecnici sono indicizzati in [`docs/README.md`](docs/README.md).
> Si aggiorna **sostituendo** lo stato vecchio, senza allungarlo.

| | |
|---|---|
| **Ultimo aggiornamento** | 18 dicembre 2026 |
| **Stato** | Online e stabile (cache `idesk-v39`). R.4–R.5, nuova home "Oggi", passi grafici 1–3 e riquadro "Da sollecitare" compatto fatti in locale (cache `idesk-v44`); passo grafico 4 finiture temi completato in locale (cache `idesk-v45`), da pubblicare quando l'utente dice "pubblica" |
| **Fase attuale** | Ritocco grafico dal modello [`docs/prove-grafiche.html`](docs/prove-grafiche.html), approvato dall'utente in anticipo: **passi 1 (home Oggi), 2 (barra telefono con "+" centrale) e 3 (Clienti come rubrica) fatti**; manca il passo 4 (finiture temi). Poi [Piano delle funzioni](docs/PIANO-FUNZIONI.md): **R.1–R.5 fatti**, Fase 0 (0.1 richiede l'utente) |
| **Dati** | Tutti **inventati**: le migrazioni possono ricreare le tabelle (vedi piano §1) |
| **Ultimi test** | Smoke test 116/116 in locale (18 dicembre 2026); cache `idesk-v44` | passo grafico 3 + promemoria compatto | Pubblico online `idesk-v39` |
| **Chi lavora** | Da ora soprattutto DeepSeek: seguire alla lettera AGENTS.md e il piano |

---

## 1. Messaggio di ripartenza (da incollare al modello)

```text
Lavori sul progetto iDesk. Prima di tutto leggi, in quest'ordine:
AGENTS.md, HANDOFF.md, le ultime 2 voci di DIARIO.md, docs/STANDARD.md
e docs/PIANO-FUNZIONI.md. Segui il procedimento in 7 passi di AGENTS.md.
Il compito è il primo passo con stato "da fare" in docs/PIANO-FUNZIONI.md §2.
Fai solo quel passo. Spiegami in italiano semplice cosa farai, poi fallo,
verificalo con lo smoke test e con le foto nei tre temi, aggiorna diario,
handoff e piano, e salva con un commit. Non pubblicare (push) senza chiedermelo.
```

## 2. Prossimi passi

| Ordine | Cosa | Note |
|---|---|---|
| 1 | **Passi grafici 2–4** dal modello `docs/prove-grafiche.html` | Già approvati dall'utente; senza pubblicare. Poi pubblicare R.4–R.5 + grafica solo su richiesta |
| 2 | **Fase 0**: fondamenta (test su progetto Supabase di prova, via Prova locale, dati di esempio, salvataggi mirati, archivio file) | **0.1 richiede l'utente**: creare il progetto di prova e i Secrets |
| 3 | **Fasi 1–5**: struttura cliente → immobile → lavoro, agenda, foto, acquisti con ricevute | Una fase per volta, approvata dall'utente |
| Già fatto dall'utente | Backup `idesk-situazioni-inventate.json` importato nel proprio account il 17 dicembre 2026 | Rigenerabile con `python tests/dati-esempio/genera.py file.json` |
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
- Backup JSON v2 e CSV, importazione backup, eliminazione account.
- **Prova locale** senza account: ancora presente, verrà tolta (passo 0.2).

## 4. Regole e difetti

- Procedimento obbligatorio: [`AGENTS.md`](AGENTS.md) (7 passi, divieti).
- Regole tecniche con codici `SIC`, `DAT`, `PRE`, `COD`, `PWA`, `UI`,
  `TST`, `PUB`: [`docs/STANDARD.md`](docs/STANDARD.md).
- **Difetti noti** DT-4…DT-24 in [`docs/STANDARD.md`](docs/STANDARD.md) §10:
  si correggono solo con il loro passo, mai di nascosto.
- Autocontrollo prima del commit: [`CONTRIBUTING.md`](CONTRIBUTING.md) §6.

## 5. Dati tecnici

| Voce | Valore |
|---|---|
| Sito online | https://panix94.github.io/iDesk/ |
| Repository | https://github.com/panix94/iDesk (pubblico) |
| Database | Supabase, progetto `brnmxombgeaxcdtubfcr`; collegamento in [`js/config.js`](js/config.js) (solo chiave pubblica) |
| Pubblicazione | push su `main` → GitHub Pages |
| Controlli automatici | sintassi, guardia cache (`css/`, `js/`, `fonts/`, `index.html`, `manifest.json`, `icons/`), smoke test in Chrome ([`checks.yml`](.github/workflows/checks.yml)) |
| Migrazioni | flusso GitHub Actions con Secrets ([`docs/ADMIN-SETUP.md`](docs/ADMIN-SETUP.md)); ultima: `20261216120000_clienti_email_telefoni.sql` |
| Cache PWA | `idesk-v44` in [`service-worker.js`](service-worker.js) (online `idesk-v39` finché R.4–R.5 e i passi grafici non sono pubblicati): aumentarla a ogni modifica di asset |
| Dati inventati | [`tests/dati-esempio/genera.py`](tests/dati-esempio/genera.py) |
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
