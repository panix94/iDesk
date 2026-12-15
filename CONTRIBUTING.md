# Contribuire a iDesk

> Guida per un programmatore esterno (o per una nuova sessione dell'agente).
> Leggi prima [`HANDOFF.md`](HANDOFF.md), poi [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
> e [`docs/CODE-MAP.md`](docs/CODE-MAP.md).

## 1. Ordine di lettura consigliato

1. [`README.md`](README.md) — cos'è l'app e come si usa.
2. [`HANDOFF.md`](HANDOFF.md) — stato attuale e prossimi passi.
3. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — come funziona.
4. [`docs/CODE-MAP.md`](docs/CODE-MAP.md) — dove si trova il codice.
5. [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md) — database e RLS.
6. [`docs/DECISIONS.md`](docs/DECISIONS.md) — perché è fatto così.
7. [`docs/TESTING.md`](docs/TESTING.md) — come verificare.
8. [`DIARIO.md`](DIARIO.md) — storia delle sessioni.
9. [`CHANGELOG.md`](CHANGELOG.md) — storia delle versioni.

## 2. Setup locale

Non serve installare nulla per far funzionare l'app:

```bash
# opzione 1: apri index.html nel browser
# opzione 2: server locale (consigliato per PWA e service worker)
python -m http.server 8765
```

Poi apri http://127.0.0.1:8765/

La configurazione Supabase è già in `js/config.js`. Per provare l'app senza
account usa **“Prova locale”**.

## 3. Vincoli del progetto

- **Solo HTML, CSS e JavaScript**: niente framework, bundler o build.
- **Supabase via CDN**: nessun backend da mantenere.
- **GitHub Pages**: tutti i percorsi devono restare relativi.
- **PC**: menu laterale. **Telefono**: barra in basso e pulsanti grandi.
- **Lingua dell'interfaccia**: italiano semplice.
- **Logica in file classici per sezione**: `js/utils.js`, `store.js`, `auth.js`, `render.js`, `modals.js`, `actions.js`, `print.js`, `events.js`, caricati in questo ordine da `index.html` (soglie di split in `docs/DECISIONS.md` ADR-010).
- **Nessun segreto nel repository**: solo la chiave pubblica Supabase.

## 4. Convenzioni di codice

- 2 spazi, punto e virgola, virgolette singole.
- Funzioni dichiarate (`function nome()`) per la logica dell'app.
- Usa `$` e `$$` per il DOM.
- **Escapa sempre** i dati utente con `esc()`.
- Tutte le letture/scritture dati passano da `Store`.
- Non chiamare Supabase direttamente nei `render*` o nei gestori di form.
- Mantieni i valori di stato esatti:
  - preventivi: `Bozza`, `Inviato`, `Accettato`, `Rifiutato`;
  - lavori: `Da iniziare`, `In corso`, `Completato`.
- Commenti in italiano, brevi e utili.

## 5. Workflow

### Modifiche piccole

1. Fai la modifica.
2. Esegui i controlli (vedi sotto).
3. Aggiorna i documenti (vedi matrice).
4. Commit con messaggio chiaro.
5. Push solo se richiesto o se fa parte del compito.

### Modifiche rischiose

1. Crea un branch: `feat/...`, `fix/...`, `docs/...`, `refactor/...`.
2. Fai una modifica per volta.
3. Testa locale e cloud.
4. Apri una pull request (se collabori via GitHub).
5. Dopo il merge, verifica GitHub Pages.

### Messaggi di commit

Formato consigliato (Conventional Commits, descrizione in italiano):

```text
feat: aggiungi il campo email al cliente
fix: correggi il totale IVA con più righe
docs: aggiorna la mappa del codice
refactor: separa i calcoli del preventivo
test: aggiungi il caso quantità zero
chore: aggiorna la versione della cache
```

## 6. Cosa aggiornare (matrice)

| Modifica | Documenti da aggiornare |
|---|---|
| Qualsiasi sessione | `DIARIO.md`, `HANDOFF.md` |
| Comportamento visibile | `CHANGELOG.md` (sezione `[Unreleased]`) |
| Nuova funzione / sezione / campo | `docs/CODE-MAP.md`, `CHANGELOG.md` |
| Cambio di flusso o architettura | `docs/ARCHITECTURE.md` |
| Database / RLS | `supabase/schema.sql`, `supabase/migrations/`, `docs/DATA-MODEL.md` |
| Decisione tecnica importante | `docs/DECISIONS.md` (nuova ADR) |
| Nuovo test / procedura | `docs/TESTING.md` |
| Sicurezza | `SECURITY.md` |
| Nuova versione | `CHANGELOG.md`, tag Git, GitHub Release |

Regola: **ogni informazione ha un solo posto**. Non duplicare interi documenti;
usa i link.

## 7. Controlli prima del commit

```bash
for f in js/*.js; do node --check "$f"; done
node --check service-worker.js
node --check tests/smoke.mjs
```

Se possibile, esegui anche lo smoke test:

```bash
node tests/smoke.mjs
```

Vedi [`docs/TESTING.md`](docs/TESTING.md) per la checklist completa.

## 8. Definizione di “fatto”

- [ ] La modifica funziona in Prova locale.
- [ ] Funziona in cloud, se tocca i dati.
- [ ] Funziona su PC e telefono.
- [ ] I controlli di sintassi passano.
- [ ] Lo smoke test passa (se pertinente).
- [ ] I documenti della matrice sono aggiornati.
- [ ] Il commit è chiaro.
- [ ] Se pubblicato, GitHub Pages è stato verificato.

## 9. Pubblicazione e versioni

- Il sito è pubblicato dal ramo `main` tramite GitHub Pages.
- Dopo un push, attendi il build e verifica il sito.
- Le versioni seguono il **Semantic Versioning**: `MAJOR.MINOR.PATCH`.
- Per una release:
  1. sposta le voci da `[Unreleased]` a una nuova sezione in `CHANGELOG.md`;
  2. aggiorna la versione nei documenti;
  3. commit;
  4. tag `vX.Y.Z`;
  5. push del tag;
  6. GitHub Release con le note.

## 10. Cose da non fare

- Non inserire mai `service_role` / `secret key` nel repository.
- Non disattivare le RLS.
- Non cambiare i valori di stato senza aggiornare SQL, UI e test.
- Non mettere dati personali in `HANDOFF.md` o `DIARIO.md`.
- Non aggiornare la cache del service worker senza cambiare `CACHE_NAME`.
- Non fare refactoring enormi insieme a una correzione funzionale.
