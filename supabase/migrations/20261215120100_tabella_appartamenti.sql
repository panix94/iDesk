-- ============================================================
-- iDesk — Tabella appartamenti (immobili dei clienti)
-- ------------------------------------------------------------
-- Esegui questo codice nell'SQL Editor di Supabase (una sola volta)
-- per attivare gli appartamenti collegati a ogni cliente.
-- Senza, l'app mostra un avviso e continua a funzionare senza
-- perdere gli altri dati.
-- ============================================================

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

create index if not exists apartments_user_idx on public.apartments(user_id);
create index if not exists apartments_client_idx on public.apartments(client_id);

alter table public.apartments enable row level security;

drop policy if exists "apartments_owner_all" on public.apartments;
create policy "apartments_owner_all" on public.apartments
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Verifica rapida (facoltativa): deve elencare la tabella.
-- select tablename from pg_tables where schemaname = 'public' and tablename = 'apartments';
