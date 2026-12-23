# iDesk

Il banco di lavoro per artigiani: **clienti, preventivi e lavori** sempre con te,
sul PC in bottega e sul telefono in cantiere.

È una **Web App installabile (PWA)**: si apre dal browser e si può aggiungere
alla schermata Home del telefono o installare sul PC, come una vera app.

---

## Cosa c'è dentro

- **Riepilogo** — incassi da preventivi accettati, preventivi in attesa, lavori in corso.
- **Clienti** — rubrica con ricerca, telefono cliccabile (chiama o WhatsApp), indirizzo e note.
- **Preventivi** — righe con descrizione, quantità, prezzo e IVA; totali calcolati da soli;
  stato Bozza/Inviato/Accettato/Rifiutato; stampa o salvataggio in PDF.
- **Lavori svolti** — collegati al cliente, con stato di avanzamento e note.
- **Supabase** — per salvare e sincronizzare i dati tra PC e telefono, con accesso
  protetto da email e password.

---

## Prova subito l'app

Apri `index.html` nel browser (o pubblica la cartella, vedi sotto) e crea un
account dalla scheda **“Crea account”** (oppure accedi con la tua email e
password). Puoi inserire clienti, preventivi e lavori e provare tutte le
funzioni: i dati restano nel tuo account e si ritrovano su PC e telefono.

---

## Riprendere il lavoro

Se torni sul progetto dopo un po', non serve rileggere tutto. Basta partire da:

- [`HANDOFF.md`](HANDOFF.md) — fotografia dello stato attuale: cosa funziona,
  cosa resta da fare e quali file contano.
- [`DIARIO.md`](DIARIO.md) — cronologia delle sessioni, con date, test e decisioni.
- [`PIANO-PRODOTTO.md`](PIANO-PRODOTTO.md) — dove sta andando il progetto:
  cliente, offerta, prezzo e tappe per venderlo.

Per il lavoro tecnico:

- [`docs/README.md`](docs/README.md) — indice della documentazione: architettura,
  mappa del codice, database, test e decisioni.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — come modificare il progetto e cosa
  aggiornare.
- [`SECURITY.md`](SECURITY.md) — sicurezza e gestione delle chiavi.
- [`CHANGELOG.md`](CHANGELOG.md) — storia delle versioni.

Questo metodo serve a **lavorare con poco contesto**: si legge solo ciò che serve,
si aggiornano i due documenti a fine sessione e si riparte senza perdere informazioni.

---

## Cambiare il database (solo amministratore)

> **Il collegamento a Supabase è fisso nel file [`js/config.js`](js/config.js).**
> Nell'app non ci sono più pulsanti per cambiarlo: un utente normale non può
> modificare il database. Può farlo solo l'amministratore, cioè chi ha accesso
> al repository GitHub e quindi può modificare quel file.

Se in futuro devi cambiare progetto o ricreare il database:

1. Crea un account gratuito su [supabase.com](https://supabase.com) e un nuovo progetto.
2. Nel progetto apri **SQL Editor**, incolla tutto il contenuto di
   [`supabase/schema.sql`](supabase/schema.sql) e premi **Run**.
3. Apri **Project Settings → API** e copia:
   - **Project URL**
   - **chiave pubblica** (`anon public key` oppure `publishable key`)
4. Su GitHub apri [`js/config.js`](js/config.js), premi l'icona della matita,
   sostituisci i due valori e salva con **Commit changes**.
5. Attendi un minuto che GitHub Pages si aggiorni, poi accedi con email e password.

> La chiave pubblica è pensata per stare nell'app: **non è una password**.
> I dati sono protetti dall'accesso e dalle regole **RLS** incluse nello schema SQL:
> ogni utente vede e modifica soltanto i propri clienti, preventivi e lavori.
> **Non inserire mai la chiave segreta** (`service_role` / `secret key`).

**Consiglio per l'amministratore:** se vuoi che solo tu possa creare account,
nelle impostazioni di Supabase apri la sezione **Authentication** e disattiva
la possibilità di registrare nuovi utenti. È una protezione applicata da
Supabase stesso, quindi vale anche per chi prova a ignorare l'app.

**Consiglio:** quando crei l'account, Supabase potrebbe chiederti di confermare
l'email. Controlla la posta e clicca il link. Per le prove puoi anche disattivare
la conferma in **Authentication → Providers → Email**.

---

## Pubblicare su GitHub Pages

1. Crea un repository su GitHub e carica **tutti** i file di questa cartella
   (mantieni le sottocartelle `css`, `js`, `icons`, `supabase`).
2. Nel repository apri **Settings → Pages**.
3. In **Build and deployment** scegli **Deploy from a branch**, ramo `main`,
   cartella `/ (root)`, e salva.
4. Dopo qualche minuto l'app sarà online all'indirizzo
   `https://TUONOME.github.io/NOMEREPOSITORY/`.

Non serve compilare niente: sono solo file HTML, CSS e JavaScript.

---

## Installare l'app

- **iPhone/iPad:** apri il sito in Safari → Condividi → “Aggiungi alla schermata Home”.
- **Android:** menu del browser → “Installa app” (o “Aggiungi alla schermata Home”).
- **PC (Chrome/Edge):** icona di installazione nella barra degli indirizzi.

---

## File del progetto

```
index.html            la pagina principale
css/                  l'aspetto grafico: struttura, temi, schermata Oggi, pagine pubbliche
fonts/                i caratteri dei temi
js/config.js          il collegamento predefinito a Supabase (chiave pubblica)
js/                   la logica divisa per sezione (vedi docs/CODE-MAP.md)
manifest.json         le informazioni per installare l'app
service-worker.js     fa funzionare l'app anche senza connessione
icons/                le icone dell'app
supabase/schema.sql   il codice SQL da incollare su Supabase
docs/                 documentazione tecnica (architettura, codice, dati, test)
tests/                test automatico, controlli sulle regole e pubblicazione
PIANO-PRODOTTO.md     strategia, offerta e tappe per vendere l'app
CONTRIBUTING.md       come lavorare sul progetto e cosa aggiornare
SECURITY.md           sicurezza, chiavi e checklist
CHANGELOG.md          storia delle versioni
HANDOFF.md            stato attuale del progetto (per riprendere il lavoro)
DIARIO.md             diario delle sessioni di lavoro
AGENTS.md             regole di lavoro per l'agente
```
