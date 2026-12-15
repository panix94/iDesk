-- ============================================================
-- iDesk — Data intervento sui lavori e listino prezzi
-- ------------------------------------------------------------
-- jobs.work_date   data (prevista) di intervento sul lavoro:
--                  alimenta il pannello "Prossimi interventi"
--                  nel Riepilogo e gli avvisi di scadenza.
-- price_items      listino riutilizzabile nei preventivi:
--                  voci con prezzo e IVA da inserire con un tocco.
-- Si applica da sola via flusso GitHub Actions (supabase-migrate.yml),
-- oppure una sola volta nell'SQL Editor di Supabase.
-- ============================================================

alter table public.jobs
  add column if not exists work_date date;

create table if not exists public.price_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  price numeric(12,2) not null default 0 check (price >= 0),
  vat numeric(5,2) not null default 22,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists price_items_user_idx on public.price_items(user_id);

alter table public.price_items enable row level security;

drop policy if exists "price_items_owner_all" on public.price_items;
create policy "price_items_owner_all" on public.price_items
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Verifica rapida (facoltativa): deve elencare colonna e tabella.
-- select table_name, column_name from information_schema.columns
-- where table_schema = 'public'
--   and (column_name = 'work_date' or table_name = 'price_items');
