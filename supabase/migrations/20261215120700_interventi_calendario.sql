-- ============================================================
-- iDesk — Interventi programmati dentro un lavoro
-- ------------------------------------------------------------
-- Un lavoro (jobs) è il contenitore; al suo interno vivono più
-- interventi (sopralluoghi, consegne, ritorni): ognuno ha data,
-- ora facoltativa, titolo, note e stato proprio. Gli interventi
-- possono essere completati e riaperti (il cliente cambia idea,
-- serve un secondo passaggio…), alimentano il calendario e il
-- pannello "Prossimi interventi" del Riepilogo.
-- Stati: Programmato / In corso / Completato / Annullato.
-- Si applica da sola via flusso GitHub Actions (supabase-migrate.yml),
-- oppure una sola volta nell'SQL Editor di Supabase.
-- ============================================================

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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists interventions_user_idx on public.interventions(user_id);
create index if not exists interventions_job_idx on public.interventions(job_id);
create index if not exists interventions_date_idx on public.interventions(date);

alter table public.interventions enable row level security;

drop policy if exists "interventions_owner_all" on public.interventions;
create policy "interventions_owner_all" on public.interventions
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Verifica rapida (facoltativa): deve elencare la tabella.
-- select table_name from information_schema.tables
-- where table_schema = 'public' and table_name = 'interventions';
