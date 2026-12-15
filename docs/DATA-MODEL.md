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
- Se un cliente viene eliminato, `client_id` diventa `NULL`
  (`on delete set null`): preventivi e lavori restano.
- Le regole **RLS** impediscono a un utente di leggere o modificare righe altrui.

## 2. Tabella `clients`

| Campo | Tipo | Vincoli | Note |
|---|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` | |
| `user_id` | `uuid` | NOT NULL, FK `auth.users(id)` on delete cascade | Proprietario |
| `name` | `text` | NOT NULL | Nome e cognome / ragione sociale |
| `phone` | `text` | default `''` | Telefono |
| `address` | `text` | default `''` | Indirizzo |
| `notes` | `text` | default `''` | Note libere |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |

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
| `lat` / `lng` | `numeric(10,7)` | NULL | Coordinate se trovato online |
| `verified` | `boolean` | NOT NULL, default `false` | True se scelto dai risultati online |
| `source` | `text` | default `''` | `online` oppure `manual` |
| `notes` | `text` | default `''` | Note libere |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |

La verifica online usa due motori gratuiti sugli stessi dati
OpenStreetMap (**Nominatim** + **Photon** di Komoot, solo Italia):
l'app cerca l'indirizzo in entrambi, unisce i risultati eliminando i
doppioni per identificativo OSM, l'utente sceglie un risultato
esistente e i campi
`(verified, source, lat, lng)` vengono salvati. Se l'indirizzo viene
modificato a mano dopo la scelta, torna “non verificato”.
Se la tabella non esiste ancora sul database, l'app continua a funzionare
senza appartamenti e mostra un avviso (nessun dato perso).
Preventivi e lavori possono collegarsi a un appartamento del cliente
(`apartment_id` facoltativo, `on delete set null`): la tendina nei moduli
mostra solo gli appartamenti del cliente scelto.

## 3. Tabella `quotes`

| Campo | Tipo | Vincoli | Note |
|---|---|---|---|
| `id` | `uuid` | PK, default `gen_random_uuid()` | |
| `user_id` | `uuid` | NOT NULL, FK `auth.users(id)` on delete cascade | Proprietario |
| `client_id` | `uuid` | FK `clients(id)` on delete set null | Può essere `NULL` |
| `apartment_id` | `uuid` | FK `apartments(id)` on delete set null | Appartamento collegato (facoltativo) |
| `number` | `text` | NOT NULL, default `''` | Numero preventivo |
| `date` | `date` | NOT NULL, default `current_date` | Formato `YYYY-MM-DD` |
| `status` | `text` | NOT NULL, default `'Bozza'`, check | Vedi stati sotto |
| `lines` | `jsonb` | NOT NULL, default `'[]'` | Array di righe |
| `subtotal` | `numeric(12,2)` | NOT NULL, default `0` | Netto |
| `vat_total` | `numeric(12,2)` | NOT NULL, default `0` | IVA |
| `total` | `numeric(12,2)` | NOT NULL, default `0` | Totale |
| `payments` | `jsonb` | NOT NULL, default `'[]'` | Pagamenti (acconti/saldo), vedi sotto |
| `notes` | `text` | default `''` | Note |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |

### Stati preventivo

Valori **esatti** ammessi:

- `Bozza`
- `Inviato`
- `Accettato`
- `Rifiutato`

Il Riepilogo conta gli **incassi pagati** (somma dei `payments` dei
preventivi `Accettato`, più le entrate manuali) e il **da incassare**
(`total` degli accettati meno pagato).

Formato di `payments`: array di `{date, amount, method, notes}` con
`method` in Bonifico/Contanti/Carta/Assegno/Altro; l'app impedisce
pagamenti oltre il totale del preventivo.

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
| `client_id` | `uuid` | FK `clients(id)` on delete set null | Può essere `NULL` |
| `apartment_id` | `uuid` | FK `apartments(id)` on delete set null | Appartamento collegato (facoltativo) |
| `quote_id` | `uuid` | FK `quotes(id)` on delete set null | Preventivo di origine (facoltativo; l'app crea un solo lavoro per preventivo) |
| `title` | `text` | NOT NULL | Titolo del lavoro |
| `status` | `text` | NOT NULL, default `'Da iniziare'`, check | Vedi stati sotto |
| `photos` | `jsonb` | NOT NULL, default `'[]'` | Foto ridotte `[{data_url, caption, created_at}]` (massimo 6 dall'app) |
| `work_date` | `date` | NULL | Data (prevista) di intervento; alimenta il pannello omonimo del Riepilogo |
| `notes` | `text` | default `''` | Note |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | Aggiornato dall'app |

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
  (fornitore o cliente), `method`, `job_id` e `quote_id` facoltativi,
  `notes`. I pagamenti dei preventivi **non** stanno qui: restano in
  `quotes.payments` e la vista Soldi li unisce a lettura.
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

## 6. Indici

```sql
clients_user_idx  on clients(user_id)
apartments_user_idx   on apartments(user_id)
apartments_client_idx on apartments(client_id)
quotes_user_idx   on quotes(user_id)
quotes_client_idx on quotes(client_id)
quotes_apartment_idx on quotes(apartment_id)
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

## 8. Dati della Prova locale

La modalità locale usa `localStorage['idesk_local_data']` con questa forma:

```json
{
  "clients": [
    {
      "id": "uuid",
      "name": "Mario Rossi",
      "phone": "333 1234567",
      "address": "Via Roma 1",
      "notes": "",
      "created_at": "2026-12-15T09:00:00.000Z"
    }
  ],
  "quotes": [
    {
      "id": "uuid",
      "client_id": "uuid",
      "apartment_id": null,
      "number": "1",
      "date": "2026-12-15",
      "status": "Bozza",
      "lines": [{ "description": "Lavoro", "qty": 1, "price": 100, "vat": 22 }],
      "subtotal": 100,
      "vat_total": 22,
      "total": 122,
      "notes": "",
      "created_at": "2026-12-15T09:05:00.000Z"
    }
  ],
  "apartments": [
    {
      "id": "uuid",
      "client_id": "uuid",
      "label": "Casa Via Roma",
      "address": "Via Roma 1",
      "city": "Milano",
      "postal_code": "20121",
      "lat": 45.4642,
      "lng": 9.19,
      "verified": true,
      "source": "online",
      "notes": "",
      "created_at": "2026-12-15T09:12:00.000Z"
    }
  ],
  "jobs": [
    {
      "id": "uuid",
      "client_id": "uuid",
      "apartment_id": null,
      "title": "Tapparella",
      "status": "In corso",
      "notes": "",
      "created_at": "2026-12-15T09:10:00.000Z",
      "updated_at": "2026-12-15T09:20:00.000Z"
    }
  ]
}
```

I dati locali **non** vengono migrati automaticamente al cloud.

## 9. Modificare lo schema

`supabase/schema.sql` è lo schema **completo corrente**, usato per una nuova
installazione. Per modificare un database già esistente:

1. Scrivi la modifica SQL (es. `alter table ... add column ...`).
2. Eseguila nell'**SQL Editor** di Supabase.
3. Aggiorna `supabase/schema.sql` perché rifletta il nuovo stato.
4. Salva la migrazione in `supabase/migrations/` con nome
   `AAAAMMGG_descrizione.sql`.
5. Aggiorna `docs/DATA-MODEL.md` e `CHANGELOG.md`.
6. Testa sia la Prova locale sia il cloud.

> Attenzione: `create table if not exists` **non** aggiunge colonne a una tabella
> già esistente. Le modifiche vanno sempre fatte con `alter table`.

## 10. Backup e ripristino

- Supabase offre backup gestiti dal piano del progetto.
- Per un export manuale si può usare **Database → Backups** oppure una query
  `select * from ...` da salvare.
- Prima di una modifica distruttiva (drop/alter), fare un backup o esportare i dati.
- I dati della Prova locale si esportano copiando `idesk_local_data` dal browser
  (DevTools → Application → Local Storage).

## 11. Collegamenti

- [`schema.sql`](../supabase/schema.sql)
- [`ARCHITECTURE.md`](ARCHITECTURE.md)
- [`SECURITY.md`](../SECURITY.md)
- [`migrations/README.md`](../supabase/migrations/README.md)
