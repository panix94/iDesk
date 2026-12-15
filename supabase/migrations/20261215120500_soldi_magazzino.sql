-- ============================================================
-- iDesk — Soldi (entrate/spese) e magazzino materiali
-- ------------------------------------------------------------
-- Tre tabelle nuove per la versione vendibile:
--   entries            entrate e spese registrate a mano
--                      (i pagamenti dei preventivi restano nei
--                      preventivi e vengono uniti nella vista Soldi)
--   materials          magazzino: materiali con giacenza e costo
--   material_movements movimenti di magazzino: acquisti (spesa),
--                      utilizzi per lavoro (scarico) e rettifiche
-- Si applica da sola via flusso GitHub Actions (supabase-migrate.yml),
-- oppure una sola volta nell'SQL Editor di Supabase.
-- ============================================================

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
  created_at timestamptz not null default now()
);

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
  created_at timestamptz not null default now()
);

create index if not exists entries_user_idx on public.entries(user_id);
create index if not exists entries_date_idx on public.entries(date);
create index if not exists entries_job_idx on public.entries(job_id);
create index if not exists materials_user_idx on public.materials(user_id);
create index if not exists material_movements_user_idx on public.material_movements(user_id);
create index if not exists material_movements_material_idx on public.material_movements(material_id);
create index if not exists material_movements_job_idx on public.material_movements(job_id);

alter table public.entries enable row level security;
alter table public.materials enable row level security;
alter table public.material_movements enable row level security;

drop policy if exists "entries_owner_all" on public.entries;
create policy "entries_owner_all" on public.entries
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "materials_owner_all" on public.materials;
create policy "materials_owner_all" on public.materials
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "material_movements_owner_all" on public.material_movements;
create policy "material_movements_owner_all" on public.material_movements
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Verifica rapida (facoltativa): deve elencare le tre tabelle.
-- select table_name from information_schema.tables
-- where table_schema = 'public'
--   and table_name in ('entries', 'materials', 'material_movements');
