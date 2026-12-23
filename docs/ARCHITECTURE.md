# Architettura — iDesk

> Documento tecnico. Indice completo della documentazione: [`docs/README.md`](README.md).

## 1. In sintesi

iDesk è una **Single Page Application statica** (PWA) per artigiani.
Non usa framework, bundler o sistemi di build: bastano HTML, CSS e JavaScript.

- **Logica in file classici per sezione:** i file in `js/` sono caricati in ordine da `index.html`, nessun modulo ES né build (ADR-010).
- **Dati nel cloud:** Supabase (autenticazione + PostgreSQL + regole RLS).
- **Pubblicazione:** GitHub Pages, con percorsi relativi.

## 2. Vista d'insieme

```text
Utente
  │
  ▼
index.html + css/style.css
  │
  ├── js/config.js        URL + chiave pubblica Supabase (fissa)
  ├── js/*.js             logica divisa per sezione (utils → events)
  │     ├── boot()        avvio
  │     ├── Auth          login / registrazione / sessione
  │     ├── Store         adapter dei dati → Supabase (PostgREST + RLS)
  │     ├── render*()     costruzione del DOM
  │     └── printQuote()  stampa / PDF
  ├── manifest.json       installazione PWA
  └── service-worker.js   cache offline
        │
        ▼
Supabase
  ├── Auth (email + password)
  └── PostgreSQL: 9 tabelle (vedi DATA-MODEL.md)
        └── RLS: ogni utente vede solo i propri dati
```

## 3. File e responsabilità

| File | Responsabilità |
|---|---|
| `index.html` | Struttura delle schermate, modali, area di stampa, caricamento script |
| `css/style.css` | Grafica, layout PC/telefono, modali, stampa |
| `js/config.js` | Unico punto con URL e chiave pubblica Supabase |
| `js/theme.js` | Scelta del tema, applicata nel `<head>` prima che la pagina compaia (ADR-012) |
| `fonts/` | Caratteri dei temi (woff2, licenza OFL) |
| `js/utils.js` … `js/events.js` | Logica divisa per sezione, in ordine: aiuti/stato, Store, auth/avvio, rendering, finestre, azioni, stampa, eventi+avvio |
| `manifest.json` | Nome, icone, colori per l'installazione PWA |
| `service-worker.js` | Cache dell'app shell e funzionamento offline |
| `supabase/schema.sql` | Schema completo del database + RLS |
| `icons/` | Icone 192×192 e 512×512 |

## 4. Avvio dell'app (`boot`)

La funzione `boot()` (definita in `js/auth.js`, chiamata alla fine di `js/events.js`) esegue, in ordine:

1. `hydrateIcons()` — inserisce le icone SVG nei segnaposto `[data-icon]`.
2. `registerServiceWorker()` — registra il service worker (solo su http/https).
3. `setupInstallPrompt()` — prepara il pulsante “Installa iDesk”.
4. `bindEvents()` — collega form, pulsanti e delegazione eventi.
5. Legge `getConfig()`:
   - crea il client Supabase (`window.supabase.createClient`);
   - prova a recuperare la sessione con `auth.getSession()`;
   - se c'è un utente → `enterCloud()`;
   - altrimenti → `showAuth()`.
6. Se la configurazione manca → schermata di login con avviso.

> La configurazione **non** viene chiesta all'utente: arriva solo da `js/config.js`.

## 5. Modalità dati

I dati sono solo nel cloud: dopo l'accesso `state.mode` vale `'cloud'`.
La vecchia Prova locale è stata tolta: chi ha ancora dati di prova nel browser
vede un avviso nella schermata di accesso, può scaricare un backup JSON e
importarlo dopo l'accesso. L'app non usa più quei dati direttamente.

### Cloud

- `state.supa` è il client Supabase; `state.user` è l'utente autenticato.
- Le tabelle sono `clients`, `quotes`, `jobs` e le altre tabelle dell'app.
- Ogni riga contiene `user_id`; le regole RLS impediscono di vedere quelle altrui.
- Dopo ogni scrittura, `Store` aggiorna in `state` solo la riga restituita dal
  server (`putRows`, `dropRow`) e il chiamante esegue `renderCurrentView()`.

### Adapter `Store`

Tutte le letture/scritture passano da `Store`. Il resto dell'app **non** chiama
mai Supabase direttamente:

| Metodo | Effetto |
|---|---|
| `loadAll()` | Carica tutte le tabelle in `state` (avvio e «Aggiorna i dati») |
| `insertRecords(table, records)` | Inserisce a gruppi (importazione backup) |
| `saveClient(client)` | Crea o aggiorna un cliente |
| `deleteClient(id)` | Elimina il cliente e scollega preventivi/lavori |
| `saveQuote(quote)` | Crea o aggiorna un preventivo |
| `deleteQuote(id)` | Elimina un preventivo |
| `saveJob(job)` | Crea o aggiorna un lavoro |
| `updateJobStatus(id, status)` | Cambia solo lo stato del lavoro |
| `deleteJob(id)` | Elimina un lavoro |

## 6. Autenticazione

- Supabase Auth con email e password.
- `handleAuthSubmit` gestisce sia login sia registrazione.
- Se Supabase chiede la conferma email, l'app mostra un messaggio e invita a
  controllare la posta.
- La sessione viene ripristinata da `getSession()` all'avvio.
- Se `state.supa` è `null`, viene creato al momento del login con `getConfig()`.
- `logout()` esegue `signOut()`, svuota lo stato e torna al login.

## 7. Rendering e navigazione

- Non c'è un router: le sezioni sono `<section class="view" id="view-...">`
  mostrate/nascoste da `showView(name)`.
- `showView` aggiorna il titolo, il menu attivo e chiama la funzione `render*`
  della sezione.
- `renderCurrentView()` ridisegna solo la schermata visibile dopo un salvataggio;
  le altre si ridisegnano quando si aprono. `renderAll()` ridisegna tutto e resta
  per avvio, importazione, dati di esempio e «Aggiorna i dati».
- Il DOM viene costruito con template string; i dati utente passano sempre da
  `esc()` per evitare HTML injection.
- Gli eventi usano **delegazione** su `document`:
  - `data-nav` → cambio sezione;
  - `data-action` → `handleAction(action, id)`;
  - `data-close` → chiusura modale;
  - `data-filter` → filtri preventivi/lavori;
  - `data-remove-line` → rimozione riga preventivo;
  - `data-job-status` → cambio stato lavoro.

## 8. Preventivi e calcoli

Una riga di preventivo ha questa forma:

```json
{ "description": "Riparazione porta", "qty": 2, "price": 100, "vat": 22 }
```

- `readQuoteLines()` legge il DOM e limita quantità/prezzo a ≥ 0 e IVA a 0–100.
- `calculateTotals(lines)` calcola:
  - netto riga = `round2(qty * price)`;
  - subtotale = somma dei netti;
  - IVA totale = somma di `round2(netto * vat / 100)`;
  - totale = subtotale + IVA totale.
- I totali calcolati vengono salvati in `subtotal`, `vat_total`, `total`.
- `recalcQuoteTotals()` aggiorna l'anteprima mentre si scrive.
- `nextQuoteNumber()` propone il numero successivo in base ai preventivi esistenti.
  Non è una sequenza del database: è accettabile per un uso singolo, ma due
  dispositivi potrebbero proporre lo stesso numero.

## 9. Stampa / PDF

- `printQuote(id)` costruisce l'HTML del preventivo dentro `#print-area`.
- Poi chiama `window.print()`: l'utente sceglie stampante o “Salva come PDF”.
- La resa è controllata dalle regole `@media print` in `css/style.css`.
- Non ci sono librerie PDF: si usa la funzione di stampa del browser.

## 10. PWA e cache

- `manifest.json` rende l'app installabile.
- Il service worker usa una strategia **network-first**:
  - prova la rete;
  - se riesce, aggiorna la cache;
  - se fallisce, usa la copia in cache;
  - per le navigazioni offline restituisce `index.html`.
- Le richieste verso Supabase sono cross-origin e **non** vengono messe in cache.
- **Regola:** quando cambiano file dell'app shell (`index.html`, CSS, JS, icone),
  incrementare `CACHE_NAME` in `service-worker.js` (es. `idesk-v3` → `idesk-v4`).

## 11. Sicurezza

- RLS attiva su tutte le tabelle; policy `auth.uid() = user_id`.
- Nel client c'è solo la **chiave pubblica** (publishable/anon). Mai la chiave
  segreta `service_role`.
- La configurazione del database è fissa in `js/config.js` e non modificabile
  dall'interfaccia.
- Tutto l'HTML dinamico passa da `esc()`.
- I controlli nel browser sono di usabilità: la vera autorizzazione è nelle RLS.

Dettagli: [`SECURITY.md`](../SECURITY.md) e [`DATA-MODEL.md`](DATA-MODEL.md).

## 12. Limiti noti

- La logica è divisa in otto file classici per sezione; non ci sono moduli ES (scelta ADR-010, senza build).
- Non c'è un router: ricaricando la pagina si torna al Riepilogo.
- I dati della vecchia Prova locale **non** vengono migrati automaticamente al cloud: si scaricano come backup dalla schermata di accesso e si importano dopo l'accesso.
- La numerazione dei preventivi è lato client.
- L'interfaccia è solo in italiano.
- Non ci sono test automatici in CI (c'è un test smoke locale, vedi
  [`TESTING.md`](TESTING.md)).

## 13. Dove continuare

- [`CODE-MAP.md`](CODE-MAP.md) — dove si trova ogni funzione.
- [`DATA-MODEL.md`](DATA-MODEL.md) — tabelle, campi e RLS.
- [`TESTING.md`](TESTING.md) — come verificare le modifiche.
- [`DECISIONS.md`](DECISIONS.md) — perché sono state fatte certe scelte.
- [`../CONTRIBUTING.md`](../CONTRIBUTING.md) — come lavorare sul progetto.
