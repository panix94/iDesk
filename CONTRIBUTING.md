# Contribuire a iDesk

> Come si lavora sul progetto, per un programmatore esterno o per una
> sessione di un modello AI. Le regole di comportamento sono in
> [`AGENTS.md`](AGENTS.md); le regole tecniche (con i codici `SIC-`, `DAT-`,
> `PRE-`, `UI-`…) in [`docs/STANDARD.md`](docs/STANDARD.md).

## 1. Ordine di lettura

| Quando | Cosa leggere |
|---|---|
| Sempre, a inizio sessione | [`AGENTS.md`](AGENTS.md), [`HANDOFF.md`](HANDOFF.md), ultime 2 voci di [`DIARIO.md`](DIARIO.md) |
| Prima di modificare codice | [`docs/STANDARD.md`](docs/STANDARD.md), [`docs/CODE-MAP.md`](docs/CODE-MAP.md) |
| Se tocchi i dati | [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md), [`supabase/migrations/README.md`](supabase/migrations/README.md) |
| Se cambi flussi o struttura | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/DECISIONS.md`](docs/DECISIONS.md) |
| Prima di pubblicare | [`docs/TESTING.md`](docs/TESTING.md), [`SECURITY.md`](SECURITY.md) |

Non leggere tutto il progetto: cerca per nome quello che serve.

## 2. Setup locale

Non serve installare nulla per far funzionare l'app:

```bash
python -m http.server 8765
```

Poi apri http://127.0.0.1:8765/ e accedi con un account (se non ne hai uno,
crealo dalla scheda “Crea account”). Per lo smoke test serve Node.js e
Chrome: istruzioni in [`tests/README.md`](tests/README.md).

## 3. Tipi di compito e come affrontarli

| Tipo | Esempio | Regole in più |
|---|---|---|
| **Correzione** (`fix`) | importo formattato male | Prima riproduci il difetto, poi correggi, poi aggiungi il test che lo scopre (TST-2) |
| **Funzione nuova** (`feat`) | campo "validità offerta" | Piano scritto; casi normale/vuoto/sbagliato nel test; aggiornare backup e import (DAT-11) |
| **Database** | nuova colonna o tabella | Passo previsto dal piano; migrazione secondo le regole; applicare **prima** del codice (PUB-3) |
| **Riordino** (`refactor`) | dividere `render.js` | Comportamento **identico**: smoke test uguale prima e dopo; nessuna funzione nuova nello stesso commit |
| **Grafica** (`style`) | spaziature, colori | Solo variabili di `theme.css`; foto PC + telefono prima e dopo (TST-4) |
| **Documenti** (`docs`) | aggiornare una guida | Un'informazione in un posto solo; link invece di copie |

Un compito = un tipo. Se ti accorgi di un altro problema mentre lavori,
**annotalo** (diario o §10 di `docs/STANDARD.md`) e non correggerlo ora.

## 4. Il ciclo di lavoro

1. **Capire:** cerca il codice coinvolto; verifica che ogni nome che userai
   esista davvero.
2. **Piano:** file da cambiare, rischi, come lo verificherai. Se tocca il
   database o più di 5 file, dividilo in commit piccoli (AGENTS §5).
3. **Ramo (per lavori rischiosi):** `feat/...`, `fix/...`, `refactor/...`,
   `db/...`. Per piccole modifiche si può lavorare su `main`.
4. **Modifica minima:** solo le righe necessarie.
5. **Verifica:** sintassi, smoke test 100%, test nuovo, foto se si vede,
   cloud (PC e telefono) se tocca i dati.
6. **Autorevisione:** lista del §6 sul tuo `git diff`.
7. **Documenti:** tabella del §7.
8. **Commit** (§8). **Push** solo se richiesto; poi CI verde e sito verificato.

## 5. Convenzioni di codice (in breve)

Le regole complete sono in [`docs/STANDARD.md`](docs/STANDARD.md) §4.

- 2 spazi, punto e virgola, virgolette singole, `'use strict'`.
- `function nome()` per la logica; `$` e `$$` per trovare elementi.
- Testo dell'utente sempre con `esc()` (SIC-5).
- Dati solo tramite `Store` (DAT-1).
- Stati e valori fissi da costanti, uguali ai vincoli SQL (COD-4).
- Colori solo da `css/theme.css`, in tutti e tre i temi; `--primary-ink` per testi e icone (COD-5, UI-13).
- Importi solo con `fmtMoney()`, date con `fmtDate()` (UI-1).
- Errori sempre gestiti con messaggio in italiano (COD-8).
- Commenti brevi in italiano che spiegano il **perché**.

## 6. Lista di autocontrollo (prima di ogni commit)

Rileggi tutto il `git diff` e rispondi **sì** a ogni domanda che riguarda
la modifica. Un "no" o un "non so" = torna a lavorarci.

**Correttezza**
- [ ] Ho riprodotto il problema (se è una correzione) e ora non si presenta più?
- [ ] Ho provato il caso vuoto, il caso con dati sbagliati e il caso con tanti dati?
- [ ] Funziona in cloud (PC e telefono), se tocca i dati?
- [ ] Gli importi sono arrotondati con `round2()` e mostrati con `fmtMoney()`?

**Sicurezza**
- [ ] Ogni testo dell'utente nella pagina passa da `esc()`?
- [ ] Nessun segreto, token o dato personale nel diff?
- [ ] Le tabelle/colonne nuove hanno RLS, policy e limiti (SIC-2, SIC-3, SIC-9)?
- [ ] Ogni link o immagine nuova accetta solo indirizzi sicuri (SIC-6)?

**Dati**
- [ ] Nessuna chiamata a Supabase fuori da `Store`?
- [ ] Un errore di rete lascia il modulo aperto con i dati scritti?
- [ ] Nessun caso in cui i dati vengono cancellati o sovrascritti senza dirlo?
- [ ] Backup, importazione e CSV includono i campi nuovi?

**Prestazioni**
- [ ] Un salvataggio fa al massimo 2 richieste al server (PRE-1)?
- [ ] Nessuna ricerca su una lista intera dentro un ciclo (PRE-4)?
- [ ] Nessuna colonna pesante scaricata dove non serve (PRE-3)?

**Interfaccia**
- [ ] Ho guardato le foto a 1366×800, 390×844 e 360×740, nei tre temi (Betulla, Metro, Noce)?
- [ ] Niente testo tagliato, attaccato o coperto dal pulsante "+"?
- [ ] Pulsanti toccabili ≥ 44 px, azioni pericolose separate e confermate?
- [ ] Testi in italiano semplice, senza errori di battitura?

**Pulizia**
- [ ] Il diff contiene solo ciò che serve al compito?
- [ ] Nessun `console.log` di prova, nessun codice commentato lasciato lì?
- [ ] Nessun blocco di codice copiato due volte?
- [ ] `CACHE_NAME` aumentato se ho toccato `css/`, `js/`, `index.html`, `manifest.json` o `icons/`?

**Verifica**
- [ ] `node --check` passa su tutti i file JS?
- [ ] Smoke test al 100%, con il test nuovo per questa modifica?

## 7. Cosa aggiornare (tabella)

| Modifica | Documenti da aggiornare |
|---|---|
| Qualsiasi sessione | `DIARIO.md`, `HANDOFF.md` |
| Comportamento visibile | `CHANGELOG.md` (sezione `[Unreleased]`) |
| Nuova funzione / sezione / campo | `docs/CODE-MAP.md`, `CHANGELOG.md` |
| Cambio di flusso o architettura | `docs/ARCHITECTURE.md` |
| Database / RLS | `supabase/schema.sql`, nuova migrazione, `docs/DATA-MODEL.md`, tabella in `supabase/migrations/README.md` |
| Decisione tecnica importante | `docs/DECISIONS.md` (nuova ADR) |
| Nuovo test / procedura | `docs/TESTING.md`, `tests/README.md` |
| Sicurezza | `SECURITY.md` |
| Difetto scoperto ma non corretto | `docs/STANDARD.md` §10 (nuova riga DT-) |
| Difetto noto corretto | togliere la riga da `docs/STANDARD.md` §10, scriverlo nel diario |
| Nuova versione | `CHANGELOG.md`, tag Git, GitHub Release |

Regola: **ogni informazione ha un solo posto**. Altrove si mette un link.

## 8. Messaggi di commit

Formato Conventional Commits, descrizione in italiano, al presente,
con il codice della regola o del difetto quando c'è:

```text
fix: punto delle migliaia negli importi (DT-1, UI-1)
feat: validità dell'offerta sul preventivo stampato
db: numero preventivo unico per utente (DT-11)
refactor: salvataggi senza ricaricare tutto (DT-7, PRE-1)
style: spazio in fondo per il pulsante + sul telefono (DT-3)
test: caso importo 1.000 nello smoke test
docs: aggiorna la mappa del codice
chore: aggiorna la versione della cache
```

Un commit = una modifica completa e verificata. Se il messaggio richiede
"e" per descrivere due cose diverse, sono due commit.

## 9. Pubblicazione, versioni e ritorno indietro

- Il sito è pubblicato dal ramo `main` tramite GitHub Pages; si pubblica
  solo con CI verde (PUB-1).
- Si pubblica solo con `sh tests/pubblica.sh` (AGENTS §7).
- Migrazioni del database **prima** del codice che le usa (PUB-3).
- Dopo il push: attendere Pages, aprire il sito e provare accesso, un
  salvataggio, vista telefono (PUB-2).
- **Se qualcosa si rompe online:** `git revert` del commit, nuovo
  `CACHE_NAME`, push, verifica. Poi si cerca la causa con calma (PUB-4).
- Versioni **Semantic Versioning** `MAJOR.MINOR.PATCH`. Per una release:
  spostare le voci da `[Unreleased]` in `CHANGELOG.md`, aggiornare la
  versione nei documenti, commit, tag `vX.Y.Z`, push del tag, GitHub Release.

## 10. Cose da non fare

I divieti assoluti sono in [`AGENTS.md`](AGENTS.md) §4. In più:

- Non cambiare i valori di stato senza aggiornare SQL, costanti, UI e test.
- Non fare riordini grossi insieme a una correzione o a una funzione nuova.
- Non aggiungere "codice di ripiego" per colonne mancanti (DAT-7).
- Non aggiungere colori, `style="..."` o `!important` fuori dal tema (COD-5).
- Non dire che un test è passato se non l'hai visto passare.
