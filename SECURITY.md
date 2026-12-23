# Sicurezza — iDesk

> Come sono protetti i dati, cosa controllare e cosa fare se qualcosa va
> storto. Le regole tecniche con codice `SIC-` sono in
> [`docs/STANDARD.md`](docs/STANDARD.md) §1; qui c'è il quadro d'insieme.

## 1. Modello di sicurezza

| Livello | Come è protetto |
|---|---|
| **Accesso** | Supabase Auth con email e password; recupero password via email |
| **Dati nel database** | Regole RLS su **tutte** le tabelle (`clients`, `apartments`, `quotes`, `jobs`, `entries`, `materials`, `material_movements`, `price_items`, `interventions`): ogni riga ha `user_id` e la policy confronta `auth.uid() = user_id` sia in lettura sia in scrittura |
| **Chiave nell'app** | Solo la chiave **pubblica** (`publishable`), in `js/config.js`. È fatta per stare nel browser: da sola non dà accesso ai dati |
| **Chiave segreta** | `service_role` / token di gestione: **mai** nel repository, nel browser o in chat. Solo nei Secrets di GitHub Actions |
| **Pagina** | Ogni testo dell'utente passa da `esc()` prima di entrare nella pagina |
| **Funzioni del database** | `delete_my_account()` e future funzioni: `security definer` con controlli (SIC-4) |

**Principio:** la vera barriera è il **database** (RLS e vincoli). I
controlli nell'app servono a dare messaggi chiari, ma chiunque può
scavalcarli: ogni regola che conta deve esistere anche nel database.

## 2. Minacce considerate

| Minaccia | Difesa | Stato |
|---|---|---|
| Un utente legge i dati di un altro | RLS su tutte le tabelle | Attiva |
| Un utente collega un suo preventivo al cliente di un altro | Policy con controllo del proprietario (SIC-3) | Da fare (DT-14), rischio basso: gli ID sono impossibili da indovinare |
| Codice ostile inserito come nome cliente o nota | `esc()` ovunque (SIC-5) | Attiva |
| Link pericolosi (`javascript:`) da dati importati | Solo indirizzi ammessi (SIC-6) | Da verificare a ogni nuovo link |
| Libreria CDN modificata o aggiornata male | Versione esatta + `integrity` (SIC-7) | Da fare (DT-6) |
| Script estranei nella pagina | Content-Security-Policy (SIC-12) | Da fare (DT-15) |
| Password deboli | Minimo 8 caratteri (SIC-10) | Da fare (oggi 6) |
| Chiave segreta finita nel repository | Mai nel codice; rotazione immediata (§6) | Procedura pronta |
| Perdita di dati (errore, cancellazione, guasto) | Conferme, esportazione JSON/CSV, backup Supabase | Backup automatici solo col piano Pro |
| Furto del telefono con dati della vecchia Prova locale | I dati restano solo nel browser e si possono scaricare dalla schermata di accesso; l'account cloud è protetto da password | Documentato |

## 3. Regole per chi sviluppa

Valgono per ogni modifica (dettagli in `docs/STANDARD.md`):

1. Nessun segreto nel codice (SIC-1).
2. Ogni tabella nuova con RLS e policy **nella stessa migrazione** (SIC-2).
3. Collegamenti verificati sullo stesso utente (SIC-3).
4. Funzioni del database con `search_path` fisso e controllo di `auth.uid()` (SIC-4).
5. `esc()` su ogni testo dell'utente; `textContent` quando basta (SIC-5).
6. Solo indirizzi `https:`, `tel:`, `mailto:`, `wa.me`, `data:image/...` (SIC-6).
7. Librerie esterne con versione esatta e `integrity` (SIC-7).
8. Niente `eval`, `new Function`, `onclick="..."` (SIC-8).
9. Lunghezze massime nell'app e nel database (SIC-9).
10. Nessun dato personale nei `console.log` (SIC-11).

## 4. Dati locali (vecchia Prova locale)

- La Prova locale è stata tolta nel passo 0.2; l'app non usa più quei dati.
- Su alcuni dispositivi può restare `localStorage['idesk_local_data']`, **non cifrato**: chi usa quel browser può leggerlo.
- Dalla schermata di accesso l'app avvisa e permette di scaricarlo come backup JSON senza cancellarlo; l'importazione nel proprio account avviene solo dopo l'accesso.
- I dati locali non vengono inviati a Supabase né migrati automaticamente al cloud.

## 5. Segnalare un problema

1. **Non** aprire una issue pubblica con i dettagli.
2. Usa la scheda **Security** del repository GitHub (*Report a vulnerability*).
3. In alternativa contatta direttamente il proprietario del repository.

## 6. Se qualcosa va storto

**Chiave pubblica usata in modo abusivo:** ruotala in Supabase, aggiorna
`js/config.js`, nuovo `CACHE_NAME`, pubblica.

**Chiave segreta o token esposti** (anche solo per un minuto, anche in un
commit poi cancellato):
1. Ruotali **subito** nel pannello Supabase / GitHub.
2. Aggiorna i Secrets di GitHub Actions.
3. Controlla i log di Supabase per accessi strani.
4. Verifica che i dati non siano stati modificati.
5. Scrivi l'accaduto nel diario (senza riportare la chiave).

Cancellarla dal repository **non basta**: va considerata compromessa.

**Dati di un utente persi o danneggiati:** ferma ogni modifica a quelle
tabelle, chiedi all'utente l'ultimo file di esportazione, verifica i backup
Supabase (piano Pro), ripristina su un progetto di prova prima che su
quello vero.

## 7. Checklist prima di pubblicare

- [ ] Nessuna chiave segreta, token o password nel diff e nei documenti.
- [ ] RLS attiva su tutte le tabelle, comprese le nuove.
- [ ] Policy nuove provate con due account diversi (uno non vede i dati dell'altro).
- [ ] I campi nuovi passano da `esc()` nella pagina e nella stampa.
- [ ] Link e immagini nuove accettano solo indirizzi ammessi.
- [ ] Nessuna libreria esterna nuova senza versione esatta e `integrity`.
- [ ] Nessun dato personale in `HANDOFF.md`, `DIARIO.md`, test o log.
- [ ] Nessun file `.env` o simili nel repository.

## 8. Prima di vendere (attivazioni da completare)

- Piano Supabase con backup automatici giornalieri.
- Conferma email obbligatoria alla registrazione.
- Pagine Privacy e Termini senza segnaposto, rilette da un legale.
- Content-Security-Policy, CDN bloccata, password ≥ 8 (DT-6, DT-15).
- Prova di ripristino da backup eseguita almeno una volta.
