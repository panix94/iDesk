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
  address text default '',
  notes text default '',
  created_at timestamptz not null default now()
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
  lat numeric(10,7),
  lng numeric(10,7),
  verified boolean not null default false,
  source text default '',
  notes text default '',
  created_at timestamptz not null default now()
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
    check (status in ('Bozza', 'Inviato', 'Accettato', 'Rifiutato')),
  lines jsonb not null default '[]'::jsonb,
  subtotal numeric(12,2) not null default 0,
  vat_total numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  payments jsonb not null default '[]'::jsonb,
  notes text default '',
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- 3) LAVORI — collegati al cliente, con avanzamento e note
-- ------------------------------------------------------------
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  apartment_id uuid references public.apartments(id) on delete set null,
  quote_id uuid references public.quotes(id) on delete set null,
  title text not null,
  status text not null default 'Da iniziare'
    check (status in ('Da iniziare', 'In corso', 'Completato')),
  photos jsonb not null default '[]'::jsonb,
  notes text default '',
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
create index if not exists jobs_user_idx on public.jobs(user_id);
create index if not exists jobs_client_idx on public.jobs(client_id);
create index if not exists jobs_apartment_idx on public.jobs(apartment_id);

-- ------------------------------------------------------------
-- SICUREZZA (RLS)
-- Ogni utente vede e modifica SOLO i propri dati.
-- ------------------------------------------------------------
alter table public.clients enable row level security;
alter table public.apartments enable row level security;
alter table public.quotes enable row level security;
alter table public.jobs enable row level security;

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

-- ============================================================
-- Fatto! Ora l'app può salvare clienti, appartamenti, preventivi e lavori.
-- ============================================================
