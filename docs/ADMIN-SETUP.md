# Guida amministratore — impostazioni una tantum

> Istruzioni pratiche per l'amministratore di iDesk (chi ha accesso a GitHub e
> a Supabase). In parole semplici, nell'ordine giusto.
> La parte utente è già pronta nell'app: qui si attivano i servizi del pannello.
>
> **Ordine di lavoro (15 dicembre 2026):** prima le funzioni, poi le cose a
> pagamento. Per ora l'app è in modalità **gratuita senza scadenza**
> (`trialDays: 0` in `js/config.js`, contatore spento). Le sezioni a pagamento
> (§4 piano Pro, §6 dominio/email) si attivano più avanti, quando si vende.

## 0. Le quattro attivazioni

| # | Cosa | Dove | Tempo |
|---|---|---|---|
| 1 | Cancellazione account online | Supabase → SQL Editor | 2 minuti |
| 5 | Tabella appartamenti | Supabase → SQL Editor | 2 minuti |
| 2 | Link di recupero password | Supabase → Authentication → URL Configuration | 3 minuti |
| 3 | Registrazioni aperte oppure su invito | Supabase + `js/config.js` | 3 minuti |
| 4 | Backup automatici del database | Supabase (piano a pagamento) | 10 minuti |

Poi, separatamente: completare Privacy/Termini, dominio ed email professionale
(sezioni 5 e 6).

---

## 1. Cancellazione account (`delete_my_account`)

Senza questo passaggio il pulsante “Elimina il mio account” si rifiuta di
toccare i dati (in sicurezza). Per attivarlo:

1. Apri Supabase e scegli il progetto **iDesk**.
2. Menu a sinistra **SQL Editor** → **New query**.
3. Apri il file [`supabase/migrations/20261215120000_cancellazione_account.sql`](../supabase/migrations/20261215120000_cancellazione_account.sql),
   copia tutto il contenuto e incollalo nella query.
4. Premi **Run**. Deve finire senza errori.
5. Verifica (facoltativo): esegui `select proname from pg_proc where proname = 'delete_my_account';`
   deve restituire una riga.

Fatto: l'utente può eliminare da solo account e dati collegati.

**Attenzione:** prova prima con un account di prova: crea un utente finto,
inserisci un cliente, poi elimina l'account dall'app e controlla che non
riesca più ad accedere.

**Stessa procedura per gli appartamenti:** esegui anche il file
[`20261215120100_tabella_appartamenti.sql`](../supabase/migrations/20261215120100_tabella_appartamenti.sql)
nello stesso modo. Senza, nella scheda cliente compare l'avviso
“funzione non ancora attiva” e gli altri dati continuano a funzionare.
Poi esegui anche
[`20261215120200_collegamento_appartamenti.sql`](../supabase/migrations/20261215120200_collegamento_appartamenti.sql),
che aggiunge il collegamento appartamento a preventivi e lavori: senza,
le tendine mostrano “collegamento non attivo” e i documenti si salvano
comunque, senza collegamento.

### Caricamento automatico (consigliato: lo fa l'agente da GitHub)

Il repository ha già il pulsante automatico
(«Migrazioni Supabase» in GitHub Actions): scarica i file di
`supabase/migrations/` e li applica al database vero, in ordine.
Serve **una sola attivazione tua** (circa 5 minuti, senza scrivere codice):

1. **Token di accesso.** Su Supabase: icona del tuo profilo (in alto a
   destra) → **Account Settings** → **Access Tokens** → crea un token
   chiamato per esempio `iDesk caricamenti`, e copialo subito (si vede
   una sola volta).
   Se il token ha i permessi a scelta, servono quelli elencati nella
   sezione «Database di prova (separato da quello vero)» qui sotto. Senza,
   i flussi automatici si fermano con errore 403 “Missing required
   permission(s)” (provato il 15 dicembre 2026: il token creato per le sole
   migrazioni non li ha). Per aggiungerli: rigenera il token con quei
   permessi e aggiorna il segreto `SUPABASE_ACCESS_TOKEN` su GitHub
   (passo 3).
2. **Password del database.** Nel progetto: ⚙️ **Project Settings** →
   **Database** → **Reset database password**: scegli una password che
   ricorderai (salvala nel tuo gestore di password o su carta, a casa).
   Cambiarla non influisce sull'app, che usa email/password degli utenti
   e la chiave pubblica già presente nel codice.
3. **Segreti su GitHub.** Apri
   [github.com/panix94/iDesk](https://github.com/panix94/iDesk) →
   **Settings** → **Secrets and variables** → **Actions** →
   **New repository secret**, due volte:
   - nome `SUPABASE_ACCESS_TOKEN`, valore il token del passo 1;
   - nome `SUPABASE_DB_PASSWORD`, valore la password del passo 2.
4. **Fatto.** Dimmi “segreti pronti”: carico io le tre migrazioni già
   pronte (cancellazione, tabella appartamenti, collegamento) e verifico
   l'esito. In futuro scrivo io il file di migrazione, lo pubblico e il
   caricamento parte da solo.

> **Sicurezza:** i due segreti non vanno mai scritti in chat, nel codice
> o nelle issue: GitHub li maschera nei registri. Se un segreto viene
> esposto, rigeneralo (token nuovo da Supabase / nuova password database)
> e aggiorna il segreto su GitHub. Il token può essere revocato in
> qualsiasi momento dalla stessa pagina Access Tokens.

### Database di prova (separato da quello vero)

Le prove automatiche usano un progetto Supabase a parte (`idesk-test`),
così i test non toccano mai i dati degli artigiani. Su GitHub servono
tre segreti in più (**Settings → Secrets and variables → Actions**):

- `IDESK_TEST_URL` — indirizzo del progetto di prova
  (`https://<codice>.supabase.co`);
- `IDESK_TEST_KEY` — chiave pubblica del progetto di prova (usata dallo
  smoke test dal passo 0.1b);
- `IDESK_TEST_DB_PASSWORD` — password del database di prova.

Il flusso **«Migrazioni Supabase»** esegue prima il lavoro `prova` e solo
se riesce il lavoro `migrate` sul database vero:

1. ricava il codice del progetto di prova da `IDESK_TEST_URL`; se il
   segreto è vuoto, non è un indirizzo Supabase valido o contiene il
   progetto vero (`brnmxombgeaxcdtubfcr`), si ferma con errore;
2. spegne la conferma email **solo** sul progetto di prova
   (`mailer_autoconfirm: true`), mai su quello vero;
3. se il database di prova è vuoto applica prima `supabase/schema.sql`
   (le migrazioni da sole non creano le tabelle di base), poi applica le
   migrazioni con la CLI Supabase;
4. controlla che ci siano le 9 tabelle e che tutte abbiano la RLS attiva.

Serve il token `SUPABASE_ACCESS_TOKEN` già creato al passo 1, con questi
permessi attivi su entrambi i progetti (vero e di prova):

- **Database** — Read and write (`database_read`/`database_write`);
- **Auth config** — Read and write (`auth_config_read`/`auth_config_write`);
- **Project settings** — Read and write (`project_admin_write`, richiesto
  da Supabase per modificare la conferma email);
- **Connection pooling** — Read only (`database_pooling_config_read`):
  serve a `supabase link` per salvare l'indirizzo IPv4 del database,
  perché i computer di GitHub non hanno rete IPv6;
- **API keys** e **API key secrets** — Read only (per `supabase link`);
- **Backups** — Read only (per il flusso della sezione 4).

Se il flusso si ferma con errore 401 o 403 su un permesso mancante,
rigenera il token con quel permesso e aggiorna il segreto su GitHub.

**Attenzione:** l'indirizzo e la chiave di prova restano solo nei segreti
di GitHub. Non vanno mai scritti in `js/config.js` né nel codice dell'app
(decisione chiusa del piano, passo 0.1). La conferma email spenta vale
solo per il progetto di prova: non toccare quella del progetto vero.

## 2. Recupero password (link via email)

Il link “Password dimenticata?” invia un collegamento che deve tornare
all'indirizzo giusto del sito. Il codice dell'app è già pronto (rimanda
alla pagina corrente); manca solo l'elenco degli indirizzi consentiti.

**Via automatica (consigliata):** il flusso «URL recupero password
Supabase» in GitHub Actions fa la stessa cosa dal pannello: in lettura
mostra Site URL, Redirect URLs e stato registrazioni; in applicazione
aggiunge i tre indirizzi qui sotto a quelli già presenti (senza
toglierli), imposta il Site URL solo se è ancora il default Supabase e
poi riverifica. Richiede i permessi `auth_config_read`/`auth_config_write`
nel token (sezione 1). **Stato 15 dicembre 2026:** token aggiornato con i
permessi (Auth config in lettura/scrittura, Backups in sola lettura, più i
precedenti per le migrazioni), flusso applicato e riverificato: Site URL =
`https://panix94.github.io/iDesk/` e i tre indirizzi qui sotto presenti
nell'elenco (`uri_allow_list`). Resta solo la prova con un'email vera
(passo 4 qui sotto).

**Via manuale (riserva):** in Supabase:

1. **Authentication** → **URL Configuration**.
2. **Site URL**: `https://panix94.github.io/iDesk/`
   (se in futuro userai un dominio tuo, sostituiscilo).
3. **Redirect URLs**: aggiungi
   - `https://panix94.github.io/iDesk/`
   - `http://localhost:8765/` e `http://127.0.0.1:8765/` (solo per le prove sul PC)
4. Salva e prova con un account vero: richiedi la password, apri il link
   dall'email e verifica che si apra la finestra “Scegli una nuova password”.

Se il link porta a una pagina di errore, quasi sempre manca l'indirizzo
esatto in **Redirect URLs**.

## 3. Registrazioni aperte oppure solo su invito

Ci sono due interruttori, da usare insieme:

| Modalità | Nell'app (`js/config.js`) | Su Supabase |
|---|---|---|
| Aperta a tutti | `allowPublicSignup: true` | Authentication: registrazioni email attive |
| Solo su invito | `allowPublicSignup: false` | Authentication: registrazioni email spente |

- **Solo su invito (consigliato per i primi clienti):** metti `false` nel
  file, fai commit e push. La scheda “Crea account” sparisce. I nuovi account
  li crei tu da **Authentication → Users → Add user** (email + password;
  spunta “Auto Confirm User” così il cliente entra subito).
- **Aperta:** `true` e registrazioni attive su Supabase: chiunque può crearsi
  l'account dalla pagina pubblica.

In entrambi i casi, per cambiare `js/config.js` serve solo modificare il file
su GitHub (icona matita) e salvare: il sito si aggiorna da solo.

## 4. Backup automatici del database

I dati dei clienti sono in Supabase. Per proteggerli, lo stato reale è:

- **Piano gratuito (attuale): nessun backup automatico.** È la stessa
  Supabase a dirlo nella sua guida backup: i backup giornalieri sono dei
  piani Pro/Team/Enterprise e sui progetti gratuiti consiglia di esportare
  regolarmente i dati e conservarli fuori.
- **Controllo via API (predisposto ed eseguito):** il flusso «Controllo
  backup Supabase» elenca i backup del progetto in sola lettura (serve il
  permesso `backups_read` nel token, sezione 1). Eseguito il 15 dicembre
  2026 dopo l'aggiornamento del token: elenco vuoto, come atteso con il
  piano gratuito (non è un guasto).
- **Rete di sicurezza attuale:** l'export dalle Impostazioni.
  **Prova pratica una volta:** scarica un “Backup completo (JSON)” con un
  account di prova e verifica che si apra e contenga i dati. Promemoria:
  ripeti una volta al mese.
- **Quando si vende (piano a pagamento):** passa il progetto al **piano
  Pro** di Supabase (circa 25 $/mese): include backup giornalieri (7 giorni)
  e punti di ripristino; in alternativa, copie di sicurezza cifrate in uno
  spazio privato. **Mai** salvare dump del database in questo repository:
  è pubblico e un dump conterrebbe email e dati dei clienti in chiaro
  (avviso ufficiale Supabase).

## 5. Completare Privacy e Termini

Le pagine [`privacy.html`](../privacy.html) e [`termini.html`](../termini.html)
sono bozze corrette nella forma, con campi tra `[parentesi quadre]` da riempire:

| Campo | Dove trovarlo |
|---|---|
| Nome titolare e P.IVA | I tuoi dati fiscali |
| Email privacy / assistenza | La email professionale (vedi §6) |
| Regione del database | Nella home del progetto Supabase è indicato dove si trova (es. Europa centrale) |
| Città del foro (Termini) | La tua città / sede |

Dopo aver sostituito i campi: togli il commento iniziale `DA COMPLETARE...`
nei due file, aggiorna la data in alto e fai rileggere i testi a un
professionista (commercialista/avvocato) prima di vendere.
Aggiorna anche la data quando cambi il contenuto.

## 6. Dominio ed email professionale

Non serve per iniziare, ma per vendere serve: `nome@tuodominio.it` tocca
molto di più di un indirizzo generico.

1. **Acquista il dominio** (10-20 €/anno) da un registrar italiano o
   internazionale (Aruba, OVH, Cloudflare...). Scegli un nome libero anche
   come marchio, non solo come indirizzo web.
2. **Email professionale** (5-10 €/mese, es. Google Workspace o Microsoft 365):
   crea almeno `info@`, `privacy@` e `assistenza@`. Poi aggiorna i segnaposto
   `[email ...]` nelle pagine pubbliche e legali.
3. **Collega il dominio al sito (GitHub Pages):**
   - DNS, record **A** sul dominio nudo (@):
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - DNS, record **CNAME** per `www`: `panix94.github.io.`
   - Su GitHub: repository → **Settings → Pages → Custom domain**: scrivi il
     dominio, salva e spunta **Enforce HTTPS** quando è attivo.
   - Attendi la propagazione (da minuti a qualche ora).
4. **Dopo il dominio**, aggiorna in Supabase (sezione 2):
   Site URL e Redirect URLs con il nuovo indirizzo `https://tuodominio.it/`.
   Il codice dell'app non cambia: i percorsi sono relativi e il collegamento
   al database resta in `js/config.js`.

## 7. Checklist di lancio (Tappa 1 chiusa)

- [x] Migrazione cancellazione account eseguita e provata con account finto. (15 dicembre 2026, via flusso automatico)
- [x] Migrazione tabella appartamenti eseguita; ricerca indirizzo online provata. (15 dicembre 2026)
- [x] Migrazione collegamento appartamenti (preventivi/lavori) eseguita. (15 dicembre 2026)
- [x] Recupero password: indirizzi consentiti impostati e riverificati via
      flusso automatico (Site URL di produzione + i tre Redirect URLs).
      (15 dicembre 2026)
- [x] Prova del recupero password con un'email vera (account reale):
      superata il 15 dicembre 2026; stessa password rifiutata con
      messaggio chiaro, password diversa accettata.
- [x] Deciso: registrazioni aperte a tutti (app `allowPublicSignup: true`;
      lato Supabase confermato attivo: alla lettura del 15 dicembre 2026
      `disable_signup` non risulta impostato).
- [ ] Backup: controllo via API eseguito il 15 dicembre 2026 — nessun
      backup automatico (piano gratuito, atteso); export dalle
      Impostazioni come rete di sicurezza. Piano Pro quando si vende.
- [ ] Privacy e Termini senza parentesi quadre, riletti da un professionista.
- [ ] Email di assistenza vera nella pagina pubblica e nella guida.
- [ ] (Quando pronto) Dominio collegato e URL aggiornati su Supabase.
- [ ] Prova reale su PC **e** telefono con un account vero: login, cliente,
      preventivo con logo, stampa, sincronizzazione.

## 8. Se qualcosa non funziona

| Sintomo | Controllo probabile |
|---|---|
| “La cancellazione automatica non è ancora attiva” | Migrazione §1 non eseguita |
| “Funzione appartamenti non ancora attiva” in scheda cliente | Migrazione tabella appartamenti (§1) non eseguita |
| Tendina appartamento “collegamento non attivo” | Migrazione collegamento (§1) non eseguita |
| Nessun risultato nella ricerca appartamento | Indirizzo troppo generico: aggiungi numero civico e città |
| Il link email porta a errore | Redirect URLs §2 incomplete |
| Flussi «URL recupero password» / «Controllo backup» con errore 403 | Al token mancano i permessi della sezione 1 (`auth_config_read`/`auth_config_write`, `backups_read`) |
| La scheda “Crea account” non compare | `allowPublicSignup: false` in `js/config.js` |
| Nuovi utenti non riescono a registrarsi | Registrazioni spente su Supabase (§3) |
| Il sito continua a mostrare la vecchia versione | Attendi la fine del build di GitHub Pages; la cache si aggiorna da sola |
