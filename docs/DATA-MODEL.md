# Modello dati — iDesk

> Tabelle, campi, regole di sicurezza e formato dei dati.
> Schema completo: [`supabase/schema.sql`](../supabase/schema.sql).

## 1. Panoramica

```text
auth.users (Supabase)
    │ 1
    │
    ├──< clients
    │       │ 1
    │       ├──< apartments
    │       ├──< quotes
    │       └──< jobs
    │
    └──< (user_id su ogni tabella)
```

- Ogni riga appartiene a un utente tramite `user_id`.
- `client_id` collega preventivi e lavori a un cliente.
- Appartamenti: più immobili per cliente (`client_id` obbligatorio); se il
  cliente viene eliminato, i suoi appartamenti vengono eliminati con lui
  (`on delete cascade`).
- Se un cliente viene eliminato, il `client_id` dei preventivi diventa `NULL`
  (`on delete set null`). Un cliente o un appartamento con **lavori** non si elimina.
- Le regole **RLS** impediscono a un utente di leggere o modificare righe altrui.

## 2. Tabella `clients`

| Campo | Tipo | Vincoli | Note |
|---|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` | |
| `user_id` | `uuid` | NOT NULL, FK `auth.users(id)` on delete cascade | Proprietario |
| `name` | `text` | NOT NULL | Nome e cognome / ragione sociale |
| `phone` | `text` | default `''` | Telefono |
| `address` | `text` | default `''` | Indirizzo |
| `kind` | `text` | NOT NULL, default `'privato'`, check | `privato` oppure `azienda` (anche condominio, negozio, studio) |
| `vat_number` / `contact_name` | `text` | NOT NULL, default `''`, al massimo 20 e 120 caratteri | Partita IVA e persona di riferimento, facoltative; si vedono solo per `azienda` |
| `notes` | `text` | default `''` | Note libere |
| `is_sample` | `boolean` | NOT NULL, default `false` | `true` = riga di esempio |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | Scritto dal database a ogni modifica |

### Appartamenti di un cliente (`apartments`)

Un cliente può avere più appartamenti/immobili. La tabella è stata aggiunta
il 15 dicembre 2026 (migrazione
[`20261215120100_tabella_appartamenti.sql`](../supabase/migrations/20261215120100_tabella_appartamenti.sql)).

| Campo | Tipo | Vincoli | Note |
|---|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` | |
| `user_id` | `uuid` | NOT NULL, FK `auth.users(id)` on delete cascade | Proprietario |
| `client_id` | `uuid` | NOT NULL, FK `clients(id)` on delete cascade | Cliente collegato |
| `label` | `text` | default `''` | Nome breve (es. “Casa”, “Ufficio”) |
| `address` | `text` | NOT NULL, default `''` | Via e numero civico |
| `city` | `text` | default `''` | Città |
| `postal_code` | `text` | default `''` | CAP |
| `floor` / `unit` | `text` | NOT NULL, default `''`, al massimo 20 caratteri | Piano e interno, facoltativi. Non vanno nel link della mappa |
| `kind` | `text` | NOT NULL, default `'appartamento'` | `appartamento`, `negozio`, `ufficio`, `struttura` o `altro` |
| `contact_name` / `contact_phone` | `text` | NOT NULL, default `''`, al massimo 120 e 40 caratteri | Referente sul posto, facoltativo |
| `lat` / `lng` | `numeric(10,7)` | NULL | Coordinate se trovato online |
| `verified` | `boolean` | NOT NULL, default `false` | Non più usato dall'app: sempre `false` dal 25 dicembre 2026 |
| `source` | `text` | default `''` | `online` oppure `manual` |
| `notes` | `text` | default `''` | Come si entra (citofono, chiavi, parcheggio) e altre note |
| `is_sample` | `boolean` | NOT NULL, default `false` | `true` = riga di esempio |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | Scritto dal database a ogni modifica |

Le vie arrivano da **Photon** di Komoot (gratuito, dati OpenStreetMap,
solo Italia) mentre si scrive: si tocca quella giusta e il civico si
scrive nella sua casella. `address` è "Via Roma, 12" (la virgola separa
via e civico); in `clients.address` seguono CAP e città. Una via non
scelta dall'elenco si salva solo dopo una conferma (`source` = `manual`).
`lat` e `lng` restano vuoti: sarebbero quelli della via, non del civico.
Se la tabella non esiste ancora sul database, l'app continua a funzionare
senza appartamenti e mostra un avviso (nessun dato perso).
Un preventivo può collegarsi a un appartamento del cliente (`apartment_id`
facoltativo), un lavoro ce l'ha **sempre**: la tendina nei
moduli mostra solo gli appartamenti del cliente scelto. Per i **lavori** l'app
lo chiede sempre e non lascia eliminare un appartamento con lavori collegati.

## 3. Tabella `quotes`

| Campo | Tipo | Vincoli | Note |
|---|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` | |
| `user_id` | `uuid` | NOT NULL, FK `auth.users(id)` on delete cascade | Proprietario |
| `client_id` | `uuid` | FK `clients(id)` on delete set null | Può essere `NULL` |
| `apartment_id` | `uuid` | FK `apartments(id)` on delete set null | Appartamento collegato (facoltativo) |
| `job_id` | `uuid` | FK `jobs(id)` on delete set null | Lavoro del preventivo, vuoto se è da solo. Stesso cliente del lavoro, non si cambia; un solo `Accettato` per lavoro. Lo crea `create_job_from_quote()` |
| `replaces_id` | `uuid` | FK `quotes(id)` on delete set null, unico | La versione prima. Stesso cliente, non si cambia; ogni versione ne ha al massimo una dopo |
| `number` | `text` | NOT NULL, default `''`, unico per utente (esempi e vuoti esclusi) | Numero preventivo. Lo dà `next_quote_number(prefisso)`, che ricorda l'ultimo dato in `quote_counters` (`user_id`, `prefix`, `last_number`; RLS attiva) |
| `date` | `date` | NOT NULL, default `current_date` | Formato `YYYY-MM-DD` |
| `status` | `text` | NOT NULL, default `'Bozza'`, check | Vedi stati sotto |
| `lines` | `jsonb` | NOT NULL, default `'[]'` | Array di righe |
| `subtotal` | `numeric(12,2)` | NOT NULL, default `0` | Netto |
| `vat_total` | `numeric(12,2)` | NOT NULL, default `0` | IVA |
| `total` | `numeric(12,2)` | NOT NULL, default `0` | Totale |
| `payments` | `jsonb` | NOT NULL, default `'[]'` | **Non più usata**: copiata nella tabella `payments` (§5), si toglierà senza ripetere la copia |
| `notes` | `text` | default `''` | Note |
| `is_sample` | `boolean` | NOT NULL, default `false` | `true` = riga di esempio |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | Scritto dal database a ogni modifica |

### Stati preventivo

Valori **esatti** ammessi:

- `Bozza`
- `Inviato`
- `Accettato`
- `Rifiutato`
- `Annullato`: lo ritira l'artigiano
- `Sostituito`: c'è una versione più nuova

I passaggi li fa `set_quote_status(preventivo, stato, updated_at letto)`, insieme
a quelli delle versioni prima: inviando la nuova, quelle `Inviato` diventano
`Sostituito`; quella `Accettato` lo diventa solo quando si accetta la nuova.
Errore `ID409` se la riga è cambiata o c'è già una versione dopo. I pagamenti di
tutte le versioni contano su ognuna (`quote_versions()`), e diventando lavoro si
collegano tutte. Migrazione `20261226170000_versioni_preventivi.sql`, non ancora
applicata.

Il Riepilogo conta gli **incassi pagati** (somma dei `payments` dei
preventivi `Accettato`, più le entrate manuali) e il **da incassare**
(`total` degli accettati meno pagato).

I pagamenti stanno nella tabella `payments` (§5).

### Formato di `lines`

```json
[
  {
    "description": "Riparazione porta",
    "qty": 2,
    "price": 100,
    "vat": 22
  }
]
```

Regole applicate dall'app:

- `qty` e `price` sono limitati a ≥ 0;
- `vat` è limitato tra 0 e 100;
- netto riga = `round2(qty * price)`;
- IVA riga = `round2(netto * vat / 100)`;
- subtotale = somma dei netti;
- IVA totale = somma delle IVA di riga;
- totale = subtotale + IVA totale.

I totali vengono **salvati** in `subtotal`, `vat_total` e `total`, non ricalcolati
a ogni lettura. Se in futuro cambia la formula, serve una migrazione dei dati.

## 4. Tabella `jobs`

| Campo | Tipo | Vincoli | Note |
|---|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` | |
| `user_id` | `uuid` | NOT NULL, FK `auth.users(id)` on delete cascade | Proprietario |
| `client_id` | `uuid` | NOT NULL, FK `clients(id)` on delete no action | Sempre il cliente dell'appartamento: lo scrive il trigger `jobs_set_client` e non cambia più |
| `apartment_id` | `uuid` | NOT NULL, FK `apartments(id)` on delete no action | Obbligatorio; si cambia solo con un altro dello stesso cliente |
| `quote_id` | `uuid` | FK `quotes(id)` on delete set null | **Non più usata** (passo 1.4): il collegamento sta in `quotes.job_id`. Si toglie dopo la pubblicazione |
| `title` | `text` | NOT NULL | Titolo del lavoro |
| `status` | `text` | NOT NULL, default `'Da iniziare'`, check | Vedi stati sotto |
| `photos` | `jsonb` | NOT NULL, default `'[]'` | **Non più usata** dall'app (Fase 3): le foto stanno in `media`. La colonna si toglie con una migrazione dopo la pubblicazione |
| `work_date` | `date` | NULL | Data (prevista) di intervento; alimenta il pannello omonimo del Riepilogo |
| `notes` | `text` | default `''` | Note |
| `is_sample` | `boolean` | NOT NULL, default `false` | `true` = riga di esempio |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | Scritto dal database a ogni modifica |

### Stati lavoro

Valori **esatti** ammessi:

- `Da iniziare`
- `In corso`
- `Completato`

La data singola (`work_date`, facoltativa e storica) resta per
compatibilità; la programmazione vera è nella tabella `interventions`
(più interventi per lavoro, ognuno con stato proprio — vedi §5).

## 5. Soldi e magazzino (`entries`, `materials`, `material_movements`)

- `entries`: registrazioni manuali di soldi. `kind` è `entrata` o `spesa`
  (check), `amount > 0`, `date`, `category`/`description`/`contact_name`
  (fornitore o cliente), `method`, `client_id`, `job_id` e `quote_id` facoltativi
  (il lavoro è sempre di quel cliente; eliminando il cliente resta vuoto),
  `notes`. I pagamenti dei preventivi **non** stanno qui: stanno in
  `payments` e la vista Soldi li unisce a lettura.
- `materials`: magazzino. `name`, `unit` (testo libero: pz, kg, m…),
  `quantity` (giacenza, ≥ 0), `unit_cost`, `supplier`, `reorder_level`
  (soglia sottoscorta, 0 = nessun avviso), `notes`.
- `material_movements`: movimenti. `kind` in `acquisto` / `uso` /
  `rettifica` (check), `quantity` <> 0 (uso e acquisto positivi,
  rettifica con segno), `unit_cost`, `date`, `supplier`, `job_id`
  facoltativo (obbligatorio per l'uso lato app), `notes`.
  Regole applicate dall'app: acquisto aumenta la giacenza e aggiorna il
  costo unitario; uso la diminuisce (bloccato se insufficiente) e alimenta
  il costo materiali del lavoro; le spese del registro includono gli
  acquisti (`quantity × unit_cost`) una sola volta.
- `price_items` (listino): `description`, `price`, `vat` (0/4/5/10/22),
  `notes`; l'app le inserisce come righe di preventivo già compilate. Con
  RLS come le altre tabelle (`price_items_owner_all`).
- `interventions` (interventi schedulati): `job_id` (FK `jobs`, cascade),
  `title`, `date`, `time` (testo `HH:MM`, può essere vuota), `status`
  (`Programmato`/`In corso`/`Completato`/`Annullato`, check), `notes`.
  Un lavoro completato che riapre un intervento torna da solo
  `In corso` (gestito dall'app in `Store.saveIntervention`).
  Dal passo 2.1a: `start_time` e `end_time` (tipo `time`, facoltative; la
  fine vuole l'inizio e viene dopo), `all_day` (senza ore), `assigned_to`
  (testo libero, max 80). La vecchia `time` è tenuta uguale a `start_time`
  dal trigger `sync_intervention_time()` e si toglie nel passo 2.1c.

### Pagamenti (`payments`)

Migrazione `20261225190000_pagamenti.sql` (passo 4.5), non ancora applicata.

- `quote_id` obbligatorio (eliminando il preventivo si eliminano), `amount` > 0,
  `date`, `method` (Bonifico/Contanti/Carta/Assegno/Altro), `notes` (max 120).
- `job_id` è il lavoro del preventivo: lo scrive **solo il database**, anche
  quando il preventivo diventa un lavoro più tardi. Eliminando il lavoro resta vuoto.
- Si registra con `save_payment(dati)`: conta quanto manca con preventivo e lavoro
  bloccati (stessa regola di `quoteDue()`), errore `ID422` se è di più. L'`id` lo
  sceglie l'app: riprovando non nascono doppioni. Su un preventivo di esempio il
  pagamento è di esempio.
- La migrazione copia i pagamenti da `quotes.payments` solo per i preventivi che
  non hanno ancora righe. Poi la vecchia colonna è chiusa (`quotes_payments_closed`,
  errore `ID426`): una versione vecchia dell'app non può più scriverci.
- Backup: elenco `payments`; nei file vecchi stanno dentro il preventivo e si
  importano ancora.

### Acquisti (`purchases`, `purchase_lines`)

Migrazione `20261225160000_acquisti.sql` (passi 4.1-4.4), non ancora applicata.

- `purchases`: `supplier`, `date`, `doc_number`, `method`, `subtotal`,
  `vat_total`, `total`, `notes`. I totali li calcola il database.
- `purchase_lines`: `position`, `description`, `quantity`, `unit_cost` (senza
  IVA), `vat` e `destination`: `magazzino` (con `material_id`), `lavoro` (con
  `job_id`) o `generale`.
- `material_movements.purchase_id` dice da quale acquisto arriva il movimento;
  `media.purchase_id` collega la ricevuta.
- `material_movements.intervention_id` (facoltativo, dello stesso lavoro) dice in
  quale intervento si è usato il materiale; eliminando l'intervento resta vuoto.
  Migrazione `20261225180000_materiale_intervento.sql`, non ancora applicata.

Si scrivono **solo** con le funzioni del database, tutto o niente:

- `save_purchase(dati)`: nuovo acquisto o modifica (con l'`updated_at` letto).
- `delete_purchase(id)`: elimina e toglie dal magazzino quello che aveva aggiunto.
- `save_movement(dati)`: movimento scritto a mano e giacenza insieme.

L'`id` lo sceglie l'app: riprovando dopo un errore di rete non nascono
doppioni. Errori: `ID409` modificato altrove, `ID422` giacenza insufficiente
o materiale già usato.

### Logo dell'attività (`business_logos`)

Una riga per account: `user_id` (chiave, si elimina con l'account), `logo`
(`data:image/…`, al massimo 300.000 caratteri), `updated_at`. RLS: ognuno solo il suo.
Il resto del profilo resta nei dati dell'accesso (`business_profile`), **mai il logo**:
quei dati viaggiano con ogni richiesta e oltre 16 KB l'archivio dei file risponde 400.

### Ultima modifica (`updated_at`)

Dal passo 0.6a tutte le tabelle modificabili (tutte tranne
`material_movements`) hanno `updated_at`, scritto dal trigger
`set_updated_at()` (migrazione
[`20261224100000_updated_at.sql`](../supabase/migrations/20261224100000_updated_at.sql)):
un valore mandato dall'app in una modifica viene ignorato. Non cambia quando
è il database a svuotare un collegamento dopo un'eliminazione
(`on delete set null`), perché non è una modifica dell'artigiano.

### Dati di esempio (`is_sample`)

Dal passo 0.3 tutte e 9 le tabelle (`clients`, `apartments`, `quotes`,
`jobs`, `entries`, `materials`, `material_movements`, `price_items`,
`interventions`) hanno la colonna `is_sample boolean not null default false`
(migrazione [`20261223120000_dati_esempio.sql`](../supabase/migrations/20261223120000_dati_esempio.sql)).
Le righe caricate da Impostazioni → Dati di esempio o dal riquadro in Oggi
hanno `is_sample = true`; quelle create o importate normalmente restano
`false`. L'app elimina solo le righe con `is_sample = true`, partendo dai
figli verso i padri; se una riga di esempio è collegata a un dato vero
(es. un immobile vero aggiunto a un cliente di esempio) resta e viene
segnalata, per non toccare nulla di vero. I dati vengono da
`js/esempio.js`, stessa logica di `tests/dati-esempio/genera.py` (senza le
foto disegnate), con date relative a oggi. Backup JSON, importazione e CSV
(clienti, preventivi, lavori) riportano il segno di esempio.

### Misure (`measures`)

Migrazione `20261226140000_misure.sql`, applicata il 26 dicembre 2026.

- `apartment_id` (obbligatorio, fisso, `on delete cascade`), `name`, `notes` e
  `lines`: elenco di `{ label, w, h, d }`, larghezza, altezza e profondità in
  centimetri con un decimale; 0 vuol dire non misurata.
- Non c'è un collegamento al lavoro: il lavoro mostra le misure del suo appartamento.
- `media.measure_id` collega le foto; l'app le elimina con la misura.

### Note (`notes`)

Migrazione `20261226150000_note.sql`, non ancora applicata.

- `body` (fino a 4000 caratteri), `remind_date` e `remind_time` facoltativi: giorno e
  ora locali, come negli interventi; l'ora solo con il giorno. `done` la toglie da Oggi.

## 5b. Archivio privato (`media` e bucket `idesk-files`)

Foto e documenti stanno nell'archivio file di Supabase, in un bucket **non
pubblico** (al massimo 10 MB, JPEG, PNG, WebP o PDF). Percorso
`{user_id}/{tabella}/{id}/{nome}`: ognuno legge e scrive solo nella propria
cartella. La tabella `media` ne tiene l'elenco. L'app la userà dal passo 0.7b.

| Campo | Tipo | Regole | Significato |
|---|---|---|---|
| `job_id`, `intervention_id` | `uuid` | facoltativi, `on delete set null`, dello stesso utente | A che cosa appartiene |
| `kind` | `text` | `foto`, `ricevuta`, `documento` | Genere |
| `storage_path`, `thumb_path` | `text` | nella cartella dell'utente; il primo è unico | File e miniatura |
| `mime`, `size`, `width`, `height` | | tipi ammessi, `size` da 1 byte a 10 MB | Dati del file |
| `phase` | `text` | vuoto, `prima`, `durante`, `dopo` | Momento |
| `caption`, `taken_at` | | didascalia fino a 300 caratteri | |
| `is_sample`, `created_at`, `updated_at` | | come le altre tabelle | |

Eliminando un lavoro la riga resta senza collegamento: l'app deve togliere
prima i file, poi le righe. Vale anche per l'eliminazione dell'account: il
database toglie le righe, **non** i file (da fare nel passo 0.7b).
`purchase_id` collega la ricevuta al suo acquisto (passo 4.1), `entry_id`
l'allegato alla sua entrata o spesa, `measure_id` la foto alla sua misura.

## 6. Indici

```sql
clients_user_idx  on clients(user_id)
apartments_user_idx   on apartments(user_id)
apartments_client_idx on apartments(client_id)
quotes_user_idx   on quotes(user_id)
quotes_client_idx on quotes(client_id)
quotes_apartment_idx on quotes(apartment_id)
quotes_one_next_idx on quotes(replaces_id), unico
jobs_user_idx     on jobs(user_id)
jobs_client_idx   on jobs(client_id)
jobs_apartment_idx on jobs(apartment_id)
```

Servono a rendere più veloci le letture filtrate per utente e per cliente.

## 7. Sicurezza RLS

Su ogni tabella:

```sql
alter table public.<tabella> enable row level security;

create policy "<tabella>_owner_all" on public.<tabella>
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
```

Conseguenze:

- senza login, l'API non restituisce righe;
- un utente autenticato vede solo le righe con il proprio `user_id`;
- non può inserire righe con un `user_id` diverso;
- la chiave pubblica può stare nel client: da sola non apre i dati.

## 8. Dati della vecchia Prova locale

La Prova locale è stata tolta nel passo 0.2. Su alcuni dispositivi può restare
`localStorage['idesk_local_data']`, con gli stessi campi delle tabelle del
database (`clients`, `apartments`, `quotes`, `jobs`, `interventions`,
`entries`, `materials`, `materialMovements`, `priceItems`).

L'app non usa più questi dati direttamente: nella schermata di accesso mostra
l'avviso «Hai dati di prova su questo dispositivo: scaricali», scarica un
backup JSON con lo stesso formato dell'esportazione e non cancella nulla. Dopo
l'accesso il backup si importa da Impostazioni → I tuoi dati.

## 9. Modificare lo schema

`supabase/schema.sql` è lo schema **completo corrente**, usato per una nuova
installazione. Per modificare un database già esistente:

1. Scrivi la modifica SQL (es. `alter table ... add column ...`).
2. Eseguila nell'**SQL Editor** di Supabase.
3. Aggiorna `supabase/schema.sql` perché rifletta il nuovo stato.
4. Salva la migrazione in `supabase/migrations/` con nome
   `AAAAMMGG_descrizione.sql`.
5. Aggiorna `docs/DATA-MODEL.md` e `CHANGELOG.md`.
6. Testa in cloud (PC e telefono).

> Attenzione: `create table if not exists` **non** aggiunge colonne a una tabella
> già esistente. Le modifiche vanno sempre fatte con `alter table`.

## 10. Backup e ripristino

- Supabase offre backup gestiti dal piano del progetto.
- Per un export manuale si può usare **Database → Backups** oppure una query
  `select * from ...` da salvare.
- Prima di una modifica distruttiva (drop/alter), fare un backup o esportare i dati.
- I dati della vecchia Prova locale rimasti nel browser si scaricano come
  backup JSON dalla schermata di accesso (avviso «Hai dati di prova su questo
  dispositivo: scaricali»).
- Il backup JSON contiene anche `is_sample` per ogni riga; il CSV di clienti,
  preventivi e lavori ha la colonna «Di esempio» (Sì/No). L'importazione
  conserva `is_sample` sui dati importati.

## 11. Collegamenti

- [`schema.sql`](../supabase/schema.sql)
- [`ARCHITECTURE.md`](ARCHITECTURE.md)
- [`SECURITY.md`](../SECURITY.md)
- [`migrations/README.md`](../supabase/migrations/README.md)
