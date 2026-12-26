# Migrazioni del database

`supabase/schema.sql` è lo **schema completo** usato per una nuova installazione.

Da ora, ogni modifica a un database **già esistente** va salvata qui come
migrazione separata, con nome:

```text
AAAAMMGGHHMMSS_descrizione_breve.sql
```

Esempio:

```text
20261220123000_add_client_email.sql
```

Il codice iniziale è la data e l'ora: garantisce ordine di applicazione
e nomi unici. **Non modificare mai un file già applicato** al database:
per correggere, crea una nuova migrazione.

## Regole

Ogni modifica al database è il punto più rischioso del progetto: un errore
qui tocca i dati veri di tutti gli utenti. Per questo:

1. **Piano approvato.** Prima di scrivere la migrazione, spiega all'utente
   cosa cambia e aspetta il suo ok (AGENTS.md §3, passo 3).
2. **Solo aggiunte compatibili.** Si aggiungono tabelle, colonne con un
   valore predefinito, indici, vincoli. **Non** si cancellano o rinominano
   colonne usate dall'app pubblicata: prima si pubblica il codice che smette
   di usarle, poi (in una migrazione successiva) si rimuovono.
3. **Idempotente.** Si può eseguire due volte senza danni:
   `if not exists`, `drop ... if exists`, `create or replace`.
4. **Sicurezza nella stessa migrazione.** Tabella nuova = `user_id`,
   RLS attiva, policy e indice su `user_id` nello stesso file (SIC-2, SIC-3).
5. **Vincoli nel database.** `not null`, `check` (stati, importi, lunghezze),
   `unique` dove serve (DAT-2, SIC-9). Prima di aggiungere un vincolo a una
   tabella esistente, controlla con una query che i dati attuali lo rispettino.
6. **Indici** per ogni colonna usata per filtrare o collegare (PRE-6).
7. **Operazioni "tutto o niente"** come funzioni SQL (`create or replace
   function ... security definer set search_path = public`) con controllo di
   `auth.uid()` (DAT-3, SIC-4).
8. **Prima il database, poi il codice.** La migrazione si applica col flusso
   GitHub Actions (`docs/ADMIN-SETUP.md`) **prima** di pubblicare il codice
   che la usa (PUB-3). Il codice nuovo non contiene ripieghi per colonne
   mancanti (DAT-7).
9. **Mai modificare un file già applicato.** Per correggere, nuova migrazione.
10. **Allineare tutto:** `schema.sql` (schema completo attuale),
    `docs/DATA-MODEL.md`, la tabella qui sotto, `CHANGELOG.md`, backup e
    importazione se ci sono campi nuovi (DAT-11).
11. **Niente dati personali o chiavi** nelle migrazioni.

### Modello di migrazione

```sql
-- ============================================================
-- iDesk — Titolo breve in italiano
-- ------------------------------------------------------------
-- Perché: una o due righe.
-- Usata da: js/store.js (Store.nomeMetodo)
-- ============================================================

create table if not exists public.esempio (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null check (char_length(nome) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists esempio_user_idx on public.esempio(user_id);

alter table public.esempio enable row level security;

drop policy if exists "esempio_owner_all" on public.esempio;
create policy "esempio_owner_all" on public.esempio
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

### Prova prima di applicare

- Leggi la migrazione riga per riga: cosa succede ai dati **già presenti**?
- Se possibile, provala su un progetto Supabase di prova.
- Dopo l'applicazione: prova con due account che nessuno veda i dati
  dell'altro, e che l'app pubblicata continui a funzionare.

## Perché

- Permette di ricostruire la storia del database.
- Un programmatore esterno capisce quali modifiche sono già state applicate.
- Evita di rieseguire a mano istruzioni diverse su PC, telefono o nuovi progetti.

## Migrazioni presenti

| File | Cosa attiva |
|---|---|
| [`20261215120000_cancellazione_account.sql`](20261215120000_cancellazione_account.sql) | Funzione `delete_my_account()` per il pulsante “Elimina il mio account” |
| [`20261215120100_tabella_appartamenti.sql`](20261215120100_tabella_appartamenti.sql) | Tabella `apartments` (immobili dei clienti, con verifica online) |
| [`20261215120200_collegamento_appartamenti.sql`](20261215120200_collegamento_appartamenti.sql) | Colonna `apartment_id` su preventivi e lavori |
| [`20261215120400_collegamento_pagamenti_foto.sql`](20261215120400_collegamento_pagamenti_foto.sql) | Lavoro da preventivo (`quote_id`), pagamenti e foto dei lavori |
| [`20261215120500_soldi_magazzino.sql`](20261215120500_soldi_magazzino.sql) | Tabelle `entries`, `materials`, `material_movements` |
| [`20261215120600_data_intervento_listino.sql`](20261215120600_data_intervento_listino.sql) | Data intervento sui lavori e tabella `price_items` |
| [`20261215120700_interventi_calendario.sql`](20261215120700_interventi_calendario.sql) | Tabella `interventions` (calendario) |
| [`20261216120000_clienti_email_telefoni.sql`](20261216120000_clienti_email_telefoni.sql) | `clients.email` e `clients.phones` |
| [`20261223120000_dati_esempio.sql`](20261223120000_dati_esempio.sql) | Colonna `is_sample` su tutte e 9 le tabelle (dati di esempio eliminabili) |
| [`20261224100000_updated_at.sql`](20261224100000_updated_at.sql) | `updated_at` su `clients`, `apartments`, `quotes`, `entries` e trigger che lo aggiorna su tutte le tabelle modificabili |
| [`20261224180000_orari_interventi.sql`](20261224180000_orari_interventi.sql) | `interventions`: `start_time`, `end_time`, `all_day`, `assigned_to`; trigger che tiene uguale la vecchia `time` |
| [`20261224180100_orario_inizio_valido.sql`](20261224180100_orario_inizio_valido.sql) | `interventions`: l'inizio non può essere 24:00 |
| [`20261225100000_archivio_file.sql`](20261225100000_archivio_file.sql) | Archivio privato `idesk-files` e tabella `media` (foto e documenti) |
| [`20261225100100_archivio_file_permessi.sql`](20261225100100_archivio_file_permessi.sql) | `media`: permessi espliciti e percorsi senza `..` |
| [`20261225110000_interno_piano.sql`](20261225110000_interno_piano.sql) | `apartments`: `floor` (piano) e `unit` (interno), facoltativi |
| [`20261225120000_tipo_referente.sql`](20261225120000_tipo_referente.sql) | `apartments`: `kind` (tipo), `contact_name` e `contact_phone` (referente sul posto) |
| [`20261225125000_dati_dal_preventivo.sql`](20261225125000_dati_dal_preventivo.sql) | I lavori vecchi prendono cliente e appartamento dal loro preventivo |
| [`20261225130000_lavoro_con_appartamento.sql`](20261225130000_lavoro_con_appartamento.sql) | `jobs`: cliente e appartamento obbligatori, cliente preso dall'appartamento; collegamenti fissi |
| [`20261225140000_preventivi_del_lavoro.sql`](20261225140000_preventivi_del_lavoro.sql) | `quotes.job_id` al posto di `jobs.quote_id`, un solo accettato per lavoro, funzione `create_job_from_quote()` |
| [`20261225150000_numeri_preventivi.sql`](20261225150000_numeri_preventivi.sql) | Tabella `quote_counters`, funzione `next_quote_number()` e numeri unici per artigiano |
| [`20261225160000_acquisti.sql`](20261225160000_acquisti.sql) | Tabelle `purchases` e `purchase_lines`, ricevute in `media`, funzioni `save_purchase()`, `delete_purchase()` e `save_movement()` |
| [`20261225170000_soldi_cliente.sql`](20261225170000_soldi_cliente.sql) | `entries.client_id`: entrate e spese di un cliente, con o senza lavoro; `media.entry_id`: i loro allegati |
| [`20261225180000_materiale_intervento.sql`](20261225180000_materiale_intervento.sql) | `material_movements.intervention_id`: materiale usato da un intervento |
| [`20261225190000_pagamenti.sql`](20261225190000_pagamenti.sql) | Tabella `payments`, copia da `quotes.payments`, funzione `save_payment()`. Non rilanciarla da sola a mano: tornerebbero i pagamenti eliminati |
| [`20261226100000_pagamenti_vecchi_chiusi.sql`](20261226100000_pagamenti_vecchi_chiusi.sql) | `quotes.payments` non si scrive più: la vecchia app riceve un errore invece di perdere un pagamento |
| [`20261226110000_tipo_cliente.sql`](20261226110000_tipo_cliente.sql) | `clients.kind`: cliente `privato` oppure `azienda`; quelli già scritti restano `privato` |
| [`20261226120000_dati_azienda.sql`](20261226120000_dati_azienda.sql) | `clients`: `vat_number` (Partita IVA) e `contact_name` (persona di riferimento), facoltativi |
| [`20261226130000_logo_attivita.sql`](20261226130000_logo_attivita.sql) | Tabella `business_logos`: il logo esce dai dati dell'accesso, che troppo grandi bloccavano il caricamento delle foto |
