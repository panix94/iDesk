-- ============================================================
-- iDesk — Tabelle per Supabase
-- Incolla TUTTO questo codice nell'SQL Editor di Supabase
-- e premi il pulsante "Run".
-- ============================================================

-- ------------------------------------------------------------
-- 1) CLIENTI — la rubrica
-- ------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phone text default '',
  phones jsonb not null default '[]'::jsonb,
  email text default '',
  address text default '',
  kind text not null default 'privato' constraint clients_kind_check check (kind in ('privato', 'azienda')),
  vat_number text not null default '',
  contact_name text not null default '',
  notes text default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_company_check check (char_length(vat_number) <= 20 and char_length(contact_name) <= 120)
);

-- ------------------------------------------------------------
-- 1b) APPARTAMENTI — gli immobili di ogni cliente (uno o più)
-- ------------------------------------------------------------
create table if not exists public.apartments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  label text default '',
  address text not null default '',
  city text default '',
  postal_code text default '',
  floor text not null default '',
  unit text not null default '',
  kind text not null default 'appartamento',
  contact_name text not null default '',
  contact_phone text not null default '',
  lat numeric(10,7),
  lng numeric(10,7),
  verified boolean not null default false,
  source text default '',
  notes text default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint apartments_floor_unit_check check (char_length(floor) <= 20 and char_length(unit) <= 20),
  constraint apartments_kind_check check (kind in ('appartamento', 'negozio', 'ufficio', 'struttura', 'altro')),
  constraint apartments_contact_check check (char_length(contact_name) <= 120 and char_length(contact_phone) <= 40)
);

-- ------------------------------------------------------------
-- 2) PREVENTIVI — con righe, totali e stato
-- ------------------------------------------------------------
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  apartment_id uuid references public.apartments(id) on delete set null,
  number text not null default '',
  date date not null default current_date,
  status text not null default 'Bozza'
    check (status in ('Bozza', 'Inviato', 'Accettato', 'Rifiutato', 'Annullato', 'Sostituito')),
  lines jsonb not null default '[]'::jsonb,
  subtotal numeric(12,2) not null default 0,
  vat_total numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  payments jsonb not null default '[]'::jsonb,
  notes text default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 3) LAVORI — collegati al cliente, con avanzamento e note
-- ------------------------------------------------------------
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Sempre un appartamento, e il cliente è il suo (trigger jobs_set_client)
  client_id uuid not null references public.clients(id) on delete no action,
  apartment_id uuid not null references public.apartments(id) on delete no action,
  quote_id uuid references public.quotes(id) on delete set null,
  title text not null,
  status text not null default 'Da iniziare'
    check (status in ('Da iniziare', 'In corso', 'Completato')),
  photos jsonb not null default '[]'::jsonb,
  work_date date,
  notes text default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 6) SOLDI — entrate e spese registrate a mano
-- ------------------------------------------------------------
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'spesa'
    check (kind in ('entrata', 'spesa')),
  amount numeric(12,2) not null check (amount > 0),
  date date not null default current_date,
  category text not null default '',
  description text not null default '',
  contact_name text not null default '',
  method text not null default 'Bonifico',
  job_id uuid references public.jobs(id) on delete set null,
  quote_id uuid references public.quotes(id) on delete set null,
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 7) MAGAZZINO — materiali e movimenti (acquisti/usi/rettifiche)
-- ------------------------------------------------------------
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  unit text not null default 'pz',
  quantity numeric(12,2) not null default 0 check (quantity >= 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  supplier text not null default '',
  reorder_level numeric(12,2) not null default 0 check (reorder_level >= 0),
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.material_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  kind text not null default 'acquisto'
    check (kind in ('acquisto', 'uso', 'rettifica')),
  quantity numeric(12,2) not null check (quantity <> 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  date date not null default current_date,
  supplier text not null default '',
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- Interventi programmati dentro un lavoro (calendario)
create table if not exists public.interventions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  title text not null default '',
  date date not null default current_date,
  time text not null default '',
  status text not null default 'Programmato'
    check (status in ('Programmato', 'In corso', 'Completato', 'Annullato')),
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  start_time time,
  end_time time,
  all_day boolean not null default false,
  assigned_to text not null default '',
  constraint interventions_orari_check check (
    (end_time is null or (start_time is not null and end_time > start_time))
    and (not all_day or start_time is null)
    and start_time < '24:00'
  ),
  constraint interventions_assigned_to_check check (char_length(assigned_to) <= 80)
);

-- Listino prezzi riutilizzabile nei preventivi
create table if not exists public.price_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  price numeric(12,2) not null default 0 check (price >= 0),
  vat numeric(5,2) not null default 22,
  notes text not null default '',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Indici: rendono la ricerca più veloce
-- ------------------------------------------------------------
create index if not exists clients_user_idx on public.clients(user_id);
create index if not exists apartments_user_idx on public.apartments(user_id);
create index if not exists apartments_client_idx on public.apartments(client_id);
create index if not exists quotes_user_idx on public.quotes(user_id);
create index if not exists quotes_client_idx on public.quotes(client_id);
create index if not exists quotes_apartment_idx on public.quotes(apartment_id);
-- Preventivi del lavoro: più d'uno, uno solo accettato. Qui e non nella
-- tabella, perché i lavori si creano dopo.
alter table public.quotes add column if not exists job_id uuid;
alter table public.quotes drop constraint if exists quotes_job_id_fkey;
alter table public.quotes add constraint quotes_job_id_fkey
  foreign key (job_id) references public.jobs(id) on delete set null;
create index if not exists quotes_job_idx on public.quotes(job_id);
create unique index if not exists quotes_one_accepted_idx
  on public.quotes(job_id) where status = 'Accettato' and job_id is not null;
-- Versioni: replaces_id è la versione prima, che ne ha al massimo una dopo
alter table public.quotes add column if not exists replaces_id uuid;
alter table public.quotes drop constraint if exists quotes_replaces_id_fkey;
alter table public.quotes add constraint quotes_replaces_id_fkey
  foreign key (replaces_id) references public.quotes(id) on delete set null;
alter table public.quotes drop constraint if exists quotes_replaces_other;
alter table public.quotes add constraint quotes_replaces_other check (replaces_id <> id);
create unique index if not exists quotes_one_next_idx
  on public.quotes(replaces_id) where replaces_id is not null;
create index if not exists jobs_user_idx on public.jobs(user_id);
create index if not exists jobs_client_idx on public.jobs(client_id);
create index if not exists jobs_apartment_idx on public.jobs(apartment_id);
create index if not exists entries_user_idx on public.entries(user_id);
create index if not exists entries_date_idx on public.entries(date);
create index if not exists entries_job_idx on public.entries(job_id);
create index if not exists materials_user_idx on public.materials(user_id);
create index if not exists material_movements_user_idx on public.material_movements(user_id);
create index if not exists material_movements_material_idx on public.material_movements(material_id);
create index if not exists material_movements_job_idx on public.material_movements(job_id);
create index if not exists price_items_user_idx on public.price_items(user_id);
create index if not exists interventions_user_idx on public.interventions(user_id);
create index if not exists interventions_job_idx on public.interventions(job_id);
create index if not exists interventions_date_idx on public.interventions(date);

-- ------------------------------------------------------------
-- ULTIMA MODIFICA (updated_at) — la scrive il database, non l'app
-- ------------------------------------------------------------
-- Eliminando un cliente, un immobile, un preventivo o un lavoro il database
-- svuota da solo i collegamenti delle altre righe (on delete set null).
-- Quelle non sono modifiche dell'artigiano: se cambiassero updated_at, il
-- salvataggio dopo direbbe a torto "modificato su un altro dispositivo".
-- pg_trigger_depth() vale 1 per una modifica diretta, di più per queste.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    new.updated_at := old.updated_at;
  else
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists clients_set_updated_at on public.clients;
create trigger clients_set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists apartments_set_updated_at on public.apartments;
create trigger apartments_set_updated_at before update on public.apartments
  for each row execute function public.set_updated_at();

drop trigger if exists quotes_set_updated_at on public.quotes;
create trigger quotes_set_updated_at before update on public.quotes
  for each row execute function public.set_updated_at();

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at before update on public.jobs
  for each row execute function public.set_updated_at();

drop trigger if exists entries_set_updated_at on public.entries;
create trigger entries_set_updated_at before update on public.entries
  for each row execute function public.set_updated_at();

drop trigger if exists materials_set_updated_at on public.materials;
create trigger materials_set_updated_at before update on public.materials
  for each row execute function public.set_updated_at();

drop trigger if exists price_items_set_updated_at on public.price_items;
create trigger price_items_set_updated_at before update on public.price_items
  for each row execute function public.set_updated_at();

drop trigger if exists interventions_set_updated_at on public.interventions;
create trigger interventions_set_updated_at before update on public.interventions
  for each row execute function public.set_updated_at();

-- Interventi: la vecchia colonna time resta uguale a start_time (fino al 2.1c)
-- Vale per chi scrive ancora time (app vecchia, copia aperta da ieri) e per
-- chi scrive start_time: i due non possono raccontare ore diverse.
create or replace function public.sync_intervention_time()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  from_text boolean;
begin
  if tg_op = 'INSERT' then
    from_text := new.start_time is null and new.time <> '' and not new.all_day;
  else
    from_text := new.time is distinct from old.time
      and new.start_time is not distinct from old.start_time;
  end if;

  if from_text then
    if new.time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      new.start_time := new.time::time;
      new.all_day := false;
    else
      new.start_time := null;
    end if;
    -- L'app vecchia non conosce la fine: se non torna più, si toglie
    if new.start_time is null or new.end_time <= new.start_time then
      new.end_time := null;
    end if;
  end if;

  new.time := coalesce(to_char(new.start_time, 'HH24:MI'), '');
  return new;
end;
$$;

drop trigger if exists interventions_sync_time on public.interventions;
create trigger interventions_sync_time before insert or update on public.interventions
  for each row execute function public.sync_intervention_time();

-- Il cliente del lavoro lo decide l'appartamento
create or replace function public.set_job_client()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  owner uuid;
begin
  select a.client_id into owner from public.apartments a
    where a.id = new.apartment_id and a.user_id = new.user_id;
  if owner is null then
    raise exception 'L''appartamento del lavoro non c''è' using errcode = '23503';
  end if;
  if tg_op = 'UPDATE' and owner is distinct from old.client_id then
    raise exception 'Il cliente di un lavoro non si cambia' using errcode = '23514';
  end if;
  new.client_id := owner;
  return new;
end;
$$;

drop trigger if exists jobs_set_client on public.jobs;
create trigger jobs_set_client before insert or update of client_id, apartment_id on public.jobs
  for each row execute function public.set_job_client();

-- Il lavoro è dello stesso artigiano e dello stesso cliente, e una volta
-- collegato non si cambia. Eliminando il lavoro il collegamento si svuota da
-- solo: quello non passa di qui (pg_trigger_depth maggiore di 1).
create or replace function public.check_quote_job()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.job_id is not null and new.job_id is distinct from old.job_id then
    raise exception 'Il lavoro di un preventivo non si cambia' using errcode = '23514';
  end if;
  if new.job_id is not null and not exists (
    select 1 from public.jobs j
    where j.id = new.job_id and j.user_id = new.user_id and j.client_id = new.client_id
  ) then
    raise exception 'Il lavoro del preventivo non c''è o ha un altro cliente' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists quotes_check_job on public.quotes;
create trigger quotes_check_job before insert or update of job_id, client_id on public.quotes
  for each row execute function public.check_quote_job();

-- La versione prima è dello stesso artigiano e dello stesso cliente, e non si
-- cambia. Dopo la scrittura, così un backup può inserire più versioni insieme.
create or replace function public.check_quote_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.replaces_id is not null and not exists (
    select 1 from public.quotes q where q.id = new.replaces_id
      and q.user_id = new.user_id and q.client_id is not distinct from new.client_id
  ) or exists (
    select 1 from public.quotes q where q.replaces_id = new.id
      and q.client_id is distinct from new.client_id
  ) then
    raise exception 'Le versioni di un preventivo hanno lo stesso cliente' using errcode = '23514';
  end if;
  return null;
end;
$$;
drop trigger if exists quotes_check_version on public.quotes;
create trigger quotes_check_version after insert or update of replaces_id, client_id on public.quotes
  for each row execute function public.check_quote_version();

-- Tutte le versioni dello stesso preventivo, prima e dopo, compreso lui
create or replace function public.quote_versions(p_quote uuid)
returns uuid[]
language sql
stable
security invoker
set search_path = public
as $$
  with recursive chain(id) as (
    select p_quote
    union
    select x.id from chain c
      join public.quotes here on here.id = c.id
      join public.quotes x on x.id = here.replaces_id or x.replaces_id = here.id
  )
  select array_agg(id) from chain;
$$;
revoke all on function public.quote_versions(uuid) from public, anon;
grant execute on function public.quote_versions(uuid) to authenticated;

-- Passaggio di stato, insieme a quello delle versioni prima: tutto o niente.
-- Inviando una versione, quelle prima ancora in attesa diventano Sostituito;
-- quella accettata resta valida finché il cliente non accetta la nuova.
create or replace function public.set_quote_status(
  p_quote uuid, p_status text, p_version timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  versions uuid[] := public.quote_versions(p_quote);
  q public.quotes;
  before_id uuid;
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  -- Sempre nello stesso ordine: due dispositivi insieme non si bloccano
  perform 1 from public.quotes where id = any(versions) and user_id = me order by id for update;
  select * into q from public.quotes where id = p_quote and user_id = me;
  if q.id is null or q.updated_at is distinct from p_version then
    raise exception 'Il preventivo è cambiato' using errcode = 'ID409';
  end if;
  if not (case p_status
    when 'Inviato' then q.status in ('Bozza', 'Rifiutato', 'Annullato', 'Sostituito')
    when 'Accettato' then q.status = 'Inviato'
    when 'Rifiutato' then q.status = 'Inviato'
    when 'Annullato' then q.status in ('Inviato', 'Accettato')
    else false end) then
    raise exception 'Passaggio non possibile' using errcode = '23514';
  end if;
  -- Riaprire una versione vecchia mentre ce n'è una nuova: no
  if p_status = 'Inviato' and q.status <> 'Bozza'
    and exists (select 1 from public.quotes x where x.replaces_id = q.id) then
    raise exception 'C''è una versione più nuova' using errcode = 'ID409';
  end if;

  if p_status in ('Inviato', 'Accettato') then
    before_id := q.replaces_id;
    for i in 1 .. cardinality(versions) loop
      exit when before_id is null;
      update public.quotes set status = 'Sostituito'
        where id = before_id and (status = 'Inviato' or (p_status = 'Accettato' and status = 'Accettato'));
      before_id := (select x.replaces_id from public.quotes x where x.id = before_id);
    end loop;
  end if;
  update public.quotes set status = p_status,
    job_id = coalesce(job_id, (select x.job_id from public.quotes x
      where x.id = any(versions) and x.job_id is not null limit 1))
    where id = q.id;
  return (select jsonb_agg(to_jsonb(x)) from public.quotes x where x.id = any(versions));
end;
$$;
revoke all on function public.set_quote_status(uuid, text, timestamptz) from public, anon;
grant execute on function public.set_quote_status(uuid, text, timestamptz) to authenticated;

-- Trasforma in lavoro: lavoro e collegamento insieme, oppure niente. Se il
-- preventivo ha già il suo lavoro restituisce quello, senza crearne un altro.
create or replace function public.create_job_from_quote(
  p_quote uuid, p_apartment uuid, p_title text, p_notes text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  q public.quotes;
  j public.jobs;
  versions uuid[] := public.quote_versions(p_quote);
begin
  perform 1 from public.quotes where id = any(versions) and user_id = auth.uid() order by id for update;
  select * into q from public.quotes where id = p_quote and user_id = auth.uid();
  if q.id is null then
    raise exception 'Il preventivo non c''è più' using errcode = '23503';
  end if;
  if q.job_id is null then
    if q.status <> 'Accettato' then
      raise exception 'Il preventivo non è accettato' using errcode = '23514';
    end if;
    insert into public.jobs (user_id, apartment_id, title, notes, status, is_sample)
      values (auth.uid(), p_apartment, p_title, coalesce(p_notes, ''), 'Da iniziare', q.is_sample)
      returning * into j;
    -- Anche le altre versioni: un acconto su quella prima è del lavoro
    update public.quotes set job_id = j.id where id = any(versions) and job_id is null;
    select * into q from public.quotes where id = q.id;
  else
    select * into j from public.jobs where id = q.job_id;
  end if;
  return jsonb_build_object('job', to_jsonb(j), 'quote', to_jsonb(q),
    'quotes', (select jsonb_agg(to_jsonb(x)) from public.quotes x where x.id = any(versions)));
end;
$$;

revoke all on function public.create_job_from_quote(uuid, uuid, text, text) from public, anon;
grant execute on function public.create_job_from_quote(uuid, uuid, text, text) to authenticated;

-- Collegamenti fissi: il nome della colonna arriva dal trigger
create or replace function public.keep_link()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if to_jsonb(new) ->> tg_argv[0] is distinct from to_jsonb(old) ->> tg_argv[0] then
    raise exception 'Questo collegamento non si cambia: %', tg_argv[0] using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists apartments_keep_client on public.apartments;
create trigger apartments_keep_client before update of client_id on public.apartments
  for each row execute function public.keep_link('client_id');

drop trigger if exists interventions_keep_job on public.interventions;
create trigger interventions_keep_job before update of job_id on public.interventions
  for each row execute function public.keep_link('job_id');

-- Eliminando la versione prima il database svuota il collegamento: quello può
drop trigger if exists quotes_keep_version on public.quotes;
create trigger quotes_keep_version before update of replaces_id on public.quotes
  for each row when (pg_trigger_depth() = 0) execute function public.keep_link('replaces_id');

-- ------------------------------------------------------------
-- SICUREZZA (RLS)
-- Ogni utente vede e modifica SOLO i propri dati.
-- ------------------------------------------------------------
alter table public.clients enable row level security;
alter table public.apartments enable row level security;
alter table public.quotes enable row level security;
alter table public.jobs enable row level security;
alter table public.entries enable row level security;
alter table public.materials enable row level security;
alter table public.material_movements enable row level security;
alter table public.price_items enable row level security;
alter table public.interventions enable row level security;

drop policy if exists "clients_owner_all" on public.clients;
create policy "clients_owner_all" on public.clients
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "apartments_owner_all" on public.apartments;
create policy "apartments_owner_all" on public.apartments
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "quotes_owner_all" on public.quotes;
create policy "quotes_owner_all" on public.quotes
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "jobs_owner_all" on public.jobs;
create policy "jobs_owner_all" on public.jobs
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- La policy di entries è più sotto: controlla anche i collegamenti

drop policy if exists "materials_owner_all" on public.materials;
create policy "materials_owner_all" on public.materials
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "price_items_owner_all" on public.price_items;
create policy "price_items_owner_all" on public.price_items
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "interventions_owner_all" on public.interventions;
create policy "interventions_owner_all" on public.interventions
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ------------------------------------------------------------
-- ARCHIVIO PRIVATO di foto e documenti (bucket idesk-files e tabella media)
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('idesk-files', 'idesk-files', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "idesk_files_select" on storage.objects;
create policy "idesk_files_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "idesk_files_insert" on storage.objects;
create policy "idesk_files_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "idesk_files_update" on storage.objects;
create policy "idesk_files_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "idesk_files_delete" on storage.objects;
create policy "idesk_files_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'idesk-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- Eliminando un lavoro la riga resta, senza collegamento: se sparisse, il
-- file rimarrebbe nell'archivio senza che nessuno sappia più di chi è.
create table if not exists public.media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  intervention_id uuid references public.interventions(id) on delete set null,
  kind text not null default 'foto' check (kind in ('foto', 'ricevuta', 'documento')),
  storage_path text not null check (char_length(storage_path) <= 500),
  thumb_path text not null default '' check (char_length(thumb_path) <= 500),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size integer not null check (size > 0 and size <= 10485760),
  width integer check (width > 0),
  height integer check (height > 0),
  phase text not null default '' check (phase in ('', 'prima', 'durante', 'dopo')),
  caption text not null default '' check (char_length(caption) <= 300),
  taken_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint media_storage_path_unique unique (storage_path),
  constraint media_own_folder check (
    storage_path like user_id::text || '/_%' and storage_path !~ '(^|/)\.{0,2}(/|$)'
    and (thumb_path = '' or (thumb_path like user_id::text || '/_%' and thumb_path !~ '(^|/)\.{0,2}(/|$)'))
  )
);

create index if not exists media_user_idx on public.media(user_id);
create index if not exists media_job_idx on public.media(job_id);
create index if not exists media_intervention_idx on public.media(intervention_id);

drop trigger if exists media_set_updated_at on public.media;
create trigger media_set_updated_at before update on public.media
  for each row execute function public.set_updated_at();

alter table public.media enable row level security;

-- Dal 30 ottobre 2026 Supabase non apre più da solo le tabelle nuove all'app
grant select, insert, update, delete on public.media to authenticated;
grant select, insert, update, delete on public.media to service_role;

-- Anche il lavoro e l'intervento devono essere dello stesso utente (SIC-3)
-- La policy di media è in fondo al file

-- ============================================================
-- Fatto! Ora l'app può salvare clienti, appartamenti, preventivi e lavori.
-- ============================================================

-- ------------------------------------------------------------
-- NUMERI DEI PREVENTIVI — li dà il database, mai doppi
-- ------------------------------------------------------------
create table if not exists public.quote_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  prefix text not null default '' check (char_length(prefix) <= 40),
  last_number bigint not null default 0,
  primary key (user_id, prefix)
);

alter table public.quote_counters enable row level security;
drop policy if exists "Ognuno gestisce i propri numeri" on public.quote_counters;
create policy "Ognuno gestisce i propri numeri" on public.quote_counters
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.quote_counters from anon;
grant select, insert, update on public.quote_counters to authenticated;

create unique index if not exists quotes_number_idx
  on public.quotes(user_id, number) where number <> '' and not is_sample;

-- Il prossimo numero: PREFISSO001, oppure ANNO-001 senza prefisso. Parte dal
-- più alto fra quelli già dati e quelli scritti a mano.
create or replace function public.next_quote_number(p_prefix text)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  series text := trim(coalesce(p_prefix, ''));
  head text;
  n bigint;
  found_max bigint;
begin
  if auth.uid() is null then
    raise exception 'Utente non collegato';
  end if;
  head := case when series = '' then to_char(now() at time zone 'Europe/Rome', 'YYYY') || '-' else series end;

  insert into public.quote_counters (user_id, prefix) values (auth.uid(), series)
    on conflict do nothing;
  -- La riga resta bloccata: un altro dispositivo aspetta il suo turno
  select last_number into n from public.quote_counters
    where user_id = auth.uid() and prefix = series for update;

  select max(substring(substr(q.number, char_length(series) + 1) from '(\d{1,9})\s*$')::bigint) into found_max
    from public.quotes q
    where q.user_id = auth.uid() and starts_with(q.number, series);
  n := greatest(n, coalesce(found_max, 0)) + 1;

  while exists (select 1 from public.quotes q
    where q.user_id = auth.uid() and q.number = head || lpad(n::text, greatest(3, length(n::text)), '0')) loop
    n := n + 1;
  end loop;

  update public.quote_counters set last_number = n where user_id = auth.uid() and prefix = series;
  return head || lpad(n::text, greatest(3, length(n::text)), '0');
end;
$$;

revoke all on function public.next_quote_number(text) from public, anon;
grant execute on function public.next_quote_number(text) to authenticated;

-- ------------------------------------------------------------
-- ACQUISTI con righe, movimenti di magazzino tutto o niente
-- ------------------------------------------------------------
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  supplier text not null default '' check (char_length(supplier) <= 120),
  date date not null default current_date,
  doc_number text not null default '' check (char_length(doc_number) <= 60),
  method text not null default 'Bonifico'
    check (method in ('Bonifico', 'Contanti', 'Carta', 'Assegno', 'Altro')),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  vat_total numeric(12,2) not null default 0 check (vat_total >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  notes text not null default '' check (char_length(notes) <= 2000),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  position integer not null default 0,
  description text not null default '' check (char_length(description) <= 500),
  destination text not null default 'generale'
    check (destination in ('magazzino', 'lavoro', 'generale')),
  material_id uuid references public.materials(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  quantity numeric(12,2) not null default 1 check (quantity > 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  vat numeric(5,2) not null default 22 check (vat between 0 and 100),
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists purchases_user_date_idx on public.purchases(user_id, date);
create index if not exists purchase_lines_user_idx on public.purchase_lines(user_id);
create index if not exists purchase_lines_purchase_idx on public.purchase_lines(purchase_id);
create index if not exists purchase_lines_material_idx on public.purchase_lines(material_id);
create index if not exists purchase_lines_job_idx on public.purchase_lines(job_id);

drop trigger if exists purchases_set_updated_at on public.purchases;
create trigger purchases_set_updated_at before update on public.purchases
  for each row execute function public.set_updated_at();

alter table public.purchases enable row level security;
drop policy if exists "purchases_owner_all" on public.purchases;
create policy "purchases_owner_all" on public.purchases
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Anche acquisto, materiale e lavoro devono essere dello stesso utente (SIC-3)
alter table public.purchase_lines enable row level security;
drop policy if exists "purchase_lines_owner_all" on public.purchase_lines;
create policy "purchase_lines_owner_all" on public.purchase_lines
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.purchases p where p.id = purchase_id and p.user_id = auth.uid())
    and (material_id is null or exists (
      select 1 from public.materials m where m.id = material_id and m.user_id = auth.uid()))
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
  );

revoke all on public.purchases, public.purchase_lines from anon;
grant select, insert, update, delete on public.purchases, public.purchase_lines to authenticated, service_role;

-- Il movimento sa da quale acquisto arriva. Un acquisto con movimenti si
-- elimina solo con delete_purchase(), che rimette a posto la giacenza.
alter table public.material_movements add column if not exists purchase_id uuid;
alter table public.material_movements drop constraint if exists material_movements_purchase_id_fkey;
alter table public.material_movements add constraint material_movements_purchase_id_fkey
  foreign key (purchase_id) references public.purchases(id) on delete no action;
create index if not exists material_movements_purchase_idx on public.material_movements(purchase_id);

-- In quale intervento si è usato il materiale (passo 4.4). Facoltativo: se
-- l'intervento si elimina, il materiale resta usato e il costo resta al lavoro
alter table public.material_movements add column if not exists intervention_id uuid;
alter table public.material_movements drop constraint if exists material_movements_intervention_id_fkey;
alter table public.material_movements add constraint material_movements_intervention_id_fkey
  foreign key (intervention_id) references public.interventions(id) on delete set null;
create index if not exists material_movements_intervention_idx on public.material_movements(intervention_id);

-- I collegamenti devono essere dello stesso utente (SIC-3)
drop policy if exists "material_movements_owner_all" on public.material_movements;
create policy "material_movements_owner_all" on public.material_movements
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.materials m where m.id = material_id and m.user_id = auth.uid())
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
    and (purchase_id is null or exists (
      select 1 from public.purchases p where p.id = purchase_id and p.user_id = auth.uid()))
    and (intervention_id is null or exists (
      select 1 from public.interventions i where i.id = intervention_id and i.user_id = auth.uid()))
  );

-- La ricevuta: una o più foto o PDF
alter table public.media add column if not exists purchase_id uuid;
alter table public.media drop constraint if exists media_purchase_id_fkey;
alter table public.media add constraint media_purchase_id_fkey
  foreign key (purchase_id) references public.purchases(id) on delete set null;
create index if not exists media_purchase_idx on public.media(purchase_id);

-- La policy di media è in fondo: controlla anche acquisto e registrazione

-- Acquisto intero, come lo legge l'app dopo un salvataggio
create or replace function public.purchase_result(p_id uuid, p_materials uuid[])
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'purchase', (select to_jsonb(p) from public.purchases p where p.id = p_id and p.user_id = auth.uid()),
    'lines', coalesce((select jsonb_agg(to_jsonb(l) order by l.position)
      from public.purchase_lines l where l.purchase_id = p_id and l.user_id = auth.uid()), '[]'),
    'movements', coalesce((select jsonb_agg(to_jsonb(v))
      from public.material_movements v where v.purchase_id = p_id and v.user_id = auth.uid()), '[]'),
    'materials', coalesce((select jsonb_agg(to_jsonb(m))
      from public.materials m where m.id = any(p_materials) and m.user_id = auth.uid()), '[]'));
$$;

-- Nuovo acquisto (updated_at vuoto) o modifica. L'id lo sceglie l'app: se la
-- rete cade dopo il salvataggio, riprovando non nasce un doppione.
create or replace function public.save_purchase(p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pid uuid := (p_data ->> 'id')::uuid;
  version timestamptz := nullif(p_data ->> 'updated_at', '')::timestamptz;
  day date := (p_data ->> 'date')::date;
  who text := trim(coalesce(p_data ->> 'supplier', ''));
  sample boolean := coalesce((p_data ->> 'is_sample')::boolean, false);
  current_row public.purchases;
  line record;
  touched uuid[];
  before_qty jsonb;
  net numeric := 0;
  tax numeric := 0;
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  if pid is null or day is null then
    raise exception 'Acquisto incompleto' using errcode = '23514';
  end if;
  if jsonb_typeof(p_data -> 'lines') is distinct from 'array' or jsonb_array_length(p_data -> 'lines') = 0 then
    raise exception 'Serve almeno una riga' using errcode = '23514';
  end if;

  if version is null then
    insert into public.purchases (id, user_id, supplier, date, is_sample)
      values (pid, me, who, day, sample) on conflict (id) do nothing;
    if not found then
      -- Già salvato da un tentativo di prima
      if exists (select 1 from public.purchases where id = pid and user_id = me) then
        return public.purchase_result(pid, array(select material_id from public.material_movements
          where purchase_id = pid and user_id = me));
      end if;
      raise exception 'Acquisto non valido' using errcode = '42501';
    end if;
  else
    select * into current_row from public.purchases where id = pid and user_id = me for update;
    if current_row.id is null or current_row.updated_at <> version then
      raise exception 'Acquisto modificato su un altro dispositivo' using errcode = 'ID409';
    end if;
    sample := current_row.is_sample;
  end if;

  -- Materiali di prima e di adesso, bloccati sempre nello stesso ordine
  touched := array(
    select v.material_id from public.material_movements v where v.purchase_id = pid and v.user_id = me
    union
    select (l ->> 'material_id')::uuid from jsonb_array_elements(p_data -> 'lines') l
      where l ->> 'destination' = 'magazzino' and l ->> 'material_id' is not null);
  perform 1 from public.materials m where m.id = any(touched) and m.user_id = me order by m.id for update;

  -- Differenza in un colpo solo: conta la giacenza finale, non i passaggi
  before_qty := coalesce((select jsonb_object_agg(material_id, quantity) from (
    select v.material_id, sum(v.quantity) as quantity from public.material_movements v
      where v.purchase_id = pid and v.user_id = me group by v.material_id) b), '{}');
  delete from public.material_movements where purchase_id = pid and user_id = me;
  delete from public.purchase_lines where purchase_id = pid and user_id = me;

  for line in
    select row_number() over () as pos,
      left(trim(coalesce(l ->> 'description', '')), 500) as description,
      l ->> 'destination' as destination,
      (l ->> 'material_id')::uuid as material_id,
      (l ->> 'job_id')::uuid as job_id,
      round((l ->> 'quantity')::numeric, 2) as quantity,
      round((l ->> 'unit_cost')::numeric, 2) as unit_cost,
      (l ->> 'vat')::numeric as vat
    from jsonb_array_elements(p_data -> 'lines') l
  loop
    if line.destination = 'magazzino' and not exists (
      select 1 from public.materials m where m.id = line.material_id and m.user_id = me) then
      raise exception 'Il materiale di una riga non c''è più' using errcode = '23503';
    end if;
    if line.destination = 'lavoro' and not exists (
      select 1 from public.jobs j where j.id = line.job_id and j.user_id = me) then
      raise exception 'Il lavoro di una riga non c''è più' using errcode = '23503';
    end if;

    insert into public.purchase_lines (user_id, purchase_id, position, description, destination,
        material_id, job_id, quantity, unit_cost, vat, is_sample)
      values (me, pid, line.pos, line.description, line.destination,
        case when line.destination = 'magazzino' then line.material_id end,
        case when line.destination = 'lavoro' then line.job_id end,
        line.quantity, line.unit_cost, line.vat, sample);

    if line.destination = 'magazzino' then
      insert into public.material_movements (user_id, material_id, kind, quantity, unit_cost, date,
          supplier, purchase_id, is_sample)
        values (me, line.material_id, 'acquisto', line.quantity, line.unit_cost, day, who, pid, sample);
      -- Il costo del materiale è quello dell'acquisto più recente
      update public.materials m set unit_cost = line.unit_cost
        where m.id = line.material_id and m.user_id = me and not exists (
          select 1 from public.material_movements v
          where v.material_id = m.id and v.kind = 'acquisto' and v.date > day);
    end if;

    net := net + round(line.quantity * line.unit_cost, 2);
    tax := tax + round(round(line.quantity * line.unit_cost, 2) * line.vat / 100, 2);
  end loop;

  if exists (
    select 1 from public.materials m
    join (select t.id as material_id, coalesce((select sum(v.quantity) from public.material_movements v
        where v.purchase_id = pid and v.material_id = t.id), 0)
        - coalesce((before_qty ->> t.id::text)::numeric, 0) as quantity
      from unnest(touched) as t(id)) d
      on d.material_id = m.id
    where m.user_id = me and m.quantity + d.quantity < 0) then
    raise exception 'Il materiale di questo acquisto è già stato usato' using errcode = 'ID422';
  end if;
  update public.materials m set quantity = m.quantity + d.quantity
    from (select t.id as material_id, coalesce((select sum(v.quantity) from public.material_movements v
        where v.purchase_id = pid and v.material_id = t.id), 0)
        - coalesce((before_qty ->> t.id::text)::numeric, 0) as quantity
      from unnest(touched) as t(id)) d
    where d.material_id = m.id and m.user_id = me and d.quantity <> 0;

  update public.purchases set supplier = who, date = day,
      doc_number = trim(coalesce(p_data ->> 'doc_number', '')),
      method = coalesce(nullif(p_data ->> 'method', ''), 'Bonifico'),
      notes = trim(coalesce(p_data ->> 'notes', '')),
      subtotal = net, vat_total = tax, total = net + tax
    where id = pid and user_id = me;

  return public.purchase_result(pid, touched);
end;
$$;

-- Elimina l'acquisto e toglie dal magazzino quello che aveva aggiunto
create or replace function public.delete_purchase(p_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  touched uuid[];
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  perform 1 from public.purchases where id = p_id and user_id = me for update;
  touched := array(select distinct v.material_id from public.material_movements v
    where v.purchase_id = p_id and v.user_id = me);
  perform 1 from public.materials m where m.id = any(touched) and m.user_id = me order by m.id for update;

  if exists (
    select 1 from public.materials m
    join (select material_id, sum(quantity) as quantity from public.material_movements
      where purchase_id = p_id and user_id = me group by material_id) d on d.material_id = m.id
    where m.user_id = me and m.quantity < d.quantity) then
    raise exception 'Il materiale di questo acquisto è già stato usato' using errcode = 'ID422';
  end if;
  update public.materials m set quantity = m.quantity - d.quantity
    from (select material_id, sum(quantity) as quantity from public.material_movements
      where purchase_id = p_id and user_id = me group by material_id) d
    where d.material_id = m.id and m.user_id = me;
  delete from public.material_movements where purchase_id = p_id and user_id = me;
  delete from public.purchases where id = p_id and user_id = me;
  return public.purchase_result(p_id, touched);
end;
$$;

-- Movimento scritto a mano (acquisto veloce, uso su un lavoro, rettifica):
-- movimento e giacenza insieme
create or replace function public.save_movement(p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  mid uuid := (p_data ->> 'id')::uuid;
  kind_in text := p_data ->> 'kind';
  qty numeric := round((p_data ->> 'quantity')::numeric, 2);
  cost numeric := round(coalesce((p_data ->> 'unit_cost')::numeric, 0), 2);
  job uuid := (p_data ->> 'job_id')::uuid;
  visit uuid := (p_data ->> 'intervention_id')::uuid;
  mat public.materials;
  mov public.material_movements;
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  select * into mat from public.materials
    where id = (p_data ->> 'material_id')::uuid and user_id = me for update;
  if mat.id is null then
    raise exception 'Il materiale non c''è più' using errcode = '23503';
  end if;
  -- Già salvato da un tentativo di prima
  select * into mov from public.material_movements where id = mid and user_id = me;
  if mov.id is not null then
    return jsonb_build_object('movement', to_jsonb(mov), 'material', to_jsonb(mat));
  end if;

  if qty is null or qty = 0 or (kind_in <> 'rettifica' and qty < 0) then
    raise exception 'Quantità non valida' using errcode = '23514';
  end if;
  if kind_in = 'uso' and job is null then
    raise exception 'Per un utilizzo serve il lavoro' using errcode = '23514';
  end if;
  if job is not null and not exists (select 1 from public.jobs j where j.id = job and j.user_id = me) then
    raise exception 'Il lavoro non c''è più' using errcode = '23503';
  end if;
  if visit is not null and not exists (select 1 from public.interventions i
      where i.id = visit and i.job_id = job and i.user_id = me) then
    raise exception 'L''intervento non c''è più' using errcode = '23503';
  end if;
  if mat.quantity + (case when kind_in = 'uso' then -qty else qty end) < 0 then
    raise exception 'Disponibilità insufficiente' using errcode = 'ID422';
  end if;

  insert into public.material_movements (id, user_id, material_id, job_id, intervention_id, kind, quantity, unit_cost,
      date, supplier, notes)
    values (coalesce(mid, gen_random_uuid()), me, mat.id, job, visit, kind_in, qty, cost,
      coalesce((p_data ->> 'date')::date, current_date),
      left(trim(coalesce(p_data ->> 'supplier', '')), 120), left(trim(coalesce(p_data ->> 'notes', '')), 200))
    returning * into mov;
  update public.materials set
      quantity = quantity + (case when kind_in = 'uso' then -qty else qty end),
      unit_cost = case when kind_in = 'acquisto' then cost else unit_cost end
    where id = mat.id and user_id = me returning * into mat;
  return jsonb_build_object('movement', to_jsonb(mov), 'material', to_jsonb(mat));
end;
$$;

revoke all on function public.purchase_result(uuid, uuid[]) from public, anon;
revoke all on function public.save_purchase(jsonb) from public, anon;
revoke all on function public.delete_purchase(uuid) from public, anon;
revoke all on function public.save_movement(jsonb) from public, anon;
grant execute on function public.purchase_result(uuid, uuid[]) to authenticated;
grant execute on function public.save_purchase(jsonb) to authenticated;
grant execute on function public.delete_purchase(uuid) to authenticated;
grant execute on function public.save_movement(jsonb) to authenticated;

-- ------------------------------------------------------------
-- ENTRATE E SPESE di un cliente
-- ------------------------------------------------------------
alter table public.entries add column if not exists client_id uuid;
alter table public.entries drop constraint if exists entries_client_id_fkey;
alter table public.entries add constraint entries_client_id_fkey
  foreign key (client_id) references public.clients(id) on delete set null;
create index if not exists entries_client_idx on public.entries(client_id);

-- Le registrazioni di prima prendono il cliente del loro lavoro
update public.entries e set client_id = j.client_id
  from public.jobs j
  where j.id = e.job_id and j.user_id = e.user_id and e.client_id is null;

-- Cliente, lavoro e preventivo devono essere dello stesso utente (SIC-3), e il
-- lavoro deve essere di quel cliente
drop policy if exists "entries_owner_all" on public.entries;
create policy "entries_owner_all" on public.entries
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (client_id is null or exists (
      select 1 from public.clients c where c.id = client_id and c.user_id = auth.uid()))
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()
        and (entries.client_id is null or j.client_id = entries.client_id)))
    and (quote_id is null or exists (
      select 1 from public.quotes q where q.id = quote_id and q.user_id = auth.uid()))
  );

-- Allegati di una registrazione: foto o PDF, anche più di uno
alter table public.media add column if not exists entry_id uuid;
alter table public.media drop constraint if exists media_entry_id_fkey;
alter table public.media add constraint media_entry_id_fkey
  foreign key (entry_id) references public.entries(id) on delete set null;
create index if not exists media_entry_idx on public.media(entry_id);

-- ------------------------------------------------------------
-- MISURE di un appartamento (lines: { label, w, h, d } in cm)
-- ------------------------------------------------------------
create table if not exists public.measures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  apartment_id uuid not null references public.apartments(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  lines jsonb not null default '[]' check (jsonb_typeof(lines) = 'array' and pg_column_size(lines) <= 60000),
  notes text not null default '' check (char_length(notes) <= 1000),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists measures_user_idx on public.measures(user_id);
create index if not exists measures_apartment_idx on public.measures(apartment_id);

drop trigger if exists measures_set_updated_at on public.measures;
create trigger measures_set_updated_at before update on public.measures
  for each row execute function public.set_updated_at();

drop trigger if exists measures_keep_apartment on public.measures;
create trigger measures_keep_apartment before update of apartment_id on public.measures
  for each row execute function public.keep_link('apartment_id');

-- L'appartamento deve essere dello stesso utente (SIC-3)
alter table public.measures enable row level security;
drop policy if exists "measures_owner_all" on public.measures;
create policy "measures_owner_all" on public.measures
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.apartments a where a.id = apartment_id and a.user_id = auth.uid())
  );
revoke all on public.measures from anon;
grant select, insert, update, delete on public.measures to authenticated, service_role;

-- Foto di una misura
alter table public.media add column if not exists measure_id uuid;
alter table public.media drop constraint if exists media_measure_id_fkey;
alter table public.media add constraint media_measure_id_fkey
  foreign key (measure_id) references public.measures(id) on delete set null;
create index if not exists media_measure_idx on public.media(measure_id);

drop policy if exists "media_owner_all" on public.media;
create policy "media_owner_all" on public.media
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
    and (intervention_id is null or exists (
      select 1 from public.interventions i where i.id = intervention_id and i.user_id = auth.uid()))
    and (purchase_id is null or exists (
      select 1 from public.purchases p where p.id = purchase_id and p.user_id = auth.uid()))
    and (entry_id is null or exists (
      select 1 from public.entries e where e.id = entry_id and e.user_id = auth.uid()))
    and (measure_id is null or exists (
      select 1 from public.measures m where m.id = measure_id and m.user_id = auth.uid()))
  );

-- ------------------------------------------------------------
-- PAGAMENTI dei preventivi (quotes.payments è la vecchia colonna, non più usata)
-- ------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quote_id uuid not null references public.quotes(id) on delete cascade,
  -- Il lavoro del preventivo: lo scrive il database, non l'app
  job_id uuid references public.jobs(id) on delete set null,
  amount numeric(12,2) not null check (amount > 0),
  date date not null default current_date,
  method text not null default 'Bonifico'
    check (method in ('Bonifico', 'Contanti', 'Carta', 'Assegno', 'Altro')),
  notes text not null default '' check (char_length(notes) <= 120),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments(user_id);
create index if not exists payments_quote_idx on public.payments(quote_id);
create index if not exists payments_job_idx on public.payments(job_id);

alter table public.payments enable row level security;
drop policy if exists "payments_owner_all" on public.payments;
create policy "payments_owner_all" on public.payments
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.quotes q where q.id = quote_id and q.user_id = auth.uid())
    and (job_id is null or exists (
      select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()))
  );
revoke all on public.payments from anon;
grant select, insert, update, delete on public.payments to authenticated, service_role;

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- Il lavoro del pagamento è sempre quello del suo preventivo, anche quando il
-- preventivo diventa un lavoro dopo l'acconto
create or replace function public.set_payment_job()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.job_id := (select q.job_id from public.quotes q where q.id = new.quote_id);
  return new;
end;
$$;
drop trigger if exists payments_set_job on public.payments;
create trigger payments_set_job before insert or update of quote_id on public.payments
  for each row execute function public.set_payment_job();

create or replace function public.sync_payment_job()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update public.payments set job_id = new.job_id
    where quote_id = new.id and job_id is distinct from new.job_id;
  return null;
end;
$$;
drop trigger if exists quotes_sync_payment_job on public.quotes;
create trigger quotes_sync_payment_job after update of job_id on public.quotes
  for each row when (old.job_id is distinct from new.job_id)
  execute function public.sync_payment_job();

-- Registra un pagamento. Quanto manca lo conta il database con il preventivo
-- (e il suo lavoro) bloccato: due dispositivi insieme non incassano di più.
-- Il conto è lo stesso di quoteDue() nell'app.
create or replace function public.save_payment(p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  me uuid := auth.uid();
  pid uuid := (p_data ->> 'id')::uuid;
  amount_in numeric := round((p_data ->> 'amount')::numeric, 2);
  q public.quotes;
  p public.payments;
  due numeric;
  versions uuid[] := public.quote_versions((p_data ->> 'quote_id')::uuid);
begin
  if me is null then
    raise exception 'Utente non collegato' using errcode = '42501';
  end if;
  perform 1 from public.quotes where id = any(versions) and user_id = me order by id for update;
  select * into q from public.quotes
    where id = (p_data ->> 'quote_id')::uuid and user_id = me;
  if q.id is null then
    raise exception 'Il preventivo non c''è più' using errcode = '23503';
  end if;
  if q.job_id is not null then
    perform 1 from public.jobs where id = q.job_id and user_id = me for update;
  end if;
  -- Già salvato da un tentativo di prima
  select * into p from public.payments where id = pid and user_id = me;
  if p.id is not null then
    return to_jsonb(p);
  end if;
  if amount_in is null or amount_in <= 0 then
    raise exception 'Importo non valido' using errcode = '23514';
  end if;
  -- Contano le altre versioni e, se è accettato, gli altri preventivi del lavoro
  due := greatest(0, q.total - coalesce((select sum(x.amount) from public.payments x
    join public.quotes o on o.id = x.quote_id
    where o.id = any(versions) or (q.status = 'Accettato' and o.job_id = q.job_id)), 0));
  if amount_in > due then
    raise exception 'Più di quanto manca' using errcode = 'ID422';
  end if;
  insert into public.payments (id, user_id, quote_id, amount, date, method, notes, is_sample)
    values (coalesce(pid, gen_random_uuid()), me, q.id, amount_in,
      coalesce((p_data ->> 'date')::date, current_date), coalesce(p_data ->> 'method', 'Bonifico'),
      left(trim(coalesce(p_data ->> 'notes', '')), 120), q.is_sample)
    returning * into p;
  return to_jsonb(p);
end;
$$;
revoke all on function public.save_payment(jsonb) from public, anon;
grant execute on function public.save_payment(jsonb) to authenticated;

-- La vecchia colonna quotes.payments è chiusa: una versione vecchia dell'app
-- ancora aperta ci scriverebbe un pagamento che quella nuova non vede. Con
-- l'errore l'artigiano sa che non è registrato.
create or replace function public.quotes_payments_closed()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.payments = '[]'::jsonb then return new; end if;
  elsif new.payments is not distinct from old.payments then
    return new;
  end if;
  raise exception 'Questa versione di iDesk è vecchia: tocca Aggiorna, poi registra di nuovo il pagamento.' using errcode = 'ID426';
end;
$$;
drop trigger if exists quotes_payments_closed on public.quotes;
create trigger quotes_payments_closed before insert or update of payments on public.quotes
  for each row execute function public.quotes_payments_closed();

-- ------------------------------------------------------------
-- LOGO dell'attività: fuori dai dati dell'accesso, che viaggiano con ogni richiesta
-- ------------------------------------------------------------
create table if not exists public.business_logos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  logo text not null default '' check (char_length(logo) <= 300000 and (logo = '' or logo like 'data:image/%')),
  updated_at timestamptz not null default now()
);

alter table public.business_logos enable row level security;
drop policy if exists "business_logos_owner_all" on public.business_logos;
create policy "business_logos_owner_all" on public.business_logos
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
revoke all on public.business_logos from anon;
grant select, insert, update, delete on public.business_logos to authenticated, service_role;

drop trigger if exists business_logos_set_updated_at on public.business_logos;
create trigger business_logos_set_updated_at before update on public.business_logos
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------
-- NOTE con avviso (remind_date e remind_time: giorno e ora locali)
-- ------------------------------------------------------------
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  remind_date date,
  remind_time text not null default '' check (remind_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'),
  done boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (remind_date is not null or remind_time = '')
);

create index if not exists notes_user_idx on public.notes(user_id);

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

alter table public.notes enable row level security;
drop policy if exists "notes_owner_all" on public.notes;
create policy "notes_owner_all" on public.notes
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
revoke all on public.notes from anon;
grant select, insert, update, delete on public.notes to authenticated, service_role;
