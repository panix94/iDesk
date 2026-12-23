# Handoff — iDesk

> **Fotografia del progetto.** Si legge all'inizio di ogni sessione, dopo
> [`AGENTS.md`](AGENTS.md). La storia è in [`DIARIO.md`](DIARIO.md); i
> documenti tecnici sono indicizzati in [`docs/README.md`](docs/README.md).
> Si aggiorna **sostituendo** lo stato vecchio, senza allungarlo.

| | |
|---|---|
| **Ultimo aggiornamento** | 23 dicembre 2026 |
| **Stato** | Online e verificato il 23 dicembre 2026 (cache `idesk-v49`): passo 0.3 pubblicato (dati di esempio nell'account con `is_sample`). Passi 0.1a-0.3 fatti; R.1-R.5, grafici 1-4, correzioni della home, calendario a tutta pagina |
| **Fase attuale** | Fase 0, **passo 0.4** ([piano §4](docs/PIANO-FUNZIONI.md)): salvataggi mirati, niente ricarica completa (DT-7, DT-24). 0.1a-0.3 fatti (database di prova separato con 9 tabelle e RLS attiva; smoke cloud verde in CI sulla richiesta e su `main`, con parte cloud obbligatoria su `main` e un test alla volta; dati di esempio eliminabili senza toccare quelli veri). I rami `fasce-0-1-5`, `correzioni-revisione`, `calendario-spazio`, `consegne-rigide` e gli accantonamenti Git sono superati: non usarli |
| **Dati** | Tutti **inventati**: le migrazioni possono ricreare le tabelle (vedi piano §1) |
| **Ultimi test** | Smoke test 138/138 in locale senza variabili (23 dicembre 2026, «Parte cloud saltata»), con client Supabase finto nel browser; parte cloud verde in CI sulla richiesta e su `main` (155/155), con verifica finale 0 utenti finti rimasti sul database di prova; database vero allineato con la migrazione `20261223120000_dati_esempio.sql` |
| **Chi lavora** | DeepSeek, Muse e altri: si esegue alla lettera [AGENTS.md §7](AGENTS.md). `tests/regole.mjs` controlla ogni commit |

---

## 1. Messaggio di ripartenza (da incollare al modello)

```text
Lavori sul progetto iDesk. Prima di tutto leggi, in quest'ordine:
AGENTS.md (il §7 "Consegne vincolanti" vale alla lettera), HANDOFF.md,
le ultime 2 voci di DIARIO.md, docs/STANDARD.md e docs/PIANO-FUNZIONI.md.
Poi esegui: git config core.hooksPath .githooks

Compito: i passi "da fare" in docs/PIANO-FUNZIONI.md §2, uno per volta e in
ordine, esattamente come sono scritti. Le decisioni sono già prese: non
cambiarle e non aggiungere niente.

Lavora in autonomia: non sono un programmatore, non chiedermi ok tecnici.
Per i dubbi segui AGENTS §5. Dimmi in italiano semplice cosa stai per fare,
poi fallo. Ogni passo: test al 100%, diario, handoff, commit e
sh tests/pubblica.sh. Se un controllo è rosso, correggi il lavoro.
Fermati a fine fase e dimmi cosa posso provare io. Chiudi con il resoconto
di AGENTS §7.
```

## 2. Prossimi passi

| Ordine | Cosa | Note |
|---|---|---|
| 1 | **Passo 0.4**, poi 0.5-0.8 uno per volta | Fase 0, fondamenta: 0.1a-0.3 fatti; prossimo: salvataggi mirati senza ricarica completa ([piano §4](docs/PIANO-FUNZIONI.md)) |
| Poi | Resto della **Fase 0** (0.4–0.8) | Salvataggi mirati, colonne mancanti, `updated_at`, archivio file, libreria bloccata |
| Da confermare | Idee trovate in una bozza "0.9", non approvate: durata base 4 ore, "svolto / non svolto", storico interventi nel lavoro; calendario che si apre sulla settimana | **Non svilupparle** finché l'utente non le chiede |
| 2 | **Fasi 1–5**: struttura cliente → immobile → lavoro, agenda, foto, acquisti con ricevute | Una fase per volta; a fine fase l'utente prova |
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
| Controlli automatici | sintassi, guardia cache (`css/`, `js/`, `fonts/`, `index.html`, `manifest.json`, `icons/`), smoke test in Chrome con parte cloud sul database di prova e un test alla volta ([`checks.yml`](.github/workflows/checks.yml)) |
| Migrazioni | flusso GitHub Actions con Secrets ([`docs/ADMIN-SETUP.md`](docs/ADMIN-SETUP.md)); prima su database di prova, poi sul vero; ultima: `20261223120000_dati_esempio.sql` |
| Database di prova | Progetto Supabase separato `idesk-test`; indirizzo, chiave e password solo nei Secrets GitHub (`IDESK_TEST_*`); 9 tabelle con RLS attiva |
| Cache PWA | `idesk-v49` in [`service-worker.js`](service-worker.js) (stessa versione online): aumentarla a ogni modifica di asset |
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
|   * * F a s e   a t t u a l e * *   |   F a s e   0 ,   * * p a s s o   0 . 4 * *   ( [ p i a n o   � 4 ] ( d o c s / P I A N O - F U N Z I O N I . m d ) ) :   s a l v a t a g g i   m i r a t i ,   n i e n t e   r i c a r i c a   c o m p l e t a   ( D T - 7 ,   D T - 2 4 ) .   0 . 1 a - 0 . 3   f a t t i   ( d a t a b a s e   d i   p r o v a   s e p a r a t o   c o n   9   t a b e l l e   e   R L S   a t t i v a ;   s m o k e   c l o u d   v e r d e   i n   C I   s u l l a   r i c h i e s t a   e   s u   m a i n ,   c o n   p a r t e   c l o u d   o b b l i g a t o r i a   s u   m a i n   e   u n   t e s t   a l l a   v o l t a ;   d a t i   d i   e s e m p i o   e l i m i n a b i l i   s e n z a   t o c c a r e   q u e l l i   v e r i ) .   I   r a m i    a s c e - 0 - 1 - 5 ,   c o r r e z i o n i - r e v i s i o n e ,   c a l e n d a r i o - s p a z i o ,   c o n s e g n e - r i g i d e   e   g l i   a c c a n t o n a m e n t i   G i t   s o n o   s u p e r a t i :   n o n   u s a r l i 
 
 


