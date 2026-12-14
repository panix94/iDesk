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
- **Prova locale** — per usare subito l'app senza creare un account; i dati restano
  solo su quel dispositivo.
- **Supabase** — per sincronizzare i dati tra PC e telefono, con accesso protetto
  da email e password.

---

## Prova subito l'app

Apri `index.html` nel browser (o pubblica la cartella, vedi sotto) e scegli
**“Prova locale”**. Non serve altro: puoi inserire clienti, preventivi e lavori
e provare tutte le funzioni. I dati della prova restano sul dispositivo.

---

## Collegare Supabase (per sincronizzare PC e telefono)

> **Questa app è già collegata al progetto Supabase dell'artigiano**
> tramite il file [`js/config.js`](js/config.js). Su un PC o un telefono nuovi
> non devi reinserire nulla: apri il link e accedi con la tua email e password.
> I passaggi qui sotto servono solo se in futuro cambi progetto o ricrei il database.

1. Crea un account gratuito su [supabase.com](https://supabase.com) e un nuovo progetto.
2. Nel progetto apri **SQL Editor**, incolla tutto il contenuto di
   [`supabase/schema.sql`](supabase/schema.sql) e premi **Run**.
3. Apri **Project Settings → API** e copia:
   - **Project URL**
   - **chiave pubblica** (`anon public key` oppure `publishable key`)
4. Aggiorna i valori in [`js/config.js`](js/config.js) oppure, dall'app,
   tocca **“Collega Supabase”**, incolla i due valori e salva.
5. Crea il tuo account con email e password (oppure accedi se ce l'hai già).

> La chiave pubblica è pensata per stare nell'app: **non è una password**.
> I dati sono protetti dall'accesso e dalle regole **RLS** incluse nello schema SQL:
> ogni utente vede e modifica soltanto i propri clienti, preventivi e lavori.
> **Non inserire mai la chiave segreta** (`service_role` / `secret key`).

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
css/style.css         l'aspetto grafico (PC e telefono)
js/config.js          il collegamento predefinito a Supabase (chiave pubblica)
js/app.js             la logica: clienti, preventivi, lavori, login, Supabase
manifest.json         le informazioni per installare l'app
service-worker.js     fa funzionare l'app anche senza connessione
icons/                le icone dell'app
supabase/schema.sql   il codice SQL da incollare su Supabase
```
