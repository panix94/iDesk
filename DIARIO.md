# Diario di lavoro — iDesk

> **Registro cronologico delle sessioni.**
> Le voci sono in ordine di data: le nuove si aggiungono **in fondo**.
> Qui resta la storia; i dettagli tecnici stabili vanno in [`docs/`](docs/README.md).
> **Non scrivere mai password, chiavi segrete o dati personali.**

## Indice delle sessioni

| Data | Sessione | Versione | Esito |
|---|---|---|---|
| 14 dicembre 2026 | Prima versione completa | 1.0.0 | Online |
| 15 dicembre 2026 | Database predefinito e blocco amministratore | 1.1.0 → 1.2.0 | Online |
| 15 dicembre 2026 | Metodo di lavoro: handoff e diario | — | Pubblicato |
| 15 dicembre 2026 | Documentazione tecnica e qualità | — | Pubblicato |
| 15 dicembre 2026 | Piano prodotto per la vendita | — | Pubblicato |

---

## 14 dicembre 2026 — v1.0.0 · Prima versione completa

**Obiettivo:** costruire iDesk da zero e metterlo online.

**Modifiche:**
- App completa in HTML/CSS/JS: login, Prova locale, Riepilogo, Clienti,
  Preventivi, Lavori e Impostazioni.
- Preventivi con righe, IVA, totali automatici, stati e stampa/PDF.
- PWA con `manifest.json`, service worker e icone.
- Schema SQL per Supabase con regole di sicurezza RLS.
- Pubblicazione su GitHub Pages.

**Test:** flussi principali in Chrome (cliente, preventivo con IVA, lavoro,
cambio stato, riepilogo), viste PC e telefono, stampa.

**Esito:** tutto funzionante; nessun errore in console.

**Prossimo:** collegare il database reale.

---

## 15 dicembre 2026 — v1.1.0 → v1.2.0 · Database predefinito e blocco amministratore

**Obiettivo:** evitare di riconfigurare Supabase su ogni dispositivo e impedire
che un utente normale cambi il collegamento al database.

**Modifiche:**
- Creato `js/config.js` con URL e chiave pubblica del progetto (v1.1.0,
  commit `26a8016`).
- L'app usa il collegamento predefinito su ogni dispositivo.
- Rimossi il pulsante “Collega Supabase”, la schermata di configurazione e i
  campi/pulsante “Scollega” dalle Impostazioni (v1.2.0).
- I valori salvati nel browser (`localStorage`) vengono ignorati: la
  configurazione è solo in `js/config.js`.
- Corretto il passaggio Prova locale → login: il client Supabase viene creato
  al momento del login se non esiste.

**Test:**
- Tentativo di forzare un database diverso via `localStorage`: ignorato.
- Login con credenziali finte: messaggio di errore corretto dal vero Supabase.
- Impostazioni: nessun campo database; voce “Database: Collegato”.
- Viste PC e telefono; nessun errore JavaScript.

**Problemi:** nessuno.

**Pubblicazione:** commit `bb5f126`; sito verificato online.

**Prossimo:** impostare un metodo di lavoro con handoff e diario.

---

## 15 dicembre 2026 — Metodo di lavoro: handoff e diario

**Obiettivo:** lavorare con poco contesto e riprendere il progetto senza
rileggere tutto.

**Modifiche:**
- Creati `HANDOFF.md` (stato attuale) e `DIARIO.md` (questo registro).
- Aggiornato `AGENTS.md`: protocollo di inizio/fine sessione e regole di handoff.
- Aggiornato `README.md` con la sezione “Riprendere il lavoro”.

**Test:** controllo dei contenuti e dello stato del repository.

**Pubblicazione:** commit `3c0862f`; GitHub Pages ha pubblicato i documenti
(sito, handoff e diario raggiungibili).

**Prossimo:** completare la documentazione per un programmatore esterno.

---

## 15 dicembre 2026 — Documentazione tecnica e qualità

**Obiettivo:** rendere il progetto comprensibile e manutenibile da un
programmatore esterno, e rendere verificabili le modifiche nel tempo.

**Modifiche:**
- Nuova documentazione in `docs/`: indice, architettura, mappa del codice,
  modello dati, test e decisioni tecniche (8 ADR).
- `CONTRIBUTING.md`: ordine di lettura, convenzioni, workflow e matrice dei
  documenti da aggiornare.
- `SECURITY.md`: modello di sicurezza, gestione delle chiavi e checklist.
- `CHANGELOG.md`: storia delle versioni dalla 1.0.0 alla 1.2.0.
- `tests/smoke.mjs` e `tests/README.md`: test automatico dei flussi principali.
- `supabase/migrations/README.md`: come registrare le modifiche al database.
- `.github/workflows/checks.yml`: controllo di sintassi a ogni push/PR.
- `HANDOFF.md` e `DIARIO.md` riscritti con struttura professionale, indice
  delle sessioni e modello standard per le voci future.
- `README.md`: collegamenti alla documentazione completa.

**Test:**
- `node --check` su `js/app.js`, `js/config.js`, `service-worker.js` e
  `tests/smoke.mjs`: superato.
- Smoke test con Chrome headless e server locale: **22 controlli su 22
  superati**, nessun errore JavaScript.
- Collegamenti interni della documentazione verificati.
- GitHub Pages verificato dopo la pubblicazione.

**Problemi:** nessuno.

**Pubblicazione:** commit `docs: documenta architettura, test e workflow`;
sito e documenti verificati online il 15 dicembre 2026.

**Prossimo:** usare il metodo dalla prossima sessione; far provare l'app
all'artigiano su PC e telefono.

---

## 15 dicembre 2026 — Piano prodotto per la vendita

**Obiettivo:** definire come trasformare iDesk in un prodotto vendibile ad
artigiani con abbonamento mensile.

**Contesto:** richiesta dell'utente di portare l'app a livello professionale e
venderla a liberi professionisti. Scelte: artigiani, abbonamento mensile e
piano scritto come primo passo.

**Modifiche:**
- Creato `PIANO-PRODOTTO.md`: cliente, problema, offerta, prezzo ipotetico
  (24 €/mese + IVA), cosa manca all'app, tre tappe, canali, numeri, rischi,
  aspetti legali e intervista di validazione.
- Aggiornati `HANDOFF.md`, `README.md` e `docs/README.md` con la nuova
  direzione e i collegamenti al piano.

**Test:** verifica dei collegamenti interni e rilettura dei contenuti.

**Problemi:** nessuno.

**Pubblicazione:** commit `docs: aggiungi il piano prodotto per la vendita`;
sito e documento verificati online.

**Prossimo:** cinque interviste di validazione, poi la Tappa 1 (profilo
attività, recupero password, export, logo/PDF, privacy, landing page).

---

## Modello per una nuova voce

> Copia questo schema, aggiungilo in fondo e compila solo le parti utili.
> Non riscrivere le voci passate: se una decisione cambia, aggiungi una nuova
> voce che spiega il cambiamento.

```markdown
## GG mese AAAA — Titolo breve

**Obiettivo:** cosa si voleva ottenere e perché.

**Contesto:** (facoltativo) cosa ha portato a questa sessione.

**Modifiche:**
- `file o area` — cosa è cambiato.

**Test:**
- Cosa è stato eseguito e con quale risultato.

**Problemi:** nessuno / cosa non ha funzionato.

**Pubblicazione:** commit `...` — cosa è stato pubblicato e verificato.

**Prossimo:** il passo successivo concreto.
```
