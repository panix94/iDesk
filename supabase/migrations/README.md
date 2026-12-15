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

1. La migrazione contiene **solo** le istruzioni necessarie alla modifica.
2. Se possibile, usa istruzioni idempotenti (`if not exists`, `drop ... if exists`).
3. Dopo averla eseguita su Supabase, aggiorna anche `schema.sql` perché
   rappresenti lo schema completo corrente.
4. Aggiorna `docs/DATA-MODEL.md` e `CHANGELOG.md`.
5. Non inserire dati personali o chiavi nelle migrazioni.

## Perché

- Permette di ricostruire la storia del database.
- Un programmatore esterno capisce quali modifiche sono già state applicate.
- Evita di rieseguire a mano istruzioni diverse su PC, telefono o nuovi progetti.

## Migrazioni presenti

| File | Cosa attiva |
|---|---|
| [`20261215120000_cancellazione_account.sql`](20261215120000_cancellazione_account.sql) | Funzione `delete_my_account()` per il pulsante “Elimina il mio account” |
| [`20261215120100_tabella_appartamenti.sql`](20261215120100_tabella_appartamenti.sql) | Tabella `apartments` (immobili dei clienti, con verifica online) |
| [`20261215120200_collegamento_appartamenti.sql`](20261215120200_collegamento_appartamenti.sql) | Colonna `apartment_id` su preventivi e lavori (dopo la tabella appartamenti) |
