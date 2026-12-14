# DIARIO — iDesk

> Registro delle sessioni di lavoro. Aggiungi una voce in fondo a ogni sessione.
> **Non scrivere mai password, chiavi segrete o dati personali.**

---

## 14 dicembre 2026 — Prima versione completa

**Obiettivo:** costruire iDesk da zero.

**Fatto:**
- App completa in HTML/CSS/JS: login, prova locale, riepilogo, clienti,
  preventivi, lavori e impostazioni.
- PWA con manifest, service worker e icone.
- Schema SQL per Supabase con regole di sicurezza RLS.
- Pubblicazione su GitHub Pages.

**Test:** flussi principali in Chrome (cliente, preventivo con IVA, lavoro,
cambio stato, riepilogo), viste PC e telefono, stampa.

**Esito:** tutto funzionante; nessun errore in console.

**Prossimo:** collegare il database reale.

---

## 15 dicembre 2026 — Database predefinito e blocco amministratore

**Obiettivo:** evitare di riconfigurare Supabase e impedire modifiche agli utenti.

**Fatto:**
- Creato `js/config.js` con URL e chiave pubblica del progetto dell'artigiano.
- L'app usa il collegamento predefinito su ogni dispositivo.
- Su richiesta dell'utente: rimossi il pulsante “Collega Supabase”, la schermata
  di configurazione e i campi/pulsante “Scollega” dalle impostazioni.
- La configurazione ora è **solo** in `js/config.js`; i valori salvati nel browser
  vengono ignorati.
- Corretto il passaggio Prova locale → login (la libreria Supabase viene
  inizializzata al volo se serve).

**Test:**
- Tentativo di forzare un database diverso via localStorage: ignorato.
- Login con credenziali finte: errore corretto restituito dal vero Supabase.
- Impostazioni: nessun campo database, voce “Database: Collegato”.
- Viste PC e telefono; nessun errore JavaScript.

**Pubblicato:** commit `bb5f126`; sito verificato online.

**Prossimo:** impostare il metodo di lavoro (handoff + diario).

---

## 15 dicembre 2026 — Metodo di lavoro professionale

**Obiettivo:** lavorare con poco contesto, con handoff e diario.

**Fatto:**
- Creati `HANDOFF.md` (stato attuale) e `DIARIO.md` (questo registro).
- Aggiornato `AGENTS.md` con il protocollo di inizio/fine sessione e handoff.
- Aggiornato `README.md` con i riferimenti ai nuovi documenti.

**Test:** controllo dei contenuti e dello stato del repository.

**Pubblicato:** documenti caricati su GitHub.

**Prossimo:** usare il metodo dalla prossima sessione.

---

## Modello per una nuova voce

```markdown
## GG mese AAAA — Titolo breve

**Obiettivo:** ...

**Fatto:**
- ...

**Test:**
- ...

**Problemi:** ...

**Pubblicato:** commit ... / non pubblicato

**Prossimo:** ...
```
